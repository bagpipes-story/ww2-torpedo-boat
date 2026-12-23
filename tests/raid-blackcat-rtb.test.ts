// v0.13.1 IP4（ユーザーの要望 2026-12-20「ブラックキャットは水上機母艦がいなくなったら画面外にフェードアウトするようにしてください。（基地に帰投）」）:
// 母艦が沈むと飛んでいる機は嫌がらせをやめて基地へ帰る（core/raid-blackcat の段 RTB → GONE）。輪にいた機は onStation から外れ、艦隊の見張りと観測の倍率はその母艦の分が終わる・
// 航過は増えない・行き先は旗艦から機への向きの延長が海の縁を出る点の rtb_out_m 先（艦隊の上を越えない）・飛び立つ前の機は出ない・2 隻目の母艦の機は残る・知らせは母艦ごとに 1 回・
// 濃さ（core/raid-blackcat の raidCatFade。絵は systems/raid-cat-view が 4% 刻みに）は行き先までの残りが rtb_out_m を切ると薄れる。
import { describe, expect, it } from 'vitest';
import { CAT_PH_GONE, CAT_PH_RTB, CAT_PH_WAIT, raidCatFade, raidCatLookoutFactor, type RaidCat } from '../src/core/raid-blackcat';
import { RAID_EV_CAT_RECALL, createRaidEventLog, raidEventIndex } from '../src/core/raid-events';
import { RAID_TIER_AV, RAID_TIER_DD } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RaidFxBridge } from '../src/systems/raid-fx-bridge';
/** 機ごとの onCatRecall を数える本当の口（知らせの輪は捨てる） */
class RecallSpy extends RaidFxBridge {
  readonly recalls: number[] = [];
  constructor() {
    super(createRaidEventLog(64), 8);
  }
  override onCatRecall(cat: number): void {
    this.recalls.push(cat);
    super.onCatRecall(cat);
  }
}
/** 世界と spy を作る（spy.w を付ける） */
function worldWithSpy(squads: number, tiers: readonly number[], seed: number): { w: RaidWorld; spy: RecallSpy } {
  const spy = new RecallSpy();
  const w = createRaidWorld(RAID_SETUP, raidForceOf(squads, tiers.length, 'auto', tiers.map((_, i) => i + 1), [...tiers]), seed, spy);
  spy.w = w;
  return { w, spy };
}
import { raidForceOf } from '../src/systems/raid-setup';
import { raidEventJa } from '../src/ui/raid-lines';
import { raidEventEn } from '../src/ui/raid-lines-en';
import { RAID_SETUP } from './raid-kit';

const BC = RAID_SETUP.blackCat;
const outside = (w: RaidWorld, x: number, y: number): boolean => x < 0 || y < 0 || x > w.setup.bounds.width || y > w.setup.bounds.height;
/** 浮いている艦のうち嫌がらせを受けていない艦（無ければ -1） */
const calmShip = (w: RaidWorld): number => w.ships.findIndex((s) => !s.sinking && s.distractUntilS <= w.nowS);

describe('母艦が沈むとブラックキャットは基地へ帰投（v0.13.1 IP4）', () => {
  it('1 面・2 隊・母艦 1 隻: 母艦が 2 機とも輪に着いた後・150 秒より前に沈む夜（seed 1〜16 の最初。v0.13.1 IP5b で母艦が友軍の近くに着く＝沈むのは 126 秒から。前は 120 秒）は、機が帰り、海の外で消える。見張りの倍率は 1 に戻り航過は増えない', () => {
    let found: ReturnType<typeof worldWithSpy> | null = null;
    for (let seed = 1; seed <= 16 && found === null; seed++) {
      const x = worldWithSpy(2, [RAID_TIER_AV], seed);
      while (x.w.allies[0]!.afloat && stepRaidWorld(x.w) === RAID_END_NONE);
      if (!x.w.allies[0]!.afloat && x.w.nowS < 150 && x.w.cats!.cats.every((c) => c.arrived)) found = x; // 機が海の外へ着くまで夜が続く
    }
    if (found === null) throw new Error('母艦が機の着いた後に沈む夜が無い');
    const { w, spy } = found;
    const recalls = spy.recalls;
    expect(recalls).toEqual([]);
    expect(w.cats!.onStation).toBe(2);
    const arrived = w.cats!.cats.filter((c) => c.arrived).length;
    const on0 = w.cats!.onStation;
    expect(arrived).toBe(2);
    const f = w.ships[RAID_FLAGSHIP]!.state;
    const at = w.cats!.cats.map((c) => Math.hypot(c.x - f.x, c.y - f.y));
    stepRaidWorld(w);
    const t0 = w.nowS;
    expect(w.cats!.cats.map((c) => c.phase)).toEqual([CAT_PH_RTB, CAT_PH_RTB]);
    expect(w.cats!.onStation).toBe(on0 - arrived);
    expect(recalls).toEqual([0, 1]);
    // 行き先は旗艦から遠ざかる側（艦隊の上を越えない）で海の外
    w.cats!.cats.forEach((c, i) => {
      expect(Math.hypot(c.exitX - f.x, c.exitY - f.y)).toBeGreaterThan(at[i]!);
      expect(outside(w, c.exitX, c.exitY)).toBe(true);
    });
    const runs = w.cats!.runs;
    const diag = Math.hypot(w.setup.bounds.width, w.setup.bounds.height);
    const limitS = (diag + BC.rtbOutM) / (BC.speedMps * w.setup.timeScale);
    const goneAt = [NaN, NaN];
    while (stepRaidWorld(w) === RAID_END_NONE && goneAt.some((g) => g !== g)) {
      w.cats!.cats.forEach((c, i) => {
        if (c.phase === CAT_PH_GONE && goneAt[i] !== goneAt[i]) {
          goneAt[i] = w.nowS;
          expect(outside(w, c.x, c.y), `cat ${i}`).toBe(true);
        }
      });
    }
    for (const g of goneAt) expect(g - t0).toBeLessThan(limitS);
    expect(w.cats!.runs).toBe(runs);
    expect(w.cats!.onStation).toBe(0);
    const k = calmShip(w);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(raidCatLookoutFactor(w, k)).toBe(1);
    // 帰った機は戻らない
    for (let i = 0; i < 600 && stepRaidWorld(w) === RAID_END_NONE; i++);
    expect(w.cats!.cats.map((c) => c.phase)).toEqual([CAT_PH_GONE, CAT_PH_GONE]);
    expect(recalls).toEqual([0, 1]);
  });

  it('飛び立つ前に母艦が沈めば機は出ない（GONE・知らせなし）', () => {
    const { w, spy } = worldWithSpy(2, [RAID_TIER_AV], 5);
    const recalls = spy.recalls;
    stepRaidWorld(w);
    w.allies[0]!.afloat = false;
    while (w.nowS < BC.launchS + 30 && stepRaidWorld(w) === RAID_END_NONE);
    expect(w.cats!.cats.map((c) => c.phase)).toEqual([CAT_PH_GONE, CAT_PH_GONE]);
    expect([w.cats!.onStation, w.cats!.runs, recalls.length]).toEqual([0, 0, 0]);
  });

  it('母艦 2 隻: 1 隻目が沈めばその機だけ帰り、2 隻目の機は輪に残る（見張りの倍率は母艦 1 隻ぶん）', () => {
    // 両方の母艦の機が輪に着く夜（seed 1〜16 の最初）を探す
    let w: RaidWorld | null = null;
    for (let seed = 1; seed <= 16 && w === null; seed++) {
      const x = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [1, 2], [RAID_TIER_AV, RAID_TIER_AV]), seed);
      while (x.cats!.onStation < 4 && x.allies.every((a) => a.afloat) && stepRaidWorld(x) === RAID_END_NONE);
      if (x.cats!.onStation === 4 && x.allies.every((a) => a.afloat)) w = x;
    }
    if (w === null) throw new Error('両方の母艦の機が輪に着く夜が無い');
    w.allies[0]!.afloat = false;
    stepRaidWorld(w);
    const ph = w.cats!.cats.map((c) => (c.tender === 0 ? c.phase === CAT_PH_RTB : c.phase !== CAT_PH_RTB && c.phase !== CAT_PH_GONE && c.phase !== CAT_PH_WAIT));
    expect(ph).toEqual([true, true, true, true]);
    expect(w.cats!.onStation).toBe(2);
    for (const s of w.ships) s.distractUntilS = -Infinity;
    expect(raidCatLookoutFactor(w, 1)).toBe(BC.fleetLookoutFactor);
  });

  it('知らせ「ブラックキャットが基地へ帰投」は母艦ごとに 1 回（a は母艦のドックの番号 − 1）・日本語と英語', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [1, 3], [RAID_TIER_DD, RAID_TIER_AV]), 5);
    const log = createRaidEventLog(16);
    const br = new RaidFxBridge(log, 2);
    br.w = w;
    const cats = w.cats!.cats;
    expect(cats.map((c) => c.tender)).toEqual([1, 1]);
    br.onCatRecall(0);
    br.onCatRecall(1);
    expect(log.seq).toBe(1);
    const i = raidEventIndex(log, 1);
    expect([log.kind[i], log.a[i]]).toEqual([RAID_EV_CAT_RECALL, 2]);
    expect(raidEventJa(RAID_EV_CAT_RECALL, 2, 0)).toBe('ブラックキャットが基地へ帰投');
    expect(raidEventEn(RAID_EV_CAT_RECALL, 2, 0)).toBe('Black Cats returning to base');
  });

  it('濃さ: 行き先までの残りが rtb_out_m 以上なら 1・行き先で 0・間は残りに比べて', () => {
    const out = BC.rtbOutM;
    const cat = (dx: number, dy: number): RaidCat => ({ x: 0, y: 0, exitX: dx, exitY: dy } as RaidCat);
    expect(raidCatFade(cat(0, -(out * 3)), out)).toBe(1);
    expect(raidCatFade(cat(out, 0), out)).toBe(1);
    expect(raidCatFade(cat(0, 0), out)).toBe(0);
    expect(raidCatFade(cat(out * 0.6, 0), out)).toBeCloseTo(0.6, 12);
  });
});
