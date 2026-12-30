// 艇の札の下の段（v0.13.20）: 残り＝時計（夜明け 月 → 日の出・救助 浮き輪・空襲 機）・艇の HP（火災と機関の印はこの升の中）・燃料（全速で帰るのに要る所に家の印）。
// 殴り込みは燃料の代わりに旗艦の「命中 n/N」、HP の題は隊の番号と今している事（方針の役・雷撃・離脱・操縦中）、帯の下に浮いている艇。jp_03 は HP の升に操作中の隊の 3 隻。
// 減った HP は白く残って縮む。失った乗員は、題はそのままで右端に 2.5 秒「人の印 −N」（題が替わると、下の HP の数が乗員の数に見える）。値は core/hud-view から。
import { CARD_BRIGHT_S, TILE, type CardWord } from '../config/hud-card-config';
import { NUM_L, NUM_M, NUM_S } from '../config/hud-atlas-config';
import { HP_LOW_RATIO } from '../config/hud-text-config';
import { INK_AMBER, INK_BLUE, INK_DIM, INK_GOLD, INK_IVORY, INK_LUME, INK_ORANGE, INK_RED, INK_WHITE } from '../config/hud-ink-config';
import { PAUSE_COLOR } from '../config/pause-config';
import { cardKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { CLOCK_RAID, CLOCK_RESCUE, DOING_ASSAULT, DOING_ATTACK, DOING_DECOY, DOING_FLANK, DOING_MANUAL, DOING_STEALTH, DOING_WAVE, DOING_WITHDRAW, type HudView } from '../core/hud-view';
import type { HudPen } from '../systems/hud-pen';
import { Bright, cardBar, cardCap, cardDash } from './boat-card-parts';

const { capY: CY, numY: NY, barY: BY, barW: BW, barH: BH } = TILE;
const [XC, XH, XF] = TILE.x as readonly [number, number, number];
/** 燃料の段: 十分・帰投ぎりぎり・全速では届かない・無い */
const FUEL_OK = 0;
const FUEL_TIGHT = 1;
const FUEL_SHORT = 2;
const FUEL_OUT = 3;
/** 隊が今している事 → 語 */
const DOING_WORD: readonly (readonly [number, CardWord])[] = [
  [DOING_MANUAL, 'doManual'], [DOING_ASSAULT, 'doAssault'], [DOING_STEALTH, 'doStealth'], [DOING_DECOY, 'doDecoy'], [DOING_FLANK, 'doFlank'], [DOING_WAVE, 'doWave'], [DOING_ATTACK, 'doAttack'], [DOING_WITHDRAW, 'doLeave'],
];
/** 人の印の幅と、番号の台から題まで */
const CREW_W = 13;
const BADGE_GAP = 21;

export class CardTiles {
  private readonly f: Record<'moon' | 'sun' | 'plane' | 'buoy' | 'home' | 'flame' | 'engine' | 'glow' | 'star' | 'boat' | 'badge' | 'mCrew', HudFrame>;
  private readonly w: Record<'dawn' | 'raid' | 'rescue' | 'hp' | 'hpShort' | 'fuel' | 'fuelTight' | 'fuelSlow' | 'fuelOut' | 'flagHp', HudFrame>;
  private readonly doing: (HudFrame | undefined)[] = [];
  private readonly clockB = new Bright();
  private readonly hpB = new Bright();
  private readonly fuelB = new Bright();
  private readonly flagB = new Bright();
  private hpSeen = NaN;
  private hpGhost = 0;
  private ghostHoldS = 0;
  private seatSeen = -1;
  private crewSeen = -1;
  private crewLost = 0;
  private crewLeftS = 0;

  constructor(pen: HudPen, private readonly v: HudView) {
    const f = (n: string): HudFrame => pen.frameOf(n);
    const w = (n: CardWord): HudFrame => pen.frameOf(cardKey(n));
    this.f = { moon: f('moon'), sun: f('sun'), plane: f('plane'), buoy: f('buoy'), home: f('home'), flame: f('flame'), engine: f('engine'), glow: f('glow'), star: f('star'), boat: f('boat'), badge: f('badge'), mCrew: f('mCrew') };
    this.w = { dawn: w('dawn'), raid: w('raid'), rescue: w('rescue'), hp: w('hp'), hpShort: w('hpShort'), fuel: w('fuel'), fuelTight: w('fuelTight'), fuelSlow: w('fuelSlow'), fuelOut: w('fuelOut'), flagHp: w('flagHp') };
    for (const [n, k] of DOING_WORD) this.doing[n] = w(k);
  }

  private get fuelStep(): number {
    const { v } = this;
    return v.fuel01 <= 0 ? FUEL_OUT : v.fuel01 < v.fuelNeed01 ? FUEL_SHORT : v.fuelWarn ? FUEL_TIGHT : FUEL_OK;
  }

  tick(dt: number): void {
    const { v } = this;
    if (v.seat !== this.seatSeen) { // 乗り換えた: 前の艇の HP・乗員と比べない
      this.seatSeen = v.seat;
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
    const ink = v.clockPast ? (v.clockHot ? INK_ORANGE : INK_AMBER) : late ? INK_AMBER : INK_IVORY; // 夜明けの後は日の出の色（赤は撃たれる・沈む時だけ）
    const cap = v.clockKind === CLOCK_RAID ? w.raid : v.clockKind === CLOCK_RESCUE ? w.rescue : w.dawn;
    const icon = v.clockKind === CLOCK_RAID ? f.plane : v.clockKind === CLOCK_RESCUE ? f.buoy : v.clockPast || v.clock01 > 0.8 ? f.sun : f.moon;
    const soft = v.clockHot ? INK_ORANGE : v.clockPast || v.clock01 > 0.8 ? INK_AMBER : INK_LUME;
    p.img(icon, XC + 8, CY - 1, soft, 0.95, 0.4);
    cardCap(p, cap, XC + 21, CY, soft === INK_LUME ? INK_LUME : soft, 0.72);
    const a = late || v.clockPast ? (v.clockS <= 10 && late ? 0.8 + 0.2 * Math.sin(t * 6) : 1) : this.clockB.a;
    const x = v.clockPast ? p.sign(NUM_M, '+', XC - 1, NY, ink, a) : XC;
    p.clock(NUM_L, v.clockS, x, NY, ink, a);
    cardBar(p, XC, BY, BW, BH, v.clockPast ? 1 : 1 - v.clock01, soft === INK_LUME ? PAUSE_COLOR.fuel : soft, 0.9);
  }

  /** 火災と機関の印（数の右。x は火災の真ん中）。火災は大きく脈打つ */
  private signs(p: HudPen, t: number, y: number, k: number, x = XH + TILE.signX, engine = true): void {
    const { v, f } = this;
    if (v.fire) {
      const beat = 0.5 + 0.5 * Math.sin(t * 7.5);
      p.img(f.glow, x, y, INK_ORANGE, 0.35 + 0.35 * beat, 0.62 * k);
      p.img(f.flame, x, y - 1, INK_ORANGE, 1, (0.56 + 0.05 * beat) * k);
    }
    if (v.engine && engine) p.img(f.engine, v.fire ? XH + TILE.sign2X : x, y, INK_AMBER, 1, 0.5 * k);
  }
  /** 失った乗員を出している濃さ（0 は出さない。沈んだ後は出さない） */
  private get crewA(): number {
    return this.v.hp <= 0 ? 0 : Math.max(0, Math.min(1, (this.crewLeftS - 0.25) / 0.25));
  }
  /** 題の段の右端 xr に「人の印 −N」。戻りは左端 */
  private crew(p: HudPen, xr: number, a: number): number {
    const x = xr - p.numWidth(NUM_S, this.crewLost) - p.numWidth(NUM_S, 0);
    p.num(NUM_S, this.crewLost, p.sign(NUM_S, '-', x, CY, INK_RED, a), CY, INK_RED, a);
    p.img(this.f.mCrew, x - CREW_W / 2, CY - 0.5, INK_RED, a);
    return x - CREW_W;
  }

  private hull(p: HudPen, t: number): void {
    const { v, f, w } = this;
    const r = Math.max(0, v.hp / v.hpMax);
    const low = r < HP_LOW_RATIO;
    const a = low || v.fire ? 1 : this.hpB.a;
    if (v.noBoat) { // 乗れる隊が無い
      cardCap(p, w.hp, XH, CY, INK_LUME, 0.42);
      cardDash(p, XH, NY);
      cardBar(p, XH, BY, BW, BH, 0, PAUSE_COLOR.ok, 0);
      return;
    }
    if (v.squadMax > 0) {
      // 殴り込み: 隊の番号と今している事、帯の下に浮いている艇（艇首は右）
      this.squadBadge(p, XH + 9, CY);
      const word = this.doing[v.doing];
      if (word) cardCap(p, word, XH + BADGE_GAP, CY, INK_LUME, 0.85);
      for (let i = 0; i < v.squadMax; i++) p.img(f.boat, XH + 8 + i * 20, TILE.underY, i < v.squadBoats ? INK_BLUE : INK_DIM, i < v.squadBoats ? 0.95 : 0.32, 0.42, 90);
    } else {
      const ca = this.crewA;
      // 題は替えない。狭ければ短い題（HP）
      const tight = ca > 0 && this.crew(p, XH + TILE.right, ca) < XH + w.hp.w - 5;
      cardCap(p, tight ? w.hpShort : w.hp, XH, CY, low ? INK_RED : INK_LUME, low ? 0.95 : 0.72);
    }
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
    const ca = this.crewA;
    // 失った乗員の間は、火災の印を右へ寄せて機関の印を休ませる（題の段に 3 つは入らない）
    const left = ca > 0 ? this.crew(p, XH + (v.fire ? 77 : TILE.right), ca) : Infinity;
    if (left > XH + BADGE_GAP + this.w.hpShort.w - 5) cardCap(p, this.w.hpShort, XH + BADGE_GAP, CY, INK_LUME, 0.72);
    this.signs(p, t, CY, 0.76, XH + (ca > 0 ? 86 : TILE.signX), ca === 0);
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

  private fuel(p: HudPen, t: number): void {
    const { v, w } = this;
    const step = this.fuelStep;
    const short = step >= FUEL_SHORT;
    const ink = short ? INK_RED : step === FUEL_TIGHT ? INK_AMBER : INK_IVORY;
    const a = step > FUEL_OK ? 1 : this.fuelB.a;
    cardCap(p, step === FUEL_OUT ? w.fuelOut : step === FUEL_SHORT ? w.fuelSlow : step === FUEL_TIGHT ? w.fuelTight : w.fuel, XF, CY, step === FUEL_OK ? INK_LUME : ink, step === FUEL_OK ? 0.72 : 1);
    const x = p.num(NUM_L, Math.max(0, Math.min(100, Math.ceil(v.fuel01 * 100))), XF, NY, ink, a);
    p.sign(NUM_S, '%', x + 3, NY + 5, INK_LUME, 0.62);
    cardBar(p, XF, BY, BW, BH, v.fuel01, short ? PAUSE_COLOR.warn : step === FUEL_TIGHT ? INK_AMBER : PAUSE_COLOR.fuel, step > FUEL_OK ? 1 : 0.9); // 足りている間は時計と同じ鋼の色（琥珀は「今する事」だけ）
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
