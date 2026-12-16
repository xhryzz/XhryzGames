-- ============================================================================
-- XhryzGames v3.3.0 — Admin v2: Reset HWID + Anuncios Globales en Vivo
-- ============================================================================

create table if not exists public.app_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  audience text not null default 'all' check (audience in ('all', 'trial', 'lifetime')),
  tone text not null default 'ignition' check (tone in ('ignition', 'nominal', 'neutral')),
  cta_label text,
  coupon_code text,
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_announcements_active_created
  on public.app_announcements (active, created_at desc);
create index if not exists idx_app_announcements_created_by
  on public.app_announcements (created_by);

alter table public.app_announcements enable row level security;

drop policy if exists "announcements_select_active" on public.app_announcements;
create policy "announcements_select_active"
  on public.app_announcements for select
  to authenticated
  using (active = true or public.is_admin());

drop policy if exists "announcements_admin_all" on public.app_announcements;
create policy "announcements_admin_all"
  on public.app_announcements for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- RPC USUARIOS: obtener anuncios activos filtrados por plan del usuario
-- ============================================================================

create or replace function public.rpc_get_active_announcements()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles;
begin
  if v_uid is null then
    return '[]'::jsonb;
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return '[]'::jsonb;
  end if;

  return coalesce((
    select jsonb_agg(row_to_json(a) order by a.created_at desc)
    from (
      select id, title, message, audience, tone, cta_label, coupon_code, active, created_at
      from public.app_announcements
      where active = true
        and (
          v_prof.role = 'admin'
          or audience = 'all'
          or (audience = 'trial' and v_prof.plan = 'trial')
          or (audience = 'lifetime' and v_prof.plan = 'lifetime')
        )
      order by created_at desc
      limit 3
    ) a
  ), '[]'::jsonb);
end;
$$;

-- ============================================================================
-- RPCs ADMIN v2: Reset HWID + Gestión de Anuncios + Dashboard ampliado
-- ============================================================================

create or replace function public.admin_reset_user_hwid(p_user_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prof public.profiles;
  v_old_hwid text;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  select * into v_prof from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Usuario no encontrado.';
  end if;

  v_old_hwid := v_prof.hwid;

  update public.profiles
  set hwid = null, updated_at = now()
  where id = p_user_id
  returning * into v_prof;

  delete from public.used_trial_hwids
  where first_user_id = p_user_id
     or (v_old_hwid is not null and hwid = v_old_hwid);

  return v_prof;
end;
$$;

create or replace function public.admin_create_announcement(
  p_title text,
  p_message text,
  p_audience text default 'all',
  p_tone text default 'ignition',
  p_cta_label text default null,
  p_coupon_code text default null
)
returns public.app_announcements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.app_announcements;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  if length(trim(coalesce(p_title, ''))) < 2 then
    raise exception 'Escribe un título para el anuncio.';
  end if;

  if length(trim(coalesce(p_message, ''))) < 4 then
    raise exception 'Escribe un mensaje para el anuncio.';
  end if;

  if p_audience not in ('all', 'trial', 'lifetime') then
    raise exception 'Audiencia inválida.';
  end if;

  if p_tone not in ('ignition', 'nominal', 'neutral') then
    raise exception 'Estilo inválido.';
  end if;

  insert into public.app_announcements (
    title, message, audience, tone, cta_label, coupon_code, created_by
  )
  values (
    trim(p_title),
    trim(p_message),
    p_audience,
    p_tone,
    nullif(trim(coalesce(p_cta_label, '')), ''),
    nullif(upper(trim(coalesce(p_coupon_code, ''))), ''),
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.admin_toggle_announcement(p_id uuid, p_active boolean)
returns public.app_announcements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.app_announcements;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  update public.app_announcements
  set active = p_active
  where id = p_id
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.admin_delete_announcement(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  delete from public.app_announcements where id = p_id;
  return true;
end;
$$;

-- Actualizar admin_get_dashboard para incluir announcements
create or replace function public.admin_get_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado: se requiere rol de administrador.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users', coalesce((
      select jsonb_agg(row_to_json(u) order by u.created_at desc)
      from (
        select id, email, role, plan, trial_ends_at, hwid, created_at, updated_at
        from public.profiles
      ) u
    ), '[]'::jsonb),
    'keys', coalesce((
      select jsonb_agg(row_to_json(k) order by k.created_at desc)
      from (
        select id, code, grant_type, grant_days, max_uses, uses_count, active, note, last_redeemed_by, created_at
        from public.license_keys
      ) k
    ), '[]'::jsonb),
    'coupons', coalesce((
      select jsonb_agg(row_to_json(c) order by c.created_at desc)
      from (
        select id, code, discount_type, discount_value, max_uses, uses_count, expires_at, active, created_at
        from public.coupons
      ) c
    ), '[]'::jsonb),
    'announcements', coalesce((
      select jsonb_agg(row_to_json(a) order by a.created_at desc)
      from (
        select id, title, message, audience, tone, cta_label, coupon_code, active, created_at
        from public.app_announcements
      ) a
    ), '[]'::jsonb)
  );
end;
$$;

-- Permisos estrictos: solo authenticated
revoke all on function public.rpc_get_active_announcements() from public, anon;
grant execute on function public.rpc_get_active_announcements() to authenticated;

revoke all on function public.admin_reset_user_hwid(uuid) from public, anon;
grant execute on function public.admin_reset_user_hwid(uuid) to authenticated;

revoke all on function public.admin_create_announcement(text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_create_announcement(text, text, text, text, text, text) to authenticated;

revoke all on function public.admin_toggle_announcement(uuid, boolean) from public, anon;
grant execute on function public.admin_toggle_announcement(uuid, boolean) to authenticated;

revoke all on function public.admin_delete_announcement(uuid) from public, anon;
grant execute on function public.admin_delete_announcement(uuid) to authenticated;
