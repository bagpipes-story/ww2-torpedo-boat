// v0.10.4 S2（ユーザーの決め U-A12: 空母なし・10 面ほどから艦隊の水上機・水上機母艦は出してよい）の前に取った殴り込みの結果の指紋。
// 水上機は data/raid.json の stages[].floatplanes のある面（10 面と、その艦隊を写す 11 面から）だけに作る＝1〜9 面の夜は S2 の前と 1 ビットも同じ、を固める。
// 指紋は S2 の前（d22851f）の世界で取った値: 模擬の記録（RaidTrial）の決まった欄だけの写し（後で欄が増えても変わらない）と、1・9 面の 60 ステップおきの位置の跡。
// 10 面は水上機を切った data の写し（floatplanes を null・v0.10.4 S2c の水上機母艦 日進を除く）で同じ指紋になる＝水上機の無い夜は S2 の前と同じ、を確かめる。
// v0.13.1 IP4-4（ユーザーの決め: 開戦 6 秒は艦が撃たない＝enemy.open_fire_s 6）はどの夜も替える。S2 の前の指紋は open_fire_s を 0 にした data の写しで見る
// （0 なら前の夜と 1 ビットも同じ、を固める。IP4-4 で較正し直した 3・4 面の旗艦の沈む本数も前の値に戻す）。今の data（6 秒）の夜は IP4-4 で取った指紋 NOW で固める。
// v0.13.1 IP7-2（ユーザーの言葉「中破と大破は速力と砲撃力に影響あっていいと思います」・殴り込みだけ）: 中破・大破の艦は遅く・砲が間遠になる＝艦が中破に達した夜は替わる。
// S2 の前の指紋は raidBeforeOpenFire が先に呼ぶ raidBeforeDamage（倍率を 1 に・IP7-2b の較正の値を前に）の写しでそのまま通る。NOW は IP7-2c で取り直した。
// v0.13.1 IP7-2d（見直し）: 5 面の旗艦の沈む本数を 18 → 17（6 面との差が誤差の内だった）＝NOW の 5 面だけ取り直した（ほかの面は IP7-2c の値のまま）。
// v0.13.13（自動が 6 隊から波状攻撃を選ぶ）: 自動が波状攻撃を選ばない写し（tests/raid-kit の raidAutoNoWaves）で、NOW の値は取り直さずに通る＝波状攻撃のほかの方針の夜は 1 ビットも同じ。
// v0.13.20 IP1（ユーザーの言葉「味方の艦艇が壁にしばらくぶつかり続けます。殴り込みの戦闘マップ自体正方形ですが、左右伸ばしてもよいのでは？」）: 海の幅 12 → 16 km（出発点も 2 km ずらす）と縁の規則
// （core/raid-edge）はどの夜も替える（data の写しでは前へ戻せない規則）＝夜の指紋をみな v0.13.20 IP1 の世界で取り直した。「前と同じ」は取り直した時から先を固める意味になる。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { runRaidNight, type RaidTrial } from '../src/core/raid-sim';
import type { RaidSetup } from '../src/core/raid-types';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_RULES, raidAutoNoWaves, raidBeforeOpenFire, raidDataWith, raidRun, raidSetup, raidWorld } from './raid-kit';

const sha = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);
const r6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/** 記録の決まった欄だけ（S2 の前の RaidTrial の欄。新しい欄は見ない） */
function projection(t: RaidTrial): unknown[] {
  return [
    t.seed, t.end, t.win, r6(t.endS), t.steps, t.fired, t.hits, t.flagshipHits, t.escortsSunk, t.boatsSunk, t.boats, t.alliesSunk, t.allyGunHits, t.magazine, t.shotDown, t.autoPick,
    t.squads.map((q) => [q.role, q.decoyed, q.fired, q.hits, q.sunk, r6(q.firstFireS), r6(q.firstFireRangeM), q.detectedBeforeFire]),
  ];
}

const FORCES: readonly (readonly [number, number])[] = [[1, 0], [4, 2], [8, 3]];
const SEEDS = [1, 2];

/** v0.13.1 IP4-4: open_fire_s 0 と IP4-4 の前の旗艦の沈む本数の写し（tests/raid-kit の raidBeforeOpenFire） */
const DATA0 = raidDataWith(raidBeforeOpenFire);
const setup0 = (n: number): RaidSetup => buildRaidSetup(DATA0, n);
/** v0.13.13: 今の data で、自動が波状攻撃を選ばない写し */
const DATA_NW = raidDataWith(raidAutoNoWaves);
const setupNoWaves = (n: number): RaidSetup => buildRaidSetup(DATA_NW, n);

function stageHash(setup: RaidSetup): string {
  const rows: unknown[] = [];
  for (const [sq, dd] of FORCES) for (const seed of SEEDS) rows.push(projection(runRaidNight(setup, raidForceOf(sq, dd, 'auto'), seed)));
  return sha(JSON.stringify(rows));
}

/** S2 の前の指紋（面 → 3 つの編成 × 2 つの seed の記録の写し） */
const BEFORE: Readonly<Record<number, string>> = {
  1: '879ad2dce0f57df0',
  2: '1d790a9475d9cc0e',
  3: 'd4105055bbe7c556',
  4: '9ebd4f43ce7d4998',
  5: '2d7626fd43b97dd5',
  6: 'e5c3f6db52798f33',
  7: '5df38b64ae3e46fe',
  8: 'e323d255f7581de8',
  9: 'e8f54335ac093b6f',
  10: '4e8d116e80e723ef',
};

/** 今の data の指紋（v0.13.1 IP4-4＝開戦 6 秒は艦が撃たない。IP4-4b で取り直した。v0.13.1 IP7-2c でまた取り直した＝中破・大破の艦は遅く・砲が間遠（data の damage）・旗艦の沈む本数 13・12・8・23・18・4 面の夜明けまで 111 秒。面 → 3 つの編成 × 2 つの seed の記録の写し・1 と 9 面の位置の跡） */
const NOW: Readonly<Record<number, string>> = {
  1: '51e6bd0885280ae2',
  2: 'db97e489bf6b7a67',
  3: 'b9605ffec1a6889f',
  4: '4388765a081c80ce',
  5: 'bb932a02a6ff10b7', // v0.13.1 IP7-2d: 5 面の旗艦の沈む本数 18 → 17（前の値は 7c3bcca0f2ac111a）
  6: 'b5ea9ad365878433',
  7: '7af87264bec3107f',
  8: '7d83f4286f978e88',
  9: '20990d8b46d9b328',
};
const NOW_TRACE: Readonly<Record<number, string>> = { 1: '77e47d7bfef23600', 9: '2172fe781b495113' };

function traceHash(setup: RaidSetup): string {
  const w = raidWorld(4, 2, 'auto', 7, setup);
  const trace: number[] = [];
  raidRun(w, 420, (x) => {
    if (x.steps % 60 !== 0) return;
    for (const b of x.boats) trace.push(r6(b.state.x), r6(b.state.y), b.afloat ? 1 : 0);
    for (const s of x.ships) trace.push(r6(s.state.x), r6(s.state.y), s.hitsTaken);
  });
  trace.push(w.end, w.steps);
  return sha(JSON.stringify(trace));
}

describe('殴り込みの水上機（v0.10.4 S2）の前の指紋: 水上機の無い面は 1 ビットも変わらない（v0.13.1 IP4-4 から open_fire_s 0 の写しで）', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('%i 面: 3 つの編成 × 2 つの seed の記録が S2 の前と同じ（open_fire_s 0）', (n) => {
    expect(stageHash(setup0(n))).toBe(BEFORE[n]);
  });
  it('10 面: 水上機を切った data（floatplanes を null・S2c の水上機母艦 日進を除く・open_fire_s 0）では S2 の前と同じ', () => {
    const data = raidDataWith((raid) => {
      raidBeforeOpenFire(raid);
      const st = (raid['stages'] as Record<string, unknown>[])[9]!;
      if ('floatplanes' in st) st['floatplanes'] = null;
      const escorts = st['escorts'] as Record<string, unknown>[];
      const k = escorts.findIndex((e) => e['enemy_id'] === 'ijn_seaplane_tender_nisshin');
      if (k >= 0) escorts.splice(k, 1);
    });
    expect(stageHash(buildRaidSetup(data, 10))).toBe(BEFORE[10]);
  });
  it.each([[1, '9ababe062e01d939'], [9, '6c1a5b53c9b2ef48']] as const)('%i 面の 4 隊＋駆逐艦 2・seed 7 の 60 ステップおきの位置の跡が S2 の前と同じ（open_fire_s 0）', (n, want) => {
    expect(traceHash(setup0(n))).toBe(want);
  });
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('%i 面: 今の data（開戦 6 秒は撃たない・中破と大破の艦は遅く砲が間遠）の記録が v0.13.1 IP7-2c の指紋と同じ', (n) => {
    expect(stageHash(setupNoWaves(n))).toBe(NOW[n]);
  });
  it.each([1, 9])('%i 面: 今の data の 4 隊＋駆逐艦 2・seed 7 の位置の跡が v0.13.1 IP7-2c の指紋と同じ', (n) => {
    expect(traceHash(raidSetup(n))).toBe(NOW_TRACE[n]);
  });
  it('data の検査はそのまま通る', () => {
    expect(RAID_RULES.stages.length).toBeGreaterThanOrEqual(10);
    expect(gameData.raid).toBeTruthy();
  });
});
