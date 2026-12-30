import { useEffect, useMemo, useState } from "react";
import { desktop } from "../../desktop/client";
import type { Outcome, ReportMatch, SetOutcome } from "../../model/recording";
import { filterReport, summarizePlayerReport, type CountMode } from "./playerReport";

export type ReportSelection = {
  scope: "season" | "selected" | "all";
  seasonIds: number[];
  countMode: CountMode;
  setOutcome: SetOutcome | "all" | "unknown";
  matchOutcome: Outcome | "all" | "unknown";
  category: string;
};

export function initialReportSelection(seasonId?: number): ReportSelection {
  return {
    scope: seasonId === undefined ? "all" : "season",
    seasonIds: seasonId === undefined ? [] : [seasonId],
    countMode: "per_set",
    setOutcome: "all",
    matchOutcome: "all",
    category: "Summary",
  };
}

export function usePlayerReport(selection: ReportSelection, seasonId: number | undefined, enabled = true) {
  const { scope, seasonIds, setOutcome, matchOutcome } = selection;
  const requestIds = useMemo(() => {
    if (scope === "all") return null;
    if (scope === "selected") return seasonIds;
    return seasonId === undefined ? [] : [seasonId];
  }, [scope, seasonIds, seasonId]);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    ids: number[] | null;
    retry: number;
    matches?: ReportMatch[];
    error?: string;
  }>();

  useEffect(() => {
    if (!enabled || requestIds?.length === 0) return;
    let current = true;
    desktop.playerReport(requestIds).then(
      (matches) => { if (current) setResult({ ids: requestIds, retry, matches }); },
      (error) => { if (current) setResult({ ids: requestIds, retry, error: String(error) }); },
    );
    return () => { current = false; };
  }, [enabled, requestIds, retry]);

  const snapshot = enabled && result?.ids === requestIds && result?.retry === retry ? result : undefined;
  const matches = useMemo(() => snapshot?.matches ? filterReport(snapshot.matches, setOutcome, matchOutcome) : undefined,
  [snapshot, setOutcome, matchOutcome]);
  const report = useMemo(() => matches ? summarizePlayerReport(matches) : undefined, [matches]);
  return { report, matches, error: snapshot?.error, emptySelection: requestIds?.length === 0, reload: () => setRetry((value) => value + 1) };
}
