import type { FormEvent } from "react";
import type { DirectoryChange } from "../../desktop/contracts";
import type { Player, PlayerProfile, Role, RosterDetails, Season, SeasonMembership, TeamRole, YearOption } from "../../model/roster";
import { RoleSelect } from "../../ui/RoleSelect";
import { Jersey, JerseyInput } from "../../ui/Jersey";
import { rosterFields } from "./rosterCopy";

type Details = { player: Player; season?: Season; membership?: SeasonMembership };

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

export function PlayerSummary({ player, players, season, membership, busy, onEdit, onCompare, onViewPlayer }: Details & {
  players: Player[];
  busy: boolean;
  onEdit: () => void;
  onCompare: () => void;
  onViewPlayer: (id: number) => void;
}) {
  return <section className="panel player-profile" aria-label="Player summary">
    <header className="toolbar">
      <h2>{player.name} <small>· Player {player.id}{player.archived && " · Archived"}</small></h2>
      <button disabled={busy} onClick={onEdit}>Edit details</button>
      <button disabled={busy} onClick={onCompare}>Compare</button>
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
    {season && <section>
      <h3>{season.name}</h3>
      {membership ? <dl className="detail-grid">{rosterFields.map(([id, label]) =>
        <div key={id}><dt>{label}</dt><dd>
          {id === "jersey" && membership.details.jersey ? <Jersey number={membership.details.jersey} /> : membership.details[id] ?? "—"}
        </dd></div>,
      )}</dl> : <p>Not on this season roster</p>}
    </section>}
  </section>;
}

export function PlayerEditor({ player, season, membership, roles, teamRoles, yearOptions, busy, onSave, onCancel, onManageRoles, onManageTeamRoles, onManageYears }: Details & {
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
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const change: Extract<DirectoryChange, { kind: "player" }> = {
      kind: "player", player_id: player.id,
      profile: readPlayerProfile(fields), notes: String(fields.get("notes")),
    };
    if (membership) {
      const details = Object.fromEntries(rosterFields.map(([id]) => [id, String(fields.get(id)).trim() || null])) as RosterDetails;
      change.membership = { season_id: membership.season_id, details };
    }
    if (await onSave(change)) onCancel();
  }

  return <section className="editor">
    <h1>Edit details · {player.name}</h1>
    <form onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy}>
        <legend>Player profile</legend>
        <PlayerProfileFields profile={player} roles={roles} onManageRoles={onManageRoles} />
        <label>General notes <textarea name="notes" rows={3} defaultValue={player.notes} /></label>
      </fieldset>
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
  </section>;
}
