// 「暗い岸を背に」の黒い尾根の影（v0.13.17。us_06 の南の岸だけ）の持ち主: 陸の絵の上に、尾根の形の暗がり 1 枚（assets/land-art の landDarkKey。4 m に 1 画素）を重ねる。
// 夜明けが進むと、海の側の陰（systems/backdrop-fx）が要らなくなるのと一緒に薄れ、日の当たる林だけが残る（絵へ焼き込むと昼も黒いまま残った）。塗りは前の版の岸の帯と同じ奥行き。確保は置く時だけ。
import type Phaser from 'phaser';
import { landDarkKey, type LandSet } from '../assets/land-art';
import { darkTile } from '../assets/land-dark-shore';
import { landQuads, type LandQuad } from '../assets/land-quads';
import { smooth } from '../assets/land-noise';
import { DARK_SHORE_DAWN, DARK_SHORE_DEPTH } from '../config/land-dark-shore-config';
import { cornerAlpha } from './canvas-tint';

export class LandDark {
  private readonly parts: { readonly img: Phaser.GameObjects.Image; readonly q: LandQuad }[] = [];
  private readonly wait: LandSet[];
  private a = 1;

  constructor(private readonly scene: Phaser.Scene, sets: readonly LandSet[], private readonly flat: boolean) {
    this.wait = sets.filter((s) => s.shore.dark);
  }
  /** 絵ができた岸から置く（できるまでは塗りの暗さだけ） */
  grow(): void {
    for (let i = this.wait.length - 1; i >= 0; i--) {
      const { shore } = this.wait[i]!, key = landDarkKey(shore);
      if (!this.scene.textures.exists(key)) continue;
      this.wait.splice(i, 1);
      const tex = this.scene.textures.get(key);
      for (const q of landQuads(shore, darkTile(shore), 0, this.flat)) {
        const name = `f${q.fx}.${q.fy}.${q.fw}.${q.fh}`;
        if (!tex.has(name)) tex.add(name, 0, q.fx, q.fy, q.fw, q.fh);
        this.parts.push({ img: this.scene.add.image(q.x, q.y, key, name).setOrigin(0, 0).setDisplaySize(q.w, q.h).setDepth(DARK_SHORE_DEPTH), q });
      }
      this.apply();
    }
  }
  /** 夜明けの進み f（0 夜 〜 1 朝） */
  step(f: number): void {
    this.a = 1 - smooth(DARK_SHORE_DAWN[0], DARK_SHORE_DAWN[1], f);
    this.apply();
  }
  private apply(): void {
    for (const { img, q } of this.parts) { cornerAlpha(img, this.flat, q.a[0] * this.a, q.a[1] * this.a, q.a[2] * this.a, q.a[3] * this.a); img.setVisible(this.a > 0); }
  }
  destroy(): void {
    for (const { img } of this.parts) img.destroy();
    this.parts.length = 0;
  }
}
