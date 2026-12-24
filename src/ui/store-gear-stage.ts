// ストアの「艇の装備」の絵の持ち主（v0.13.7）: 夜の桟橋の背景・灯り・図の艇（ui/store-boat-view）・吊り（ui/store-crane）・台から輪への線・字を読ませる暗がりと、交換の瞬間（品が台から艇の付く所へ
// 降り、光って付く）。絵は assets/store-art-queue が 1 コマに 1 仕事ずつ描き、そろったら出す（作り直しの後は全部あるので同じコマで濃いまま）。選び替えは押した時だけ、毎コマは揺れの数を書くだけ（§7）。
import Phaser from 'phaser';
import { ensureBig, ensureBoat, ensureThumb, storeArtId, storeKey, type StoreArtPiece, type StoreArtQueue } from '../assets/store-art-queue';
import { pierPiece, pierSmallPieces, scrimPiece } from '../assets/store-pier-paint';
import { STORE_CATEGORY, storeGearArt, storeShownBoat } from '../config/store-gear-config';
import { STORE_BG, STORE_EQUIPPED_JA } from '../config/store-layout-config';
import { GEAR_FITTED as Q, STAGE_AMBER, STAGE_BLUE, STAGE_COL, STAGE_H, STAGE_MS, STORE_ART_NAME, type GearGeo } from '../config/store-stage-config';
import type { StoreItem } from '../core/store';
import { STORE_EN } from '../i18n/en/store';
import { pick } from '../i18n/lang';
import { boatThumbs, StoreBoatView, type BoatPiece, type BoatPieceMode } from './store-boat-view';
import { StoreCrane } from './store-crane';
import { drawCheck } from './store-gear-card';
import { hangSpot, type HangSpot } from './store-gear-layout';
import { StoreLabel } from './store-label';
import { storeBurst, storeFit } from './store-moment';
import type { StoreHost } from './store-view';

const Z = { pier: 0, lamp: 1, boat: 10, crane: 20, line: 24, fly: 26, burst: 28, scrim: 30, curtain: 31 } as const;
/** 灯りの揺れの一番濃い時（背景に同じ光が描いてある） */
const LAMP_A = 0.15;
const LEADER_A = 0.7;

/** 作り直した画面で 1 回だけ見せる事: price > 0 は交換（降りて付く）・0 は装着の入り切り */
export interface GearFx {
  readonly id: string;
  readonly price: number;
}

/** 品の絵の名（描き手の無い新しい品は種類の印の木箱） */
export function gearArtId(it: StoreItem): string {
  return storeArtId(storeGearArt(it), STORE_CATEGORY[it.effect.kind]);
}

export class StoreGearStage {
  private readonly all: Phaser.GameObjects.GameObject[] = [];
  private readonly lamps: Phaser.GameObjects.Image[] = [];
  private boat?: StoreBoatView;
  private oldBoat?: StoreBoatView;
  private crane?: StoreCrane;
  private leader?: Phaser.GameObjects.Rectangle;
  private fly?: Phaser.GameObjects.Image;
  /** 台の上の札「✓ 装着中」 */
  private plate?: Phaser.GameObjects.Graphics;
  private plateText?: StoreLabel;
  private sel: number;
  /** 絵を待つ番号（別の品を選べば古い知らせを捨てる） */
  private turn = 0;
  private armed = false;

  /** items は表の順。landed は交換した品が艇に付いた時 */
  constructor(private readonly host: StoreHost, private readonly g: GearGeo, private readonly items: readonly StoreItem[], private readonly queue: StoreArtQueue, sel: number, private fx: GearFx | null, private readonly landed: (i: number) => void) {
    const { scene, width: W } = host;
    this.sel = sel;
    queue.want([pierPiece(scene, W), ...pierSmallPieces(scene), scrimPiece(scene, 'gear', W, g.colW), ...this.scenery()], (fresh) => this.build(fresh));
  }

  /** 選んだ品へ向ける（絵が無ければ描けるまで前の絵のまま） */
  aim(sel: number): void {
    this.sel = sel;
    if (this.crane) this.request(false);
  }

  /** 2 回押しの 1 回目（重ねた品が明滅する）と取り消し */
  arm(on: boolean): void {
    if (on === this.armed) return;
    this.armed = on;
    this.boat?.blink(on);
  }

  /** 波と灯りと吊りの揺れ（time は画面の時計。作り直しをまたいで続く） */
  sway(time: number): void {
    this.boat?.sway(wave(time, STAGE_MS.sway));
    this.crane?.sway(wave(time, STAGE_MS.trolley));
    for (let i = 0; i < this.lamps.length; i++) this.lamps[i]!.alpha = LAMP_A * (0.5 + 0.5 * wave(time, STAGE_MS.lamp + 370 * i));
  }

  destroy(): void {
    this.turn++;
    if (this.plate) this.host.scene.tweens.killTweensOf(this.plate);
    if (this.fly) this.host.scene.tweens.killTweensOf(this.fly);
    for (const x of [this.boat, this.oldBoat, this.crane, this.fly, this.plateText, ...this.all]) x?.destroy();
    this.all.length = this.lamps.length = 0;
    this.boat = this.oldBoat = this.crane = this.fly = undefined;
  }

  /** 選んだ品の絵に要る物（艇・艇の上の品・吊りの大きい絵） */
  private scenery(): StoreArtPiece[] {
    const { scene } = this.host;
    const it = this.items[this.sel]!;
    const type = storeShownBoat(it);
    return [...ensureBoat(scene, type), ...boatThumbs(type, { fitted: this.fitted(it), sel: pieceOf(it) }).map((id) => ensureThumb(scene, id)), ensureBig(scene, gearArtId(it))];
  }

  /** 絵がそろった（fresh ＝ 今描けた → 地の色が薄れて現れる。作り直しの後は初めから濃い） */
  private build(fresh: boolean): void {
    const { scene, width: W } = this.host;
    const full = (name: string, depth: number): Phaser.GameObjects.Image => scene.add.image(0, 0, storeKey(name)).setOrigin(0, 0).setDisplaySize(W, STAGE_H).setDepth(depth).setName(STORE_ART_NAME);
    for (const x of this.g.lamps) this.lamps.push(scene.add.image(x, this.g.lampY, storeKey('lamp')).setBlendMode(Phaser.BlendModes.ADD).setDepth(Z.lamp).setAlpha(0).setName(STORE_ART_NAME));
    this.leader = scene.add.rectangle(0, 0, 2, 10, 0xffffff, 1).setOrigin(0.5, 0).setDepth(Z.line).setVisible(false).setName(STORE_ART_NAME);
    this.all.push(full('pier', Z.pier), full('scrim-gear', Z.scrim), ...this.lamps, this.leader);
    this.crane = new StoreCrane(scene, this.g, Z.crane);
    this.plate = scene.add.graphics().setDepth(Z.line + 0.5).setName(STORE_ART_NAME);
    this.plateText = new StoreLabel(scene, 0, 0, Q.px, STAGE_COL.blue, { align: 'left', v: 'mid', flat: true, depth: Z.line + 0.6 });
    this.all.push(this.plate);
    this.request(true);
    if (!fresh) return;
    const c = scene.add.rectangle(W / 2, STAGE_H / 2, W, STAGE_H, parseInt(STORE_BG.slice(1), 16), 1).setDepth(Z.curtain).setName(STORE_ART_NAME);
    this.all.push(c);
    scene.tweens.add({ targets: c, alpha: 0, duration: STAGE_MS.fadeIn, onComplete: () => c.setVisible(false) });
  }

  private request(now: boolean): void {
    const turn = ++this.turn;
    this.queue.want(this.scenery(), () => { if (turn === this.turn) this.place(now); }, true);
  }

  private place(now: boolean): void {
    const it = this.items[this.sel]!;
    const at = hangSpot(this.g, storeGearArt(it).fit, storeShownBoat(it));
    const fx = this.fx?.id === it.id ? this.fx : null;
    this.fx = null;
    const own = this.host.state.owned.includes(it.id);
    const on = own && !this.host.state.off.includes(it.id);
    const buy = on && fx !== null && fx.price > 0;
    // 作り直しの後の 1 回: 交換・装着は台から艇へ降ろす（付くまでは破線の輪だけ・台は空のまま）、外すは艇から台へ上げる
    const down = on && fx !== null;
    this.dress(it, down ? 'bare' : on ? 'on' : 'preview', own && !buy, now);
    this.crane!.show(gearArtId(it), at, down ? 'empty' : on ? 'fitted' : 'goods', now);
    this.lead(at, own && !buy, now);
    this.tag(at, on && !down, now);
    if (fx) this.carry(it, at, down, buy);
    else if (!now) this.boat!.pop();
    if (this.armed) this.boat!.blink(true);
  }
  /** 台の上の札「✓ 装着中」（品は艇の上にある） */
  private tag(at: HangSpot, on: boolean, now: boolean): void {
    const p = this.plate!;
    const { tweens } = this.host.scene;
    tweens.killTweensOf(p);
    const w = Q.padL + (on ? this.plateText!.set(pick(STORE_EQUIPPED_JA, STORE_EN.equipped)) : 0) + Q.padR;
    const x = at.x - w / 2;
    const y = at.floor - Q.up;
    p.clear().setVisible(on);
    this.plateText!.show(on);
    if (!on) return;
    p.setPosition(x, y).fillStyle(0x0c2338, 0.94).fillRect(0, -Q.h / 2, w, Q.h).lineStyle(2, STAGE_BLUE, 0.9).strokeRect(0, -Q.h / 2, w, Q.h);
    drawCheck(p, Q.checkDx, 0, 6, 3);
    this.plateText!.move(x + Q.padL, y);
    const show = (a: number): void => { p.alpha = a; this.plateText!.alpha(a); };
    show(now ? 1 : 0);
    if (!now) tweens.add({ targets: p, alpha: 1, delay: STAGE_MS.slide * 0.6, duration: STAGE_MS.slide * 0.6, onUpdate: () => show(p.alpha) });
  }

  /** 艇の装備の並び。艇の型が替わる時は、新しい艇を下に置いて前の艇を薄くする（途中で透けない） */
  private dress(it: StoreItem, mode: BoatPieceMode, mine: boolean, now: boolean): void {
    const { scene } = this.host;
    const type = storeShownBoat(it);
    if (this.boat?.type !== type) {
      this.oldBoat?.destroy();
      const old = (this.oldBoat = this.boat);
      this.boat = new StoreBoatView(scene, this.g, type, Z.boat);
      if (old && !now) {
        old.root.setDepth(Z.boat + 1);
        scene.tweens.add({ targets: old.root, alpha: 0, duration: STAGE_MS.fadeIn, onComplete: () => { old.destroy(); if (this.oldBoat === old) this.oldBoat = undefined; } });
      }
    }
    this.boat!.show({ fitted: this.fitted(it), sel: pieceOf(it), mode, mine });
  }

  /** 台から輪への細い縦の線 */
  private lead(at: HangSpot, mine: boolean, now: boolean): void {
    const l = this.leader!;
    const { tweens } = this.host.scene;
    tweens.killTweensOf(l);
    l.setVisible(at.leader !== null);
    if (!at.leader) return;
    const { x, y0, y1 } = at.leader;
    l.setPosition(x, y0).setSize(2, y1 - y0).setFillStyle(mine ? STAGE_BLUE : STAGE_AMBER, 1).setAlpha(now ? LEADER_A : 0);
    if (!now) tweens.add({ targets: l, alpha: LEADER_A, delay: STAGE_MS.slide * 0.6, duration: STAGE_MS.slide * 0.6 });
  }

  /** 品が台と艇の間を動く（1 回だけ）: 降ろす時は縮んで付く所へ、交換ならそこで光って輪が青になる。外した時は逆に艇から台へ上がる */
  private carry(it: StoreItem, at: HangSpot, down: boolean, buy: boolean): void {
    const { scene } = this.host;
    const f = storeGearArt(it).fit;
    const k = this.g.boatK;
    const big = this.crane!.big;
    // 箱の絵でない品（架台の魚雷・乗員）は輪の大きさへ
    const w = f.w > 0 ? f.w * k : at.rx * 1.7;
    const ends = [
      { x: at.x, y: at.floor, w: at.w },
      { x: at.mx, y: f.w > 0 ? this.g.boatY - f.y * k : at.my + at.ry, w },
    ] as const;
    const [a, b] = down ? ends : [ends[1], ends[0]];
    const fly = (this.fly = scene.add.image(a.x, a.y, big.texture.key).setOrigin(0.5, 0.85).setDepth(Z.fly).setName(STORE_ART_NAME));
    const unit = 1 / fly.width; // 絵の幅 1 px の倍率（箱の比は絵のまま）
    fly.setScale(a.w * unit);
    big.setVisible(false);
    const ms = buy ? STAGE_MS.drop : STAGE_MS.carry;
    scene.tweens.add({ targets: fly, x: b.x, duration: ms, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: fly, y: b.y, scale: b.w * unit, duration: ms, ease: down ? 'Quad.easeIn' : 'Quad.easeOut', onComplete: () => {
      fly.destroy();
      this.fly = undefined;
      if (buy) {
        storeBurst(scene, at.mx, at.my, Math.max(56, at.rx), Z.burst);
        storeFit();
      }
      if (this.items[this.sel] !== it) return; // 動いている間に別の品を選んだ
      if (!down) {
        big.setVisible(true);
        return;
      }
      this.dress(it, 'on', true, true);
      this.lead(at, true, true);
      this.tag(at, true, false);
      if (buy) this.landed(this.sel);
    } });
  }

  /** 図の艇に付いている品（選んだ品を除く）。描き手の無い品（木箱）は、選んだ時だけ艇に見せる（種類ごとに同じ所へ重なるので） */
  private fitted(sel: StoreItem): BoatPiece[] {
    const { state: s } = this.host;
    const type = storeShownBoat(sel);
    return this.items.filter((it) => it !== sel && s.owned.includes(it.id) && !s.off.includes(it.id) && it.boats.includes(type) && storeGearArt(it).art !== '').map(pieceOf);
  }
}

function pieceOf(it: StoreItem): BoatPiece {
  const a = storeGearArt(it);
  return { id: it.id, artId: a.onBoat ?? gearArtId(it), fit: a.fit };
}
const wave = (time: number, ms: number): number => Math.sin((Math.PI * time) / ms);
