import type { playerMetrics } from "./stats";

export type Metric = keyof ReturnType<typeof playerMetrics>;
const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 2 });
const decimal = (value: number) => value.toFixed(2);
const hitting = (value: number) => value.toFixed(3);

export const metricDisplay: readonly [Metric, string, (value: number) => string][] = [
  ["attackAttempts", "Attack attempts", String], ["is", "IS attempts", String],
  ["oos", "OOS attempts", String], ["unknown", "Unknown-context attempts", String],
  ["kills", "Kills", String], ["continued", "Continued attacks", String], ["attackErrors", "Attack errors", String],
  ["hitting", "Hitting average", hitting], ["isHitting", "IS hitting", hitting], ["oosHitting", "OOS hitting", hitting],
  ["serveAttempts", "Serve attempts", String], ["serveAverage", "Serve average (lower is better)", decimal],
  ["aceRate", "Ace %", percent.format], ["serveErrorRate", "Service error %", percent.format],
  ["aceErrorRatio", "Ace/error ratio", decimal], ["receiveAttempts", "Receive attempts", String],
  ["receiveAverage", "Receive average", decimal], ["perfectPassRate", "Perfect pass %", percent.format],
  ["digAttempts", "Dig attempts", String], ["digRate", "Dig %", percent.format],
  ["blockPositive", "Positive block contributions", String], ["blockRate", "Positive block contribution rate", percent.format],
  ["points", "Player points", String],
];

export function displayStat(value: number | null, format: (value: number) => string) {
  return value === null ? "–" : format(value);
}
