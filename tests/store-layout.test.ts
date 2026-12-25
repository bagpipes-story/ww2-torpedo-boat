// v0.9.0 S1・v0.13.7: Title からの入口・「艇の装備」のタブの置き方（config/store-stage-config・core/store-strip）を論理幅 1,280〜1,584 の 8 刻みの全部で・Briefing の「装備」。
// - 種類の帯・札の帯・主ボタン・絵の払いの所は重ならず、触る所は 64 px 以上（9・16・30 品）。札の名と状態は枠の内で 16 px 以上（日本語と英語）。字の重なりは tests/store-stage、動きは tests/store-gear-view。
// - Briefing の「装備」: 出撃の左 16・同じ高さ・史実メモの下端の上限 576 より下・画面の内。題と 2 行目はボタンに収まる。遊べる任務に港の空襲（同じ帯）は無い。
// menu-config・game-config は DOM を読むので import しない（DOM の側の値はソースを読んで結ぶ＝tests/title-sound と同じ）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gameData, getRaidParams } from '../src/config/game-data';
import { getPrototypeMission, hasHardVariant } from '../src/config/mission-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { BRIEF_LOADOUT_CUSTOM_JA, BRIEF_LOADOUT_DEFAULT_JA, BRIEF_LOADOUT_DEFAULT_SUB_JA, STORE_UNEQUIPPED_JA, type Rect } from '../src/config/store-layout-config';
import { STORE_CATS } from '../src/config/store-gear-config';
import { GEAR_CAP, GEAR_CARD, GEAR_LINE, GEAR_SWIPE, STAGE_M, gearGeo, gearRailRect, stageActionRect, stageBackRect, stageTabRect, stageWalletRect } from '../src/config/store-stage-config';
import { STRIP_Y0, STRIP_Y1, stripCardX, stripGeo } from '../src/core/store-strip';
import { STORE_EN, STORE_SHORT_EN } from '../src/i18n/en/store';
import { BRF_LOADOUT_PX, BRF_LOADOUT_SUB_PX, BRF_RAIL_ADD, BRF_RAIL_MIN } from '../src/config/briefing-layout-config';
import { formatPoints, loadoutSubJa } from '../src/ui/store-texts';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`export const ${name} = (\\d+);`).exec(src(file))![1]);
const HUD_MARGIN = numConst('config/game-config.ts', 'HUD_MARGIN');
const WIDTHS: number[] = [];
for (let w = 1280; w <= 1584; w += 8) WIDTHS.push(w);
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const ITEMS = getStoreCatalogue(gameData).items;

describe('Title の「ストア」の入口（置き場と字の収まりは tests/title-layout）', () => {
  it('配線（ソース）: 開いている端末だけ作る（閉じている端末の Title は v0.8.5 と同じ）・支度金はその前に 1 回・SHUTDOWN で破棄（v0.10.1 S1b から ui/title-corner）', () => {
    const code = src('ui/title-corner.ts');
    expect(code).toContain('  const storeOpen = storeIsOpen(data);\n');
    expect(code).toContain('  if (storeOpen) {\n    grantStoreOpening(data);\n');
    expect(code).toContain('() => go(SCENE_KEYS.store, {}))'); // v0.10.2: いつも {}（ストアは編成の画面から来た時にタブと戻り先を受け取る）
    const ts = src('scenes/title-scene.ts');
    expect(ts).toContain('    this.corner = addTitleCorner(this, data, lay.doors, (key, init) => {\n      if (this.leaving) return;\n      this.leaving = true;\n      this.scene.start(key, init);\n');
    expect(ts).toContain('      for (const b of this.corner) b.destroy();\n');
  });
});

describe('ストアの「艇の装備」のタブの置き方（v0.13.7）', () => {
  /** 札の帯の見える札（端のボタンの内） */
  const cards = (W: number, n: number): Rect[] => {
    const g = stripGeo(W, n);
    return Array.from({ length: g.k }, (_, i) => ({ x: stripCardX(g, i, 0), y: STRIP_Y0, w: g.w, h: STRIP_Y1 - STRIP_Y0 }));
  };
  it('押す所はどれも 64 × 64 以上・画面の内（左右 24）・互いに重ならない（9・16・30 品・論理幅の全部）', () => {
    expect(STAGE_M).toBe(HUD_MARGIN);
    for (const W of WIDTHS) {
      for (const n of [9, 16, 30]) {
        const caps = stripGeo(W, n).scroll ? [44, W - 44].map((cx) => ({ x: cx - GEAR_CAP.w / 2, y: GEAR_CARD.y, w: GEAR_CAP.w, h: GEAR_CARD.h })) : [];
        const taps: Rect[] = [stageTabRect(0, W), stageTabRect(1, W), stageBackRect(W), stageActionRect(W), ...STORE_CATS.map((_, i) => gearRailRect(i, W)), ...cards(W, n)];
        for (const r of taps) {
          expect(Math.min(r.w, r.h), `${W} ${n}`).toBeGreaterThanOrEqual(64);
          expect(r.x, `${W} ${n}`).toBeGreaterThanOrEqual(STAGE_M);
          expect(r.x + r.w, `${W} ${n}`).toBeLessThanOrEqual(W - STAGE_M + 0.01);
          expect(r.y + r.h, `${W} ${n}`).toBeLessThanOrEqual(720);
        }
        const all = [...taps, ...caps, stageWalletRect(W)];
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap(all[i]!, all[j]!), `${W} ${n} ${i} ${j}`).toBe(false);
        expect(caps.every(() => Math.min(GEAR_CAP.hitW, GEAR_CAP.hitH) >= 64)).toBe(true);
      }
      // 絵の上の払いの所は、上の段・種類の帯・説明の列にかからない
      const g = gearGeo(W);
      expect(GEAR_SWIPE.y0).toBeGreaterThanOrEqual(stageBackRect(W).y + stageBackRect(W).h);
      expect(GEAR_SWIPE.y1).toBeLessThanOrEqual(gearRailRect(0, W).y);
      expect(g.heroX, `${W}`).toBeGreaterThanOrEqual(32 + g.colW);
      expect(g.boatX + g.boatL, `${W}`).toBeLessThan(W); // 艇首は画面の内
      expect(GEAR_LINE.y + GEAR_LINE.h).toBeLessThan(720);
    }
  });
  it('9 品: 幅 1,480 までは払う帯（丸ごとの札 7 枚から）・1,560 では全部並ぶ。30 品でも同じ高さと同じ札の幅の内（150〜200）', () => {
    expect([stripGeo(1280, 9).scroll, stripGeo(1280, 9).k, stripGeo(1560, 9).scroll]).toEqual([true, 7, false]);
    for (const W of WIDTHS) for (const n of [9, 16, 30]) {
      const g = stripGeo(W, n);
      expect(g.w, `${W} ${n}`).toBeGreaterThanOrEqual(150);
      expect(g.w, `${W} ${n}`).toBeLessThanOrEqual(200);
    }
  });
  it('札の短い名（18 px）と状態（値段・外している・Unequipped・13/13）は一番狭い札（150）の内に縮めず収まる（日本語と英語）', () => {
    const w = 150;
    for (const it of ITEMS) {
      for (const name of [it.shortJa, STORE_SHORT_EN[it.id] ?? it.id]) expect(textWidthPx(name, GEAR_CARD.namePx), name).toBeLessThanOrEqual(w - 2 * GEAR_CARD.nameDx);
      for (const s of [`${formatPoints(it.price)} 点`, STORE_EN.price(it.price, formatPoints(it.price))]) expect(textWidthPx(s, 19), s).toBeLessThanOrEqual(w - 12);
    }
    for (const s of [STORE_UNEQUIPPED_JA, STORE_EN.unequipped, STORE_EN.equipped]) expect(textWidthPx(s, 17), s).toBeLessThanOrEqual(w - 12);
    for (const s of ['装着中', STORE_EN.equipped]) expect(textWidthPx(s, 17) / 2 + 8 + 12, s).toBeLessThanOrEqual(w / 2); // 左に印
    expect(ITEMS.filter((x) => x.reward).map((x) => x.id)).toEqual(['crew_veteran']); // v0.9.0 IP3
  });
});

describe('Briefing の「装備: デフォルト／カスタム」', () => {
  it('v0.13.5 から右の柱の「出撃」のすぐ上（12 px）・同じ幅（置き場は tests/briefing-layout）。題と 2 行目（いちばん長い名の並び＋「ほか n」まで）は一番狭い柱 300 px の余白 8 の内・16 px 以上', () => {
    const inner = BRF_RAIL_MIN - 2 * 8;
    expect(src('ui/briefing-loadout.ts')).toContain('const PAD_X = 8;');
    for (const t of [BRIEF_LOADOUT_DEFAULT_JA, BRIEF_LOADOUT_CUSTOM_JA]) expect(textWidthPx(t, BRF_LOADOUT_PX), t).toBeLessThanOrEqual(inner);
    expect(textWidthPx(BRIEF_LOADOUT_DEFAULT_SUB_JA, BRF_LOADOUT_SUB_PX)).toBeLessThanOrEqual(inner);
    const sub = (names: readonly string[], w = inner): string => loadoutSubJa(names, w, BRF_LOADOUT_SUB_PX);
    const shorts = ITEMS.map((x) => x.shortJa);
    const wide = BRF_RAIL_MIN + BRF_RAIL_ADD - 2 * 8;
    expect(sub(shorts.slice(0, 4), wide)).toBe(shorts.slice(0, 4).join('・')); // 交換の 4 品は 1560 で全部並ぶ（ご褒美も装着すれば「ほか n」。v0.9.0 IP3）
    expect(sub(shorts)).toMatch(/ ほか \d$/);
    const many = [...shorts, '40mm', '37mm', '機関の整備', 'SO レーダー'];
    expect(sub(many)).toMatch(/ ほか \d+$/); // v0.9.2 で品 9 つ＋4＝「ほか 10」
    for (const names of [shorts, many]) for (let n = 1; n <= names.length; n++) for (const w of [inner, wide]) expect(textWidthPx(sub(names.slice(0, n), w), BRF_LOADOUT_SUB_PX)).toBeLessThanOrEqual(w);
  });
  it('遊べる任務（13・ノーマルとハード）に港の空襲（harbor_fire_explosion の 2 択＝同じ下の帯）は無い。入れる時は切り替えを上の帯へ移す（今は空襲の夜には切り替えを出さない）', () => {
    for (const id of getStoreCatalogue(gameData).openMissionIds) {
      for (const hard of hasHardVariant(gameData, id) ? [false, true] : [false]) expect(getRaidParams(gameData, getPrototypeMission(gameData, id, hard)), `${id} ${hard}`).toBeNull();
    }
    expect(getStoreCatalogue(gameData).openMissionIds).toHaveLength(13);
  });
  it('配線（ソース）: 出撃はカスタムを選んだ時だけ印を付け、数値の行もその data で組む。押すと選びを保存して同じ夜で作り直す', () => {
    const code = src('scenes/briefing-scene.ts');
    expect(code).toContain('const loadout = briefingLoadout(base, id, p !== null);'); // v0.9.0 IP1: 史実モードでも出す（引数から史実を外した）
    expect(code).toContain('this.sortie = sortieWithBriefingLoadout(rollRaid(id, this.seed, p, DEBUG_RAID_OVERRIDE, this.hard, this.historical), base, loadout);');
    expect(code).toContain('const data = sortieGameData(base, this.sortie);');
    expect(code).toContain("setStoreLoadoutMode(base, custom ? 'custom' : 'default');");
    expect(code).toContain('this.scene.restart({ missionId: this.missionId, seed: this.seed, hard: this.hard, historical: this.historical, still: true });'); // v0.13.5: 入りの動きを繰り返さない
  });
});
