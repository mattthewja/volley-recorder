export type CourtPositions = [number | null, number | null, number | null, number | null, number | null, number | null];

export type SetLineup = {
  revision: number;
  current: CourtPositions;
  previous: { set_number: number; positions: CourtPositions } | null;
  can_undo_swap: boolean;
};

export type LineupEdit =
  | { kind: "current"; positions: CourtPositions }
  | { kind: "copy_previous" | "rotate" | "counter_rotate" | "undo_swap" };
