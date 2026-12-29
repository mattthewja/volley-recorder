import { useEffect, useRef, useState, type FormEvent } from "react";
import { desktop } from "../../desktop/client";
import type { SaveEditRequest } from "../../desktop/contracts";
import type { Recording, Shortcuts } from "../../model/recording";
import type { LineupEdit, SetLineup } from "../../model/lineup";
import type { MatchRosterMember, Player, Role } from "../../model/roster";
import type { CorrectionSource, History } from "./recording";
import { actions, maxCount, statGroups, type Counter, type Participation } from "../../statistics/stats";
import { playFeedback } from "../../ui/feedback";
import { Jersey } from "../../ui/Jersey";
import { LineupCourt } from "./LineupCourt";

type Props = {
  setId: number;
  view: "record" | "raw";
  initial: Recording;
  lineup: SetLineup;
  players: Player[];
  matchRoster: MatchRosterMember[];
  roles: Role[];
  onLineupEdit: (edit: LineupEdit) => Promise<string | null>;
  shortcuts: Shortcuts;
  sounds: boolean;
  history: History;
  navigationBusy: boolean;
  onSaving: (saving: boolean) => void;
  onHistorySaved: (entryId: number) => void;
  correction: CorrectionSource | null;
  closeCorrection: () => void;
};

export function Recorder({ setId, view, initial, lineup, players, matchRoster, roles, onLineupEdit, shortcuts, sounds, history, navigationBusy, onSaving, onHistorySaved, correction, closeCorrection }: Props) {
  const committed = useRef(initial);
  const jobs = useRef<(() => Promise<void>)[]>([]);
  const running = useRef(false);
  const [recording, setRecording] = useState(initial);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [category, setCategory] = useState("Attack");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastEdit, setLastEdit] = useState("");
  const correctionDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = correctionDialog.current;
    if (!navigationBusy && view === "record" && dialog && !dialog.open) {
      setError("");
      dialog.showModal();
    }
  }, [correction, navigationBusy, view]);
  useEffect(() => {
    committed.current = initial;
    setRecording(initial);
  }, [initial]);
  const selected = recording.players.find((player) => player.id === selectedId);
  const visibleActions = category === "All" ? actions : statGroups.find((group) => group.name === category)!.actions;
  const labels = new Map(recording.players.map((player) => {
    const name = [player.name, player.position].filter(Boolean).join(" · ");
    const duplicate = recording.players.some((other) => other.id !== player.id && other.name === player.name);
    return [player.id, duplicate ? `${name} · Player ${player.id}` : name];
  }));
  const selectedLabel = selected ? labels.get(selected.id)! : "";

  function enqueue(job: () => Promise<void>) {
    if (navigationBusy) return;
    jobs.current.push(job);
    if (running.current) return;
    running.current = true;
    onSaving(true);
    setBusy(true);
    setError("");
    void (async () => {
      try {
        for (let next = jobs.current.shift(); next; next = jobs.current.shift()) await next();
      } catch (failure) {
        const skipped = jobs.current.length;
        jobs.current = [];
        if (sounds) playFeedback("error");
        setError(`${String(failure).replace(/^Error: /, "")}${skipped ? ` ${skipped} queued edits were also not saved.` : ""}`);
      } finally {
        running.current = false;
        onSaving(false);
        setBusy(false);
      }
    })();
  }

  async function commit(edit: SaveEditRequest, label: string) {
    const { recording, entry_id } = await desktop.saveEdit(setId, edit);
    committed.current = recording;
    setRecording(recording);
    setLastEdit(label);
    if (entry_id !== null) {
      onHistorySaved(entry_id);
      if (sounds) playFeedback("saved");
    }
    return entry_id;
  }

  async function recordEdit(edit: SaveEditRequest, label: string, sourcePlayer?: number) {
    const entryId = await commit(edit, label);
    const playerIds = "player_id" in edit && edit.player_id !== null ? [edit.player_id] : [];
    if (sourcePlayer !== undefined) playerIds.push(sourcePlayer);
    if (edit.kind === "notes") history.undo.push({ notes: edit, label, playerIds });
    else if (entryId !== null) history.undo.push({ entryId, label, playerIds });
    else return;
    history.redo.length = 0;
  }

  function storeNotes(playerId: number | null, after: string, label: string) {
    enqueue(async () => {
      const before = playerId === null ? committed.current.notes :
        committed.current.players.find(({ id }) => id === playerId)?.stats.notes;
      if (before === undefined) throw new Error("This player is no longer in the set.");
      if (before !== after) await recordEdit({ kind: "notes", player_id: playerId, before, after }, label);
    });
  }

  function enterAction(id: Counter, label: string) {
    if (!selected) {
      setError("Select a player before recording an action.");
      return;
    }
    if (!selected.available) {
      setError("This player is off the match roster. You can still correct their recorded counts.");
      return;
    }
    enqueue(() => recordEdit({ kind: "action", player_id: selected.id, counter: id }, `${selectedLabel}: +1 ${label}`));
  }

  function travel(direction: "undo" | "redo") {
    enqueue(async () => {
      const from = history[direction];
      const entry = from.at(-1);
      if (!entry) return;
      const edit: SaveEditRequest = "entryId" in entry ? { kind: direction, entry_id: entry.entryId } :
        direction === "undo" ? { ...entry.notes, before: entry.notes.after, after: entry.notes.before } : entry.notes;
      await commit(edit, `${direction === "undo" ? "Undid" : "Redid"} ${entry.label}`);
      from.pop();
      history[direction === "undo" ? "redo" : "undo"].push(entry);
    });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (navigationBusy || event.defaultPrevented || event.isComposing || event.repeat || event.altKey ||
          document.querySelector("dialog[open]") ||
          (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select")))) return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        if (key === "z" || (key === "y" && !event.shiftKey)) {
          event.preventDefault();
          travel(event.shiftKey || key === "y" ? "redo" : "undo");
        }
        return;
      }
      if (event.shiftKey || view !== "record") return;
      const action = actions.find(([id, , fallback]) => (shortcuts[id] ?? fallback) === key);
      if (action) {
        event.preventDefault();
        enterAction(action[0], action[1]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function moveAttack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedId === null) return;
    const form = new FormData(event.currentTarget);
    const from = statGroups[0].actions.find(([id]) => id === form.get("from"));
    const to = statGroups[0].actions.find(([id]) => id === form.get("to"));
    if (!from || !to) return;
    const amount = Number(form.get("amount"));
    enqueue(() => recordEdit({ kind: "reclassify", player_id: selectedId, from: from[0], to: to[0], amount },
      `${selectedLabel}: Moved ${amount} from ${from[1]} to ${to[1]}`));
  }

  function correctAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correction || running.current) return;
    const form = new FormData(event.currentTarget);
    const playerId = Number(form.get("player"));
    const action = actions.find(([id]) => id === form.get("counter"));
    if (!action) return;
    enqueue(async () => {
      await recordEdit({ kind: "correct", entry_id: correction.entryId, player_id: playerId, counter: action[0] },
        `entry #${correction.entryId}: ${labels.get(playerId)} · ${action[1]}`, correction.playerId);
      dismissCorrection();
    });
  }

  function dismissCorrection() {
    correctionDialog.current?.close();
    closeCorrection();
  }

  return (
    <>
      <div className="toolbar recording-status">
        <p className="save-status" role="status" data-state={busy ? "saving" : error ? "error" : "saved"}>
          {busy ? "Saving…" : error ? "Edit rejected or not saved." : lastEdit ? `Saved · ${lastEdit}` : "Saved set loaded."}
        </p>
        <div className="toolbar">
          <button onClick={() => travel("undo")} disabled={!history.undo.length}>Undo</button>
          <button onClick={() => travel("redo")} disabled={!history.redo.length}>Redo</button>
        </div>
      </div>
      {error && !correction && <p className="error" role="alert">{error}</p>}
      {view === "record" ? <>
      {correction && <dialog ref={correctionDialog} key={correction.entryId} aria-labelledby="correction-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!running.current) dismissCorrection();
        }}>
        <h2 id="correction-title">Correct recorded entry #{correction.entryId}</h2>
        <p>Move one {actions.find(([id]) => id === correction.counter)?.[1]} from {correction.name}.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <form onSubmit={correctAction}>
          <fieldset className="dialog-fields" disabled={busy}>
          <label>Credit player <select name="player" defaultValue={correction.playerId} autoFocus>
            {recording.players.map((player) => <option key={player.id} value={player.id}>{labels.get(player.id)}</option>)}
          </select></label>
          <label>Outcome <select name="counter" defaultValue={correction.counter}>
            {statGroups.map(({ name, actions }) => <optgroup key={name} label={name}>
              {actions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </optgroup>)}
          </select></label>
          <div className="toolbar">
            <button className="primary">Save linked correction</button>
            <button type="button" onClick={dismissCorrection}>Cancel</button>
          </div>
          </fieldset>
        </form>
       </dialog>}
       <div className="recorder">
         <div className="recording-players">
         <LineupCourt lineup={lineup} players={recording.players} directory={players} matchRoster={matchRoster} roles={roles} selectedId={selectedId}
           busy={busy || navigationBusy} onSelect={setSelectedId} onEdit={onLineupEdit} />
         <aside className="player-picker panel">
          <header className="section-heading"><h2>Players</h2><span className="count-chip">{recording.players.length}</span></header>
          {!recording.players.length && <p>No players are assigned to this set. Use Edit match roster to add players.</p>}
          <div className="player-list">
            {recording.players.map((player, index) => (
              <button key={player.id} aria-pressed={player.id === selectedId}
                 aria-label={[labels.get(player.id), player.jersey && `Jersey ${player.jersey}`, !player.available && "Off roster"].filter(Boolean).join(" · ")}
                onClick={() => setSelectedId(player.id)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  const list = event.currentTarget.parentElement;
                  const next = index + (event.key === "ArrowUp" ? -1 : 1);
                  const button = list?.children.item(next);
                  if (!(button instanceof HTMLButtonElement)) return;
                  event.preventDefault();
                  button.focus();
                  setSelectedId(recording.players[next].id);
                 }}>
                 <Jersey number={player.jersey} decorative />
                <span className="player-picker-name">{player.name}
                  {(player.position || !player.available) && <small>
                    {[player.position, !player.available && "Off roster"].filter(Boolean).join(" · ")}
                  </small>}
                </span>
              </button>
            ))}
          </div>
          {selected && <label>Participation
            <select value={selected.stats.participation} onChange={(event) => {
              const participation = event.target.value as Participation;
               enqueue(() => recordEdit({
                 kind: "participation", player_id: selected.id, before: selected.stats.participation, after: participation,
               }, `${selectedLabel}: Participation: ${participation}`));
            }}>
              <option value="unknown">Unknown</option>
              <option value="played">Played</option>
              <option value="dnp">Did not play (DNP)</option>
            </select>
          </label>}
         </aside>
         </div>
        <section className="entry-panel" aria-labelledby="actions">
          <header className="entry-focus">
            <span className="eyebrow">{selected ? (selected.available ? "Recording for" : "Correcting records for") : "Record"}</span>
             <h2 id="actions">{selected ? <span className="player-jersey-label">
               {selected.jersey && <Jersey number={selected.jersey} />}{selectedLabel}
             </span> : "Select a player to record"}</h2>
          </header>
          <div className="action-groups">
            {statGroups.map(({ name, actions }) => (
              <fieldset key={name} disabled={!selected?.available}>
                <legend>{name}</legend>
                <div className="actions">
                  {actions.map(([id, label, fallback]) => (
                    <button key={id} title={label.replace(/^IS /, "In-system ").replace(/^OOS /, "Out-of-system ")}
                      onClick={() => enterAction(id, label)}>
                      <span>{label}</span> <kbd>{(shortcuts[id] ?? fallback).toUpperCase()}</kbd>
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </section>
      </div>
      <section className="notes panel">
        <Notes label="Set notes" saved={recording.notes} onSave={(notes) => storeNotes(null, notes, "Set notes")} />
        {selected && <Notes key={selected.id} label={`Player notes: ${selectedLabel}`} saved={selected.stats.notes}
          onSave={(notes) => storeNotes(selected.id, notes, `${selectedLabel}: Player notes`)} />}
      </section>
      </> :
      <section className="panel data-panel" aria-labelledby="raw-heading">
        <div className="toolbar">
          <h2 id="raw-heading">Raw counts</h2>
          <div className="toolbar" role="group" aria-label="Raw count category">
            {[...statGroups.map(({ name }) => name), "All"].map((name) =>
              <button key={name} aria-pressed={name === category} onClick={() => setCategory(name)}>{name}</button>)}
          </div>
        </div>
        <div className="grid-scroll" tabIndex={0} role="region" aria-label="Editable player counts">
          <table>
            <thead><tr><th scope="col">Player</th>{visibleActions.map(([id, label]) => <th key={id} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {recording.players.map((player) => (
                <tr key={player.id}>
                   <th scope="row"><span className="player-jersey-label">
                     {player.jersey && <Jersey number={player.jersey} />}{labels.get(player.id)}
                   </span></th>
                  {visibleActions.map(([id, label]) => {
                    const value = player.stats.counts[id] ?? 0;
                    return <td key={id}><input key={value} className="count" inputMode="numeric"
                       aria-label={`${labels.get(player.id)}${player.jersey ? ` · Jersey ${player.jersey}` : ""}: ${label}`} defaultValue={value}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") event.currentTarget.value = String(value);
                        if (event.key === "Escape" || event.key === "Enter") event.currentTarget.blur();
                      }}
                      onBlur={(event) => {
                        const input = event.currentTarget;
                        const text = input.value.trim();
                        input.value = String(value);
                        if (text === String(value)) return;
                        const count = /^\d+$/.test(text) ? Number(text) : NaN;
                         enqueue(async () => {
                           if (!Number.isInteger(count) || count < 0 || count > maxCount) {
                             throw new Error(`Enter a whole count from 0 to ${maxCount.toLocaleString()}.`);
                           }
                           await recordEdit({ kind: "adjust_count", player_id: player.id, counter: id, before: value, after: count },
                             `${labels.get(player.id)}: ${label} set to ${count}`);
                         });
                      }} /></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {recording.players.length > 0 && <section aria-labelledby="reclassify-heading">
          <h3 id="reclassify-heading">Reclassify attack counts</h3>
          <form className="toolbar" onSubmit={moveAttack}>
            <label>Player <select value={selected?.id ?? ""} required onChange={(event) =>
              setSelectedId(event.target.value ? Number(event.target.value) : null)}>
              <option value="">Select a player</option>
              {recording.players.map(({ id }) => <option key={id} value={id}>{labels.get(id)}</option>)}
            </select></label>
            <label>From <select name="from">{statGroups[0].actions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>To <select name="to">{statGroups[0].actions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>Count <input name="amount" type="number" min="1" max={maxCount} defaultValue="1" required /></label>
            <button disabled={!selected}>Move counts</button>
          </form>
        </section>}
      </section>}
    </>
  );
}

function Notes({ label, saved, onSave }: { label: string; saved: string; onSave: (notes: string) => void }) {
  return <label>{label}
    <textarea key={saved} defaultValue={saved} rows={3} onBlur={(event) => {
      if (event.currentTarget.value !== saved) onSave(event.currentTarget.value);
    }} />
  </label>;
}
