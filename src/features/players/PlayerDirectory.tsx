import { useEffect, useRef, useState } from "react";
import { desktop } from "../../desktop/client";
import type { DirectoryChange, Overview, RecordRemoval } from "../../desktop/contracts";
import type { Player, RosterDetails, RosterField, Season } from "../../model/roster";
import { defaultSourceId, eligibleSources, rosterFields } from "./rosterCopy";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { CreateRecordDialog } from "../../ui/CreateRecordDialog";
import { Jersey } from "../../ui/Jersey";
import { PositionBadge } from "../../ui/PositionBadge";
import { nextTableSort, RecordActions, RecordActionsHeading, RecordLink, RecordRow, SortHeading, type TableSort } from "../../ui/RecordTable";
import type { Notify } from "../../ui/Toast";
import { nameFields, PlayerProfileFields, profileFields, readPlayerProfile } from "./PlayerDetails";
import { PlayerFilterChoices } from "./PlayerFilterChoices";
import { searchTerms, searchText } from "./playerSearch";
import { RemoveSeasonMembership } from "./RemoveSeasonMembership";

type PlayerContext = {
  overview: Overview;
  busy: boolean;
  onChange: (change: DirectoryChange) => Promise<boolean>;
};

type NameField = typeof nameFields[number][0];
type SortField = typeof profileFields[number][0];
const alphabetic = new Intl.Collator(undefined, { sensitivity: "base" });

export function PlayerDirectory({ overview, busy, heading = "Players", onOpen, onEdit, onCreated, onRoles, onManageRoles }: Pick<PlayerContext, "overview" | "busy"> & {
  heading?: string;
  onOpen: (playerId: number) => void;
  onEdit: (playerId: number) => void;
  onCreated: (playerId: number) => void;
  onRoles: () => void;
  onManageRoles: () => void;
}) {
  const [create, setCreate] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [names, setNames] = useState<Partial<Record<NameField, string>>>({});
  const [positions, setPositions] = useState<(string | null)[]>([]);
  const [sort, setSort] = useState<TableSort<SortField>>({ column: "last_name", descending: false });
  const terms = searchTerms(search);
  const positionChoices = new Map<string, { label: string; color?: string }>();
  for (const { name, color } of overview.roles) positionChoices.set(searchText(name), { label: name, color });
  for (const { preferred_position } of overview.players) {
    if (preferred_position && !positionChoices.has(searchText(preferred_position))) {
      positionChoices.set(searchText(preferred_position), { label: preferred_position });
    }
  }
  for (const position of positions) {
    if (position !== null && !positionChoices.has(position)) positionChoices.set(position, { label: position });
  }
  const positionOptions = [...positionChoices].sort(([, a], [, b]) => alphabetic.compare(a.label, b.label))
    .map(([value, { label }]) => ({ value, label }));
  const visiblePlayers = overview.players.filter((player) => {
    if (player.archived && !showArchived) return false;
    const position = searchText(player.preferred_position) || null;
    if (positions.length && !positions.includes(position)) return false;
    const fullName = nameFields.map(([field]) => searchText(player[field])).join(" ");
    return terms.every((term) => fullName.includes(term)) &&
      nameFields.every(([field]) => searchText(player[field]).startsWith(searchText(names[field])));
  }).sort((left, right) => {
    const a = left[sort.column];
    const b = right[sort.column];
    if (Boolean(a) !== Boolean(b)) return a ? -1 : 1;
    const order = alphabetic.compare(a ?? "", b ?? "");
    return (sort.descending ? -order : order) || alphabetic.compare(left.name, right.name) || left.id - right.id;
  });
  const filteringNames = Object.values(names).some((name) => searchText(name));
  const filtering = terms.length > 0 || filteringNames || positions.length > 0;
  return <section aria-labelledby="players-heading">
    <h2 id="players-heading">{heading}</h2>
    <div className="toolbar directory-actions">
      <button disabled={busy} onClick={() => setCreate(true)}>New player…</button>
      <button disabled={busy} onClick={onRoles}>Manage roles</button>
      <label className="inline">
        <input type="checkbox" checked={showArchived} disabled={busy} onChange={(event) => setShowArchived(event.target.checked)} />
        Show archived players
      </label>
    </div>
    <div className="toolbar player-filters" role="group" aria-label="Player filters">
      <label className="inline player-search">Search player names
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <details>
        <summary>Name fields{filteringNames && " (filtered)"}</summary>
        <div className="player-filter-options">
          {nameFields.map(([field, label]) => <label key={field}>{label} starts with
            <input type="search" value={names[field] ?? ""} onChange={(event) =>
              setNames({ ...names, [field]: event.target.value })} />
          </label>)}
        </div>
      </details>
      <PlayerFilterChoices title="Preferred positions"
        options={[{ value: null, label: "No preferred position" }, ...positionOptions]}
        selected={positions} onChange={setPositions} />
      <button type="button" disabled={!filtering} onClick={() => {
        setSearch("");
        setNames({});
        setPositions([]);
      }}>Clear filters</button>
    </div>
    <p className="player-filter-count" role="status">{visiblePlayers.length} {visiblePlayers.length === 1 ? "player" : "players"}</p>
    <div className="grid-scroll directory-table" role="region" aria-label="Player directory" tabIndex={0}>
      <table aria-label="Player directory">
        <thead><tr>
          {profileFields.map(([field, label]) => <SortHeading key={field} label={label} disabled={busy}
            direction={sort.column === field ? sort.descending ? "descending" : "ascending" : undefined}
            onSort={() => setSort(nextTableSort(sort, field))} />)}
          <RecordActionsHeading />
        </tr></thead>
        <tbody>
          {visiblePlayers.map((player) => {
            const position = player.preferred_position;
            const color = positionChoices.get(searchText(position))?.color;
            const label = `${player.name} · Player ${player.id}`;
            return <RecordRow key={player.id} busy={busy} onOpen={() => onOpen(player.id)}>
              <th scope="row"><RecordLink label={label} busy={busy} onOpen={() => onOpen(player.id)}>{player.first_name}</RecordLink>
                {player.archived && <small> · Archived</small>}
              </th>
              <td>{player.middle_name ?? "–"}</td>
              <td>{player.last_name ?? "–"}</td>
              <td>{position ? <PositionBadge position={position} color={color} /> : "–"}</td>
              <td className="roster-row-tools"><RecordActions label={label} busy={busy}
                actions={[{ label: "Edit player profile", run: () => onEdit(player.id) }]} /></td>
            </RecordRow>;
          })}
          {!visiblePlayers.length && <tr><td colSpan={profileFields.length + 1}>
            {filtering ? "No players match these filters." : "No players to display."}
          </td></tr>}
        </tbody>
      </table>
    </div>
    {create && <CreateRecordDialog title="New player" onClose={() => setCreate(false)} onCreated={onCreated}
      onCreate={(fields) => desktop.setup({ kind: "player", profile: readPlayerProfile(fields) })}>
      <PlayerProfileFields roles={overview.roles} onManageRoles={onManageRoles} />
    </CreateRecordDialog>}
  </section>;
}

type ProfileActionProps = {
  player: Player;
  busy: boolean;
  onChange: PlayerContext["onChange"];
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
  notify: Notify;
};

export function PlayerProfileActions({ player, busy, onChange, onRemove, notify }: ProfileActionProps) {
  return <>
    <button type="button" disabled={busy} onClick={async () => {
      const archived = !player.archived;
      if (await onChange({ kind: "archive_player", player_id: player.id, archived })) {
        notify(`${player.name} ${archived ? "archived" : "restored"}.`);
      }
    }}>{player.archived ? "Restore player" : "Archive player"}</button>
    <ConfirmRemoval label="Delete player…" title={`Delete ${player.name} permanently?`}
      details={`This removes player ${player.id}’s profile, memberships, and recorded counts and notes from every season and match. Past team totals can change. Other players’ records stay intact. Undo cannot restore this player.`}
      confirmLabel="Delete player permanently" busy={busy}
      onConfirm={() => onRemove({ kind: "player", player_id: player.id, expected_name: player.name })} />
  </>;
}

export function PlayerSeasonDetails({ player, overview, initialSeasonId, busy, onChange, onRemove, onEditSeason }: PlayerContext & {
  player: Player;
  initialSeasonId?: number;
  onRemove: ProfileActionProps["onRemove"];
  onEditSeason: (seasonId: number) => void;
}) {
  const memberships = overview.memberships.filter(({ player_id }) => player_id === player.id);
  const defaultSeason = overview.seasons.find(({ id }) => memberships.some(({ season_id }) => season_id === id));
  const [seasonId, setSeasonId] = useState(initialSeasonId ?? defaultSeason?.id);
  const [copyOpen, setCopyOpen] = useState(false);
  const target = overview.seasons.find(({ id }) => seasonId === id);
  const membership = memberships.find(({ season_id }) => season_id === target?.id);
  const sources = target && !player.archived ? eligibleSources(target, overview.seasons, memberships) : [];

  return <section className="panel player-season-details" aria-label="Player season details">
    <div className="toolbar">
      <h3>Season details</h3>
      {overview.seasons.length > 0 && <label className="inline">Season
        <select value={target?.id ?? ""} disabled={busy} onChange={(event) => {
          setCopyOpen(false);
          setSeasonId(Number(event.target.value) || undefined);
        }}>
          <option value="">Choose a season</option>
          {overview.seasons.map(({ id, name, start_date }) => <option key={id} value={id}>{name} · {start_date}</option>)}
        </select>
      </label>}
    </div>
    {target ? <>
      {membership ? <dl className="detail-grid">{rosterFields.map(([id, label]) =>
        <div key={id}><dt>{id === "position" ? "Season position" : label}</dt><dd>
          {id === "jersey" && membership.details.jersey ? <Jersey number={membership.details.jersey} /> : membership.details[id] ?? "—"}
        </dd></div>,
      )}</dl> : <p>Not on this season roster.</p>}
      <div className="toolbar">
        {membership && <button type="button" disabled={busy} onClick={() => onEditSeason(target.id)}>Edit season details</button>}
        {membership ? <RemoveSeasonMembership key={`${target.id}:${player.id}`} playerId={player.id}
          playerLabel={player.name} season={target} busy={busy} onRemove={onRemove} />
        : <button disabled={busy || player.archived} onClick={() => void onChange({
          kind: "add_membership", player_id: player.id, season_id: target.id,
        })}>Add to season without copying</button>}
        {sources.length > 0 && <button disabled={busy} onClick={() => setCopyOpen(true)}>Copy from season…</button>}
        {copyOpen && sources.length > 0 && <CopyDetails key={`${player.id}:${target.id}`}
          player={player} target={target} current={membership?.details ?? null}
          sources={sources} busy={busy} onChange={onChange} onClose={() => setCopyOpen(false)} />}
      </div>
    </> : overview.seasons.length === 0 ? <p>No seasons yet.</p> : null}
  </section>;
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
