import { useEffect, useId, useRef, useState } from "react";
import { desktop } from "../../desktop/client";
import type { EntryHistory } from "../../model/recording";
import { statGroups } from "../../statistics/stats";
import { ViewIcon } from "../../ui/VisualIdentity";
import { historyChangeLabels, historyKindLabels, historyNameIds, historyPlayerLabel } from "./historyLabels";
import { effectiveAction, type CorrectionSource } from "./recording";

const categories = new Map(statGroups.flatMap(({ name, actions }) => actions.map(([id]) => [id, name] as const)));

export function RecentActions({ setId, revision, busy, correctionPending, onCorrect }: {
  setId: number;
  revision: number | null;
  busy: boolean;
  correctionPending: boolean;
  onCorrect: (source: CorrectionSource) => void;
}) {
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ setId: number; entries?: EntryHistory[]; error?: string }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const headingId = useId();
  const snapshot = result?.setId === setId ? result : undefined;
  const names = historyNameIds(snapshot?.entries ?? []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    desktop.recentHistory(setId).then(
      (entries) => { if (active) setResult({ setId, entries }); },
      (failure) => {
        if (active) setResult((previous) => ({
          setId,
          entries: previous?.setId === setId ? previous.entries : undefined,
          error: String(failure),
        }));
      },
    );
    return () => { active = false; };
  }, [open, setId, revision, retry]);

  function close() {
    setOpen(false);
    setResult(undefined);
    trigger.current?.focus();
  }

  return <div className="recent-actions" onKeyDown={(event) => {
    if (open && event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }}>
    <button type="button" className="recent-actions-toggle" ref={trigger} aria-controls={panelId}
      aria-expanded={open} disabled={busy} onClick={() => open ? close() : setOpen(true)}>
      <ViewIcon name="history" />Recent actions
    </button>
    <aside id={panelId} className="recent-actions-panel" aria-labelledby={headingId} hidden={!open}>
      <header className="recent-actions-heading">
        <h2 id={headingId}>Recent actions</h2>
        <button type="button" className="quiet" aria-label="Close recent actions" title="Close recent actions"
          onClick={close}><ViewIcon name="close" /></button>
      </header>
      <div className="recent-actions-scroll" role="region" aria-label="Saved actions for this set" tabIndex={0}>
        {open && !snapshot && <p role="status">Loading…</p>}
        {snapshot?.error && <div>
          <p role="alert" className="error">{snapshot.error}</p>
          <button type="button" onClick={() => setRetry((attempt) => attempt + 1)}>Retry</button>
        </div>}
        {snapshot?.entries?.length === 0 && <p>No saved actions.</p>}
        {snapshot?.entries && <ol className="recent-action-list">{snapshot.entries.map((entry) => {
          const source = effectiveAction(entry);
          const counter = entry.players[0]?.changes?.counts[0]?.counter;
          const category = entry.kind === "action" && counter ? categories.get(counter) : undefined;
          const time = new Date(entry.committed_at);
          return <li className="recent-action" key={entry.id} data-kind={entry.kind} data-category={category}>
            <div className="recent-action-heading">
              <strong>{category ?? historyKindLabels[entry.kind]}</strong>
              <time dateTime={entry.committed_at} title={time.toLocaleString()}>
                {time.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}
              </time>
            </div>
            {entry.players.map((player, index) => <div className="recent-action-player" key={index}>
              <strong>{historyPlayerLabel(player, names)}</strong>
              {historyChangeLabels(player.changes).map((label) => <div key={label}>{label}</div>)}
            </div>)}
            {entry.undone ? <small>Undone</small> : entry.superseded && <small>Superseded</small>}
            {source && <button type="button" className="recent-action-correct" disabled={correctionPending}
              aria-label={`Correct entry #${entry.id}`} onClick={() => onCorrect(source)}>Correct…</button>}
          </li>;
        })}</ol>}
      </div>
    </aside>
  </div>;
}
