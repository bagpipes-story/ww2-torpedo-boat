// 飛ぶ機の見せ方（絵だけ・世界は 1 ビットも読まない・乱数なし）: 任務と殴り込みの機の絵（凍結の air-strike-flight・patrol-air・enemy-seaplane・friendly-fire・world-arms の残骸・raid-air-view・raid-cat-view が作る Image）に
// 艦と同じ光の描画を付け、海の上へ柔らかい影を 1 枚ずつ添える（右下＝月の反対。高さが分かる）。世界の物を全部作った後に場面から 1 回だけ集め、毎フレームは位置・向き・濃さを写すだけ（確保なし）。
import type Phaser from 'phaser';
import { aircraftShadowKey } from '../assets/aircraft-art';
import { AIRCRAFT_SHADOW_ALPHA, AIRCRAFT_SHADOW_OFFSET, AIRCRAFT_SHADOW_SCALE } from '../config/aircraft-art-config';
import { BLACK_CAT_TEX } from '../config/ally-tier-art-config';
import { ARMS_WRECK_SCALE_TO } from '../config/arms-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { dressBombs } from './bomb-fall';
import { SHIP_LIGHT } from './ship-lights';

const KEYS: readonly string[] = [TEXTURE_KEYS.aircraft, TEXTURE_KEYS.enemyAircraft, BLACK_CAT_TEX];
/** 影は航跡と魚雷の上・艦の下（艦の上は飛んでも艦の絵を暗くしない） */
const SHADOW_DEPTH = DEPTH.torpedo + 0.5;

export class AircraftFx {
  private readonly planes: Phaser.GameObjects.Image[] = [];
  private readonly shadows: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene) {
    for (const o of scene.children.list) {
      const img = o as Phaser.GameObjects.Image;
      if (img.type === 'Image' && KEYS.includes(img.texture.key)) this.planes.push(img);
    }
    for (const img of this.planes) {
      img.setPipeline(SHIP_LIGHT);
      this.shadows.push(scene.add.image(0, 0, aircraftShadowKey(img.texture.key)).setDepth(SHADOW_DEPTH).setVisible(false));
    }
    dressBombs(scene); // 落ちていく爆弾も同じ所で（持ち主は機と同じ＝凍結の空襲・水上機も）
  }

  /** 毎フレーム（機を動かした後） */
  update(): void {
    for (let i = 0; i < this.planes.length; i++) {
      const p = this.planes[i]!;
      const s = this.shadows[i]!;
      const show = p.visible && p.alpha > 0;
      if (s.visible !== show) s.setVisible(show);
      if (!show) continue;
      const high = p.texture.key === TEXTURE_KEYS.enemyAircraft ? Math.min(1, Math.max(0, (p.scaleX * RENDER_SCALE - ARMS_WRECK_SCALE_TO) / (1 - ARMS_WRECK_SCALE_TO))) : 1; // 落ちる機（小さくなる）は、海に近づくほど影と重なる
      // 影の絵は鍵の絵の半分の細かさ
      s.setPosition(p.x + AIRCRAFT_SHADOW_OFFSET[0] * high, p.y + AIRCRAFT_SHADOW_OFFSET[1] * high).setRotation(p.rotation).setAlpha(p.alpha * AIRCRAFT_SHADOW_ALPHA).setScale(p.scaleX * 2 * AIRCRAFT_SHADOW_SCALE, p.scaleY * 2 * AIRCRAFT_SHADOW_SCALE);
    }
  }

  destroy(): void {
    for (const s of this.shadows) s.destroy();
    this.planes.length = this.shadows.length = 0;
  }
}
