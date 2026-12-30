import type { ReactNode } from "react";
import type { Season } from "../../model/roster";
import { reportCategories } from "./playerReport";
import type { ReportSelection } from "./reportSelection";

export function ReportControls({ selection, season, seasons, onChange, children }: {
  selection: ReportSelection;
  season?: Season;
  seasons: Season[];
  onChange: (selection: ReportSelection) => void;
  children?: ReactNode;
}) {
  const { scope, seasonIds, countMode, setOutcome, matchOutcome, category } = selection;
  return <>
    <div className="toolbar report-controls">
      <label>Reporting scope
        <select value={scope} onChange={(event) => {
          const value = event.target.value;
          if (value === "season" || value === "selected" || value === "all") onChange({ ...selection, scope: value });
        }}>
          {season && <option value="season">{season.name}</option>}
          <option value="selected">Selected seasons</option>
          <option value="all">All recorded data</option>
        </select>
      </label>
      <label>Count display
        <select value={countMode} onChange={(event) => onChange({
          ...selection, countMode: event.target.value === "per_set" ? "per_set" : "total",
        })}>
          <option value="total">Totals</option><option value="per_set">Per played set</option>
        </select>
      </label>
      <label>Set outcome
        <select value={setOutcome} onChange={(event) => {
          const value = event.target.value;
          if (value === "all" || value === "won" || value === "lost" || value === "unknown") onChange({ ...selection, setOutcome: value });
        }}>
          <option value="all">All sets</option><option value="won">Won sets</option>
          <option value="lost">Lost sets</option><option value="unknown">No result</option>
        </select>
      </label>
      <label>Match outcome
        <select value={matchOutcome} onChange={(event) => {
          const value = event.target.value;
          if (value === "all" || value === "won" || value === "lost" || value === "tied" || value === "unknown") {
            onChange({ ...selection, matchOutcome: value });
          }
        }}>
          <option value="all">All matches</option><option value="won">Won matches</option>
          <option value="lost">Lost matches</option><option value="tied">Tied matches</option><option value="unknown">No result</option>
        </select>
      </label>
      {children}
    </div>
    {scope === "selected" && <fieldset className="report-options">
      <legend>Seasons in report</legend>
      {seasons.map(({ id, name, start_date }) => <label key={id} className="inline">
        <input type="checkbox" checked={seasonIds.includes(id)} onChange={(event) => onChange({
          ...selection, seasonIds: event.target.checked ? [...seasonIds, id] : seasonIds.filter((value) => value !== id),
        })} />{name} · {start_date}
      </label>)}
    </fieldset>}
    <div className="toolbar report-categories" role="group" aria-label="Statistic category">
      {reportCategories.map(({ name }) => <button key={name} aria-pressed={name === category}
        onClick={() => onChange({ ...selection, category: name })}>{name}</button>)}
    </div>
  </>;
}
