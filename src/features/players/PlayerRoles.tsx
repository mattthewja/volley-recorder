import { useEffect, useId, useRef, useState } from "react";
import type { RoleChange } from "../../desktop/contracts";
import type { Role } from "../../model/roster";
import { ActionDialog } from "../../ui/ActionDialog";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";

type Props = {
  roles: Role[];
  busy: boolean;
  onChange: (change: RoleChange) => Promise<string | null>;
  onBack: () => void;
  backLabel: string;
};

export function PlayerRoles({ roles, busy, onChange, onBack, backLabel, modal }: Props & { modal?: boolean }) {
  const [editing, setEditing] = useState<"new" | Role>();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else heading.current?.focus();
  }, [modal]);

  function back() {
    dialog.current?.close();
    onBack();
  }

  const content = <>
    <button type="button" disabled={busy} onClick={back}>{backLabel}</button>
    <header className="section-heading">
      <h2 id={titleId} ref={heading} tabIndex={-1}>Player roles</h2>
      <button type="button" className="primary" disabled={busy} onClick={() => setEditing("new")}>New role…</button>
    </header>
    <p>Manage the choices available for player positions and team roles.</p>
    {!roles.length && <p>No roles yet.</p>}
    <ul className="role-list">
      {roles.map((role) => <li key={role.id} className="section-heading">
        <span>{role.name}</span>
        <div className="toolbar">
          <button type="button" disabled={busy} aria-label={`Edit role: ${role.name}`}
            onClick={() => setEditing(role)}>Edit role…</button>
          <ConfirmRemoval label="Remove role…" title={`Remove ${role.name}?`}
            details="This removes the role from the list of choices. Existing assignments and recorded matches keep their labels."
            confirmLabel="Remove role" busy={busy} onConfirm={() => onChange({ kind: "delete", id: role.id })} />
        </div>
      </li>)}
    </ul>
    {editing && <ActionDialog title={editing === "new" ? "New role" : `Edit ${editing.name}`}
      submitLabel={editing === "new" ? "Add role" : "Save role"} onClose={() => setEditing(undefined)}
      onSave={(fields) => {
        const name = String(fields.get("name") ?? "").trim();
        if (!name) return Promise.resolve("Enter a role name.");
        return onChange(editing === "new" ? { kind: "add", name } : { kind: "rename", id: editing.id, name });
      }}>
      <label>Role name <input name="name" defaultValue={editing === "new" ? "" : editing.name} required autoFocus /></label>
    </ActionDialog>}
  </>;

  if (modal) return <dialog ref={dialog} className="player-roles-dialog" aria-labelledby={titleId} onCancel={(event) => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    if (!busy) back();
  }}>{content}</dialog>;
  return <section className="panel player-roles-page" aria-labelledby={titleId}>{content}</section>;
}
