// 海の上の物の画面の場所を書く（v0.13.20。core/sea-view）: 任務と殴り込みの世界の場面が 1 つずつ持つ。船は絵（Image）、名札は字（Text）の位置と見える・見えないをそのまま写す＝今の画面に出ていない敵は入らない。
// 場面の物を集め直すのは 0.5 秒に 1 回（船は途中で増える）。毎フレームは覚えた物の位置を写すだけ・確保しない（配列は使い回す）。
import type Phaser from 'phaser';
import { GAME_WIDTH, RENDER_SCALE } from '../config/game-config';
import { VIEW_PANO, type CameraView } from '../config/view-config';
import { REGISTRY_KEY_SEA_VIEW, SEA_BATTERY, SEA_ENEMY, SEA_FRIEND, SEA_LABEL, createSeaView, hullHalfH, hullHalfW, pushSeaBox, seaX, seaY, type SeaView } from '../core/sea-view';
import { labelShiftX, labelShiftY, labelStateOf } from './view-labels';
import { VIEW_ENEMY_SHIP, VIEW_FRIEND_SHIP, viewKindOf } from './view-marks';

const SCAN_S = 0.5;
/** 生存者の群（assets/rescue-art）＝目的の物 */
const GROUP_KEY = 'tex-survivors';
const BOAT_KEY = 'tex-boat-';
/** 沿岸砲の砲座（assets/battery-art の batteryKeys の base） */
const BATTERY_KEY = 'tex-shore-battery-';
/** 隊の艇の箱の半分 m */
const MATE_M = 16;
type Img = Phaser.GameObjects.Image;
type Txt = Phaser.GameObjects.Text;

interface SeaWatchSource {
  /** 自艇（世界の m）と、その絵の鍵の外し方（自艇の絵は箱に入れない） */
  readonly own: { readonly x: number; readonly y: number };
  readonly view: CameraView;
  readonly lead?: { readonly on: boolean; readonly x: number; readonly y: number } | undefined;
  /** 味方の艇も「重ねない物」に入れる（僚艇・拾いに来る艇のいる任務）。後ろに続く自分の隊の艇（jp_03・殴り込み）は入れない */
  readonly boats: boolean;
  /** 後ろに続く自分の隊の艇（殴り込み）: 縁の印だけがよける */
  readonly mates?: () => readonly { readonly x: number; readonly y: number }[];
}

export class SeaWatch {
  readonly out: SeaView = createSeaView();
  private readonly ships: Img[] = [];
  private readonly kinds: number[] = [];
  private readonly labels: Txt[] = [];
  private leftS = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly src: SeaWatchSource) {
    scene.registry.set(REGISTRY_KEY_SEA_VIEW, this.out);
  }

  private scan(): void {
    this.ships.length = this.kinds.length = this.labels.length = 0;
    for (const c of this.scene.children.list) {
      if (c.type === 'Text') this.labels.push(c as Txt);
      else if (c.type === 'Image') {
        const key = (c as Img).texture.key;
        const k = key.startsWith(GROUP_KEY) ? SEA_FRIEND : key.startsWith(BATTERY_KEY) ? SEA_BATTERY : kindOf(viewKindOf(key));
        if (k === 0 || (!this.src.boats && key.startsWith(BOAT_KEY))) continue;
        this.ships.push(c as Img);
        this.kinds.push(k);
      }
    }
  }

  /** 毎フレーム（実秒。世界の絵とカメラを動かした後） */
  update(dt: number, spotSeq: number): void {
    this.leftS -= dt;
    if (this.leftS <= 0) {
      this.leftS = SCAN_S;
      this.scan();
    }
    const v = this.out;
    v.spotSeq = spotSeq;
    const cam = this.scene.cameras.main;
    const W = GAME_WIDTH;
    v.camX = cam.midPoint.x;
    v.camY = cam.midPoint.y;
    v.zoom = cam.zoom / RENDER_SCALE;
    const { own, view, lead } = this.src;
    v.boatX = seaX(v, W, own.x);
    v.boatY = seaY(v, own.y);
    v.pano = view.mode === VIEW_PANO;
    v.leadOn = lead !== undefined && lead.on;
    if (v.leadOn) {
      v.leadX = seaX(v, W, lead!.x);
      v.leadY = seaY(v, lead!.y);
    }
    v.n = 0;
    const z = v.zoom;
    for (let i = 0; i < this.ships.length; i++) {
      const s = this.ships[i]!;
      if (!s.active || !s.visible || s.alpha < 0.15) continue;
      if (Math.abs(s.x - own.x) + Math.abs(s.y - own.y) < 6) continue; // 自艇
      this.push(this.kinds[i]!, s.x, s.y, hullHalfW(s.displayHeight * z, s.displayWidth * z * 0.6, s.rotation), hullHalfH(s.displayHeight * z, s.displayWidth * z * 0.6, s.rotation));
    }
    const mates = this.src.mates?.();
    for (let i = 0; mates && i < mates.length; i++) this.push(SEA_LABEL, mates[i]!.x, mates[i]!.y, MATE_M * z, MATE_M * z);
    for (let i = 0; i < this.labels.length; i++) {
      const s = this.labels[i]!;
      if (!s.active || !s.visible || s.alpha < 0.15 || s.width === 0 || (labelStateOf(s)?.f ?? 1) < 0.15) continue; // 盤の下で消えている字はよけない
      this.push(SEA_LABEL, s.x + (0.5 - s.originX) * s.displayWidth + labelShiftX(s, z), s.y + (0.5 - s.originY) * s.displayHeight + labelShiftY(s), (s.displayWidth * z) / 2, (s.displayHeight * z) / 2);
    }
  }

  /** 画面の内に掛かる物だけ */
  private push(kind: number, wx: number, wy: number, hw: number, hh: number): void {
    const x = seaX(this.out, GAME_WIDTH, wx);
    const y = seaY(this.out, wy);
    if (x + hw < -20 || x - hw > GAME_WIDTH + 20 || y + hh < -20 || y - hh > 740) return;
    pushSeaBox(this.out, kind, x, y, hw, hh);
  }

  destroy(): void {
    this.scene.registry.remove(REGISTRY_KEY_SEA_VIEW);
    this.ships.length = this.kinds.length = this.labels.length = 0;
  }
}
const kindOf = (k: number): number => (k === VIEW_ENEMY_SHIP ? SEA_ENEMY : k === VIEW_FRIEND_SHIP ? SEA_FRIEND : 0);
/** 場面の SeaView（まだ無ければ null） */
export const seaViewOf = (scene: Phaser.Scene): SeaView | null => (scene.registry.get(REGISTRY_KEY_SEA_VIEW) as SeaView | undefined) ?? null;
