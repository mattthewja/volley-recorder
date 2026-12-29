export type CourtPositions = [number | null, number | null, number | null, number | null, number | null, number | null];

export type SetLineup = {
  revision: number;
  current: CourtPositions;
  starting: CourtPositions | null;
  previous: { set_number: number; positions: CourtPositions } | null;
  history: {
    id: number;
    kind: "current" | "starting" | "copy" | "availability" | "rotate";
    saved_at: string;
    positions: CourtPositions;
  }[];
};

export type LineupEdit =
  | { kind: "current" | "starting"; positions: CourtPositions }
  | { kind: "copy_previous" | "rotate" };
