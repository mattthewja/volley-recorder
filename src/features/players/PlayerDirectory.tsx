import { useEffect, useRef, useState } from "react";
import { desktop } from "../../desktop/client";
import type { DirectoryChange, Overview, RecordRemoval } from "../../desktop/contracts";
import type { Player, RosterDetails, RosterField, Season } from "../../model/roster";
import { defaultSourceId, eligibleSources, rosterFields } from "./rosterCopy";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { CreateRecordDialog } from "../../ui/CreateRecordDialog";
import { Jersey } from "../../ui/Jersey";
import { PlayerProfileFields, readPlayerProfile } from "./PlayerDetails";

type PlayerContext = {
  overview: Overview;
  target?: Season;
  busy: boolean;
  onChange: (change: DirectoryChange) => Promise<boolean>;
};

export function PlayerDirectory({ overview, busy, onOpen, onCreated, onRoles, onManageRoles }: Pick<PlayerContext, "overview" | "busy"> & {
  onOpen: (playerId: number) => void;
  onCreated: (playerId: number) => void;
  onRoles: () => void;
  onManageRoles: () => void;
}) {
  const [create, setCreate] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const visiblePlayers = overview.players.filter(({ archived }) => !archived || showArchived);

  return <section aria-labelledby="players-heading">
    <h2 id="players-heading">Players</h2>
    <div className="toolbar">
      <button disabled={busy} onClick={() => setCreate(true)}>New player…</button>
      <button disabled={busy} onClick={onRoles}>Manage roles</button>
      <label className="inline">
        <input type="checkbox" checked={showArchived} disabled={busy} onChange={(event) => setShowArchived(event.target.checked)} />
        Show archived players
      </label>
    </div>
    <ul className="directory-list" aria-label="Player directory">
      {visiblePlayers.map((player) => <li key={player.id}><button className="text-button" disabled={busy}
        onClick={() => onOpen(player.id)}>
        {player.name} <small>· Player {player.id}{player.archived && " · Archived"}</small>
      </button></li>)}
    </ul>
    {create && <CreateRecordDialog title="New player" onClose={() => setCreate(false)} onCreated={onCreated}
      onCreate={(fields) => desktop.setup({ kind: "player", profile: readPlayerProfile(fields) })}>
      <PlayerProfileFields roles={overview.roles} onManageRoles={onManageRoles} />
    </CreateRecordDialog>}
  </section>;
}

export function PlayerManagement({ player, overview, target, busy, onChange, onRemove }: PlayerContext & {
  player: Player;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
}) {
  const [copyOpen, setCopyOpen] = useState(false);
  const [profileStatus, setProfileStatus] = useState("");
  const memberships = overview.memberships.filter(({ player_id }) => player_id === player.id);
  const membership = memberships.find(({ season_id }) => season_id === target?.id);
  const sources = target && !player.archived ? eligibleSources(target, overview.seasons, memberships) : [];

  return <>
    {profileStatus && <p role="status">{profileStatus}</p>}
    <div className="toolbar">
      <button disabled={busy} onClick={async () => {
        const archived = !player.archived;
        if (await onChange({ kind: "archive_player", player_id: player.id, archived })) {
          setProfileStatus(`${player.name} ${archived ? "archived" : "restored"}.`);
        }
      }}>{player.archived ? "Restore player" : "Archive player"}</button>
      <ConfirmRemoval label="Delete player…" title={`Delete ${player.name} permanently?`}
        details={`This removes player ${player.id}’s profile, memberships, and recorded counts and notes from every season and match. Past team totals can change. Other players’ records stay intact. Undo cannot restore this player.`}
        confirmLabel="Delete player permanently" busy={busy}
        onConfirm={() => onRemove({ kind: "player", player_id: player.id, expected_name: player.name })} />
      {target && <>
        {membership ? <ConfirmRemoval key={`${target.id}:${player.id}`} label="Remove from season roster…"
          title={`Remove ${player.name} from ${target.name}?`}
          details="This removes their membership and season details. Their profile, existing match rosters, and recorded stats stay intact."
          confirmLabel="Remove from season roster" busy={busy}
          onConfirm={() => onRemove({ kind: "membership", player_id: player.id, season_id: target.id })} />
        : <button disabled={busy || player.archived} onClick={() => void onChange({
          kind: "add_membership", player_id: player.id, season_id: target.id,
        })}>Add to season without copying</button>}
        {sources.length > 0 && <button disabled={busy} onClick={() => setCopyOpen(true)}>Copy from season…</button>}
        {copyOpen && sources.length > 0 && <CopyDetails key={`${player.id}:${target.id}`}
          player={player} target={target} current={membership?.details ?? null}
          sources={sources} busy={busy} onChange={onChange} onClose={() => setCopyOpen(false)} />}
      </>}
    </div>
  </>;
}

function CopyDetails({ player, target, current, sources, busy, onChange, onClose }: {
  player: Player;
  target: Season;
  current: RosterDetails | null;
  sources: ReturnType<typeof eligibleSources>;
  busy: boolean;
  onChange: PlayerContext["onChange"];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sourceId, setSourceId] = useState(() => defaultSourceId(sources));
  const [fields, setFields] = useState<RosterField[]>(rosterFields.map(([id]) => id));
  const [error, setError] = useState("");
  const source = sources.find(({ season }) => String(season.id) === sourceId);
  useEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog ref={dialog} aria-labelledby="copy-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }}>
    <h2 id="copy-title">Copy details for {player.name}</h2>
    <p>Target: {target.name} · {target.start_date}. Review any values that will be replaced.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <label>Source season
      <select value={sourceId} disabled={busy} onChange={(event) => setSourceId(event.target.value)}>
        <option value="">Choose a source season</option>
        {sources.map(({ season }) => <option key={season.id} value={season.id}>{season.name} · {season.start_date}</option>)}
      </select>
    </label>
    {source && <>
      <div className="toolbar">
        <button disabled={busy} onClick={() => setFields(rosterFields.map(([id]) => id))}>Select all fields</button>
        <button disabled={busy} onClick={() => setFields([])}>Clear field selection</button>
      </div>
      <table>
        <thead><tr><th scope="col">Copy field</th><th scope="col">Current</th><th scope="col">From source</th></tr></thead>
        <tbody>{rosterFields.map(([id, label]) => <tr key={id}>
          <th scope="row"><label className="inline">
            <input type="checkbox" checked={fields.includes(id) && source.details[id] !== null}
              disabled={busy || source.details[id] === null} onChange={(event) => {
                const checked = event.target.checked;
                setFields((previous) => checked ? [...previous, id] : previous.filter((field) => field !== id));
              }} />{label}
          </label></th>
          <td>{id === "jersey" && current?.jersey ? <Jersey number={current.jersey} /> : current?.[id] ?? "—"}</td>
          <td>{id === "jersey" && source.details.jersey ? <Jersey number={source.details.jersey} /> : source.details[id] ?? "No value"}</td>
        </tr>)}</tbody>
      </table>
    </>}
    <div className="toolbar">
      <button disabled={busy} onClick={onClose}>Cancel</button>
      <button disabled={busy || !source || (current !== null && !fields.some((id) => source.details[id] !== null))}
        onClick={async () => {
          if (!source) return;
          setError("");
          if (await onChange({ kind: "copy_details", player_id: player.id, season_id: target.id,
            source_id: source.season.id, expected_source: source.details, expected_target: current, fields })) {
            onClose();
          } else {
            setError("Copy not saved. Review the source and target again before retrying.");
          }
        }}>{current ? "Apply selected details" : "Add player to season"}</button>
    </div>
  </dialog>;
}
