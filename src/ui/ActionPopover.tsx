import { useId, useRef, type ReactNode } from "react";

export function ActionPopover({ label, icon, primary, busy, actions }: {
  label: string;
  icon?: ReactNode;
  primary?: boolean;
  busy: boolean;
  actions: { label: string; run: () => void; destructive?: boolean }[];
}) {
  const id = useId();
  const overlay = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function choose(action: () => void) {
    overlay.current?.hidePopover();
    trigger.current?.focus();
    action();
  }

  return <>
    <button type="button" ref={trigger} className={icon ? "roster-actions-trigger" : primary ? "primary" : undefined}
      aria-label={icon ? label : undefined} popoverTarget={id} disabled={busy}
      onClick={(event) => {
        const menu = overlay.current;
        if (!menu || menu.matches(":popover-open")) return;
        const anchor = event.currentTarget.getBoundingClientRect();
        const below = window.innerHeight - anchor.bottom;
        const above = anchor.top;
        const openAbove = below < 130 && above > below;
        menu.dataset.side = openAbove ? "above" : "below";
        menu.style.inset = openAbove
          ? `auto ${Math.max(8, window.innerWidth - anchor.right)}px ${below + anchor.height + 4}px auto`
          : `${anchor.bottom + 4}px ${Math.max(8, window.innerWidth - anchor.right)}px auto auto`;
        menu.style.maxHeight = `${Math.max(0, (openAbove ? above : below) - 12)}px`;
        menu.style.maxWidth = `${Math.max(0, anchor.right - 8)}px`;
      }}>
      {icon ?? label}
    </button>
    <div id={id} ref={overlay} popover="auto" className="roster-actions-overlay"
      role="group" aria-label={label}>
      {actions.map((action) => <button key={action.label} type="button"
        className={action.destructive ? "roster-remove-action" : undefined} disabled={busy}
        onClick={() => choose(action.run)}>{action.label}</button>)}
    </div>
  </>;
}
