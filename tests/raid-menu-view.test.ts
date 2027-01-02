// 殴り込みの編成の画面の置き方と海の図（v0.13.11。config/raid-menu-config・ui/raid-menu-plan・core/raid-plan）: どの幅でも物が画面の内で重ならない・日本語と英語の字が枠の内（16 px 以上）・
// 敵の艦隊の図は夜の世界の置き方そのまま（前後と左右の向き・艦どうしが重ならない・左の列にかからない）・方針の線は隊の札の上から始まり艦の上で終わらない・自動の線は夜の世界と同じ選び。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import {
  RAID_MENU_AUTO_JA, RAID_MENU_BACK_JA, RAID_MENU_BACK_PX, RAID_MENU_BERTH, RAID_MENU_BOTTOM, RAID_MENU_DESC, RAID_MENU_DOCK, RAID_MENU_DOCTRINE, RAID_MENU_DOCTRINE_LABEL_JA, RAID_MENU_FLAG_JA, RAID_MENU_FLEET, RAID_MENU_FORCE,
  RAID_MENU_INFO, RAID_MENU_LABEL_HALF, RAID_MENU_LEAD_JA, RAID_MENU_NODE, RAID_MENU_NOT_WON_JA, RAID_MENU_SEA, RAID_MENU_SORTIE_JA, RAID_MENU_SORTIE_PX, RAID_MENU_SQUADS_JA, RAID_MENU_STAT_JA, RAID_MENU_STORE_JA, RAID_MENU_STORE_PX,
  RAID_MENU_STORE_SUB_PX, RAID_MENU_THREAT_JA, RAID_MENU_WON_JA, raidMenuBackRect, raidMenuDescRect, raidMenuDockRect, raidMenuDockShipK, raidMenuDoctrineRect, raidMenuFieldRect, raidMenuFirstNode, raidMenuInfoW,
  raidMenuSortieRect, raidMenuSquadRects, raidMenuStageRects, raidMenuStoreRect, type RaidMenuRect,
} from '../src/config/raid-menu-config';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../src/config/store-dock-config';
import { STAGE_M } from '../src/config/store-stage-config';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_IDS, RAID_DOCTRINE_WAVES, raidStageNameJa } from '../src/core/raid-data';
import { raidAutoPick, raidPlanLanes } from '../src/core/raid-plan';
import { RAID_DOCTRINE_DESC_EN, RAID_DOCTRINE_EN, RAID_MENU_EN, raidFlagshipClassEn } from '../src/i18n/en/raid';
import { setLang } from '../src/i18n/lang';
import { raidStagePlanes, raidStageSetup } from '../src/systems/raid-setup';
import { RAID_DOCTRINE_JA } from '../src/ui/raid-lines';
import { raidStageNameEn } from '../src/ui/raid-lines-en';
import { curveAt, raidFleetPlan, raidLaneCurves } from '../src/ui/raid-menu-plan';
import { RAID_DOCTRINE_DESC_JA, raidEnemyNameJa, raidEscortsJa } from '../src/ui/raid-menu-texts';
import { raidEscortsEn } from '../src/ui/raid-menu-texts-en';
import { wrapPara } from '../src/ui/store-info-layout';
import { walletJa } from '../src/ui/store-texts';
import { walletEn } from '../src/ui/store-texts-en';
import { textWidthPx } from './pt-ui-kit';

const RULES = validateRaid(gameData);
const S = RULES.player.squadsMax;
const D = RULES.allies.destroyersMax;
const WIDTHS: number[] = [];
for (let w = 1280; w <= 1584; w += 8) WIDTHS.push(w);
const EDGE = [1280, 1400, 1560, 1584];
const overlap = (a: RaidMenuRect, b: RaidMenuRect): boolean => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h && b.y < a.y + a.h;
const plan = (W: number, n: number) => {
  const sg = raidStageSetup(gameData, RULES, n);
  const r = sg.kits.map((k) => getEnemyRecord(gameData, k.enemyId));
  return { sg, p: raidFleetPlan(W, sg.stationBearingDeg, sg.stationRangeM, r.map((x) => x.length_m), r.map((x) => x.beam_m)) };
};
const lanesOf = (d: number, squads: number) => raidPlanLanes(d, squads, RULES.doctrines.auto.decoyMinSquads, RULES.doctrines.waves);
const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
/** 縮めて入れた時の字の大きさ（StoreLabel の set(文, 幅, 下限)） */
const fit = (t: string, px: number, w: number): number => Math.min(px, (px * w) / textWidthPx(t, px));
afterEach(() => setLang('ja'));

describe('編成の画面の置き方', () => {
  it('論理幅 1,280〜1,584 の全部: 押す物はみな画面の余白の内・互いに重ならず・44 px 以上・真ん中のビルド番号と海の図にかからない', () => {
    for (const w of WIDTHS) {
      const st = raidMenuStageRects(w);
      const q = raidMenuSquadRects(w, S);
      const n = RAID_DOCTRINE_IDS.length;
      const top = [st.prev, ...st.nodes, st.next, raidMenuStoreRect(w), raidMenuBackRect(w)];
      const rects = [
        ...top, ...Array.from({ length: D }, (_, k) => raidMenuDockRect(k, D, w, S)), q.prev, ...q.berths, q.next, ...Array.from({ length: n }, (_, i) => raidMenuDoctrineRect(i, n, w)),
        raidMenuDescRect(w), raidMenuSortieRect(w),
      ];
      rects.forEach((r, i) => {
        expect(r.x >= STAGE_M - 1e-6 && r.x + r.w <= w - STAGE_M + 1e-6 && r.y >= 0 && r.y + r.h <= 720, `${w} ${i}`).toBe(true);
        expect(Math.min(r.w, r.h), `${w} ${i}`).toBeGreaterThanOrEqual(44);
        for (let j = i + 1; j < rects.length; j++) expect(overlap(r, rects[j]!), `${w} ${i}×${j}`).toBe(false);
      });
      for (const r of top) expect(r.x + r.w <= w / 2 - RAID_MENU_LABEL_HALF + 1 || r.x >= w / 2 + RAID_MENU_LABEL_HALF, `${w}`).toBe(true);
      for (const r of top) expect(r.y + r.h).toBeLessThanOrEqual(RAID_MENU_SEA.top);
      expect(RAID_MENU_FORCE.capY + RAID_MENU_FORCE.capPx * 1.25).toBeLessThanOrEqual(RAID_MENU_FORCE.y);
    }
  });
  it('面の帯: 今の面がいつも札の中にあり、勝った面と次の面も見える', () => {
    for (const w of EDGE) {
      const n = raidMenuStageRects(w).nodes.length;
      for (let s = 1; s <= 40; s++) {
        const f = raidMenuFirstNode(s, n);
        expect(f >= 1 && f <= s && s + 1 < f + n, `${w} ${s}`).toBe(true);
        if (s > 1) expect(f).toBeLessThan(s);
      }
    }
  });
});

describe('字の収まり（一番狭い 1,280。縮めても 16 px 以上）', () => {
  const W = 1280;
  const ok = (t: string, px: number, w: number, min = 16): void => expect(fit(t, px, w), t).toBeGreaterThanOrEqual(min);
  it('面の中身（1〜30 面。日本語と英語）: 名・旗艦・数の題・護衛 2 行・気を付ける事・勝ちの条件', () => {
    const w = raidMenuInfoW(W);
    const share = [0.36, 0.19, 0.2, 0.25];
    (Object.keys(RAID_MENU_STAT_JA) as (keyof typeof RAID_MENU_STAT_JA)[]).forEach((k, i) => {
      for (const t of [RAID_MENU_STAT_JA[k], RAID_MENU_EN.stat[k]]) ok(t, RAID_MENU_INFO.statLabelPx, w * share[i]! - 4);
    });
    for (let n = 1; n <= 30; n++) {
      const { sg } = plan(W, n);
      const flag = sg.kits[0]!.enemyId;
      for (const t of [raidStageNameJa(RULES, n), raidStageNameEn(RULES, n)]) ok(t, RAID_MENU_INFO.namePx, w, RAID_MENU_INFO.namePx * RAID_MENU_INFO.nameMinK);
      for (const t of [RAID_MENU_FLAG_JA(raidEnemyNameJa(gameData, flag)), RAID_MENU_EN.flag(raidFlagshipClassEn(flag))]) ok(t, RAID_MENU_INFO.flagPx, w);
      for (const t of [raidEscortsJa(sg), raidEscortsEn(sg)]) expect(wrapPara(t, RAID_MENU_INFO.escortPx, w).length, t).toBeLessThanOrEqual(2);
      const planes = raidStagePlanes(gameData, RULES, n);
      for (const T of [RAID_MENU_THREAT_JA, RAID_MENU_EN.threat]) ok(`${T.dawn} ・ ${T.radar}`, RAID_MENU_INFO.threatPx, w), ok(`${T.radar} ・ ${T.planes(Math.max(12, planes))}`, RAID_MENU_INFO.threatPx, w);
    }
    for (const t of [RAID_MENU_LEAD_JA, RAID_MENU_EN.lead]) ok(t, RAID_MENU_INFO.rulePx, w);
    // 2 行の護衛と気を付ける事の下端は勝ちの条件の上
    expect(RAID_MENU_INFO.escortY + 2 * RAID_MENU_INFO.escortLh + RAID_MENU_INFO.threatDy + RAID_MENU_INFO.threatPx * 1.25).toBeLessThanOrEqual(RAID_MENU_INFO.ruleY);
  });
  it('方針の札（自動の 2 行目はどの方針でも）・説明は所の内・ドックと隊の見出し・上の段と下の段のボタン', () => {
    const C = RAID_MENU_DOCTRINE;
    const cw = raidMenuDoctrineRect(0, RAID_DOCTRINE_IDS.length, W).w - C.glyphX - C.glyphW - 10;
    for (const t of [...RAID_DOCTRINE_JA, ...RAID_DOCTRINE_EN]) ok(t, C.px, cw);
    const subs = [0, 1, 2, 3].flatMap((d) => [RAID_MENU_AUTO_JA(RAID_DOCTRINE_JA[d]!), RAID_MENU_EN.auto(RAID_DOCTRINE_EN[d]!)]);
    for (const t of subs) ok(t, C.subPx, cw + 0.5);
    const r = raidMenuDescRect(W); // v0.14.0: 左の「装備」のボタンは無い＝説明はいつも広い
    for (const t of [RAID_MENU_DOCTRINE_LABEL_JA, RAID_MENU_EN.doctrineLabel]) ok(t, RAID_MENU_DESC.headPx, r.w);
    for (const t of [...RAID_DOCTRINE_DESC_JA, ...RAID_DOCTRINE_DESC_EN]) {
      const h = Math.min(...RAID_MENU_DESC.px.map((px) => RAID_MENU_DESC.headH + wrapPara(t, px, r.w).length * px * RAID_MENU_DESC.lhK));
      expect(h, t).toBeLessThanOrEqual(RAID_MENU_BOTTOM.h);
    }
    const dw = raidMenuDockRect(0, D, W, S).w - 2 * RAID_MENU_DOCK.padX;
    for (const t of [...Object.values(DOCK_CLASS_JA), DOCK_EMPTY_JA, ...Object.values(RAID_MENU_EN.dockClass), RAID_MENU_EN.dockEmpty]) ok(t, RAID_MENU_DOCK.titlePx, dw);
    const q = raidMenuSquadRects(W, S);
    // v0.14.0: 見出しに艇の補強の数（1 つの時代に 5・時代 4 つで 20 まで）
    for (const f of [RAID_MENU_SQUADS_JA, RAID_MENU_EN.squads]) for (let n = 1; n <= S; n++) for (const ups of [0, 5, 20]) ok(f(n, n * 3, S, ups), RAID_MENU_FORCE.capPx, q.next.x + q.next.w - q.prev.x);
    expect([RAID_MENU_SQUADS_JA(8, 24, 8, 0), RAID_MENU_SQUADS_JA(8, 24, 8, 3)].map((t) => t.endsWith(' ・ 補強 3'))).toEqual([false, true]);
    expect(RAID_MENU_EN.squads(8, 24, 8, 1)).toMatch(/1 upgrade$/);
    expect(RAID_MENU_EN.squads(8, 24, 8, 3)).toMatch(/3 upgrades$/);
    ok('30', RAID_MENU_NODE.numPx, raidMenuStageRects(W).nodes[0]!.w);
    for (const t of [RAID_MENU_WON_JA, RAID_MENU_EN.won]) ok(t, RAID_MENU_NODE.statePx, raidMenuStageRects(W).nodes[0]!.w - 24);
    for (const t of [RAID_MENU_NOT_WON_JA, RAID_MENU_EN.notWon]) ok(t, RAID_MENU_NODE.statePx, raidMenuStageRects(W).nodes[0]!.w - 6);
    for (const t of [RAID_MENU_SORTIE_JA, RAID_MENU_EN.sortie]) expect(textWidthPx(t, RAID_MENU_SORTIE_PX)).toBeLessThanOrEqual(raidMenuSortieRect(W).w - 24);
    for (const t of [RAID_MENU_BACK_JA, RAID_MENU_EN.back]) expect(textWidthPx(t, RAID_MENU_BACK_PX)).toBeLessThanOrEqual(raidMenuBackRect(W).w - 24);
    for (const t of [RAID_MENU_STORE_JA, RAID_MENU_EN.addAllies]) expect(textWidthPx(t, RAID_MENU_STORE_PX)).toBeLessThanOrEqual(raidMenuStoreRect(W).w - 24);
    for (const t of [walletJa(1_234_567), walletEn(1_234_567)]) expect(textWidthPx(t, RAID_MENU_STORE_SUB_PX)).toBeLessThanOrEqual(raidMenuStoreRect(W).w - 24);
  });
  it('ドックの艦（一番長い戦艦 222 m）と隊の 3 隻は札の内', () => {
    for (const w of EDGE) {
      const r = raidMenuDockRect(0, D, w, S);
      expect(222 * raidMenuDockShipK(w)).toBeLessThanOrEqual(r.w - 8);
      expect(33 * raidMenuDockShipK(w) / 2 + RAID_MENU_DOCK.shipDy).toBeLessThanOrEqual(RAID_MENU_DOCK.titleDy - RAID_MENU_DOCK.titlePx / 2 - 5);
      expect(2 * RAID_MENU_BERTH.wingDx + 8).toBeLessThanOrEqual(raidMenuSquadRects(w, S).berths[0]!.w);
    }
  });
});

describe('敵の艦隊の図（ui/raid-menu-plan）', () => {
  it('1〜24 面: 夜の置き方と同じ向き（艦首は左・右舷は上）・艦どうしは前後か左右に間が空く・左の列と画面の右にかからず海の内・少ない面ほど大きい', () => {
    for (const w of EDGE) {
      const f = raidMenuFieldRect(w);
      const shrink: number[] = [];
      for (let n = 1; n <= 24; n++) {
        const { sg, p } = plan(w, n);
        shrink.push(p.shrink);
        expect(p.ships.length).toBe(sg.kits.length);
        expect([p.ships[0]!.x, p.ships[0]!.y]).toEqual([p.fx, p.fy]);
        expect(p.x0, `${w} ${n}`).toBeGreaterThanOrEqual(f.x);
        expect(p.x1, `${w} ${n}`).toBeLessThanOrEqual(f.x + f.w - RAID_MENU_FLEET.padR + 1);
        expect(p.y0 >= RAID_MENU_SEA.top && p.y1 <= RAID_MENU_SEA.bottom - 80, `${w} ${n}`).toBe(true);
        p.ships.forEach((s, i) => {
          const b = (sg.stationBearingDeg[i]! * Math.PI) / 180;
          const a = sg.stationRangeM[i]! * Math.cos(b);
          const r = sg.stationRangeM[i]! * Math.sin(b);
          if (Math.abs(a) > 1) expect(Math.sign(p.fx - s.x), `${n} ${i}`).toBe(Math.sign(a));
          if (Math.abs(r) > 1) expect(Math.sign(p.fy - s.y), `${n} ${i}`).toBe(Math.sign(r));
          for (let j = i + 1; j < p.ships.length; j++) {
            const o = p.ships[j]!;
            const dx = Math.abs(s.x - o.x) - (s.len + o.len) / 2;
            const dy = Math.abs(s.y - o.y) - (s.beam + o.beam) / 2;
            expect(dx > 0 || dy > 0, `${w} ${n} 面 ${i}×${j}`).toBe(true);
          }
        });
      }
      expect(shrink[0]).toBe(1);
      expect(Math.min(...shrink)).toBeGreaterThan(0.4);
      expect(shrink[17]!).toBeLessThan(shrink[0]!);
    }
  });
});

describe('方針の線（core/raid-plan・ui/raid-menu-plan）', () => {
  it('役の割り振り: 強襲は全隊が手前・陽動＋奇襲は 2 隊以上で第 1 隊が陽動・包囲連携は左右の数をそろえる・波状攻撃は手前だけ', () => {
    for (let n = 1; n <= S; n++) {
      const at = (d: number) => lanesOf(d, n);
      expect(at(0).every((l) => l.role === 'assault' && !l.far)).toBe(true);
      const ds = at(RAID_DOCTRINE_DECOY_STEALTH);
      expect(ds.filter((l) => l.role === 'decoy').length).toBe(n >= RULES.doctrines.auto.decoyMinSquads ? 1 : 0);
      expect(ds.filter((l) => l.role === 'stealth').every((l) => l.far)).toBe(true);
      expect(Math.abs(at(RAID_DOCTRINE_ENVELOP).filter((l) => l.far).length - at(RAID_DOCTRINE_ENVELOP).filter((l) => !l.far).length)).toBeLessThanOrEqual(1);
      if (n > 1) expect(at(RAID_DOCTRINE_WAVES).some((l) => l.far)).toBe(false); // 波状攻撃は回り込まない（tests/raid-menu-waves）
      expect(at(RAID_DOCTRINE_ENVELOP).every((l) => l.order === 0)).toBe(true);
    }
  });
  it('自動の最初の選びは夜の世界と同じ関数（core/raid-doctrine が raidAutoPick を呼ぶ）: 1 隊は奇襲・厚い護衛は包囲連携・残り 60 秒を切れば強襲', () => {
    const au = RULES.doctrines.auto;
    expect([raidAutoPick(420, 1, 9, 6, 0, 0, au), raidAutoPick(420, 2, au.envelopMinEscorts, 6, 0, 0, au), raidAutoPick(420, 2, au.envelopMinEscorts - 1, 6, 0, 0, au), raidAutoPick(au.assaultBelowS - 1, 8, 9, 6, 0, 0, au)]).toEqual([RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_DECOY_STEALTH, 0]);
    expect(src('core/raid-doctrine.ts')).toMatch(/return raidAutoPick\(/);
    expect(src('scenes/raid-menu-scene.ts')).toContain('d === RAID_DOCTRINE_AUTO ? auto : d');
  });
  it('線: 始まりは自分の隊の札の真ん中の上・終わりは艦の上でない所・陽動は艦隊の前・途中も画面の内（上はボタンの下まで）', () => {
    const out = { x: 0, y: 0, deg: 0 };
    for (const w of EDGE) for (const n of [1, 4, 6, 10, 18, 24]) for (let d = 0; d < RAID_DOCTRINE_AUTO; d++) for (const squads of [1, 2, 4, S]) {
      if (d === RAID_DOCTRINE_WAVES && squads > 1) continue; // 波の列は札からでなく海の上から（tests/raid-menu-waves）
      const { p } = plan(w, n);
      const berths = raidMenuSquadRects(w, S).berths;
      const cs = raidLaneCurves(w, S, p, lanesOf(d, squads));
      expect(cs.length).toBe(squads);
      for (const c of cs) {
        const b = berths[c.lane.squad]!;
        expect(c.p[0][0]).toBeCloseTo(b.x + b.w / 2, 6);
        const [ex, ey] = c.p[3];
        for (const s of p.ships) expect(Math.abs(ex - s.x) > s.len / 2 || Math.abs(ey - s.y) > s.beam / 2, `${w} ${n} 面 方針 ${d}`).toBe(true);
        if (c.lane.role === 'decoy') expect(ex).toBeLessThan(p.fx);
        else expect(c.lane.far ? ey < p.y0 : ey > p.y1).toBe(true);
        for (let t = 0; t <= 1.001; t += 0.05) {
          curveAt(c.p, t, out);
          expect(out.x > raidMenuFieldRect(w).x - 1 && out.x < w && out.y > RAID_MENU_SEA.top - 4 && out.y <= RAID_MENU_SEA.bottom, `${w} ${n} ${d} t ${t.toFixed(2)} ${out.x.toFixed(0)},${out.y.toFixed(0)}`).toBe(true);
        }
      }
    }
  });
});

describe('配線（ソース）', () => {
  const FILES = ['scenes/raid-menu-scene.ts', ...['raid-menu-chart', 'raid-menu-stages', 'raid-menu-info', 'raid-menu-force', 'raid-menu-desc', 'raid-doctrine-cards', 'raid-menu-plan', 'raid-menu-waves'].map((f) => `ui/${f}.ts`), 'assets/raid-menu-art.ts', 'config/raid-menu-config.ts'];
  it('300 行まで・update を持たない・乱数と DOM を読まない・字は StoreLabel と MenuButton だけ（毎フレームの setText なし）', () => {
    for (const f of FILES) {
      const s = src(f);
      expect(s.split('\n').length - 1, f).toBeLessThanOrEqual(300);
      expect(s, f).not.toMatch(/Math\.random|document\.|window\.|\.setText\(|\badd\.text\(|\n  (?:override )?update\(/);
    }
  });
  it('毎フレームの仕事（図の tick と run）は位置と濃さだけ＝確保しない・画面を出る時に絵と tween を片付ける', () => {
    const s = src('ui/raid-menu-chart.ts');
    const body = s.slice(s.indexOf('  private tick(): void {'), s.indexOf('  destroy(): void {')) + src('ui/raid-menu-waves.ts').split('// ---- 線の上の艇と煙の濃さ')[1]!.replace(/^export const .*$/gm, '').replace('out: { x: number; y: number; deg: number }', 'out');
    expect(body).not.toMatch(/\bnew |\.map\(|\.filter\(|=> |\[\]|\{ x:/);
    expect(s).toContain('    this.tween.remove();\n');
    expect(src('scenes/raid-menu-scene.ts')).toContain('      dropStoreTextures(this);\n');
  });
});
