// ストアの殴り込みのタブのドックの 1 行（v0.13.1 S1。ユーザーの要望「スロットの見た目はドック風にしてください」）: 岸壁の絵（assets/dock-art の 1 枚。scenes/store-scene が 1 回置く）の上に、
// 水を張った渠（配備していない）か艦（配備した。同じ縮尺で艦首を水路へ）・塗ったドックの番号・艦の級・状態の字と、押すと選ぶ枠（MenuButton の空の題＝押した時の明るさと選んだ枠は札と同じ）。
// 静的: create で 1 回だけ作る（§7）。選んだ枠は setSelected だけ。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, artImageScale } from '../config/game-config';
import type { Rect } from '../config/store-layout-config';
import {
  DOCK_BASIN_W, DOCK_CAISSON_W, DOCK_CHANNEL_W, DOCK_CLASS_DY, DOCK_CLASS_PX, DOCK_NUMBER_COLOR, DOCK_NUMBER_DX, DOCK_NUMBER_PX, DOCK_PX_PER_M, DOCK_RIM_Y, DOCK_SHIP_GAP, DOCK_STATE_DY,
  DOCK_STATE_PX, DOCK_TEXT_DX, DOCK_TEXT_PAD_R,
} from '../config/store-dock-config';
import { HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { DOCK_BASIN_H, DOCK_WATER_KEY } from '../assets/dock-art';
import { MenuButton, fitTextEn } from './menu-ui';

/** 渠に据える艦（絵の鍵と実寸。配備していなければ null） */
export interface StoreDockShip {
  readonly key: string;
  readonly lengthM: number;
  readonly beamM: number;
}

export interface StoreDockSpec {
  readonly rect: Rect;
  /** ドックの番号（1 から） */
  readonly n: number;
  /** 艦の級（配備していなければ「未配備」） */
  readonly cls: string;
  readonly state: string;
  readonly stateColor: string;
  readonly ship: StoreDockShip | null;
  /** data の sprite_scale（艦の絵の 1 m の単位。縮尺を DOCK_PX_PER_M へ直す） */
  readonly spriteScale: number;
}

/** 渠底の左端（行の左端から: 水路と扉船の後） */
const BASIN_X = DOCK_CHANNEL_W + DOCK_CAISSON_W;

export class StoreDockRow {
  private readonly btn: MenuButton;
  private readonly objs: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, spec: StoreDockSpec, onTap: () => void) {
    const r = spec.rect;
    const cy = r.y + r.h / 2;
    if (spec.ship === null) {
      this.objs.push(scene.add.image(r.x + BASIN_X + DOCK_BASIN_W / 2, r.y + DOCK_RIM_Y + DOCK_BASIN_H / 2, DOCK_WATER_KEY).setScale(1 / RENDER_SCALE).setDepth(DEPTH.hud - 1));
    } else {
      // 艦の絵は艦首が上・1 m が sprite_scale 単位 → 1 m を DOCK_PX_PER_M に・艦首を左（水路）へ
      const len = spec.ship.lengthM * DOCK_PX_PER_M;
      const img = scene.add
        .image(r.x + BASIN_X + DOCK_SHIP_GAP + len / 2, cy, spec.ship.key)
        .setScale((artImageScale(spec.ship.key) * DOCK_PX_PER_M) / spec.spriteScale)
        .setAngle(-90)
        .setDepth(DEPTH.hud - 1);
      this.objs.push(img);
    }
    const tx = r.x + BASIN_X + DOCK_BASIN_W;
    this.objs.push(scene.add.text(tx + DOCK_NUMBER_DX, cy, String(spec.n), hudTextStyle(DOCK_NUMBER_PX, DOCK_NUMBER_COLOR)).setOrigin(0.5, 0.5).setDepth(DEPTH.hud + 1));
    const tw = r.x + r.w - DOCK_TEXT_PAD_R - (tx + DOCK_TEXT_DX);
    const cls = scene.add.text(tx + DOCK_TEXT_DX, r.y + DOCK_CLASS_DY, spec.cls, hudTextStyle(DOCK_CLASS_PX, HUD_COLOR_STRONG)).setOrigin(0, 0.5).setDepth(DEPTH.hud + 1);
    const st = scene.add.text(tx + DOCK_TEXT_DX, r.y + DOCK_STATE_DY, spec.state, hudTextStyle(DOCK_STATE_PX, spec.stateColor)).setOrigin(0, 0.5).setDepth(DEPTH.hud + 1);
    fitTextEn(cls, tw);
    fitTextEn(st, tw);
    cls.setName(`dock-${spec.n}-class`);
    st.setName(`dock-${spec.n}-state`);
    this.objs.push(cls, st);
    this.btn = new MenuButton(scene, { ...r, title: '', titlePx: DOCK_CLASS_PX, align: 'left', name: `dock-${spec.n}` }, onTap);
  }

  setSelected(v: boolean): void {
    this.btn.setSelected(v);
  }

  destroy(): void {
    this.btn.destroy();
    for (const o of this.objs) o.destroy();
    this.objs.length = 0;
  }
}
