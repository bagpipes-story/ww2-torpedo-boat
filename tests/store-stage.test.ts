// ストアの画面の置き方（v0.13.7・v0.13.8。config/store-stage-config・store-port-config）: 幅 1280〜1584 の 8 ごとに、枠が重ならず余白の内にあり、日本語と英語のどの選び・持ち物でも
// 字が 16 px 以上・重ならない・画面の外へ出ない・説明の文が全部入る（設計の sweep.mjs の写し。字の幅は等幅の見積もり）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { STORE_CATS } from '../src/config/store-gear-config';
import { PORT_BAR, PORT_BARS, PORT_BERTHS, PORT_BERTH_BOATS, PORT_DOCKS, PORT_INFO, portActionRect, portBarRect, portBasinRect, portBerthRect, portBoatAt, portDockPlate, portDockRect, portEmblem, portGeo, portLadderRect, portPathRect, portPathShipK, portRowY } from '../src/config/store-port-config';
import { raidTierRecordId } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import {
  GEAR_BODY, GEAR_CARD, GEAR_FITS, GEAR_RAIL, GEAR_WORKS, STAGE_ACTION_Y, STAGE_INFO, STAGE_STAT, STAGE_TOP_H, STAGE_TOP_Y, gearGeo, gearRailRect, stageActionRect, stageBackRect, stageSaveBox, stageTabRect, stageWalletRect, type StageRect,
} from '../src/config/store-stage-config';
import { DOCK_ROLE_JA } from '../src/config/store-dock-config';
import type { RaidUpgradeClass } from '../src/core/raid-allies';
import { RAID_TIER_IDS } from '../src/core/raid-refit';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { stripCardX, stripGeo } from '../src/core/store-strip';
import { DOCK_EN, RAID_ALLY_EN, STORE_DESC_EN } from '../src/i18n/en/store';
import { storeEntriesOf } from '../src/ui/store-entries';
import { fitBody, layoutStats, statGauge, storeBodyText, storeNoteLines, storeNoticeLines, wrapPara } from '../src/ui/store-info-layout';
import { Page, SMALLEST_BODY, est, gearPage, problems } from './store-stage-kit';
import { raidPage, type RaidPick } from './store-port-kit';

const WIDTHS = Array.from({ length: 39 }, (_, i) => 1280 + i * 8);
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const GEAR = getStoreCatalogue(gameData).items;
const save = (points: number, owned: string[], off: string[] = []): StoreState => ({ ...emptyStoreState(), points, owned, off });
const LATE = [
  'raid_squad_2', 'raid_squad_3', 'raid_squad_4', 'raid_squad_5', 'raid_squad_6', 'raid_destroyer_1', 'raid_destroyer_2', 'raid_destroyer_3', 'raid_destroyer_4', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_bb', 'raid_dock_2_cl', 'raid_dock_2_ca',
  'raid_dock_3_cl', 'raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_cl_rapid', 'raid_cl_rapid_2', 'raid_cl_rapid_3', 'raid_cl_repair', 'raid_ca_shell', 'raid_bb_radar', 'raid_bb_repair',
  'raid_dd_sonar', 'raid_dd_cic', 'raid_dd_cic_2', 'raid_dd_warhead', 'raid_dd_warhead_2', 'raid_dd_warhead_3', 'raid_cl_star', 'raid_cl_reach', 'raid_cl_reach_2', 'raid_ca_ready', 'raid_ca_ready_2', 'raid_bb_tds', 'raid_bb_tds_2', 'raid_bb_battery',
];
const SAVES: Readonly<Record<string, StoreState>> = {
  new: save(3000, []),
  mid: save(21_400, ['fuel_tank', 'smoke_large', 'torp_rack6', 'raid_squad_2', 'raid_squad_3', 'raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_1_cl', 'raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_cl_rapid'], ['smoke_large']),
  late: save(48_750, ['fuel_tank', 'smoke_large', 'torp_mk13', 'torp_rack6', 'gun_37mm', 'gun_40mm', 'engine_tuned', ...LATE], ['raid_dock_1_bb']),
  max: save(1_234_567, [...GEAR.map((i) => i.id), ...ALLIES.filter((a) => a.tier !== 'av' || a.kind !== 'refit' || a.dock > 2).filter((a) => a.tier !== 'bb' || a.kind !== 'refit' || a.dock <= 2).map((a) => a.id)]),
};

const inside = (r: StageRect, W: number, top = 16, bottom = 704): boolean => r.x >= 24 - 1e-6 && r.x + r.w <= W - 24 + 1e-6 && r.y >= top && r.y + r.h <= bottom;
const apart = (a: StageRect, b: StageRect, gap = 0): boolean => a.x + a.w + gap <= b.x + 1e-6 || b.x + b.w + gap <= a.x + 1e-6 || a.y + a.h + gap <= b.y + 1e-6 || b.y + b.h + gap <= a.y + 1e-6;
function allApart(rs: readonly StageRect[], gap: number, tag: string): void {
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) expect(apart(rs[i]!, rs[j]!, gap), `${tag} ${i} ${j}`).toBe(true);
}

describe('枠（どの幅でも重ならず余白の内）', () => {
  it('設計の数（1280・1560・1584）', () => {
    const top = (W: number): number[] => [stageTabRect(0, W).x, stageTabRect(1, W).x, stageTabRect(0, W).w, stageWalletRect(W).x, stageBackRect(W).x, stageActionRect(W).x, stageSaveBox(W).cx];
    expect(top(1280)).toEqual([24, 214, 180, 782, 1056, 926, 588]);
    expect(top(1560)).toEqual([24, 236, 200, 1062, 1336, 1206, 749]);
    expect(top(1584)).toEqual([24, 236, 200, 1086, 1360, 1230, 761]);
    const gear = (W: number): number[] => {
      const g = gearGeo(W);
      return [g.colW, g.heroX, g.boatX, g.boatL, Math.round(g.bigW)];
    };
    expect(gear(1280)).toEqual([562, 624, 628, 598, 316]);
    expect(gear(1560)).toEqual([649, 711, 715, 791, 356]);
    expect(gear(1584)).toEqual([650, 712, 716, 814, 356]);
    expect(gearRailRect(1, 1280).x - gearRailRect(0, 1280).x).toBeCloseTo(179.6, 6);
    expect(gearRailRect(0, 1560).w).toBeCloseTo(227.6, 6);
    const port = (W: number): number[] => {
      const g = portGeo(W);
      return [g.colW, g.px0, g.ptW, g.spineX, g.dx, g.dockW, g.ch, g.basinW, g.basinX, g.textX, g.textW, Number(g.k.toFixed(2)), g.y1];
    };
    expect(port(1280)).toEqual([456, 506, 190, 595, 696, 560, 16, 318, 719, 1037, 219, 1.28, 464]);
    expect(port(1560)).toEqual([512, 574, 272, 704, 846, 690, 26, 406, 879, 1285, 251, 1.62, 464]);
    expect(port(1584)).toEqual([512, 598, 272, 728, 870, 690, 26, 406, 903, 1309, 251, 1.62, 464]);
    // 強化の札 5 枚（v0.13.9）: 幅は (W − 422) / 5・間 8・右端は主ボタンの 12 左
    const bars = (W: number): number[] => [0, 1, 2, 3, 4].map((i) => Number(portBarRect(i, W).x.toFixed(1)));
    expect([1280, 1400, 1560, 1584].map((W) => Number(portBarRect(0, W).w.toFixed(1)))).toEqual([171.6, 195.6, 227.6, 232.4]);
    expect(bars(1280)).toEqual([24, 203.6, 383.2, 562.8, 742.4]);
    expect(bars(1560)).toEqual([24, 259.6, 495.2, 730.8, 966.4]);
    expect([portBarRect(4, 1560).y, portBarRect(4, 1560).h, portPathRect(0, 1560).y, portPathRect(0, 1560).h]).toEqual([480, 116, 608, 96]);
    for (const W of WIDTHS) expect(portActionRect(W).x - portBarRect(4, W).x - portBarRect(4, W).w, `${W}`).toBeCloseTo(12, 6);
    expect(portActionRect(1560)).toEqual({ ...stageActionRect(1560), h: 116 }); // 艇の装備のタブの主ボタンは 88 のまま
    expect(stageActionRect(1560).h).toBe(88);
    expect(portPathRect(1, 1280).x - portPathRect(0, 1280).x).toBeCloseTo(251.2, 6);
    expect(portPathRect(1, 1560).x - portPathRect(0, 1560).x).toBeCloseTo(309.2, 6);
    expect(portPathShipK(1280)).toBeCloseTo(0.897, 3);
  });

  it('上の段: タブ・財布・戻る', () => {
    for (const W of WIDTHS) {
      const rs = [stageTabRect(0, W), stageTabRect(1, W), stageWalletRect(W), stageBackRect(W)];
      allApart(rs, 10, `${W}`);
      for (const r of rs) expect(inside(r, W, STAGE_TOP_Y, STAGE_TOP_Y + STAGE_TOP_H), `${W}`).toBe(true);
      const s = stageSaveBox(W);
      expect(s.cx - s.w / 2).toBeGreaterThan(rs[1]!.x + rs[1]!.w);
      expect(s.cx + s.w / 2).toBeLessThan(rs[2]!.x);
    }
  });

  it('艇の装備: 種類の帯・主ボタン・札（9・16・30 品）・説明の列と絵', () => {
    for (const W of WIDTHS) {
      const rail = [0, 1, 2, 3, 4].map((k) => gearRailRect(k, W));
      const row = [...rail, stageActionRect(W)];
      for (const n of [9, 16, 30]) {
        const g = stripGeo(W, n);
        const cards: StageRect[] = Array.from({ length: g.k }, (_, i) => ({ x: stripCardX(g, i, 0), y: GEAR_CARD.y, w: g.w, h: GEAR_CARD.h }));
        const caps: StageRect[] = g.scroll ? [{ x: 24, y: GEAR_CARD.y, w: 40, h: GEAR_CARD.h }, { x: W - 64, y: GEAR_CARD.y, w: 40, h: GEAR_CARD.h }] : [];
        allApart([...row, ...cards, ...caps], 8, `${W} ${n}`);
        for (const r of [...row, ...cards, ...caps]) expect(inside(r, W), `${W} ${n}`).toBe(true);
      }
      const G = gearGeo(W);
      expect(STAGE_INFO.x + G.colW).toBeLessThan(G.heroX);
      expect(G.boatX + G.boatL).toBeLessThanOrEqual(W - 24);
      expect(G.boatY + 16).toBeLessThanOrEqual(STAGE_ACTION_Y);
      // 説明の列の段の順（下の段は上の段の下）
      const ys = [STAGE_INFO.metaY + 24, STAGE_INFO.nameY - 23, STAGE_INFO.nameY + 23, STAGE_INFO.statY, STAGE_INFO.statY + STAGE_STAT.h, GEAR_WORKS.y, GEAR_WORKS.y + GEAR_WORKS.h, GEAR_FITS.y, GEAR_FITS.y + GEAR_FITS.h, GEAR_BODY.y, GEAR_BODY.bottom, GEAR_RAIL.y];
      for (let i = 1; i < ys.length; i++) expect(ys[i]!, `${i}`).toBeGreaterThanOrEqual(ys[i - 1]!);
    }
  });

  it('種類の帯は種類の数で割る: 最後のボタンは主ボタンの 12 px 左で終わる（種類が増えても主ボタンに重ならない）', () => {
    for (const W of WIDTHS) for (const n of [1, STORE_CATS.length, 6, 7]) {
      const last = gearRailRect(n - 1, W, n);
      expect(stageActionRect(W).x - last.x - last.w, `${W} ${n}`).toBeCloseTo(12, 6);
    }
    expect(gearRailRect(2, 1560)).toEqual(gearRailRect(2, 1560, STORE_CATS.length));
    expect(readFileSync(join(__dirname, '..', 'src/ui/store-rail.ts'), 'utf8')).toMatch(/gearRailRect\([^)]*STORE_CATS\.length\)/);
  });

  it('殴り込み: 説明の列・桟橋・ドック・強化・札（押す所は 64 px 以上）', () => {
    const rules = getRaidRules(gameData);
    const lengths = RAID_TIER_IDS.map((t) => (gameData.enemies.enemies as readonly { id: string; length_m?: number }[]).find((x) => x.id === raidTierRecordId(rules, t))!.length_m!);
    for (const W of WIDTHS) {
      const g = portGeo(W);
      const docks = Array.from({ length: PORT_DOCKS }, (_, i) => portDockRect(i, W));
      const bars = [...Array.from({ length: PORT_BARS }, (_, i) => portBarRect(i, W)), portActionRect(W)];
      const path = RAID_TIER_IDS.map((_, k) => portPathRect(k, W));
      const basin = portBasinRect(W);
      allApart([...docks, ...bars, ...path], 8, `${W}`);
      for (const r of [...docks, ...bars, ...path]) {
        expect(inside(r, W, 100), `${W}`).toBe(true);
        expect(r.h).toBeGreaterThanOrEqual(64);
      }
      expect(g.colX + g.colW).toBeLessThanOrEqual(g.px0);
      expect(basin.x + basin.w).toBeLessThanOrEqual(g.dx + 1e-6);
      expect(basin.y + basin.h).toBeLessThanOrEqual(bars[0]!.y - 8);
      // どの艦も渠と札に収まる
      for (const m of lengths) {
        expect(12 + m * g.k).toBeLessThanOrEqual(g.basinW - 8);
        expect(m * portPathShipK(W)).toBeLessThanOrEqual(path[0]!.w - 16);
      }
      // 隊の艇は自分の泊まる所の内・ほかの艇と重ならない
      const boats: StageRect[] = [];
      for (let s = 1; s <= PORT_BERTHS; s++) {
        const r = portBerthRect(s, W);
        for (let b = 0; b < PORT_BERTH_BOATS; b++) {
          const q = portBoatAt(s, b, W);
          const h = q.len * 0.258;
          const box = { x: q.dir < 0 ? q.x - q.len : q.x, y: q.y - h / 2, w: q.len, h };
          boats.push(box);
          expect(box.x, `${W} ${s}`).toBeGreaterThanOrEqual(r.x);
          expect(box.x + box.w).toBeLessThanOrEqual(r.x + r.w + 1e-6);
          expect(box.y).toBeGreaterThanOrEqual(portRowY(Math.floor((s - 1) / 2)) - 1);
          expect(box.y + box.h).toBeLessThanOrEqual(portRowY(Math.floor((s - 1) / 2)) + g.rowH + 4);
        }
      }
      allApart(boats, 1, `${W} 艇`);
      for (let i = 0; i < PORT_DOCKS; i++) expect(portDockPlate(i, W).x + portDockPlate(i, W).w).toBeLessThanOrEqual(W - 24);
      // 強化の印は段の数が 1〜5 のどれでも札の内で、段の印に重ならない
      for (let n = 1; n <= 5; n++) {
        const m = portEmblem(bars[0]!.w, n, W);
        const w01 = W >= 1480 ? 1 : 0;
        expect(m.cx - m.w / 2, `${W} ${n}`).toBeGreaterThanOrEqual(0);
        expect(m.cx + m.w / 2, `${W} ${n}`).toBeLessThanOrEqual(bars[0]!.w - PORT_BAR.pipDx - n * PORT_BAR.pipPitch[w01] + 4);
        expect(m.w, `${W} ${n}`).toBeGreaterThanOrEqual(80);
      }
      for (const n of [1, 3, 5]) for (let j = 0; j < n; j++) expect(portLadderRect(j, n, g.colW).x + portLadderRect(j, n, g.colW).w).toBeLessThanOrEqual(g.colX + g.colW + 1e-6);
    }
  });
});

describe('字（日本語と英語・どの選びでも）', () => {
  it('網そのもの: 重なり・小さい字・画面の外を見つける', () => {
    const p = new Page(1280, false);
    p.text('あああ', 100, 100, 20);
    p.text('いい', 150, 104, 20);
    p.text('う', 400, 100, 15);
    p.text('ええええ', 1240, 300, 20);
    expect(problems(p, 't')).toEqual(['t SMALL 15.0 "う"', 't EDGE "ええええ"', 't OVER "あああ" x "いい"']);
  });
  it('艇の装備: 16 px 以上・重ならない・説明が全部入る', () => {
    const bad = new Set<string>();
    for (const W of WIDTHS) {
      for (const en of [false, true]) {
        for (const [name, s] of Object.entries(SAVES)) {
          GEAR.forEach((it, sel) => {
            for (const o of [{}, { confirm: true }, ...(sel === 5 ? [{ notice: true }, { closed: true }] : [])]) {
              const r = gearPage(W, en, s, sel, o);
              const tag = `${en ? 'en' : 'ja'} ${name} ${it.id}`;
              for (const m of problems(r.p, tag)) bad.add(m);
              if (r.end > GEAR_BODY.bottom + STAGE_INFO.bodyGap + 4) bad.add(`${tag} TALL ${r.end}`);
              if (r.px < SMALLEST_BODY) bad.add(`${tag} body ${r.px}`);
              if (r.statRight > STAGE_INFO.x + r.colW + 1) bad.add(`${tag} STATS ${r.statRight}`);
              if (r.nameW > r.colW + 1) bad.add(`${tag} NAME ${r.nameW}`);
            }
          });
        }
      }
    }
    expect([...bad]).toEqual([]);
  }, 60_000);

  it('殴り込み: 16 px 以上・重ならない・説明が全部入る', () => {
    const bad = new Set<string>();
    for (const W of WIDTHS.filter((w) => w % 24 === 8 || w === 1280 || w === 1472 || w === 1480 || w >= 1560)) {
      for (const [name, s] of Object.entries(SAVES)) {
        const E = storeEntriesOf(gameData, 'ally', s.owned, s.off);
        for (const en of [false, true]) {
          E.forEach((e, sel) => {
            const picks: RaidPick[] = [];
            const shown: RaidUpgradeClass = e.track?.cls ?? (e.ally?.kind === 'squad' ? 'pt' : e.fit ?? 'dd');
            for (const branch of e.alt ? ([0, 1] as const) : ([0] as const)) for (const confirm of [false, true]) picks.push({ sel, shown, branch, swap: null, confirm });
            for (const t of e.fits) if (t !== e.fit) picks.push({ sel, shown: t, branch: 0, swap: t });
            for (const o of picks) {
              const r = raidPage(W, en, s, o);
              const tag = `${en ? 'en' : 'ja'} ${name} ${e.id}${o.swap ? ` → ${o.swap}` : ''}${o.branch ? ' b1' : ''}`;
              for (const m of problems(r.p, `${W >= 1480 ? 'wide' : 'narrow'} ${tag}`)) bad.add(m);
              if (r.end > PORT_INFO.bodyBottom + STAGE_INFO.bodyGap + 4) bad.add(`${W} ${tag} TALL ${r.end}`);
              if (r.statRight > STAGE_INFO.x + r.colW + 1) bad.add(`${W} ${tag} STATS ${r.statRight}`);
              if (r.nameW > r.colW + 1) bad.add(`${W} ${tag} NAME ${r.nameW}`);
            }
          });
        }
      }
    }
    expect([...bad]).toEqual([]);
  }, 60_000);
});

describe('説明の列の部品（ui/store-info-layout）', () => {
  it('効きの数は幅に入るまで値だけが縮み（0.68 まで）、名は縮まない', () => {
    const c = { label: 64, from: 90, arrow: 13, to: 144, unit: 12 };
    const wide = layoutStats([c, c], 32, 700);
    expect(wide.k).toBe(1);
    expect(wide.cells[1]!.x - wide.cells[0]!.x - wide.cells[0]!.w).toBe(STAGE_STAT.gap);
    const narrow = layoutStats([c, c], 32, 500);
    expect(narrow.k).toBeLessThan(1);
    expect(narrow.right).toBeLessThanOrEqual(532);
    expect(layoutStats([c, c, c], 32, 100).k).toBe(STAGE_STAT.minK);
    expect(layoutStats([], 32, 100).right).toBe(32);
  });
  it('下の帯: 増えた分・消えた分（斜線）・前の無い値は帯なし', () => {
    const s = { label: '', unit: '' };
    expect(statGauge({ ...s, from: 50, to: 80 }, 160)).toEqual({ keep: 100, gain: 60, gone: 0 });
    expect(statGauge({ ...s, from: 20, to: 15, less: true }, 160)).toEqual({ keep: 120, gain: 0, gone: 40 });
    expect(statGauge({ ...s, from: 10, to: 0, loss: true }, 160)).toEqual({ keep: 0, gain: 0, gone: 160 });
    expect(statGauge({ ...s, from: null, to: 5 }, 160)).toBeNull();
    expect(statGauge({ ...s, from: null, to: '+75' }, 160)).toBeNull();
  });
  it('本文は字を失わず、折り返しの助けの空白だけを外す（離すと読みにくい空白は折れない空白に）', () => {
    const bare = (t: string): string => t.replace(/[ \u00a0]/g, '');
    for (const a of [...ALLIES, ...GEAR]) {
      const plain = storeBodyText(a.descJa);
      expect(bare(plain)).toBe(bare(a.descJa));
      const f = fitBody(a.descJa, 456, 120);
      expect(bare(f.lines.join(''))).toBe(bare(plain));
    }
    for (const g of GEAR) for (const w of [562, 649]) for (const l of fitBody(g.descJa, w, 109).lines) expect(l, g.descJa).not.toMatch(/→$|^→/); // 「3.2 秒 → 2.0 秒」を割らない
    expect(storeBodyText('上限 18 kt も同じ、 S ボート 5 → 8')).toBe('上限 18 kt\u00a0も同じ、S\u00a0ボート 5\u00a0→\u00a08');
  });
  it('本文は半角の語と数を割らず、句読点と閉じ括弧で行を始めない（日本語と英語・どの段でも）', () => {
    const texts = [...ALLIES.map((a) => a.descJa), ...GEAR.map((g) => g.descJa), ...Object.values(STORE_DESC_EN), ...Object.values(RAID_ALLY_EN).map((r) => r.desc), ...Object.values(DOCK_ROLE_JA), ...Object.values(DOCK_EN.role)];
    for (const text of texts) {
      for (const w of [456, 484, 512, 562, 606, 650]) {
        for (const h of [30, 90, 130]) {
          const { lines, px } = fitBody(text, w, h);
          lines.forEach((l, i) => {
            expect(est(l, px), l).toBeLessThanOrEqual(w + 0.5);
            expect(l).not.toMatch(/^[、。）」］・,.)]/);
            const next = lines[i + 1];
            if (next === undefined) return;
            const glued = storeBodyText(text).replace(/\n/g, ' ').includes(l + next); // 空白なしで折った所
            expect(glued && /[!-~]$/.test(l) && /^[!-~]/.test(next), `${l} | ${next}`).toBe(false);
          });
        }
      }
    }
  });
  it('英語の説明は行の長さが揃う（最後の行のほかに、幅の 5 割 5 分より短い行が無い。段落の終わりの行は別。割らない組は tests/store-wrap-en）', () => {
    const texts = [...Object.values(STORE_DESC_EN), ...Object.values(RAID_ALLY_EN).map((r) => r.desc), ...Object.values(DOCK_EN.role)];
    for (const text of texts) for (const [w, h] of [[456, 155], [512, 155], [562, 109], [649, 109]] as const) {
      const { px } = fitBody(text, w, h);
      for (const p of storeBodyText(text).split('\n')) wrapPara(p, px, w).slice(0, -1).forEach((l) => expect(est(l, px) / w, `${w} ${l}`).toBeGreaterThan(0.55));
    }
  });
  it('一言は括弧の前で切る・入らない英語は長さの揃う所で切る・保存できなかった一言は文の後ろで切る', () => {
    expect(storeNoteLines('点と装備はこの端末のこのアプリだけに保存（Safari とホーム画面のアプリは別）', 376, 16)).toEqual(['点と装備はこの端末のこのアプリだけに保存', '（Safari とホーム画面のアプリは別）']);
    expect(storeNoteLines('Points and gear are saved only here (Safari and Home Screen app differ)', 376, 16)).toEqual(['Points and gear are saved only here', '(Safari and Home Screen app differ)']);
    const hint = storeNoteLines('Pick "Gear: Custom" in the briefing to use equipped gear (historical too)', 460, 16);
    expect(hint).toEqual(['Pick "Gear: Custom" in the briefing', 'to use equipped gear (historical too)']);
    expect(storeNoticeLines('保存できなかった（プライベートブラウズ・容量）。交換していない')).toEqual(['保存できなかった（プライベートブラウズ・容量）。', '交換していない']);
    expect(storeNoticeLines('Could not save (private browsing or storage full). Nothing was bought')).toEqual(['Could not save (private browsing or storage full).', 'Nothing was bought']);
  });
});
