import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { desktop, type Overview, type Recording, type SetSummary, type Shortcuts } from "./desktop";
import { Recorder, type History } from "./Recorder";
import { actions, methodologyVersion } from "./stats";
import "./styles.css";

function App() {
  const [data, setData] = useState<Overview>();
  const [seasonId, setSeasonId] = useState<number>();
  const [active, setActive] = useState<{ set: SetSummary; recording: Recording }>();
  const [showSettings, setShowSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const histories = useRef(new Map<number, History>());

  async function load() {
    const data = await desktop.overview();
    setData(data);
    return data;
  }

  async function run(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(String(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  useEffect(() => { void run(async () => { await load(); }); }, []);

  async function open(set: SetSummary) {
    const recording = await desktop.recording(set.id);
    if (!histories.current.has(set.id)) histories.current.set(set.id, { undo: [], redo: [] });
    setActive({ set, recording });
  }

  async function openNewSet(id: number) {
    const fresh = await load();
    const set = fresh.sets.find((set) => set.id === id);
    if (!set) throw new Error("The new set could not be loaded.");
    await open(set);
  }

  if (!data) return <main>
    <h1>Volley Recorder</h1>
    {error ? <><p className="error" role="alert">{error}</p>
      <button disabled={busy} onClick={() => void run(async () => { await load(); })}>Retry</button></> : <p role="status">Opening local database…</p>}
  </main>;

  if (active) {
    const match = data.matches.find(({ id }) => id === active.set.match_id)!;
    return <Recorder key={active.set.id} setId={active.set.id}
      title={`${match.opponent} · Set ${active.set.number}`} initial={active.recording}
      shortcuts={data.shortcuts} history={histories.current.get(active.set.id)!}
      onBack={() => setActive(undefined)} />;
  }

  const season = data.seasons.find(({ id }) => id === seasonId) ?? data.seasons[0];
  const roster = data.players.filter(({ season_id }) => season_id === season?.id);
  const matches = data.matches.filter(({ season_id }) => season_id === season?.id);

  return (
    <main>
      <header className="toolbar">
        <h1>Volley Recorder</h1>
        <button disabled={busy} onClick={() => { setShowSettings(!showSettings); setError(""); }}>
          {showSettings ? "Back to matches" : "Shortcut settings"}
        </button>
      </header>
      {busy && <p role="status">Working…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {showSettings ? <ShortcutSettings saved={data.shortcuts} busy={busy} onSave={(shortcuts) => {
        void run(async () => {
          await desktop.saveShortcuts(shortcuts);
          setData({ ...data, shortcuts });
          setShowSettings(false);
        });
      }} /> : <>
        <section>
          <h2>Season</h2>
          {season && <label className="inline">Current season
            <select value={season.id} disabled={busy} onChange={(event) => setSeasonId(Number(event.target.value))}>
              {data.seasons.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>}
          <form className="toolbar" onSubmit={(event) => submit(event, async (fields) => {
            const id = await desktop.setup({ kind: "season", name: requiredText(fields, "season") });
            await load();
            setSeasonId(id);
          })}>
            <label>New season <input name="season" required /></label>
            <button disabled={busy}>Add season</button>
          </form>
        </section>
        {season && <>
          <section>
            <h2>Roster</h2>
            <p>Add the players before creating a match. Each new match keeps a copy of this roster.</p>
            <form className="toolbar" onSubmit={(event) => submit(event, async (fields) => {
              await desktop.setup({ kind: "player", season_id: season.id, name: requiredText(fields, "player") });
              await load();
            })}>
              <label>Player name <input name="player" required /></label>
              <button disabled={busy}>Add player</button>
            </form>
            {roster.length > 0 && <ul className="roster">{roster.map((player) => <li key={player.id}>{player.name}</li>)}</ul>}
          </section>
          <section>
            <h2>Matches</h2>
            {roster.length === 0 && <p>Add at least one player to start a match.</p>}
            <form className="toolbar" onSubmit={(event) => submit(event, async (fields) => {
              const playedOn = String(fields.get("date") ?? "");
              const id = await desktop.setup({ kind: "match", season_id: season.id,
                opponent: requiredText(fields, "opponent"), played_on: playedOn || null });
              await openNewSet(id);
            })}>
              <label>Opponent <input name="opponent" required /></label>
              <label>Date (optional) <input name="date" type="date" /></label>
              <button disabled={busy || roster.length === 0}>Create match and open Set 1</button>
            </form>
            <ul className="matches">
              {matches.map((match) => <li key={match.id}>
                <h3>{match.opponent} {match.played_on && <small>· {match.played_on}</small>} <small>· Match {match.id}</small></h3>
                <div className="toolbar">
                  {data.sets.filter((set) => set.match_id === match.id).map((set) =>
                    <button key={set.id} disabled={busy} onClick={() => void run(async () => { await open(set); })}>Open Set {set.number}</button>)}
                  <button disabled={busy} onClick={() => void run(async () => {
                    await openNewSet(await desktop.setup({ kind: "set", match_id: match.id }));
                  })}>Add set</button>
                </div>
              </li>)}
            </ul>
          </section>
        </>}
        <footer>Statistical methodology {methodologyVersion} · Local recorder prototype</footer>
      </>}
    </main>
  );

  function submit(event: FormEvent<HTMLFormElement>, task: (fields: FormData) => Promise<void>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      await task(fields);
      form.reset();
    });
  }
}

function requiredText(fields: FormData, name: string) {
  const value = String(fields.get(name) ?? "").trim();
  if (!value) throw new Error(`Enter a ${name} name.`);
  return value;
}

function ShortcutSettings({ saved, busy, onSave }: { saved: Shortcuts; busy: boolean; onSave: (shortcuts: Shortcuts) => void }) {
  const [error, setError] = useState("");
  return <section>
    <h2>Action shortcuts</h2>
    <p>Use a different letter or digit for each action. Shortcuts are inactive while editing text or a raw count.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <form onSubmit={(event) => {
      event.preventDefault();
      setError("");
      const fields = new FormData(event.currentTarget);
      const next: Shortcuts = {};
      const used = new Map<string, string>();
      for (const [id, label, fallback] of actions) {
        const key = String(fields.get(id)).toLowerCase();
        if (!/^[a-z0-9]$/.test(key)) {
          setError(`${label}: enter one letter or digit.`);
          return;
        }
        const existing = used.get(key);
        if (existing) {
          setError(`${label} and ${existing} both use ${key.toUpperCase()}. Choose a different key.`);
          return;
        }
        used.set(key, label);
        if (key !== fallback) next[id] = key;
      }
      onSave(next);
    }}>
      <div className="shortcut-list">
        {actions.map(([id, label, fallback]) => <label key={id}>{label}
          <input name={id} defaultValue={saved[id] ?? fallback} maxLength={1} required />
        </label>)}
      </div>
      <div className="toolbar">
        <button disabled={busy}>Save shortcuts</button>
        <button type="button" disabled={busy} onClick={() => onSave({})}>Restore defaults</button>
      </div>
    </form>
  </section>;
}

createRoot(document.getElementById("root")!).render(<App />);
