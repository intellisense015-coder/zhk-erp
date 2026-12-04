-- Invitation links are valid for 24 hours, including invitations created by
-- earlier versions of the application that are still pending.

alter table public.workspace_invitations
  alter column expires_at set default (now() + interval '24 hours');

update public.workspace_invitations
set expires_at = least(expires_at, invited_at + interval '24 hours'),
    updated_at = now()
where status = 'pending'
  and expires_at > invited_at + interval '24 hours';
