import type { ReactNode } from "react";
import { ActionPopover } from "./ActionPopover";

export type TableSort<Column extends string> = { column: Column; descending: boolean };

export function nextTableSort<Column extends string>(
  current: TableSort<Column> | undefined, column: Column, descending = false,
): TableSort<Column> {
  return { column, descending: current?.column === column ? !current.descending : descending };
}

export function SortHeading({ label, direction, numeric, disabled, onSort }: {
  label: string;
  direction?: "ascending" | "descending";
  numeric?: boolean;
  disabled?: boolean;
  onSort: () => void;
}) {
  return <th scope="col" className={numeric ? "numeric-cell" : undefined} aria-sort={direction}>
    <button type="button" disabled={disabled} onClick={onSort}>
      {label}{direction && <span aria-hidden="true"> {direction === "descending" ? "↓" : "↑"}</span>}
    </button>
  </th>;
}

export function RecordRow({ children, busy, placeholder, onOpen }: {
  children: ReactNode;
  busy?: boolean;
  placeholder?: boolean;
  onOpen: () => void;
}) {
  return <tr className="roster-clickable-row" data-gap={placeholder || undefined} onClick={(event) => {
    if (busy || placeholder || !(event.target instanceof Element)) return;
    if (event.target.closest("button, a, input, label, select, textarea, details, dialog, [popover]")) return;
    onOpen();
  }}>{children}</tr>;
}

export function RecordLink({ label, busy, onOpen, children }: {
  label: string;
  busy: boolean;
  onOpen: () => void;
  children?: ReactNode;
}) {
  return <button type="button" className="text-button" disabled={busy} aria-label={`Open ${label}`} onClick={onOpen}>
    {children ?? label}
  </button>;
}

export function RecordActionsHeading() {
  return <th className="roster-row-tools" scope="col"><span className="sr-only">Actions</span></th>;
}

export function RecordActions({ label, busy, actions }: {
  label: string;
  busy: boolean;
  actions: { label: string; run: () => void; destructive?: boolean }[];
}) {
  return <ActionPopover label={`Actions for ${label}`} busy={busy} icon={<Ellipsis />} actions={actions} />;
}

export function Ellipsis() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="currentColor">
    <circle cx="4" cy="10" r="1.5" /><circle cx="10" cy="10" r="1.5" /><circle cx="16" cy="10" r="1.5" />
  </svg>;
}
