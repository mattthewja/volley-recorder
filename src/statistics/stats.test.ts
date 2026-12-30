import { describe, expect, it } from "vitest";
import { actions, countsPerSet, playerMetrics, rotationMetrics, sumCounts } from "./stats";

describe("R01 statistical methodology", () => {
  it("has 27 unique counter IDs and default shortcuts", () => {
    expect(new Set(actions.map(([id]) => id)).size).toBe(27);
    expect(new Set(actions.map(([, , shortcut]) => shortcut)).size).toBe(27);
  });

  it("matches the independent player fixtures", () => {
    const counts = {
      is_k: 3, is_c: 1, is_e: 1, oos_k: 2, oos_c: 2, oos_e: 1, unk_k: 1, unk_e: 1,
      ace: 2, s1: 3, s2: 2, s3: 1, serve_error: 2, r0: 1, r1: 2, r2: 3, r3: 4,
      dig_success: 7, dig_error: 3, block_kill: 2, block_nonkill: 3,
      block_assist: 4, block_touch: 1, block_error: 2,
    };
    expect(playerMetrics(counts)).toEqual({
      is: 5, oos: 5, unknown: 2, attackAttempts: 12, kills: 6, attackErrors: 3, continued: 3,
      hitting: 0.250, isHitting: 0.400, oosHitting: 0.200, serveAttempts: 10,
      serveAverage: 1.6, aceRate: 0.2, serveErrorRate: 0.2, aceErrorRatio: 1,
      receiveAttempts: 10, receiveAverage: 2, perfectPassRate: 0.4, digAttempts: 10,
      digRate: 0.7, blockPositive: 10, blockRate: 10 / 12, points: 10,
    });
  });

  it("distinguishes undefined ratios, observed zeros and negative hitting", () => {
    expect(playerMetrics({})).toEqual({
      is: 0, oos: 0, unknown: 0, attackAttempts: 0, kills: 0, attackErrors: 0, continued: 0,
      hitting: null, isHitting: null, oosHitting: null, serveAttempts: 0, serveAverage: null,
      aceRate: null, serveErrorRate: null, aceErrorRatio: null, receiveAttempts: 0,
      receiveAverage: null, perfectPassRate: null, digAttempts: 0, digRate: null,
      blockPositive: 0, blockRate: null, points: 0,
    });
    expect(playerMetrics({ ace: 2, unk_c: 2 })).toMatchObject({
      aceRate: 1, serveErrorRate: 0, aceErrorRatio: null, hitting: 0, isHitting: null,
    });
    expect(playerMetrics({ oos_e: 1 }).hitting).toBe(-1);
  });

  it("calculates rates from summed counts and divides per-set counts by confirmed played sets", () => {
    const total = sumCounts([{ is_k: 3, is_c: 2 }, { is_k: 6, is_c: 10, is_e: 4 }]);
    expect(playerMetrics(total).hitting).toBe(0.200);
    expect(countsPerSet(9, ["played", "dnp", "played"])).toBe(4.5);
    expect(countsPerSet(0, ["played"])).toBe(0);
    expect(countsPerSet(9, ["played", "unknown"])).toBe(9);
    expect(countsPerSet(0, ["unknown"])).toBeNull();
    expect(countsPerSet(0, ["dnp"])).toBeNull();
  });

  it("calculates rotation rates and differential from independent fields", () => {
    expect(rotationMetrics({ sw: 3, sl: 2, rw: 4, rl: 1 })).toEqual({
      breakpoint: 0.6, sideout: 0.8, differential: 4,
    });
    expect(rotationMetrics({ sw: 0, sl: 0, rw: 0, rl: 2 })).toEqual({
      breakpoint: null, sideout: 0, differential: -2,
    });
  });
});
