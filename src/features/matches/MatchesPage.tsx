import { useState } from "react";
import type { RunTask } from "../../app/useTask";
import { desktop } from "../../desktop/client";
import type { DirectoryChange, Overview, RecordRemoval } from "../../desktop/contracts";
import type { Season } from "../../model/roster";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { ActionDialog } from "../../ui/ActionDialog";
import { CreateRecordDialog } from "../../ui/CreateRecordDialog";
import type { Notify } from "../../ui/Toast";
import { PlayerProfileFields, readPlayerProfile } from "../players/PlayerDetails";
import type { ReportSelection } from "../players/reportSelection";
import { BulkRosterCopy } from "../players/BulkRosterCopy";
import { MatchSetupRoster, matchRosterCandidates } from "./MatchRoster";
import { SeasonRoster } from "./SeasonRoster";

type Props = {
  overview: Overview;
  season?: Season;
  busy: boolean;
  run: RunTask;
  reload: () => Promise<Overview>;
  onSeason: (id: number) => void;
  onEditSeason: (id: number) => void;
  onPlayerSummary: (playerId: number, seasonId: number, selection?: ReportSelection) => void;
  onEditPlayer: (playerId: number, seasonId: number) => void;
  onOpen: (matchId: number, setId?: number) => Promise<void>;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
  onChange: (change: DirectoryChange) => Promise<string | null>;
  onManageRoles: () => void;
  onManageYears: () => void;
  notify: Notify;
};

export function MatchesPage({ overview, season, busy, run, reload, onSeason, onEditSeason, onPlayerSummary, onEditPlayer, onOpen, onRemove, onChange, onManageRoles, onManageYears, notify }: Props) {
  const [create, setCreate] = useState<"season" | "player" | "match" | "existing" | "copy">();
  const roster = overview.memberships.filter(({ season_id }) => season_id === season?.id);
  const matches = overview.matches.filter(({ season_id }) => season_id === season?.id);
  const candidates = season ? matchRosterCandidates(overview, season.id) : [];
  const rosterIds = new Set(roster.map(({ player_id }) => player_id));
  const available = overview.players.filter(({ id, archived }) => !archived && !rosterIds.has(id));

  return <>
    <section className="season-hero">
      <div className="season-heading">
        <div><span className="eyebrow">Season workspace</span><h2>{season?.name ?? "Season setup"}</h2></div>
        {season && <dl className="season-overview">
          <div><dt>Players</dt><dd>{roster.length}</dd></div>
          <div><dt>Matches</dt><dd>{matches.length}</dd></div>
        </dl>}
      </div>
      <div className="toolbar">
        {season && <label>Current season
          <select value={season.id} disabled={busy} onChange={(event) => onSeason(Number(event.target.value))}>
            {overview.seasons.map(({ id, name, start_date }) => <option key={id} value={id}>{name} · {start_date}</option>)}
          </select>
        </label>}
        <button className="primary" disabled={busy} onClick={() => setCreate("season")}>New season…</button>
        {season && <>
          <button disabled={busy} onClick={() => onEditSeason(season.id)}>Edit season</button>
          <ConfirmRemoval key={season.id} label="Delete season…" title={`Delete ${season.name}?`}
            details={`This permanently removes the season, its ${matches.length} matches, their sets and history, and all season memberships. Player profiles remain in the directory. Undo cannot restore this season.`}
            confirmLabel="Delete season permanently" busy={busy}
            onConfirm={() => onRemove({ kind: "season", season_id: season.id, expected_name: season.name })} />
        </>}
      </div>
    </section>
    {season && <div className="season-content">
      <section className="panel data-panel roster-panel">
        <div className="section-heading"><h2>Season roster</h2>
          <div className="toolbar">
            <button className="primary" disabled={busy} onClick={() => setCreate("existing")}>Add existing players…</button>
            <button disabled={busy} onClick={() => setCreate("player")}>New player…</button>
            <button disabled={busy} onClick={() => setCreate("copy")}>Copy season roster…</button>
            <button disabled={busy} onClick={onManageYears}>Manage year options…</button>
          </div>
        </div>
        <SeasonRoster season={season} seasons={overview.seasons} memberships={roster} players={overview.players} roles={overview.roles} busy={busy}
          onOpen={(playerId, selection) => onPlayerSummary(playerId, season.id, selection)}
          onEdit={(playerId) => onEditPlayer(playerId, season.id)} onRemove={onRemove} />
      </section>
      <section className="panel match-list-panel">
        <div className="section-heading"><h2>Matches</h2>
          <button className="primary" disabled={busy} onClick={() => setCreate("match")}>New match…</button>
        </div>
        <ul className="matches">
          {matches.map((match) => <li key={match.id} data-outcome={match.outcome ?? undefined}>
            <h3>{match.opponent}</h3>
            <p className="match-card-meta">Match {match.number}{match.played_on && ` · ${match.played_on}`}</p>
            {match.completed && <p className="match-card-meta">
              {match.outcome === "won" ? "Won" : match.outcome === "lost" ? "Lost" : match.outcome === "tied" ? "Tied" : "Complete · No result"}
              {match.track_results && (match.tally_override ?? match.calculated_tally) &&
                ` · ${(match.tally_override ?? match.calculated_tally)!.join("–")} sets`}
            </p>}
            <div className="toolbar">
              <button className="match-open" disabled={busy} onClick={() => void run(async () => { await onOpen(match.id); })}>Open match</button>
              <ConfirmRemoval label="Delete match…" title={`Delete the match against ${match.opponent}?`}
                details={`This permanently removes Match ${match.number}, its ${overview.sets.filter(({ match_id }) => match_id === match.id).length} sets, and all its counts, notes, and history. The season roster and player profiles stay intact. Undo cannot restore this match.`}
                confirmLabel="Delete match permanently" busy={busy}
                onConfirm={() => onRemove({ kind: "match", match_id: match.id, expected_name: match.opponent })} />
            </div>
          </li>)}
        </ul>
      </section>
    </div>}
    {create === "season" && <CreateRecordDialog title="New season" onClose={() => setCreate(undefined)}
      onCreate={(fields) => desktop.setup({ kind: "season", name: requiredText(fields, "name"),
        start_date: String(fields.get("start_date")) })}
      onCreated={(id) => void run(async () => { await reload(); onSeason(id); })}>
      <label>Name <input name="name" required autoFocus /></label>
      <label>Start date <input name="start_date" type="date" required /></label>
    </CreateRecordDialog>}
    {create === "player" && season && <CreateRecordDialog title={`New player · ${season.name}`} onClose={() => setCreate(undefined)}
      onCreate={(fields) => desktop.setup({ kind: "player", season_id: season.id, profile: readPlayerProfile(fields) })}
      onCreated={() => void run(async () => { await reload(); notify(`Player added to ${season.name}.`); })}>
      <PlayerProfileFields roles={overview.roles} onManageRoles={onManageRoles} />
    </CreateRecordDialog>}
    {create === "existing" && season && <ActionDialog title={`Add existing players · ${season.name}`} toastErrors
      submitLabel="Add selected players" disabled={!available.length} onClose={() => setCreate(undefined)}
      onSave={async (fields) => {
        const ids = fields.getAll("player_id").map(Number);
        if (!ids.length) return "Select at least one player.";
        const failure = await onChange({ kind: "add_season_players", season_id: season.id, player_ids: ids });
        if (failure) return failure;
        notify(`${ids.length} ${ids.length === 1 ? "player" : "players"} added to ${season.name}.`);
        return null;
      }}>
      {available.length ? <div className="dialog-picker">
        {available.map(({ id, name, preferred_position }) => <label className="inline" key={id}>
          <input type="checkbox" name="player_id" value={id} />
          {name} · Player {id}{preferred_position && ` · ${preferred_position}`}
        </label>)}
      </div> : <p>No available directory players to add.</p>}
    </ActionDialog>}
    {create === "copy" && season && <BulkRosterCopy target={season} overview={overview} busy={busy}
      onChange={onChange} onClose={(count) => {
        setCreate(undefined);
        if (count !== undefined) notify(`${count} ${count === 1 ? "player" : "players"} copied to ${season.name}.`);
      }} />}
    {create === "match" && season && <CreateRecordDialog title="New match" onClose={() => setCreate(undefined)}
      onCreate={(fields) => desktop.setup({ kind: "match", season_id: season.id, opponent: requiredText(fields, "opponent"),
        played_on: String(fields.get("date")) || null, player_ids: fields.getAll("player_id").map(Number),
        track_results: fields.has("track_results") })}
      onCreated={(id) => void run(async () => {
        const fresh = await reload();
        const set = fresh.sets.find((candidate) => candidate.id === id);
        if (!set) throw new Error("The new set could not be loaded.");
        await onOpen(set.match_id, set.id);
      })}>
      <label>Opponent <input name="opponent" required autoFocus /></label>
      <label>Date (optional) <input name="date" type="date" /></label>
      <label className="inline"><input name="track_results" type="checkbox" defaultChecked />Track scores and results</label>
      <MatchSetupRoster players={candidates} />
    </CreateRecordDialog>}
  </>;
}

function requiredText(fields: FormData, name: "name" | "opponent") {
  const value = String(fields.get(name) ?? "").trim();
  if (!value) throw new Error(name === "opponent" ? "Enter an opponent." : "Enter a name.");
  return value;
}
