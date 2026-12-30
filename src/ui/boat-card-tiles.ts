// 艇の札の下の段（v0.13.20）: 残り＝時計（夜明け 月 → 日の出・救助 浮き輪・空襲 機）・艇の HP（火災と機関の印はこの升の中）・燃料（全速で帰るのに要る所に家の印）。
// 殴り込みは燃料の代わりに旗艦の「命中 n/N」、HP の題は隊の番号と艇の数。jp_03 は HP の升に操作中の隊の 3 隻。減った HP は白く残って縮む。値は core/hud-view から。
import { CARD_BRIGHT_S, TILE, type CardWord } from '../config/hud-card-config';
import { NUM_L, NUM_M, NUM_S } from '../config/hud-atlas-config';
import { HP_LOW_RATIO } from '../config/hud-text-config';
import { INK_AMBER, INK_BLUE, INK_DIM, INK_GOLD, INK_IVORY, INK_LUME, INK_ORANGE, INK_RED, INK_WHITE } from '../config/hud-ink-config';
import { PAUSE_COLOR } from '../config/pause-config';
import { cardKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { CLOCK_RAID, CLOCK_RESCUE, type HudView } from '../core/hud-view';
import type { HudPen } from '../systems/hud-pen';
import { Bright, cardBar, cardCap } from './boat-card-parts';

const { capY: CY, numY: NY, barY: BY, barW: BW, barH: BH } = TILE;
const [XC, XH, XF] = TILE.x as readonly [number, number, number];
/** 燃料の段: 十分・帰投ぎりぎり・全速では届かない・無い */
const FUEL_OK = 0;
const FUEL_TIGHT = 1;
const FUEL_SHORT = 2;
const FUEL_OUT = 3;

export class CardTiles {
  private readonly f: Record<'moon' | 'sun' | 'plane' | 'buoy' | 'home' | 'flame' | 'engine' | 'glow' | 'star' | 'boat' | 'badge', HudFrame>;
  private readonly w: Record<'dawn' | 'raid' | 'rescue' | 'hp' | 'hpShort' | 'fuel' | 'fuelTight' | 'fuelSlow' | 'fuelOut' | 'crew' | 'flagHp', HudFrame>;
  private readonly clockB = new Bright();
  private readonly hpB = new Bright();
  private readonly fuelB = new Bright();
  private readonly flagB = new Bright();
  private hpSeen = NaN;
  private hpGhost = 0;
  private ghostHoldS = 0;
  private squadSeen = -2;
  private crewSeen = -1;
  private crewLost = 0;
  private crewLeftS = 0;

  constructor(pen: HudPen, private readonly v: HudView) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    const w = (n: CardWord): HudFrame => pen.frameOf(cardKey(n));
    this.f = { moon: f('moon'), sun: f('sun'), plane: f('plane'), buoy: f('buoy'), home: f('home'), flame: f('flame'), engine: f('engine'), glow: f('glow'), star: f('star'), boat: f('boat'), badge: f('badge') };
    this.w = { dawn: w('dawn'), raid: w('raid'), rescue: w('rescue'), hp: w('hp'), hpShort: w('hpShort'), fuel: w('fuel'), fuelTight: w('fuelTight'), fuelSlow: w('fuelSlow'), fuelOut: w('fuelOut'), crew: w('crew'), flagHp: w('flagHp') };
  }

  private get fuelStep(): number {
    const { v } = this;
    return v.fuel01 <= 0 ? FUEL_OUT : v.fuel01 < v.fuelNeed01 ? FUEL_SHORT : v.fuelWarn ? FUEL_TIGHT : FUEL_OK;
  }

  tick(dt: number): void {
    const { v } = this;
    if (v.squadNo !== this.squadSeen) { // 乗り換えた: 前の艇の HP・乗員と比べない
      this.squadSeen = v.squadNo;
      this.hpSeen = NaN;
      this.crewSeen = -1;
      this.hpB.forget();
    }
    if (Number.isNaN(this.hpSeen) || v.hp > this.hpSeen) this.hpGhost = v.hp;
    else if (v.hp < this.hpSeen) this.ghostHoldS = 0.5;
    this.hpSeen = v.hp;
    this.ghostHoldS = Math.max(0, this.ghostHoldS - dt);
    if (this.ghostHoldS === 0) this.hpGhost = Math.max(v.hp, this.hpGhost - v.hpMax * 0.7 * dt);
    this.hpB.step(Math.ceil(v.hp), dt, CARD_BRIGHT_S);
    this.clockB.step(v.clockPast ? -1 : v.clockS > 60 ? 3 : v.clockS > 30 ? 2 : v.clockS > 10 ? 1 : 0, dt, CARD_BRIGHT_S);
    this.fuelB.step(this.fuelStep * 4 + (v.fuel01 < 0.25 ? 1 : 0), dt, CARD_BRIGHT_S);
    this.flagB.step(v.flagHits, dt, CARD_BRIGHT_S);
    if (this.crewSeen >= 0 && v.crew < this.crewSeen) {
      this.crewLost = (this.crewLeftS > 0 ? this.crewLost : 0) + this.crewSeen - v.crew;
      this.crewLeftS = CARD_BRIGHT_S;
    }
    this.crewSeen = v.crew;
    this.crewLeftS = Math.max(0, this.crewLeftS - dt);
  }

  draw(p: HudPen, t: number): void {
    const { v } = this;
    this.clock(p, t);
    if (v.hasSquadHp) this.squadHull(p, t);
    else this.hull(p, t);
    if (v.hasFuel) this.fuel(p, t);
    else this.flagship(p);
  }

  private clock(p: HudPen, t: number): void {
    const { v, f, w } = this;
    const late = !v.clockPast && v.clockS <= 30;
    const ink = v.clockHot ? INK_RED : v.clockPast || late ? INK_AMBER : INK_IVORY;
    const cap = v.clockKind === CLOCK_RAID ? w.raid : v.clockKind === CLOCK_RESCUE ? w.rescue : w.dawn;
    const icon = v.clockKind === CLOCK_RAID ? f.plane : v.clockKind === CLOCK_RESCUE ? f.buoy : v.clockPast || v.clock01 > 0.8 ? f.sun : f.moon;
    const soft = v.clockHot ? INK_RED : v.clockPast || v.clock01 > 0.8 ? INK_AMBER : INK_LUME;
    p.img(icon, XC + 8, CY - 1, soft, 0.95, 0.4);
    cardCap(p, cap, XC + 21, CY, soft === INK_LUME ? INK_LUME : soft, 0.72);
    const a = late || v.clockPast ? (v.clockS <= 10 && late ? 0.8 + 0.2 * Math.sin(t * 6) : 1) : this.clockB.a;
    const x = v.clockPast ? p.sign(NUM_M, '+', XC - 1, NY, ink, a) : XC;
    p.clock(NUM_L, v.clockS, x, NY, ink, a);
    cardBar(p, XC, BY, BW, BH, v.clockPast ? 1 : 1 - v.clock01, v.clockHot ? INK_RED : soft === INK_LUME ? 0xa9c3cf : INK_AMBER, 0.9);
  }

  /** 火災と機関の印（数の右）。火災は大きく脈打つ */
  private signs(p: HudPen, t: number, y: number, k: number): void {
    const { v, f } = this;
    const x0 = XH + TILE.signX;
    if (v.fire) {
      const beat = 0.5 + 0.5 * Math.sin(t * 7.5);
      p.img(f.glow, x0, y, INK_ORANGE, 0.35 + 0.35 * beat, 0.62 * k);
      p.img(f.flame, x0, y - 1, INK_ORANGE, 1, (0.56 + 0.05 * beat) * k);
    }
    if (v.engine) p.img(f.engine, v.fire ? XH + TILE.sign2X : x0, y, INK_AMBER, 1, 0.5 * k);
  }
  /** 題の所に 2.5 秒: 失った乗員「乗員 -1」。出していれば真 */
  private crew(p: HudPen): boolean {
    if (this.crewLeftS <= 0) return false;
    const a = Math.min(1, this.crewLeftS / 0.6);
    const r = cardCap(p, this.w.crew, XH, CY, INK_RED, a);
    p.num(NUM_S, this.crewLost, p.sign(NUM_S, '-', r + 2, CY, INK_RED, a), CY, INK_RED, a);
    return true;
  }

  private hull(p: HudPen, t: number): void {
    const { v, f, w } = this;
    const r = Math.max(0, v.hp / v.hpMax);
    const low = r < HP_LOW_RATIO;
    const a = low || v.fire ? 1 : this.hpB.a;
    if (v.squadMax > 0 && v.squadNo >= 0) {
      // 殴り込み: 隊の番号と、浮いている艇
      this.squadBadge(p, XH + 9, CY);
      for (let i = 0; i < v.squadMax; i++) p.img(f.boat, XH + 31 + i * 15, CY, i < v.squadBoats ? INK_BLUE : INK_DIM, i < v.squadBoats ? 0.95 : 0.32, 0.44);
    } else if (!this.crew(p)) cardCap(p, w.hp, XH, CY, low ? INK_RED : INK_LUME, low ? 0.95 : 0.72);
    p.num(NUM_L, Math.ceil(v.hp), XH, NY, low ? INK_RED : this.hpB.on01 > 0 ? INK_WHITE : INK_IVORY, a);
    this.signs(p, t, NY, 1);
    cardBar(p, XH, BY, BW, BH, r, low ? PAUSE_COLOR.warn : PAUSE_COLOR.ok, a, this.hpGhost / v.hpMax);
  }
  private squadBadge(p: HudPen, x: number, y: number): void {
    p.img(this.f.badge, x, y, INK_BLUE, 1, 0.54);
    const n = this.v.squadNo + 1;
    p.num(NUM_S, n, x - p.numWidth(NUM_S, n) / 2, y, INK_IVORY, 1, 0.92);
  }

  /** jp_03: 操作中の隊の 3 隻（沈んだ艇は×） */
  private squadHull(p: HudPen, t: number): void {
    const { v } = this;
    this.squadBadge(p, XH + 9, CY);
    if (!this.crew2(p)) cardCap(p, this.w.hpShort, XH + 24, CY, INK_LUME, 0.72);
    this.signs(p, t, CY, 0.76);
    for (let i = 0; i < 3; i++) {
      const hp = v.squadHp[i]!;
      const x = XH + i * 31;
      const k = Math.max(0, hp / v.hpMax);
      const low = k < HP_LOW_RATIO;
      if (hp < 0) p.sign(NUM_M, '×', x + 6, NY, INK_DIM, 0.7);
      else p.num(NUM_M, Math.ceil(hp), x, NY, low ? INK_RED : INK_IVORY, low ? 1 : this.hpB.a);
      cardBar(p, x, BY, 25, BH, k, low ? PAUSE_COLOR.warn : PAUSE_COLOR.ok, hp < 0 ? 0 : 0.95);
    }
  }
  private crew2(p: HudPen): boolean {
    if (this.crewLeftS <= 0) return false;
    const a = Math.min(1, this.crewLeftS / 0.6);
    const r = cardCap(p, this.w.crew, XH + 22, CY, INK_RED, a, 0.94);
    p.num(NUM_S, this.crewLost, p.sign(NUM_S, '-', r, CY, INK_RED, a), CY, INK_RED, a);
    return true;
  }

  private fuel(p: HudPen, t: number): void {
    const { v, w } = this;
    const step = this.fuelStep;
    const short = step >= FUEL_SHORT;
    const ink = short ? INK_RED : step === FUEL_TIGHT ? INK_AMBER : INK_IVORY;
    const a = step > FUEL_OK ? 1 : this.fuelB.a;
    cardCap(p, step === FUEL_OUT ? w.fuelOut : step === FUEL_SHORT ? w.fuelSlow : step === FUEL_TIGHT ? w.fuelTight : w.fuel, XF, CY, step === FUEL_OK ? INK_LUME : ink, step === FUEL_OK ? 0.72 : 1);
    const x = p.num(NUM_L, Math.max(0, Math.min(100, Math.ceil(v.fuel01 * 100))), XF, NY, ink, a);
    p.sign(NUM_S, '%', x + 3, NY + 5, INK_LUME, 0.62);
    cardBar(p, XF, BY, BW, BH, v.fuel01, short ? PAUSE_COLOR.warn : PAUSE_COLOR.fuel, step > FUEL_OK ? 1 : 0.92);
    if (v.fuelNeed01 <= 0) return;
    // 全速で帰るのに要る所（一時停止と同じ青い目盛り）と、その下の小さい家
    const nx = XF + BW * Math.min(1, v.fuelNeed01);
    const k = short ? 1 + 0.16 * Math.sin(t * 7) : 1;
    p.bar(nx - 2.5, BY - 3, 5, BH + 5, 0x02060d, 0.85);
    p.bar(nx - 1.5, BY - 2, 3, BH + 3, PAUSE_COLOR.need, 1);
    p.img(this.f.home, nx, BY + BH + 6.8, PAUSE_COLOR.need, 1, 0.3 * k);
  }

  /** 殴り込み: 旗艦への命中 n/N（魚雷の本数で） */
  private flagship(p: HudPen): void {
    const { v } = this;
    p.img(this.f.star, XF + 6, CY - 1, INK_RED, 1, 0.34);
    cardCap(p, this.w.flagHp, XF + 15.5, CY, INK_LUME, 0.72);
    const lit = this.flagB.on01 > 0;
    const r = p.num(NUM_L, v.flagHits, XF, NY, lit ? INK_GOLD : INK_IVORY, this.flagB.a);
    p.num(NUM_M, v.flagOf, p.sign(NUM_M, '/', r, NY + 4, INK_LUME, 0.62), NY + 4, INK_LUME, 0.72);
    cardBar(p, XF, BY, BW, BH, v.flagHits / Math.max(1, v.flagOf), INK_GOLD, 0.95);
  }
}
