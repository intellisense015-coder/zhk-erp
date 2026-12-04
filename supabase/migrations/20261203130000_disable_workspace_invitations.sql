-- The workspace invitation/onboarding feature has been removed from the app.
-- Keep the historical table for auditability, but remove every callable RPC and
-- keep the records inaccessible to client roles.

drop function if exists public.list_workspace_invitations(uuid);
drop function if exists public.create_workspace_invitation(uuid, text, uuid, text, jsonb);
drop function if exists public.create_workspace_invitation_with_profile(uuid, text, text, text, text, jsonb);
drop function if exists public.attach_workspace_invitation_auth_user(uuid, uuid);
drop function if exists public.accept_workspace_invitation(uuid);
drop function if exists public.revoke_workspace_invitation(uuid);
drop function if exists public.list_workspace_invitations_with_profile(uuid);

revoke all on table public.workspace_invitations from anon, authenticated;

comment on table public.workspace_invitations is
  'Historical invitation records retained after the invitation workflow was removed.';
