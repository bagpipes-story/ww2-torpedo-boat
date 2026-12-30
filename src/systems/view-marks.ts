// 「全景」の間だけ、小さく写る船と機に付ける色の印（v0.13.18。ユーザーの要望 2026-12-30「マップ全体が見えるようになる」）: 海域の全部を写すと 24 m の艇は 2 px ほどになる＝画面でいつも同じくらいの大きさの印を重ねる。
// 印は絵（Image）の位置・向き・見える見えない・濃さをそのまま写す＝今の画面に出ていない敵は全景でも出ない（世界は読まない）。敵か味方かは絵の鍵で決まる（赤い絵・青い絵の決めと同じ）。
// 確保は「全景」を押した時だけ（場面の絵を 1 回見て集める）。毎フレームは写すだけ（§7）。
import type Phaser from 'phaser';
import { EVAC_RING_TEX_RADIUS_UNITS } from '../config/evac-config';
import { ALLY_TIER_TEX, BLACK_CAT_TEX } from '../config/ally-tier-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { VIEW_MARK } from '../config/view-config';
import { VIEW_PLANE_TEX, VIEW_SHIP_TEX, VIEW_TEX_LEN, ensureViewTextures } from '../assets/view-art';

type Img = Phaser.GameObjects.Image;

const BOAT_PREFIX = 'tex-boat-';
const FRIEND: ReadonlySet<string> = new Set([TEXTURE_KEYS.bargeFriendly, TEXTURE_KEYS.destroyerFriendly, TEXTURE_KEYS.transportFriendly, ...Object.values(ALLY_TIER_TEX)]);
const PLANES: ReadonlyMap<string, boolean> = new Map([[TEXTURE_KEYS.aircraft, false], [TEXTURE_KEYS.enemyAircraft, true], [BLACK_CAT_TEX, false]]);
/** 敵の船の絵の鍵の頭（駆逐艦・輸送船・駆潜艇・巡洋艦・戦艦・水上機母艦・大発・米PT・S ボート。味方の絵は上の 2 つの表が先に取る） */
const ENEMY: readonly string[] = [TEXTURE_KEYS.destroyer, TEXTURE_KEYS.transport, 'tex-subchaser', 'tex-cruiser-', 'tex-battleship-', 'tex-tender-', TEXTURE_KEYS.barge, TEXTURE_KEYS.ptBoat, 'tex-sboat'];

export const VIEW_NONE = -1;
export const VIEW_ENEMY_SHIP = 0;
export const VIEW_FRIEND_SHIP = 1;
export const VIEW_ENEMY_PLANE = 2;
export const VIEW_FRIEND_PLANE = 3;
/** 絵の鍵 → 印の種類（船でも機でもなければ VIEW_NONE） */
export function viewKindOf(key: string): number {
  if (key.startsWith(BOAT_PREFIX) || FRIEND.has(key)) return VIEW_FRIEND_SHIP;
  const plane = PLANES.get(key);
  if (plane !== undefined) return plane ? VIEW_ENEMY_PLANE : VIEW_FRIEND_PLANE;
  return ENEMY.some((k) => key.startsWith(k)) ? VIEW_ENEMY_SHIP : VIEW_NONE;
}

interface Mark {
  readonly of: Img;
  readonly mark: Img;
  /** 今 白（自艇）で塗っているか・自艇でない時の色 */
  own: boolean;
  readonly tint: number;
}

export class ViewMarks {
  private readonly pool: Img[] = [];
  private marks: Mark[] = [];
  private ring?: Img;
  private on = false;
  private fade = 0;
  private t = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  /** 毎フレーム（物の絵を動かした後）: 全景か・自艇の絵・カメラの論理のズーム・実秒 */
  update(on: boolean, own: Img | null, zoom: number, dt: number): void {
    if (on !== this.on) {
      this.on = on;
      if (on) this.collect();
    }
    const to = on ? 1 : 0;
    if (this.fade === 0 && to === 0) return;
    this.fade += (to - this.fade) * VIEW_MARK.fade;
    if (Math.abs(to - this.fade) < 0.02) this.fade = to;
    this.t = (this.t + dt) % VIEW_MARK.ringS;
    for (let i = 0; i < this.marks.length; i++) this.place(this.marks[i]!, own, zoom);
    this.placeRing(own, zoom);
  }

  private place(m: Mark, ownImg: Img | null, zoom: number): void {
    const { of, mark } = m;
    const own = of === ownImg;
    const worldLen = of.displayHeight;
    const px = (VIEW_MARK.base + (worldLen / 2) * VIEW_MARK.perM) * (own ? VIEW_MARK.own : 1);
    const show = this.fade > 0 && of.visible && of.alpha > 0.02 && of.active && worldLen * zoom < px;
    if (mark.visible !== show) mark.setVisible(show);
    if (!show) return;
    mark.setPosition(of.x, of.y).setAngle(of.angle).setAlpha(of.alpha * this.fade).setScale(px / (VIEW_TEX_LEN * RENDER_SCALE * zoom));
    if (own === m.own) return;
    m.own = own; // 乗り換え（jp_03 の［切替］・殴り込み）
    mark.setTint(own ? VIEW_MARK.self : m.tint);
  }

  /** 自艇のまわりの脈打つ輪 */
  private placeRing(own: Img | null, zoom: number): void {
    const r = this.ring;
    if (!r) return;
    const show = this.fade > 0 && own !== null && own.visible;
    if (r.visible !== show) r.setVisible(show);
    if (!show) return;
    const f = this.t / VIEW_MARK.ringS;
    r.setPosition(own.x, own.y).setAlpha((1 - f) * this.fade).setScale((VIEW_MARK.ringPx * (1 + VIEW_MARK.ringGrow * f)) / (EVAC_RING_TEX_RADIUS_UNITS * RENDER_SCALE * zoom));
  }

  /** 場面にある船と機の絵を集め、印を割り当てる（印の Image は使い回す） */
  private collect(): void {
    ensureViewTextures(this.scene);
    this.ring ??= this.scene.add.image(0, 0, TEXTURE_KEYS.evacRing).setDepth(FX_DEPTH.mark).setTint(VIEW_MARK.self).setVisible(false);
    const found: { img: Img; kind: number }[] = [];
    for (const c of this.scene.children.list) {
      if (c.type !== 'Image') continue;
      const img = c as Img;
      const kind = img.depth === FX_DEPTH.wreck || img.depth === FX_DEPTH.wreckBelow ? VIEW_NONE : viewKindOf(img.texture.key); // 沈む船体の写しには付けない
      if (kind !== VIEW_NONE) found.push({ img, kind });
    }
    this.marks = found.map(({ img, kind }, i) => {
      const mark = (this.pool[i] ??= this.scene.add.image(0, 0, VIEW_SHIP_TEX).setDepth(FX_DEPTH.mark - 0.01).setVisible(false));
      const tint = kind === VIEW_ENEMY_SHIP || kind === VIEW_ENEMY_PLANE ? VIEW_MARK.enemy : VIEW_MARK.friend;
      mark.setTexture(kind >= VIEW_ENEMY_PLANE ? VIEW_PLANE_TEX : VIEW_SHIP_TEX).setTint(tint);
      return { of: img, mark, own: false, tint };
    });
    for (let i = found.length; i < this.pool.length; i++) this.pool[i]!.setVisible(false);
  }

  destroy(): void {
    for (const g of this.pool) g.destroy();
    this.ring?.destroy();
    this.marks = [];
  }
}
