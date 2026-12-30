// 左上の帯（v0.13.20）: 夜明けまでの時計（月 → 日の輪）・艇の HP・燃料（帰れる目盛りに家の印）・火災と機関の印。殴り込みは燃料の代わりに隊の艇と旗艦の「命中 n/N」。
// 変わらない間は沈めておき、減った時だけ 2.5 秒明るい（減った分は白く残って縮む）。数字は 1 枚の絵の字＝Text を描き直さない。値は core/hud-view から。
import { STRIP } from '../config/hud-dial-config';
import { NUM_L, NUM_M } from '../config/hud-atlas-config';
import { HP_LOW_RATIO } from '../config/hud-text-config';
import { INK_AMBER, INK_BLUE, INK_DIM, INK_GOLD, INK_GREEN, INK_IVORY, INK_LUME, INK_ORANGE, INK_RED, INK_WHITE } from '../config/hud-ink-config';
import { wordKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { CLOCK_RAID, CLOCK_RESCUE, type HudView } from '../core/hud-view';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';

const CAP_Y = 29;
const NUM_Y = 51;
const BAR_Y = 69;
const BRIGHT_S = 2.5;
const [X_CLOCK, X_HP, X_FUEL] = [72, 164, 262];
const BAR_W = 78;

export class BoatStrip implements HudDrawable {
  private readonly f: Record<'plate' | 'moon' | 'sun' | 'plane' | 'buoy' | 'home' | 'flame' | 'engine' | 'glow' | 'star' | 'boat', HudFrame>;
  private readonly w: Record<'dawn' | 'raid' | 'rescue' | 'hp' | 'fuel' | 'crew' | 'heat' | 'flagHp', HudFrame>;
  t = 0;
  private hpSeen = NaN;
  private hpGhost = 0;
  private hpBright = 0;
  private fuelBright = 0;
  private fuelStep = -1;
  private crewSeen = -1;
  private crewLost = 0;
  private crewLeftS = 0;
  private flagSeen = 0;
  private flagBright = 0;

  constructor(pen: HudPen, private readonly v: HudView) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    const w = (n: string): HudFrame => pen.frameOf(wordKey(n));
    this.f = { plate: f('plate'), moon: f('moon'), sun: f('sun'), plane: f('plane'), buoy: f('buoy'), home: f('home'), flame: f('flame'), engine: f('engine'), glow: f('glow'), star: f('star'), boat: f('boat') };
    this.w = { dawn: w('dawn'), raid: w('raid'), rescue: w('rescue'), hp: w('hp'), fuel: w('fuel'), crew: w('crew'), heat: w('heat'), flagHp: w('flagHp') };
  }

  /** 帯の右端（端の印が避ける） */
  get right(): number {
    return STRIP.x + this.width;
  }
  private get width(): number {
    return this.v.flagOf > 0 ? 470 : Number.isNaN(this.v.heat01) ? STRIP.w : STRIP.w + 92;
  }

  tick(dtS: number): void {
    const { v } = this;
    if (Number.isNaN(this.hpSeen) || v.hp > this.hpSeen) this.hpGhost = v.hp;
    else if (v.hp < this.hpSeen) this.hpBright = BRIGHT_S;
    this.hpSeen = v.hp;
    this.hpBright = Math.max(0, this.hpBright - dtS);
    if (this.hpBright < BRIGHT_S - 0.5) this.hpGhost = Math.max(v.hp, this.hpGhost - v.hpMax * 0.7 * dtS);
    const step = v.fuel01 < v.fuelNeed01 ? 2 : v.fuel01 < 0.25 ? 1 : 0;
    if (step > this.fuelStep) this.fuelBright = this.fuelStep < 0 ? 0 : BRIGHT_S;
    this.fuelStep = step;
    this.fuelBright = Math.max(0, this.fuelBright - dtS);
    if (this.crewSeen >= 0 && v.crew < this.crewSeen) {
      this.crewLost = (this.crewLeftS > 0 ? this.crewLost : 0) + this.crewSeen - v.crew;
      this.crewLeftS = BRIGHT_S;
    }
    this.crewSeen = v.crew;
    this.crewLeftS = Math.max(0, this.crewLeftS - dtS);
    if (v.flagHits !== this.flagSeen) this.flagBright = BRIGHT_S;
    this.flagSeen = v.flagHits;
    this.flagBright = Math.max(0, this.flagBright - dtS);
  }

  draw(p: HudPen): void {
    const { v } = this;
    p.plate(this.f.plate, STRIP.x, STRIP.y, this.width, STRIP.h, INK_WHITE, 0.86);
    p.bar(X_HP - 14, STRIP.y + 11, 1, STRIP.h - 22, 0x5d7f9e, 0.5);
    p.bar(X_FUEL - 12, STRIP.y + 11, 1, STRIP.h - 22, 0x5d7f9e, 0.5);
    this.clock(p);
    this.hull(p);
    if (v.hasFuel) this.fuel(p);
    else this.squad(p);
    if (!Number.isNaN(v.heat01)) this.heat(p);
    this.signs(p);
  }

  private clock(p: HudPen): void {
    const { v } = this;
    const ink = v.clockHot ? INK_RED : v.clockPast ? INK_AMBER : v.clockS <= 30 ? INK_AMBER : INK_IVORY;
    const cap = v.clockKind === CLOCK_RAID ? this.w.raid : v.clockKind === CLOCK_RESCUE ? this.w.rescue : this.w.dawn;
    const icon = v.clockKind === CLOCK_RAID ? this.f.plane : v.clockKind === CLOCK_RESCUE ? this.f.buoy : v.clockPast || v.clock01 > 0.8 ? this.f.sun : this.f.moon;
    p.arc(47, 49, 18, 3.2, 0, 360, 0x02060d, 0.8);
    p.arc(47, 49, 18, 3, 0, 360 * (v.clockPast ? 1 : 1 - v.clock01), v.clockHot ? INK_RED : v.clock01 > 0.8 ? INK_AMBER : INK_LUME, 0.9);
    p.img(icon, 47, 49, v.clockHot ? INK_RED : v.clock01 > 0.8 ? INK_AMBER : INK_LUME, 1, 0.44);
    p.img(cap, X_CLOCK + cap.w / 2 - 4, CAP_Y, INK_LUME, 0.72);
    const x = v.clockPast ? p.sign(NUM_L, '+', X_CLOCK - 3, NUM_Y, ink) - 3 : X_CLOCK;
    p.clock(NUM_L, v.clockS, x, NUM_Y, ink);
  }

  private hull(p: HudPen): void {
    const { v } = this;
    const r = Math.max(0, v.hp / v.hpMax);
    const low = r < HP_LOW_RATIO;
    const lit = this.hpBright > 0 || low || v.fire;
    p.img(this.w.hp, X_HP + this.w.hp.w / 2 - 4, CAP_Y, INK_LUME, 0.72);
    p.num(NUM_L, Math.ceil(v.hp), X_HP, NUM_Y, low ? INK_RED : this.hpBright > 0 ? INK_WHITE : INK_IVORY, lit ? 1 : 0.86);
    this.gauge(p, X_HP, r, low ? INK_RED : r < 0.6 ? INK_AMBER : INK_GREEN, lit ? 1 : 0.8, this.hpGhost / v.hpMax);
  }

  private gauge(p: HudPen, x: number, f01: number, ink: number, a: number, ghost01 = 0): void {
    p.bar(x - 1, BAR_Y - 1, BAR_W + 2, 8, 0x02060d, 0.85);
    p.bar(x, BAR_Y, BAR_W, 6, 0x20364c, 0.9);
    if (ghost01 > f01) p.bar(x, BAR_Y, BAR_W * ghost01, 6, INK_WHITE, 0.9);
    p.bar(x, BAR_Y, BAR_W * f01, 6, ink, a);
  }

  private fuel(p: HudPen): void {
    const { v } = this;
    const short = v.fuel01 < v.fuelNeed01;
    const lit = this.fuelBright > 0 || v.fuelWarn || short;
    const ink = short ? INK_RED : v.fuelWarn ? INK_AMBER : INK_IVORY;
    p.img(this.w.fuel, X_FUEL + this.w.fuel.w / 2 - 4, CAP_Y, INK_LUME, 0.72);
    const x = p.num(NUM_L, Math.ceil(v.fuel01 * 100), X_FUEL, NUM_Y, ink, lit ? 1 : 0.86);
    p.sign(NUM_M, '%', x + 1, NUM_Y + 3, INK_LUME, 0.7);
    this.gauge(p, X_FUEL, Math.min(1, v.fuel01), short ? INK_RED : INK_AMBER, lit ? 1 : 0.8);
    if (v.fuelNeed01 > 0) {
      // 全速で帰るのに要る所: 青い線と家
      const nx = X_FUEL + BAR_W * Math.min(1, v.fuelNeed01);
      p.bar(nx - 1.2, BAR_Y - 3, 2.6, 12, INK_BLUE, 1);
      p.img(this.f.home, nx, BAR_Y - 9, INK_BLUE, 1, short ? 0.34 + 0.05 * Math.sin(this.t * 7) : 0.29);
    }
  }

  /** 殴り込み: 乗っている隊の番号と艇、旗艦の命中 */
  private squad(p: HudPen): void {
    const { v } = this;
    for (let i = 0; i < v.squadMax; i++) p.img(this.f.boat, X_FUEL + 12 + i * 24, 50, i < v.squadBoats ? INK_BLUE : INK_DIM, i < v.squadBoats ? 1 : 0.3, 0.6);
    const x = X_FUEL + 92;
    p.bar(x - 12, STRIP.y + 11, 1, STRIP.h - 22, 0x5d7f9e, 0.5);
    p.img(this.w.flagHp, x + this.w.flagHp.w / 2 + 14, CAP_Y, INK_LUME, 0.72);
    p.img(this.f.star, x + 6, CAP_Y - 1, INK_RED, 1, 0.34);
    const ink = this.flagBright > 0 ? INK_GOLD : INK_IVORY;
    let r = p.num(NUM_L, v.flagHits, x, NUM_Y, ink);
    r = p.sign(NUM_M, '/', r, NUM_Y + 2, INK_LUME, 0.7);
    p.num(NUM_M, v.flagOf, r, NUM_Y + 3, INK_LUME, 0.8);
    this.gauge(p, x, Math.min(1, v.flagHits / v.flagOf), INK_GOLD, 1);
  }

  private heat(p: HudPen): void {
    const { v } = this;
    const x = X_FUEL + 98;
    const ink = v.heatStage >= 2 ? INK_RED : v.heatStage === 1 ? INK_ORANGE : INK_LUME;
    p.bar(x - 12, STRIP.y + 11, 1, STRIP.h - 22, 0x5d7f9e, 0.5);
    p.img(this.w.heat, x + this.w.heat.w / 2 - 4, CAP_Y, INK_LUME, 0.72);
    p.img(this.f.engine, x + 14, NUM_Y, ink, 1, 0.52 + (v.heatStage >= 2 ? 0.05 * Math.sin(this.t * 8) : 0));
    this.gauge(p, x, Math.min(1, v.heat01), ink, 1);
  }

  /** 帯の右: 火災・機関の故障・失った乗員 */
  private signs(p: HudPen): void {
    const { v } = this;
    let x = this.right + 26;
    const y = 49;
    if (v.fire) {
      const beat = 0.5 + 0.5 * Math.sin(this.t * 7.5);
      p.img(this.f.glow, x, y, INK_ORANGE, 0.4 + 0.35 * beat, 0.9);
      p.img(this.f.flame, x, y, INK_ORANGE, 1, 0.8);
      x += 44;
    }
    if (v.engine) {
      p.img(this.f.engine, x, y, INK_AMBER, 1, 0.72);
      x += 42;
    }
    if (this.crewLeftS > 0) {
      const a = Math.min(1, this.crewLeftS / 0.6);
      p.img(this.w.crew, x + 4, y, INK_RED, a);
      const r = p.sign(NUM_M, '-', x + 24, y, INK_RED, a);
      p.num(NUM_M, this.crewLost, r, y, INK_RED, a);
    }
  }
}
