-- ============================================================================
-- XhryzGames v3.3.1 — Borrar usuarios desde Admin + Auto-desactivar Keys y Cupones agotados
-- ============================================================================

-- 1. Backfill: desactivar keys ya canjeadas y cupones agotados/caducados existentes
update public.license_keys
set active = false
where uses_count >= max_uses and active = true;

update public.coupons
set active = false
where active = true
  and (
    (max_uses is not null and uses_count >= max_uses)
    or (expires_at is not null and expires_at < now())
  );

-- 2. Trigger automático en coupons: al alcanzar max_uses se desactiva solo aunque lo incremente el webhook
create or replace function public.trg_auto_deactivate_coupon()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.max_uses is not null and new.uses_count >= new.max_uses then
    new.active := false;
  end if;
  return new;
end;
$$;

drop trigger if exists on_coupon_usage_auto_deactivate on public.coupons;
create trigger on_coupon_usage_auto_deactivate
  before insert or update on public.coupons
  for each row execute procedure public.trg_auto_deactivate_coupon();

-- 3. Actualizar rpc_redeem_license_key para desactivar automáticamente la key al agotar sus usos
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
    update public.license_keys set active = false where id = v_key.id;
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
      active = case when (uses_count + 1) >= max_uses then false else active end,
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

-- 4. Impedir reactivar keys ya canjeadas por completo o cupones agotados/caducados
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

  select * into v_row from public.license_keys where id = p_key_id;
  if not found then
    raise exception 'Key no encontrada.';
  end if;

  if p_active and v_row.uses_count >= v_row.max_uses then
    raise exception 'Esta key ya fue canjeada y no se puede reactivar.';
  end if;

  update public.license_keys
  set active = p_active
  where id = p_key_id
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

  select * into v_row from public.coupons where id = p_coupon_id;
  if not found then
    raise exception 'Cupón no encontrado.';
  end if;

  if p_active and v_row.max_uses is not null and v_row.uses_count >= v_row.max_uses then
    raise exception 'Este cupón ya agotó todos sus usos y no se puede reactivar.';
  end if;

  if p_active and v_row.expires_at is not null and v_row.expires_at < now() then
    raise exception 'Este cupón ha caducado y no se puede reactivar.';
  end if;

  update public.coupons
  set active = p_active
  where id = p_coupon_id
  returning * into v_row;

  return v_row;
end;
$$;

-- 5. RPC Admin: borrar usuario completamente (auth.users + profiles + used_trial_hwids)
create or replace function public.admin_delete_user(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_prof public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'No puedes eliminar tu propia cuenta de administrador.';
  end if;

  select * into v_prof from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Usuario no encontrado.';
  end if;

  if v_prof.role = 'admin' then
    raise exception 'No se puede eliminar una cuenta con rol de administrador.';
  end if;

  -- Liberar HWID asociado antes de eliminar el usuario
  delete from public.used_trial_hwids
  where first_user_id = p_user_id
     or (v_prof.hwid is not null and hwid = v_prof.hwid);

  -- Eliminar de auth.users (cascadea automáticamente a profiles y key_redemptions)
  delete from auth.users where id = p_user_id;

  return true;
end;
$$;

revoke all on function public.trg_auto_deactivate_coupon() from public, anon, authenticated;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;
