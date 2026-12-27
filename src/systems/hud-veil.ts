// 画面の上の縁の、ごく柔らかい暗がり（世界の絵の一番上・HUD の下）: 上中央の行と左上の計器の字が、明るい航跡や照らされた海の上でも読める。HUD の物には触らない（世界の側の絵）。
// カメラの見えている四角の上の縁に毎フレーム貼る（ズームと揺れに付いて来る）四角 1 枚。濃さは画素ごとの式（systems/sea-shader の VEIL_FS＝帯に見えない・絵を読まない）。Canvas では出さない。§7: 確保しない。
import type Phaser from 'phaser';
import { GAME_HEIGHT } from '../config/game-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { HUD_VEIL_Y } from '../config/water-art-config';
import { addSeaLightLayer, seaTextures } from './sea-pen';
import { KIND_POOL } from './sea-shader';

export class HudVeil {
  private readonly layer: Phaser.GameObjects.Image | null;

  constructor(scene: Phaser.Scene) {
    const tex = seaTextures(scene);
    const cam = scene.cameras.main;
    this.layer = tex === null ? null : addSeaLightLayer(scene, FX_DEPTH.veil, tex, 'veil', (pen) => {
      const v = cam.worldView;
      const h = (HUD_VEIL_Y / GAME_HEIGHT) * v.height;
      const out = v.height * 0.03; // 揺れの分だけ外へ
      pen.kind = KIND_POOL;
      pen.row(v.x - out, v.y - out, 0, -out / h, 0, v.right + out, v.y - out, 1, -out / h, 0);
      pen.row(v.x - out, v.y + h, 0, 1, 0, v.right + out, v.y + h, 1, 1, 0);
    });
  }

  destroy(): void {
    this.layer?.destroy();
  }
}
