// 火の光の持ち主（v0.13.16）: 砲口・爆発・命中の瞬く光と、燃え続ける火（傷んだ艦・燃える艇・沈んだ所の火）の枠を 1 つにまとめて決める（まとめ方・ともり方・薄れ方・頂の上限）。
// 光の絵は 2 つ: 海の上は水の絵の描き手（systems/sea-light の addSeaLights＝本当の波頭が橙に光る。枠 LightSlots を読むだけ）、船体と艇はその絵が光を受ける（systems/hull-lights が枠を船体の絵へ渡す）。船体の絵が受けられない分だけ、ここの丸い光を重ねる（艇の上・煙幕の下。足すだけ）。
// すぐ明るくなり、ゆっくり暗くなる。近くで重なる光は足さずに塗り直す＝白く飛ばない・またたかない（ユーザーの言葉「フラッシュのような白色や輝度は落ち着かせてください」
// 「ストロボ的な白色すぎて少し眩しく感じます」）。船体の上の合計は LIGHT_AIR_CAP まで＝赤い船も青い船も色の系統が残る。
// §7: 確保は constructor だけ。乱数は使わない。論理の状態は読まない（呼ぶ側が位置を渡す）。
import type Phaser from 'phaser';
import { FRAME_GLOW } from '../assets/fire-atlas';
import { FIRE_TEX_B, GLOW_PX, LIGHT_AIR_CAP, LIGHT_AIR_SHARE, LIGHT_AIR_TINT, LIGHT_ATTACK_S, LIGHT_FIRE, LIGHT_FLICKER, LIGHT_MERGE, LIGHT_SALVO_S, LIGHT_SLOTS, LIGHT_STEADY_SLOTS } from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { LIGHT_KIND, type LightKind, type LightSlots } from './light-slots';
import { addSeaLights } from './sea-light';
import { shipLightShare } from './ship-lights';

const N = LIGHT_SLOTS + LIGHT_STEADY_SLOTS;
const TAU = Math.PI * 2;

export class LightFx implements LightSlots {
  readonly n = N;
  readonly x = new Float32Array(N);
  readonly y = new Float32Array(N);
  readonly r = new Float32Array(N);
  readonly squash = new Float32Array(N).fill(1);
  readonly dx = new Float32Array(N).fill(1);
  readonly dy = new Float32Array(N);
  readonly rgb = new Uint32Array(N);
  readonly now = new Float32Array(N);
  readonly kind = new Uint8Array(N);
  readonly u = new Float32Array(N);
  readonly hx = new Float32Array(N);
  readonly hy = new Float32Array(N);
  private readonly unlight: () => void;
  private readonly air: Phaser.GameObjects.Image[] = [];
  /** 船体の側の濃さ（海の明るさに対する割合。燃え続ける火は呼ぶ側が決める） */
  private readonly share = new Float32Array(N).fill(LIGHT_AIR_SHARE);
  private readonly age = new Float32Array(LIGHT_SLOTS).fill(Infinity);
  private readonly life = new Float32Array(LIGHT_SLOTS).fill(1);
  private readonly peak = new Float32Array(N);
  /** 塗り直した時に続きから明るくする（暗くなってから光り直さない） */
  private readonly from = new Float32Array(LIGHT_SLOTS);
  private next = 0;
  private lent = LIGHT_SLOTS;
  private dim = 1;
  private t = 0;

  constructor(scene: Phaser.Scene) {
    this.unlight = addSeaLights(scene, this);
    for (let i = 0; i < N; i++) this.air.push(scene.add.image(0, 0, FIRE_TEX_B, FRAME_GLOW).setTint(LIGHT_AIR_TINT).setDepth(FX_DEPTH.hullLight).setVisible(false));
  }

  /** 昼の海では光を弱く（world-art の夜明けの段） */
  setDim(m: number): void {
    this.dim = m;
  }

  /** 瞬く光を 1 つ（半径 m・色・頂の濃さ 0〜1・消えるまでの秒・船体の側の割合・ともり始めるまでの秒）。水の中の光（deep）はほかの光とまとめない */
  flash(x: number, y: number, radiusM: number, tint: number, peak: number, lifeS: number, kind: LightKind = LIGHT_KIND.blast, air = LIGHT_AIR_SHARE, delayS = 0): void {
    let k = -1;
    for (let i = 0; i < LIGHT_SLOTS && kind !== LIGHT_KIND.deep && delayS === 0; i++) {
      if (this.age[i] === Infinity || this.age[i]! < 0 || this.kind[i] === LIGHT_KIND.deep) continue;
      const dx = this.x[i]! - x;
      const dy = this.y[i]! - y;
      const m = this.r[i]! * LIGHT_MERGE;
      if (dx * dx + dy * dy < m * m && this.r[i]! > radiusM * 0.45) {
        k = i;
        break;
      }
    }
    if (k >= 0) {
      const now = this.level(k);
      if (now >= peak && this.r[k]! >= radiusM) return; // もっと明るい光の中（足さない）
      this.from[k] = now;
      if (this.age[k]! < LIGHT_SALVO_S) {
        // 斉射: 同時に光った砲口の真ん中へ寄せて、離れた分だけ広げる（最後の 1 門の側だけが照らない）
        const dx = this.x[k]! - x;
        const dy = this.y[k]! - y;
        this.r[k] = Math.min(radiusM * 1.6, Math.max(this.r[k]!, radiusM) + 0.5 * Math.sqrt(dx * dx + dy * dy));
        x += dx * 0.5;
        y += dy * 0.5;
      } else this.r[k] = Math.max(this.r[k]!, radiusM);
      this.peak[k] = Math.max(now, peak);
      this.life[k] = Math.max(this.life[k]!, lifeS);
    } else {
      k = this.next;
      this.next = (k + 1) % LIGHT_SLOTS;
      this.from[k] = 0;
      this.r[k] = radiusM;
      this.peak[k] = peak;
      this.life[k] = lifeS;
    }
    this.age[k] = -delayS;
    this.share[k] = air;
    this.kind[k] = kind;
    this.x[k] = this.hx[k] = x;
    this.y[k] = this.hy[k] = y;
    this.rgb[k] = tint;
    this.air[k]!.setPosition(x, y).setTint(kind === LIGHT_KIND.deep ? tint : LIGHT_AIR_TINT).setScale((1.5 * this.r[k]!) / GLOW_PX);
  }

  /** 燃え続ける火の枠を n 個借りる（作る時だけ）。戻りは最初の枠の番号（足りなければ −1＝光なし） */
  borrow(n: number): number {
    if (this.lent + n > N) return -1;
    const k = this.lent;
    this.lent += n;
    for (let i = k; i < k + n; i++) {
      this.kind[i] = LIGHT_KIND.fire;
      this.rgb[i] = LIGHT_FIRE;
    }
    return k;
  }

  /**
   * 借りた枠の火（毎フレーム呼んでよい。level 0 で消える。ゆらぎはここで付ける）: 海の光は長い半径 longM・短い半径 shortM の楕円で、長い方の向き rot（艇首の向きと同じラジアン・0＝北）、
   * 船体の光は幅 airWM × 長さ airLM の楕円を海の明るさの airShare 倍で
   */
  burn(k: number, x: number, y: number, longM: number, shortM: number, rot: number, level: number, airWM: number, airLM: number, airShare: number, tint = LIGHT_FIRE): void {
    if (k < 0) return;
    this.peak[k] = level;
    if (level <= 0) return;
    this.x[k] = this.hx[k] = x;
    this.y[k] = this.hy[k] = y;
    this.r[k] = longM;
    this.squash[k] = shortM / longM;
    this.dx[k] = Math.sin(rot);
    this.dy[k] = -Math.cos(rot);
    this.rgb[k] = tint;
    this.share[k] = airShare;
    this.air[k]!.setPosition(x, y).setRotation(rot).setScale(airWM / GLOW_PX, airLM / GLOW_PX);
  }

  /** 借りた枠の火が船体を照らす灯の点（burn の後に呼ぶ。燃えている艦の一番大きい炎） */
  lampAt(k: number, x: number, y: number): void {
    if (k < 0) return;
    this.hx[k] = x;
    this.hy[k] = y;
  }

  /** 瞬く光の今の明るさ: すぐ頂へ・2 乗でゆっくり落ちる */
  private level(i: number): number {
    const a = this.age[i]!;
    if (a < 0) return 0;
    if (a < LIGHT_ATTACK_S) return this.from[i]! + (this.peak[i]! - this.from[i]!) * (a / LIGHT_ATTACK_S);
    const u = (a - LIGHT_ATTACK_S) / this.life[i]!;
    return u >= 1 ? 0 : this.peak[i]! * (1 - u) * (1 - u);
  }

  update(dt: number): void {
    this.t += dt;
    for (let i = 0; i < LIGHT_SLOTS; i++) {
      if (this.age[i] === Infinity) continue;
      this.age[i] = this.age[i]! + dt;
      const v = this.level(i);
      if (v <= 0.004 && this.age[i]! > LIGHT_ATTACK_S) this.age[i] = Infinity; // ともる途中（一時停止の dt 0 も）は消さない
      this.now[i] = this.age[i] === Infinity ? 0 : Math.min(1, v * this.dim);
      this.u[i] = Math.min(1, Math.max(0, (this.age[i]! - LIGHT_ATTACK_S) / this.life[i]!));
    }
    for (let i = LIGHT_SLOTS; i < this.lent; i++) {
      let f = 1;
      for (let q = 0; q < LIGHT_FLICKER.length; q++) f += LIGHT_FLICKER[q]![1] * Math.sin(TAU * LIGHT_FLICKER[q]![0] * this.t + i * (1.7 + q * 2.3));
      this.now[i] = Math.min(1, this.peak[i]! * f * this.dim);
    }
  }

  /** 船体に重ねる光（毎フレームの最後に systems/hull-lights から）: lit は船体の絵が光を受けているか＝受けている分だけ重ねる玉を引く */
  drawHulls(lit: boolean): void {
    for (let i = 0; i < this.lent; i++) this.drawAir(i, lit);
  }

  /** 船体の光: 同じ所に重なった光の合計が上限を超える分だけ、みな同じ割合で弱める */
  private drawAir(i: number, lit: boolean): void {
    const g = this.air[i]!;
    let v = this.now[i]! * this.share[i]!;
    if (lit && v > 0.002) v *= 1 - shipLightShare(i);
    if (v <= 0.002) {
      if (g.visible) g.setVisible(false);
      return;
    }
    let sum = 0;
    for (let j = 0; j < this.lent; j++) {
      if (this.now[j]! <= 0) continue;
      const dx = this.x[j]! - this.x[i]!;
      const dy = this.y[j]! - this.y[i]!;
      const R = this.r[j]! * 0.75;
      const q = 1 - (dx * dx + dy * dy) / (R * R);
      if (q > 0) sum += this.now[j]! * this.share[j]! * q;
    }
    g.setAlpha(sum > LIGHT_AIR_CAP ? (v * LIGHT_AIR_CAP) / sum : v);
    if (!g.visible) g.setVisible(true);
  }

  destroy(): void {
    this.unlight();
    for (const im of this.air) im.destroy();
    this.air.length = 0;
  }
}
