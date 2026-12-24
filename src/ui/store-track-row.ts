// ストアの殴り込みのタブの強化の 1 本（v0.13.1 IP3-4。ユーザーの決め U-A22・U-A23。v0.13.8 で主ボタンの左の帯に作り直した）: 押すと選ぶ枠（MenuButton の空の題）の上に、強化の印（効きの形ごとの絵
// assets/store-upgrade-paint）・名・今 → 次の段の値・右に値段（今の点で交換できるなら琥珀の点・みな持っていれば金の「最大」）と段の印（持っている段は塗り・次の段は明るい枠・先の段は暗い枠）。
// 物は作る時に 1 回だけ（§7）。艦級を替えた時（押した時だけ）に set で字と絵と印を替える＝字は違う時だけ・印は形が替わった時だけ。
// 交換の後の 1 回だけ帯が光って持った段の印が跳ねる（celebrate）・1 回目の押しの間は次の段の印が点滅する（preview）。tween は 1 つずつ・update なし。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { PATH_MARK, markRef } from '../assets/store-path-paint';
import { UPGRADE_ART_W, ensureUpgrade } from '../assets/store-upgrade-paint';
import { DEPTH } from '../config/game-config';
import { PORT_BAR as P, portBarRect, portWide } from '../config/store-port-config';
import {
  PORT_COL, STORE_RAID_BLINK_ALPHA, STORE_RAID_BLINK_MS, STORE_RAID_FLASH_ALPHA, STORE_RAID_FLASH_MS, STORE_RAID_PIPS, STORE_RAID_PIP_STROKE, STORE_RAID_POP_MS, STORE_RAID_POP_SCALE, STORE_SKIN_BAR,
} from '../config/store-raid-config';
import { STAGE_AMBER, STAGE_BLUE, STAGE_COL, STAGE_GOLD, type StageRect } from '../config/store-stage-config';
import { MenuButton } from './menu-ui';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';
import type { StoreTrackView } from './store-raid-parts';

/** 段の印の形（0 は出さない） */
const PIP_HIDDEN = 0;
const PIP_OWNED = 1;
const PIP_NEXT = 2;
const PIP_FUTURE = 3;
const PIP_MAX = 4;
/** 印の絵の箱の床（高さ 400 の 340）と、帯の中の床の y */
const FLOOR_K = 340 / 400;
const DOT_GAP = 12;
const EMBLEM = { w: [96, 138], floor: [66, 78], dx: 3 } as const;

export class StoreTrackRow {
  /** 押す枠（ヘッドレスの道具が .rect と .armed を読む） */
  readonly btn: MenuButton;
  private readonly r: StageRect;
  private readonly w01: 0 | 1;
  private readonly glow: StorePic;
  private readonly emblem: StorePic;
  private readonly name: StoreLabel;
  private readonly delta: StoreLabel;
  private readonly price: StoreLabel;
  private readonly dot: Phaser.GameObjects.Arc;
  private readonly maxLine: Phaser.GameObjects.Rectangle;
  private readonly pips: Phaser.GameObjects.Rectangle[] = [];
  /** 段の印の今の形（替わった時だけ塗りと枠を替える） */
  private readonly pipCode = new Uint8Array(STORE_RAID_PIPS);
  /** 交換の後の光（帯の上の青。ふだんは隠す）・点滅の tween と点滅させている段 */
  private readonly flash: Phaser.GameObjects.Rectangle;
  private blink: Phaser.Tweens.Tween | null = null;
  private blinkJ = -1;
  private view: StoreTrackView | null = null;
  private on = false;

  constructor(
    private readonly scene: Phaser.Scene,
    art: StoreArtQueue,
    width: number,
    slot: 0 | 1,
    onTap: () => void,
  ) {
    const r = (this.r = portBarRect(slot, width));
    const w01 = (this.w01 = portWide(width) ? 1 : 0);
    const iw = P.emblem[w01];
    this.btn = new MenuButton(scene, { ...r, title: '', titlePx: P.namePx[w01], align: 'left', name: `track-${slot}`, skin: STORE_SKIN_BAR, bare: true }, onTap);
    this.flash = scene.add.rectangle(r.x, r.y, r.w, r.h, STAGE_BLUE, 1).setOrigin(0, 0).setDepth(DEPTH.hud + 0.1).setVisible(false);
    this.glow = new StorePic(scene, art, r.x + 2 + iw / 2, r.y + r.h / 2, DEPTH.hud + 0.2).set(markRef('glow'), (img) => void img.setDisplaySize(iw, (iw * PATH_MARK.glow.h) / PATH_MARK.glow.w + 20));
    this.emblem = new StorePic(scene, art, r.x + iw / 2 + EMBLEM.dx, r.y + EMBLEM.floor[w01], DEPTH.hud + 0.3);
    const x = r.x + iw + P.textGap;
    const right = r.x + r.w - P.padR;
    this.name = new StoreLabel(scene, x, r.y + P.nameDy, P.namePx[w01], STAGE_COL.text, { bold: true, v: 'mid' });
    this.delta = new StoreLabel(scene, x, r.y + P.deltaDy, P.deltaPx, STAGE_COL.soft, { v: 'mid' });
    this.price = new StoreLabel(scene, right, r.y + P.nameDy, P.pricePx, STAGE_COL.soft, { bold: true, align: 'right', v: 'mid' });
    this.dot = scene.add.circle(right, r.y + P.nameDy, P.dotR, STAGE_AMBER, 1).setDepth(DEPTH.hud + 1).setVisible(false);
    this.maxLine = scene.add.rectangle(r.x, r.y + r.h - 2, r.w, 2, STAGE_GOLD, 0.7).setOrigin(0, 0).setDepth(DEPTH.hud + 0.4).setVisible(false);
    for (let j = 0; j < STORE_RAID_PIPS; j++) this.pips.push(scene.add.rectangle(right, r.y + P.pipDy + P.pip / 2, P.pip - 2, P.pip - 2).setDepth(DEPTH.hud + 1).setVisible(false));
  }

  /** 中身を替える（艦級を替えた時だけ） */
  set(v: StoreTrackView): void {
    if (v === this.view) return;
    this.preview(false);
    this.view = v;
    const max = v.level === v.levels;
    const w = EMBLEM.w[this.w01];
    this.emblem.alpha(v.open ? 1 : P.lockedA).set(ensureUpgrade(this.scene, v.kind), (img) => {
      // 印の箱は絵の所より少し広い（狭い画面で両側が隠れる）
      const k = w / UPGRADE_ART_W;
      const px = img.width / UPGRADE_ART_W;
      const iw = P.emblem[this.w01] / k;
      img.setOrigin(0.5, FLOOR_K).setDisplaySize(w, (w * img.height) / img.width);
      img.setCrop(((UPGRADE_ART_W - iw) / 2 - EMBLEM.dx + 2) * px, 0, iw * px, img.height);
    });
    const right = this.r.x + this.r.w - P.padR;
    const x = this.r.x + P.emblem[this.w01] + P.textGap;
    const pw = this.price.set(v.price, Infinity, 0, max ? STAGE_COL.gold : !v.open ? PORT_COL.dimText : v.buy ? STAGE_COL.price : STAGE_COL.soft);
    this.dot.setX(right - pw - DOT_GAP).setVisible(v.buy);
    this.name.set(v.name, right - pw - (v.buy ? 26 : 10) - x, 0.78, v.open ? STAGE_COL.text : PORT_COL.lockedText);
    this.delta.set(v.delta, right - v.levels * P.pipPitch - 8 - x, 16 / P.deltaPx, this.on ? STAGE_COL.gain : STAGE_COL.soft);
    this.maxLine.setVisible(max);
    for (let j = 0; j < STORE_RAID_PIPS; j++) {
      const p = this.pips[j]!;
      this.shape(j, j >= v.levels ? PIP_HIDDEN : j < v.level ? (max ? PIP_MAX : PIP_OWNED) : j === v.level && v.open ? PIP_NEXT : PIP_FUTURE);
      p.setX(right - (v.levels - j) * P.pipPitch + 4 + P.pip / 2);
    }
    this.tone();
  }

  setSelected(v: boolean): void {
    if (v === this.on) return;
    this.on = v;
    this.btn.setSelected(v);
    this.tone();
  }

  /** 交換の後に 1 回: 帯が光り、持った段（今の段の 1 つ前の印）が跳ねる */
  celebrate(): void {
    this.flash.setVisible(true).setAlpha(STORE_RAID_FLASH_ALPHA);
    this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: STORE_RAID_FLASH_MS, ease: 'Quad.easeOut', onComplete: () => this.flash.setVisible(false) });
    const p = this.view && this.view.level > 0 ? this.pips[this.view.level - 1] : undefined;
    if (!p) return;
    p.setScale(STORE_RAID_POP_SCALE);
    this.scene.tweens.add({ targets: p, scale: 1, duration: STORE_RAID_POP_MS, ease: 'Back.easeOut' });
  }

  /** 1 回目の押し: 次の段の印を塗って点滅（false で戻す。替わる時だけ） */
  preview(on: boolean): void {
    const l = this.view?.level ?? 0;
    const j = on && l < STORE_RAID_PIPS && this.pipCode[l] === PIP_NEXT ? l : -1;
    if (j === this.blinkJ) return;
    if (this.blinkJ >= 0) {
      this.blink?.remove();
      this.blink = null;
      this.pips[this.blinkJ]!.setAlpha(1).setFillStyle();
    }
    this.blinkJ = j;
    if (j < 0) return;
    const p = this.pips[j]!.setFillStyle(STAGE_AMBER, 1);
    this.blink = this.scene.tweens.add({ targets: p, alpha: STORE_RAID_BLINK_ALPHA, duration: STORE_RAID_BLINK_MS, yoyo: true, repeat: -1 });
  }

  destroy(): void {
    this.blink?.remove();
    this.blink = null;
    this.btn.destroy();
    for (const p of [this.glow, this.emblem]) p.destroy();
    for (const t of [this.name, this.delta, this.price]) t.destroy();
    for (const o of [this.flash, this.dot, this.maxLine, ...this.pips]) o.destroy();
    this.pips.length = 0;
  }

  /** 選んでいるかで替わる色: 印の後ろのにじみ・今 → 次の字・次の段の枠 */
  private tone(): void {
    const v = this.view;
    if (!v) return;
    this.delta.color(this.on ? STAGE_COL.gain : STAGE_COL.soft);
    this.glow.img.setTint(this.on ? PORT_COL.warmGlow : PORT_COL.coolGlow);
    this.glow.alpha(v.open ? 0.4 : 0.14);
    if (v.level < STORE_RAID_PIPS && this.pipCode[v.level] === PIP_NEXT) this.pips[v.level]!.setStrokeStyle(STORE_RAID_PIP_STROKE, this.on ? STAGE_AMBER : PORT_COL.pipNext, 1);
  }
  private shape(j: number, code: number): void {
    if (code === this.pipCode[j]) return;
    this.pipCode[j] = code;
    const p = this.pips[j]!.setVisible(code !== PIP_HIDDEN);
    if (code === PIP_OWNED || code === PIP_MAX) {
      const c = code === PIP_MAX ? STAGE_GOLD : STAGE_BLUE;
      p.setFillStyle(c, 1).setStrokeStyle(STORE_RAID_PIP_STROKE, c, 1);
    } else p.setFillStyle().setStrokeStyle(STORE_RAID_PIP_STROKE, code === PIP_NEXT ? PORT_COL.pipNext : PORT_COL.pipLater, 1);
  }
}
