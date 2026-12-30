import type { ReportMatch } from "../../model/recording";
import type { SeasonMembership } from "../../model/roster";
import { matchesRosterFields, rosterFilterFields, rosterFilterOptions, type RosterFieldSelection } from "../matches/seasonRosterFilters";
import { summarizePlayers, type ReferenceMode } from "./playerReport";

export type ReferencePeers =
  | { kind: "all" }
  | { kind: "roster"; selected: RosterFieldSelection }
  | { kind: "players"; ids: number[] };

export type ReferenceSelection = { mode: ReferenceMode; peers: ReferencePeers };

export function referenceTotals(
  totals: ReturnType<typeof summarizePlayers>,
  matches: ReportMatch[],
  peers: ReferencePeers,
  memberships: SeasonMembership[],
  seasonByMatch: ReadonlyMap<number, number>,
) {
  if (peers.kind === "all") return totals;
  if (peers.kind === "players") {
    const ids = new Set(peers.ids);
    return new Map([...totals].filter(([id]) => ids.has(id)));
  }

  const bySeason = new Map<number, Set<number>>();
  for (const { season_id, player_id, details } of memberships) {
    if (!matchesRosterFields(details, peers.selected)) continue;
    const ids = bySeason.get(season_id) ?? new Set<number>();
    ids.add(player_id);
    bySeason.set(season_id, ids);
  }
  return summarizePlayers(matches.flatMap((match) => {
    const seasonId = seasonByMatch.get(match.id);
    const eligible = seasonId === undefined ? undefined : bySeason.get(seasonId);
    return eligible ? match.observations.filter(({ player_id }) => eligible.has(player_id)) : [];
  }));
}

export function referencePeerLabel(peers: ReferencePeers, memberships: SeasonMembership[]) {
  if (peers.kind === "all") return "All eligible players";
  if (peers.kind === "players") return "Selected players";
  return rosterFilterFields.flatMap((filter) => {
    const selected = peers.selected[filter.field] ?? [];
    if (!selected.length) return [];
    return [rosterFilterOptions(memberships, filter, selected)
      .filter(({ value }) => selected.includes(value)).map(({ label }) => label).join(" or ")];
  }).join(" · ");
}
