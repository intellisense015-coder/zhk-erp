-- Allow the workspace owner to update invited member profile fields.

alter table public.workspace_members
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.update_workspace_member_profile(
  target_workspace_id uuid,
  member_user_id uuid,
  new_member_name text,
  new_contact_number text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_name text := trim(new_member_name);
  normalized_contact text := regexp_replace(trim(new_contact_number), '[^0-9+]', '', 'g');
begin
  perform public.require_mfa();
  if not exists (
    select 1 from public.workspaces workspace
    where workspace.id = target_workspace_id and workspace.owner_id = auth.uid()
  ) then raise exception 'Only the workspace owner can edit member profiles'; end if;
  if length(normalized_name) < 1 or length(normalized_name) > 120 then raise exception 'Member name is invalid'; end if;
  if length(normalized_contact) < 7 or length(normalized_contact) > 32 then raise exception 'Member contact number is invalid'; end if;
  if member_user_id = auth.uid() then raise exception 'Edit the workspace owner profile from Settings'; end if;
  if not exists (
    select 1 from public.workspace_members member
    where member.workspace_id = target_workspace_id and member.user_id = member_user_id
  ) then raise exception 'Workspace member was not found'; end if;

  update public.workspace_members
  set member_name = normalized_name,
      contact_number = normalized_contact,
      updated_at = now()
  where workspace_id = target_workspace_id and user_id = member_user_id;

  insert into public.audit_logs (workspace_id, user_id, action, entity_type, entity_id, payload)
  values (target_workspace_id, auth.uid(), 'update', 'workspace_member_profile', member_user_id,
    jsonb_build_object('member_name', normalized_name, 'contact_number', normalized_contact));
end;
$$;

revoke all on function public.update_workspace_member_profile(uuid, uuid, text, text) from public, anon;
grant execute on function public.update_workspace_member_profile(uuid, uuid, text, text) to authenticated;
