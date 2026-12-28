// コマ送りの絵のプール（v0.13.16）: 爆発・砲口の絵（assets/fire-atlas）を決まった数の Image で回す。遅れ（負の年）・向き・流れ・大きさの伸び・色を枠ごとに持つ。
// §7: 確保は constructor だけ。spawn・update は書くだけ。空いた枠から使い、尽きれば寿命の終わりに一番近い枠を使い直す。
import type Phaser from 'phaser';

export class FlipbookPool {
  readonly imgs: Phaser.GameObjects.Image[] = [];
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly sc: Float32Array;
  private readonly grow: Float32Array;
  private readonly alpha: Float32Array;
  private readonly rot: Float32Array;
  private readonly flip: Uint8Array;
  private readonly tint: Uint32Array;
  private readonly form: Uint8Array;
  private readonly at0: Uint8Array;
  /** 始まる時刻（自分の時計の秒）と、見えている枠を古い順に並べた番号 */
  private readonly born: Float64Array;
  private readonly order: Uint8Array;
  /** 絵 j にいま出ている枠の名の番号（形 × コマ。−1 は未設定） */
  private readonly shown: Int16Array;
  private readonly endS: number;
  private t = 0;
  private lit = 0;
  /** まだ濃く見えている枠を使い直した回数（測り） */
  cut = 0;

  constructor(
    scene: Phaser.Scene, readonly n: number, key: string,
    /** [形][コマ] の枠の名 */
    private readonly frames: readonly (readonly string[])[],
    /** コマの始まりの秒の表（最後が終わり。絵を作った時と同じ刻み＝寿命を変えると全体が同じ割合で伸び縮みする） */
    private readonly at: readonly number[],
    originX: number, originY: number, depth: number,
  ) {
    this.endS = at[at.length - 1]!;
    this.age = new Float32Array(n).fill(Infinity);
    this.life = new Float32Array(n).fill(1);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.sc = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.alpha = new Float32Array(n).fill(1);
    this.rot = new Float32Array(n);
    this.flip = new Uint8Array(n);
    this.tint = new Uint32Array(n).fill(0xffffff);
    this.form = new Uint8Array(n);
    this.at0 = new Uint8Array(n);
    this.born = new Float64Array(n);
    this.order = new Uint8Array(n);
    this.shown = new Int16Array(n).fill(-1);
    for (let i = 0; i < n; i++) this.imgs.push(scene.add.image(0, 0, key, frames[0]![0]).setOrigin(originX, originY).setDepth(depth).setVisible(false));
  }

  /** 1 つ始める（scale は絵の px → 世界の倍・delayS は始まるまでの秒・vx, vy は流れ m/秒・grow は 1 秒に伸びる割合）。戻りは枠の番号 */
  spawn(form: number, x: number, y: number, scale: number, rot: number, flipX: boolean, flipY: boolean, lifeS: number, delayS = 0, vx = 0, vy = 0, grow = 0, alpha = 1, tint = 0xffffff): number {
    const i = this.pick();
    this.age[i] = -delayS;
    this.life[i] = lifeS;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.sc[i] = scale;
    this.grow[i] = grow;
    this.alpha[i] = alpha;
    this.form[i] = form % this.frames.length;
    this.at0[i] = 0;
    this.born[i] = this.t + delayS;
    this.rot[i] = rot;
    this.flip[i] = (flipX ? 1 : 0) | (flipY ? 2 : 0);
    this.tint[i] = tint;
    return i;
  }

  private pick(): number {
    let best = 0;
    let most = -1;
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] === Infinity) return i;
      const u = this.age[i]! / this.life[i]!;
      if (u > most) {
        most = u;
        best = i;
      }
    }
    if (most < 0.7) this.cut++;
    return best;
  }

  /** 毎フレーム: 古い順に重ねて描く（新しい火が、冷えた煙の下に隠れない＝煙の下の黄色い火は緑に見えた） */
  update(dt: number): void {
    this.t += dt;
    let m = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.age[i] === Infinity) continue;
      const a = this.age[i]! + dt;
      this.age[i] = a;
      if (a < 0) continue;
      if (a >= this.life[i]!) {
        this.age[i] = Infinity;
        continue;
      }
      let j = m++;
      const b = this.born[i]!;
      for (; j > 0 && this.born[this.order[j - 1]!]! > b; j--) this.order[j] = this.order[j - 1]!;
      this.order[j] = i;
    }
    for (let j = 0; j < m; j++) this.show(j, this.order[j]!);
    for (let j = m; j < this.lit; j++) this.imgs[j]!.setVisible(false);
    this.lit = m;
  }

  /** 絵 j に枠 i を出す */
  private show(j: number, i: number): void {
    const img = this.imgs[j]!;
    const a = this.age[i]!;
    const u = a / this.life[i]!;
    const set = this.frames[this.form[i]!]!;
    const t = u * this.endS;
    let f = this.at0[i]!;
    while (f + 1 < set.length && t >= this.at[f + 1]!) f++;
    this.at0[i] = f;
    const k = this.form[i]! * 64 + f;
    if (k !== this.shown[j]) {
      this.shown[j] = k;
      img.setFrame(set[f]!, false, false);
    }
    const g = this.flip[i]!;
    img.setRotation(this.rot[i]!).setFlip((g & 1) !== 0, (g & 2) !== 0).setTint(this.tint[i]!);
    img.setPosition(this.x[i]! + this.vx[i]! * a, this.y[i]! + this.vy[i]! * a).setScale(this.sc[i]! * (1 + this.grow[i]! * a)).setAlpha(this.alpha[i]! * (u > 0.88 ? (1 - u) / 0.12 : 1)); // 終わりのコマの薄い煙を消し切る
    if (!img.visible) img.setVisible(true);
  }

  /** いま見えている数（測り） */
  get live(): number {
    let k = 0;
    for (let i = 0; i < this.n; i++) if (this.age[i] !== Infinity && this.age[i]! >= 0) k++;
    return k;
  }

  destroy(): void {
    for (const im of this.imgs) im.destroy();
    this.imgs.length = 0;
  }
}
