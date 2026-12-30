// 左上の艇の札（v0.13.20。ui/boat-card*・config/hud-card-config）と舵輪の寸法: 札の置き場の限り・どの姿でも字と数が自分の升の内・語の英語・見つかった赤の秒・乗り換えで「乗員 -N」を出さない。
// 本当のペンの代わりに、描いた物の箱を覚えるペンを渡す（Phaser なし）。
import { describe, expect, it } from 'vitest';
import { CARD, CARD_BADGE, CARD_WORDS, CARD_WORDS_JA, CARD_WORD_STYLE, HERO, SIDE, TILE, type CardWord } from '../src/config/hud-card-config';
import { controlToggleRing, CONTROL_TOGGLE_R } from '../src/config/control-toggle-config';
import { BEZEL_R, DIAL_FACE_R, DIAL_STATE_R, DIAL_TRACK_R } from '../src/config/hud-dial-config';
import { NUM_PX } from '../src/config/hud-atlas-config';
import { KEEP } from '../src/config/hud-sea-config';
import { CARD_WORDS_EN } from '../src/i18n/en/hud-card';
import { AIR_HIDDEN, AIR_RADAR, AIR_WAKE, CLOCK_RAID, LAND_DONE, LAND_GOING, LAND_LOST, STEALTH_AIR, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_SEEN, STEALTH_SMOKE, TALLY_ESCORTS, TALLY_SHIPS, WAVE_DONE, WAVE_NEXT, WAVE_NONE, createHudView, type HudView } from '../src/core/hud-view';
import { textWidthPx } from './pt-ui-kit';

/** 札は Canvas を読む絵の部品に繋がる（DOM の型が要る）ので、道の名を組んで読む（tests/ally-tier-art と同じ） */
interface HudFrame { w: number; h: number; u0: number; v0: number; u1: number; v1: number }
interface BoatCard { tick(dt: number): void; draw(p: unknown): void; badge: number; readonly right: number; readonly bottom: number }
const { BoatCard, CARD_BADGE_BOTH } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'boat-card'].join('/'))) as { BoatCard: new (pen: unknown, v: HudView) => BoatCard; CARD_BADGE_BOTH: number };

const WORDS = Object.keys(CARD_WORDS) as CardWord[];
const wordW = (k: CardWord, en: boolean): number => textWidthPx((en ? CARD_WORDS_EN : CARD_WORDS_JA)[k], CARD_WORD_STYLE[CARD_WORDS[k]][0]);

interface Box { name: string; x0: number; x1: number; y0: number; y1: number }
/** 描いた字・数・印の箱を覚えるペン。英語の語の幅でも測れる */
class BoxPen {
  boxes: Box[] = [];
  solids: number[] = [];
  private readonly names = new Map<HudFrame, string>();
  constructor(private readonly en: boolean) {}
  frameOf(name: string): HudFrame {
    const k = name.startsWith('c-') ? (name.slice(2) as CardWord) : null;
    const px = k ? CARD_WORD_STYLE[CARD_WORDS[k]][0] : 0;
    const f: HudFrame = { w: k ? wordW(k, this.en) + 8 : name.startsWith('sil') || name === 'strike' ? 84 : 54, h: k ? px * 1.3 + 5 : name.startsWith('sil') || name === 'strike' ? 34 : 54, u0: 0, v0: 0, u1: 1, v1: 1 };
    this.names.set(f, name);
    return f;
  }
  unitOf(size: number, u: string): HudFrame {
    const f: HudFrame = { w: textWidthPx(u, Math.round(NUM_PX[size]! * 0.66)) + 7, h: 20, u0: 0, v0: 0, u1: 1, v1: 1 };
    this.names.set(f, `unit-${u}`);
    return f;
  }
  img(f: HudFrame, x: number, y: number, _t = 0, a = 1, k = 1): void {
    const name = this.names.get(f)!;
    if (a <= 0 || name === 'glow') return;
    const pad = name.startsWith('c-') || name.startsWith('unit') ? 4 : 0;
    // 印は 54 の枠の真ん中 40 ほどに描いてある
    const w = pad ? f.w - 2 * pad : name.startsWith('sil') || name === 'strike' ? 76 : 42;
    const h = pad ? f.h - 10 : name.startsWith('sil') || name === 'strike' ? 26 : 38;
    this.boxes.push({ name, x0: x - (w * k) / 2, x1: x + (w * k) / 2, y0: y - (h * k) / 2, y1: y + (h * k) / 2 });
  }
  numWidth(size: number, n: number): number {
    return String(Math.floor(n)).length * NUM_PX[size]! * 0.602;
  }
  num(size: number, n: number, x: number, y: number): number {
    const w = this.numWidth(size, n);
    this.boxes.push({ name: `num ${n}`, x0: x, x1: x + w, y0: y - NUM_PX[size]! * 0.37, y1: y + NUM_PX[size]! * 0.37 });
    return x + w;
  }
  sign(size: number, ch: string, x: number, y: number): number {
    const w = NUM_PX[size]! * 0.602;
    this.boxes.push({ name: ch, x0: x, x1: x + w, y0: y - 6, y1: y + 6 });
    return x + w;
  }
  clock(size: number, s: number, x: number, y: number): number {
    let r = this.num(size, Math.floor(s / 60), x, y) + NUM_PX[size]! * 0.602 * 0.72;
    r = this.num(size, Math.floor((s % 60) / 10), r, y);
    return this.num(size, Math.floor(s) % 10, r, y);
  }
  bar(): void {}
  arc(): void {}
  plate(f: HudFrame, _x: number, _y: number, _w: number, _h: number, _t: number, a = 1): void {
    if (this.names.get(f) === 'solid') this.solids.push(a);
  }
}

const BASE: Partial<HudView> = { hp: 100, hpMax: 100, crew: 12, fuel01: 1, fuelNeed01: 0.4, clockS: 260, clock01: 0.1, detectM: 3200, speedKt: 39, band: 3 };
const STATES: Record<string, Partial<HudView>> = {
  平常: {}, そばと雨: { stealth: STEALTH_NEAR, rain: true, band: 2 }, 煙幕: { stealth: STEALTH_SMOKE, rain: true }, 発見: { stealth: STEALTH_SEEN, hold01: 0.4 }, 照射: { stealth: STEALTH_LIT }, 照明弾: { stealth: STEALTH_FLARE },
  狙う艦なし: { stealth: STEALTH_CLEAR, detectM: 0, band: 0, speedKt: 0 }, 空から: { air: AIR_WAKE, stealth: STEALTH_NEAR, detectM: 2400 }, 空から見えない: { air: AIR_HIDDEN, detectM: 0 }, レーダー: { air: AIR_RADAR, stealth: STEALTH_AIR, detectM: 2400 },
  次の波: { waveState: WAVE_NEXT, waveS: 119, hasSquadHp: true, fire: true, engine: true, clockKind: CLOCK_RAID }, 波なし: { waveState: WAVE_NONE, hasSquadHp: true }, 確定: { waveState: WAVE_DONE, hasSquadHp: true, clockPast: true, clockS: 599, clock01: 1 },
  火災と機関: { hp: 62, fire: true, engine: true }, 燃料ぎりぎり: { fuel01: 0.42, fuelWarn: true }, 全速では届かない: { fuel01: 0.1 }, 燃料切れ: { fuel01: 0 }, 夜明けの後: { clockPast: true, clockS: 599, clock01: 1, clockHot: true },
  二隻と輸送船: { tally: TALLY_SHIPS, tallyOf: 2, tallySunk: 1, tallyTransport: 1 }, 四隻: { tally: TALLY_SHIPS, tallyOf: 4, tallySunk: 4 }, 五隻: { tally: TALLY_SHIPS, tallyOf: 5, tallySunk: 5 },
  殴り込み: { tally: TALLY_ESCORTS, tallyOf: 15, tallySunk: 12, hasFuel: false, squadMax: 3, squadBoats: 2, squadNo: 7, flagHits: 36, flagOf: 39, hp: 99, fire: true, engine: true },
  揚陸: { land: LAND_GOING, landS: 119, land01: 0.1 }, 揚陸完了: { land: LAND_DONE }, 揚陸の前に沈没: { land: LAND_LOST }, 機関の熱: { heat01: 1, heatStage: 0 }, 過熱: { heat01: 0.7, heatStage: 1 }, 限界: { heat01: 0.9, heatStage: 2 }, 不調: { heat01: 1, heatStage: 3, limpS: 12 },
};
function drawn(o: Partial<HudView>, en = false, ticks = 0): { pen: BoxPen; card: BoatCard; v: HudView } {
  const pen = new BoxPen(en);
  const v = Object.assign(createHudView(), BASE, o);
  v.squadHp.set([60, 22, -1]);
  const card = new BoatCard(pen, v);
  for (let i = 0; i <= ticks; i++) card.tick(1 / 60);
  pen.boxes = [];
  card.draw(pen);
  return { pen, card, v };
}

describe('艇の札の置き場（config/hud-card-config）', () => {
  it('右の列まで広げても x 440・y 149 の内。小さい札は拡大の丸（y 198 から）に届かない。自艇の回る円（真ん中から半径 240）に掛からない', () => {
    expect(CARD.x + CARD.w + CARD.colW).toBeLessThanOrEqual(440);
    expect(CARD.y + CARD.h).toBeLessThanOrEqual(KEEP.card.y1);
    expect(CARD.y + CARD.h + CARD_BADGE.h).toBeLessThan(Math.min(...controlToggleRing(4).map((s) => s.y - CONTROL_TOGGLE_R)));
    for (const W of [1280, 1304, 1344]) expect(Math.hypot(W / 2 - (CARD.x + CARD.w + CARD.colW), 360 - (CARD.y + CARD.h)), `${W}`).toBeGreaterThan(240 + 20);
  });
  it('一時停止の升と同じ数の大きさ（32）と題（16）。主役の数はその上（38）', () => {
    expect([NUM_PX[1], CARD_WORD_STYLE.cap[0], NUM_PX[4]]).toEqual([32, 16, 38]);
  });
  it('舵輪: 見つかり方の輪まで半径 130 の内・方位の印は縁の輪の内', () => {
    expect(DIAL_STATE_R + 2.4).toBeLessThanOrEqual(130);
    expect(BEZEL_R.out).toBeLessThan(DIAL_STATE_R - 2.4);
    expect(DIAL_FACE_R).toBeLessThan(BEZEL_R.in);
    expect(DIAL_TRACK_R + 19 * 0.54).toBeLessThan(BEZEL_R.in);
  });
});

describe('艇の札の字と数（日本語と英語）', () => {
  it('語の英語はみなあり、ASCII と · だけ', () => {
    for (const k of WORDS) expect(CARD_WORDS_EN[k], k).toMatch(/^[ -~·]+$/);
  });
  for (const en of [false, true]) {
    it(`どの姿でも札の内・升の境を越えない（${en ? '英語' : '日本語'}）`, () => {
      for (const [name, o] of Object.entries(STATES)) {
        const { pen, card } = drawn(o, en);
        for (const b of pen.boxes) {
          const tag = `${name}: ${b.name} ${b.x0.toFixed(1)}..${b.x1.toFixed(1)} ${b.y0.toFixed(1)}..${b.y1.toFixed(1)}`;
          expect(b.x0, tag).toBeGreaterThanOrEqual(CARD.x + 2);
          expect(b.x1, tag).toBeLessThanOrEqual(card.right - 1);
          expect(b.y0, tag).toBeGreaterThanOrEqual(CARD.y + 1);
          expect(b.y1, tag).toBeLessThanOrEqual(CARD.y + CARD.h + 1);
          // 升の境: 上の段は見つかり方 | 速さ、下の段は 3 つ、右の列
          const edges = b.x0 >= SIDE.x - 4 ? [CARD.x + CARD.w] : (b.y0 + b.y1) / 2 < CARD.rowB ? [HERO.split, CARD.x + CARD.w] : [TILE.x[1] - 10, TILE.x[2] - 10, CARD.x + CARD.w];
          for (const e of edges) expect(b.x0 < e - 0.5 && b.x1 > e + 0.5, `${tag} が境 ${e} を越える`).toBe(false);
        }
      }
    });
  }
});

describe('艇の札の動き', () => {
  it('見つかった瞬間は赤く塗り、約 3 秒で引く（紺に赤い字）。見つかったまま塗り直さない・外れてすぐ見つかっても 6 秒は塗らない', () => {
    const pen = new BoxPen(false);
    const v = Object.assign(createHudView(), BASE);
    const card = new BoatCard(pen, v);
    const red = (s: number): number => {
      for (let i = 0; i < s * 60; i++) card.tick(1 / 60);
      pen.solids = [];
      card.draw(pen);
      return pen.solids[0] ?? 0;
    };
    expect(red(1)).toBe(0);
    v.stealth = STEALTH_SEEN;
    expect(red(0.1)).toBeGreaterThan(0.9);
    expect(red(2)).toBeGreaterThan(0.9);
    expect(red(1.2)).toBe(0);
    v.stealth = STEALTH_NEAR;
    expect(red(0.5)).toBe(0);
    v.stealth = STEALTH_LIT; // 塗ってから 4 秒: 塗らない
    expect(red(0.1)).toBe(0);
    expect(red(4)).toBe(0);
    v.stealth = STEALTH_NEAR;
    red(3);
    v.stealth = STEALTH_SEEN;
    expect(red(0.5)).toBeGreaterThan(0.9);
    v.stealth = STEALTH_NEAR; // 赤い間に見失われたら、すぐ消す（赤い板の上に閉じた目を残さない）
    expect(red(0.2)).toBe(0);
    red(7);
    v.stealth = STEALTH_SEEN;
    expect(red(0.1)).toBeGreaterThan(0.9);
  });
  it('乗員が減れば題の所に「乗員 -N」。隊を切り替えた・艇が交代した時（seat）は出さない', () => {
    const { pen, card, v } = drawn({}, false, 5);
    const crew = (): boolean => {
      card.tick(1 / 60);
      pen.boxes = [];
      card.draw(pen);
      return pen.boxes.some((b) => b.name === 'c-crew');
    };
    v.crew = 9;
    v.seat = 3;
    expect(crew()).toBe(false);
    v.crew = 7;
    expect(crew()).toBe(true);
  });
  it('史実とカスタムの札は札の下端を下げる', () => {
    const { card } = drawn({});
    const b = card.bottom;
    card.badge = CARD_BADGE_BOTH;
    expect(card.bottom - b).toBe(CARD_BADGE.h);
  });
});
