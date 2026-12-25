// ストアの殴り込みのタブのドックの 1 行（v0.13.1 S1。ユーザーの要望「スロットの見た目はドック風にしてください」。v0.13.8 で母港の絵〔assets/store-port-paint〕の上に作り直した）: 渠の中の艦（どのドックも同じ
// 縮尺で艦首を扉船へ）か水を張った渠（配備していない）・右の板に番号と艦の級と状態（今の点で進めるなら琥珀の点）・今のドックの枠と、行の全部が押せる枠（MenuButton の空の題）。
// 物は作る時に 1 回だけ（§7）。選んだ枠・薄さ（照らし）・状態の字と、主ボタンがする事の影（改装は琥珀の形・無料の入れ替えは艦の絵。同じ縮尺・艦首をそろえる）は替わる時だけ。影は、今の艦より長ければ艦の下から
// 覗き、短ければ（重巡 → 水上機母艦）今の艦を暗くしてその上に出る。1 回目の押しで影が点滅。
// 交換の後の 1 回: arrive（配備は水路から渠へ入り水が引く・改装と入れ替えは出ていた艦の長さから伸び縮み。艦の形の白い光が薄れ、着いた時に火花 3 つと行の光）・shine（その艦級の強化を交換した時の白い光と火花 1 つ）。
// tween は押した時と交換の後に 1 つずつ。
import type Phaser from 'phaser';
import { shipPiece, tierPiece, tierSize, PATH_ART_K, SHIP_PAD } from '../assets/store-path-paint';
import { portWetRect, wetPiece } from '../assets/store-port-paint';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { DEPTH, artImageScale } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../config/store-dock-config';
import { PORT_DOCK as D, portDockPlate, portDockRect, portGeo, portWide } from '../config/store-port-config';
import {
  PORT_COL, STORE_RAID_ARRIVE_FROM, STORE_RAID_ARRIVE_MS, STORE_RAID_BLINK_ALPHA, STORE_RAID_BLINK_MS, STORE_RAID_BURST as B, STORE_RAID_SHINE as SHINE, STORE_SKIN_HIT,
} from '../config/store-raid-config';
import { STAGE_AMBER, STAGE_COL, STORE_ART_NAME } from '../config/store-stage-config';
import type { RaidTierId } from '../core/raid-refit';
import { DOCK_EN } from '../i18n/en/store';
import { pick } from '../i18n/lang';
import { MenuButton } from './menu-ui';
import type { StoreEntry } from './store-entries';
import { StoreLabel } from './store-label';
import { storeBurst, storeFlash } from './store-moment';
import { StorePic } from './store-pic';
import type { StoreDockState } from './store-raid-parts';

export class StoreDockRow {
  readonly btn: MenuButton;
  /** 渠の艦（配備していなければ無し）・水・次の改装の影 */
  private readonly ship: StorePic | null = null;
  private readonly wet: StorePic | null = null;
  private readonly shade: StorePic;
  private readonly labels: StoreLabel[];
  private readonly plate: Phaser.GameObjects.Rectangle;
  private readonly frame: Phaser.GameObjects.Rectangle;
  private readonly dot: Phaser.GameObjects.Arc;
  private readonly state: StoreLabel;
  /** 状態の字の左端（点が無い時）と、板の右端までの幅 */
  private readonly stateX: number;
  private readonly room: number;
  private readonly w01: 0 | 1;
  private now: StoreDockState | null = null;
  /** 白い光（交換の後の 1 回） */
  private light: Phaser.GameObjects.Image | null = null;
  private readonly bowX: number;
  private readonly cy: number;
  private readonly pxPerM: number;
  private dim = false;
  /** 短い艦の影が上に出ている（今の艦は暗く） */
  private under = false;
  private ghostTier: RaidTierId | null = null;
  private blink: Phaser.Tweens.Tween | null = null;
  /** 初めて開いた時の現れ方（港の絵と一緒に。1 が普通） */
  private v = 1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: StoreArtQueue,
    private readonly data: GameData,
    private readonly width: number,
    private readonly entry: StoreEntry,
    onTap: () => void,
  ) {
    const e = entry;
    const { fit } = e;
    const g = portGeo(width);
    const r = portDockRect(e.dock - 1, width);
    const w01 = (this.w01 = portWide(width) ? 1 : 0);
    this.bowX = g.basinX + D.bow;
    this.cy = r.y + r.h / 2;
    this.pxPerM = g.k;
    this.shade = new StorePic(scene, art, this.bowX, this.cy, DEPTH.hud - 2).show(false).alpha(D.ghostA);
    if (fit !== null) {
      this.ship = new StorePic(scene, art, this.bowX, this.cy, DEPTH.hud - 1);
      this.ship.set(shipPiece(scene, data, fit, 'dock', width), (img) => void img.setOrigin(SHIP_PAD / (this.lengthPx(fit) + 2 * SHIP_PAD), 0.5).setScale(this.shipScale));
    } else this.wet = this.water(e.dock - 1);

    const p = portDockPlate(e.dock - 1, width);
    this.plate = scene.add.rectangle(p.x, p.y, p.w, p.h, PORT_COL.plate, PORT_COL.plateA).setOrigin(0, 0).setDepth(DEPTH.hud - 1);
    const x = g.textX + D.textDx[w01]!;
    const room = (this.room = g.x1 - x - D.textPad);
    this.stateX = x;
    const num = new StoreLabel(scene, g.textX + D.numberDx[w01]!, this.cy, D.numberPx, e.fit ? PORT_COL.numberOn : PORT_COL.numberOff, { bold: true, align: 'center', v: 'mid' });
    num.set(String(e.dock));
    const cls = new StoreLabel(scene, x, r.y + D.classDy, D.classPx, e.fit ? STAGE_COL.blue : STAGE_COL.soft, { bold: e.fit !== null, name: `dock-${e.dock}-class` });
    cls.set(fit !== null ? pick(DOCK_CLASS_JA[fit], DOCK_EN.cls[fit]) : pick(DOCK_EMPTY_JA, DOCK_EN.empty), room);
    this.state = new StoreLabel(scene, x, r.y + D.stateDy, D.statePx[w01]!, STAGE_COL.soft, { name: `dock-${e.dock}-state` });
    this.dot = scene.add.circle(x + D.dotR, r.y + D.dotDy, D.dotR, STAGE_AMBER, 1).setDepth(DEPTH.hud + 1).setVisible(false);
    this.labels = [num, cls, this.state];
    this.frame = scene.add.rectangle(r.x + g.ch - 2, r.y - 1, r.w - g.ch + 2, r.h + 2).setOrigin(0, 0).setStrokeStyle(D.frame, PORT_COL.current, 0.95).setDepth(DEPTH.hud + 1).setVisible(false);
    this.btn = new MenuButton(scene, { ...r, title: '', titlePx: D.classPx, align: 'left', name: `dock-${e.dock}`, skin: STORE_SKIN_HIT, bare: true }, onTap);
  }

  /** 状態の字と琥珀の点（重巡のドックは選んだ改装で値段が替わる） */
  setState(s: StoreDockState): void {
    if (this.now && s.text === this.now.text && s.color === this.now.color && s.buy === this.now.buy) return;
    this.now = s;
    const gap = s.buy ? D.dotGap[this.w01]! : 0;
    this.state.move(this.stateX + gap).set(s.text, this.room - gap + 1, D.stateMinK, s.color);
    this.dot.setVisible(s.buy);
  }

  /** 今のドックの枠 */
  setCurrent(v: boolean): void {
    this.frame.setVisible(v);
  }

  /** 照らし（強化を選んだ時、その艦級の艦がいないドックを薄く。替わる時だけ） */
  setDim(v: boolean): void {
    if (v === this.dim) return;
    this.dim = v;
    this.tone();
    this.fadeWords();
  }
  /** 初めて開いた時: 字・枠・板の濃さ（港の絵が出るまで 0 → 絵と一緒に 1） */
  veil(v: number): void {
    this.v = v;
    this.fadeWords();
    this.plate.setAlpha(v);
    this.frame.setAlpha(v);
  }
  private fadeWords(): void {
    const a = (this.dim ? D.dimText : 1) * this.v;
    for (const t of this.labels) t.alpha(a);
    this.dot.setAlpha(a);
  }

  /** 薄いドックの艦と、短い艦の影の下の艦は暗い色を掛ける（透かすと下の盤木が船体に出る） */
  private tone(): void {
    const img = this.ship?.img;
    if (!img) return;
    if (this.under) img.setTint(PORT_COL.underShip);
    else if (this.dim) img.setTint(PORT_COL.dimShip);
    else img.clearTint();
  }

  /** 次の改装の影（道具が visible を読む） */
  get ghost(): Phaser.GameObjects.Image {
    return this.shade.img;
  }
  /** 主ボタンがする事の影の艦級（null で隠す）。swap は無料の入れ替え・blink は 1 回目の押しの間の点滅 */
  setGhost(t: RaidTierId | null, swap = false, blink = false): void {
    const { fit } = this.entry;
    const over = t !== null && fit !== null && this.lengthPx(t) < this.lengthPx(fit);
    if (t !== null && t !== this.ghostTier) {
      const key = tierPiece(this.scene, this.data, t);
      this.shade.set(key, (img) => void img.setOrigin(0.5, 1).setAngle(-90).setScale((artImageScale(key.key) * this.pxPerM) / this.data.hitRateModel.world.sprite_scale));
      // 艦首をそろえる（絵は艦首が上＝下の縁が艦尾。艦尾の x に置いて左へ倒す）
      this.shade.img.setX(this.bowX + this.lengthPx(t));
      this.shade.img.setDepth(DEPTH.hud - (over ? 0.8 : 2));
    }
    // 改装は琥珀の形・無料の入れ替えは自分の艦の絵そのまま
    if (swap) this.shade.img.clearTint();
    else this.shade.img.setTintFill(STAGE_AMBER);
    if (t !== this.ghostTier) {
      this.ghostTier = t;
      this.shade.show(t !== null);
    }
    if (t !== null) this.shade.alpha(over ? (swap ? 1 : D.ghostOverA) : D.ghostA);
    if (over !== this.under) {
      this.under = over;
      this.tone();
    }
    const b = t !== null && blink;
    if (b === (this.blink !== null)) return;
    this.blink?.remove();
    this.blink = null;
    this.scene.tweens.killTweensOf(this.shade.fade); // 配備の後の影の現れの途中なら止める
    this.shade.fade.v = 1;
    this.shade.apply();
    if (b) this.blink = this.scene.tweens.add({ targets: this.shade.fade, v: STORE_RAID_BLINK_ALPHA, duration: STORE_RAID_BLINK_MS, yoyo: true, repeat: -1, onUpdate: () => this.shade.apply() });
  }

  /** 強化を交換した艦級の艦: 白い光と、中央に小さい火花 1 つ */
  shine(): void {
    const { fit } = this.entry;
    if (fit === null || !this.ship) return;
    this.glint();
    storeBurst(this.scene, this.bowX + this.lengthPx(fit) / 2, this.cy, tierSize(this.data, fit).beamM * this.pxPerM * B.one * 2, DEPTH.hud + 0.5);
  }
  /** 艦の形の白い光（0.8 → 0。艦と一緒に動く） */
  private glint(): void {
    const s = this.ship;
    if (!s?.ready) return;
    this.light?.destroy();
    const o = (this.light = this.scene.add.image(s.img.x, s.img.y, s.img.texture.key).setOrigin(s.img.originX, 0.5).setScale(s.img.scaleX).setTintFill(SHINE.color).setAlpha(SHINE.alpha).setDepth(DEPTH.hud - 0.9).setName(STORE_ART_NAME));
    this.scene.tweens.add({ targets: o, alpha: 0, duration: SHINE.ms, ease: 'Quad.easeOut', onComplete: () => o.setVisible(false) });
  }

  /**
   * 配備・改装・入れ替えの後に 1 回: prevM が無ければ水路の方から渠へ入り水が引く・あれば出ていた艦の長さ prevM から伸びる（縮む）。艦首は動かない。交換なら（bought。入れ替えは無し）着いた時に
   * 艦首・中央・艦尾の順に火花と、行の光
   */
  arrive(prevM: number | null, bought: boolean): void {
    const ship = this.ship;
    const t = this.entry.fit;
    if (!ship || t === null) return;
    const len = this.lengthPx(t);
    this.glint();
    // 次の改装の影は艦が着いてから
    this.shade.fade.v = 0;
    this.shade.apply();
    this.scene.tweens.add({ targets: this.shade.fade, v: 1, delay: STORE_RAID_ARRIVE_MS, duration: STORE_RAID_BLINK_MS, onUpdate: () => this.shade.apply() });
    if (bought) {
      const q = portDockRect(this.entry.dock - 1, this.width);
      const { ch } = portGeo(this.width); // 今のドックの枠と同じ所（水路は光らせない）
      this.scene.time.delayedCall(STORE_RAID_ARRIVE_MS, () => storeFlash(this.scene, { x: q.x + ch, y: q.y, w: q.w - ch, h: q.h }, DEPTH.hud + 0.4));
      const beam = tierSize(this.data, t).beamM * this.pxPerM * B.beamK;
      B.at.forEach((u, i) => this.scene.time.delayedCall(STORE_RAID_ARRIVE_MS + i * B.gapMs, () => storeBurst(this.scene, this.bowX + u * len, this.cy, beam, DEPTH.hud + 0.5)));
    }
    if (prevM === null) {
      const from = this.bowX - STORE_RAID_ARRIVE_FROM * len;
      const wet = this.water(this.entry.dock - 1);
      const f = ship.fade;
      const put = (): void => {
        ship.img.setX(from + (this.bowX - from) * f.v);
        this.light?.setX(ship.img.x);
        ship.apply();
      };
      f.v = 0;
      put();
      this.scene.tweens.add({
        targets: f, v: 1, duration: STORE_RAID_ARRIVE_MS, ease: 'Cubic.easeOut',
        onUpdate: () => {
          put();
          wet.alpha(1 - f.v);
        },
        onComplete: () => wet.destroy(),
      });
      return;
    }
    const k = { v: prevM / tierSize(this.data, t).lengthM };
    const put = (): void => {
      ship.img.setScale(this.shipScale * k.v);
      this.light?.setScale(this.shipScale * k.v);
    };
    put();
    this.scene.tweens.add({ targets: k, v: 1, duration: STORE_RAID_ARRIVE_MS, ease: 'Cubic.easeOut', onUpdate: put });
  }

  /** 縮めた絵の表示の倍率（絵は 1 論理 px ＝ PATH_ART_K 画素） */
  get shipScale(): number {
    return 1 / PATH_ART_K;
  }
  private lengthPx(t: RaidTierId): number {
    return tierSize(this.data, t).lengthM * this.pxPerM;
  }
  private water(i: number): StorePic {
    const r = portWetRect(this.width, i);
    return new StorePic(this.scene, this.art, r.x, r.y, DEPTH.hud - 5).set(wetPiece(this.scene, this.width, i), (img) => void img.setOrigin(0, 0).setDisplaySize(r.w, r.h));
  }

  destroy(): void {
    this.blink?.remove();
    this.blink = null;
    for (const p of [this.ship, this.wet, this.shade]) p?.destroy();
    for (const t of this.labels) t.destroy();
    this.labels.length = 0;
    for (const o of [this.plate, this.frame, this.dot, this.light]) o?.destroy();
    this.btn.destroy();
  }
}
