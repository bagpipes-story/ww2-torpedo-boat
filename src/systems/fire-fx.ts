// v0.7.0 S3c（アートと音①：コードで描く絵。spec-v0700 §5.4・R10・R26）: 小艇の火災の炎と煙と、沈没の始まりの見張り。発生源の枠 FIRE_SOURCES（自艇＝jp_03 は座席の隊長艇の火災
// damage.fireLeftS > 0、被弾して沈んでいない僚艇、被弾して浮いている米PT、殴り込みの隊の艇）。枠ごとに炎 1 枚（小艇は船幅の 0.8 倍まで）と、共有の煙の玉 FIRE_PUFFS（風下へ流れて膨らむ・尽きたら一番古い玉）。
// 煙幕と見分ける（R10）: 玉は煙幕より暗い茶灰で小さい。見えない発生源（visible false・α < 0.1）は出さない。玉は持ち主の番号を持ち、持ち主が見えなくなれば 0.3 秒で消す（隠れた敵の位置を指さない＝R26）。
// §7: 確保は constructor だけ（Image・型付き配列・発生源の読み口）。update は読んで書くだけ。論理の状態には書かない（art-rules）。乱数は絵だけ（ART_SEED_FX + 1）。
// IP1b（U3）: 玉 12 → 30（1 つの火災は炎 1 ＋ 玉 11）・煙の柱 4 → 7 秒・燃えている間の火の粉（fx-bus → spark-fx）・沈没の始まりで沈没の段（systems/sink-fx: 2 次の爆発・艦の上の炎・泡）。
// v0.13.1 IP6（ユーザーの要望 2026-12-22「小破、中破、大破の3段階」）: 艦（敵の艦の隊・殴り込みの味方の艦・jp_04 の味方の輸送船）の炎と煙は systems/ship-damage-fx へ移した。ここの艦の発生源は
// 沈没の始まり（泡と油の輪・煙の柱・沈没の段）だけ。火災の枠 FIRE_SOURCES は艇（自艇・僚艇・米PT・殴り込みの隊の艇）だけが使う。
// v0.13.16（絵の作り直し）: 炎はコマ送りの絵（assets/fire-atlas。風下へなびく）・海と船体を照らす光は火の光の持ち主（systems/light-fx）の枠を火災ごとに 1 つ借りる・煙はもくもくの玉（根元は火の色 → 黒 → 灰）。沈没の油の膜と煙の柱は sink-fx へ移した
// （ここは沈没の始まりを船体の絵ごと渡すだけ）。
import type Phaser from 'phaser';
import { assignFireSlots, flameDiameterM, flameFlicker } from '../assets/fire-shape';
import { FLAME_FRAMES, SMOKE_FRAMES } from '../assets/fire-atlas';
import {
  BOAT_FIRE_GLOW_ALPHA, BOAT_FIRE_GLOW_M, BOAT_FIRE_SCALE, BOAT_SMOKE_ALPHA, BOAT_SMOKE_FAST_LIFE, BOAT_SMOKE_MIN_S, BOAT_SMOKE_R_M, BOAT_SMOKE_STEP_M, BOAT_SMOKE_STRETCH, BOAT_SMOKE_TINTS, FIRE_TEX_A, FIRE_TEX_B, FLAME_BASE_Y, FLAME_BODY_PX, FLAME_LOOP_S, FLAME_N, LIGHT_AIR_SHARE,
  SMOKE_DAY_ALPHA, SMOKE_DAY_FROM, WIND_DEG, WIND_MPS,
} from '../config/fire-art-config';
import { ART_SEED_FX, FIRE_ALLY_SHIP_BEAM_M, FIRE_HIDE_AFTER_S, FIRE_PUFF_INTERVAL_S, FIRE_PUFF_JITTER_SHARE, FIRE_PUFF_LIFE_S, FIRE_PUFFS, FIRE_SOURCES } from '../config/fx-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { PT_FATE_SUNK } from '../core/pt-state';
import { SeededRng } from '../core/rng';
import { EMBER_INTERVAL_S } from '../config/blast-art-config';
import { emitEmber } from './fx-bus';
import type { LightFx } from './light-fx';
import type { SinkFx, SinkHull } from './sink-fx';
import { SMOKE_PER_M, dayTints, smokeAlpha, smokeByDay, smokeFrame, smokeRadius } from './smoke-field';

type Img = { readonly x: number; readonly y: number; readonly visible: boolean; readonly alpha: number; readonly displayWidth: number; readonly displayHeight: number; readonly rotation: number };
type Pos = { readonly x: number; readonly y: number };

/** 世界から読む物（MissionWorld がそのまま満たす。world-art の ArtWorldView に入る） */
export interface FireWorldView {
  readonly boat: { readonly sprite: Img; readonly sinking: boolean };
  readonly damage: { readonly fireLeftS: number; readonly hp: number };
  readonly escort: { readonly sprite: Img; readonly state: { readonly boat: Pos; readonly hits: number; readonly sunk: boolean } } | null;
  readonly destroyers: { readonly ships: readonly { readonly sprite: Img; readonly state: Pos; readonly sinking: boolean; readonly flagship?: boolean }[] } | null;
  readonly pts: { readonly sprites: readonly Img[]; readonly section: { readonly boats: readonly (Pos & { readonly hp: number; readonly hitsTaken: number; readonly fate: number })[] } } | null;
  readonly landing: { readonly state: Pos & { readonly sinking: boolean } } | null;
  /** jp_03: 座席の艇がドックの屋根の下（炎は屋根より上の深さなので、入ったら消す） */
  readonly evac?: { readonly view: { readonly boats: { readonly seatUnder: boolean } } | null } | null;
}

/** 発生源の読み口（constructor で 1 回作る。read が毎フレーム欄を書き直す） */
interface Probe {
  burning: boolean;
  sink: boolean;
  visible: boolean;
  x: number;
  y: number;
  /** 艇首の向き（絵の rotation・ラジアン）と船体の長さ m（沈没の段の置く所。IP1b） */
  rot: number;
  lenM: number;
  /** 船体の絵（沈没の段が写しを沈める。v0.13.16） */
  img: Img | null;
  /** 殴り込みの旗艦（沈没の段がもっと大きい。v0.13.16） */
  flag: boolean;
  readonly beamM: number;
  readonly ship: boolean;
  read(): void;
}
const MIN_ALPHA = 0.1;
const shown = (s: Img): boolean => s.visible && s.alpha >= MIN_ALPHA;

const BOAT_SMOKE_DAY = dayTints(BOAT_SMOKE_TINTS);

export class FireFx {
  private readonly probes: Probe[] = [];
  private readonly flames: Phaser.GameObjects.Image[] = [];
  private readonly puffs: Phaser.GameObjects.Image[] = [];
  /** 火災ごとの光の枠の最初の番号（v0.13.16） */
  private readonly lightAt: number;
  private readonly active: Uint8Array;
  private readonly slotOf: Int16Array;
  private readonly probeOf = new Int16Array(FIRE_SOURCES).fill(-1);
  private readonly emitIn = new Float32Array(FIRE_SOURCES);
  private readonly emberIn = new Float32Array(FIRE_SOURCES);
  private readonly phase = new Float32Array(FIRE_SOURCES);
  private readonly prevSink: Uint8Array;
  private readonly prevVis: Uint8Array;
  private readonly owner = new Int16Array(FIRE_PUFFS).fill(-1);
  private readonly age = new Float32Array(FIRE_PUFFS).fill(Infinity);
  private readonly hidden = new Float32Array(FIRE_PUFFS);
  private readonly form = new Uint8Array(FIRE_PUFFS);
  private readonly frame = new Int8Array(FIRE_PUFFS).fill(-1);
  private readonly tint = new Int8Array(FIRE_PUFFS).fill(-1);
  private readonly scale = new Float32Array(FIRE_PUFFS);
  /** 走った向きへの伸びの倍と寿命の倍（玉ごと）・前の玉を出した所（火災ごと） */
  private readonly long = new Float32Array(FIRE_PUFFS).fill(1);
  private readonly lifeK = new Float32Array(FIRE_PUFFS).fill(1);
  private readonly lastX = new Float32Array(FIRE_SOURCES);
  private readonly lastY = new Float32Array(FIRE_SOURCES);
  private readonly px = new Float32Array(FIRE_PUFFS);
  private readonly py = new Float32Array(FIRE_PUFFS);
  private readonly vx = new Float32Array(FIRE_PUFFS);
  private readonly vy = new Float32Array(FIRE_PUFFS);
  private readonly flick = new Float32Array(2);
  private readonly rng = new SeededRng(ART_SEED_FX + 1);
  private nextPuff = 0;
  private t = 0;

  constructor(scene: Phaser.Scene, w: FireWorldView, private readonly sink: SinkFx, private readonly light: LightFx | null = null) {
    this.lightAt = light ? light.borrow(FIRE_SOURCES) : -1;
    const P = this.probes;
    const b = w.boat;
    const d = w.damage;
    const ev = w.evac;
    P.push(probe(b.sprite.displayWidth, false, (p) => set(p, d.fireLeftS > 0 && d.hp > 0, b.sinking, shown(b.sprite) && !ev?.view?.boats.seatUnder, b.sprite, b.sprite))); // 絵のある所（ドックのレールを上がる間は記録の点と違う。v0.13.17 IP1）
    const e = w.escort;
    if (e) P.push(probe(e.sprite.displayWidth, false, (p) => set(p, e.state.hits > 0 && !e.state.sunk, e.state.sunk, shown(e.sprite), e.state.boat, e.sprite)));
    if (w.destroyers) for (const s of w.destroyers.ships) P.push(probe(s.sprite.displayWidth, true, (p) => set(p, false, s.sinking, shown(s.sprite), s.state, s.sprite), s.flagship === true)); // 艦は沈没の始まりだけ（v0.13.1 IP6）
    const pts = w.pts;
    if (pts) pts.section.boats.forEach((pb, i) => P.push(probe(pts.sprites[i]!.displayWidth, false, (p) => set(p, pb.hitsTaken > 0 && pb.hp > 0 && pb.fate !== PT_FATE_SUNK, false, shown(pts.sprites[i]!), pb, pts.sprites[i]!))));
    const ld = w.landing;
    if (ld) P.push(probe(FIRE_ALLY_SHIP_BEAM_M, true, (p) => set(p, false, ld.state.sinking, true, ld.state, null)));
    const n = P.length;
    this.active = new Uint8Array(n);
    this.slotOf = new Int16Array(n).fill(-1);
    this.prevSink = new Uint8Array(n);
    this.prevVis = new Uint8Array(n);
    for (let s = 0; s < FIRE_SOURCES; s++) {
      this.flames.push(scene.add.image(0, 0, FIRE_TEX_A, FLAME_FRAMES[s % FLAME_FRAMES.length]![0]).setOrigin(0.5, FLAME_BASE_Y).setRotation((WIND_DEG * Math.PI) / 180).setDepth(FX_DEPTH.flame).setVisible(false));
      this.phase[s] = this.rng.nextRange(0, Math.PI * 2);
    }
    for (let i = 0; i < FIRE_PUFFS; i++) this.puffs.push(scene.add.image(0, 0, FIRE_TEX_B, SMOKE_FRAMES[0]![0]).setDepth(FX_DEPTH.boatSmoke).setVisible(false));
  }

  /** 毎フレーム（world-art から。船体の絵の同期の後＝このフレームの位置と見え方） */
  update(realDt: number): void {
    this.t += realDt;
    const P = this.probes;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]!;
      p.read();
      if (p.sink && !this.prevSink[i] && this.prevVis[i]) this.sink.start(p.x, p.y, p.rot, p.lenM, p.beamM, p.ship, p.img as SinkHull | null, p.flag);
      this.prevSink[i] = p.sink ? 1 : 0;
      this.prevVis[i] = p.visible ? 1 : 0;
      this.active[i] = p.burning && p.visible ? 1 : 0;
    }
    assignFireSlots(this.active, this.slotOf, this.probeOf);
    for (let s = 0; s < FIRE_SOURCES; s++) this.updateSlot(s, realDt);
    this.updatePuffs(realDt);
  }

  private updateSlot(s: number, dt: number): void {
    const f = this.flames[s]!;
    const i = this.probeOf[s]!;
    if (i < 0) {
      if (f.visible) {
        f.setVisible(false);
        this.light?.burn(this.lightAt + s, 0, 0, 1, 1, 0, 0, 1, 1, 0);
      }
      return;
    }
    const p = this.probes[i]!;
    const { x, y } = p;
    flameFlicker(this.t, this.phase[s]!, this.flick);
    const fr = Math.floor((this.t / FLAME_LOOP_S) * FLAME_N + this.phase[s]!) % FLAME_N;
    f.setFrame(FLAME_FRAMES[s % FLAME_FRAMES.length]![fr]!, false, false);
    f.setPosition(x, y).setScale(((flameDiameterM(p.beamM) * BOAT_FIRE_SCALE) / FLAME_BODY_PX) * (0.95 + 0.05 * this.flick[1]!));
    this.light?.burn(this.lightAt + s, x, y, BOAT_FIRE_GLOW_M / 2, BOAT_FIRE_GLOW_M / 2, 0, BOAT_FIRE_GLOW_ALPHA, BOAT_FIRE_GLOW_M * 0.5, BOAT_FIRE_GLOW_M * 0.5, LIGHT_AIR_SHARE);
    if (!f.visible) f.setVisible(true);
    this.emberIn[s] = this.emberIn[s]! - dt;
    if (this.emberIn[s]! <= 0) {
      this.emberIn[s] = EMBER_INTERVAL_S;
      emitEmber(x, y);
    }
    this.emitIn[s] = this.emitIn[s]! - dt;
    const mx = x - this.lastX[s]!;
    const my = y - this.lastY[s]!;
    const run = Math.sqrt(mx * mx + my * my);
    if (this.emitIn[s]! > 0 && (run < BOAT_SMOKE_STEP_M || this.emitIn[s]! > FIRE_PUFF_INTERVAL_S - BOAT_SMOKE_MIN_S)) return;
    this.emitIn[s] = FIRE_PUFF_INTERVAL_S;
    this.lastX[s] = x;
    this.lastY[s] = y;
    const k = this.nextPuff;
    this.nextPuff = (k + 1) % FIRE_PUFFS;
    const j = p.beamM * FIRE_PUFF_JITTER_SHARE;
    const sp = WIND_MPS * this.rng.nextRange(0.8, 1.2);
    const ang = ((WIND_DEG + this.rng.nextRange(-10, 10)) * Math.PI) / 180;
    this.owner[k] = i;
    this.age[k] = 0;
    this.hidden[k] = 0;
    this.form[k] = Math.floor(this.rng.next() * SMOKE_FRAMES.length);
    this.frame[k] = -1;
    this.tint[k] = -1;
    this.scale[k] = this.rng.nextRange(0.85, 1.2);
    const fast = run >= BOAT_SMOKE_STEP_M && run < 90; // 走っている（90 m より遠い飛びは火元の替わり）
    this.long[k] = fast ? Math.min(BOAT_SMOKE_STRETCH, Math.max(1, run / (1.7 * BOAT_SMOKE_R_M[0]))) : 1;
    this.lifeK[k] = fast ? BOAT_SMOKE_FAST_LIFE : 1;
    this.puffs[k]!.setRotation(fast ? Math.atan2(my, mx) + this.rng.nextRange(-0.15, 0.15) : this.rng.nextRange(-0.5, 0.5)).setFlipX(this.rng.next() < 0.5);
    this.px[k] = x + this.rng.nextRange(-j, j);
    this.py[k] = y + this.rng.nextRange(-j, j);
    this.vx[k] = Math.sin(ang) * sp;
    this.vy[k] = -Math.cos(ang) * sp;
  }

  private updatePuffs(dt: number): void {
    const day = smokeByDay();
    for (let k = 0; k < FIRE_PUFFS; k++) {
      const img = this.puffs[k]!;
      if (this.age[k] === Infinity) continue;
      this.age[k] = this.age[k]! + dt;
      const o = this.owner[k]!;
      const own = o >= 0 ? this.probes[o]! : null;
      if (own && !own.visible && !own.sink) this.hidden[k] = this.hidden[k]! + dt; // 隠れた艇の煙はすぐ消す（R26）。沈んだ艇の煙は寿命まで流れる
      const u = this.age[k]! / (FIRE_PUFF_LIFE_S * this.lifeK[k]!);
      const a = smokeAlpha(u, BOAT_SMOKE_ALPHA) * Math.max(0, 1 - this.hidden[k]! / FIRE_HIDE_AFTER_S);
      if (a <= 0) {
        this.age[k] = Infinity;
        if (img.visible) img.setVisible(false);
        continue;
      }
      this.px[k] = this.px[k]! + this.vx[k]! * dt;
      this.py[k] = this.py[k]! + this.vy[k]! * dt;
      const f = smokeFrame(day ? SMOKE_DAY_FROM + (1 - SMOKE_DAY_FROM) * u : u);
      if (f !== this.frame[k]) {
        this.frame[k] = f;
        img.setFrame(SMOKE_FRAMES[this.form[k]!]![f]!, false, false);
      }
      const c = Math.min(BOAT_SMOKE_TINTS.length - 1, Math.floor(u * 1.9 * BOAT_SMOKE_TINTS.length));
      if (c !== this.tint[k]) {
        this.tint[k] = c;
        img.setTint((day ? BOAT_SMOKE_DAY : BOAT_SMOKE_TINTS)[c]!);
      }
      const r = smokeRadius(u, BOAT_SMOKE_R_M[0], BOAT_SMOKE_R_M[1]) * this.scale[k]! * SMOKE_PER_M;
      img.setPosition(this.px[k]!, this.py[k]!).setScale(r * (1 + (this.long[k]! - 1) * (1 - u) * (1 - u)), r).setAlpha(day ? a * SMOKE_DAY_ALPHA : a); // 走る向きに伸びた玉がつながって 1 本の煙に
      if (!img.visible) img.setVisible(true);
    }
  }

  destroy(): void {
    for (const g of this.flames) g.destroy();
    for (const g of this.puffs) g.destroy();
    this.flames.length = 0;
    this.puffs.length = 0;
  }
}

function probe(beamM: number, ship: boolean, read: (p: Probe) => void, flag = false): Probe {
  const p: Probe = { burning: false, sink: false, visible: false, x: 0, y: 0, rot: 0, lenM: beamM * 4, img: null, flag, beamM, ship, read: () => read(p) };
  return p;
}

function set(p: Probe, burning: boolean, sink: boolean, visible: boolean, at: Pos, img: Img | null): void {
  p.burning = burning;
  p.sink = sink;
  p.visible = visible;
  p.x = at.x;
  p.y = at.y;
  p.img = img;
  if (img && !sink) {
    p.rot = img.rotation;
    p.lenM = img.displayHeight;
  }
}
