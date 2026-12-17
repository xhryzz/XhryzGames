-- ============================================================================
-- XhryzGames v3.3.2 — Permitir al Admin borrar cupones y keys de regalo
-- ============================================================================

create or replace function public.admin_delete_coupon(p_coupon_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  delete from public.coupons where id = p_coupon_id;
  return true;
end;
$$;

create or replace function public.admin_delete_license_key(p_key_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;

  delete from public.license_keys where id = p_key_id;
  return true;
end;
$$;

revoke all on function public.admin_delete_coupon(uuid) from public, anon;
grant execute on function public.admin_delete_coupon(uuid) to authenticated;

revoke all on function public.admin_delete_license_key(uuid) from public, anon;
grant execute on function public.admin_delete_license_key(uuid) to authenticated;
