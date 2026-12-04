"use client";

import { CheckCircle2, Pencil, RefreshCw, ShieldCheck, UserRound, UsersRound, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../../../../components/primitives/button";
import { Notification, type NotificationVariant } from "../../../../components/primitives/notification";
import { Field, SelectField } from "../../../../components/primitives/primitives";
import { UsersPageSkeleton } from "../../../../components/erp/page-skeletons";
import { createSupabaseBrowserClient } from "../../../../lib/supabase/browser";
import { isSupabaseConfigured } from "../../../../lib/supabase/config";
import { loadCurrentWorkspaceAccess } from "../../../../lib/supabase/access";
import styles from "./users.module.css";

type MemberRole = "owner" | "manager" | "staff";
type MemberStatus = "active" | "deactivated";
type ManagedRole = Exclude<MemberRole, "owner">;
type PermissionValue = { can_view?: boolean; can_edit?: boolean };
type PermissionMap = Record<string, PermissionValue>;
type PermissionDefinition = { permission_key: string; label: string; description: string };
type WorkspaceMember = {
  user_id: string;
  email: string;
  member_name: string;
  contact_number: string;
  role: MemberRole;
  status: MemberStatus;
  permissions: PermissionMap;
};
type Notice = { message: string; variant: NotificationVariant } | null;
type EditorState = { userId: string; name: string; email: string; contact: string; role: ManagedRole; status: MemberStatus; permissions: PermissionMap };

function cleanError(message: string) {
  return message.replace(/^.*?ERROR:\s*/i, "").trim() || "The request could not be completed.";
}

function permissionMap(catalog: PermissionDefinition[], source?: PermissionMap): PermissionMap {
  return Object.fromEntries(catalog.map((permission) => [
    permission.permission_key,
    {
      can_view: Boolean(source?.[permission.permission_key]?.can_view),
      can_edit: Boolean(source?.[permission.permission_key]?.can_edit),
    },
  ]));
}

function countAccess(permissions: PermissionMap) {
  return Object.values(permissions).filter((permission) => permission.can_view || permission.can_edit).length;
}

function togglePermission(current: PermissionMap, key: string, field: "can_view" | "can_edit", checked: boolean): PermissionMap {
  const previous = current[key] || {};
  return {
    ...current,
    [key]: {
      can_view: field === "can_view" ? checked : Boolean(previous.can_view) || checked,
      can_edit: field === "can_view" && !checked ? false : field === "can_edit" ? checked : Boolean(previous.can_edit),
    },
  };
}

export default function UsersPage() {
  const router = useRouter();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [catalog, setCatalog] = useState<PermissionDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);

  const owner = useMemo(() => members.find((member) => member.role === "owner"), [members]);

  const loadAccess = async () => {
    const supabase = createSupabaseBrowserClient();
    const access = supabase ? await loadCurrentWorkspaceAccess(supabase) : { data: null };
    const currentWorkspaceId = access.data?.workspaceId ?? null;
    setWorkspaceId(currentWorkspaceId);
    if (!isSupabaseConfigured() || !supabase || !currentWorkspaceId) {
      setLoading(false);
      setNotice({ variant: "error", message: "A secure Supabase workspace is required." });
      return;
    }

    const [memberResult, catalogResult] = await Promise.all([
      supabase.rpc("list_workspace_access_with_profile", { target_workspace_id: currentWorkspaceId }),
      supabase.from("permission_catalog").select("permission_key,label,description").order("sort_order"),
    ]);
    const firstError = memberResult.error || catalogResult.error;
    if (firstError) {
      setLoading(false);
      setNotice({ variant: "error", message: cleanError(firstError.message) });
      return;
    }
    const nextCatalog = (catalogResult.data ?? []) as PermissionDefinition[];
    setCatalog(nextCatalog);
    setMembers((memberResult.data ?? []) as WorkspaceMember[]);
    setLoading(false);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadAccess(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const saveMemberAccess = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !workspaceId || !editor) return;
    setSaving(true);
    const profileResponse = await fetch("/api/workspace/members/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId, userId: editor.userId, name: editor.name, email: editor.email, contact: editor.contact }),
    });
    const profileResult = await profileResponse.json() as { message?: string };
    if (!profileResponse.ok) {
      setSaving(false);
      setNotice({ variant: "error", message: profileResult.message || "The member profile could not be updated." });
      return;
    }
    const { error } = await supabase.rpc("update_workspace_member_access", {
      target_workspace_id: workspaceId,
      member_user_id: editor.userId,
      new_role: editor.role,
      new_designation_id: null,
      new_status: editor.status,
      new_permissions: editor.permissions,
    });
    setSaving(false);
    if (error) {
      setNotice({ variant: "error", message: cleanError(error.message) });
      return;
    }
    setEditor(null);
    setNotice({ variant: "success", message: "Member access updated securely." });
    await loadAccess();
  };

  if (loading) return <UsersPageSkeleton />;

  return <div className="erp-content">
    <div className="erp-page-heading">
      <div><p className="erp-eyebrow">Workspace access</p><h1 className="erp-page-title">Users & permissions</h1><p className="erp-page-subtitle">Manage workspace members and control each feature from one owner-only workspace.</p></div>
      <div className="flex items-center gap-3"><Button type="button" variant="brand" className="inventory-add-product-button font-sans text-sm font-medium text-white min-h-10 px-4 rounded-[15px] gap-2" onClick={() => router.push("/settings")}><Pencil size={14} />Edit profile</Button><div className={styles.securityBadge}><ShieldCheck size={15} /><span>MFA protected</span></div></div>
    </div>

    <section className={styles.summaryGrid} aria-label="Workspace access summary">
      <div className={styles.summaryCard}><span className={styles.summaryIcon}><UsersRound size={16} /></span><div><p>Active members</p><strong>{members.filter((member) => member.status === "active").length}</strong></div></div>
      <div className={styles.summaryCard}><span className={`${styles.summaryIcon} ${styles.staffIcon}`}><ShieldCheck size={16} /></span><div><p>Available features</p><strong>{catalog.length}</strong></div></div>
    </section>

    <section className={`erp-card ${styles.managementCard}`}>
      <div className={styles.cardHeading}><div><h2>Workspace members</h2><p>Only the owner can edit or deactivate members.</p></div>{owner && <span className={styles.ownerPill}>Owner protected</span>}</div>
      <div className={styles.tableWrap}><table className={styles.accessTable}><thead><tr><th>Member</th><th>Contact</th><th>Role</th><th>Status</th><th>Access</th><th /></tr></thead><tbody>
        {members.map((member) => <tr key={member.user_id}>
          <td><div className={styles.memberIdentity}><span className={styles.memberAvatar}><UserRound size={16} /></span><div><strong>{member.member_name || member.email || "Workspace owner"}</strong><span>{member.email || "No email available"}</span></div></div></td>
          <td>{member.contact_number || "—"}</td>
          <td><span className={`${styles.rolePill} ${member.role === "owner" ? styles.ownerRole : ""}`}>{member.role}</span></td>
          <td><span className={`${styles.statusPill} ${member.status === "active" ? styles.activeStatus : styles.inactiveStatus}`}>{member.status}</span></td>
          <td>{member.role === "owner" ? "All features" : `${countAccess(member.permissions)} feature${countAccess(member.permissions) === 1 ? "" : "s"}`}</td>
          <td>{member.role !== "owner" && <Button type="button" variant="secondary" disabled={saving} onClick={() => setEditor({ userId: member.user_id, name: member.member_name, email: member.email, contact: member.contact_number, role: member.role as ManagedRole, status: member.status, permissions: permissionMap(catalog, member.permissions) })}><Pencil size={13} />Edit</Button>}</td>
        </tr>)}
      </tbody></table></div>
    </section>

    {editor && <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="member-access-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditor(null); }}><div className={styles.modalCard}><div className={styles.modalHeading}><div><p className="erp-eyebrow">Owner control</p><h2 id="member-access-title">Edit member</h2><p>Update profile details and permissions. Email changes may require confirmation.</p></div><button type="button" className={styles.closeButton} onClick={() => setEditor(null)} aria-label="Close access dialog"><X size={18} /></button></div><div className={styles.editorGrid}><Field label="Full name" value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} /><Field label="Work email" type="email" value={editor.email} onChange={(event) => setEditor({ ...editor, email: event.target.value })} /><Field label="Contact number" type="tel" value={editor.contact} onChange={(event) => setEditor({ ...editor, contact: event.target.value })} /><SelectField label="Role" value={editor.role} onChange={(event) => setEditor({ ...editor, role: event.target.value as ManagedRole })}><option value="staff">Staff</option><option value="manager">Manager</option></SelectField><SelectField label="Account status" value={editor.status} onChange={(event) => setEditor({ ...editor, status: event.target.value as MemberStatus })}><option value="active">Active</option><option value="deactivated">Deactivated</option></SelectField></div><PermissionMatrix catalog={catalog} value={editor.permissions} onChange={(permissions) => setEditor({ ...editor, permissions })} /><div className={styles.formActions}><Button variant="secondary" onClick={() => setEditor(null)}>Cancel</Button><Button variant="brand" loading={saving} onClick={() => void saveMemberAccess()}><CheckCircle2 size={15} />Save member</Button></div></div></div>}

  <div className={styles.protectionNote}><CheckCircle2 size={15} /><button type="button" className={styles.refreshButton} onClick={() => void loadAccess()} aria-label="Refresh access data"><RefreshCw size={14} /></button></div>
    <Notification message={notice?.message} variant={notice?.variant ?? "success"} onDismiss={() => setNotice(null)} />
  </div>;
}

function PermissionMatrix({ catalog, value, onChange }: { catalog: PermissionDefinition[]; value: PermissionMap; onChange: (value: PermissionMap) => void }) {
  const allViewed = catalog.length > 0 && catalog.every((permission) => Boolean(value[permission.permission_key]?.can_view));
  const setAllViewed = (checked: boolean) => onChange(permissionMap(catalog, checked
    ? Object.fromEntries(catalog.map((permission) => [permission.permission_key, { can_view: true, can_edit: false }]))
    : {}));

  return <div className={styles.permissionBox}><div className={styles.permissionHeader}><div><strong>Feature permissions</strong><span>Choose none, view only, or view plus edit for each feature.</span></div><div className={styles.permissionTools}><button type="button" className={styles.selectAllButton} onClick={() => setAllViewed(!allViewed)} disabled={catalog.length === 0}>{allViewed ? "Clear all" : "Select all"}</button><div className={styles.permissionLegend}><span>View</span><span>Edit</span></div></div></div><div className={styles.permissionList}>{catalog.map((permission) => { const current = value[permission.permission_key] || {}; const accessLabel = current.can_edit ? "Edit" : current.can_view ? "View" : "None"; return <div className={styles.permissionRow} key={permission.permission_key}><div><strong>{permission.label}</strong><span>{permission.description} · {accessLabel}</span></div><label className={styles.checkLabel}><input type="checkbox" checked={Boolean(current.can_view)} onChange={(event) => onChange(togglePermission(value, permission.permission_key, "can_view", event.target.checked))} /><span>View</span></label><label className={styles.checkLabel}><input type="checkbox" checked={Boolean(current.can_edit)} disabled={!current.can_view} onChange={(event) => onChange(togglePermission(value, permission.permission_key, "can_edit", event.target.checked))} /><span>Edit</span></label></div>; })}</div></div>;
}
