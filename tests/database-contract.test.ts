import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = async (name: string) => readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");

test("capital accounting migration contains the server-side purchase guardrail", async () => {
  const sql = await migration("20261123130000_enforce_capital_purchase_accounting.sql");
  assert.match(sql, /create or replace function public\.capital_available/i);
  assert.match(sql, /Every supplier stock purchase must use a capital account/i);
  assert.match(sql, /insufficient capital/i);
  assert.match(sql, /create trigger transactions_enforce_capital_purchase_balance/i);
});

test("opening-stock product RPC is atomic and executable by authenticated users", async () => {
  const sql = await migration("20261123150000_create_product_with_capital.sql");
  assert.match(sql, /create or replace function public\.create_product_with_capital/i);
  assert.match(sql, /public\.create_product\(target_workspace_id, zero_stock_payload\)/i);
  assert.match(sql, /public\.record_purchase\(/i);
  assert.match(sql, /'funding_source', 'capital'/i);
  assert.match(sql, /grant execute on function public\.create_product_with_capital\(uuid, jsonb\) to authenticated/i);
});

test("latest migrations remain ordered and are present in the repository", async () => {
  const files = [
    "20261123130000_enforce_capital_purchase_accounting.sql",
    "20261123140000_capital_editing.sql",
    "20261123150000_create_product_with_capital.sql",
    "20261123160000_capital_account_amount_editing.sql",
    "20261123170000_remove_empty_product_after_purchase_cancellation.sql",
    "20261123180000_allow_non_capital_purchases.sql",
    "20261124100000_enforce_capital_edit_permissions.sql",
    "20261201120000_allow_duplicate_product_variants.sql",
    "20261201130000_remove_product_uniqueness_constraints.sql",
    "20261202100000_record_product_supplier_payment.sql",
    "20261203100000_invitation_expiry_24_hours.sql",
    "20261203110000_member_profile_editing.sql",
    "20261203120000_workspace_member_owner_profile_display.sql",
    "20261203130000_disable_workspace_invitations.sql",
  ];
  const contents = await Promise.all(files.map(migration));
  assert.equal(contents.length, 14);
  assert.ok(contents.every((content) => content.trim().length > 0));
});

test("removed invitation workflow has no callable client RPCs", async () => {
  const sql = await migration("20261203130000_disable_workspace_invitations.sql");
  assert.match(sql, /drop function if exists public\.create_workspace_invitation_with_profile/i);
  assert.match(sql, /drop function if exists public\.accept_workspace_invitation/i);
  assert.match(sql, /revoke all on table public\.workspace_invitations from anon, authenticated/i);
});

test("member profile editing updates the safe profile fields", async () => {
  const sql = await migration("20261203110000_member_profile_editing.sql");
  assert.match(sql, /update_workspace_member_profile/i);
  assert.match(sql, /workspace_members/i);
  assert.match(sql, /member_name = normalized_name/i);
  assert.match(sql, /contact_number = normalized_contact/i);
});

test("workspace member listing includes owner business profile contact details", async () => {
  const sql = await migration("20261203120000_workspace_member_owner_profile_display.sql");
  assert.match(sql, /list_workspace_access_with_profile/i);
  assert.match(sql, /owner_contact_number/i);
  assert.match(sql, /coalesce\(nullif\(member\.contact_number/i);
  assert.match(sql, /owner_email/i);
});

test("opening-stock product RPC records the amount paid with the supplier purchase", async () => {
  const sql = await migration("20261202100000_record_product_supplier_payment.sql");
  assert.match(sql, /opening_paid_amount numeric/i);
  assert.match(sql, /amount paid cannot exceed the opening stock total/i);
  assert.match(sql, /'paid_amount', opening_paid_amount/i);
  assert.match(sql, /public\.record_purchase\(/i);
});

test("product writes do not enforce attribute or SKU uniqueness", async () => {
  const schemaSql = await migration("20261030000000_initial_schema.sql");
  const inventorySql = await migration("20261030010000_inventory_operations.sql");
  const compatibilitySql = await migration("20261201120000_allow_duplicate_product_variants.sql");
  assert.doesNotMatch(schemaSql, /unique\s*\(workspace_id,\s*sku\)/i);
  assert.doesNotMatch(inventorySql, /product.*(?:model and color|SKU).*already exists/i);
  assert.match(compatibilitySql, /drop index if exists public\.products_workspace_name_color_key/i);
  assert.match(compatibilitySql, /drop constraint if exists products_workspace_id_sku_key/i);
});

test("permission enforcement avoids E-string backslash parsing and covers capital editing", async () => {
  const permissionSql = await migration("20261102170000_permission_enforcement.sql");
  const capitalSql = await migration("20261124100000_enforce_capital_edit_permissions.sql");
  assert.doesNotMatch(permissionSql, /E'[^']*\\\\/i);
  assert.match(capitalSql, /public\.update_capital_account\(uuid,uuid,jsonb\)/i);
  assert.match(capitalSql, /public\.update_capital_entry\(uuid,uuid,jsonb\)/i);
  assert.match(capitalSql, /require_workspace_permission/i);
});

test("non-capital purchases do not require a capital account", async () => {
  const sql = await migration("20261123180000_allow_non_capital_purchases.sql");
  assert.match(sql, /coalesce\(new\.funding_source, 'supplier-credit'\) <> 'capital'/i);
  assert.match(sql, /return new/i);
  assert.match(sql, /capital-funded supplier purchase must use a capital account/i);
  assert.match(sql, /public\.capital_available/i);
});

test("capital account editing updates the opening contribution amount", async () => {
  const sql = await migration("20261123160000_capital_account_amount_editing.sql");
  assert.match(sql, /opening_amount/i);
  assert.match(sql, /update public\.capital_entries/i);
  assert.match(sql, /insert into public\.capital_entries/i);
  assert.match(sql, /grant execute on function public\.update_capital_account\(uuid, uuid, jsonb\) to authenticated/i);
});

test("purchase cancellation can remove only an unused product with no remaining history", async () => {
  const sql = await migration("20261123170000_remove_empty_product_after_purchase_cancellation.sql");
  assert.match(sql, /create or replace function public\.cancel_purchase/i);
  assert.match(sql, /not exists \(select 1 from public\.sale_items/i);
  assert.match(sql, /not exists \(select 1 from public\.purchase_items/i);
  assert.match(sql, /delete from public\.products/i);
  assert.match(sql, /grant execute on function public\.cancel_purchase\(uuid, uuid\) to authenticated/i);
});
