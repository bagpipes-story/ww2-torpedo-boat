// ストアの殴り込みのタブの絵 1 枚（v0.13.8）: 絵の列（assets/store-art-queue）が描き終わるまで見えない Image。見せる／隠す・濃さは描き終わりと別に覚える＝入渠や点滅は絵がまだでも同じ動きをし、
// 作り直し（交換・タブ）の後は同じコマで濃いまま出る（初めて描いた時だけ薄くから）。鍵を替えられる（ドックの影・強化の印・札の地）。
import type Phaser from 'phaser';
import type { StoreArtPiece, StoreArtQueue } from '../assets/store-art-queue';
import { STAGE_MS } from '../config/store-stage-config';

/** 描いていない間の仮の絵（見えない） */
const BLANK = '__DEFAULT';

export class StorePic {
  readonly img: Phaser.GameObjects.Image;
  private key = '';
  private have = false;
  private on = true;
  private dead = false;
  private a = 1;
  /** 現れ方の進み（0 → 1。画面の濃さは a × これ） */
  readonly fade = { v: 1 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: StoreArtQueue,
    x: number,
    y: number,
    depth: number,
  ) {
    this.img = scene.add.image(x, y, BLANK).setDepth(depth).setVisible(false);
  }

  /** この絵を出す（描けたら put で大きさと色を決める）。同じ鍵なら何もしない。now ＝ 列の残りより先に描く */
  set(p: StoreArtPiece, put: (img: Phaser.GameObjects.Image) => void, now = false): this {
    if (p.key === this.key) return this;
    this.key = p.key;
    this.have = false;
    this.img.setVisible(false);
    const done = this.scene.textures.exists(p.key); // 前に頼んだ時の仕事を持つ札でも、描けた絵は描き直さない
    this.art.want(done ? { key: p.key, jobs: [] } : p, (fresh) => {
      if (this.dead || this.key !== p.key) return; // 待つ間に別の絵へ替わった
      this.have = true;
      put(this.img.setTexture(p.key));
      this.img.setVisible(this.on);
      if (!fresh || !this.on) return;
      this.fade.v = 0;
      this.apply();
      this.scene.tweens.add({ targets: this.fade, v: 1, duration: STAGE_MS.fadeIn, onUpdate: () => this.apply() });
    }, now);
    return this;
  }
  show(v: boolean): this {
    this.on = v;
    this.img.setVisible(v && this.have);
    return this;
  }
  get shown(): boolean {
    return this.on;
  }
  /** 絵が描けている */
  get ready(): boolean {
    return this.have;
  }
  alpha(a: number): this {
    this.a = a;
    this.apply();
    return this;
  }
  /** 濃さを今の進みで置き直す（進みを自分の tween で運ぶ時の onUpdate） */
  apply(): void {
    this.img.setAlpha(this.a * this.fade.v);
  }
  destroy(): void {
    this.dead = true;
    this.scene.tweens.killTweensOf(this.fade);
    this.scene.tweens.killTweensOf(this.img);
    this.img.destroy();
  }
}
