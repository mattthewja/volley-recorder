import type { Player, RosterDetails } from "../../model/roster";
import { searchTerms, searchText } from "../players/playerSearch";

export type RosterPlayer = { player: Player; details: RosterDetails; label: string };

export const rosterFilterFields = [
  { field: "position", title: "Volleyball position", unassigned: "No volleyball position" },
  { field: "team_role", title: "Team role", unassigned: "No team role" },
  { field: "year", title: "Year", unassigned: "No year" },
] as const;

type FilterField = typeof rosterFilterFields[number]["field"];
type FilterValue = string | null;

export type RosterFieldSelection = Partial<Record<FilterField, FilterValue[]>>;

export type RosterFilters = {
  search: string;
  selected: RosterFieldSelection;
};

export const emptyRosterFilters: RosterFilters = { search: "", selected: {} };

export function filterSeasonRoster(roster: RosterPlayer[], filters: RosterFilters) {
  const terms = searchTerms(filters.search);
  return roster.filter(({ player, details }) => {
    const name = searchText(player.name);
    const jersey = searchText(details.jersey);
    return terms.every((term) => name.includes(term) || (jersey !== "" && jersey === term.replace(/^#/, ""))) &&
      matchesRosterFields(details, filters.selected);
  });
}

export function matchesRosterFields(details: RosterDetails, selection: RosterFieldSelection) {
  return rosterFilterFields.every(({ field }) => {
    const selected = selection[field];
    return !selected?.length || selected.includes(searchText(details[field]) || null);
  });
}

export function rosterFilterOptions(
  roster: { details: RosterDetails }[],
  { field, unassigned }: typeof rosterFilterFields[number],
  selected: readonly FilterValue[],
) {
  const choices = new Map<string, string>();
  for (const { details } of roster) {
    const label = details[field]?.trim();
    if (label && !choices.has(searchText(label))) choices.set(searchText(label), label);
  }
  // Keep a selected value clearable if it is renamed or removed while the filter is active.
  for (const value of selected) {
    if (value !== null && !choices.has(value)) choices.set(value, value);
  }
  return [
    { value: null, label: unassigned },
    ...[...choices].sort(([, left], [, right]) => left.localeCompare(right, undefined, { numeric: true }))
      .map(([value, label]) => ({ value, label })),
  ];
}
