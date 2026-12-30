import { useState } from "react";
import type { NamedRosterOptionChange } from "../../desktop/contracts";
import { ActionDialog } from "../../ui/ActionDialog";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import type { Notify } from "../../ui/Toast";

type Option = { id: number; name: string };

export function NamedRosterOptions({ options, singular, title, description, busy, onChange, notify }: {
  options: Option[];
  singular: string;
  title: string;
  description: string;
  busy: boolean;
  onChange: (change: NamedRosterOptionChange) => Promise<string | null>;
  notify: Notify;
}) {
  const [editing, setEditing] = useState<"new" | Option>();

  return <>
    <header className="section-heading">
      <h3>{title}</h3>
      <button type="button" className="primary" disabled={busy} onClick={() => setEditing("new")}>New {singular}…</button>
    </header>
    <p>{description}</p>
    {!options.length && <p>No {title.toLowerCase()} yet.</p>}
    <ul className="role-list">
      {options.map((option) => <li key={option.id} className="section-heading">
        <span>{option.name}</span>
        <div className="toolbar">
          <button type="button" disabled={busy} aria-label={`Edit ${singular}: ${option.name}`}
            onClick={() => setEditing(option)}>Edit {singular}…</button>
          <ConfirmRemoval label={`Remove ${singular}…`} title={`Remove ${option.name}?`}
            details="This removes the option from the list of choices. Existing season assignments keep their label."
            confirmLabel={`Remove ${singular}`} busy={busy} onConfirm={async () => {
              const failure = await onChange({ kind: "delete", id: option.id });
              if (!failure) notify(`“${option.name}” was removed from ${title}.`);
              return failure;
            }} />
        </div>
      </li>)}
    </ul>
    {editing && <ActionDialog toastErrors title={editing === "new" ? `New ${singular}` : `Edit ${singular} · ${editing.name}`}
      submitLabel={`${editing === "new" ? "Add" : "Save"} ${singular}`} onClose={() => setEditing(undefined)}
      onSave={async (fields) => {
        const name = String(fields.get("name") ?? "").trim();
        const failure = await onChange(editing === "new" ? { kind: "add", name } : { kind: "rename", id: editing.id, name });
        if (failure) return failure;
        notify(editing === "new" ? `“${name}” was added to ${title}.` : `“${name}” saved.`);
        return null;
      }}>
      <label>Name <input name="name" defaultValue={editing === "new" ? "" : editing.name} required autoFocus /></label>
      {editing !== "new" && <p>Renaming this option updates existing season assignments that use it.</p>}
    </ActionDialog>}
  </>;
}
