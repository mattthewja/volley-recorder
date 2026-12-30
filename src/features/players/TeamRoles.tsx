import { useState } from "react";
import type { TeamRoleChange } from "../../desktop/contracts";
import type { TeamRole } from "../../model/roster";
import { ActionDialog } from "../../ui/ActionDialog";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import type { Notify } from "../../ui/Toast";

export function TeamRoles({ roles, busy, onChange, notify }: {
  roles: TeamRole[];
  busy: boolean;
  onChange: (change: TeamRoleChange) => Promise<string | null>;
  notify: Notify;
}) {
  const [editing, setEditing] = useState<"new" | TeamRole>();

  return <>
    <header className="section-heading">
      <h3>Team roles</h3>
      <button type="button" className="primary" disabled={busy} onClick={() => setEditing("new")}>New team role…</button>
    </header>
    <p>Team roles describe how a player fits into a season’s roster.</p>
    {!roles.length && <p>No team roles yet.</p>}
    <ul className="role-list">
      {roles.map((role) => <li key={role.id} className="section-heading">
        <span>{role.name}</span>
        <div className="toolbar">
          <button type="button" disabled={busy} aria-label={`Edit team role: ${role.name}`}
            onClick={() => setEditing(role)}>Edit team role…</button>
          <ConfirmRemoval label="Remove team role…" title={`Remove ${role.name}?`}
            details="This removes the team role from the list of choices. Existing season assignments keep their label."
            confirmLabel="Remove team role" busy={busy} onConfirm={async () => {
              const failure = await onChange({ kind: "delete", id: role.id });
              if (!failure) notify(`“${role.name}” was removed from Team roles.`);
              return failure;
            }} />
        </div>
      </li>)}
    </ul>
    {editing && <ActionDialog toastErrors title={editing === "new" ? "New team role" : `Edit team role · ${editing.name}`}
      submitLabel={editing === "new" ? "Add team role" : "Save team role"} onClose={() => setEditing(undefined)}
      onSave={async (fields) => {
        const name = String(fields.get("name") ?? "").trim();
        const failure = await onChange(editing === "new" ? { kind: "add", name } : { kind: "rename", id: editing.id, name });
        if (failure) return failure;
        notify(editing === "new" ? `“${name}” was added to Team roles.` : `Team role “${name}” saved.`);
        return null;
      }}>
      <label>Team role name <input name="name" defaultValue={editing === "new" ? "" : editing.name} required autoFocus /></label>
    </ActionDialog>}
  </>;
}
