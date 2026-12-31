import type { RosterField, Season, SeasonMembership } from "../../model/roster";

export const rosterFields: readonly [RosterField, string][] = [
  ["jersey", "Jersey number"],
  ["position", "Volleyball position"],
  ["team_role", "Team role"],
  ["year", "Academic or program year"],
];

export function eligibleSources(target: Season, seasons: Season[], memberships: SeasonMembership[]) {
  return rosterSources(target, seasons.filter(({ start_date }) => start_date <= target.start_date), memberships);
}

export function rosterSources(target: Season, seasons: Season[], memberships: SeasonMembership[]) {
  return seasons.flatMap((season) => {
    if (season.id === target.id) return [];
    const membership = memberships.find(({ season_id }) => season_id === season.id);
    return membership ? [{ season, details: membership.details }] : [];
  }).sort((a, b) => b.season.start_date.localeCompare(a.season.start_date) || a.season.id - b.season.id);
}

export function defaultSourceId(sources: ReturnType<typeof eligibleSources>, sharedSourceId = "", useFallback = true) {
  if (sources.some(({ season }) => String(season.id) === sharedSourceId)) return sharedSourceId;
  if (sharedSourceId && !useFallback) return "";
  const [first, second] = sources;
  if (!first || first.season.start_date === second?.season.start_date) return "";
  return String(first.season.id);
}
