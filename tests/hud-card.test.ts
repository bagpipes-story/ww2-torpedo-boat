// 左上の艇の札（v0.13.20。ui/boat-card*・config/hud-card-config）と舵輪の寸法: 札の置き場の限り・どの姿でも字と数が自分の升の内・語の英語・見つかった赤の秒・乗り換えで失った乗員を出さない。
// 本当のペンの代わりに、描いた物の箱を覚えるペンを渡す（Phaser なし）。
import { describe, expect, it } from 'vitest';
import { CARD, CARD_BADGE, CARD_WORDS, CARD_WORDS_JA, CARD_WORD_STYLE, HERO, SIDE, TILE, type CardWord } from '../src/config/hud-card-config';
import { controlToggleRing, CONTROL_TOGGLE_R } from '../src/config/control-toggle-config';
import { BEZEL_R, DIAL_FACE_R, DIAL_MARK, DIAL_STATE_R } from '../src/config/hud-dial-config';
import { NUM_PX } from '../src/config/hud-atlas-config';
import { INK_AMBER, INK_DIM, INK_IVORY, INK_ORANGE, INK_RED } from '../src/config/hud-ink-config';
import { KEEP } from '../src/config/hud-sea-config';
import { CARD_WORDS_EN } from '../src/i18n/en/hud-card';
import { AIR_HIDDEN, AIR_RADAR, AIR_WAKE, CLOCK_RAID, DOING_ASSAULT, DOING_ATTACK, DOING_DECOY, DOING_FLANK, DOING_MANUAL, DOING_STEALTH, DOING_WAVE, DOING_WITHDRAW, LAND_DONE, LAND_GOING, LAND_LOST, STEALTH_AIR, STEALTH_CLEAR, STEALTH_FLARE, STEALTH_LIT, STEALTH_NEAR, STEALTH_SEEN, STEALTH_SMOKE, TALLY_ESCORTS, TALLY_SHIPS, WAVE_DONE, WAVE_NEXT, WAVE_NONE, createHudView, type HudView } from '../src/core/hud-view';
import { textWidthPx } from './pt-ui-kit';

/** 札は Canvas を読む絵の部品に繋がる（DOM の型が要る）ので、道の名を組んで読む（tests/ally-tier-art と同じ） */
interface HudFrame { w: number; h: number; u0: number; v0: number; u1: number; v1: number }
interface BoatCard { tick(dt: number): void; draw(p: unknown): void; badge: number; readonly right: number; readonly bottom: number }
const { BoatCard, CARD_BADGE_BOTH } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'boat-card'].join('/'))) as { BoatCard: new (pen: unknown, v: HudView) => BoatCard; CARD_BADGE_BOTH: number };

const WORDS = Object.keys(CARD_WORDS) as CardWord[];
const wordW = (k: CardWord, en: boolean): number => textWidthPx((en ? CARD_WORDS_EN : CARD_WORDS_JA)[k], CARD_WORD_STYLE[CARD_WORDS[k]][0]);

interface Box { tint?: number; a?: number; name: string; x0: number; x1: number; y0: number; y1: number }
/** 描いた字・数・印の箱を覚えるペン。英語の語の幅でも測れる */
class BoxPen {
  boxes: Box[] = [];
  solids: number[] = [];
  lines = 0;
  private readonly names = new Map<HudFrame, string>();
  constructor(private readonly en: boolean) {}
  frameOf(name: string): HudFrame {
    const k = name.startsWith('c-') ? (name.slice(2) as CardWord) : null;
    const px = k ? CARD_WORD_STYLE[CARD_WORDS[k]][0] : 0;
    const f: HudFrame = { w: k ? wordW(k, this.en) + 8 : name.startsWith('sil') || name === 'strike' ? 84 : 54, h: k ? px * 1.3 + 5 : name.startsWith('sil') || name === 'strike' ? 34 : name === 'mCrew' ? 20 : 54, u0: 0, v0: 0, u1: 1, v1: 1 };
    this.names.set(f, name);
    return f;
  }
  unitOf(size: number, u: string): HudFrame {
    const f: HudFrame = { w: textWidthPx(u, Math.round(NUM_PX[size]! * 0.66)) + 7, h: 20, u0: 0, v0: 0, u1: 1, v1: 1 };
    this.names.set(f, `unit-${u}`);
    return f;
  }
  imgXY(): void {} // 柔らかい光だけ
  line(): void {
    this.lines++;
  }
  img(f: HudFrame, x: number, y: number, tint = 0, a = 1, k = 1): void {
    const name = this.names.get(f)!;
    if (a <= 0 || name === 'glow') return;
    const pad = name.startsWith('c-') || name.startsWith('unit') ? 4 : 0;
    // 印は 54 の枠の真ん中 40 ほどに描いてある
    const w = pad ? f.w - 2 * pad : name.startsWith('sil') || name === 'strike' ? 76 : name === 'mCrew' ? 12 : 42;
    const h = pad ? f.h - 10 : name.startsWith('sil') || name === 'strike' ? 26 : name === 'mCrew' ? 16 : 38;
    this.boxes.push({ tint, a, name, x0: x - (w * k) / 2, x1: x + (w * k) / 2, y0: y - (h * k) / 2, y1: y + (h * k) / 2 });
  }
  numWidth(size: number, n: number): number {
    return String(Math.floor(n)).length * NUM_PX[size]! * 0.602;
  }
  num(size: number, n: number, x: number, y: number, tint = 0, a = 1): number {
    const w = this.numWidth(size, n);
    this.boxes.push({ tint, a, name: `num ${n}`, x0: x, x1: x + w, y0: y - NUM_PX[size]! * 0.37, y1: y + NUM_PX[size]! * 0.37 });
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
  狙う艦なし: { stealth: STEALTH_CLEAR, detectM: 0, band: 0, speedKt: 0, tallyGone: true, tally: TALLY_SHIPS, tallyOf: 2 }, 煙の中の発見: { stealth: STEALTH_SEEN, smoked: true, rain: true, hold01: 0.4 }, 上限を超えた: { over: true, speedKt: 39 }, 沈没: { hp: 0, speedKt: 0, band: 0, fuel01: 0 }, 空から: { air: AIR_WAKE, stealth: STEALTH_NEAR, detectM: 2400 }, 空から見えない: { air: AIR_HIDDEN, detectM: 0 }, レーダー: { air: AIR_RADAR, stealth: STEALTH_AIR, detectM: 2400 },
  次の波: { waveState: WAVE_NEXT, waveS: 119, hasSquadHp: true, fire: true, engine: true, clockKind: CLOCK_RAID }, 波なし: { waveState: WAVE_NONE, hasSquadHp: true }, 確定: { waveState: WAVE_DONE, hasSquadHp: true, clockPast: true, clockS: 599, clock01: 1 },
  火災と機関: { hp: 62, fire: true, engine: true }, 燃料ぎりぎり: { fuel01: 0.42, fuelWarn: true }, 全速では届かない: { fuel01: 0.1 }, 燃料切れ: { fuel01: 0 }, 夜明けの後: { clockPast: true, clockS: 599, clock01: 1, clockHot: true },
  二隻と輸送船: { tally: TALLY_SHIPS, tallyOf: 2, tallySunk: 1, tallyTransport: 1 }, 四隻: { tally: TALLY_SHIPS, tallyOf: 4, tallySunk: 4 }, 五隻: { tally: TALLY_SHIPS, tallyOf: 5, tallySunk: 5 },
  殴り込み: { tally: TALLY_ESCORTS, tallyOf: 15, tallySunk: 12, hasFuel: false, squadMax: 3, squadBoats: 2, squadNo: 7, flagHits: 36, flagOf: 39, hp: 99, fire: true, engine: true },
  乗れる隊なし: { noBoat: true, squadMax: 3, squadNo: -1, hasFuel: false, hp: 0, band: 0, speedKt: 0, detectM: 0, flagHits: 3, flagOf: 12 },
  ...Object.fromEntries([DOING_MANUAL, DOING_ASSAULT, DOING_STEALTH, DOING_DECOY, DOING_FLANK, DOING_WAVE, DOING_ATTACK, DOING_WITHDRAW].map((doing) => [`隊の役 ${doing}`, { doing, squadMax: 3, squadBoats: 3, squadNo: 7, hasFuel: false, flagHits: 1, flagOf: 12 }])),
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
    // 物の方位の印は縁の輪のすぐ内（輪に触れない）。いちばん大きい「帰れ」の家でも、面の真ん中（つまみを小さく倒す所）まで入らない
    expect(DIAL_MARK.gap).toBeGreaterThan(1);
    expect(BEZEL_R.in - DIAL_MARK.gap - 2 * DIAL_MARK.home).toBeGreaterThan(70);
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
  it('別の隊に乗った時: もう見つかっている隊なら赤く塗らない。乗ってから見つかれば塗る', () => {
    const { pen, card, v } = drawn({ seat: 1 }, false, 400);
    const red = (): number => {
      card.tick(1 / 60);
      pen.solids = [];
      card.draw(pen);
      return pen.solids[0] ?? 0;
    };
    Object.assign(v, { seat: 2, stealth: STEALTH_SEEN });
    expect(red()).toBe(0);
    Object.assign(v, { seat: 3, stealth: STEALTH_NEAR });
    expect(red()).toBe(0);
    v.stealth = STEALTH_SEEN;
    expect(red()).toBeGreaterThan(0.9);
  });
  it('乗員が減れば、題はそのままで右端に「人の印 -N」（2.5 秒）。隊を切り替えた・艇が交代した時（seat）は出さない', () => {
    for (const en of [false, true]) {
      const { pen, card, v } = drawn({}, en, 5);
      const crew = (): boolean => {
        card.tick(1 / 60);
        pen.boxes = [];
        card.draw(pen);
        expect(pen.boxes.some((b) => b.name === 'c-hp' || b.name === 'c-hpShort')).toBe(true);
        return pen.boxes.some((b) => b.name === 'mCrew');
      };
      v.crew = 9;
      v.seat = 3;
      expect(crew()).toBe(false);
      v.crew = 7;
      expect(crew()).toBe(true);
      for (let i = 0; i < 2.6 * 60; i++) card.tick(1 / 60);
      expect(crew()).toBe(false);
    }
  });
  it('失った乗員の印は、題・火災・機関の印・番号の台と重ならず、升の内（10 人まで・隊の艇の札でも）', () => {
    for (const en of [false, true]) for (const lost of [1, 7, 12]) for (const o of [{}, { fire: true, engine: true, hp: 62 }, { hasSquadHp: true, waveState: WAVE_NEXT, waveS: 30 }, { hasSquadHp: true, waveState: WAVE_NEXT, waveS: 30, fire: true, engine: true }] as Partial<HudView>[]) {
      const { pen, card, v } = drawn(o, en, 5);
      v.crew = 12 - lost;
      card.tick(1 / 60);
      pen.boxes = [];
      card.draw(pen);
      const row = pen.boxes.filter((b) => b.y0 < TILE.capY + 7 && b.y1 > TILE.capY - 7 && b.x0 > TILE.x[1] - 10 && b.x1 < TILE.x[2] + 2 && b.y0 > CARD.rowB - 8);
      const man = row.find((b) => b.name === 'mCrew')!;
      const num = row.find((b) => b.name === `num ${lost}`)!;
      const tag = `${en ? '英' : '日'} −${lost} ${JSON.stringify(o)}`;
      expect(man, tag).toBeDefined();
      expect(num.x1, tag).toBeLessThanOrEqual(TILE.x[2] - 10);
      for (const b of row) if (b !== man && b.name.startsWith('c-')) expect(b.x1, `${tag} ${b.name}`).toBeLessThanOrEqual(man.x0 + 1);
      for (const b of row) if (b.name === 'flame') expect((b.x0 + b.x1) / 2 - 6, `${tag} 火`).toBeGreaterThanOrEqual(num.x1 - 1);
    }
  });
  it('目と距離の色は速さの帯に従う（全速だけ橙）。煙・空から・相手なしでは付けない。上限を超えた速さは琥珀（全速は橙のまま＝似た色を隣に置かない）', () => {
    const ink = (o: Partial<HudView>, name: string): number | undefined => drawn(o).pen.boxes.find((b) => b.name === name)?.tint;
    expect([ink({ band: 3 }, 'eyeOpen'), ink({ band: 3 }, 'num 3200'), ink({ band: 3 }, 'c-full')]).toEqual([INK_ORANGE, INK_ORANGE, INK_ORANGE]);
    expect([ink({ band: 2 }, 'eyeHalf'), ink({ band: 1 }, 'eyeShut'), ink({ band: 0 }, 'eyeShut')]).toEqual([INK_IVORY, INK_IVORY, INK_IVORY]);
    expect(ink({ band: 3, stealth: STEALTH_SMOKE }, 'num 3200')).toBe(INK_IVORY);
    expect([ink({ band: 2, over: true }, 'c-cruise'), ink({ band: 2, over: true }, 'num 39')]).toEqual([INK_AMBER, INK_AMBER]);
    expect([ink({ band: 3, over: true }, 'c-full'), ink({ band: 3, over: true }, 'num 39')]).toEqual([INK_ORANGE, INK_ORANGE]);
  });
  it('沈める相手の影は、目で見つけるまで赤くない。見つけた後は見失っても赤いまま', () => {
    const { pen, card, v } = drawn({ tally: TALLY_SHIPS, tallyOf: 2, enemyDeg: NaN }, false, 60);
    const sil = (n = 1): number | undefined => {
      for (let i = 0; i < n; i++) card.tick(1 / 60);
      pen.boxes = [];
      card.draw(pen);
      return pen.boxes.find((b) => b.name === 'silDD')?.tint;
    };
    expect(sil()).toBe(INK_DIM);
    v.enemyDeg = 40;
    expect(sil()).toBe(INK_RED);
    v.enemyDeg = NaN;
    expect(sil(60)).toBe(INK_RED);
  });
  it('沈めた金の線は「撃沈！」の拍（strikeBeat）を待って引く。拍の無い画面ではすぐ・拍が来なければ 1.2 秒で引く', () => {
    const after = (beat0: number, beatAtS: number | null): number => {
      const { pen, card, v } = drawn({ tally: TALLY_SHIPS, tallyOf: 2, enemyDeg: 40, strikeBeat: beat0 }, false, 30);
      v.tallySunk = 1;
      for (let i = 0; i < 180; i++) {
        if (beatAtS !== null && i === Math.round(beatAtS * 60)) v.strikeBeat = beat0 + 1;
        card.tick(1 / 60);
        pen.boxes = [];
        pen.lines = 0;
        card.draw(pen);
        if (pen.lines > 0 || pen.boxes.some((b) => b.name === 'strike')) return i / 60;
      }
      return Infinity;
    };
    expect(after(NaN, null)).toBeLessThan(0.1);
    expect(after(3, 0.5)).toBeCloseTo(0.5, 1);
    expect(after(3, null)).toBeCloseTo(1.2, 1);
  });
  it('乗れる隊が無い時は HP・速さ・距離の数を出さない（横棒）', () => {
    const names = drawn(STATES['乗れる隊なし']!).pen.boxes.map((b) => b.name);
    expect(names.filter((n) => n.startsWith('num'))).toEqual(['num 4', 'num 2', 'num 0', 'num 3', 'num 12']); // 時計 4:20 と旗艦の 3/12 だけ
  });
  it('史実とカスタムの札は札の下端を下げる', () => {
    const { card } = drawn({});
    const b = card.bottom;
    card.badge = CARD_BADGE_BOTH;
    expect(card.bottom - b).toBe(CARD_BADGE.h);
  });
});
