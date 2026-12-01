-- Product records represent individual inventory variants/units. Identical
-- names, colors, and descriptions are valid and must not be treated as a
-- duplicate product.

drop index if exists public.products_workspace_name_color_key;
create index if not exists products_workspace_name_color_idx
  on public.products (workspace_id, lower(name), lower(color));
alter table public.products drop constraint if exists products_workspace_id_sku_key;

-- Existing installations already have the original RPC bodies installed. Keep
-- their accounting behavior, but route writes through compatibility wrappers
-- that avoid the old duplicate-product guards.
alter function public.create_product(uuid, jsonb) rename to create_product_legacy;
alter function public.update_product(uuid, uuid, jsonb) rename to update_product_legacy;

create or replace function public.create_product(
  target_workspace_id uuid,
  product_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_name text := nullif(trim(coalesce(product_payload->>'name', '')), '');
  requested_sku text := nullif(upper(trim(coalesce(product_payload->>'sku', ''))), '');
  legacy_name text;
  legacy_sku text;
  new_product_id uuid;
  legacy_payload jsonb;
begin
  if requested_name is null or requested_sku is null then
    raise exception 'Product and SKU are required';
  end if;

  legacy_name := requested_name || ' [compat-' || replace(gen_random_uuid()::text, '-', '') || ']';
  legacy_sku := requested_sku || '-COMPAT-' || replace(gen_random_uuid()::text, '-', '');
  legacy_payload := jsonb_set(jsonb_set(product_payload, '{name}', to_jsonb(legacy_name), true), '{sku}', to_jsonb(legacy_sku), true);
  new_product_id := public.create_product_legacy(target_workspace_id, legacy_payload);

  update public.products
  set name = requested_name, sku = requested_sku
  where id = new_product_id and workspace_id = target_workspace_id;

  update public.transactions
  set name = requested_name
  where public.transactions.product_id = new_product_id
    and workspace_id = target_workspace_id
    and transaction_type = 'purchase';

  update public.purchase_items
  set name_snapshot = requested_name
  where public.purchase_items.product_id = new_product_id and workspace_id = target_workspace_id;

  update public.audit_logs
  set payload = product_payload
  where entity_id = new_product_id and entity_type = 'product' and action = 'create';

  return new_product_id;
end;
$$;

create or replace function public.update_product(
  target_workspace_id uuid,
  target_product_id uuid,
  product_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_name text := nullif(trim(coalesce(product_payload->>'name', '')), '');
  requested_sku text := nullif(upper(trim(coalesce(product_payload->>'sku', ''))), '');
  legacy_name text;
  legacy_sku text;
  legacy_payload jsonb;
  existing_stock integer;
  requested_stock integer := coalesce(nullif(product_payload->>'in_stock_quantity', '')::integer, 0);
begin
  if requested_name is null or requested_sku is null then
    raise exception 'Product and SKU are required';
  end if;

  select stock_quantity into existing_stock
  from public.products
  where id = target_product_id and workspace_id = target_workspace_id;
  if not found then raise exception 'Product not found'; end if;

  legacy_name := requested_name || ' [compat-' || replace(gen_random_uuid()::text, '-', '') || ']';
  legacy_sku := requested_sku || '-COMPAT-' || replace(gen_random_uuid()::text, '-', '');
  legacy_payload := jsonb_set(jsonb_set(product_payload, '{name}', to_jsonb(legacy_name), true), '{sku}', to_jsonb(legacy_sku), true);
  perform public.update_product_legacy(target_workspace_id, target_product_id, legacy_payload);

  update public.products
  set name = requested_name, sku = requested_sku
  where id = target_product_id and workspace_id = target_workspace_id;

  if requested_stock > existing_stock then
    update public.transactions
    set name = requested_name
    where id = (
      select id from public.transactions
      where product_id = target_product_id and workspace_id = target_workspace_id and transaction_type = 'purchase'
      order by created_at desc limit 1
    );
    update public.purchase_items
    set name_snapshot = requested_name
    where transaction_id = (
      select id from public.transactions
      where product_id = target_product_id and workspace_id = target_workspace_id and transaction_type = 'purchase'
      order by created_at desc limit 1
    );
  end if;

  update public.audit_logs
  set payload = product_payload
  where id = (
    select id from public.audit_logs
    where entity_id = target_product_id and entity_type = 'product' and action = 'update'
    order by created_at desc limit 1
  );

  return target_product_id;
end;
$$;

revoke all on function public.create_product_legacy(uuid, jsonb) from public;
revoke all on function public.update_product_legacy(uuid, uuid, jsonb) from public;
revoke all on function public.create_product(uuid, jsonb) from public;
revoke all on function public.update_product(uuid, uuid, jsonb) from public;
grant execute on function public.create_product(uuid, jsonb) to authenticated;
grant execute on function public.update_product(uuid, uuid, jsonb) to authenticated;
