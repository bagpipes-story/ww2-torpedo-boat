// ストアの上の段（v0.13.7。2 つのタブで同じ）: タブ 2 つ（2 行目は今の点で交換できる数〔琥珀〕か持っている数）か題「ストア」・ビルド番号と保存の一言・財布の板・右上の戻る・
// 保存できなかった一言。タブの中身は StoreTabView（ui/store-view）が描く。
// 財布の下の一言は 点がどこから来るか →「→ N 点」（1 回目の押し）→「−N 点」（交換の後。数は 50 ms ずつ 12 回で減る）。物は作る時に 1 回・update なし（§7）。文は呼ぶ側が今の言語で渡す物と pick の語。
import type Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import { STORE_TAB_ALLY_JA, STORE_TAB_GEAR_JA, STORE_TITLE_JA } from '../config/store-layout-config';
import { storeRaidAfterJa, storeRaidSpentJa } from '../config/store-raid-config';
import {
  STAGE_BACK_PX, STAGE_BLUE, STAGE_COL, STAGE_EARN_CLOSED_JA, STAGE_EARN_JA, STAGE_M, STAGE_MS, STAGE_NOTICE as N, STAGE_NOTICE_DOCK, STAGE_OWNED_TAG_JA, STAGE_SAVE, STAGE_TAB_PX, STAGE_TAB_SUB_PX, STAGE_TAB_Y, STAGE_TITLE,
  STAGE_UNIT_JA, STAGE_WALLET as P, STAGE_WORD_PAD, STORE_SKIN_TAB_ON, stageBackRect, stageSaveBox, stageTabRect, stageWalletRect, type StageRect,
} from '../config/store-stage-config';
import { HUD_COLOR, HUD_COLOR_STRONG } from '../config/ui-config';
import { TITLE_MIN_PX, TITLE_SKIN_GLASS, type TitleSkin } from '../config/title-layout-config';
import { STORE_EN } from '../i18n/en/store';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import { STORE_STAGE_EN } from '../i18n/en/store-stage';
import { isEn, pick } from '../i18n/lang';
import { MenuButton, addBuildLabel } from './menu-ui';
import { STORE_TABS, type StoreTab } from './store-entries';
import { storeNoteLines, storeNoticeLines } from './store-info-layout';
import { StoreLabel, type StoreLabelOpts } from './store-label';
import { formatPoints } from './store-texts';

export interface StoreShellOpts {
  readonly tab: StoreTab;
  /** 殴り込みが開いている端末（タブを出す。閉じていれば題「ストア」） */
  readonly tabs: boolean;
  /** タブの 2 行目と、交換できる物があるか（琥珀）。STORE_TABS の順 */
  readonly subs: readonly [string, string];
  readonly hot: readonly [boolean, boolean];
  readonly points: number;
  readonly back: string;
  /** 保存の場所の一言（1 行の文。ここで 2 行に切る） */
  readonly note: string;
}

const SKIN_HOT: TitleSkin = { ...TITLE_SKIN_GLASS, subText: STAGE_COL.amber };
const SKIN_ON_HOT: TitleSkin = { ...STORE_SKIN_TAB_ON, subText: STAGE_COL.amber };
/** 「−N 点」を出しておく ms（数が減り終わってから少し） */
const SPENT_MS = 1800;

export class StoreShell {
  readonly tabs: MenuButton[] = [];
  readonly back: MenuButton;
  private readonly labels: StoreLabel[] = [];
  private readonly plate: Phaser.GameObjects.Graphics;
  private readonly build: Phaser.GameObjects.Text;
  private readonly number: StoreLabel;
  private readonly caption: StoreLabel;
  private readonly afterNote: StoreLabel;
  private readonly numberW: number;
  private count?: Phaser.Time.TimerEvent;
  private restore?: Phaser.Time.TimerEvent;
  private box?: Phaser.GameObjects.Graphics;
  private readonly boxLabels: StoreLabel[] = [];
  /** 一言の箱の上端・高さ・1 行目（タブごと） */
  private readonly boxAt: { readonly y: number; readonly h: number; readonly textY: number };

  constructor(private readonly scene: Phaser.Scene, private readonly width: number, o: StoreShellOpts, on: { tab(t: StoreTab): void; back(): void }) {
    const W = width;
    this.boxAt = o.tab === 'ally' ? STAGE_NOTICE_DOCK : N;
    this.build = addBuildLabel(scene);
    if (o.tabs) {
      STORE_TABS.forEach((t, i) => {
        const sel = t === o.tab;
        const title = t === 'ally' ? pick(STORE_TAB_ALLY_JA, STORE_EN.tabAlly) : pick(STORE_TAB_GEAR_JA, STORE_EN.tabGear);
        const skin = sel ? (o.hot[i] ? SKIN_ON_HOT : STORE_SKIN_TAB_ON) : o.hot[i] ? SKIN_HOT : TITLE_SKIN_GLASS;
        const r = stageTabRect(i, W);
        const b = new MenuButton(scene, { ...r, title: '', titlePx: STAGE_TAB_PX, align: 'center', skin, bare: true, name: `store-tab-${t}` }, () => on.tab(t));
        b.setSelected(sel);
        this.tabs.push(b);
        this.word(r, STAGE_TAB_Y[0], STAGE_TAB_PX, title, skin.text ?? HUD_COLOR_STRONG);
        this.word(r, STAGE_TAB_Y[1], STAGE_TAB_SUB_PX, o.subs[i] ?? '', skin.subText ?? HUD_COLOR);
      });
    } else this.label(STAGE_TITLE.x, STAGE_TITLE.y, STAGE_TITLE.px, STAGE_COL.name, { bold: true, v: 'mid', blur: 8 }).set(pick(STORE_TITLE_JA, STORE_EN.title));
    const br = stageBackRect(W);
    this.back = new MenuButton(scene, { ...br, title: '', titlePx: STAGE_BACK_PX, align: 'center', skin: TITLE_SKIN_GLASS, bare: true, name: 'store-back' }, on.back);
    this.word(br, br.h / 2 + 1, STAGE_BACK_PX, o.back, TITLE_SKIN_GLASS.text ?? HUD_COLOR_STRONG);

    // ビルド番号（ほかの画面と同じ所）は、タブと財布の間に入らない長い枝の名の時だけ縮める
    const save = stageSaveBox(W);
    const wallet = stageWalletRect(W);
    const room = 2 * Math.min(W / 2 - (save.cx - save.w / 2), wallet.x - 8 - W / 2);
    if (this.build.width > room) this.build.setScale(Math.max(0.8, room / this.build.width));
    storeNoteLines(o.note, save.w, STAGE_SAVE.px).forEach((s, i) => this.label(save.cx, STAGE_SAVE.y + i * STAGE_SAVE.lineH, STAGE_SAVE.px, STAGE_COL.note, { align: 'center' }).set(s, save.w, STAGE_SAVE.minK));

    // 財布の板
    this.plate = scene.add.graphics().setDepth(DEPTH.hud);
    this.plate.fillStyle(0x071220, P.plateA).fillRect(wallet.x, wallet.y, wallet.w, wallet.h).lineStyle(2, STAGE_BLUE, 0.42).strokeRect(wallet.x, wallet.y, wallet.w, wallet.h);
    const right = wallet.x + wallet.w - P.padR;
    const unit = this.label(right, P.unitY, P.unitPx, STAGE_COL.soft, { align: 'right', v: 'bottom' });
    const uw = unit.set(pick(STAGE_UNIT_JA, STORE_STAGE_EN.unit));
    const tagW = isEn() ? 0 : this.label(wallet.x + P.padL, P.tagY, P.tagPx, STAGE_COL.soft).set(STAGE_OWNED_TAG_JA) + 8;
    this.numberW = right - uw - P.unitGap - wallet.x - P.padL - tagW;
    this.number = this.label(right - uw - P.unitGap, P.numY, P.numPx, STAGE_COL.points, { bold: true, align: 'right', v: 'bottom', blur: 8 });
    this.caption = this.label(right, P.capY, P.capPx, STAGE_COL.soft, { align: 'right' });
    this.caption.set(o.tabs ? pick(STAGE_EARN_JA, STORE_STAGE_EN.earn) : pick(STAGE_EARN_CLOSED_JA, STORE_STAGE_EN.earnClosed), wallet.w - 2 * P.padR);
    this.afterNote = this.label(right, P.afterY, P.afterPx, STAGE_COL.blue, { bold: true, align: 'right' }).show(false);
    this.points(o.points);
  }

  /** ボタンの中の字（中央・上端から dy。字の左上は画素に合う＝MenuButton の題は半画素に乗って少しにじむので使わない） */
  private word(r: StageRect, dy: number, px: number, text: string, color: string): void {
    this.label(r.x + r.w / 2, r.y + dy, px, color, { align: 'center', v: 'mid', flat: true }).set(text, r.w - 2 * STAGE_WORD_PAD, TITLE_MIN_PX / px);
  }
  private label(x: number, y: number, px: number, color: string, opts: StoreLabelOpts = {}): StoreLabel {
    const t = new StoreLabel(this.scene, x, y, px, color, opts);
    this.labels.push(t);
    return t;
  }
  private points(n: number): void {
    this.number.set(formatPoints(n), this.numberW, 0.6);
  }
  private note(text: string, color: string): void {
    this.restore?.remove(false);
    this.restore = undefined;
    this.caption.show(text === '');
    this.afterNote.show(text !== '').set(text, Infinity, 0, color);
  }

  /** 1 回目の押し: 交換の後の点「→ N 点」（null で元の一言へ） */
  after(points: number | null): void {
    if (points === null) return this.note('', STAGE_COL.blue);
    this.note(isEn() ? STORE_RAID_EN.after(points, formatPoints(points)) : storeRaidAfterJa(formatPoints(points)), STAGE_COL.blue);
  }

  /** 交換の後（作り直した画面で 1 回）: from から price だけ数が減り、「−N 点」を少しの間出す */
  spend(from: number, price: number): void {
    this.note(isEn() ? STORE_RAID_EN.spent(price, formatPoints(price)) : storeRaidSpentJa(formatPoints(price)), STAGE_COL.amber);
    this.points(from);
    let k = 0;
    this.count?.remove(false);
    this.count = this.scene.time.addEvent({
      delay: STAGE_MS.countStep,
      repeat: STAGE_MS.countSteps - 1,
      callback: () => this.points(from - Math.round((price * ++k) / STAGE_MS.countSteps)),
    });
    this.restore = this.scene.time.delayedCall(SPENT_MS, () => this.note('', STAGE_COL.blue));
  }

  /** 保存できなかった一言（主ボタンの上。'' で消す＝次に押した時） */
  notice(text: string): void {
    this.box?.destroy();
    this.box = undefined;
    for (const t of this.boxLabels) t.destroy();
    this.boxLabels.length = 0;
    if (text === '') return;
    const depth = DEPTH.hud + 3;
    const { y, h, textY } = this.boxAt;
    this.box = this.scene.add.graphics().setDepth(depth);
    let w = 0;
    storeNoticeLines(text).forEach((s, i) => {
      const t = new StoreLabel(this.scene, 0, textY + i * N.lineH, N.px, N.text, { v: 'mid', depth: depth + 0.1 });
      w = Math.max(w, t.set(s));
      this.boxLabels.push(t);
    });
    const x = this.width - STAGE_M - w - N.padX;
    for (const t of this.boxLabels) t.move(x + N.textDx);
    this.box.fillStyle(N.fill, N.fillA).fillRect(x, y, w + N.padX, h).lineStyle(2, N.stroke, 1).strokeRect(x, y, w + N.padX, h).fillStyle(N.stroke, 1).fillRect(x, y, N.bar, h);
  }

  destroy(): void {
    this.count?.remove(false);
    this.restore?.remove(false);
    this.notice('');
    for (const b of this.tabs) b.destroy();
    this.tabs.length = 0;
    this.back.destroy();
    for (const t of this.labels) t.destroy();
    this.labels.length = 0;
    this.plate.destroy();
    this.build.destroy();
  }
}
