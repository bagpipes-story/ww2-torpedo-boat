// 殴り込みの追加装備（v0.13.9）の説明の文が、夜の世界で起こることと同じか（見直しで見つかった 3 つの食い違いの直し）:
// ① CIC の度は「10 本の扇の幅」でなく隣どうしの間隔（扇の全体は 9 倍）② 大型弾頭の Lv1・Lv2 は 2 本で沈む駆逐艦には効かず、何本も要る艦に効く ③ 魚雷艇の誘導の間隔は「約」（次の航過を待つぶん長い）。
import { describe, expect, it } from 'vitest';
import { STORE_TRACK_SECOND_JA } from '../src/config/store-raid-config';
import { RAID_FLAGSHIP, type RaidFx, type RaidWorld } from '../src/core/raid-types';
import { RAID_ALLY_EN } from '../src/i18n/en/store';
import { STORE_RAID_EN } from '../src/i18n/en/store-raid';
import { RULES, ally, lvIds } from './raid-class-kit';
import { MUTE_FX, fitWorld, holdFire, put, quiet, run, strike } from './raid-fittings-kit';

/** 味方の駆逐艦が撃った瞬間の魚雷の針路（撃った順。蛇行する前） */
function launchHeadings(ids: readonly string[]): number[] {
  const w = fitWorld(1, ids, [0], 5);
  const unit = w.allies[0]!.unit;
  const out: number[] = [];
  const seen = new Set<number>();
  (w as { fx: RaidFx }).fx = {
    ...MUTE_FX,
    onTorpedoLaunch: (u) => {
      const k = w.torpedoes.findIndex((t, i) => t.active && w.torpedoOwner[i] === unit && !seen.has(i));
      if (u !== unit) return;
      seen.add(k);
      out.push(w.torpedoes[k]!.headingDeg);
    },
  };
  run(w, 600);
  return out;
}
const turn = (a: number, b: number): number => ((((b - a) % 360) + 540) % 360) - 180;

describe('CIC 戦闘指揮所: 説明の度は 10 本の魚雷の隣どうしの間隔', () => {
  it.each([[[], 3], [['raid_dd_cic'], 2.8], [['raid_dd_cic_2'], 2.6], [['raid_dd_cic_3'], 2.4]] as [string[], number][])('%j: 間隔 %f 度・全体は 9 倍', (ids, deg) => {
    const h = launchHeadings(ids);
    expect(h.length).toBe(RULES.allies.torpedoes);
    for (let i = 1; i < h.length; i++) expect(turn(h[i - 1]!, h[i]!)).toBeCloseTo(deg, 6);
    expect(turn(h[0]!, h[h.length - 1]!)).toBeCloseTo(deg * 9, 6);
    for (const id of ids) {
      expect(ally(id).descJa).toContain(`10 本の魚雷の間隔が ${deg} 度に締まる`);
      expect(RAID_ALLY_EN[id]!.desc).toContain(`the 10 torpedoes run ${deg}° apart`);
    }
  });
  it('説明の列の升の名も間隔（「扇」「fan」は全体の幅と読める。任務の一斉発射の扇は全体の開き）', () => {
    expect([STORE_TRACK_SECOND_JA.ally_cic, STORE_RAID_EN.second.ally_cic]).toEqual([['魚雷の間隔', '度'], ['Torpedo spacing', 'deg']]);
    for (const id of lvIds('raid_dd_cic', 3)) expect([/扇/.test(ally(id).descJa), /\bfan\b/i.test(RAID_ALLY_EN[id]!.desc)], id).toEqual([false, false]);
  });
});

describe('大型弾頭: 何本で沈むかが減るのは、Lv1・Lv2 は 3 本以上の艦（2 本で沈む駆逐艦は Lv3 から）', () => {
  const LV = lvIds('raid_dd_warhead', 3);
  /** 沈む本数 hits の艦（旗艦の本数だけを替えた物）が、駆逐艦の魚雷の何本の命中で沈むか */
  function strikes(ids: readonly string[], hits: number): number {
    const w: RaidWorld = fitWorld(6, ids, [0], 5);
    quiet(w);
    holdFire(w);
    const f = w.ships[RAID_FLAGSHIP]!;
    put(f, 6000, 3000, 90, 0);
    (f as { kit: typeof f.kit }).kit = { ...f.kit, hitsToSink: hits, magazine: null };
    put(w.allies[0]!, 11_000, 9000, 0, 0);
    for (const b of w.boats) Object.assign(b.state, { x: 300, y: 9800 });
    let n = 0;
    while (!f.sinking && n < 40) {
      strike(w, f, w.allies[0]!.unit);
      n++;
    }
    return n;
  }
  it.each([[2, [2, 2, 2, 1]], [3, [3, 2, 2, 2]], [4, [4, 3, 3, 2]], [5, [5, 4, 3, 3]], [13, [13, 9, 8, 7]]] as [number, number[]][])('%i 本で沈む艦は %j 本（なし・Lv1・2・3）', (hits, want) => {
    expect([[], ...LV.map((id) => [id])].map((ids) => strikes(ids, hits))).toEqual(want);
  }, 60_000);
  it('Lv1・Lv2 の説明は「何本も要る艦に効く」（護衛の駆逐艦に効くと読ませない）・Lv3 は「護衛の駆逐艦は 1 本で沈む」', () => {
    for (const id of LV.slice(0, 2)) {
      expect([ally(id).descJa.includes('旗艦や戦艦など、何本も要る艦に効く'), ally(id).descJa.includes('護衛')], id).toEqual([true, false]);
      expect([RAID_ALLY_EN[id]!.desc.includes('for ships that take many hits'), /escort/.test(RAID_ALLY_EN[id]!.desc)], id).toEqual([true, false]);
    }
    expect([ally(LV[2]!).descJa.includes('護衛の駆逐艦は 1 本で沈む'), RAID_ALLY_EN[LV[2]!]!.desc.includes('1 sinks an escort destroyer')]).toEqual([true, true]);
  });
});

describe('魚雷艇の誘導: 間隔は次の航過を待つぶん長い（tests/raid-flag-call）ので「約」', () => {
  it('日本語と英語', () => {
    for (const [k, id] of lvIds('raid_av_call', 3).entries()) {
      const s = [100, 70, 50][k]!;
      expect(ally(id).descJa, id).toContain(`約 ${s} 秒おきに旗艦を照らす`);
      expect(RAID_ALLY_EN[id]!.desc.replaceAll(String.fromCharCode(160), ' '), id).toContain(`about every ${s} s:`);
    }
  });
});
