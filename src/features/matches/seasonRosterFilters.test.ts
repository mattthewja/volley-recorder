import { expect, it } from "vitest";
import type { RosterDetails } from "../../model/roster";
import { filterSeasonRoster, rosterFilterFields, rosterFilterOptions, type RosterPlayer } from "./seasonRosterFilters";

function row(id: number, firstName: string, lastName: string, details: Partial<RosterDetails>): RosterPlayer {
  const name = `${firstName} ${lastName}`;
  return {
    player: {
      id, name, first_name: firstName, middle_name: null, last_name: lastName,
      preferred_position: null, notes: "", archived: false,
    },
    label: name,
    details: { jersey: null, position: null, team_role: null, year: null, ...details },
  };
}

const roster = [
  row(1, "Alex", "Morgan", { jersey: "07", position: "Setter", team_role: "A team starter", year: "Second year" }),
  row(2, "Ben", "Morgan", { jersey: "7", position: "Libero", team_role: "B team sub", year: "Second year" }),
  row(3, "Chris", "Lee", { jersey: "17", position: "setter", team_role: "B team sub" }),
  row(4, "Daniel", "Brooks", {}),
];

it("matches name parts and exact jersey numbers, including a leading zero", () => {
  expect(filterSeasonRoster(roster, { search: " mOR Al #07 ", selected: {} })).toEqual([roster[0]]);
  expect(filterSeasonRoster(roster, { search: "7", selected: {} })).toEqual([roster[1]]);
  expect(filterSeasonRoster(roster, { search: "#", selected: {} })).toEqual([]);
});

it("combines categories and allows multiple values within a category, including unassigned", () => {
  expect(filterSeasonRoster(roster, {
    search: "", selected: { position: ["setter", "libero"], team_role: ["b team sub"], year: [null] },
  })).toEqual([roster[2]]);
  expect(filterSeasonRoster(roster, {
    search: "morgan", selected: { position: ["setter", "libero"], year: ["second year"] },
  })).toEqual(roster.slice(0, 2));
  expect(filterSeasonRoster(roster, { search: "", selected: { team_role: [null] } })).toEqual([roster[3]]);
});

it("lists options from the full roster and keeps retired selections clearable", () => {
  expect(rosterFilterOptions(roster, rosterFilterFields[0], ["outside hitter"])).toEqual([
    { value: null, label: "No volleyball position" },
    { value: "libero", label: "Libero" },
    { value: "outside hitter", label: "outside hitter" },
    { value: "setter", label: "Setter" },
  ]);
});
