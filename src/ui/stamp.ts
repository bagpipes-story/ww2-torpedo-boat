// 命中と撃沈の印（v0.13.20）: 当たった所のすぐ上に、古い金の明朝の字「命中」→ 沈めば「撃沈」（1 本で沈んでも 2 拍）。下に相手の名、撃沈は艦の影に斜めの線と「敵」の名。大発は小さい「撃破」、殴り込みでほかの隊が沈めた護衛は小さい「撃沈」。
// 出るのは敵の艦だけ。味方の艦の沈没は別の印（ui/loss-stamp。青い「沈没」）＝v0.13.20 IP1 のユーザーの言葉「艦艇の撃沈表示が敵と味方一緒ですか？一緒であれば敵と味方わかるようにしてください」。
// 撃沈は、沈んでいく船体が見えるように命中より高く。爆発が画面の外なら、印に付いた金の矢印がその方を指す。「撃沈」の拍の回（beats）を札が読み、艦影の金の線を同じ瞬間に引く。
// 絵はみな HUD の 1 枚の絵（assets/hud-atlas-stamps）＝印のたびに字を描き直さない。場所は ui/stamp-place（海の点に付いて流れる・押す物と自艇とほかの船をよける）。
// 眩しい白は使わない（光は金の柔らかい円と、両脇の先細りの線だけ）。確保は作る時だけ（§7）。
import { GAME_WIDTH } from '../config/game-config';
import { NUM_M } from '../config/hud-atlas-config';
import { STAMP } from '../config/hud-sea-config';
import { INK_GOLD, INK_IVORY, INK_RED } from '../config/hud-ink-config';
import { TARGET_BARGE, TARGET_PT, type HudTelemetry } from '../core/hud-telemetry';
import { seaX, seaY, type SeaView } from '../core/sea-view';
import { SIL_OF } from '../assets/hud-silhouettes';
import { nameIn } from '../assets/hud-atlas-stamps';
import type { HudFrame } from '../assets/hud-atlas-build';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { clampX, clampY, stampAway, stampSpot, sunkUp, type StampSpot } from './stamp-place';

const STAMP_HIT = 0;
const STAMP_SUNK = 1;
const STAMP_KILL = 2;
/** 命中の拍から撃沈の拍まで・それぞれの長さ・消える秒 */
const BEAT_S = 0.62;
const LIFE_S = [1.5, 2.7, 1.5] as const;
const FADE_S = 0.32;
/** 同じ艦への続けた命中は、この間は跳ね直さず数だけ替える */
const REPOP_S = 0.9;
/** 両脇の線: 長さの割合の [始め, 終わり, 濃さ]。同じ始めから重ねて、先ほど薄く */
const RULE: readonly (readonly [number, number, number])[] = [[0, 1, 0.22], [0, 0.7, 0.3], [0, 0.4, 0.5]];
/** 自艇の横などに出した字が、爆発の点からこれより離れていれば矢印で指す px */
const POINT_FROM = 190;

export class Stamp implements HudDrawable {
  private readonly words: readonly HudFrame[];
  private readonly names: readonly HudFrame[];
  private readonly ships: readonly HudFrame[];
  private readonly glow: HudFrame;
  private readonly strike: HudFrame;
  private readonly arrow: HudFrame;
  private readonly foe: HudFrame;
  private kind = -1;
  private target = 0;
  private n = 0;
  private of = 0;
  private k = 1;
  private ageS = 0;
  private lifeS = 0;
  /** 海の点（世界の m）と、そこからのずれ */
  private wx = 0;
  private wy = 0;
  private readonly spot: StampSpot = { dx: 0, dy: 0, fixed: false, own: false };
  /** 命中の拍を待っている撃沈 */
  private readonly next = { on: false, target: 0, big: 1, wx: 0, wy: 0 };
  /** 夜の終わりの知らせの場所（NaN はまだ戦っている） */
  private endX = NaN;
  private endY = 0;
  private hitSeq = 0;
  private sinkSeq = 0;
  /** 「撃沈！」「撃破！」が出た回（小さい印を大きい印に譲った時も数える） */
  beats = 0;
  /** 爆発が画面の外（か、字から離れた所）にある時の、印から見た向き（ラジアン。上が 0・時計回り）。字のすぐ下なら NaN */
  private away = NaN;
  /** 画面の点（描く時の真ん中） */
  x = 0;
  y = 0;

  constructor(pen: HudPen, private readonly sea: () => SeaView | null) {
    this.words = [pen.frameOf('st-hit'), pen.frameOf('st-sunk'), pen.frameOf('st-kill')];
    this.names = Array.from({ length: TARGET_PT }, (_, i) => pen.frameOf(`st-name${i}`)); // 小さい PT は名なし
    this.ships = Array.from({ length: TARGET_PT + 1 }, (_, i) => pen.frameOf(SIL_OF[i]!));
    this.strike = pen.frameOf('strike');
    this.glow = pen.frameOf('glow');
    this.arrow = pen.frameOf('arrow');
    this.foe = pen.frameOf('st-foe');
  }

  /** 始まりの通し番号（それより前の命中は出さない） */
  begin(h: HudTelemetry | undefined): void {
    this.hitSeq = h?.hitSeq ?? 0;
    this.sinkSeq = h?.sinkSeq ?? 0;
  }

  /** 毎フレーム: 命中と撃沈の写し（任務の systems/strike-feed・殴り込みの raid-strike-feed）を見て印を出す */
  watch(h: HudTelemetry): void {
    if (h.hitSeq !== this.hitSeq) {
      this.hitSeq = h.hitSeq;
      this.hit(h);
    }
    if (h.sinkSeq === this.sinkSeq) return;
    this.sinkSeq = h.sinkSeq;
    const small = h.sinkKind === TARGET_BARGE || h.sinkKind === TARGET_PT || h.sinkBig === 0;
    // 大きい印の間は、小さい印（ほかの隊の撃沈・大発）で消さない
    if (small && this.kind >= 0 && this.k === 1 && this.ageS < this.lifeS - 0.4) {
      this.beats++;
      return;
    }
    if (!small && this.kind === STAMP_HIT && this.ageS < BEAT_S) {
      Object.assign(this.next, { on: true, target: h.sinkKind, big: h.sinkBig, wx: h.sinkX, wy: h.sinkY });
      return;
    }
    this.play(h.sinkKind === TARGET_BARGE ? STAMP_KILL : STAMP_SUNK, h.sinkKind, small ? 0.6 : 1, h.sinkX, h.sinkY);
  }

  private hit(h: HudTelemetry): void {
    if (this.kind === STAMP_SUNK && this.k === 1 && this.ageS < 1.4) return; // 撃沈の印を同じ斉射の命中で消さない
    this.n = h.hitN;
    this.of = h.hitOf;
    if (this.kind === STAMP_HIT && this.target === h.hitKind && this.ageS < REPOP_S) {
      this.lifeS = this.ageS + LIFE_S[STAMP_HIT];
      return;
    }
    this.play(STAMP_HIT, h.hitKind, 1, h.hitX, h.hitY);
  }

  private play(kind: number, target: number, k: number, wx: number, wy: number): void {
    const again = this.kind >= 0 && Math.hypot(wx - this.wx, wy - this.wy) < 220;
    this.kind = kind;
    this.target = target;
    this.k = kind === STAMP_KILL ? 1 : k;
    this.ageS = 0;
    this.lifeS = LIFE_S[kind]!;
    this.wx = wx;
    this.wy = wy;
    this.next.on = false;
    this.away = NaN;
    if (kind !== STAMP_HIT) this.beats++;
    const v = this.sea();
    if (!v) return;
    if (!Number.isNaN(this.endX)) return this.pin();
    const w = this.words[kind]!;
    const x = seaX(v, GAME_WIDTH, wx);
    const y = seaY(v, wy);
    stampSpot(v, GAME_WIDTH, x, y, (w.w / 2) * this.k, (w.h / 2) * this.k + 34, kind === STAMP_SUNK && k === 1 ? sunkUp(v, x, y) : STAMP.up, this.spot, again ? this.spot : null);
  }

  /** 殴り込みの夜の終わり: 画面の外で沈んだ旗艦の知らせを、カメラが旗艦を寄せて来る所の隣に止める（画面の中の爆発に付いた印はそのまま海と一緒に） */
  settle(x: number, y: number): void {
    if (this.kind >= 0 && !this.spot.fixed && !this.spot.own) return;
    this.endX = x;
    this.endY = y;
    this.pin();
  }
  private pin(): void {
    Object.assign(this.spot, { dx: this.endX, dy: this.endY, fixed: true, own: false });
  }

  /** 今出ている印をすぐ薄れさせる（上に別の画面が出る） */
  fade(): void {
    this.next.on = false;
    if (this.kind >= 0) this.lifeS = Math.min(this.lifeS, this.ageS + FADE_S);
  }

  get shown(): boolean { return this.kind >= 0; }
  /** 大きい印が出ている（帰る段の合図は、これが終わってから） */
  get busy(): boolean { return this.kind >= 0 && this.kind !== STAMP_KILL && this.k === 1; }
  /** 「撃沈！」の拍を待っている */
  get pending(): boolean { return this.next.on; }
  get halfW(): number { return this.kind < 0 ? 0 : (this.words[this.kind]!.w / 2) * this.k + 20; }

  /** dt は実秒 */
  tick(dt: number): void {
    if (this.kind < 0) return;
    this.ageS += dt;
    const { next } = this;
    if (next.on && this.ageS >= BEAT_S) this.play(STAMP_SUNK, next.target, next.big === 1 ? 1 : 0.6, next.wx, next.wy);
    else if (this.ageS >= this.lifeS) this.kind = -1;
    const v = this.sea();
    if (this.kind < 0 || !v) return;
    const bx = seaX(v, GAME_WIDTH, this.wx);
    const by = seaY(v, this.wy);
    const far = stampAway(GAME_WIDTH, bx, by) && Number.isNaN(this.endX);
    if (this.spot.fixed || this.spot.own) {
      this.x = this.spot.dx;
      this.y = this.spot.dy;
      if (this.spot.own) {
        this.y = clampY(v.boatY + this.spot.dy, 60);
        this.x = clampX(GAME_WIDTH, v.boatX + this.spot.dx, (this.words[this.kind]!.w / 2) * this.k, this.y + 72 * this.k);
      }
      // 爆発が画面の中（縁のすぐ内）でも、字が離れていれば指す
      this.away = Number.isNaN(this.endX) && Math.hypot(bx - this.x, by - this.y) > POINT_FROM ? Math.atan2(bx - this.x, this.y - by) : NaN;
      return;
    }
    const hw = (this.words[this.kind]!.w / 2) * this.k;
    this.y = clampY(by + this.spot.dy, 60);
    const x = clampX(GAME_WIDTH, bx + this.spot.dx, hw, this.y + 72 * this.k);
    this.x = this.ageS <= dt * 1.5 ? x : this.x + (x - this.x) * Math.min(1, dt * 18); // 限りが変わる高さをまたいでも跳ばない
    this.away = far ? Math.atan2(bx - this.x, this.y - by) : NaN; // 出ている間に爆発が画面の外へ流れた
  }

  draw(p: HudPen): void {
    if (this.kind < 0) return;
    const { kind, k, ageS: t, x } = this;
    const sunk = kind === STAMP_SUNK;
    const w = this.words[kind]!;
    const a = Math.min(1, (this.lifeS - t) / FADE_S) * Math.min(1, t / 0.05);
    const y = this.y - (1 - Math.min(1, (this.lifeS - t) / FADE_S)) * 14;
    // 判を押すように: 少し大きい所から、はやく縮んで止まる
    const inn = sunk ? 0.2 : 0.14;
    const left = Math.max(0, 1 - t / inn);
    const pop = 1 + (sunk ? 0.42 : 0.26) * left * left;
    const burst = Math.max(0, 1 - t / 0.45);
    p.imgXY(this.glow, x, y + 12 * k, (w.w * 1.25 * k) / this.glow.w, (w.h * 2 * k) / this.glow.h, 0x02060d, 0.5 * a);
    p.imgXY(this.glow, x, y, (w.w * (1.15 + 0.5 * burst) * k) / this.glow.w, (w.h * 1.4 * k) / this.glow.h, INK_GOLD, (0.1 + 0.24 * burst) * a);
    if (k === 1 && kind !== STAMP_KILL && !this.spot.own) { // 自艇の横の知らせは、線を自艇と火災の札へ伸ばさない
      const open = Math.min(1, t / 0.24);
      const half = w.w / 2 - 8;
      // 押す物の下へは伸ばさない（狭い側に両脇をそろえる。短すぎれば線は出さない）
      const room = Math.min(x - half - STAMP.left + 24, GAME_WIDTH - STAMP.lineRight - x - half);
      const len = Math.min(sunk ? 150 : 96, room) * open;
      for (let s = -1; s <= 1 && room > 40; s += 2) {
        // 字の側から先細りに消える線（題字の飾り罫）
        const x0 = x + s * half;
        for (let i = 0; i < RULE.length; i++) p.line(x0 + s * len * RULE[i]![0], y + 2, x0 + s * len * RULE[i]![1], y + 2, 2.2, INK_GOLD, RULE[i]![2] * a, 0);
      }
    }
    if (!Number.isNaN(this.away)) this.pointer(p, x, y, w, a * Math.min(1, t / 0.2), t);
    p.img(w, x, y, 0xffffff, a, pop * k);
    this.under(p, x, y, a * Math.min(1, Math.max(0, (t - 0.14) / 0.12)), t, sunk);
  }

  /** 画面の外の爆発の方を指す金の矢印（字と名の行の箱のすぐ外。脈打って外へ） */
  private pointer(p: HudPen, x: number, y: number, w: HudFrame, a: number, t: number): void {
    const { k } = this;
    const s = Math.sin(this.away);
    const c = -Math.cos(this.away);
    const hx = (w.w / 2 + 30) * k;
    const hy = (c < 0 ? w.h / 2 + 12 : 92) * k;
    const r = Math.min(hx / Math.max(1e-3, Math.abs(s)), hy / Math.max(1e-3, Math.abs(c))) + 5 * Math.sin(t * 8);
    const px = x + s * r;
    const py = y + c * r;
    const deg = (this.away * 180) / Math.PI;
    p.img(this.glow, px, py, 0x02060d, 0.55 * a, 0.7);
    p.img(this.arrow, px, py, INK_GOLD, a, 1.9 * (k < 1 ? 0.8 : 1), deg);
  }

  /** 字の下: 相手の名（命中は 何本目／沈む本数）、撃沈は艦の影に斜めの線 */
  private under(p: HudPen, x: number, y: number, a: number, t: number, sunk: boolean): void {
    if (a <= 0 || this.kind === STAMP_KILL) return;
    const { k } = this;
    const name = this.names[this.target];
    const yy = y + (sunk ? 58 : 48) * k;
    if (this.kind === STAMP_HIT) {
      const num = this.of > 1;
      const nw = num ? p.numWidth(NUM_M, this.n) + p.numWidth(NUM_M, this.of) + 24 : 0;
      const wName = name ? name.w : 0;
      let r = x - (wName + nw) / 2;
      if (name) p.img(name, r + wName / 2, yy, INK_IVORY, a);
      if (!num) return;
      r = p.num(NUM_M, this.n, r + wName + 6, yy, INK_GOLD, a);
      r = p.sign(NUM_M, '/', r, yy, INK_IVORY, a * 0.8);
      p.num(NUM_M, this.of, r, yy, INK_IVORY, a * 0.8);
      return;
    }
    const ship = this.ships[this.target] ?? this.ships[0]!;
    const kk = k < 1 ? 0.8 : 1;
    const { foe } = this;
    const gap = name ? 8 : 0;
    const nameW = name ? (foe.w + name.w - nameIn()) * kk : 0; // 「敵」と名を 1 語に（枠の両脇の空きを詰める）
    const total = ship.w * kk + gap + nameW;
    const sx = x - total / 2 + (ship.w * kk) / 2;
    p.img(ship, sx, yy, INK_RED, a, kk); // 敵の赤い艦影に金の線＝左上の札の「沈める相手」と同じ印
    if (name) {
      p.img(foe, x + total / 2 - nameW + (foe.w * kk) / 2, yy, INK_IVORY, a, kk);
      p.img(name, x + total / 2 - (name.w * kk) / 2, yy, INK_IVORY, a, kk);
    }
    const q = Math.min(1, Math.max(0, (t - 0.28) / 0.18));
    if (q >= 1) p.img(this.strike, sx, yy, INK_GOLD, a, kk);
    else if (q > 0) p.line(sx - 37 * kk, yy + 11 * kk, sx + (-37 + 74 * q) * kk, yy + (11 - 24 * q) * kk, 4.6, INK_GOLD, a);
  }
}
