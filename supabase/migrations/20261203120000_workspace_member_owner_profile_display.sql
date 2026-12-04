-- Include the workspace owner's business profile details in the member list.

create or replace function public.list_workspace_access_with_profile(target_workspace_id uuid)
returns table (
  user_id uuid,
  email text,
  member_name text,
  contact_number text,
  role text,
  status text,
  permissions jsonb
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_mfa();

  if not exists (
    select 1 from public.workspaces workspace
    where workspace.id = target_workspace_id
      and workspace.owner_id = auth.uid()
  ) then
    raise exception 'Only the workspace owner can view access settings';
  end if;

  return query
  select
    member.user_id::uuid,
    coalesce(nullif(auth_user.email::text, ''), nullif(workspace.owner_email::text, ''), '')::text,
    coalesce(
      nullif(member.member_name::text, ''),
      nullif(trim(concat_ws(' ', workspace.owner_first_name, workspace.owner_second_name)), ''),
      nullif(auth_user.email::text, ''),
      'Workspace member'
    )::text,
    coalesce(nullif(member.contact_number::text, ''), nullif(workspace.owner_contact_number::text, ''), '')::text,
    member.role::text,
    member.status::text,
    coalesce((
      select jsonb_object_agg(
        member_permission.permission_key,
        jsonb_build_object(
          'can_view', member_permission.can_view,
          'can_edit', member_permission.can_edit
        )
      )
      from public.workspace_member_permissions member_permission
      where member_permission.workspace_id = member.workspace_id
        and member_permission.user_id = member.user_id
    ), '{}'::jsonb)
  from public.workspace_members member
  join public.workspaces workspace on workspace.id = member.workspace_id
  left join auth.users auth_user on auth_user.id = member.user_id
  where member.workspace_id = target_workspace_id
  order by case member.role
    when 'owner' then 1
    when 'manager' then 2
    else 3
  end, lower(coalesce(auth_user.email, workspace.owner_email, ''));
end;
$$;

revoke all on function public.list_workspace_access_with_profile(uuid) from public, anon, authenticated;
grant execute on function public.list_workspace_access_with_profile(uuid) to authenticated;
