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
  const [conflict, setConflict] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const notice = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const noticeTitle = useId();
  const noticeDescription = useId();
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else heading.current?.focus();
  }, [modal]);
  useEffect(() => {
    if (conflict && !notice.current?.open) notice.current?.showModal();
  }, [conflict]);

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
        <span><span className="role-color-swatch" style={{ backgroundColor: role.color }} aria-hidden="true" />
          {role.name}{role.short_name && <small className="role-short-name">{role.short_name}</small>}</span>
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
      onSave={async (fields) => {
        const name = String(fields.get("name") ?? "").trim();
        const short_name = String(fields.get("short_name") ?? "").trim() || null;
        const color = String(fields.get("color") ?? "");
        if (!name) return "Enter a role name.";
        const failure = await onChange(editing === "new"
          ? { kind: "add", name, short_name, color }
          : { kind: "rename", id: editing.id, name, short_name, color });
        if (!failure?.startsWith("Duplicate role: ")) return failure;
        const message = failure.slice("Duplicate role: ".length);
        setConflict(message);
        return message;
      }}>
      <label>Role name <input name="name" defaultValue={editing === "new" ? "" : editing.name} required autoFocus /></label>
      <small>To use a role as a preferred position, keep its name to 40 characters or fewer.</small>
      <label>Short name (optional)
        <input name="short_name" defaultValue={editing === "new" ? "" : editing.short_name ?? ""} />
      </label>
      <small>Shown on player cards when space is limited. Leave blank to use the full role name.</small>
      <label className="inline">Role color
        <input type="color" name="color" defaultValue={editing === "new" ? "#64748b" : editing.color} />
      </label>
    </ActionDialog>}
    <dialog ref={notice} role="alertdialog" aria-labelledby={noticeTitle} aria-describedby={noticeDescription}
      onClose={() => setConflict("")}>
      <h2 id={noticeTitle}>Role name or short name already in use</h2>
      <p id={noticeDescription}>{conflict}</p>
      <div className="toolbar"><button type="button" autoFocus onClick={() => notice.current?.close()}>OK</button></div>
    </dialog>
  </>;

  if (modal) return <dialog ref={dialog} className="player-roles-dialog" aria-labelledby={titleId} onCancel={(event) => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    if (!busy) back();
  }}>{content}</dialog>;
  return <section className="panel player-roles-page" aria-labelledby={titleId}>{content}</section>;
}
