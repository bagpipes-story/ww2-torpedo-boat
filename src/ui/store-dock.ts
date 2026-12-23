// ストアの殴り込みのタブのドックの 1 行（v0.13.1 S1。ユーザーの要望「スロットの見た目はドック風にしてください」）: 岸壁の絵（assets/dock-art の 1 枚。scenes/store-scene が 1 回置く）の上に、
// 水を張った渠（配備していない）か艦（配備した。同じ縮尺で艦首を水路へ）・塗ったドックの番号・艦の級・状態の字と、押すと選ぶ枠（MenuButton の空の題＝押した時の明るさと選んだ枠は札と同じ）。
// 静的: create で 1 回だけ作る（§7）。選んだ枠は setSelected だけ。
// v0.13.1 IP3-4b: 照らし（setFocus＝見ている艦級の艦がいなければ薄く・いれば級の字を青く。替わる時だけ）・次の改装の影（ghost＝次の段の艦を同じ縮尺で艦首をそろえ、青く薄く艦の下へ。
// 選んでいる間だけ・1 回目の押しで点滅）・交換の後の 1 回（arrive＝配備は水路から渠へ・改装は前の段の長さから伸びる・shine＝白く光る）。tween は押した時と交換の後に 1 つずつ。
// IP3-4c: 入渠の α は照らしの α × 進み（入渠の途中に艦級を替えても艦が字と同じ薄さ）・影の点滅は影の現れを止めてから。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, artImageScale } from '../config/game-config';
import type { Rect } from '../config/store-layout-config';
import {
  DOCK_BASIN_W, DOCK_CAISSON_W, DOCK_CHANNEL_W, DOCK_CLASS_DY, DOCK_CLASS_PX, DOCK_GHOST_ALPHA, DOCK_NUMBER_COLOR, DOCK_NUMBER_DX, DOCK_NUMBER_PX, DOCK_PX_PER_M, DOCK_RIM_Y, DOCK_SHIP_GAP, DOCK_STATE_DY,
  DOCK_STATE_PX, DOCK_TEXT_DX, DOCK_TEXT_PAD_R,
} from '../config/store-dock-config';
import {
  STORE_RAID_ACCENT, STORE_RAID_ARRIVE_FROM, STORE_RAID_ARRIVE_MS, STORE_RAID_BLINK_ALPHA, STORE_RAID_BLINK_MS, STORE_RAID_DIM_SHIP_ALPHA, STORE_RAID_DIM_TEXT_ALPHA, STORE_RAID_FOCUS_TEXT, STORE_RAID_SHINE_TINT,
  STORE_RAID_TINT_MS,
} from '../config/store-raid-config';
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
  /** IP3-4b: 次の改装（未配備なら駆逐艦）の艦の影（最終段は null） */
  readonly ghost: StoreDockShip | null;
  /** data の sprite_scale（艦の絵の 1 m の単位。縮尺を DOCK_PX_PER_M へ直す） */
  readonly spriteScale: number;
}

/** 照らし（0 ふだん・1 薄く・2 級の字を青く） */
export const DOCK_FOCUS_NONE = 0;
export const DOCK_FOCUS_DIM = 1;
export const DOCK_FOCUS_ON = 2;

/** 渠底の左端（行の左端から: 水路と扉船の後） */
const BASIN_X = DOCK_CHANNEL_W + DOCK_CAISSON_W;

export class StoreDockRow {
  private readonly btn: MenuButton;
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  /** 渠の絵（艦か水）・番号・級・状態の字（照らしで薄くする）と次の改装の影 */
  private readonly art: Phaser.GameObjects.Image;
  private readonly texts: Phaser.GameObjects.Text[];
  private readonly cls: Phaser.GameObjects.Text;
  private readonly ghost: Phaser.GameObjects.Image | null = null;
  /** 艦首の x（扉船の後 DOCK_SHIP_GAP）と艦の表示の倍率（伸びる見せ方が読む） */
  private readonly bowX: number;
  private readonly shipScale: number = 1;
  private focus = DOCK_FOCUS_NONE;
  /** 配備の入渠の見え方（0 → 1。艦の α は照らしの α × これ＝入渠の途中に照らしが替わっても艦が字と同じ薄さになる。IP3-4c） */
  private readonly fade = { v: 1 };
  private ghostOn = false;
  private blink: Phaser.Tweens.Tween | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly spec: StoreDockSpec,
    onTap: () => void,
  ) {
    const r = spec.rect;
    const cy = r.y + r.h / 2;
    this.bowX = r.x + BASIN_X + DOCK_SHIP_GAP;
    // 次の改装の影（艦首をそろえて同じ縮尺・青く薄く。艦がいれば艦の下・水の渠なら水の上）
    if (spec.ghost) {
      const len = spec.ghost.lengthM * DOCK_PX_PER_M;
      const sc = (artImageScale(spec.ghost.key) * DOCK_PX_PER_M) / spec.spriteScale;
      this.ghost = scene.add.image(this.bowX + len / 2, cy, spec.ghost.key).setScale(sc).setAngle(-90).setTintFill(STORE_RAID_ACCENT).setAlpha(DOCK_GHOST_ALPHA);
      this.ghost.setDepth(spec.ship === null ? DEPTH.hud - 0.5 : DEPTH.hud - 1.5).setVisible(false);
    }
    if (spec.ship === null) {
      this.art = scene.add.image(r.x + BASIN_X + DOCK_BASIN_W / 2, r.y + DOCK_RIM_Y + DOCK_BASIN_H / 2, DOCK_WATER_KEY).setScale(1 / RENDER_SCALE).setDepth(DEPTH.hud - 1);
    } else {
      // 艦の絵は艦首が上・1 m が sprite_scale 単位 → 1 m を DOCK_PX_PER_M に・艦首を左（水路）へ
      const len = spec.ship.lengthM * DOCK_PX_PER_M;
      this.shipScale = (artImageScale(spec.ship.key) * DOCK_PX_PER_M) / spec.spriteScale;
      this.art = scene.add.image(this.bowX + len / 2, cy, spec.ship.key).setScale(this.shipScale).setAngle(-90).setDepth(DEPTH.hud - 1);
    }
    this.objs.push(this.art);
    const tx = r.x + BASIN_X + DOCK_BASIN_W;
    const num = scene.add.text(tx + DOCK_NUMBER_DX, cy, String(spec.n), hudTextStyle(DOCK_NUMBER_PX, DOCK_NUMBER_COLOR)).setOrigin(0.5, 0.5).setDepth(DEPTH.hud + 1);
    const tw = r.x + r.w - DOCK_TEXT_PAD_R - (tx + DOCK_TEXT_DX);
    const cls = scene.add.text(tx + DOCK_TEXT_DX, r.y + DOCK_CLASS_DY, spec.cls, hudTextStyle(DOCK_CLASS_PX, HUD_COLOR_STRONG)).setOrigin(0, 0.5).setDepth(DEPTH.hud + 1);
    const st = scene.add.text(tx + DOCK_TEXT_DX, r.y + DOCK_STATE_DY, spec.state, hudTextStyle(DOCK_STATE_PX, spec.stateColor)).setOrigin(0, 0.5).setDepth(DEPTH.hud + 1);
    fitTextEn(cls, tw);
    fitTextEn(st, tw);
    cls.setName(`dock-${spec.n}-class`);
    st.setName(`dock-${spec.n}-state`);
    this.cls = cls;
    this.texts = [num, cls, st];
    this.objs.push(num, cls, st);
    this.btn = new MenuButton(scene, { ...r, title: '', titlePx: DOCK_CLASS_PX, align: 'left', name: `dock-${spec.n}` }, onTap);
  }

  setSelected(v: boolean): void {
    this.btn.setSelected(v);
  }

  /** 照らし（替わる時だけ）: DIM は艦と字を薄く・ON は級の字を青く・NONE は元のまま */
  setFocus(f: number): void {
    if (f === this.focus) return;
    this.focus = f;
    const a = f === DOCK_FOCUS_DIM ? STORE_RAID_DIM_TEXT_ALPHA : 1;
    this.art.setAlpha(this.shipAlpha());
    for (const t of this.texts) t.setAlpha(a);
    this.cls.setColor(f === DOCK_FOCUS_ON ? STORE_RAID_FOCUS_TEXT : HUD_COLOR_STRONG);
  }

  /** 次の改装の影を出す・隠す（選んでいる間。替わる時だけ）。blink は 1 回目の押しの間の点滅 */
  setGhost(on: boolean, blink = false): void {
    const g = this.ghost;
    if (!g) return;
    const b = on && blink;
    if (on !== this.ghostOn) {
      this.ghostOn = on;
      g.setVisible(on);
    }
    if (b === (this.blink !== null)) return;
    if (this.blink) {
      this.blink.remove();
      this.blink = null;
      g.setAlpha(DOCK_GHOST_ALPHA);
      return;
    }
    // IP3-4c: 配備の後の影の現れ（arrive）の途中なら止めて、点滅はいつもの α から
    this.scene.tweens.killTweensOf(g);
    g.setAlpha(DOCK_GHOST_ALPHA);
    this.blink = this.scene.tweens.add({ targets: g, alpha: DOCK_GHOST_ALPHA * STORE_RAID_BLINK_ALPHA, duration: STORE_RAID_BLINK_MS, yoyo: true, repeat: -1 });
  }

  /** 交換の後に 1 回: 艦が白く光る */
  shine(): void {
    if (this.spec.ship === null) return;
    this.art.setTintFill(STORE_RAID_SHINE_TINT);
    this.scene.time.delayedCall(STORE_RAID_TINT_MS, () => this.art.clearTint());
  }

  /**
   * 配備・改装の後に 1 回: prevM が無ければ（配備）水路の方から渠へ入る・あれば（改装）前の段の長さ prevM から今の長さへ伸びる（艦首は扉船の後のまま）。白く光る
   */
  arrive(prevM: number | null): void {
    const ship = this.spec.ship;
    if (ship === null) return;
    const len = ship.lengthM * DOCK_PX_PER_M;
    const x0 = this.bowX + len / 2;
    const img = this.art;
    this.shine();
    // 次の改装の影は艦が着いてから出す
    if (this.ghost) {
      this.ghost.setAlpha(0);
      this.scene.tweens.add({ targets: this.ghost, alpha: DOCK_GHOST_ALPHA, delay: STORE_RAID_ARRIVE_MS, duration: STORE_RAID_BLINK_MS });
    }
    if (prevM === null) {
      // IP3-4c: α は照らしの α × 入渠の進み（艦の α を直に 1 へ運ぶと、途中で照らしが薄くしても艦だけ明るく残った）
      const from = x0 - STORE_RAID_ARRIVE_FROM * len;
      const fade = this.fade;
      fade.v = 0;
      img.setX(from).setAlpha(0);
      this.scene.tweens.add({ targets: fade, v: 1, duration: STORE_RAID_ARRIVE_MS, ease: 'Cubic.easeOut', onUpdate: () => img.setX(from + (x0 - from) * fade.v).setAlpha(this.shipAlpha()) });
      return;
    }
    const k = { v: prevM / ship.lengthM };
    const put = (): void => {
      img.setScale(this.shipScale * k.v).setX(this.bowX + (len * k.v) / 2);
    };
    put();
    this.scene.tweens.add({ targets: k, v: 1, duration: STORE_RAID_ARRIVE_MS, ease: 'Cubic.easeOut', onUpdate: put });
  }

  /** 艦の α（照らし × 入渠の進み） */
  private shipAlpha(): number {
    return (this.focus === DOCK_FOCUS_DIM ? STORE_RAID_DIM_SHIP_ALPHA : 1) * this.fade.v;
  }

  destroy(): void {
    this.blink?.remove();
    this.blink = null;
    this.ghost?.destroy();
    this.btn.destroy();
    for (const o of this.objs) o.destroy();
    this.objs.length = 0;
  }
}
