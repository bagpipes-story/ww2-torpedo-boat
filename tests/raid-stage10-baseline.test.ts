// v0.10.4 S3（11 面からの伸びを艦の数と種類で）の前に取った指紋。S3 は 11 面からの艦隊だけを替える＝1〜10 面の夜と組み立ては S3 の前と 1 ビットも同じ、を固める。
// tests/raid-air-baseline は 10 面を水上機と日進を除いた写しでしか見ない（S2 の前の指紋）ので、ここは今の姿（水上機と日進のいる 10 面）を見る。
// 指紋は S3 の前（4f237f4）の世界で取った値: 模擬の記録（RaidTrial）の決まった欄と水上機の数の写し・10 面の 60 ステップおきの位置の跡・1〜10 面の 1 夜の設定の写し。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { runRaidNight, type RaidTrial } from '../src/core/raid-sim';
import { buildRaidSetup, raidForceOf, raidStageSetup } from '../src/systems/raid-setup';
import { RAID_RULES, raidRun, raidSetup, raidWorld } from './raid-kit';

const sha = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/** 記録の決まった欄と水上機の数（S3 の前の RaidTrial の欄。新しい欄は見ない） */
function projection(t: RaidTrial): unknown[] {
  const a = t.air;
  return [
    t.seed, t.end, t.win, r6(t.endS), t.steps, t.fired, t.hits, t.flagshipHits, t.escortsSunk, t.boatsSunk, t.boats, t.alliesSunk, t.allyGunHits, t.magazine, t.shotDown, t.autoPick,
    t.squads.map((q) => [q.role, q.decoyed, q.fired, q.hits, q.sunk, r6(q.firstFireS), r6(q.firstFireRangeM), q.detectedBeforeFire]),
    a === null ? null : [a.launched, a.flares, a.bombsDropped, a.bombsHitting, a.boatHits, a.boatsSunk, a.runs, a.dodges, a.grounded],
  ];
}

/** 数の写しを決まった形に（NaN と Infinity は文字に。関数は無い） */
function plain(v: unknown): unknown {
  if (typeof v === 'number') return Number.isFinite(v) ? r6(v) : String(v);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v as ArrayLike<unknown>, plain);
  if (v !== null && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, plain((v as Record<string, unknown>)[k])]));
  return v;
}

/** S3 の前の指紋 */
const BEFORE = {
  nights: 'eaf8e11ef2fada26',
  trace: 'b0ce115408d3f4dc',
  setups: 'e19637b776dc8928',
  air10: 'ef94fce27c3e149e',
};

describe('殴り込みの 11 面からの伸び（v0.10.4 S3）の前の指紋: 1〜10 面は 1 ビットも変わらない', () => {
  it('10 面（水上機と日進のいる今の姿）: 3 つの編成 × seed 1〜2 の記録と水上機の数が S3 の前と同じ', () => {
    const setup = raidSetup(10);
    const rows: unknown[] = [];
    for (const [sq, dd] of [[1, 0], [4, 2], [8, 3]] as const) for (const seed of [1, 2]) rows.push(projection(runRaidNight(setup, raidForceOf(sq, dd, 'auto'), seed)));
    expect(sha(JSON.stringify(rows))).toBe(BEFORE.nights);
  }, 60_000);
  it('10 面の 8 隊＋駆逐艦 3・seed 7 の 60 ステップおきの位置の跡が S3 の前と同じ', () => {
    const w = raidWorld(8, 3, 'auto', 7, raidSetup(10));
    const trace: number[] = [];
    raidRun(w, 420, (x) => {
      if (x.steps % 60 !== 0) return;
      for (const b of x.boats) trace.push(r6(b.state.x), r6(b.state.y), b.afloat ? 1 : 0);
      for (const s of x.ships) trace.push(r6(s.state.x), r6(s.state.y), s.hitsTaken);
    });
    trace.push(w.end, w.steps);
    expect(sha(JSON.stringify(trace))).toBe(BEFORE.trace);
  }, 60_000);
  it('1〜10 面の 1 夜の敵の設定（艦・位置・速さ・見張り・魚雷への射撃）が S3 の前と同じ', () => {
    const all: unknown[] = [];
    // v0.13.1 S2: 改装の段の欄（撃ってよい段のビット・旗艦への砲撃の割り）は足しただけ＝指紋の外（駆逐艦のビットは allyGunTargets と同じ＝tests/raid-refit）
    for (let n = 1; n <= 10; n++) {
      const { allyTargetMask: _m, flagGunPerTorpedo: _f, ...rest } = raidStageSetup(gameData, RAID_RULES, n);
      all.push(plain(rest));
    }
    expect(sha(JSON.stringify(all))).toBe(BEFORE.setups);
  });
  it('10 面の夜の水上機の設定が S3 の前と同じ', () => {
    expect(sha(JSON.stringify(plain(buildRaidSetup(gameData, 10).air)))).toBe(BEFORE.air10);
  });
});
