import { useState } from "react";
import type { RunTask } from "../../app/useTask";
import { desktop } from "../../desktop/client";
import type { BackupSummary, Overview } from "../../desktop/contracts";
import { ActionDialog } from "../../ui/ActionDialog";
import type { Notify } from "../../ui/Toast";

export function DatabaseSettings({ busy, run, onRestored, unsavedSettings, notify }: {
  busy: boolean;
  run: RunTask;
  onRestored: (data: Overview) => void;
  unsavedSettings: boolean;
  notify: Notify;
}) {
  const [backup, setBackup] = useState<BackupSummary>();
  const runFileTask = (task: () => Promise<void>) => run(async () => {
    try {
      await task();
    } catch (failure) {
      notify(String(failure), "error");
    }
  });

  return <section aria-labelledby="database-heading">
    <h3 id="database-heading">Database backup</h3>
    <p>A backup saves your volleyball data for recovery. It does not include preferences or shortcuts, and is separate from an Excel report.</p>
    <div className="toolbar">
      <button type="button" disabled={busy} onClick={() => void runFileTask(async () => {
        const path = await desktop.saveBackup();
        if (path) notify(`Backup saved to ${path}`);
      })}>Save backup…</button>
      <button type="button" disabled={busy} onClick={() => void runFileTask(async () => {
        setBackup(await desktop.chooseBackup() ?? undefined);
      })}>Restore from backup…</button>
    </div>
    {backup && <ActionDialog title="Replace the current database?" submitLabel="Restore database" toastErrors
      onClose={() => {
        setBackup(undefined);
        void run(desktop.cancelRestore);
      }}
      onSave={async () => {
        onRestored(await desktop.restoreBackup());
        return null;
      }}>
      <p>Restore <strong className="backup-filename">{backup.file_name}</strong> with {backup.seasons} seasons,
        {" "}{backup.players} players, {backup.matches} matches, and {backup.sets} sets?</p>
      <p>This replaces current volleyball data, including seasons, rosters, recordings, results, and entry history.
        Saved preferences and shortcuts stay as they are. This cannot be undone.</p>
      {unsavedSettings && <p>Restoring will discard unsaved edits in Settings.</p>}
    </ActionDialog>}
  </section>;
}
