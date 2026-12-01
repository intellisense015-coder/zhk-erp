-- Follow-up for installations that already recorded the previous product
-- compatibility migration. Product identity is the row UUID, not any product
-- attribute, so neither name/color nor SKU may be unique per workspace.

drop index if exists public.products_workspace_name_color_key;
alter table public.products drop constraint if exists products_workspace_id_sku_key;
