// ストアの殴り込みのタブのいちばん下の「改装の道」（v0.13.8。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップ」「購入済みの艦種を選んだ場合はその艦種にチェンジ」）:
// 艦級 5 つの札。今のドックから見て 出撃する艦（青）・持っている艦級（無料で替える）・次の改装（値段か、足りない割合の帯）・先の改装（錠）・選ばなかった最終段。艦はみな同じ縮尺＝先の艦ほど大きい。
// 札は前の艦級のタブも兼ねる: 強化の段の合計と、交換できる強化のある艦級の点・見せている艦級の上の ▲。状態と押した時の決めは ui/store-path-model。主ボタンが行う札だけ太い琥珀の枠。
// 物は作る時に 1 回（§7）。色・字・枠を替えるのは、ドックか選びが替わった時だけ。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { PATH_ART_K, markRef, pathPieces, plateRef, shipPiece, tierPiece, type PathMark } from '../assets/store-path-paint';
import { DEPTH } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../config/store-dock-config';
import { PORT_IN_SERVICE_JA, PORT_NEXT_REFIT_JA, PORT_NOT_CHOSEN_JA, PORT_OR_JA, PORT_PATH as P, PORT_SWAP_JA, portPathGap, portPathRect, portWide } from '../config/store-port-config';
import { PORT_COL, STORE_RAID_LOCKED_JA, STORE_SKIN_PATH, STORE_SKIN_PATH_ON, storeRaidChipSubJa } from '../config/store-raid-config';
import { STAGE_AMBER, STAGE_BLUE, STAGE_COL, type StageRect } from '../config/store-stage-config';
import { RAID_TIER_IDS, type RaidTierId } from '../core/raid-refit';
import { DOCK_EN } from '../i18n/en/store';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import { PORT_EN } from '../i18n/en/store-stage';
import { isEn, pick } from '../i18n/lang';
import { MenuButton } from './menu-ui';
import { StoreLabel } from './store-label';
import type { PathCard } from './store-path-model';
import { StorePic } from './store-pic';
import { storePtsText } from './store-raid-parts';
import type { StoreRaidChipSum } from './store-track-entries';

/** 札 1 枚の物 */
interface Card {
  readonly r: StageRect;
  readonly ship: StorePic;
  readonly plate: StorePic;
  readonly strip: Phaser.GameObjects.Rectangle;
  readonly top: Phaser.GameObjects.Rectangle;
  readonly track: Phaser.GameObjects.Rectangle;
  readonly gauge: Phaser.GameObjects.Rectangle;
  readonly mark: StorePic;
  /** 名と右上の字（強化の段の合計・未到達・次の改装）と、その元の字 */
  readonly name: StoreLabel;
  readonly level: StoreLabel;
  readonly title: string;
  readonly sum: string;
  readonly sumColor: string;
  readonly open: boolean;
  readonly buy: boolean;
  /** 帯の字: ふつう（影あり）と太字（影なし＝琥珀の上でも読める）。使う方だけ初めて使う時に作る（字の絵の数を増やさない） */
  readonly words: [StoreLabel | null, StoreLabel | null];
}

export class StorePath {
  /** 艦級の札（RAID_TIER_IDS の順。ヘッドレスの道具が raid.chips.N を押す） */
  readonly chips: MenuButton[] = [];
  private readonly cards: Card[] = [];
  /** 札の間の矢印 3 つと「か」 */
  private readonly arrows: StorePic[] = [];
  private readonly or: StoreLabel;
  private readonly notch: StorePic;
  private readonly labels: StoreLabel[] = [];
  private readonly shapes: Phaser.GameObjects.GameObject[] = [];
  private readonly pics: StorePic[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly art: StoreArtQueue,
    data: GameData,
    width: number,
    sums: readonly StoreRaidChipSum[],
    onTap: (k: number) => void,
  ) {
    art.want(pathPieces(scene, width), () => undefined);
    const wide = portWide(width);
    const gap = portPathGap(width);
    RAID_TIER_IDS.forEach((t, k) => {
      const r = portPathRect(k, width);
      const mid = r.x + r.w / 2;
      const sy = r.y + P.stripDy;
      this.chips.push(new MenuButton(scene, { ...r, title: '', titlePx: P.namePx, align: 'center', name: `class-${t}`, skin: STORE_SKIN_PATH, bare: true }, () => onTap(k)));
      const { level, levels, open, buy } = sums[k]!;
      const sub = isEn() ? (open ? STORE_RAID_EN.chipSub(level, levels) : t === 'dd' ? DOCK_EN.empty : STORE_RAID_EN.locked) : open ? storeRaidChipSubJa(level, levels) : t === 'dd' ? DOCK_EMPTY_JA : STORE_RAID_LOCKED_JA;
      const right = r.x + r.w - P.levelDx;
      const sumColor = !open ? PORT_COL.dimText : level === levels ? STAGE_COL.gold : STAGE_COL.soft;
      const lw = this.label(right, r.y + P.nameDy + 1, P.levelPx, sumColor, { align: 'right', v: 'mid' });
      if (buy) this.shape(scene.add.circle(right - lw.set(sub) - 10, r.y + P.nameDy, P.dotR, STAGE_AMBER, 1).setDepth(DEPTH.hud + 1).setName(`class-dot-${t}`));
      const name = this.label(r.x + P.nameDx, r.y + P.nameDy, P.namePx, STAGE_COL.text, { bold: true, v: 'mid', name: `class-${t}` });
      const bar = (y: number, h: number, c: number, a: number, d: number): Phaser.GameObjects.Rectangle => this.shape(scene.add.rectangle(r.x, y, r.w, h, c, a).setOrigin(0, 0).setDepth(DEPTH.hud - 2 + d));
      this.cards.push({
        r, name, level: lw, title: isEn() ? (wide ? DOCK_EN.cls[t] : STORE_RAID_EN.cls[t]) : DOCK_CLASS_JA[t], sum: sub, sumColor, open, buy,
        plate: this.pic(r.x, r.y, DEPTH.hud - 3),
        ship: this.pic(mid, r.y + P.shipDy, DEPTH.hud - 2),
        strip: bar(sy, P.stripH, PORT_COL.darkFill, 0.94, 0.2),
        top: bar(sy, 2, STAGE_AMBER, 0.8, 0.3),
        track: bar(sy + P.stripH - 4, 4, PORT_COL.gauge, 0.2, 0.3),
        gauge: bar(sy + P.stripH - 4, 4, PORT_COL.gaugeOn, 1, 0.4),
        mark: this.pic(mid, sy + P.stripH / 2, DEPTH.hud + 1),
        words: [null, null],
      });
      if (k > 0 && k < 4) this.arrows.push(this.pic(r.x - gap / 2, r.y + r.h / 2, DEPTH.hud).set(markRef('arrow'), (img) => void img.setScale((wide ? 1 : P.arrow[0] / P.arrow[1]) / PATH_ART_K)));
    });
    this.or = this.label(this.cards[4]!.r.x - gap / 2, P.y + P.h / 2, P.orPx[wide ? 1 : 0], STAGE_COL.soft, { bold: true, align: 'center', v: 'mid' });
    this.or.set(pick(PORT_OR_JA, PORT_EN.or));
    // ▲ は札の下（選んだ札の枠が上に乗る）。先は帯の下の青い線に触れる
    this.notch = this.pic(0, P.y + 1, DEPTH.hud - 3.5).set(markRef('notch'), (img) => void img.setOrigin(0.5, 1).setScale(1 / PATH_ART_K).setTint(STAGE_BLUE));
    // 艦の絵: 元の絵が無い段は先に 1 コマで描き、次のコマで札の大きさへ縮める
    RAID_TIER_IDS.forEach((t, k) => {
      art.want(tierPiece(scene, data, t), () => undefined);
      this.cards[k]!.ship.set(shipPiece(scene, data, t, 'path', width), (img) => void img.setScale(1 / PATH_ART_K));
    });
  }

  /** 今のドックの道を見せる: armed は主ボタンが行う札（次の改装か替える先。無ければ null）・shown は強化を見せている艦級 */
  show(cards: readonly PathCard[], armed: RaidTierId | null, shown: number, points: number): void {
    cards.forEach((c, k) => this.card(this.cards[k]!, this.chips[k]!, c, c.tier === armed, points));
    this.arrows.forEach((a, i) => {
      const s = cards[i + 1]!.state;
      a.img.setTint(s === 'service' || s === 'owned' ? STAGE_BLUE : s === 'next' ? STAGE_AMBER : PORT_COL.arrow);
    });
    this.or.color(cards[3]!.state === 'next' ? STAGE_COL.amber : PORT_COL.later);
    const r = this.cards[shown]?.r;
    this.notch.show(r !== undefined);
    if (r) this.notch.img.setPosition(r.x + r.w / 2, r.y + 1);
  }

  private card(o: Card, chip: MenuButton, c: PathCard, armed: boolean, points: number): void {
    const mine = c.state === 'service' || c.state === 'owned';
    const next = c.state === 'next';
    const fill = armed && (c.ok || c.state === 'owned'); // 帯を琥珀で塗る（今押せば進む）
    chip.setSelected(false);
    chip.setSkin(c.state === 'service' ? STORE_SKIN_PATH_ON : STORE_SKIN_PATH);
    chip.setSelected(armed);
    o.plate.set(plateRef(c.state === 'service' ? 'on' : next ? 'next' : 'off'), (img) => void img.setOrigin(0, 0).setDisplaySize(o.r.w, o.r.h));
    o.ship.alpha(mine ? 1 : next ? P.nextA : P.laterA).img.setTint(mine || next ? 0xffffff : PORT_COL.laterShip);
    // 次の改装の艦級の強化がまだ開いていない時は「未到達」でなく「次の改装」（いま買える札に「錠」と言わない）
    const goal = next && !o.open && !c.locked && c.tier !== 'dd';
    const lw = o.level.set(goal ? pick(PORT_NEXT_REFIT_JA, PORT_EN.nextRefit) : o.sum, Infinity, 0, goal ? STAGE_COL.amber : o.sumColor);
    o.name.set(o.title, o.r.w - 24 - lw - (o.buy ? 20 : 4), 0.8, mine || next ? STAGE_COL.text : PORT_COL.lockedText);
    if (fill) o.strip.setFillStyle(PORT_COL.gold, 1);
    else if (c.state === 'service') o.strip.setFillStyle(PORT_COL.serviceFill, 0.95);
    else if (c.ok) o.strip.setFillStyle(PORT_COL.buyFill, 1);
    else o.strip.setFillStyle(PORT_COL.darkFill, 0.94);
    o.top.setVisible(c.ok && !armed);
    const short = next && !c.ok && !c.locked;
    o.track.setVisible(short);
    o.gauge.setVisible(short).setScale(short ? Math.max(0.001, Math.min(1, points / c.price)) : 1, 1);

    const s = c.state === 'service' ? pick(PORT_IN_SERVICE_JA, PORT_EN.inService) : c.state === 'owned' ? pick(PORT_SWAP_JA, PORT_EN.swap) : c.state === 'gone' ? pick(PORT_NOT_CHOSEN_JA, PORT_EN.notChosen) : storePtsText(c.price);
    const lock = c.state === 'later' || c.locked;
    const mark: PathMark | null = c.state === 'service' ? 'check' : lock ? 'lock' : null;
    const cy = o.r.y + P.stripDy + P.stripH / 2 - (short ? 2 : 0);
    const mid = o.r.x + o.r.w / 2 + (mark ? 8 : 0);
    const strong = fill || (next && !c.locked) ? 1 : 0;
    const color = fill ? STAGE_COL.ink : c.state === 'service' ? STAGE_COL.blue : c.state === 'owned' ? PORT_COL.ownText : c.state === 'gone' ? PORT_COL.dimText : c.ok ? STAGE_COL.price : next && !c.locked ? STAGE_COL.text : PORT_COL.laterText;
    o.words[1 - strong]?.show(false);
    const t = (o.words[strong] ??= this.label(mid, cy, P.stripPx, color, { align: 'center', v: 'mid', ...(strong ? { bold: true, flat: true } : { blur: 4 }) }));
    const w = t.show(true).move(mid, cy).set(s, o.r.w - 40, 0, color);
    o.mark.show(mark !== null);
    if (!mark) return;
    o.mark.set(markRef(mark), (img) => void img.setScale(1 / PATH_ART_K)).img.setPosition(o.r.x + o.r.w / 2 - w / 2 - 6, cy).setTint(mark === 'check' ? STAGE_BLUE : PORT_COL.lockTint);
  }

  private pic(x: number, y: number, depth: number): StorePic {
    const p = new StorePic(this.scene, this.art, x, y, depth);
    this.pics.push(p);
    return p;
  }
  private label(...a: [x: number, y: number, px: number, color: string, o?: ConstructorParameters<typeof StoreLabel>[5]]): StoreLabel {
    const t = new StoreLabel(this.scene, ...a);
    this.labels.push(t);
    return t;
  }
  private shape<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.shapes.push(o);
    return o;
  }

  destroy(): void {
    for (const x of [...this.chips, ...this.pics, ...this.labels, ...this.shapes]) x.destroy();
    this.chips.length = this.pics.length = this.labels.length = this.shapes.length = this.cards.length = this.arrows.length = 0;
  }
}

