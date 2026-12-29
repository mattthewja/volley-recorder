export const methodologyVersion = "R01";
export const maxCount = 4_294_967_295;

export const statGroups = [
  { name: "Attack", actions: [
    ["is_k", "IS kill", "q"], ["is_c", "IS continued", "w"], ["is_e", "IS error", "e"],
    ["oos_k", "OOS kill", "a"], ["oos_c", "OOS continued", "s"], ["oos_e", "OOS error", "d"],
    ["unk_k", "Unknown context kill", "z"], ["unk_c", "Unknown context continued", "x"], ["unk_e", "Unknown context error", "c"],
  ] },
  { name: "Serving", actions: [
    ["ace", "Ace", "1"], ["s1", "Serve 1", "2"], ["s2", "Serve 2", "3"],
    ["s3", "Serve 3", "4"], ["serve_error", "Service error", "5"],
  ] },
  { name: "Receiving", actions: [
    ["r0", "Receive 0", "6"], ["r1", "Receive 1", "7"],
    ["r2", "Receive 2", "8"], ["r3", "Receive 3", "9"],
  ] },
  { name: "Setting", actions: [["assist", "Assist", "r"], ["setting_error", "Setting error", "t"]] },
  { name: "Digging", actions: [["dig_success", "Successful dig", "f"], ["dig_error", "Dig error", "g"]] },
  { name: "Blocking", actions: [
    ["block_kill", "Kill block", "v"], ["block_nonkill", "Non-kill block", "b"],
    ["block_assist", "Block assist", "n"], ["block_touch", "Block touch", "m"], ["block_error", "Block error", "h"],
  ] },
] as const;

export const actions = statGroups.flatMap(({ actions }) => [...actions]);
export type Counter = (typeof actions)[number][0];
export type Counts = Partial<Record<Counter, number>>;
export type Participation = "played" | "dnp" | "unknown";

function ratio(numerator: number, denominator: number) {
  return denominator === 0 ? null : numerator / denominator;
}

export function playerMetrics(counts: Counts) {
  const count = (id: Counter) => counts[id] ?? 0;
  const sum = (...ids: Counter[]) => ids.reduce((total, id) => total + count(id), 0);
  const is = sum("is_k", "is_c", "is_e");
  const oos = sum("oos_k", "oos_c", "oos_e");
  const unknown = sum("unk_k", "unk_c", "unk_e");
  const attackAttempts = is + oos + unknown;
  const kills = sum("is_k", "oos_k", "unk_k");
  const attackErrors = sum("is_e", "oos_e", "unk_e");
  const serveAttempts = sum("ace", "s1", "s2", "s3", "serve_error");
  const receiveAttempts = sum("r0", "r1", "r2", "r3");
  const digAttempts = sum("dig_success", "dig_error");
  const blockPositive = sum("block_kill", "block_nonkill", "block_assist", "block_touch");
  return {
    is, oos, unknown, attackAttempts, kills, attackErrors,
    continued: attackAttempts - kills - attackErrors,
    hitting: ratio(kills - attackErrors, attackAttempts),
    isHitting: ratio(count("is_k") - count("is_e"), is),
    oosHitting: ratio(count("oos_k") - count("oos_e"), oos),
    serveAttempts,
    serveAverage: ratio(count("s1") + 2 * count("s2") + 3 * sum("s3", "serve_error"), serveAttempts),
    aceRate: ratio(count("ace"), serveAttempts),
    serveErrorRate: ratio(count("serve_error"), serveAttempts),
    aceErrorRatio: ratio(count("ace"), count("serve_error")),
    receiveAttempts,
    receiveAverage: ratio(count("r1") + 2 * count("r2") + 3 * count("r3"), receiveAttempts),
    perfectPassRate: ratio(count("r3"), receiveAttempts),
    digAttempts,
    digRate: ratio(count("dig_success"), digAttempts),
    blockPositive,
    blockRate: ratio(blockPositive, blockPositive + count("block_error")),
    points: kills + sum("ace", "block_kill"),
  };
}

export function sumCounts(rows: readonly Counts[]): Counts {
  const total: Counts = {};
  for (const row of rows) {
    for (const [id] of actions) {
      total[id] = (total[id] ?? 0) + (row[id] ?? 0);
    }
  }
  return total;
}

export function countsPerSet(count: number, participation: readonly Participation[]) {
  if (participation.includes("unknown")) return null;
  return ratio(count, participation.filter((state) => state === "played").length);
}

export function rotationMetrics({ sw, sl, rw, rl }: { sw: number; sl: number; rw: number; rl: number }) {
  return { breakpoint: ratio(sw, sw + sl), sideout: ratio(rw, rw + rl), differential: sw + rw - sl - rl };
}
