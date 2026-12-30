import { useId, useRef } from "react";

export function RosterRowActions({ playerLabel, busy, onEdit, onRemove }: {
  playerLabel: string;
  busy: boolean;
  onEdit: () => void;
  onRemove: () => void;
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
    <button type="button" ref={trigger} className="roster-actions-trigger"
      aria-label={`Actions for ${playerLabel}`} popoverTarget={id} disabled={busy}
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
      <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="currentColor">
        <circle cx="4" cy="10" r="1.5" /><circle cx="10" cy="10" r="1.5" /><circle cx="16" cy="10" r="1.5" />
      </svg>
    </button>
    <div id={id} ref={overlay} popover="auto" className="roster-actions-overlay"
      role="group" aria-label={`Actions for ${playerLabel}`}>
      <button type="button" disabled={busy} onClick={() => choose(onEdit)}>Edit details</button>
      <button type="button" className="roster-remove-action" disabled={busy}
        onClick={() => choose(onRemove)}>Remove from season roster…</button>
    </div>
  </>;
}
