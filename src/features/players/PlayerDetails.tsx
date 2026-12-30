import { useState, type FormEvent, type ReactNode } from "react";
import type { DirectoryChange } from "../../desktop/contracts";
import type { Player, PlayerProfile, Role, RosterDetails, Season, SeasonMembership, TeamRole, YearOption } from "../../model/roster";
import { RoleSelect } from "../../ui/RoleSelect";
import { JerseyInput } from "../../ui/Jersey";
import { ActionDialog } from "../../ui/ActionDialog";
import { rosterFields } from "./rosterCopy";

export const nameFields = [
  ["first_name", "First name"],
  ["middle_name", "Middle name"],
  ["last_name", "Last name"],
] as const;

export const profileFields = [
  ...nameFields,
  ["preferred_position", "Preferred position"],
] as const;

export function PlayerProfileFields({ profile, roles, onManageRoles }: {
  profile?: PlayerProfile; roles: Role[]; onManageRoles: () => void;
}) {
  return <>{profileFields.map(([field, label]) => {
    const required = field === "first_name";
    return <label key={field}>{required ? label : `${label} (optional)`}
      {field === "preferred_position" ? <>
        <RoleSelect roles={roles} name={field} current={profile?.[field]} />
        <small>New preferred positions must be 40 characters or fewer.</small>
      </> :
        <input name={field} defaultValue={profile?.[field] ?? ""} required={required} autoFocus={required} />}
    </label>;
  })}<div><button type="button" onClick={onManageRoles}>Manage positions…</button></div></>;
}

export function readPlayerProfile(fields: FormData): PlayerProfile {
  return {
    first_name: String(fields.get("first_name") ?? ""),
    middle_name: String(fields.get("middle_name") ?? "") || null,
    last_name: String(fields.get("last_name") ?? "") || null,
    preferred_position: String(fields.get("preferred_position") ?? "") || null,
  };
}

export function PlayerSummary({ player, players, busy, actions, onEdit, onViewPlayer }: {
  player: Player;
  players: Player[];
  busy: boolean;
  actions: ReactNode;
  onEdit: () => void;
  onViewPlayer: (id: number) => void;
}) {
  return <section className="panel player-profile" aria-label="Player summary">
    <header className="toolbar">
      <h2>{player.name} <small>· Player {player.id}{player.archived && " · Archived"}</small></h2>
      <button disabled={busy} onClick={onEdit}>Edit details</button>
      {actions}
    </header>
    <label className="inline">View player
      <select value={player.id} disabled={busy} onChange={(event) => onViewPlayer(Number(event.target.value))}>
        {players.map(({ id, name, archived }) => <option key={id} value={id}>
          {name} · Player {id}{archived && " · Archived"}
        </option>)}
      </select>
    </label>
    <section>
      <h3>Player profile</h3>
      <dl className="detail-grid">{profileFields.map(([field, label]) =>
        <div key={field}><dt>{label}</dt><dd>{player[field] ?? "—"}</dd></div>,
      )}</dl>
      {player.notes && <><h4>General notes</h4><p className="record-note">{player.notes}</p></>}
    </section>
  </section>;
}

type EditScope = "profile" | number;

export function PlayerEditor({ player, seasons, memberships, initialSeasonId, roles, teamRoles, yearOptions, busy, onSave, onCancel, onManageRoles, onManageTeamRoles, onManageYears }: {
  player: Player;
  seasons: Season[];
  memberships: SeasonMembership[];
  initialSeasonId?: number;
  roles: Role[];
  teamRoles: TeamRole[];
  yearOptions: YearOption[];
  busy: boolean;
  onSave: (change: DirectoryChange) => Promise<boolean>;
  onCancel: () => void;
  onManageRoles: () => void;
  onManageTeamRoles: () => void;
  onManageYears: () => void;
}) {
  const choices = seasons.filter(({ id }) => memberships.some(({ season_id }) => season_id === id));
  const [requestedScope, setScope] = useState<EditScope>(initialSeasonId ?? "profile");
  const [pendingScope, setPendingScope] = useState<EditScope>();
  const [dirty, setDirty] = useState(false);
  const season = choices.find(({ id }) => id === requestedScope);
  const membership = memberships.find(({ season_id }) => season_id === season?.id);
  const scope = season?.id ?? "profile";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const change: DirectoryChange = membership ? {
      kind: "membership", player_id: player.id, season_id: membership.season_id,
      details: Object.fromEntries(rosterFields.map(([id]) => [id, String(fields.get(id) ?? "").trim() || null])) as RosterDetails,
    } : {
      kind: "player", player_id: player.id,
      profile: readPlayerProfile(fields), notes: String(fields.get("notes") ?? ""),
    };
    if (await onSave(change)) onCancel();
  }

  return <section className="editor">
    <h1>Edit details · {player.name}</h1>
    <label className="inline">Editing
      <select value={scope} disabled={busy} onChange={(event) => {
        const next = event.target.value === "profile" ? "profile" : Number(event.target.value);
        if (dirty) setPendingScope(next);
        else setScope(next);
      }}>
        <option value="profile">Player profile</option>
        {choices.map(({ id, name, start_date }) => <option key={id} value={id}>{name} · {start_date}</option>)}
      </select>
    </label>
    <form key={scope} onChange={() => setDirty(true)} onSubmit={(event) => void submit(event)}>
      {!membership && <fieldset disabled={busy}>
        <legend>Player profile</legend>
        <PlayerProfileFields profile={player} roles={roles} onManageRoles={onManageRoles} />
        <label>General notes <textarea name="notes" rows={3} defaultValue={player.notes} /></label>
      </fieldset>}
      {membership && season && <fieldset disabled={busy}>
        <legend>Season details · {season.name}</legend>
        {rosterFields.map(([id, label]) => <label key={id}>{label}
          {id === "jersey" ? <JerseyInput name={id} defaultValue={membership.details[id] ?? ""} /> :
            <RoleSelect name={id} current={membership.details[id]}
              roles={{ position: roles, team_role: teamRoles, year: yearOptions }[id]} />}
        </label>)}
        <div className="toolbar">
          <button type="button" onClick={onManageTeamRoles}>Manage team roles…</button>
          <button type="button" onClick={onManageYears}>Manage year options…</button>
        </div>
      </fieldset>}
      <div className="toolbar">
        <button className="primary" disabled={busy}>Save changes</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
    {pendingScope !== undefined && <ActionDialog title="Discard unsaved changes?" submitLabel="Discard changes"
      onClose={() => setPendingScope(undefined)}
      onSave={async () => {
        setScope(pendingScope);
        setDirty(false);
        return null;
      }}>
      <p>Discard changes here before switching what you’re editing?</p>
    </ActionDialog>}
  </section>;
}
