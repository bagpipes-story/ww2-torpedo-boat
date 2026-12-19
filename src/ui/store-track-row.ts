// ストアの殴り込みのタブの強化の 1 行（v0.13.1 IP3-4。ユーザーの決め U-A22・U-A23・ストアの UI の改修）: 押すと選ぶ枠（MenuButton の空の題＝押した時の明るさと選んだ枠は札と同じ）の上に、
// 題（強化の名）・2 行目（今 → 次の段の値）・段の印（持っている段は塗り・次の段は白い枠・先の段は暗い枠。段の数だけ）・右の状態（値段・持っている・未到達）。
// 静的: 物は作る時に 1 回だけ（§7）。艦級を替えた時（押した時だけ）に set で字と印を替える＝字は違う時だけ setText、印は形が替わった時だけ塗りと枠を替える。update は持たない。
import type Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import type { Rect } from '../config/store-layout-config';
import {
  STORE_RAID_ACCENT, STORE_RAID_LOCKED_ALPHA, STORE_RAID_PIPS, STORE_RAID_PIP_DX, STORE_RAID_PIP_DY, STORE_RAID_PIP_FUTURE, STORE_RAID_PIP_NEXT, STORE_RAID_PIP_PITCH, STORE_RAID_PIP_SIZE, STORE_RAID_PIP_STROKE,
  STORE_RAID_ROW_DELTA_DY, STORE_RAID_ROW_DELTA_PX, STORE_RAID_ROW_NAME_DY, STORE_RAID_ROW_NAME_PX, STORE_RAID_ROW_PAD_X, STORE_RAID_ROW_STATE_PX, STORE_RAID_ROW_STATE_W, STORE_RAID_ROW_TEXT_W,
} from '../config/store-raid-config';
import { HUD_COLOR, HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { MenuButton, fitTextEn } from './menu-ui';

/** 行の中身（言語の字と段の数） */
export interface StoreTrackView {
  readonly name: string;
  readonly delta: string;
  readonly state: string;
  readonly stateColor: string;
  /** 持っている段（0 から）・段の数・その艦級へ届いたか */
  readonly level: number;
  readonly levels: number;
  readonly open: boolean;
}

/** 段の印の形（0 は出さない） */
const PIP_HIDDEN = 0;
const PIP_OWNED = 1;
const PIP_NEXT = 2;
const PIP_FUTURE = 3;

export class StoreTrackRow {
  /** 押す枠（ヘッドレスの道具が .rect と .armed を読む） */
  readonly btn: MenuButton;
  private readonly name: Phaser.GameObjects.Text;
  private readonly delta: Phaser.GameObjects.Text;
  private readonly state: Phaser.GameObjects.Text;
  private readonly pips: Phaser.GameObjects.Rectangle[] = [];
  /** 段の印の今の形（替わった時だけ塗りと枠を替える） */
  private readonly pipCode = new Uint8Array(STORE_RAID_PIPS);
  private pipAlpha = 1;
  private stateColor = '';

  constructor(scene: Phaser.Scene, rect: Rect, slot: number, onTap: () => void) {
    this.btn = new MenuButton(scene, { ...rect, title: '', titlePx: STORE_RAID_ROW_NAME_PX, align: 'left', name: `track-${slot}` }, onTap);
    const x = rect.x + STORE_RAID_ROW_PAD_X;
    const d = DEPTH.hud + 1;
    this.name = scene.add.text(x, rect.y + STORE_RAID_ROW_NAME_DY, '', hudTextStyle(STORE_RAID_ROW_NAME_PX, HUD_COLOR_STRONG)).setOrigin(0, 0).setDepth(d);
    this.delta = scene.add.text(x, rect.y + STORE_RAID_ROW_DELTA_DY, '', hudTextStyle(STORE_RAID_ROW_DELTA_PX, HUD_COLOR)).setOrigin(0, 1).setDepth(d);
    this.state = scene.add.text(rect.x + rect.w - STORE_RAID_ROW_PAD_X, rect.y + rect.h / 2, '', hudTextStyle(STORE_RAID_ROW_STATE_PX, HUD_COLOR)).setOrigin(1, 0.5).setDepth(d);
    for (let j = 0; j < STORE_RAID_PIPS; j++) {
      const p = scene.add.rectangle(rect.x + STORE_RAID_PIP_DX + j * STORE_RAID_PIP_PITCH, rect.y + STORE_RAID_PIP_DY, STORE_RAID_PIP_SIZE, STORE_RAID_PIP_SIZE).setOrigin(0, 0).setDepth(d).setVisible(false);
      this.pips.push(p);
    }
  }

  /** 中身を替える（艦級を替えた時・選んだ時だけ）。字は違う時だけ setText（英語は幅に縮める）・印は形が替わった時だけ */
  set(v: StoreTrackView): void {
    StoreTrackRow.put(this.name, v.name, STORE_RAID_ROW_TEXT_W);
    StoreTrackRow.put(this.delta, v.delta, STORE_RAID_ROW_TEXT_W);
    StoreTrackRow.put(this.state, v.state, STORE_RAID_ROW_STATE_W);
    if (this.stateColor !== v.stateColor) {
      this.stateColor = v.stateColor;
      this.state.setColor(v.stateColor);
    }
    for (let j = 0; j < STORE_RAID_PIPS; j++) {
      const code = j >= v.levels ? PIP_HIDDEN : !v.open ? PIP_FUTURE : j < v.level ? PIP_OWNED : j === v.level ? PIP_NEXT : PIP_FUTURE;
      if (code === this.pipCode[j]) continue;
      this.pipCode[j] = code;
      const p = this.pips[j]!;
      p.setVisible(code !== PIP_HIDDEN);
      if (code === PIP_OWNED) p.setFillStyle(STORE_RAID_ACCENT, 1).setStrokeStyle(STORE_RAID_PIP_STROKE, STORE_RAID_ACCENT, 1);
      else p.setFillStyle().setStrokeStyle(STORE_RAID_PIP_STROKE, code === PIP_NEXT ? STORE_RAID_PIP_NEXT : STORE_RAID_PIP_FUTURE, 1);
    }
    const a = v.open ? 1 : STORE_RAID_LOCKED_ALPHA;
    if (a !== this.pipAlpha) {
      this.pipAlpha = a;
      for (const p of this.pips) p.setAlpha(a);
    }
  }

  setSelected(v: boolean): void {
    this.btn.setSelected(v);
  }

  destroy(): void {
    this.btn.destroy();
    this.name.destroy();
    this.delta.destroy();
    this.state.destroy();
    for (const p of this.pips) p.destroy();
    this.pips.length = 0;
  }

  /** 字が違う時だけ替える（英語は w に縮める） */
  private static put(t: Phaser.GameObjects.Text, s: string, w: number): void {
    if (t.text === s) return;
    t.setText(s);
    fitTextEn(t, w);
  }
}
