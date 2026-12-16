-- ============================================================================
-- XhryzGames — Sistema de Licencias, 7 Días de Prueba, Keys, Cupones y Admin
-- Ejecutar completo en: Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. PERFILES DE USUARIO (1:1 con auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'user' check (role in ('user', 'admin')),
  plan text not null default 'trial' check (plan in ('trial', 'lifetime', 'revoked')),
  trial_ends_at timestamptz not null default (now() + interval '7 days'),
  hwid text,
  stripe_customer_id text,
  stripe_payment_intent_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. CONTROL ANTI-ABUSO DE PRUEBAS POR HUELLA DE PC (HWID)
create table if not exists public.used_trial_hwids (
  hwid text primary key,
  first_user_id uuid references public.profiles(id) on delete set null,
  claimed_at timestamptz not null default now()
);

-- 3. KEYS DE REGALO / ACTIVACIÓN
create table if not exists public.license_keys (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  grant_type text not null default 'lifetime' check (grant_type in ('lifetime', 'trial_days')),
  grant_days int not null default 0,
  max_uses int not null default 1 check (max_uses >= 1),
  uses_count int not null default 0 check (uses_count >= 0),
  active boolean not null default true,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  last_redeemed_by text,
  created_at timestamptz not null default now()
);

create table if not exists public.key_redemptions (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references public.license_keys(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  user_email text not null,
  redeemed_at timestamptz not null default now(),
  unique (key_id, user_id)
);

-- 4. CUPONES DE DESCUENTO PARA PAGO ÚNICO
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percent', 'fixed_eur')),
  discount_value numeric(10,2) not null check (discount_value > 0),
  max_uses int check (max_uses is null or max_uses >= 1),
  uses_count int not null default 0 check (uses_count >= 0),
  expires_at timestamptz,
  active boolean not null default true,
  stripe_coupon_id text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_hwid on public.profiles (hwid) where hwid is not null;
create index if not exists idx_used_trial_hwids_first_user_id on public.used_trial_hwids (first_user_id);
create index if not exists idx_license_keys_created_by on public.license_keys (created_by);
create index if not exists idx_key_redemptions_user_id on public.key_redemptions (user_id);
create index if not exists idx_coupons_created_by on public.coupons (created_by);

-- ============================================================================
-- FUNCIONES AUXILIARES Y TRIGGER DE ALTA DE USUARIO
-- ============================================================================

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Al registrarse un usuario, crea su perfil con 7 días de prueba gratis.
-- El correo de administrador recibe automáticamente role='admin' y plan='lifetime' en el servidor.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
begin
  v_is_admin := lower(coalesce(new.email, '')) = 'christianconhr@gmail.com';

  insert into public.profiles (id, email, role, plan, trial_ends_at)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    case when v_is_admin then 'admin' else 'user' end,
    case when v_is_admin then 'lifetime' else 'trial' end,
    now() + interval '7 days'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.used_trial_hwids enable row level security;
alter table public.license_keys enable row level security;
alter table public.key_redemptions enable row level security;
alter table public.coupons enable row level security;

-- Profiles: un usuario normal SOLO puede leer su propio perfil; nunca modificar su plan/rol.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or public.is_admin());

-- Solo admin ve keys, redemptions, coupons y hwids directamente (el resto usa RPCs seguras)
drop policy if exists "keys_admin_all" on public.license_keys;
create policy "keys_admin_all"
  on public.license_keys for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "redemptions_admin_select" on public.key_redemptions;
create policy "redemptions_admin_select"
  on public.key_redemptions for select
  to authenticated
  using (public.is_admin() or (select auth.uid()) = user_id);

drop policy if exists "coupons_admin_all" on public.coupons;
create policy "coupons_admin_all"
  on public.coupons for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "hwids_admin_select" on public.used_trial_hwids;
create policy "hwids_admin_select"
  on public.used_trial_hwids for select
  to authenticated
  using (public.is_admin());

-- ============================================================================
-- RPCs SEGURAS PARA USUARIOS AUTENTICADOS
-- ============================================================================

-- Vincula el HWID del PC y verifica si ese PC ya consumió una prueba gratis en otra cuenta
create or replace function public.rpc_register_hwid(p_hwid text)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles;
  v_existing_owner uuid;
begin
  if v_uid is null then
    raise exception 'No autenticado';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    raise exception 'Perfil no encontrado';
  end if;

  if p_hwid is null or length(trim(p_hwid)) < 8 then
    return v_prof;
  end if;

  -- Guardar HWID si no estaba asignado
  if v_prof.hwid is null then
    update public.profiles set hwid = p_hwid, updated_at = now() where id = v_uid;
  end if;

  -- Admin o Lifetime nunca sufren restricción de prueba
  if v_prof.role = 'admin' or v_prof.plan = 'lifetime' then
    select * into v_prof from public.profiles where id = v_uid;
    return v_prof;
  end if;

  -- Comprobar si este PC ya reclamó los 7 días gratis con otra cuenta
  select first_user_id into v_existing_owner
  from public.used_trial_hwids
  where hwid = p_hwid;

  if not found then
    insert into public.used_trial_hwids (hwid, first_user_id)
    values (p_hwid, v_uid)
    on conflict (hwid) do nothing;
  elsif v_existing_owner is not null and v_existing_owner <> v_uid then
    -- Este equipo ya usó los 7 días gratis con otra cuenta -> expirar prueba
    update public.profiles
    set trial_ends_at = least(trial_ends_at, now()), updated_at = now()
    where id = v_uid and plan = 'trial';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  return v_prof;
end;
$$;

-- Canjear una Key de regalo (Lifetime o X días extra)
create or replace function public.rpc_redeem_license_key(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_clean_code text := upper(trim(coalesce(p_code, '')));
  v_key public.license_keys;
  v_prof public.profiles;
  v_new_trial_end timestamptz;
begin
  if v_uid is null then
    raise exception 'Inicia sesión antes de canjear una key.';
  end if;

  if v_clean_code = '' then
    raise exception 'Introduce una key válida.';
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    raise exception 'Perfil no encontrado.';
  end if;

  select * into v_key
  from public.license_keys
  where upper(code) = v_clean_code
  for update;

  if not found or not v_key.active then
    raise exception 'La key no existe o ha sido revocada.';
  end if;

  if v_key.uses_count >= v_key.max_uses then
    raise exception 'Esta key ya alcanzó el límite máximo de usos.';
  end if;

  if exists (
    select 1 from public.key_redemptions
    where key_id = v_key.id and user_id = v_uid
  ) then
    raise exception 'Ya has canjeado esta key en tu cuenta.';
  end if;

  if v_key.grant_type = 'lifetime' then
    update public.profiles
    set plan = 'lifetime', updated_at = now()
    where id = v_uid;
  else
    v_new_trial_end := greatest(v_prof.trial_ends_at, now()) + make_interval(days => greatest(v_key.grant_days, 1));
    update public.profiles
    set plan = case when plan = 'lifetime' then 'lifetime' else 'trial' end,
        trial_ends_at = v_new_trial_end,
        updated_at = now()
    where id = v_uid;
  end if;

  update public.license_keys
  set uses_count = uses_count + 1,
      last_redeemed_by = v_prof.email
  where id = v_key.id;

  insert into public.key_redemptions (key_id, user_id, user_email)
  values (v_key.id, v_uid, v_prof.email);

  return jsonb_build_object(
    'ok', true,
    'grant_type', v_key.grant_type,
    'grant_days', v_key.grant_days,
    'message', case
      when v_key.grant_type = 'lifetime' then 'Licencia de por vida activada correctamente.'
      else format('Se han añadido %s días de acceso a tu cuenta.', v_key.grant_days)
    end
  );
end;
$$;

-- Validar un cupón de descuento antes de abrir Stripe Checkout
create or replace function public.rpc_validate_coupon(p_code text, p_base_price numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := upper(trim(coalesce(p_code, '')));
  v_coupon public.coupons;
  v_final numeric;
begin
  if auth.uid() is null then
    raise exception 'No autenticado.';
  end if;

  select * into v_coupon
  from public.coupons
  where upper(code) = v_clean and active = true;

  if not found then
    raise exception 'El cupón no existe o no está activo.';
  end if;

  if v_coupon.expires_at is not null and v_coupon.expires_at < now() then
    raise exception 'Este cupón ha caducado.';
  end if;

  if v_coupon.max_uses is not null and v_coupon.uses_count >= v_coupon.max_uses then
    raise exception 'Este cupón ya agotó todos sus usos.';
  end if;

  if v_coupon.discount_type = 'percent' then
    v_final := round(greatest(0.50, p_base_price * (1 - least(v_coupon.discount_value, 95) / 100.0)), 2);
  else
    v_final := round(greatest(0.50, p_base_price - v_coupon.discount_value), 2);
  end if;

  return jsonb_build_object(
    'code', v_coupon.code,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'final_price_eur', v_final
  );
end;
$$;

-- ============================================================================
-- RPCs EXCLUSIVAS DE ADMINISTRADOR (christianconhr@gmail.com)
-- ============================================================================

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
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_set_user_plan(
  p_user_id uuid,
  p_plan text,
  p_extra_days int default 0
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prof public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  if p_plan not in ('trial', 'lifetime', 'revoked') then
    raise exception 'Plan inválido.';
  end if;

  select * into v_prof from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Usuario no encontrado.';
  end if;

  if p_plan = 'trial' and p_extra_days > 0 then
    update public.profiles
    set plan = 'trial',
        trial_ends_at = greatest(trial_ends_at, now()) + make_interval(days => p_extra_days),
        updated_at = now()
    where id = p_user_id
    returning * into v_prof;
  else
    update public.profiles
    set plan = p_plan,
        updated_at = now()
    where id = p_user_id
    returning * into v_prof;
  end if;

  return v_prof;
end;
$$;

create or replace function public.admin_create_license_key(
  p_grant_type text,
  p_grant_days int default 0,
  p_max_uses int default 1,
  p_note text default null,
  p_custom_code text default null
)
returns public.license_keys
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text;
  v_raw text;
  v_row public.license_keys;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  if p_grant_type not in ('lifetime', 'trial_days') then
    raise exception 'Tipo de key inválido.';
  end if;

  if p_custom_code is not null and length(trim(p_custom_code)) >= 4 then
    v_code := upper(regexp_replace(trim(p_custom_code), '\s+', '-', 'g'));
  else
    v_raw := upper(encode(gen_random_bytes(6), 'hex'));
    v_code := 'XHRYZ-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4);
  end if;

  insert into public.license_keys (code, grant_type, grant_days, max_uses, note, created_by)
  values (
    v_code,
    p_grant_type,
    case when p_grant_type = 'trial_days' then greatest(p_grant_days, 1) else 0 end,
    greatest(p_max_uses, 1),
    nullif(trim(coalesce(p_note, '')), ''),
    auth.uid()
  )
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.admin_toggle_license_key(p_key_id uuid, p_active boolean)
returns public.license_keys
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_row public.license_keys;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  update public.license_keys
  set active = p_active
  where id = p_key_id
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.admin_create_coupon(
  p_code text,
  p_discount_type text,
  p_discount_value numeric,
  p_max_uses int default null,
  p_expires_at timestamptz default null
)
returns public.coupons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_row public.coupons;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  if length(v_clean) < 3 then
    raise exception 'El código del cupón debe tener al menos 3 caracteres.';
  end if;

  if p_discount_type not in ('percent', 'fixed_eur') then
    raise exception 'Tipo de descuento inválido.';
  end if;

  if p_discount_type = 'percent' and (p_discount_value <= 0 or p_discount_value > 95) then
    raise exception 'El porcentaje debe estar entre 1 y 95.';
  end if;

  insert into public.coupons (code, discount_type, discount_value, max_uses, expires_at, created_by)
  values (v_clean, p_discount_type, p_discount_value, p_max_uses, p_expires_at, auth.uid())
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.admin_toggle_coupon(p_coupon_id uuid, p_active boolean)
returns public.coupons
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.coupons;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  update public.coupons
  set active = p_active
  where id = p_coupon_id
  returning * into v_row;

  return v_row;
end;
$$;

-- ============================================================================
-- PERMISOS EXPLÍCITOS EN FUNCIONES SECURITY DEFINER (SOLO AUTHENTICATED)
-- ============================================================================

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke all on function public.rpc_register_hwid(text) from public, anon;
grant execute on function public.rpc_register_hwid(text) to authenticated;

revoke all on function public.rpc_redeem_license_key(text) from public, anon;
grant execute on function public.rpc_redeem_license_key(text) to authenticated;

revoke all on function public.rpc_validate_coupon(text, numeric) from public, anon;
grant execute on function public.rpc_validate_coupon(text, numeric) to authenticated;

revoke all on function public.admin_get_dashboard() from public, anon;
grant execute on function public.admin_get_dashboard() to authenticated;

revoke all on function public.admin_set_user_plan(uuid, text, int) from public, anon;
grant execute on function public.admin_set_user_plan(uuid, text, int) to authenticated;

revoke all on function public.admin_create_license_key(text, int, int, text, text) from public, anon;
grant execute on function public.admin_create_license_key(text, int, int, text, text) to authenticated;

revoke all on function public.admin_toggle_license_key(uuid, boolean) from public, anon;
grant execute on function public.admin_toggle_license_key(uuid, boolean) to authenticated;

revoke all on function public.admin_create_coupon(text, text, numeric, int, timestamptz) from public, anon;
grant execute on function public.admin_create_coupon(text, text, numeric, int, timestamptz) to authenticated;

revoke all on function public.admin_toggle_coupon(uuid, boolean) from public, anon;
grant execute on function public.admin_toggle_coupon(uuid, boolean) to authenticated;
