import { useEffect, useState } from "react";
import type { Overview } from "../../desktop/contracts";
import type { Preferences } from "../../model/preferences";
import type { Shortcuts } from "../../model/recording";
import { playFeedback, prepareFeedback } from "../../ui/feedback";
import { ShortcutSettings } from "./ShortcutSettings";
import { DatabaseSettings } from "./DatabaseSettings";
import type { RunTask } from "../../app/useTask";
import { Toast, useToast } from "../../ui/Toast";

export function Settings({ data, busy, draft, onPreview, onPreferences, onShortcuts, onRoles, onDirtyChange, run, onRestored }: {
  data: Overview;
  busy: boolean;
  draft: Preferences;
  onPreview: (draft: Preferences) => void;
  onPreferences: (preferences: Preferences) => Promise<string | null>;
  onShortcuts: (shortcuts: Shortcuts) => Promise<string | null>;
  onRoles: () => void;
  onDirtyChange: (dirty: boolean) => void;
  run: RunTask;
  onRestored: (data: Overview) => void;
}) {
  const toast = useToast();
  const [section, setSection] = useState<"graphics" | "shortcuts" | "database">("graphics");
  const [shortcutsDirty, setShortcutsDirty] = useState(false);
  const current = data.preferences;
  const preferencesDirty = draft.theme !== current.theme || draft.interface_size !== current.interface_size ||
    draft.animations !== current.animations || draft.sounds !== current.sounds;
  useEffect(() => onDirtyChange(preferencesDirty || shortcutsDirty), [onDirtyChange, preferencesDirty, shortcutsDirty]);

  function update(change: Partial<Preferences>) {
    onPreview({ ...draft, ...change });
  }

  return <section className="settings" aria-labelledby="settings-heading">
    <header className="settings-heading">
      <h2 id="settings-heading">Settings</h2>
      <p>Adjust how Volley Recorder looks, sounds, and responds.</p>
    </header>
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">
        <button aria-current={section === "graphics" ? "page" : undefined}
          disabled={busy} onClick={() => setSection("graphics")}>Graphics &amp; audio
          {preferencesDirty && <span aria-hidden="true"> •</span>}
        </button>
        <button aria-current={section === "shortcuts" ? "page" : undefined}
          disabled={busy} onClick={() => setSection("shortcuts")}>Shortcuts
          {shortcutsDirty && <span aria-hidden="true"> •</span>}
        </button>
        <button disabled={busy} onClick={onRoles}>Positions and team roles <span aria-hidden="true">↗</span></button>
        <button aria-current={section === "database" ? "page" : undefined}
          disabled={busy} onClick={() => setSection("database")}>Database backup</button>
      </nav>
      <div className="panel settings-content">
        <section hidden={section !== "graphics"} aria-labelledby="graphics-heading">
          <h3 id="graphics-heading">Graphics &amp; audio</h3>
          <form className="preferences-form" onSubmit={async (event) => {
            event.preventDefault();
            if (preferencesDirty && !busy) {
              const failure = await onPreferences(draft);
              toast.notify(failure ?? "Preferences saved.", failure ? "error" : "success");
            }
          }}>
            <div className="toolbar">
              <label>Theme <select value={draft.theme} disabled={busy} onChange={(event) => {
                const theme = event.target.value;
                if (theme === "system" || theme === "light" || theme === "dark") update({ theme });
              }}>
                <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
              </select></label>
              <label>Interface size <select value={draft.interface_size} disabled={busy} onChange={(event) => {
                const size = event.target.value;
                if (size === "small" || size === "standard" || size === "large") update({ interface_size: size });
              }}>
                <option value="small">Small</option><option value="standard">Standard</option><option value="large">Large</option>
              </select></label>
            </div>
            <label className="inline"><input type="checkbox" checked={draft.animations} disabled={busy}
              onChange={(event) => update({ animations: event.target.checked })} />Animate view changes</label>
            <label className="inline"><input type="checkbox" checked={draft.sounds} disabled={busy}
              onChange={(event) => {
                const sounds = event.target.checked;
                update({ sounds });
                if (sounds) void prepareFeedback().then(() => playFeedback("saved"));
              }} />Play feedback sounds</label>
            <div className="toolbar">
              <button className="primary" disabled={busy || !preferencesDirty}>Save preferences</button>
              {preferencesDirty && <span>Unsaved changes</span>}
            </div>
          </form>
        </section>
        <div hidden={section !== "shortcuts"}>
          <ShortcutSettings saved={data.shortcuts} busy={busy} onSave={onShortcuts} onDirtyChange={setShortcutsDirty} notify={toast.notify} />
        </div>
        <div hidden={section !== "database"}><DatabaseSettings busy={busy} run={run} onRestored={onRestored}
          unsavedSettings={preferencesDirty || shortcutsDirty} notify={toast.notify} /></div>
      </div>
    </div>
    <Toast {...toast} />
  </section>;
}
