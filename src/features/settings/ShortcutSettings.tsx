import { useEffect, useState } from "react";
import type { Shortcuts } from "../../model/recording";
import { actions } from "../../statistics/stats";

export function ShortcutSettings({ saved, busy, onSave, onDirtyChange }: {
  saved: Shortcuts;
  busy: boolean;
  onSave: (shortcuts: Shortcuts) => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Shortcuts>({});
  const [status, setStatus] = useState("");
  const dirty = actions.some(([id, , fallback]) => draft[id] !== undefined && draft[id] !== (saved[id] ?? fallback));
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  async function save(shortcuts: Shortcuts, message: string) {
    if (await onSave(shortcuts)) {
      setDraft({});
      setError("");
      setStatus(message);
    }
  }

  return <section>
    <h3>Shortcuts</h3>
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
      void save(next, "Shortcuts saved");
    }}>
      <div className="shortcut-list">
        {actions.map(([id, label, fallback]) => <label key={id}>{label}
          <input name={id} value={draft[id] ?? saved[id] ?? fallback} maxLength={1} required disabled={busy}
            onChange={(event) => {
              const value = event.target.value;
              setDraft((previous) => ({ ...previous, [id]: value }));
              setError("");
              setStatus("");
            }} />
        </label>)}
      </div>
      <div className="toolbar">
        <button className="primary" disabled={busy || !dirty}>Save shortcuts</button>
        <button type="button" disabled={busy} onClick={() => void save({}, "Default shortcuts restored")}>Restore defaults</button>
        {dirty && <span>Unsaved changes</span>}
        {status && <span role="status">{status}</span>}
      </div>
    </form>
  </section>;
}
