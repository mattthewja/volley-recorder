import { useEffect, useRef, useState } from "react";
import type { DirectoryChange, Overview } from "../../desktop/contracts";
import type { RosterField, Season, SeasonMembership } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { defaultSourceId, eligibleSources, rosterFields } from "./rosterCopy";

const allFields = rosterFields.map(([id]) => id);
type RowChoice = { sourceId?: string; included?: boolean; fields?: RosterField[] };

type Props = {
  overview: Overview;
  target: Season;
  busy: boolean;
  onChange: (change: DirectoryChange) => Promise<boolean>;
  onClose: (added?: number) => void;
};

export function BulkRosterCopy({ overview, target, busy, onChange, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sharedId, setSharedId] = useState("");
  const [useFallback, setUseFallback] = useState(true);
  const [choices, setChoices] = useState<Record<number, RowChoice>>({});
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  const memberships = new Map<number, SeasonMembership[]>();
  for (const membership of overview.memberships) {
    const playerMemberships = memberships.get(membership.player_id) ?? [];
    playerMemberships.push(membership);
    memberships.set(membership.player_id, playerMemberships);
  }

  const sourceSeasons = overview.seasons.filter((season) => season.id !== target.id && season.start_date <= target.start_date);
  const rows = overview.players.map((player) => {
    const playerMemberships = memberships.get(player.id) ?? [];
    const existing = playerMemberships.some(({ season_id }) => season_id === target.id);
    const sources = eligibleSources(target, sourceSeasons, playerMemberships);
    const suggested = defaultSourceId(sources, sharedId, useFallback);
    const choice = choices[player.id] ?? {};
    const override = sources.find(({ season }) => String(season.id) === choice.sourceId);
    const source = override ?? sources.find(({ season }) => String(season.id) === suggested);
    const included = Boolean(!player.archived && !existing && source && choice.included !== false);
    const fields = (choice.fields ?? allFields).filter((id) => source?.details[id] != null);
    return { player, existing, sources, suggested, source, override, included, fields, choice };
  });
  const availableRows = rows.filter(({ player, existing, source }) => !player.archived && !existing && source);
  const includedRows = availableRows.filter(({ included }) => included);
  const unresolved = rows.filter(({ player, existing, sources, source }) => !player.archived && !existing && sources.length > 0 && !source);

  function setChoice(id: number, change: RowChoice) {
    setChoices((previous) => ({ ...previous, [id]: { ...previous[id], ...change } }));
  }

  function setIncluded(included: boolean) {
    setChoices((previous) => {
      const next = { ...previous };
      for (const { player } of availableRows) next[player.id] = { ...next[player.id], included };
      return next;
    });
  }

  function setColumn(field: RosterField, checked: boolean) {
    setChoices((previous) => {
      const next = { ...previous };
      for (const { player, source } of includedRows) {
        if (source?.details[field] == null) continue;
        const current = next[player.id]?.fields ?? allFields;
        const untouched = current.filter((id) => id !== field);
        next[player.id] = { ...next[player.id], fields: checked ? [...untouched, field] : untouched };
      }
      return next;
    });
  }

  function setAllFields(fields: RosterField[]) {
    setChoices((previous) => {
      const next = { ...previous };
      for (const { player } of includedRows) next[player.id] = { ...next[player.id], fields };
      return next;
    });
  }

  function close(added?: number) {
    dialog.current?.close();
    onClose(added);
  }

  async function copy() {
    setError("");
    const selected = includedRows.flatMap(({ player, source, fields }) => source ? [{
      player_id: player.id, source_id: source.season.id, expected_source: source.details, fields,
    }] : []);
    if (!selected.length) return;
    const saved = await onChange({ kind: "copy_roster", season_id: target.id, rows: selected });
    if (saved) close(selected.length);
    else setError("No players were copied. Review the roster and source seasons before trying again.");
  }

  return <dialog ref={dialog} className="bulk-roster-dialog" aria-labelledby="bulk-copy-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) close();
  }}>
    <h2 id="bulk-copy-title">Copy season roster</h2>
    <p>Target: {target.name} · {target.start_date}. Existing members are skipped. An included player with no fields selected is added without any season details.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="toolbar">
      <label>Preferred source season
        <select disabled={busy} value={sharedId} onChange={(event) => setSharedId(event.target.value)}>
          <option value="">Latest eligible season per player</option>
          {sourceSeasons.map((season) => <option key={season.id} value={season.id}>{season.name} · {season.start_date}</option>)}
        </select>
      </label>
      {sharedId && <label className="inline">
        <input type="checkbox" checked={useFallback} disabled={busy} onChange={(event) => setUseFallback(event.target.checked)} />
        Use latest eligible season when a player is missing from the preferred season
      </label>}
    </div>
    <div className="toolbar">
      <button disabled={busy || !includedRows.length} onClick={() => setAllFields(allFields)}>Select all fields</button>
      <button disabled={busy || !includedRows.length} onClick={() => setAllFields([])}>Clear all fields</button>
    </div>
    <div className="grid-scroll bulk-roster-grid" tabIndex={0} role="region" aria-label="Season roster copy preview">
      <table>
        <thead><tr>
          <th scope="col">Player</th>
          <th scope="col"><label className="inline">
            <SelectionCheckbox label="Include all available players" selected={includedRows.length}
              total={availableRows.length} disabled={busy} onChange={setIncluded} />
            Include
          </label></th>
          <th scope="col">Source season</th>
          {rosterFields.map(([id, label]) => {
            const available = includedRows.filter(({ source }) => source?.details[id] != null);
            return <th key={id} scope="col"><label className="inline">
              <SelectionCheckbox label={`Copy ${label.toLowerCase()} for all included players`}
                selected={available.filter(({ fields }) => fields.includes(id)).length}
                total={available.length} disabled={busy} onChange={(checked) => setColumn(id, checked)} />
              {label}
            </label></th>;
          })}
          <th scope="col">All fields</th>
        </tr></thead>
        <tbody>{rows.map((row) => {
          const { player, existing, sources, suggested, source, override, included, fields, choice } = row;
          const name = `${player.name} · Player ${player.id}`;
          const suggestedSource = sources.find(({ season }) => String(season.id) === suggested);
          const availableFields = allFields.filter((id) => source?.details[id] != null);
          return <tr key={player.id} className={!included ? "roster-copy-excluded" : undefined}>
            <th scope="row">{name}</th>
            <td><input type="checkbox" aria-label={`Include ${name}`} checked={included}
              disabled={busy || player.archived || existing || !source} onChange={(event) => setChoice(player.id, { included: event.target.checked })} /></td>
            <td>
              {existing ? "Already in target season" : player.archived ? "Archived — restore in Players" : !sources.length ? "No eligible season" : <>
                <select aria-label={`Source season for ${name}`} disabled={busy}
                  value={override ? String(override.season.id) : ""}
                  onChange={(event) => setChoice(player.id, { sourceId: event.target.value })}>
                  <option value="">{suggestedSource ? `Default: ${suggestedSource.season.name} · ${suggestedSource.season.start_date}` : "Choose a source"}</option>
                  {sources.map(({ season }) => <option key={season.id} value={season.id}>{season.name} · {season.start_date}</option>)}
                </select>
                {!source && <small className="copy-note">Choose a source to include this player.</small>}
              </>}
            </td>
            {rosterFields.map(([id, label]) => <td key={id}>
              {!player.archived && !existing && source?.details[id] != null ? <label className="inline">
                <input type="checkbox" aria-label={`Copy ${label.toLowerCase()} for ${name}`} checked={included && fields.includes(id)}
                  disabled={busy || !included} onChange={(event) => {
                    const retained = (choice.fields ?? allFields).filter((field) => field !== id);
                    setChoice(player.id, { fields: event.target.checked ? [...retained, id] : retained });
                  }} />
                 {id === "jersey" ? <Jersey number={source.details.jersey} /> : source.details[id]}
              </label> : "—"}
            </td>)}
            <td><SelectionCheckbox label={`Copy all fields for ${name}`} selected={included ? fields.length : 0}
              total={availableFields.length} disabled={busy || !included}
              onChange={(checked) => setChoice(player.id, { fields: checked ? allFields : [] })} /></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p role="status">{includedRows.length} {includedRows.length === 1 ? "player" : "players"} selected.
      {unresolved.length > 0 && ` ${unresolved.length} can be included by choosing a source.`}</p>
    <div className="toolbar">
      <button disabled={busy} onClick={() => close()}>Cancel</button>
      <button disabled={busy || !includedRows.length} onClick={() => void copy()}>Copy selected players</button>
    </div>
  </dialog>;
}

function SelectionCheckbox({ label, selected, total, disabled, onChange }: {
  label: string;
  selected: number;
  total: number;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return <input type="checkbox" aria-label={label} checked={total > 0 && selected === total}
    ref={(element) => { if (element) element.indeterminate = selected > 0 && selected < total; }}
    disabled={disabled || total === 0} onChange={(event) => onChange(event.target.checked)} />;
}
