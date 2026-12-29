import { useState } from "react";
import type { Overview, RoleChange } from "../../desktop/contracts";
import type { Preferences } from "../../model/preferences";
import type { Shortcuts } from "../../model/recording";
import type { Role } from "../../model/roster";
import { ActionDialog } from "../../ui/ActionDialog";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { ShortcutSettings } from "./ShortcutSettings";

export function Settings({ data, busy, onPreferences, onShortcuts, onRole }: {
  data: Overview;
  busy: boolean;
  onPreferences: (preferences: Preferences) => Promise<boolean>;
  onShortcuts: (shortcuts: Shortcuts) => void;
  onRole: (change: RoleChange) => Promise<string | null>;
}) {
  const [draft, setDraft] = useState(data.preferences);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<"new" | Role>();

  function update(change: Partial<Preferences>) {
    setSaved(false);
    setDraft((current) => ({ ...current, ...change }));
  }

  return <>
    <section className="panel">
      <h2>Settings</h2>
      <form className="preferences-form" onSubmit={async (event) => {
        event.preventDefault();
        setSaved(await onPreferences(draft));
      }}>
        <div className="toolbar">
          <label>Theme <select value={draft.theme} disabled={busy} onChange={(event) => {
            const theme = event.target.value;
            if (theme === "system" || theme === "light" || theme === "dark") update({ theme });
          }}>
            <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
          </select></label>
          <label>Interface size <select value={draft.interface_size} disabled={busy} onChange={(event) => {
            const size = event.target.value;
            if (size === "small" || size === "standard" || size === "large") update({ interface_size: size });
          }}>
            <option value="small">Small</option><option value="standard">Standard</option><option value="large">Large</option>
          </select></label>
        </div>
        <label className="inline"><input type="checkbox" checked={draft.animations} disabled={busy}
          onChange={(event) => update({ animations: event.target.checked })} />Animate view changes</label>
        <label className="inline"><input type="checkbox" checked={draft.sounds} disabled={busy}
          onChange={(event) => update({ sounds: event.target.checked })} />Play feedback sounds</label>
        <div className="toolbar">
          <button className="primary" disabled={busy}>Save preferences</button>
          {saved && <span role="status">Preferences saved</span>}
        </div>
      </form>
    </section>
    <ShortcutSettings saved={data.shortcuts} busy={busy} onSave={onShortcuts} />
    <section className="panel">
      <header className="section-heading"><h2>Player roles</h2>
        <button className="primary" disabled={busy} onClick={() => setEditing("new")}>New role…</button>
      </header>
      <ul className="role-list">
        {data.roles.map((role) => <li key={role.id} className="section-heading">
          <span>{role.name}</span>
          <div className="toolbar">
            <button disabled={busy} onClick={() => setEditing(role)}>Edit role…</button>
            <ConfirmRemoval label="Remove role…" title={`Remove ${role.name}?`}
              details="This removes the role from the list of choices. Existing assignments and recorded matches keep their labels."
              confirmLabel="Remove role" busy={busy} onConfirm={() => onRole({ kind: "delete", id: role.id })} />
          </div>
        </li>)}
      </ul>
    </section>
    {editing && <ActionDialog title={editing === "new" ? "New role" : `Edit ${editing.name}`}
      submitLabel={editing === "new" ? "Add role" : "Save role"} onClose={() => setEditing(undefined)}
      onSave={(fields) => {
        const name = String(fields.get("name") ?? "").trim();
        if (!name) return Promise.resolve("Enter a role name.");
        return onRole(editing === "new" ? { kind: "add", name } : { kind: "rename", id: editing.id, name });
      }}>
      <label>Role name <input name="name" defaultValue={editing === "new" ? "" : editing.name} required autoFocus /></label>
    </ActionDialog>}
  </>;
}
