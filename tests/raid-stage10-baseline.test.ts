// v0.10.4 S3（11 面からの伸びを艦の数と種類で）の前に取った指紋。S3 は 11 面からの艦隊だけを替える＝1〜10 面の夜と組み立ては S3 の前と 1 ビットも同じ、を固める。
// tests/raid-air-baseline は 10 面を水上機と日進を除いた写しでしか見ない（S2 の前の指紋）ので、ここは今の姿（水上機と日進のいる 10 面）を見る。
// 指紋は S3 の前（4f237f4）の世界で取った値: 模擬の記録（RaidTrial）の決まった欄と水上機の数の写し・10 面の 60 ステップおきの位置の跡・1〜10 面の 1 夜の設定の写し。
// v0.13.1 IP4-4（ユーザーの決め: 開戦 6 秒は艦が撃たない＝enemy.open_fire_s 6）はどの夜も替える。夜の指紋（nights・trace）は open_fire_s を 0 にした data の写しで
// S3 の前と同じ（0 なら前の夜と 1 ビットも同じ）を見て、今の data の夜は IP4-4 で取った NOW で固める。面の設定は IP4-4 の前の data の写し（tests/raid-kit の raidBeforeOpenFire＝
// 3・4 面の旗艦の沈む本数も前の値）で見る。水上機の設定は open_fire_s も沈む本数も持たない＝今の data のまま。
// v0.13.20 IP1（ユーザーの言葉「味方の艦艇が壁にしばらくぶつかり続けます。殴り込みの戦闘マップ自体正方形ですが、左右伸ばしてもよいのでは？」）: 海の幅 12 → 16 km（出発点も 2 km ずらす）と縁の規則
// （core/raid-edge）はどの夜も替える（data の写しでは前へ戻せない規則）＝夜の指紋をみな v0.13.20 IP1 の世界で取り直した。「前と同じ」は取り直した時から先を固める意味になる。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { runRaidNight, type RaidTrial } from '../src/core/raid-sim';
import type { RaidSetup } from '../src/core/raid-types';
import { buildRaidSetup, raidForceOf, raidStageSetup } from '../src/systems/raid-setup';
import { validateRaid } from '../src/config/raid-data';
import { raidBeforeOpenFire, raidDataWith, raidRun, raidSetup, raidWorld } from './raid-kit';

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
  nights: 'b23e7c3ba0766feb',
  trace: '1c1736fa79585c90',
  setups: 'e19637b776dc8928',
  air10: 'ef94fce27c3e149e',
};

/** v0.13.1 IP4-4: open_fire_s を 0 にした 10 面（開戦から撃つ＝IP4-4 の前の夜） */
const DATA0 = raidDataWith(raidBeforeOpenFire);
const RULES0 = validateRaid(DATA0);
const SETUP10_0 = buildRaidSetup(DATA0, 10, RULES0);

/** 今の data の指紋（v0.13.1 IP4-4＝開戦 6 秒は艦が撃たない。IP4-4b で取り直した。v0.13.1 IP7-2c でまた取り直した＝中破・大破の艦は遅く・砲が間遠〔data の damage〕。前の指紋は raidBeforeOpenFire が先に呼ぶ raidBeforeDamage の写しでそのまま通る） */
const NOW = { nights: 'ef39882a7da981a1', trace: '3f4982304017d8bf' };

function nightsHash(setup: RaidSetup): string {
  const rows: unknown[] = [];
  for (const [sq, dd] of [[1, 0], [4, 2], [8, 3]] as const) for (const seed of [1, 2]) rows.push(projection(runRaidNight(setup, raidForceOf(sq, dd, 'auto'), seed)));
  return sha(JSON.stringify(rows));
}

function traceHash(setup: RaidSetup): string {
  const w = raidWorld(8, 3, 'auto', 7, setup);
  const trace: number[] = [];
  raidRun(w, 420, (x) => {
    if (x.steps % 60 !== 0) return;
    for (const b of x.boats) trace.push(r6(b.state.x), r6(b.state.y), b.afloat ? 1 : 0);
    for (const s of x.ships) trace.push(r6(s.state.x), r6(s.state.y), s.hitsTaken);
  });
  trace.push(w.end, w.steps);
  return sha(JSON.stringify(trace));
}

describe('殴り込みの 11 面からの伸び（v0.10.4 S3）の前の指紋: 1〜10 面は 1 ビットも変わらない', () => {
  it('10 面（水上機と日進のいる今の姿・open_fire_s 0）: 3 つの編成 × seed 1〜2 の記録と水上機の数が S3 の前と同じ', () => {
    expect(nightsHash(SETUP10_0)).toBe(BEFORE.nights);
  }, 60_000);
  it('10 面の 8 隊＋駆逐艦 3・seed 7 の 60 ステップおきの位置の跡が S3 の前と同じ（open_fire_s 0）', () => {
    expect(traceHash(SETUP10_0)).toBe(BEFORE.trace);
  }, 60_000);
  it('10 面: 今の data（開戦 6 秒は撃たない・中破と大破の艦は遅く砲が間遠）の記録と位置の跡が v0.13.1 IP7-2c の指紋と同じ', () => {
    expect(nightsHash(raidSetup(10))).toBe(NOW.nights);
    expect(traceHash(raidSetup(10))).toBe(NOW.trace);
  }, 60_000);
  it('1〜10 面の 1 夜の敵の設定（艦・位置・速さ・見張り・魚雷への射撃）が S3 の前と同じ', () => {
    const all: unknown[] = [];
    // v0.13.1 S2: 改装の段の欄（撃ってよい段のビット・旗艦への砲撃の割り）は足しただけ＝指紋の外（駆逐艦のビットは allyGunTargets と同じ＝tests/raid-refit）
    for (let n = 1; n <= 10; n++) {
      const { allyTargetMask: _m, flagGunPerTorpedo: _f, ...rest } = raidStageSetup(DATA0, RULES0, n);
      all.push(plain(rest));
    }
    expect(sha(JSON.stringify(all))).toBe(BEFORE.setups);
  });
  it('10 面の夜の水上機の設定が S3 の前と同じ', () => {
    expect(sha(JSON.stringify(plain(buildRaidSetup(gameData, 10).air)))).toBe(BEFORE.air10);
  });
});
