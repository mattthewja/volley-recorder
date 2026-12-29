import { useEffect, useRef, useState } from "react";
import type { RunTask } from "../../app/useTask";
import { desktop } from "../../desktop/client";
import type { Overview } from "../../desktop/contracts";
import type { OpenSetRecording, ReviewSnapshot } from "../../model/recording";
import type { Match } from "../../model/roster";
import { Recorder } from "../recording/Recorder";
import { RecentActions } from "../recording/RecentActions";
import { historyForSet, type CorrectionSource, type History } from "../recording/recording";
import { MatchReview } from "../review/MatchReview";
import { MatchRosterEditor, matchRosterCandidates } from "./MatchRoster";
import { SetControls } from "./SetControls";
import { ViewIcon } from "../../ui/VisualIdentity";
import { MatchResultDialog, SetResultDialog, outcomeLabel } from "./ResultDialogs";
import { playFeedback } from "../../ui/feedback";

type Props = {
  match: Match;
  initial: OpenSetRecording | null;
  overview: Overview;
  histories: Map<number, History>;
  busy: boolean;
  error: string;
  run: RunTask;
  reload: () => Promise<Overview>;
  clearError: () => void;
  onBack: () => void;
};

const views = [["record", "Record"], ["raw", "Raw counts"], ["review", "Match Review"]] as const;
type View = (typeof views)[number][0];

export function MatchWorkspace({ match, initial, overview, histories, busy, error, run, reload, clearError, onBack }: Props) {
  const [active, setActive] = useState(initial);
  const [view, setView] = useState<View>("record");
  const [saving, setSaving] = useState(false);
  const savingNow = useRef(false);
  const [review, setReview] = useState<ReviewSnapshot | null>(null);
  const [correction, setCorrection] = useState<CorrectionSource | null>(null);
  const [historyRevision, setHistoryRevision] = useState<number | null>(null);
  const [editSetResult, setEditSetResult] = useState(false);
  const [editMatchResult, setEditMatchResult] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const animate = overview.preferences.animations;

  useEffect(() => {
    if (view === "review" && !busy) reviewHeading.current?.focus();
  }, [view, busy]);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const transition = content.current?.animate(
      [{ opacity: 0.5, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 150, easing: "ease-out" },
    );
    return () => transition?.cancel();
  }, [view, animate]);

  async function openSet(id?: number) {
    const opened = await desktop.openRecording(match.id, id);
    if (opened) historyForSet(histories, opened.set.id);
    setActive(opened);
    setCorrection(null);
  }

  async function refreshActiveSet(id: number) {
    const set = (await reload()).sets.find((candidate) => candidate.id === id);
    if (!set) throw new Error("The set is no longer available.");
    setActive((current) => current?.set.id === id ? { ...current, set } : current);
  }

  const matchSets = overview.sets.filter((set) => set.match_id === match.id);
  const members = overview.match_rosters.find((roster) => roster.match_id === match.id)?.members ?? [];
  const season = overview.seasons.find(({ id }) => id === match.season_id);

  function navigate(next: View) {
    if (next === view || busy || savingNow.current) return;
    if (next === "review") {
      void run(async () => {
        setReview(await desktop.reviewMatch(match.id));
        setView("review");
      });
    } else {
      clearError();
      setView(next);
    }
  }

  async function changeSet(task: () => Promise<void>) {
    if (savingNow.current) return "Wait for the recording to finish saving.";
    let failure: string | null = "The match is busy. Try again.";
    await run(async () => {
      try {
        await task();
        failure = null;
      } catch (error) {
        failure = String(error);
      }
    });
    return failure;
  }

  const controls =
    <SetControls sets={matchSets} active={active?.set} busy={busy || saving}
      onSelect={(id) => {
        if (!savingNow.current) void run(async () => { await openSet(id); });
      }}
      onAdd={(number) => changeSet(async () => {
        const id = await desktop.setup({ kind: "set", match_id: match.id, number });
        await reload();
        await openSet(id);
      })}
       onRenumber={(set, number) => changeSet(async () => {
         await desktop.changeSet({ kind: "renumber", set_id: set.id, number });
         await reload();
         await openSet(set.id);
      })}
      onComplete={(set) => {
        if (!savingNow.current && !set.completed && match.track_results) {
          setEditSetResult(true);
          return;
        }
        if (!savingNow.current) void run(async () => {
          await desktop.changeSet({ kind: "complete", set_id: set.id, completed: !set.completed });
          if (!set.completed && overview.preferences.sounds) playFeedback("complete");
          await refreshActiveSet(set.id);
        });
      }}
      onDelete={(set) => changeSet(async () => {
        await desktop.changeSet({ kind: "delete", set_id: set.id, expected_number: set.number });
        histories.delete(set.id);
        setActive(null);
        await reload();
        await openSet();
      })}>
     {match.track_results && active?.set.completed &&
       <button disabled={busy || saving} onClick={() => setEditSetResult(true)}>Edit set result…</button>}
     <MatchRosterEditor players={matchRosterCandidates(overview, match.season_id, members)}
       roles={overview.roles}
       members={members} busy={busy || saving}
      onSave={async (before, members) => {
        let failure: string | null = "The match is busy. Try again.";
        await run(async () => {
          try {
            await desktop.changeMatchRoster({ match_id: match.id, set_id: active?.set.id, before, members });
          } catch (error) {
            failure = String(error);
            await reload().catch(() => undefined);
            return;
          }
          failure = null;
          await openSet(active?.set.id);
          await reload();
        });
        return failure;
      }} />
    </SetControls>;

  return <main className="match-page">
    <header className="match-header">
      <div className="match-heading">
        <button className="back-button" disabled={busy || saving} onClick={() => { if (!savingNow.current) onBack(); }}>
          <ViewIcon name="back" />Back to matches
        </button>
        <h1 ref={reviewHeading} tabIndex={-1}>{match.opponent}</h1>
        {(season || match.played_on) && <p className="match-context">
          {[season?.name, `Match ${match.number}`, match.played_on].filter(Boolean).join(" · ")}
        </p>}
      </div>
      <div className="toolbar">
        {match.completed && <span className="outcome-label" data-outcome={match.outcome ?? undefined}>
          {match.outcome ? outcomeLabel[match.outcome] : "Complete · No result"}
        </span>}
        <button disabled={busy || saving} onClick={() => { if (!savingNow.current) setEditMatchResult(true); }}>
          {match.completed ? "Edit match result…" : "Complete match…"}
        </button>
      </div>
      {view !== "review" && active && <div className="active-set-label">
        <span className="eyebrow">Active set</span>
        <strong>Set {active.set.number}</strong>
        <small>{match.track_results && active.set.outcome ? outcomeLabel[active.set.outcome] :
          active.set.completed ? "Complete" : "In progress"}
          {match.track_results && active.set.score && ` · ${active.set.score.join("–")}`}
        </small>
      </div>}
    </header>
    {busy && <p role="status">Updating match…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="match-workspace">
      <div className="match-sidebar">
        <nav className="match-view-nav" aria-label="Match views">
          {views.map(([id, label]) => <button key={id} type="button" aria-current={view === id ? "page" : undefined}
            disabled={busy || saving} onClick={() => navigate(id)}><ViewIcon name={id} />{label}</button>)}
        </nav>
        {view === "record" && active && <RecentActions setId={active.set.id} revision={historyRevision} busy={busy}
          correctionPending={busy || saving || correction !== null} onCorrect={setCorrection} />}
      </div>
      <div className="match-content" ref={content}>
        <div hidden={view === "review"}>
          <div className="match-controls">{controls}</div>
          <div id="active-set-panel" role={active ? "tabpanel" : undefined}
            aria-labelledby={active ? `set-tab-${active.set.id}` : undefined} inert={busy}>
            {active ? <Recorder key={active.set.id} setId={active.set.id} view={view === "raw" ? "raw" : "record"}
               initial={active.recording} shortcuts={overview.shortcuts} history={histories.get(active.set.id)!}
               lineup={active.lineup} players={overview.players} matchRoster={members} roles={overview.roles}
               onLineupEdit={(edit) => changeSet(async () => {
                 const id = active.set.id;
                 const lineup = await desktop.changeLineup(id, active.lineup.revision, edit);
                 setActive((current) => current?.set.id === id ? { ...current, lineup } : current);
               })}
              sounds={overview.preferences.sounds}
               navigationBusy={busy || view === "review"} onSaving={(value) => {
                savingNow.current = value;
                setSaving(value);
               }}
               onHistorySaved={setHistoryRevision}
              correction={correction} closeCorrection={() => setCorrection(null)} /> : <p>No sets in this match.</p>}
          </div>
        </div>
        {review && <div hidden={view !== "review"} inert={busy}>
          <MatchReview snapshots={review.sets} history={review.history} trackResults={match.track_results}
            onOpenSet={(id, source) => void run(async () => {
            await openSet(id);
            setCorrection(source ?? null);
            setView("record");
          })} />
        </div>}
      </div>
    </div>
    {editSetResult && active && <SetResultDialog set={active.set} opponent={match.opponent} onClose={() => setEditSetResult(false)}
      onSave={(change) => changeSet(async () => {
        await desktop.changeSet(change);
        await refreshActiveSet(active.set.id);
        if (!active.set.completed && overview.preferences.sounds) playFeedback("complete");
      })} />}
    {editMatchResult && <MatchResultDialog match={match} onClose={() => setEditMatchResult(false)}
      onSave={(change) => changeSet(async () => {
        await desktop.changeMatchResult(change);
        await reload();
        if (view === "review") setReview(await desktop.reviewMatch(match.id));
        if (!match.completed && change.completed && overview.preferences.sounds) playFeedback("complete");
      })} />}
  </main>;
}
