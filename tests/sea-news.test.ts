// 殴り込みの知らせの出し方（ui/raid-desk）と、手柄と痛手の写し（systems/strike-feed・raid-strike-feed）の決め（v0.13.20）。
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { createHudTelemetry, TARGET_DESTROYER, TARGET_FLAGSHIP, type HudTelemetry } from '../src/core/hud-telemetry';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import {
  RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_RUN_ME, RAID_EV_ALLY_SUNK, RAID_EV_BOARD, RAID_EV_BOAT_SUNK, RAID_EV_DAWN_RUSH, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_HIT, RAID_EV_LAUNCH, RAID_EV_STAR,
  createRaidEventLog, pushRaidEvent,
} from '../src/core/raid-events';
import { RAID_FLAGSHIP } from '../src/core/raid-types';
import { createRaidWorld } from '../src/core/raid-world';
import { setLang } from '../src/i18n/lang';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RaidStrikeFeed } from '../src/systems/raid-strike-feed';
import { LINE_GUIDE, LINE_NONE, LINE_URGENT, TONE_BAD } from '../src/ui/line-level';
import { RaidDesk } from '../src/ui/raid-desk';

/** systems/strike-feed は世界の型（DOM の型を辿る）を import するので動的に読む（tests/raid-night-fittings と同じ） */
type Feed = new (w: unknown, t: HudTelemetry) => { shellHit(b: BoatTelemetry): void };
const { StrikeFeed } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'strike-feed'].join('/'))) as { StrikeFeed: Feed };

const DT = 1 / 60;
afterEach(() => setLang('ja'));

describe('殴り込みの知らせ（ui/raid-desk）', () => {
  const mount = (onScreen = false): { log: ReturnType<typeof createRaidEventLog>; d: RaidDesk; run: (s: number, danger?: number, alone?: boolean) => Set<string> } => {
    const log = createRaidEventLog(16);
    const d = new RaidDesk(log, () => onScreen, '第 1 面');
    const run = (s: number, danger = 0, alone = false): Set<string> => {
      const seen = new Set<string>();
      for (let i = 0; i < Math.round(s * 60); i++) {
        d.update(DT, danger, alone);
        seen.add(d.act);
      }
      return seen;
    };
    return { log, d, run };
  };
  it('乗っている隊への 2 つの警告は専用の板: 危険が過ぎるまで、ほかの知らせがいくつ来ても消えない（ユーザーの決め U-A13）', () => {
    for (const [lang, flare, run1] of [['ja', '照明弾！', '転舵でかわせ'], ['en', 'Flare!', 'Turn']] as const) {
      setLang(lang);
      const { log, d, run } = mount();
      pushRaidEvent(log, RAID_EV_AIR_FLARE_ME, 0, 0, 1);
      run(DT, 2);
      expect(d.act).toContain(flare);
      for (let k = 0; k < 6; k++) {
        pushRaidEvent(log, k % 2 ? RAID_EV_ALLY_SUNK : RAID_EV_LAUNCH, 0, 0, 2 + k);
        for (const a of run(0.5, 2)) expect(a).toContain(flare);
      }
      pushRaidEvent(log, RAID_EV_AIR_RUN_ME, 0, 0, 9);
      run(DT, 1);
      expect(`${d.act} ${d.why}`).toMatch(new RegExp(run1, 'i'));
      expect(d.act).toMatch(new RegExp(run1, 'i')); // 大きい字はする事
      expect(d.why).not.toBe('');
      run(1.6, 0);
      expect(d.act).toBe('');
    }
  });
  it('危険が一瞬で過ぎても、警告は 1.5 秒は読める', () => {
    const { log, d, run } = mount();
    pushRaidEvent(log, RAID_EV_AIR_RUN_ME, 0, 0, 1);
    for (const a of run(1.4)) expect(a).not.toBe('');
    run(0.3);
    expect(d.act).toBe('');
  });
  it('1 つの知らせは 1.6 秒は出す。続けて来たら、待つのは大事な方の 1 つ', () => {
    const { log, d, run } = mount();
    run(5); // 面の名が消える
    expect(d.line).toBe('');
    pushRaidEvent(log, RAID_EV_DAWN_RUSH, 0, 0, 5);
    run(DT);
    const first = d.line;
    expect(first).not.toBe('');
    pushRaidEvent(log, RAID_EV_ALLY_SUNK, 1, 0, 5.1);
    pushRaidEvent(log, RAID_EV_LAUNCH, 0, 0, 5.2); // 軽い知らせは大事な方を押しのけない
    run(1.4);
    expect(d.line).toBe(first);
    run(0.4);
    expect(d.line).not.toBe(first);
    expect(d.line).toContain('沈');
    run(4);
    expect(d.line).toBe('');
  });
  it('旗艦への命中と、画面に写っている護衛の撃沈は印に任せる。画面の外の撃沈は行で知らせる', () => {
    const inSight = mount(true);
    inSight.run(5);
    pushRaidEvent(inSight.log, RAID_EV_FLAG_HIT, 1, 13, 5);
    pushRaidEvent(inSight.log, RAID_EV_ESCORT_SUNK, 0, 3, 5);
    inSight.run(0.5);
    expect(inSight.d.line).toBe('');
    const away = mount(false);
    away.run(5);
    pushRaidEvent(away.log, RAID_EV_ESCORT_SUNK, 0, 3, 5);
    pushRaidEvent(away.log, RAID_EV_STAR, 0, 0, 5);
    away.run(0.5);
    expect(away.d.line).not.toBe('');
  });
  it('始まりの面の名と全体方針は 4.5 秒そのまま。大事な知らせ（味方の沈没・夜明けの突撃）だけが割り込む', () => {
    const calm = mount();
    calm.run(0.5);
    pushRaidEvent(calm.log, RAID_EV_LAUNCH, 0, 0, 1);
    pushRaidEvent(calm.log, RAID_EV_STAR, 0, 0, 1);
    calm.run(3.8);
    expect(calm.d.line).toBe('第 1 面');
    calm.run(0.4);
    expect(calm.d.line).not.toBe('第 1 面'); // 待っていた知らせは捨てない
    expect(calm.d.line).not.toBe('');
    const grave = mount();
    grave.run(2);
    pushRaidEvent(grave.log, RAID_EV_ALLY_SUNK, 1, 0, 2);
    grave.run(0.1);
    expect(grave.d.line).toContain('沈');
  });
  it('護衛への不発は行で出す（印が無い）。ほかの知らせを押しのけない', () => {
    const { log, d, run } = mount(true);
    run(5);
    pushRaidEvent(log, RAID_EV_ESCORT_DUD, 0, 0, 5);
    run(DT);
    expect(d.line).toContain('不発');
    run(4);
    pushRaidEvent(log, RAID_EV_DAWN_RUSH, 0, 0, 9);
    run(0.5);
    const rush = d.line;
    pushRaidEvent(log, RAID_EV_ALLY_SUNK, 1, 0, 9.5);
    pushRaidEvent(log, RAID_EV_ESCORT_DUD, 0, 0, 9.6);
    run(0.5);
    expect(d.line).toBe(rush);
    run(1);
    expect(d.line).toContain('沈');
  });
  it('乗っている隊が無くなって移ったら、1 つの知らせに言う（日本語と英語）。押しただけの乗り換えは今までどおり', () => {
    for (const [lang, want] of [['ja', '第 1 隊 全滅 ・ 第 2 隊に乗った'], ['en', 'Squad 1 lost · Now on Sq 2']] as const) {
      setLang(lang);
      const { log, d, run } = mount();
      run(5);
      pushRaidEvent(log, RAID_EV_BOAT_SUNK, 0, 1, 5);
      run(2);
      const was = d.line;
      pushRaidEvent(log, RAID_EV_BOAT_SUNK, 0, 0, 7);
      run(DT * 2);
      expect(d.line).toBe(was); // 沈没だけの行は、次の隊の画面で読ませない
      pushRaidEvent(log, RAID_EV_BOARD, 1, 0, 7); // 乗り換えは次のフレームに来る
      run(DT);
      expect([d.line, d.kind, d.tone]).toEqual([want, LINE_URGENT, TONE_BAD]); // 悪い知らせ＝頭の切れ端が琥珀（ui/line-runs）
      run(3);
      expect(d.line).toBe(want);
      run(4);
      pushRaidEvent(log, RAID_EV_BOARD, 2, 0, 14);
      run(0.1);
      expect(d.line).toContain(lang === 'ja' ? '第 3 隊に乗った' : '3');
      expect(d.line).not.toContain(lang === 'ja' ? '全滅' : 'lost');
    }
  });
  it('行が空いていても、沈没だけの行を先に出さない。乗り換えが無ければ 0.1 秒で出す。乗っていない隊の全滅は、乗り換えとつながない', () => {
    const { log, d, run } = mount();
    pushRaidEvent(log, RAID_EV_BOARD, 0, 0, 0);
    run(9);
    expect(d.line).toBe('');
    pushRaidEvent(log, RAID_EV_BOAT_SUNK, 0, 0, 9);
    run(DT);
    expect(d.line).toBe('');
    run(0.15);
    expect(d.line).toContain('残り 0 隻');
    run(9);
    pushRaidEvent(log, RAID_EV_BOAT_SUNK, 2, 0, 19);
    run(DT);
    expect(d.line).toContain('第 3 隊');
    pushRaidEvent(log, RAID_EV_BOARD, 1, 0, 19);
    run(2);
    expect(d.line).toContain('第 2 隊に乗った');
    expect(d.line).not.toContain('全滅');
  });
  it('乗れる隊がもう無い間は、その事をいつも出しておく。知らせが来ればそちらを、済めば戻る', () => {
    for (const [lang, want] of [['ja', '乗れる隊なし ・ 味方の艦が戦闘中'], ['en', 'No squad to board · Friendly ships fighting on']] as const) {
      setLang(lang);
      const { log, d, run } = mount();
      run(5, 0, true);
      expect([d.line, d.kind]).toEqual([want, LINE_GUIDE]);
      pushRaidEvent(log, RAID_EV_ALLY_SUNK, 1, 0, 6);
      run(0.1, 0, true);
      expect(d.line).not.toBe(want);
      run(4, 0, true);
      expect(d.line).toBe(want);
      run(0.1);
      expect([d.line, d.kind]).toEqual(['', LINE_NONE]);
    }
  });
});

describe('自艇への命中の向き', () => {
  const ship = (x: number, y: number): unknown => ({ state: { x, y, headingDeg: 0, speedMps: 0 }, sinking: false, out: false });
  it('任務（systems/strike-feed）: 世界が言う出どころの方位。沿岸砲の弾を、見えている大発や機の方と言わない', () => {
    const g = { ships: [ship(1000, 600), ship(400, 1000)], hitBy: 1 };
    const shore = (x: number, y: number): { p: { x: number; y: number }; state: { hits: number } } => ({ p: { x, y }, state: { hits: 0 } });
    const shores = [shore(1000, 1500), shore(1500, 1000)];
    const w = { boat: { state: { x: 1000, y: 1000, headingDeg: 0 } }, destroyers: g, shoreGuns: { shores }, lastHit: null as string | null };
    const t = createHudTelemetry();
    const f = new StrikeFeed(w, t);
    const b = { planeDx: 300, planeDy: 300, enemySighted: true, enemyDx: 0, enemyDy: -400 } as BoatTelemetry;
    const hit = (why: string | null, tel = b): [number, number] => { w.lastHit = why; f.shellHit(tel); w.lastHit = null; return [t.hurtSeq, t.hurtDeg]; };
    hit(null); // 僚艇の被弾
    expect(t.hurtSeq).toBe(0);
    expect(hit('destroyed')).toEqual([1, 270]); // 当てた艦（近くの機ではない）
    expect(g.hitBy).toBe(-1);
    shores[0]!.state.hits = 1;
    expect(hit('shore_battery')).toEqual([2, 180]);
    shores[1]!.state.hits = 1; // 今度は東の砲台
    expect(hit('shore_battery')).toEqual([3, 90]);
    expect(hit('barge_fire')).toEqual([4, 0]);
    expect(hit('pt_fire')).toEqual([5, 0]);
    expect(hit('bombed')).toEqual([6, 135]);
    expect(hit('air_strike')).toEqual([7, 135]);
    for (const why of ['mine', 'friendly_fire', 'destroyed']) expect(hit(why)[1], why).toBeNaN(); // 向きの無い輪だけ
    expect(hit('barge_fire', { ...b, enemySighted: false })[1]).toBeNaN();
    expect(t.hurtSeq).toBe(11);
  });
  it('殴り込み（systems/raid-strike-feed）: 乗っている隊の艇だけ。命中の印は自分の隊の手柄と旗艦だけ', () => {
    const w = createRaidWorld(buildRaidSetup(gameData, 1), raidForceOf(2, 0, 'auto'), 1);
    const f = new RaidStrikeFeed(w);
    f.update(0);
    const mine = w.squads[0]!.boats[1]!.state;
    const other = w.squads[1]!.boats[0]!.state;
    f.shellHit(other.x, other.y, false);
    expect(f.t.hurtSeq).toBe(0);
    f.shellHit(mine.x + 3, mine.y, false);
    expect(f.t.hurtSeq).toBe(1);
    expect(f.t.hurtDeg).toBeGreaterThanOrEqual(0);
    f.shellHit(mine.x, mine.y, true);
    expect([f.t.hurtSeq, Number.isNaN(f.t.hurtDeg)]).toEqual([2, true]);
    f.torpedoHit(1, 500, 500, false, 1, 2); // ほかの隊が護衛に
    expect(f.t.hitSeq).toBe(0);
    f.torpedoHit(RAID_FLAGSHIP, 500, 500, true, 1, 13); // 不発
    expect(f.t.hitSeq).toBe(0);
    f.torpedoHit(RAID_FLAGSHIP, 500, 500, false, 2, 13);
    expect([f.t.hitSeq, f.t.hitKind, f.t.hitN, f.t.hitOf]).toEqual([1, TARGET_FLAGSHIP, 2, 13]);
    f.shipSinking(1);
    expect([f.t.sinkSeq, f.t.sinkKind, f.t.sinkBig]).toEqual([1, TARGET_DESTROYER, 0]); // ほかの隊が沈めた護衛は小さい印
    f.shipSinking(RAID_FLAGSHIP);
    expect([f.t.sinkKind, f.t.sinkBig]).toEqual([TARGET_FLAGSHIP, 1]);
  });
});
