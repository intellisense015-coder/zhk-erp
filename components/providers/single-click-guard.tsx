"use client";

import { useEffect } from "react";

const LOCK_ATTRIBUTE = "data-single-click-locked";
const RELEASE_DELAY_MS = 200;

function buttonFromTarget(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLButtonElement>("button") : null;
}

function unlock(button: HTMLButtonElement) {
  button.removeAttribute(LOCK_ATTRIBUTE);
  button.removeAttribute("aria-disabled");
  button.disabled = false;
}

function isSubmitButton(button: HTMLButtonElement) {
  return button.type === "submit";
}

export function SingleClickGuard() {
  useEffect(() => {
    const locked = new Set<HTMLButtonElement>();
    let activeOperations = 0;

    const scheduleRelease = (button: HTMLButtonElement) => {
      window.setTimeout(() => {
        if (activeOperations === 0 && document.contains(button)) {
          locked.delete(button);
          unlock(button);
        }
      }, RELEASE_DELAY_MS);
    };

    const onClick = (event: MouseEvent) => {
      const button = buttonFromTarget(event.target);
      if (!button || button.disabled || button.hasAttribute("data-single-click-ignore")) return;
      if (locked.has(button) || button.hasAttribute(LOCK_ATTRIBUTE)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      locked.add(button);
      button.setAttribute(LOCK_ATTRIBUTE, "true");
      button.setAttribute("aria-disabled", "true");
      if (!isSubmitButton(button)) queueMicrotask(() => {
        if (document.contains(button)) button.disabled = true;
      });
      scheduleRelease(button);
    };

    const onSubmit = (event: SubmitEvent) => {
      const button = event.submitter instanceof HTMLButtonElement ? event.submitter : null;
      if (button) {
        if (!button.hasAttribute(LOCK_ATTRIBUTE)) {
          locked.add(button);
          button.setAttribute(LOCK_ATTRIBUTE, "true");
          button.setAttribute("aria-disabled", "true");
        }
        queueMicrotask(() => {
          if (document.contains(button)) button.disabled = true;
        });
        scheduleRelease(button);
      }
    };

    const onOperationStart = () => { activeOperations += 1; };
    const onOperationEnd = () => {
      activeOperations = Math.max(0, activeOperations - 1);
      if (activeOperations === 0) {
        for (const button of locked) {
          if (document.contains(button)) unlock(button);
          locked.delete(button);
        }
      }
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("erp:operation-start", onOperationStart);
    window.addEventListener("erp:operation-end", onOperationEnd);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("erp:operation-start", onOperationStart);
      window.removeEventListener("erp:operation-end", onOperationEnd);
      for (const button of locked) unlock(button);
    };
  }, []);

  return null;
}
