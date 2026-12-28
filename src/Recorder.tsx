import { useEffect, useRef, useState, type FormEvent } from "react";
import { desktop, type Edit, type PlayerStats, type Recording, type Shortcuts } from "./desktop";
import { applyEdit, reclassify, reverseEdit, withCount } from "./recording";
import { actions, maxCount, playerMetrics, statGroups, type Counter, type Participation } from "./stats";

type HistoryEntry = { edit: Edit; label: string };
export type History = { undo: HistoryEntry[]; redo: HistoryEntry[] };

type Props = {
  setId: number;
  title: string;
  initial: Recording;
  shortcuts: Shortcuts;
  history: History;
  onBack: () => void;
};

export function Recorder({ setId, title, initial, shortcuts, history, onBack }: Props) {
  const committed = useRef(initial);
  const jobs = useRef<(() => Promise<void>)[]>([]);
  const running = useRef(false);
  const [recording, setRecording] = useState(initial);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [category, setCategory] = useState("Attack");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastEdit, setLastEdit] = useState("");
  const selected = recording.players.find((player) => player.id === selectedId);
  const visibleActions = category === "All" ? actions : statGroups.find((group) => group.name === category)!.actions;

  function enqueue(job: () => Promise<void>) {
    jobs.current.push(job);
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    void (async () => {
      try {
        for (let next = jobs.current.shift(); next; next = jobs.current.shift()) await next();
      } catch (failure) {
        const skipped = jobs.current.length;
        jobs.current = [];
        setError(`${String(failure).replace(/^Error: /, "")}${skipped ? ` ${skipped} queued edits were also not saved.` : ""}`);
      } finally {
        running.current = false;
        setBusy(false);
      }
    })();
  }

  async function commit(edit: Edit, label: string) {
    await desktop.saveEdit(edit);
    committed.current = applyEdit(committed.current, edit);
    setRecording(committed.current);
    setLastEdit(label);
  }

  async function recordEdit(edit: Edit, label: string) {
    await commit(edit, label);
    history.undo.push({ edit, label });
    history.redo.length = 0;
  }

  function changePlayer(id: number, label: string, update: (stats: PlayerStats) => PlayerStats) {
    enqueue(async () => {
      const player = committed.current.players.find((candidate) => candidate.id === id);
      if (!player) throw new Error("Select a player from this set.");
      const before = player.stats;
      const after = update(before);
      if (JSON.stringify(before) === JSON.stringify(after)) return;
      await recordEdit({ kind: "player", set_id: setId, player_id: id, before, after }, `${player.name}: ${label}`);
    });
  }

  function enterAction(id: Counter, label: string) {
    if (selectedId === null) {
      setError("Select a player before recording an action.");
      return;
    }
    changePlayer(selectedId, `+1 ${label}`, (stats) => withCount(stats, id, (stats.counts[id] ?? 0) + 1));
  }

  function travel(direction: "undo" | "redo") {
    enqueue(async () => {
      const from = history[direction];
      const entry = from.at(-1);
      if (!entry) return;
      await commit(
        direction === "undo" ? reverseEdit(entry.edit) : entry.edit,
        `${direction === "undo" ? "Undid" : "Redid"} ${entry.label}`,
      );
      from.pop();
      history[direction === "undo" ? "redo" : "undo"].push(entry);
    });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey ||
          (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select")))) return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        if (key === "z" || (key === "y" && !event.shiftKey)) {
          event.preventDefault();
          travel(event.shiftKey || key === "y" ? "redo" : "undo");
        }
        return;
      }
      if (event.shiftKey) return;
      const action = actions.find(([id, , fallback]) => (shortcuts[id] ?? fallback) === key);
      if (action) {
        event.preventDefault();
        enterAction(action[0], action[1]);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function storeSetNotes(after: string) {
    enqueue(async () => {
      const before = committed.current.notes;
      if (before !== after) await recordEdit({ kind: "set_notes", set_id: setId, before, after }, "Set notes");
    });
  }

  function moveAttack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedId === null) return;
    const form = new FormData(event.currentTarget);
    const from = statGroups[0].actions.find(([id]) => id === form.get("from"));
    const to = statGroups[0].actions.find(([id]) => id === form.get("to"));
    if (!from || !to) return;
    const amount = Number(form.get("amount"));
    changePlayer(selectedId, `Moved ${amount} from ${from[1]} to ${to[1]}`,
      (stats) => reclassify(stats, from[0], to[0], amount));
  }

  return (
    <main>
      <header className="toolbar">
        <button onClick={() => { if (!running.current) onBack(); }} disabled={busy}>Back to matches</button>
        <h1>{title}</h1>
        <button onClick={() => travel("undo")} disabled={!history.undo.length}>Undo</button>
        <button onClick={() => travel("redo")} disabled={!history.redo.length}>Redo</button>
      </header>
      <p className="save-status" role="status">{busy ? "Saving…" : error ? "Edit rejected or not saved." : lastEdit ? `Saved · ${lastEdit}` : "Saved set loaded."}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="recorder">
        <aside>
          <h2>Players</h2>
          {!recording.players.length && <p>No players were on the roster when this match was created.</p>}
          <div className="player-list">
            {recording.players.map((player, index) => (
              <button key={player.id} aria-pressed={player.id === selectedId} onClick={() => setSelectedId(player.id)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  const list = event.currentTarget.parentElement;
                  const next = index + (event.key === "ArrowUp" ? -1 : 1);
                  const button = list?.children.item(next);
                  if (!(button instanceof HTMLButtonElement)) return;
                  event.preventDefault();
                  button.focus();
                  setSelectedId(recording.players[next].id);
                }}>{player.name}</button>
            ))}
          </div>
          {selected && <label>Participation
            <select value={selected.stats.participation} onChange={(event) => {
              const participation = event.target.value as Participation;
              changePlayer(selected.id, `Participation: ${participation}`, (stats) => {
                if (Object.keys(stats.counts).length && participation !== "played") {
                  throw new Error("Clear recorded counts before changing participation from Played.");
                }
                return { ...stats, participation };
              });
            }}>
              <option value="unknown">Unknown</option>
              <option value="played">Played</option>
              <option value="dnp">Did not play (DNP)</option>
            </select>
          </label>}
        </aside>
        <section aria-labelledby="actions">
          <h2 id="actions">{selected ? `Recording for ${selected.name}` : "Select a player to record"}</h2>
          <p>IS = in-system; OOS = out-of-system. Choose unknown context when you know the outcome only.</p>
          <div className="action-groups">
            {statGroups.map(({ name, actions }) => (
              <fieldset key={name} disabled={!selected}>
                <legend>{name}</legend>
                <div className="actions">
                  {actions.map(([id, label, fallback]) => (
                    <button key={id} onClick={() => enterAction(id, label)}>
                      {label} <kbd>{(shortcuts[id] ?? fallback).toUpperCase()}</kbd>
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </section>
      </div>
      <section aria-labelledby="raw-heading">
        <div className="toolbar">
          <h2 id="raw-heading">Raw counts</h2>
          <label className="inline">Category
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {statGroups.map(({ name }) => <option key={name}>{name}</option>)}
              <option>All</option>
            </select>
          </label>
        </div>
        <p>Edit a count and press Enter or leave the cell to save. Esc cancels the edit.</p>
        <div className="grid-scroll" tabIndex={0} role="region" aria-label="Editable player counts">
          <table>
            <thead><tr><th scope="col">Player</th>{visibleActions.map(([id, label]) => <th key={id} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {recording.players.map((player) => (
                <tr key={player.id}>
                  <th scope="row">{player.name}</th>
                  {visibleActions.map(([id, label]) => {
                    const value = player.stats.counts[id] ?? 0;
                    return <td key={id}><input key={value} className="count" inputMode="numeric"
                      aria-label={`${player.name}: ${label}`} defaultValue={value}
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
                        changePlayer(player.id, `${label} set to ${text}`, (stats) => withCount(stats, id, count));
                      }} /></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {selected && <details>
          <summary>Reclassify an attack for {selected.name}</summary>
          <form className="toolbar" onSubmit={moveAttack}>
            <label>From <select name="from">{statGroups[0].actions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>To <select name="to">{statGroups[0].actions.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>Count <input name="amount" type="number" min="1" max={maxCount} defaultValue="1" required /></label>
            <button>Move counts</button>
          </form>
        </details>}
      </section>
      {selected && <Metrics stats={selected.stats} name={selected.name} />}
      <section className="notes">
        <Notes label="Set notes" saved={recording.notes} onSave={storeSetNotes} />
        {selected && <Notes key={selected.id} label={`Player notes: ${selected.name}`} saved={selected.stats.notes}
          onSave={(notes) => changePlayer(selected.id, "Player notes", (stats) => ({ ...stats, notes }))} />}
      </section>
    </main>
  );
}

function Notes({ label, saved, onSave }: { label: string; saved: string; onSave: (notes: string) => void }) {
  return <label>{label} (saves when you leave the field)
    <textarea key={saved} defaultValue={saved} rows={3} onBlur={(event) => {
      if (event.currentTarget.value !== saved) onSave(event.currentTarget.value);
    }} />
  </label>;
}

const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 2 });

function Metrics({ stats, name }: { stats: PlayerStats; name: string }) {
  const m = playerMetrics(stats.counts);
  const items: [string, number | null, (value: number) => string][] = [
    ["Attack attempts", m.attackAttempts, String], ["IS attempts", m.is, String],
    ["OOS attempts", m.oos, String], ["Unknown-context attempts", m.unknown, String],
    ["Kills", m.kills, String], ["Continued attacks", m.continued, String], ["Attack errors", m.attackErrors, String],
    ["Hitting average", m.hitting, hitting], ["IS hitting", m.isHitting, hitting], ["OOS hitting", m.oosHitting, hitting],
    ["Serve attempts", m.serveAttempts, String], ["Serve average (lower is better)", m.serveAverage, decimal],
    ["Ace %", m.aceRate, percent.format], ["Service error %", m.serveErrorRate, percent.format],
    ["Ace/error ratio", m.aceErrorRatio, decimal], ["Receive attempts", m.receiveAttempts, String],
    ["Receive average", m.receiveAverage, decimal], ["Perfect pass %", m.perfectPassRate, percent.format],
    ["Dig attempts", m.digAttempts, String], ["Dig %", m.digRate, percent.format],
    ["Positive block contributions", m.blockPositive, String], ["Positive block contribution rate", m.blockRate, percent.format],
    ["Player points", m.points, String],
  ];
  return <section>
    <h2>Derived statistics: {name}</h2>
    <dl className="metrics">{items.map(([label, value, format]) =>
      <div key={label}><dt>{label}</dt><dd>{value === null ? "–" : format(value)}</dd></div>)}</dl>
  </section>;
}

function hitting(value: number) { return value.toFixed(3); }
function decimal(value: number) { return value.toFixed(2); }
