// 艦と艇の立体の模型の決まり（assets/relief-tower・relief-fit・relief-turret・relief-boat。v0.13.15）: 塔の積み方は部品の箱の内・甲板の小物は船体の内で 3 画素より小さい物を置かない・
// 主砲塔は引いた画面（ズーム 0.32）でも甲板から離れて見える・砲身は砲口の点まで届く・自艇の連装 .50 は 2 本の銃身が分かれて見える・艦橋の灯は艦橋だけ。
import { describe, expect, it } from 'vitest';
import { capitalPlan } from '../src/assets/capital-plan';
import { destroyerPlan, planHalfAt, type DestroyerPart, type DestroyerPlan } from '../src/assets/destroyer-plan';
import { bakeRelief } from '../src/assets/relief-bake';
import { reliefBoat } from '../src/assets/relief-boat';
import { MAT } from '../src/assets/relief-mat';
import { shadeRelief } from '../src/assets/relief-shade';
import { reliefShip } from '../src/assets/relief-ship';
import { BOAT_ART_LAYOUTS } from '../src/config/boat-art-config';
import { BOAT_PAINT_DETAILS } from '../src/config/boat-paint-config';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { RELIEF_PALETTES, RIM_COLORS } from '../src/config/relief-art-config';
import { RELIEF_FITS } from '../src/config/relief-fit-config';
import { RELIEF_TOWERS } from '../src/config/relief-tower-config';

const SS = gameData.hitRateModel.world.sprite_scale as number;
const IDS = {
  yamato: 'ijn_battleship_yamato', kongo: 'ijn_battleship_kongo', fuso: 'ijn_battleship_fuso', mogami: 'ijn_cruiser_mogami', myoko: 'ijn_cruiser_myoko', nagara: 'ijn_cruiser_nagara', nisshin: 'ijn_seaplane_tender_nisshin',
  cleveland: 'us_cruiser_cleveland', baltimore: 'us_cruiser_baltimore', northcarolina: 'us_battleship_north_carolina', curtiss: 'us_seaplane_tender_curtiss',
} as const;
type Cap = keyof typeof IDS;
const US: readonly string[] = ['cleveland', 'baltimore', 'northcarolina', 'curtiss'];
const planOf = (k: Cap): DestroyerPlan => { const r = getEnemyRecord(gameData, IDS[k]); return capitalPlan(k, r.length_m * SS, r.beam_m * SS); };
const KINDS = Object.keys(IDS) as Cap[];
type Gun = Extract<DestroyerPart, { t: 'gun' }>;
/** 主砲塔（米の巡洋艦の中心線の 5 インチ連装は数えない＝主砲塔より 1 段暗い） */
const mains = (p: DestroyerPlan): Gun[] => p.parts.filter((q): q is Gun => q.t === 'gun' && q.lift !== undefined && !(US.includes(p.kind) && q.style === 'twin'));

describe('塔の積み方（config/relief-tower-config）', () => {
  it.each(KINDS)('%s: どの段も部品の箱の内・上の段ほど高い所に頂・灯の窓は塔ごとに 1 つまで', (k) => {
    for (const p of planOf(k).parts) {
      if (p.t !== 'pagoda') continue;
      const rows = RELIEF_TOWERS[p.style];
      expect(rows, p.style).toBeDefined();
      let windows = 0;
      for (const q of rows!) {
        // 横の端と前後の端（中心から）
        const [x, y] = q[0] === 'b' ? [Math.abs(q[1]) + q[3] / 2, Math.abs(q[2]) + q[4] / 2] : q[0] === 'd' ? [Math.abs(q[1]) + q[3], Math.abs(q[2]) + q[4]] : q[0] === 'a' ? [q[2], Math.abs(q[1]) + q[3]]
          : q[0] === 'l' || q[0] === 'o' ? [q[1] + q[3], Math.abs(q[2]) + q[3]] : q[0] === 'w' ? [q[2], Math.abs(q[1])] : [Math.max(q[1], q[3]), Math.max(Math.abs(q[2]), Math.abs(q[4]))];
        expect(x, `${p.style} ${q.join(',')} 横`).toBeLessThanOrEqual(p.w / 2 + 2.2);
        expect(y, `${p.style} ${q.join(',')} 前後`).toBeLessThanOrEqual(p.len / 2 + 2.2);
        if (q[0] === 'w') { windows++; expect(q[1], '前の面').toBeLessThan(0); }
      }
      expect(windows).toBeLessThanOrEqual(1);
    }
  });
});

describe('甲板の小物（config/relief-fit-config）', () => {
  const plans = new Map<string, DestroyerPlan>([
    ...KINDS.map((k) => [k, planOf(k)] as const),
    ...([['kagero', 'ijn_destroyer'], ['fletcher', 'us_destroyer'], ['mutsuki', 'ijn_destroyer_mutsuki_enemy'], ['subchaser', 'ijn_subchaser']] as const).map(([k, id]) => { const r = getEnemyRecord(gameData, id); return [k, destroyerPlan(k, r.length_m * SS, r.beam_m * SS)] as const; }),
  ]);
  it('表の形はどれも艦の形・置き場は船体の甲板の内・大きさはズーム 1 の画面で 3 画素（1.8 単位）以上（点を散らさない）', () => {
    for (const [k, rows] of Object.entries(RELIEF_FITS)) {
      const p = plans.get(k)!;
      expect(p, k).toBeDefined();
      for (const q of rows) {
        const id = `${k} ${q.join(',')}`;
        const x = q[0] === 'rail' ? q[3] : q[2];
        const half = q[0] === 'aa' || q[0] === 'vent' ? q[3] : q[0] === 'thrower' ? 1.6 : q[0] === 'rail' || q[0] === 'rack' ? 1.4 : (q[3] as number) / 2;
        expect(q[1], id).toBeGreaterThan(0.03);
        expect(q[1], id).toBeLessThan(0.985);
        expect(Math.abs(x) + half, id).toBeLessThan(planHalfAt(p, q[1]));
        if (q[0] !== 'rail') expect(half * 2, id).toBeGreaterThanOrEqual(1.8);
      }
    }
  });
});

describe('主砲塔と砲身（焼いた 1 枚の絵を引いて）', () => {
  /** 中心 (x, y)・半幅 rx・半長 ry の四角の中の明るさの、下から q の所（観測鏡の覆いや背負い式の砲身の影に当たっても屋根の明るさが取れる） */
  const lum = (o: Uint8ClampedArray, w: number, x: number, y: number, rx: number, ry: number, q: number): number => {
    const v: number[] = [];
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) { const k = (Math.round(y + j) * w + Math.round(x + i)) * 4; v.push(0.3 * o[k]! + 0.59 * o[k + 1]! + 0.11 * o[k + 2]!); }
    return v.sort((a, b) => a - b)[Math.floor(v.length * q)]!;
  };
  it.each(KINDS.filter((k) => k !== 'curtiss'))('%s: 主砲塔の屋根は脇の甲板の 1.7 倍より明るい（ズーム 0.32 で数えられる）・砲口の点まで砲身がある', (k) => {
    const p = planOf(k);
    const f = US.includes(k) ? 'ally' : 'enemy';
    const [d, pad] = [1, 12];
    const [w, h] = [Math.ceil(p.B * d) + pad * 2, Math.ceil(p.L * d) + pad * 2].map((n) => Math.ceil(n / 16) * 16) as [number, number];
    const work = reliefShip(p, RELIEF_PALETTES[f], d, w, h, pad);
    work.dress!();
    const F = work.F;
    const guns = mains(p);
    expect(guns.length).toBeGreaterThanOrEqual(3);
    for (const g of guns) {
      const tip = g.cy - g.dir * (g.len / 2 + g.barrel - 2);
      const dx = g.style === 'single12' ? 0 : (g.dx ?? 1.4);
      const deckZ = Math.min(F.at(2, g.cy), F.at(p.B - 2, g.cy));
      expect(F.at(g.cx + dx, tip), `${k} 砲口 ${tip.toFixed(0)}`).toBeGreaterThan(deckZ);
    }
    const ow = Math.ceil(p.B); const oh = Math.ceil(p.L);
    const out = new Uint8ClampedArray(ow * oh * 4);
    const A = bakeRelief({ F, dist: work.dist });
    shadeRelief(A, RIM_COLORS[f], out, ow, oh, 1);
    for (const g of guns) {
      const roof = lum(out, ow, g.cx, g.cy, Math.floor(g.w * 0.36), Math.floor(g.len * 0.36), 0.6);
      const side = (lum(out, ow, g.cx - g.w * 0.5 - 7, g.cy, 2, 5, 0.5) + lum(out, ow, g.cx + g.w * 0.5 + 7, g.cy, 2, 5, 0.5)) / 2;
      if (g.w * 0.5 + 9 > planHalfAt(p, g.cy / p.L)) continue; // 脇の甲板が狭い艦首の砲
      expect(roof / side, `${k} ${g.cy.toFixed(0)}`).toBeGreaterThan(1.7);
    }
  });
});

describe('自艇の連装 .50（ユーザー: 操縦席の前後の連装の機銃が分かること）', () => {
  it.each(['elco80', 'elco77', 'higgins78'] as const)('%s: 左右の銃座に、間の空いた 2 本の黒い銃身と白い枠', (k) => {
    const [L, B, d, pad] = [48.8, 12.6, 4, 16];
    const [w, h] = [Math.ceil(B * d) + pad * 2, Math.ceil(L * d) + pad * 2];
    const { F } = reliefBoat(BOAT_ART_LAYOUTS[k], BOAT_PAINT_DETAILS[k], L, B, RELIEF_PALETTES.own, d, w, h, pad);
    const at = (x: number, y: number): number => F.m[Math.floor(F.px(y)) * w + Math.floor(F.px(x))]!;
    const guns = BOAT_ART_LAYOUTS[k].guns.filter((_, i) => BOAT_PAINT_DETAILS[k].guns[i] === 'twin50');
    expect(guns).toHaveLength(2);
    for (const [f, xf] of guns) {
      const [x, y] = [B / 2 + xf * B, f * L];
      // 銃身の列を横に切る: 黒い鋼が 2 つに分かれている
      let runs = 0;
      for (let i = -2.4, prev = false; i <= 2.4; i += 0.25) { const on = at(x + i, y - 1.2) === MAT.barrel; if (on && !prev) runs++; prev = on; }
      expect(runs, `${k} ${xf}`).toBe(2);
      let ring = 0;
      for (let a = 0; a < 360; a += 10) if (at(x + Math.cos((a * Math.PI) / 180) * 1.85, y + Math.sin((a * Math.PI) / 180) * 1.85) === MAT.turret) ring++;
      expect(ring, `${k} 枠`).toBeGreaterThan(9);
    }
  });
});
