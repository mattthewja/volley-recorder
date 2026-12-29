import { useState } from "react";
import type { Shortcuts } from "../../model/recording";
import { actions } from "../../statistics/stats";

export function ShortcutSettings({ saved, busy, onSave }: { saved: Shortcuts; busy: boolean; onSave: (shortcuts: Shortcuts) => void }) {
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
