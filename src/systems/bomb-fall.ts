// 落ちていく爆弾の見せ方（絵だけ・世界は読まない・乱数なし）: 爆弾の Image（位置と大きさは持ち主＝空襲・夜の水上機・殴り込みの機・ブラックキャットが今のまま動かす）の描き方だけを差し替える。
// 機から離れた爆弾は大きく、海へ近づくほど小さく、右下の影が爆弾の下へ寄ってくる＝いつ着くかが分かる。着く所のそばの細い輪は、今までの輪と同じ大きさで薄く育つ（危ない広さの手がかりは同じ）。
// §7: 確保は作る時だけ。Canvas の時は差し替えない（前の輪のまま）。
import type Phaser from 'phaser';
import { BOMB_CELL, BOMB_RING_CELL, BOMB_RING_PX, BOMB_TEX, BOMB_TEX_KEY, ensureBombArt } from '../assets/bomb-art';
import { AIRCRAFT_SHADOW_OFFSET, BOMB_FALL } from '../config/aircraft-art-config';
import { TEXTURE_KEYS } from '../config/game-config';
import { BOMB_TINT } from '../config/ui-config';
import { dressImage, glTextureOf } from './quad-layer';
import type { QuadPen } from './quad-pen';

/** 1 発の落ち方を絵の動きから読む: t＝0（離れた所）〜1（海）・cos と sin＝飛ぶ向き（絵の先が上）。ok は向きが決まったか */
export class BombPath {
  t = 0;
  cos = 1;
  sin = 0;
  ok = false;
  private s0 = 0;
  private last = Infinity;
  private x = 0;
  private y = 0;

  read(x: number, y: number, scale: number): void {
    if (scale < this.last - 1e-6) {
      this.s0 = scale; // 次の 1 発（輪は落ちるほど大きくなる＝小さくなったら新しい）
      this.ok = false;
    } else {
      const dx = x - this.x;
      const dy = y - this.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 0.05) {
        this.cos = -dy / d;
        this.sin = dx / d;
        this.ok = true;
      }
    }
    this.t = Math.min(1, Math.max(0, (scale / this.s0 - 1) / (BOMB_FALL.grow - 1)));
    this.last = scale;
    this.x = x;
    this.y = y;
  }
}

const rgba = (rgb: number, a: number): number => ((Math.round(Math.min(1, Math.max(0, a)) * 255) << 24) | rgb) >>> 0;

/** 場面の中の爆弾の Image を全部見つけて、描き方を差し替える（世界の物を全部作った後に 1 回） */
export function dressBombs(scene: Phaser.Scene): number {
  const list = (scene.children.list as Phaser.GameObjects.Image[]).filter((o) => o.type === 'Image' && o.texture.key === TEXTURE_KEYS.explosionRing && o.tintTopLeft === BOMB_TINT);
  if (list.length === 0) return 0;
  ensureBombArt(scene);
  const tex = glTextureOf(scene, BOMB_TEX_KEY);
  if (tex === null) return 0;
  for (const img of list) dressImage(scene, img, drawer(tex));
  return list.length;
}

function drawer(tex: unknown): (pen: QuadPen, img: Phaser.GameObjects.Image) => void {
  const p = new BombPath();
  const [W, H] = BOMB_TEX;
  const [bx0, by0, bx1, by1] = BOMB_CELL;
  const [rx0, ry0, rx1, ry1] = BOMB_RING_CELL;
  const F = BOMB_FALL;
  return (pen, img) => {
    p.read(img.x, img.y, img.scaleX);
    const { t, cos, sin } = p;
    const R = img.displayWidth / 2;
    pen.use(tex);
    const k = (R * F.ring) / BOMB_RING_PX;
    pen.sprite(img.x, img.y, (rx1 - rx0) * k, (ry1 - ry0) * k, 1, 0, rx0 / W, ry0 / H, rx1 / W, ry1 / H, rgba(F.ringTint, img.alpha * (F.ringAlpha[0] + (F.ringAlpha[1] - F.ringAlpha[0]) * t)));
    if (!p.ok) return;
    const high = 1 - t * t; // 高さ（自由落下）
    const len = F.lengthM[1] + (F.lengthM[0] - F.lengthM[1]) * high;
    const q = len / (by1 - by0);
    pen.sprite(img.x + AIRCRAFT_SHADOW_OFFSET[0] * high, img.y + AIRCRAFT_SHADOW_OFFSET[1] * high, (bx1 - bx0) * q, len, cos, sin, bx0 / W, by0 / H, bx1 / W, by1 / H, rgba(0x02040a, img.alpha * F.shadowAlpha));
    pen.sprite(img.x, img.y, (bx1 - bx0) * q, len, cos, sin, bx0 / W, by0 / H, bx1 / W, by1 / H, rgba(F.tint, img.alpha));
  };
}
