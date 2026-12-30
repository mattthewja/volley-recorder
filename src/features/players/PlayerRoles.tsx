import { useEffect, useId, useRef, useState } from "react";
import type { NamedRosterOptionChange, RoleChange } from "../../desktop/contracts";
import type { Role, TeamRole, YearOption } from "../../model/roster";
import { ActionDialog } from "../../ui/ActionDialog";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { NamedRosterOptions } from "./NamedRosterOptions";
import { Toast, useToast } from "../../ui/Toast";

export type RoleCatalog = "positions" | "team_roles" | "year_options";

type Props = {
  roles: Role[];
  teamRoles: TeamRole[];
  yearOptions: YearOption[];
  busy: boolean;
  onChange: (change: RoleChange) => Promise<string | null>;
  onTeamRoleChange: (change: NamedRosterOptionChange) => Promise<string | null>;
  onYearOptionChange: (change: NamedRosterOptionChange) => Promise<string | null>;
  onBack: () => void;
  backLabel: string;
};

export function PlayerRoles({ roles, teamRoles, yearOptions, busy, onChange, onTeamRoleChange, onYearOptionChange, onBack, backLabel, modal,
  initialCatalog = "positions" }: Props & { modal?: boolean; initialCatalog?: RoleCatalog }) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [editing, setEditing] = useState<"new" | Role>();
  const toast = useToast();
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
            confirmLabel="Remove position" busy={busy} onConfirm={async () => {
              const failure = await onChange({ kind: "delete", id: role.id });
              if (!failure) toast.notify(`“${role.name}” was removed from Volleyball positions.`);
              return failure;
            }} />
        </div>
      </li>)}
    </ul>
    {editing && <ActionDialog toastErrors title={editing === "new" ? "New position" : `Edit ${editing.name}`}
      submitLabel={editing === "new" ? "Add position" : "Save position"} onClose={() => setEditing(undefined)}
      onSave={async (fields) => {
        const name = String(fields.get("name") ?? "").trim();
        const short_name = String(fields.get("short_name") ?? "").trim() || null;
        const color = String(fields.get("color") ?? "");
        if (!name) return "Enter a position name.";
        const failure = await onChange(editing === "new"
          ? { kind: "add", name, short_name, color }
          : { kind: "rename", id: editing.id, name, short_name, color });
        if (failure) return failure.replace(/^Duplicate role: /, "");
        toast.notify(editing === "new" ? `“${name}” was added to Volleyball positions.` : `Position “${name}” saved.`);
        return null;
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
  </>;

  const content = <>
    <button type="button" disabled={busy} onClick={back}>{backLabel}</button>
    <h2 id={titleId} ref={heading} tabIndex={-1}>Roster options</h2>
    <div className="toolbar" role="group" aria-label="Roster catalogs">
      <button type="button" disabled={busy} aria-pressed={catalog === "positions"}
        onClick={() => setCatalog("positions")}>Volleyball positions</button>
      <button type="button" disabled={busy} aria-pressed={catalog === "team_roles"}
        onClick={() => setCatalog("team_roles")}>Team roles</button>
      <button type="button" disabled={busy} aria-pressed={catalog === "year_options"}
        onClick={() => setCatalog("year_options")}>Year options</button>
    </div>
    {catalog === "positions" && positions}
    {catalog === "team_roles" && <NamedRosterOptions options={teamRoles} singular="team role" title="Team roles"
      description="Team roles describe how a player fits into a season’s roster." busy={busy} onChange={onTeamRoleChange} notify={toast.notify} />}
    {catalog === "year_options" && <NamedRosterOptions options={yearOptions} singular="year option" title="Year options"
      description="Year options describe a player’s academic or program year for a season. Existing labels outside this list stay on the roster until edited."
      busy={busy} onChange={onYearOptionChange} notify={toast.notify} />}
    <Toast {...toast} />
  </>;

  if (modal) return <dialog ref={dialog} className="player-roles-dialog" aria-labelledby={titleId} onCancel={(event) => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    if (!busy) back();
  }}>{content}</dialog>;
  return <section className="panel player-roles-page" aria-labelledby={titleId}>{content}</section>;
}
