// v0.13.1 S2: 殴り込みの友軍艦の改装（ユーザーの要望 2026-12-17「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるようにしてください。
// 友軍艦をストアで育てていく体験をユーザーに持たせられるようにしたいです。」・ユーザーの決め U-A19「口径で広がる・戦艦は旗艦にも」・U-A20「照明弾と嫌がらせ」）。
// data の形と検査（raid.json の allies.refits・store.json の改装の品 V-S9・enemies.json の米の 4 艦）・ドックの段と次の改装（core/raid-docks）・交換の規則（最終段はどちらか 1 つ）・
// 段ごとの値（駆逐艦の段は今の値）・撃ってよい段のビット（U-A19）・旗艦への砲撃の魚雷の本数ぶん・水上機母艦とブラックキャット（U-A20）・出撃の値の段・知らせと板の文。
import { describe, expect, it } from 'vitest';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { raidHullHp } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { purchaseAlly, raidAllyCards, raidAllyLocked } from '../src/core/raid-allies';
import { raidCatLookoutFactor } from '../src/core/raid-blackcat';
import { raidDockClassOf, raidDocksOfStore, raidDockTiers } from '../src/core/raid-docks';
import { RAID_EV_ALLY_SUNK, RAID_EV_ALLY_TORPEDOED, RAID_EV_CAT_ARRIVE, RAID_EV_ENEMY_TORPEDO } from '../src/core/raid-events';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_DD } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { raidLaunchAt } from '../src/core/raid-torpedoes';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';
import { raidStartChecked } from '../src/systems/raid-start';
import { allyClassJa, raidEndLinesJa, raidEventJa, type RaidEndCounts } from '../src/ui/raid-lines';
import { raidEndLinesEn, raidEventEn } from '../src/ui/raid-lines-en';
import { storeEntriesOf, storeEntryAction, storeEntryState, type StoreEntry } from '../src/ui/store-entries';
import { storeEntriesOfEn, storeEntryActionEn } from '../src/ui/store-entries-en';
import { raidInfoOf, type RaidInfo } from '../src/ui/store-raid-info';
import { RAID_RULES, RAID_SETUP, raidSetup } from './raid-kit';

const ALLIES = getRaidAllyCatalogue(gameData).allies;
const DDS = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_destroyer_4'];
const run = (w: RaidWorld, steps = Infinity): RaidWorld => {
  for (let i = 0; i < steps && stepRaidWorld(w) === RAID_END_NONE; i++);
  return w;
};

describe('data（raid.json の allies.refits・store.json の改装の品・enemies.json の米の 4 艦）', () => {
  it('段の記録は艦種が段の名と同じ・船体は data の値（軽巡 900・重巡 1,100〔v0.13.1 IP1 のバルチモア級〕・戦艦 2,200・母艦 800）', () => {
    const rf = RAID_RULES.allies.refits;
    expect([rf.cl.enemyId, rf.ca.enemyId, rf.bb.enemyId, rf.av.enemyId]).toEqual(['us_cruiser_cleveland', 'us_cruiser_baltimore', 'us_battleship_north_carolina', 'us_seaplane_tender_curtiss']);
    expect([rf.cl, rf.ca, rf.bb, rf.av].map((t) => raidHullHp(gameData, t.enemyId))).toEqual([900, 1100, 2200, 800]);
    expect(getEnemyRecord(gameData, rf.bb.enemyId).length_m).toBe(222.1);
    // 口径で広がる（U-A19）: 前の段の艦種を含み、戦艦だけが戦艦を撃つ
    expect(rf.cl.gunTargetClasses).toEqual(['destroyer', 'light_cruiser', 'seaplane_tender']);
    expect(rf.ca.gunTargetClasses).toEqual([...rf.cl.gunTargetClasses, 'heavy_cruiser']);
    expect(rf.bb.gunTargetClasses).toEqual([...rf.ca.gunTargetClasses, 'battleship']);
    expect(rf.av.blackCats).toBe(2);
  });
  it('改装の品はドックごとに 軽巡（駆逐艦 N 番艦の後）→ 重巡 → 戦艦と水上機母艦（どちらも重巡の後）の 4 品・札には出ない', () => {
    const refits = ALLIES.filter((a) => a.kind === 'refit');
    expect(refits).toHaveLength(16);
    for (let n = 1; n <= 4; n++) {
      const of = (t: string) => refits.find((a) => a.dock === n && a.tier === t)!;
      expect([of('cl').requires, of('ca').requires, of('bb').requires, of('av').requires]).toEqual([DDS[n - 1], of('cl').id, of('ca').id, of('ca').id]);
      expect([of('cl').price, of('ca').price, of('bb').price, of('av').price]).toEqual([12000, 25000, 42000, 30000]); // v0.13.1 IP2（ユーザーの決め「重巡は25000、戦艦は42000、水上機母艦は30000にしてください」）
    }
    expect(raidAllyCards(DDS, ALLIES).some((a) => a.kind === 'refit')).toBe(false);
  });
});

describe('ドックの段と交換（core/raid-docks・core/raid-allies）', () => {
  it('段は持っている一番上の改装・次の改装は 1 つ（重巡だけ 2 つ）・最終段は空', () => {
    const owned = [...DDS, 'raid_dock_1_cl', 'raid_dock_2_cl', 'raid_dock_2_ca', 'raid_dock_3_cl', 'raid_dock_3_ca', 'raid_dock_3_bb', 'raid_dock_4_cl', 'raid_dock_4_ca', 'raid_dock_4_av'];
    const docks = raidDocksOfStore(owned, ALLIES);
    expect(docks.map((d) => d.ship)).toEqual(['cl', 'ca', 'bb', 'av']);
    expect(docks.map((d) => d.next.map((a) => a.tier))).toEqual([['ca'], ['bb', 'av'], [], []]);
    expect(raidDocksOfStore(['raid_destroyer_1'], ALLIES).map((d) => [d.ship, d.next.map((a) => a.id)])).toEqual([['dd', ['raid_dock_1_cl']], [null, []], [null, []], [null, []]]);
    expect(raidDockTiers([1, 2, 3, 4], owned, ALLIES)).toEqual([RAID_TIER_CL, RAID_TIER_CA, RAID_TIER_BB, RAID_TIER_AV]);
    // v0.13.1 IP4-1: off に改装の id があれば出撃する艦はその下（第 3 ドックの戦艦と重巡を外す＝軽巡・第 4 ドックの水上機母艦を外す＝重巡）
    expect(raidDockTiers([1, 2, 3, 4], owned, ALLIES, ['raid_dock_3_bb', 'raid_dock_3_ca', 'raid_dock_4_av'])).toEqual([RAID_TIER_CL, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_CA]);
    expect(raidDockTiers([1, 2], owned, ALLIES, ['raid_dock_1_cl', 'raid_dock_2_cl', 'raid_dock_2_ca'])).toEqual([0, 0]);
    expect(raidDockClassOf(2, ['raid_dock_2_cl'], ALLIES)).toBeNull(); // 配備していないドックは改装を持っていても null
  });
  it('交換: 前の段がまだなら locked・最終段は同じドックのもう一方を持っていれば locked（替えられない）', () => {
    const s: StoreState = { ...emptyStoreState(), points: 100000, owned: ['raid_destroyer_1'] };
    const by = (id: string) => ALLIES.find((a) => a.id === id)!;
    expect(purchaseAlly(s, by('raid_dock_1_ca'), 0, ALLIES)).toEqual({ ok: false, reason: 'locked' });
    const r1 = purchaseAlly(s, by('raid_dock_1_cl'), 0, ALLIES);
    expect(r1.ok && r1.state.points).toBe(88000);
    const s2 = { ...s, owned: [...s.owned, 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_bb'] };
    expect(raidAllyLocked(s2.owned, by('raid_dock_1_av'), 0, ALLIES)).toBe(true);
    expect(purchaseAlly(s2, by('raid_dock_1_av'), 0, ALLIES)).toEqual({ ok: false, reason: 'locked' });
    expect(raidAllyLocked(s2.owned, by('raid_dock_1_av'), 0)).toBe(false); // allies を渡さない古い呼び方は前の品だけを見る
  });
});

describe('ストアのドックの札（ui/store-entries）', () => {
  const docks = (owned: string[]) => storeEntriesOf(gameData, 'ally', owned).filter((e) => e.dock > 0);
  it('配備した駆逐艦は「軽巡へ改装」12,000 点・重巡は 2 つ目に水上機母艦・最終段は改装済み', () => {
    const s: StoreState = { ...emptyStoreState(), points: 50000, owned: [...DDS, 'raid_dock_2_cl', 'raid_dock_2_ca', 'raid_dock_3_cl', 'raid_dock_3_ca', 'raid_dock_3_bb'] };
    const [d1, d2, d3] = docks(s.owned);
    const p = { done: 0, total: 0 };
    expect([d1!.ship, d1!.id, storeEntryState(s, d1!, p).text, storeEntryAction(s, d1!, p).title]).toEqual(['dd', 'raid_dock_1_cl', '改装 12,000 点', '軽巡へ改装']);
    expect([d2!.ship, d2!.id, d2!.alt?.id, storeEntryAction(s, d2!, p).title]).toEqual(['ca', 'raid_dock_2_bb', 'raid_dock_2_av', '戦艦へ改装']);
    expect([d3!.ship, storeEntryState(s, d3!, p).text, storeEntryAction(s, d3!, p)]).toEqual(['bb', '改装済み', { title: '改装済み', sub: '編成の画面で選べる', enabled: false, act: 'none' }]);
    // 今の艦と次の改装の級・数は説明の列（v0.13.8。ui/store-raid-info）
    const info = (entry: StoreEntry): RaidInfo => raidInfoOf({ data: gameData, state: s, entry, branch: 0, swap: null });
    expect(info(d1!).meta).toBe('第 1 ドック ・ フレッチャー級 → クリーブランド級');
    expect(info(d3!).stats.map((x) => [x.label, x.to])).toEqual([['船体', 2200], ['主砲', 16]]);
    const en = storeEntriesOfEn(gameData, 'ally', s.owned).filter((e) => e.dock > 0);
    expect(storeEntryActionEn(s, en[0]!, p).title).toBe('→ Light cruiser');
    expect(en.map((e) => e.id)).toEqual(docks(s.owned).map((e) => e.id));
  });
});

describe('段ごとの値と撃ってよい段（U-A19）', () => {
  it('駆逐艦の段は今の allies の値・記録は今の ally と同じ物', () => {
    const t = RAID_SETUP.allyTiers[RAID_TIER_DD]!;
    const al = RAID_RULES.allies;
    expect([t.holdRangeM, t.gunRangeM, t.sightM, t.detectFactor, t.shellPool, t.torpedoes, t.targetBias, t.stayBack]).toEqual([al.holdRangeM, al.gunRangeM, al.sightM, al.detectFactor, al.shellPool, al.torpedoes, 1, false]);
    expect(RAID_SETUP.allyKits[RAID_TIER_DD]).toBe(RAID_SETUP.ally);
    // v0.13.1 IP2（ユーザーの言葉「アメリカの重巡、軽巡からは魚雷外してください」。IP1 の 8 本をやめた）: 改装した段はみな 0（駆逐艦の本数以下＝魚雷のプールに収まる）。縁を避けるのは改装した段だけ
    expect([RAID_TIER_CL, RAID_TIER_CA, RAID_TIER_BB, RAID_TIER_AV].map((k) => RAID_SETUP.allyTiers[k]!.torpedoes)).toEqual([0, 0, 0, 0]);
    expect(Math.max(RAID_RULES.allies.refits.cl.torpedoes, RAID_RULES.allies.refits.ca.torpedoes)).toBeLessThanOrEqual(al.torpedoes);
    expect([RAID_TIER_DD, RAID_TIER_CL, RAID_TIER_CA, RAID_TIER_BB, RAID_TIER_AV].map((k) => RAID_SETUP.allyTiers[k]!.edgeMarginM > 0)).toEqual([true, true, true, true, true]);
  });
  it('駆逐艦のビットは今の allyGunTargets・旗艦は戦艦の段（戦艦の旗艦）か重巡の段から（重巡の旗艦＝3・8 面）', () => {
    for (let n = 1; n <= 12; n++) {
      const sg = raidSetup(n).stage;
      expect(sg.allyTargetMask.map((m) => (m & (1 << RAID_TIER_DD)) !== 0)).toEqual(sg.allyGunTargets);
      const flag = sg.allyTargetMask[RAID_FLAGSHIP]!;
      expect((flag & (1 << RAID_TIER_BB)) !== 0).toBe(true);
      expect((flag & (1 << RAID_TIER_CA)) !== 0).toBe(n === 3 || n === 8);
      expect((flag & (1 << RAID_TIER_CL)) !== 0).toBe(false);
      // v0.13.1 IP5: 母艦の 5 インチ砲（友軍艦が尽きた後だけ撃つ）は駆逐艦の段と同じ艦（U-A19 の口径）
      expect(sg.allyTargetMask.map((m) => (m & (1 << RAID_TIER_AV)) !== 0)).toEqual(sg.allyGunTargets);
      expect(sg.flagGunPerTorpedo).toBeGreaterThan(0);
    }
  });
});

describe('世界（段ごとの艦・旗艦への砲撃・ブラックキャット）', () => {
  it('段がみな駆逐艦の出撃は段の無い出撃と 1 ビットも同じ夜', () => {
    const a = run(createRaidWorld(RAID_SETUP, raidForceOf(4, 2), 7), 2400);
    const b = run(createRaidWorld(RAID_SETUP, raidForceOf(4, 2, 'auto', [1, 2], [0, 0]), 7), 2400);
    expect([b.nowS, b.torpedoHits, b.escortsSunk, b.allies.map((x) => [x.hp, x.state.x, x.state.y])]).toEqual([a.nowS, a.torpedoHits, a.escortsSunk, a.allies.map((x) => [x.hp, x.state.x, x.state.y])]);
    expect(a.cats).toBeNull();
  });
  it('戦艦の段は旗艦を砲で撃ち、魚雷の本数ぶんに数える（軽巡は旗艦を撃たない）', () => {
    const bb = run(createRaidWorld(RAID_SETUP, raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_BB, RAID_TIER_BB]), 3));
    expect(bb.flagGunTorpedoes).toBeGreaterThan(0);
    expect(bb.ships[RAID_FLAGSHIP]!.hitsTaken).toBeGreaterThanOrEqual(bb.flagGunTorpedoes);
    const cl = run(createRaidWorld(RAID_SETUP, raidForceOf(1, 2, 'auto', [1, 2], [RAID_TIER_CL, RAID_TIER_CL]), 3));
    expect(cl.flagGunTorpedoes).toBe(0);
    expect(cl.allies.map((a) => a.maxHp)).toEqual([900, 900]);
  });
  it('弾薬庫の誘爆は魚雷の命中の本数で数える（戦艦の砲の魚雷 1 本ぶんは U-Q1 の「3 本目・4 本目の命中」に数えない）', () => {
    const kit0 = RAID_SETUP.stage.kits[0]!;
    expect(kit0.magazine?.onHits).toEqual([3, 4]); // 1 面の旗艦（扶桑型）
    // 確率を 1 にした写し: 魚雷 2 本の後の 3 本目は誘爆・砲 2 本ぶん（hitsTaken 2）の後の魚雷 1 本目は誘爆しない
    const setup = { ...RAID_SETUP, stage: { ...RAID_SETUP.stage, kits: [{ ...kit0, magazine: { onHits: [3, 4], chance: [1, 1] } }, ...RAID_SETUP.stage.kits.slice(1)] } };
    const boomAfter = (gun: number): boolean => {
      const w = createRaidWorld(setup, raidForceOf(1, 0), 3);
      const s = w.ships[RAID_FLAGSHIP]!;
      s.hitsTaken = 2;
      w.flagGunTorpedoes = gun;
      // 旗艦の正横 160 m から旗艦の中心へ 1 本（武装の 100 m の後に舷へ当たる）
      const hb = ((s.state.headingDeg + 90) * Math.PI) / 180;
      const x0 = s.state.x + Math.sin(hb) * 160;
      const y0 = s.state.y - Math.cos(hb) * 160;
      expect(raidLaunchAt(w, 0, x0, y0, (s.state.headingDeg + 270) % 360, 160, { dud: 0, erratic: 0 }, 0)).toBe(true);
      for (let i = 0; i < 600 && w.torpedoHits === 0; i++) stepRaidWorld(w);
      expect(w.torpedoHits).toBe(1);
      return w.magazineBoom;
    };
    expect(boomAfter(0)).toBe(true);
    expect(boomAfter(2)).toBe(false);
  });
  it('水上機母艦は撃たず（v0.13.1 IP5 から友軍の後ろに着いていき、友軍艦が尽きれば撃ちに行く＝tests/raid-tender）・ブラックキャットが輪に着いて航過し、見張りを落とす', () => {
    // v0.13.1 IP4: 母艦が沈めば機は基地へ帰る（tests/raid-blackcat-rtb）＝母艦が夜の終わりまで浮いている seed 1 で見る（前は seed 5＝IP1 から 52 秒に九三式で沈む）
    const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 1, 'auto', [1], [RAID_TIER_AV]), 1);
    const x0 = w.allies[0]!.state.x;
    expect(w.cats!.cats).toHaveLength(2);
    run(w, 60 * 90);
    expect(w.allies[0]!.afloat).toBe(true);
    expect(w.allies[0]!.state.x).not.toBe(x0);
    expect(w.allies[0]!.gunHits).toBe(0);
    expect(w.cats!.onStation).toBeGreaterThan(0);
    expect(w.cats!.runs).toBeGreaterThan(0);
    const bc = RAID_SETUP.blackCat;
    // v0.13.1 IP2（ユーザーの言葉「照明弾だけでなく、爆撃するように」）: 航過ごとに bombs 発の爆弾を落とし、bomb_fall_s の後に着く
    expect([bc.bombs, bc.bombHitP > 0, bc.bombDamage > 0, bc.bombFallS > 0]).toEqual([2, true, true, true]);
    const f = raidCatLookoutFactor(w, RAID_FLAGSHIP);
    expect([bc.fleetLookoutFactor, bc.fleetLookoutFactor * bc.distractLookoutFactor]).toContain(f);
  });
  it('v0.13.1 IP2: ブラックキャットの爆弾は bomb_fall_s の後に着き、当たれば的の艦に被害（護衛は船体・旗艦は魚雷の本数へ）。当たらなければ被害なし', () => {
    const bc = RAID_SETUP.blackCat;
    for (const p of [1, 0]) {
      const setup = { ...RAID_SETUP, blackCat: { ...bc, bombHitP: p } };
      const w = createRaidWorld(setup, raidForceOf(2, 1, 'auto', [1], [RAID_TIER_AV]), 5);
      const hull0 = w.ships.map((x) => x.hullHp);
      const flag0 = w.ships[RAID_FLAGSHIP]!.gunTorpedoAcc + w.ships[RAID_FLAGSHIP]!.hitsTaken;
      let dropS = NaN;
      let landS = NaN;
      let ship = -1;
      for (let i = 0; i < 60 * 200 && landS !== landS && stepRaidWorld(w) === RAID_END_NONE; i++) {
        for (const c of w.cats!.cats) {
          if (dropS !== dropS && c.bombAtS === c.bombAtS) {
            dropS = w.nowS;
            ship = c.bombShip;
          }
        }
        if (dropS === dropS && w.cats!.cats.every((c) => c.bombAtS !== c.bombAtS || c.bombShip !== ship)) landS = w.nowS;
      }
      expect(ship, `p ${p}`).toBeGreaterThanOrEqual(0);
      expect(landS - dropS).toBeGreaterThanOrEqual(bc.bombFallS - 0.05);
      expect(landS - dropS).toBeLessThan(bc.bombFallS + 0.1);
      expect(w.cats!.bombHits).toBe(p === 1 ? bc.bombs : 0);
      const s1 = w.ships[ship]!;
      if (p === 0) expect(s1.hullHp).toBe(hull0[ship]);
      else if (ship === RAID_FLAGSHIP) expect(s1.gunTorpedoAcc + s1.hitsTaken).toBeGreaterThan(flag0);
      else expect(s1.hullHp < hull0[ship]! || s1.sinking).toBe(true);
    }
  });
  it('嫌がらせを受けている艦は機へ撃ち、艇と味方の艦を目標にしない（U-A20「見張りと砲を引きつける」。終われば戻る）', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(4, 1, 'auto', [1], [RAID_TIER_AV]), 5);
    let k = -1;
    for (let i = 0; i < 60 * 400 && k < 0 && stepRaidWorld(w) === RAID_END_NONE; i++) k = w.ships.findIndex((s) => !s.sinking && s.target >= 0);
    expect(k).toBeGreaterThanOrEqual(0);
    const s = w.ships[k]!;
    s.distractUntilS = w.nowS + 5;
    stepRaidWorld(w);
    expect(s.target).toBe(-1);
    s.distractUntilS = -Infinity;
    stepRaidWorld(w);
    expect(s.target).toBeGreaterThanOrEqual(0);
  });
  it('艦隊の見張りの倍率は母艦ごとに重なる（2 隻目の母艦の機が着けば 2 乗。母艦 1 隻は今までと同じ）', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [1, 2], [RAID_TIER_AV, RAID_TIER_AV]), 5);
    const fl = RAID_SETUP.blackCat.fleetLookoutFactor;
    expect(w.cats!.cats).toHaveLength(4);
    const k = 1; // 嫌がらせを受けていない艦
    const at = (n: number): number => {
      w.cats!.onStation = n;
      return raidCatLookoutFactor(w, k);
    };
    expect([at(0), at(1), at(2), at(3), at(4)]).toEqual([1, fl, fl, fl * fl, fl * fl]);
  });
});

describe('出撃の値と知らせ', () => {
  it('ドックごとの段を艦の順へ（読めない段は駆逐艦）', () => {
    const s = raidStartChecked(RAID_RULES, 1, 4, 0, 'auto', 1, false, [], [4, 2], [1, 2, 3, 9]);
    expect([s.docks, s.tiers, s.dockTiers]).toEqual([[2, 4], [2, 0], [1, 2, 3, 9]]);
  });
  it('知らせは艦の級（駆逐艦は今の文）・夜の終わりの板の友軍艦の行', () => {
    expect([0, 1, 2, 3, 4].map(allyClassJa)).toEqual(['駆逐艦', '軽巡', '重巡', '戦艦', '水上機母艦']);
    expect(raidEventJa(RAID_EV_ALLY_SUNK, 1, 0)).toBe('味方の駆逐艦 2 番艦が沈没');
    expect(raidEventJa(RAID_EV_ALLY_SUNK, 1, 3)).toBe('味方の戦艦 2 番艦が沈没');
    expect([raidEventJa(RAID_EV_ALLY_TORPEDOED, 0, 1), raidEventJa(RAID_EV_ALLY_TORPEDOED, 0, 1 + 2 * 2)]).toEqual(['味方の駆逐艦 1 番艦に魚雷（不発）', '味方の重巡 1 番艦に魚雷（不発）']);
    expect([raidEventJa(RAID_EV_ENEMY_TORPEDO, 3, 0), raidEventJa(RAID_EV_ENEMY_TORPEDO, 3, 1)]).toEqual(['敵の駆逐艦が味方の駆逐艦へ雷撃', '敵の駆逐艦が味方の艦へ雷撃']);
    // v0.13.1 IP6（ユーザーの言葉 2026-12-22「（照明弾といやがらせ）と出ますが、（照明弾と爆撃）にしてください」）
    expect(raidEventJa(RAID_EV_CAT_ARRIVE, 0, 0)).toBe('ブラックキャットが敵艦隊の上空へ（照明弾と爆撃）');
    expect(raidEventEn(RAID_EV_CAT_ARRIVE, 0, 0)).toBe('Black Cats over the enemy fleet (flares and bombs)');
    expect(raidEventEn(RAID_EV_ALLY_SUNK, 0, 1)).toBe('Friendly light cruiser 1 sunk');
    const c: RaidEndCounts = {
      stage: 1, stageNameJa: 'x', doctrine: 0, autoPick: 0, endS: 100, flagHits: 8, flagHitsToSink: 12, fired: 10, hits: 5, shotDown: 0, escortsSunk: 1, escorts: 4, boatsSunk: 0, boats: 3, alliesSunk: 1, allies: 2,
      alliesMixed: true, flagGun: 4, catRuns: 3, catBombHits: 1,
    };
    const lines = raidEndLinesJa(c);
    // 板の高さは駆逐艦だけの夜と同じ（改装の働きは前の行へ入れる＝幅の広い画面で右下の速さの字に重ならない）
    expect(lines).toHaveLength(raidEndLinesJa({ ...c, alliesMixed: false, flagGun: 0, catRuns: null }).length);
    // v0.13.1 IP2: ブラックキャットのいる夜は旗艦の行が「砲爆撃」・航過の後ろに爆弾の命中
    // v0.13.1 IP3-3b: flagHits は魚雷の命中だけ（板の旗艦への命中は魚雷 ＋ 砲爆撃＝旗艦の命中。tests/raid-refit-ip33b に本当の夜）
    expect(lines[0]).toBe('旗艦への命中 12/12（うち砲爆撃 4 本ぶん）');
    expect(raidEndLinesJa({ ...c, catRuns: null })[0]).toBe('旗艦への命中 12/12（うち砲撃 4 本ぶん）');
    expect(lines[3]).toBe('沈んだ艇 0/3 隻 ・ 友軍艦 1/2 隻 ・ ブラックキャットの航過 3 回・命中 1');
    expect(raidEndLinesJa({ ...c, alliesMixed: false, flagGun: 0, catRuns: null })[0]).toBe('旗艦への命中 8/12');
    expect(raidEndLinesEn(c, 'x')[0]).toBe('Flagship hits 12/12 (4 by guns/bombs)');
    expect(raidEndLinesEn({ ...c, catRuns: null }, 'x')[0]).toBe('Flagship hits 12/12 (4 by gunfire)');
    expect(raidEndLinesEn(c, 'x')[3]).toBe('Boats lost 0/3 · Ships lost 1/2 · Black Cat runs 3 (1 hit)');
  });
});
