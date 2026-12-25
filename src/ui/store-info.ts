// ストアの説明の列（v0.13.7。2 つのタブで同じ組み）: 見出し（種類の印と名・「次の目標」）・名（「A → B」は 2 つの字）・効きの数・説明の文（全部。入る一番大きい字の段で折る）・注意と使う所。
// 物は作る時に 1 回だけ。show は品を選んだ時だけ（替わった字だけ描き直す）。文は呼ぶ側が今の言語で渡す。
import type Phaser from 'phaser';
import { ensureStoreGlyphs, storeGlyphKey } from '../assets/store-gear-misc';
import { DEPTH } from '../config/game-config';
import { STORE_GOAL_JA, type StoreCat } from '../config/store-gear-config';
import { STAGE_AMBER, STAGE_COL, STAGE_INFO as I, STAGE_STAT } from '../config/store-stage-config';
import { STORE_STAGE_EN } from '../i18n/en/store-stage';
import { pick } from '../i18n/lang';
import type { StoreStat } from './store-gains';
import { fitBody, layoutName } from './store-info-layout';
import { StoreLabel, StoreNextTag } from './store-label';
import { StoreStatRow } from './store-stat-row';

export type { StoreStat } from './store-gains';

export interface StoreInfoView {
  /** 見出し「機関・燃料」 */
  readonly meta: string;
  readonly glyph?: StoreCat;
  /** 次の目標（琥珀の「次の目標」。今の点で交換できる物が無い間だけ） */
  readonly next?: boolean;
  /** 名。2 つなら「前 → 後」 */
  readonly name: string | readonly [string, string];
  readonly stats: readonly StoreStat[];
  /** 良くなる値の色（既定は琥珀。装着中は STAGE_COL.gainOn） */
  readonly accent?: string;
  readonly text: string;
  /** 本文の上端（既定 271。間に絵や段の升を挟む時）と、本文・注意・使う所に使える高さ */
  readonly textY?: number;
  readonly textH: number;
  /** 本文の下の注意（18 px・琥珀。ご褒美の条件は金） */
  readonly warn?: string;
  readonly warnColor?: string;
  /** 使う所（16 px） */
  readonly where?: string;
}

export class StoreInfo {
  readonly meta: StoreLabel;
  private readonly glyph: Phaser.GameObjects.Image;
  private readonly next: StoreNextTag;
  private readonly nameA: StoreLabel;
  private readonly nameB: StoreLabel;
  private readonly arrow: StoreLabel;
  private readonly stats: StoreStatRow;
  /** 字の段ごとの本文（段の数だけ作り、使う段だけ見せる＝選ぶたびに物を作らない） */
  private readonly body = new Map<number, StoreLabel>();
  private readonly warn: StoreLabel;
  private readonly where: StoreLabel;

  constructor(private readonly scene: Phaser.Scene, private readonly x: number, private readonly w: number, toPx: number = STAGE_STAT.toPx) {
    ensureStoreGlyphs(scene);
    this.glyph = scene.add.image(x + 11, I.metaY + 12, storeGlyphKey('torp')).setDisplaySize(I.glyph + 2, I.glyph + 2).setTint(STAGE_AMBER).setDepth(DEPTH.hud + 1).setVisible(false);
    this.meta = new StoreLabel(scene, x, I.metaY, I.metaPx, STAGE_COL.amber);
    this.next = new StoreNextTag(scene, pick(STORE_GOAL_JA, STORE_STAGE_EN.goal)).show(false);
    const name = (color: string, px: number = I.namePx): StoreLabel => new StoreLabel(scene, x, I.nameY, px, color, { bold: true, v: 'mid', blur: 9 });
    this.nameA = name(STAGE_COL.name);
    this.nameB = name(STAGE_COL.to);
    this.arrow = name(STAGE_COL.amber, Math.round(I.namePx * I.arrowK));
    this.stats = new StoreStatRow(scene, x, I.statY, w, toPx);
    this.warn = new StoreLabel(scene, x, 0, I.warnPx, STAGE_COL.amber);
    this.where = new StoreLabel(scene, x, 0, I.wherePx, STAGE_COL.soft);
  }

  /** 選んだ物の説明に替える。空いた所の上端の y を返す */
  show(v: StoreInfoView): number {
    const mx = this.x + (v.glyph ? I.glyphDx : 0);
    this.glyph.setVisible(v.glyph !== undefined);
    if (v.glyph) this.glyph.setTexture(storeGlyphKey(v.glyph)).setDisplaySize(I.glyph + 2, I.glyph + 2);
    const room = this.x + this.w - mx - (v.next ? I.nextGap + this.next.width : 0);
    const mw = this.meta.move(mx).set(v.meta, room, 0.8);
    this.next.show(v.next === true).place(mx + mw + I.nextGap, I.metaY + 1);
    this.showName(v.name);
    this.stats.show(v.stats, v.accent ?? STAGE_COL.gain);

    const y = v.textY ?? I.bodyY;
    const warnH = v.warn ? I.warnLh + 1 : 0;
    const whereH = v.where ? I.whereLh + 2 : 0;
    const f = fitBody(v.text, this.w, v.textH - warnH - whereH);
    for (const [px, t] of this.body) t.show(px === f.px);
    let t = this.body.get(f.px);
    if (!t) {
      t = new StoreLabel(this.scene, this.x, y, f.px, STAGE_COL.body, { lineH: f.lh });
      this.body.set(f.px, t);
    }
    t.set(f.lines.join('\n'));
    t.move(this.x, y);
    let end = y + f.h + I.bodyGap;
    end = this.tail(this.warn, v.warn, end, I.warnLh, v.warnColor ?? STAGE_COL.amber);
    return this.tail(this.where, v.where, end + (v.where ? 1 : 0), I.whereLh, STAGE_COL.soft);
  }

  private showName(name: string | readonly [string, string]): void {
    const two = typeof name === 'string' ? null : name;
    const wa = this.nameA.set(two ? two[0] : (name as string), Infinity, 0, two ? STAGE_COL.from : STAGE_COL.name);
    const wb = this.nameB.show(two !== null).set(two ? two[1] : '');
    const wr = this.arrow.show(two !== null).set(two ? '→' : '');
    const at = layoutName(two ? [wa, wb] : [wa], wr, this.x, this.w);
    this.nameA.scale(at.k);
    if (!two) return;
    this.arrow.scale(at.k);
    this.arrow.move(at.arrowX);
    this.nameB.scale(at.k);
    this.nameB.move(at.xs[1]!);
  }

  /** 本文の下の 1 行（無ければ隠す）。次の行の上端を返す */
  private tail(t: StoreLabel, text: string | undefined, y: number, lh: number, color: string): number {
    t.show(Boolean(text));
    if (!text) return y;
    t.set(text, this.w, 0, color);
    t.move(this.x, y);
    return y + lh;
  }

  destroy(): void {
    for (const t of [this.meta, this.nameA, this.nameB, this.arrow, this.warn, this.where, ...this.body.values()]) t.destroy();
    this.body.clear();
    this.glyph.destroy();
    this.next.destroy();
    this.stats.destroy();
  }
}
