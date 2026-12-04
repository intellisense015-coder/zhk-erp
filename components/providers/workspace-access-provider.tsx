"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { canEditPermission, permissionForPath, type WorkspaceAccess } from "../../lib/supabase/access";

const WorkspaceAccessContext = createContext<WorkspaceAccess | null>(null);

export function useWorkspaceAccess() {
  return useContext(WorkspaceAccessContext);
}

function isMutationButton(button: HTMLButtonElement) {
  const label = `${button.textContent ?? ""} ${button.getAttribute("aria-label") ?? ""} ${button.getAttribute("title") ?? ""}`.toLowerCase();
  return button.type === "submit" || /\b(add|create|save|edit|delete|remove|record|send|revoke|manage|update|complete|transfer|exchange|buyback|payment|movement|cancel purchase)\b/.test(label);
}

function applyEditGuard(access: WorkspaceAccess | null, pathname: string) {
  const permissionKey = permissionForPath(pathname);
  const shouldGuard = Boolean(access && permissionKey && !canEditPermission(access, permissionKey));
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("button"));

  for (const button of buttons) {
    if (!isMutationButton(button)) continue;
    if (shouldGuard) {
      if (!button.dataset.rbacOriginalDisabled) button.dataset.rbacOriginalDisabled = String(button.disabled);
      button.disabled = true;
      button.setAttribute("aria-disabled", "true");
      button.dataset.rbacLocked = "true";
    } else if (button.dataset.rbacLocked === "true") {
      button.disabled = button.dataset.rbacOriginalDisabled === "true";
      button.removeAttribute("aria-disabled");
      delete button.dataset.rbacLocked;
      delete button.dataset.rbacOriginalDisabled;
    }
  }
}

export function WorkspaceAccessProvider({ access, children }: { access: WorkspaceAccess | null; children: ReactNode }) {
  const pathname = usePathname() || "/dashboard";

  useEffect(() => {
    applyEditGuard(access, pathname);
    const observer = new MutationObserver(() => applyEditGuard(access, pathname));
    observer.observe(document.body, { subtree: true, childList: true });
    return () => observer.disconnect();
  }, [access, pathname]);

  return <WorkspaceAccessContext.Provider value={access}>{children}</WorkspaceAccessContext.Provider>;
}
