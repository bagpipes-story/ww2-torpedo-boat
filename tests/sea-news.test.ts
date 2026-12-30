// 殴り込みの知らせの出し方（ui/raid-desk）と、手柄と痛手の写し（systems/strike-feed・raid-strike-feed）の決め（v0.13.20）。
import { afterEach, describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { createHudTelemetry, TARGET_DESTROYER, TARGET_FLAGSHIP, type HudTelemetry } from '../src/core/hud-telemetry';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import {
  RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_RUN_ME, RAID_EV_ALLY_SUNK, RAID_EV_DAWN_RUSH, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_HIT, RAID_EV_LAUNCH, RAID_EV_STAR, createRaidEventLog, pushRaidEvent,
} from '../src/core/raid-events';
import { RAID_FLAGSHIP } from '../src/core/raid-types';
import { createRaidWorld } from '../src/core/raid-world';
import { setLang } from '../src/i18n/lang';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RaidStrikeFeed } from '../src/systems/raid-strike-feed';
import { RaidDesk } from '../src/ui/raid-desk';

/** systems/strike-feed は世界の型（DOM の型を辿る）を import するので動的に読む（tests/raid-night-fittings と同じ） */
type Feed = new (w: unknown, t: HudTelemetry) => { shellHit(x: number, y: number, b: BoatTelemetry): void };
const { StrikeFeed } = (await import(/* @vite-ignore */ ['..', 'src', 'systems', 'strike-feed'].join('/'))) as { StrikeFeed: Feed };

const DT = 1 / 60;
afterEach(() => setLang('ja'));

describe('殴り込みの知らせ（ui/raid-desk）', () => {
  const mount = (onScreen = false): { log: ReturnType<typeof createRaidEventLog>; d: RaidDesk; run: (s: number, danger?: number) => Set<string> } => {
    const log = createRaidEventLog(16);
    const d = new RaidDesk(log, () => onScreen, '第 1 面');
    const run = (s: number, danger = 0): Set<string> => {
      const seen = new Set<string>();
      for (let i = 0; i < Math.round(s * 60); i++) {
        d.update(DT, danger);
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
});

describe('自艇への命中の向き', () => {
  const ship = (x: number, y: number): unknown => ({ state: { x, y, headingDeg: 0, speedMps: 0 }, sinking: false, out: false });
  it('任務（systems/strike-feed）: 自艇の着弾だけを数え、当てた艦の方位。暴風・火の HP の減りでは呼ばれない（世界の知らせだけ）', () => {
    const g = { ships: [ship(1000, 600), ship(400, 1000)], hitBy: 1 };
    const w = { boat: { state: { x: 1000, y: 1000, headingDeg: 0 } }, destroyers: g };
    const t = createHudTelemetry();
    const f = new StrikeFeed(w, t);
    const b = { planeDx: NaN, planeDy: NaN, enemySighted: true, enemyDx: 0, enemyDy: -400 } as BoatTelemetry;
    f.shellHit(1300, 1000, b); // 僚艇の被弾
    expect(t.hurtSeq).toBe(0);
    g.hitBy = 1;
    f.shellHit(1001, 1000, b);
    expect([t.hurtSeq, t.hurtDeg, g.hitBy]).toEqual([1, 270, -1]);
    f.shellHit(1000, 1000, b); // 誰の弾か分からない: 見えている敵の方
    expect([t.hurtSeq, t.hurtDeg]).toEqual([2, 0]);
    f.shellHit(1000, 1000, { ...b, enemySighted: false });
    expect(t.hurtSeq).toBe(3);
    expect(t.hurtDeg).toBeNaN();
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
