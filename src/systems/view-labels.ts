// 海の上の名札（僚艇・帰投地点・礁の名など）を、「拡大」の間はふだんの大きさのまま、「全景」の間は隠す（v0.13.18）。名札は世界の大きさで描いてあるので、そのままだと拡大で 3 倍に、全景では粒になる
// （全景では端の印が物の所に立つ＝ui/edge-marker）。ふだんの引き・見張り・ピンチの範囲では何もしない（大きさは 1 のまま）。
// 自分で画面の大きさに合わせている字（VIEW_FIXED_NAME を付けた物）の大きさは触らない。確保は拡大か全景に入った時だけ（§7）。
// v0.13.20: 盤・舵輪・札の下に入った字は、その間だけ出さない（透けた所から切れ端が見える。ui/hud-cover）。濃さと見える・見えないは字の持ち主が決めるので、カメラの側の印（cameraFilter）だけを使う。
import type Phaser from 'phaser';
import { GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { KEEP } from '../config/hud-sea-config';
import { VIEW_FIXED_NAME, viewLabelScale } from '../config/view-config';
import { HUD_COVER, hudCover } from '../ui/hud-cover';

/** 掛かりを見直す間（コマ） */
const COVER_EVERY = 5;

export class ViewLabels {
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private k = 1;
  private tick = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  /** 毎フレーム: カメラの論理のズーム */
  update(zoom: number): void {
    if (++this.tick % COVER_EVERY === 0) this.cover();
    const k = viewLabelScale(zoom);
    if (k === this.k) return;
    if (this.k === 1) for (const c of this.scene.children.list) if (c.type === 'Text' && c.name !== VIEW_FIXED_NAME) this.texts.push(c as Phaser.GameObjects.Text);
    this.k = k;
    for (let i = 0; i < this.texts.length; i++) this.texts[i]!.setScale(k);
    if (k === 1) this.texts.length = 0;
  }

  private cover(): void {
    const cam = this.scene.cameras.main;
    const k = cam.zoom / RENDER_SCALE;
    const { x: ox, y: oy } = cam.worldView;
    const { list } = this.scene.children;
    for (let i = 0; i < list.length; i++) {
      const c = list[i] as Phaser.GameObjects.Text;
      if (c.type !== 'Text' || !c.visible) continue;
      const w = c.displayWidth * k;
      const h = c.displayHeight * k;
      const x = (c.x - ox) * k - w * c.originX;
      const y = (c.y - oy) * k - h * c.originY;
      const hid = (c.cameraFilter & cam.id) !== 0;
      const under = hudCover(x, y, x + w, y + h, GAME_WIDTH, KEEP.card.x1) > (hid ? HUD_COVER.show : HUD_COVER.hide);
      if (under !== hid) c.cameraFilter = under ? c.cameraFilter | cam.id : c.cameraFilter & ~cam.id;
    }
  }
}
