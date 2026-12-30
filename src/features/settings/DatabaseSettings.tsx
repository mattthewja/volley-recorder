import { useState } from "react";
import type { RunTask } from "../../app/useTask";
import { desktop } from "../../desktop/client";
import type { BackupSummary, Overview } from "../../desktop/contracts";
import { ActionDialog } from "../../ui/ActionDialog";

export function DatabaseSettings({ busy, run, onRestored }: {
  busy: boolean;
  run: RunTask;
  onRestored: (data: Overview) => void;
}) {
  const [backup, setBackup] = useState<BackupSummary>();
  const [savedPath, setSavedPath] = useState("");

  return <section aria-labelledby="database-heading">
    <h3 id="database-heading">Database backup</h3>
    <p>A backup saves all local data and settings for recovery. It is separate from an Excel report.</p>
    <div className="toolbar">
      <button type="button" disabled={busy} onClick={() => void run(async () => {
        setSavedPath(await desktop.saveBackup() ?? "");
      })}>Save backup…</button>
      <button type="button" disabled={busy} onClick={() => void run(async () => {
        setBackup(await desktop.chooseBackup() ?? undefined);
      })}>Restore from backup…</button>
    </div>
    {savedPath && <p role="status">Backup saved to <strong className="backup-filename">{savedPath}</strong></p>}
    {backup && <ActionDialog title="Replace the current database?" submitLabel="Restore database"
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
      <p>This replaces all current seasons, rosters, recordings, results, entry history, and settings.
        Changes made after the backup, including unsaved settings, will be lost. This cannot be undone.</p>
    </ActionDialog>}
  </section>;
}
