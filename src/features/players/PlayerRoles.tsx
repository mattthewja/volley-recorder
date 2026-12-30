import { useEffect, useId, useRef, useState } from "react";
import type { RoleChange, TeamRoleChange } from "../../desktop/contracts";
import type { Role, TeamRole } from "../../model/roster";
import { ActionDialog } from "../../ui/ActionDialog";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { TeamRoles } from "./TeamRoles";

export type RoleCatalog = "positions" | "team_roles";

type Props = {
  roles: Role[];
  teamRoles: TeamRole[];
  busy: boolean;
  onChange: (change: RoleChange) => Promise<string | null>;
  onTeamRoleChange: (change: TeamRoleChange) => Promise<string | null>;
  onBack: () => void;
  backLabel: string;
};

export function PlayerRoles({ roles, teamRoles, busy, onChange, onTeamRoleChange, onBack, backLabel, modal,
  initialCatalog = "positions" }: Props & { modal?: boolean; initialCatalog?: RoleCatalog }) {
  const [catalog, setCatalog] = useState(initialCatalog);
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

  const positions = <>
    <header className="section-heading">
      <h3>Volleyball positions</h3>
      <button type="button" className="primary" disabled={busy} onClick={() => setEditing("new")}>New position…</button>
    </header>
    <p>Position colors appear on court cards and preferred-position badges.</p>
    {!roles.length && <p>No positions yet.</p>}
    <ul className="role-list">
      {roles.map((role) => <li key={role.id} className="section-heading">
        <span><span className="role-color-swatch" style={{ backgroundColor: role.color }} aria-hidden="true" />
          {role.name}{role.short_name && <small className="role-short-name">{role.short_name}</small>}</span>
        <div className="toolbar">
          <button type="button" disabled={busy} aria-label={`Edit position: ${role.name}`}
            onClick={() => setEditing(role)}>Edit position…</button>
          <ConfirmRemoval label="Remove position…" title={`Remove ${role.name}?`}
            details="This removes the position from the list of choices. Existing assignments and recorded matches keep their labels."
            confirmLabel="Remove position" busy={busy} onConfirm={() => onChange({ kind: "delete", id: role.id })} />
        </div>
      </li>)}
    </ul>
    {editing && <ActionDialog title={editing === "new" ? "New position" : `Edit ${editing.name}`}
      submitLabel={editing === "new" ? "Add position" : "Save position"} onClose={() => setEditing(undefined)}
      onSave={async (fields) => {
        const name = String(fields.get("name") ?? "").trim();
        const short_name = String(fields.get("short_name") ?? "").trim() || null;
        const color = String(fields.get("color") ?? "");
        if (!name) return "Enter a position name.";
        const failure = await onChange(editing === "new"
          ? { kind: "add", name, short_name, color }
          : { kind: "rename", id: editing.id, name, short_name, color });
        if (!failure?.startsWith("Duplicate role: ")) return failure;
        const message = failure.slice("Duplicate role: ".length);
        setConflict(message);
        return message;
      }}>
      <label>Position name <input name="name" defaultValue={editing === "new" ? "" : editing.name} required autoFocus /></label>
      <small>To use a position as a preferred position, keep its name to 40 characters or fewer.</small>
      <label>Short name (optional)
        <input name="short_name" defaultValue={editing === "new" ? "" : editing.short_name ?? ""} />
      </label>
      <small>Shown on player cards when space is limited. Leave blank to use the full role name.</small>
      <label className="inline">Position color
        <input type="color" name="color" defaultValue={editing === "new" ? "#64748b" : editing.color} />
      </label>
    </ActionDialog>}
    <dialog ref={notice} role="alertdialog" aria-labelledby={noticeTitle} aria-describedby={noticeDescription}
      onClose={() => setConflict("")}>
      <h2 id={noticeTitle}>Position name or short name already in use</h2>
      <p id={noticeDescription}>{conflict}</p>
      <div className="toolbar"><button type="button" autoFocus onClick={() => notice.current?.close()}>OK</button></div>
    </dialog>
  </>;

  const content = <>
    <button type="button" disabled={busy} onClick={back}>{backLabel}</button>
    <h2 id={titleId} ref={heading} tabIndex={-1}>Positions and team roles</h2>
    <div className="toolbar" role="group" aria-label="Role catalogs">
      <button type="button" disabled={busy} aria-pressed={catalog === "positions"}
        onClick={() => setCatalog("positions")}>Volleyball positions</button>
      <button type="button" disabled={busy} aria-pressed={catalog === "team_roles"}
        onClick={() => setCatalog("team_roles")}>Team roles</button>
    </div>
    {catalog === "positions" ? positions : <TeamRoles roles={teamRoles} busy={busy} onChange={onTeamRoleChange} />}
  </>;

  if (modal) return <dialog ref={dialog} className="player-roles-dialog" aria-labelledby={titleId} onCancel={(event) => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    if (!busy) back();
  }}>{content}</dialog>;
  return <section className="panel player-roles-page" aria-labelledby={titleId}>{content}</section>;
}
