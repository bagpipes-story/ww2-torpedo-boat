// ストアの殴り込みのタブの強化の札 1 枚（v0.13.1 IP3-4。ユーザーの決め U-A22・U-A23。v0.13.9 で主ボタンの左の帯 2 本を札 5 枚に作り直した＝ユーザーの要望 2026-12-24「駆逐艦、軽巡、重巡、戦艦、水上母艦の
// 追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）: 名（今の点で交換できるなら琥珀の点）・効きの形ごとの印の絵（assets/store-upgrade-paint）・段の印（持っている段は塗り・次の段は明るい枠・
// 先の段は暗い枠・みな持っていれば金）・値の行（今→次。入る一番長い形）・下の帯に値段（交換できる琥珀／足りない割合の帯／まだの錠／最大の済）。色の決めは改装の道の札（ui/store-path）と同じ。
// 物は作る時に 1 回だけ（§7。段の印と帯の字は初めて使う時）。艦級か選びが替わった時（押した時だけ）に show で字と絵と印を替える＝字は違う時だけ・印は形が替わった時だけ。
// 交換の後の 1 回だけ札が光って持った段の印が跳ねる（celebrate）・1 回目の押しの間は次の段の印が点滅する（preview）。tween は 1 つずつ・update なし。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { PATH_ART_K, PATH_MARK, cardRef, markRef } from '../assets/store-path-paint';
import { ensureUpgrade } from '../assets/store-upgrade-paint';
import { DEPTH } from '../config/game-config';
import { PORT_BAR as P, portBarRect, portEmblem, portWide } from '../config/store-port-config';
import {
  PORT_COL, STORE_RAID_BLINK_ALPHA, STORE_RAID_BLINK_MS, STORE_RAID_FLASH_ALPHA, STORE_RAID_FLASH_MS, STORE_RAID_PIPS, STORE_RAID_PIP_STROKE, STORE_RAID_POP_MS, STORE_RAID_POP_SCALE, STORE_SKIN_BAR,
} from '../config/store-raid-config';
import { STAGE_AMBER, STAGE_BLUE, STAGE_COL, STAGE_GOLD, type StageRect } from '../config/store-stage-config';
import { MenuButton } from './menu-ui';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';
import { storeTrackLine, type StoreTrackView } from './store-raid-parts';

/** 段の印の形（0 は出さない） */
const PIP_HIDDEN = 0;
const PIP_OWNED = 1;
const PIP_NEXT = 2;
const PIP_FUTURE = 3;
const PIP_MAX = 4;
/** 印の絵の箱の床（高さ 400 の 340） */
const FLOOR_K = 340 / 400;
/** 重なりの順（枠と押した時の光〔btn〕の下・字の下） */
const Z = { plate: DEPTH.hud - 3, glow: DEPTH.hud - 2.9, emblem: DEPTH.hud - 2.8, fade: DEPTH.hud - 2.7, strip: DEPTH.hud - 2.6, line: DEPTH.hud - 2.5 } as const;

export class StoreTrackRow {
  /** 押す枠（ヘッドレスの道具が .rect と .armed を読む） */
  readonly btn: MenuButton;
  private readonly r: StageRect;
  private readonly w01: 0 | 1;
  private readonly pics: StorePic[] = [];
  private readonly plate: StorePic;
  private readonly glow: StorePic;
  private readonly emblem: StorePic;
  private readonly mark: StorePic;
  private readonly name: StoreLabel;
  private readonly value: StoreLabel;
  /** 帯の字: ふつう（足りない・まだ）と太字（交換できる・最大）。使う方だけ初めて使う時に作る（字の絵の数を増やさない） */
  private readonly words: [StoreLabel | null, StoreLabel | null] = [null, null];
  private readonly dot: Phaser.GameObjects.Arc;
  private readonly strip: Phaser.GameObjects.Rectangle;
  private readonly top: Phaser.GameObjects.Rectangle;
  private readonly track: Phaser.GameObjects.Rectangle;
  private readonly gauge: Phaser.GameObjects.Rectangle;
  private readonly pips: Phaser.GameObjects.Rectangle[] = [];
  /** 段の印の今の形（替わった時だけ塗りと枠を替える） */
  private readonly pipCode = new Uint8Array(STORE_RAID_PIPS);
  /** 交換の後の光（札の上の青。ふだんは隠す）・点滅の tween と点滅させている段 */
  private readonly flash: Phaser.GameObjects.Rectangle;
  private blink: Phaser.Tweens.Tween | null = null;
  private blinkJ = -1;
  private view: StoreTrackView | null = null;
  private on = false;

  constructor(private readonly scene: Phaser.Scene, art: StoreArtQueue, private readonly width: number, slot: number, onTap: () => void) {
    const r = (this.r = portBarRect(slot, width));
    this.w01 = portWide(width) ? 1 : 0;
    this.btn = new MenuButton(scene, { ...r, title: '', titlePx: P.namePx[this.w01], align: 'left', name: `track-${slot}`, skin: STORE_SKIN_BAR, bare: true }, onTap);
    const pic = (x: number, y: number, depth: number): StorePic => {
      const p = new StorePic(scene, art, x, y, depth);
      this.pics.push(p);
      return p;
    };
    this.plate = pic(r.x, r.y, Z.plate);
    this.glow = pic(r.x, r.y + P.glowDy, Z.glow).set(markRef('glow'), (img) => this.putGlow(img)); // 作り直しの後は今すぐ呼ばれる
    this.emblem = pic(r.x, r.y + P.floorDy, Z.emblem);
    pic(r.x, r.y + P.fadeDy, Z.fade).set(cardRef('fade'), (img) => void img.setOrigin(0, 0).setDisplaySize(r.w, P.clipDy - P.fadeDy));
    this.mark = pic(0, r.y + P.stripDy + P.stripH / 2, DEPTH.hud + 1);
    const bar = (y: number, h: number, c: number, a: number, depth: number): Phaser.GameObjects.Rectangle => scene.add.rectangle(r.x, y, r.w, h, c, a).setOrigin(0, 0).setDepth(depth);
    this.strip = bar(r.y + P.stripDy, P.stripH, PORT_COL.darkFill, 0.95, Z.strip);
    this.top = bar(r.y + P.stripDy, P.topH, STAGE_AMBER, 0.8, Z.line);
    this.track = bar(r.y + r.h - P.gaugeH, P.gaugeH, PORT_COL.gauge, 0.2, Z.line);
    this.gauge = bar(r.y + r.h - P.gaugeH, P.gaugeH, PORT_COL.gaugeOn, 1, Z.line + 0.05);
    this.flash = bar(r.y, r.h, STAGE_BLUE, 1, DEPTH.hud + 0.1).setVisible(false);
    this.name = new StoreLabel(scene, r.x + P.nameDx, r.y + P.nameDy, P.namePx[this.w01], STAGE_COL.text, { bold: true, v: 'mid' });
    this.value = new StoreLabel(scene, r.x + P.valueDx, r.y + P.valueDy, P.valuePx[this.w01], PORT_COL.valueText, { v: 'mid', flat: true }); // 暗がりの上＝影なし（影の無い字は描くのが軽い）
    this.dot = scene.add.circle(r.x + r.w - P.dotDx, r.y + P.dotDy, P.dotR, STAGE_AMBER, 1).setDepth(DEPTH.hud + 1).setVisible(false);
  }

  /** 中身と、選んでいるか（主ボタンが行う札だけ太い琥珀の枠）。字と絵を替えるのは違う時だけ */
  show(v: StoreTrackView, on: boolean): void {
    if (v === this.view && on === this.on) return;
    if (v !== this.view) this.preview(false);
    this.view = v;
    this.on = on;
    this.btn.setSelected(on);
    const { r } = this;
    const max = v.level === v.levels;
    const ok = v.buy; // 今の点で交換できる
    const at = portEmblem(r.w, v.levels, this.width);
    this.plate.set(cardRef(!v.open ? 'lock' : on || ok ? 'warm' : 'cool'), (img) => void img.setOrigin(0, 0).setDisplaySize(r.w, r.h));
    this.glow.alpha(v.open ? P.glowA : P.glowLockedA).img.setTint(on ? PORT_COL.warmGlow : PORT_COL.coolGlow);
    if (this.glow.ready) this.putGlow(this.glow.img);
    this.emblem.alpha(v.open ? 1 : P.lockedA).set(ensureUpgrade(this.scene, v.kind), (img) => void img.setOrigin(0.5, FLOOR_K).setDisplaySize(at.w, (at.w * img.height) / img.width)); // 印の幅は鎖の段の数だけで決まる＝同じ印は同じ幅
    this.emblem.img.setX(r.x + at.cx);
    this.dot.setVisible(ok);
    this.name.set(v.name, r.w - P.namePad - (ok ? P.dotRoom : 0), 16 / P.namePx[this.w01], v.open ? STAGE_COL.text : PORT_COL.lockedText);
    const room = r.w - P.valuePad;
    const px = P.valuePx[this.w01];
    this.value.set(storeTrackLine(v.lines, px, room), room, 16 / px, !v.open ? PORT_COL.lockedText : on ? STAGE_COL.gain : PORT_COL.valueText);
    this.levels(v, max);
    this.price(v, max, ok);
  }

  /** 交換の後に 1 回: 札が光り、持った段（今の段の 1 つ前の印）が跳ねる */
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
    for (const p of this.pics) p.destroy();
    for (const t of [this.name, this.value, ...this.words]) t?.destroy();
    for (const o of [this.flash, this.dot, this.strip, this.top, this.track, this.gauge, ...this.pips]) o.destroy();
    this.pics.length = this.pips.length = 0;
  }

  /** 印の後ろのにじみを印の所へ（札の左と帯の上で切る。印の幅は段の数で替わる） */
  private putGlow(img: Phaser.GameObjects.Image): void {
    const at = portEmblem(this.r.w, this.view?.levels ?? 1, this.width);
    const w = at.w * P.glowK;
    const { w: tw, h: th } = PATH_MARK.glow;
    img.setX(this.r.x + at.cx).setDisplaySize(w, P.glowH);
    const cut = Math.max(0, w / 2 - at.cx) / w;
    img.setCrop(cut * tw, 0, (1 - cut) * tw, (th * (P.clipDy - P.glowDy + P.glowH / 2)) / P.glowH);
  }

  /** 段の印（右端から左へ）。足りない分だけ作る */
  private levels(v: StoreTrackView, max: boolean): void {
    const { r, w01 } = this;
    const size = P.pip[w01];
    while (this.pips.length < v.levels) this.pips.push(this.scene.add.rectangle(0, r.y + P.pipDy, size - 2, size - 2).setDepth(DEPTH.hud + 1).setVisible(false));
    this.pips.forEach((p, j) => {
      this.shape(p, j, j >= v.levels ? PIP_HIDDEN : j < v.level ? (max ? PIP_MAX : PIP_OWNED) : j === v.level && v.open ? PIP_NEXT : PIP_FUTURE);
      p.setX(r.x + r.w - P.pipDx - (v.levels - j) * P.pipPitch[w01] + P.pipPitch[w01] - size / 2);
      if (this.pipCode[j] === PIP_NEXT) p.setStrokeStyle(STORE_RAID_PIP_STROKE, this.on ? STAGE_AMBER : PORT_COL.pipNext, 1);
    });
  }
  private shape(p: Phaser.GameObjects.Rectangle, j: number, code: number): void {
    if (code === this.pipCode[j]) return;
    this.pipCode[j] = code;
    p.setVisible(code !== PIP_HIDDEN);
    if (code === PIP_OWNED || code === PIP_MAX) {
      const c = code === PIP_MAX ? STAGE_GOLD : STAGE_BLUE;
      p.setFillStyle(c, 1).setStrokeStyle(STORE_RAID_PIP_STROKE, c, 1);
    } else p.setFillStyle().setStrokeStyle(STORE_RAID_PIP_STROKE, PORT_COL.pipLater, 1);
  }

  /** 下の帯: 今押せば進む（選んだ札）は琥珀・交換できるは茶に琥珀の線・足りないは割合・まだは錠・最大は金の済 */
  private price(v: StoreTrackView, max: boolean, ok: boolean): void {
    const { r, on } = this;
    const short = v.open && !max && !ok;
    this.strip.setFillStyle(max ? PORT_COL.maxFill : ok ? (on ? PORT_COL.gold : PORT_COL.buyFill) : PORT_COL.darkFill, ok ? 1 : 0.95);
    this.top.setVisible(max || (ok && !on)).setFillStyle(max ? STAGE_GOLD : STAGE_AMBER, max ? 0.5 : 0.8);
    this.track.setVisible(short);
    this.gauge.setVisible(short).setScale(short ? Math.max(0.001, v.ratio) : 1, 1);
    const cy = r.y + P.stripDy + P.stripH / 2 + (short ? -2 : ok && !on ? 1 : 0);
    const mark = max ? 'check' : !v.open ? 'lock' : null;
    const mid = r.x + r.w / 2 + (mark ? P.markDx : 0);
    const strong = max || ok ? 1 : 0;
    const color = max ? STAGE_COL.gold : ok ? (on ? STAGE_COL.ink : STAGE_COL.price) : !v.open ? PORT_COL.laterText : on ? STAGE_COL.text : STAGE_COL.soft;
    this.words[1 - strong]?.show(false);
    const t = (this.words[strong] ??= new StoreLabel(this.scene, mid, cy, strong ? P.strongPx : P.softPx, color, { align: 'center', v: 'mid', flat: true, bold: strong === 1 }));
    const w = t.show(true).move(mid, cy).set(v.price, r.w - (mark ? 36 : 12), 16 / P.softPx, color);
    this.mark.show(mark !== null);
    if (mark) this.mark.set(markRef(mark), (img) => void img.setScale(1 / PATH_ART_K)).img.setX(r.x + r.w / 2 - w / 2 - P.markGap).setTint(max ? STAGE_GOLD : PORT_COL.lockTint);
  }
}
