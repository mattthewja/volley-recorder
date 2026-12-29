import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Overview } from "../../desktop/contracts";
import type { MatchRosterMember, Role } from "../../model/roster";
import { Jersey, JerseyInput } from "../../ui/Jersey";
import { RoleSelect } from "../../ui/RoleSelect";

type Candidate = { id: number; name: string; jersey: string | null; position: string | null; archived: boolean };

export function matchRosterCandidates(overview: Overview, seasonId: number, existing: MatchRosterMember[] = []): Candidate[] {
  const candidates = new Map(overview.memberships.filter(({ season_id }) => season_id === seasonId)
    .map(({ player_id, details }) => [player_id, { jersey: details.jersey, position: details.position }]));
  const existingIds = new Set(existing.map(({ player_id }) => player_id));
  for (const member of existing) candidates.set(member.player_id, { jersey: member.jersey, position: member.position });
  return overview.players.flatMap(({ id, name, archived }) => {
    const details = candidates.get(id);
    return details && (!archived || existingIds.has(id)) ? [{ id, name, archived, ...details }] : [];
  });
}

function candidateLabel(player: Candidate, players: Candidate[]) {
  const needsId = players.some(({ id, name }) => id !== player.id && name === player.name);
  return [
    player.name,
    player.position,
    needsId && `Player ${player.id}`,
    player.archived && "Archived",
  ].filter(Boolean).join(" · ");
}

export function MatchSetupRoster({ players }: { players: Candidate[] }) {
  const [excluded, setExcluded] = useState<Set<number>>(() => new Set());
  return <fieldset className="match-setup-roster">
    <legend>Match roster</legend>
    {players.length ? <>
      <div className="toolbar">
        <button type="button" onClick={() => setExcluded(new Set())}>Select all players</button>
        <button type="button" onClick={() => setExcluded(new Set(players.map(({ id }) => id)))}>Clear selection</button>
      </div>
      <div className="match-roster-choices">
        {players.map((player) => <label className="inline" key={player.id}>
          <input name="player_id" type="checkbox" value={player.id} checked={!excluded.has(player.id)}
            onChange={(event) => {
              const checked = event.target.checked;
              setExcluded((previous) => {
                const next = new Set(previous);
                if (checked) next.delete(player.id);
                else next.add(player.id);
                return next;
              });
            }} />
          {player.jersey && <Jersey number={player.jersey} />}
          <span>{candidateLabel(player, players)}</span>
        </label>)}
      </div>
      <p role="status">{players.filter(({ id }) => !excluded.has(id)).length} selected</p>
    </> : <p>No available players on this season’s roster.</p>}
  </fieldset>;
}

export function MatchRosterEditor({ players, members, roles, setNumber, busy, onSave }: {
  players: Candidate[];
  members: MatchRosterMember[];
  roles: Role[];
  setNumber?: number;
  busy: boolean;
  onSave: (before: MatchRosterMember[], after: MatchRosterMember[]) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" disabled={busy} onClick={() => setOpen(true)}>Edit match roster…</button>
    {open && <RosterDialog players={players} members={members} roles={roles} setNumber={setNumber} busy={busy}
      onSave={onSave} onClose={() => setOpen(false)} />}
  </>;
}

function RosterDialog({ players, members, roles, setNumber, busy, onSave, onClose }: {
  players: Candidate[];
  members: MatchRosterMember[];
  roles: Role[];
  setNumber?: number;
  busy: boolean;
  onSave: (before: MatchRosterMember[], after: MatchRosterMember[]) => Promise<string | null>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [before] = useState(members);
  const [draft, setDraft] = useState(() => players.map((player) => before.find(({ player_id }) => player_id === player.id) ?? {
    player_id: player.id, available: false, jersey: player.jersey, position: player.position,
  }));
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  function update(playerId: number, change: Partial<MatchRosterMember>) {
    setDraft((rows) => rows.map((row) => row.player_id === playerId ? { ...row, ...change } : row));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const error = await onSave(before, draft);
    if (error) setError(error);
    else close();
  }

  return <dialog className="match-roster-dialog" ref={dialog} aria-labelledby="match-roster-heading"
    onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}>
    <h2 id="match-roster-heading">Edit match roster</h2>
    <p>Selected players are available for{setNumber === undefined ? " new sets" : ` Set ${setNumber} and new sets`}.
      {" "}Removing a player from the roster keeps their existing counts and notes available for correction.</p>
    <p>Jersey and position edits apply to this match only.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <form onSubmit={(event) => void submit(event)}>
      <div className="grid-scroll" tabIndex={0} role="region" aria-label="Match roster details">
        <table>
          <thead><tr><th scope="col">Player</th><th scope="col">Available</th><th scope="col">Jersey</th><th scope="col">Position</th></tr></thead>
          <tbody>{draft.map((member) => {
            const player = players.find(({ id }) => id === member.player_id);
            if (!player) return null;
            const label = candidateLabel(player, players);
            const prior = before.find(({ player_id }) => player_id === member.player_id);
            const canEdit = member.available || prior !== undefined;
            return <tr key={member.player_id}>
              <th scope="row">{label}</th>
              <td><input type="checkbox" checked={member.available} disabled={busy || (player.archived && !prior?.available)}
                aria-label={`Available: ${label}`}
                onChange={(event) => update(member.player_id, { available: event.target.checked })} /></td>
              <td><JerseyInput value={member.jersey ?? ""} disabled={busy || !canEdit} aria-label={`Match jersey: ${label}`}
                onChange={(event) => update(member.player_id, { jersey: event.target.value || null })} /></td>
              <td><RoleSelect roles={roles} current={member.position} disabled={busy || !canEdit} label={`Match position: ${label}`}
                onChange={(position) => update(member.player_id, { position })} /></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <div className="toolbar">
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button disabled={busy}>Save match roster</button>
      </div>
    </form>
  </dialog>;
}
