// ストアの画面の字の箱を、画面と同じ置き方（config/store-stage-config・store-port-config・ui/store-info-layout）と字の幅の見積もりから組む（tests/store-stage の網。Phaser なし）。
// 画面の字の置き方と 1 対 1: 上の段（ui/store-shell）・説明の列（ui/store-info・store-stat-row）・主ボタン（ui/store-actions）は同じ関数と定数、タブの中身は spec §2・§7 の数。
import { gameData } from '../src/config/game-data';
import { getStoreCatalogue } from '../src/config/store-data';
import {
  STORE_BOAT_NAME, STORE_CATEGORY, STORE_CATS, STORE_CAT_JA, STORE_FITS_JA, STORE_GOAL_JA, STORE_STANDING_GUNS, STORE_WORKS_JA, storeCatIndex, storeMissionNoJa, storeShownBoat, storeShownBoatJa, storeStandingJa,
} from '../src/config/store-gear-config';
import { STORE_CONFIRM_JA, STORE_HINT_JA, STORE_SAVE_FAILED_JA, STORE_TITLE_JA } from '../src/config/store-layout-config';
import {
  GEAR_BODY, GEAR_CAPTION, GEAR_CARD, GEAR_FITS, GEAR_RAIL, GEAR_WORKS, STAGE_ACTION as A, STAGE_BODY_PX, STAGE_EARN_CLOSED_JA, STAGE_EARN_JA, STAGE_INFO as I, STAGE_M, STAGE_NOTICE as N, STAGE_OWNED_TAG_JA, STAGE_SAVE, STAGE_STAT as S,
  STAGE_TITLE, STAGE_WALLET as P, gearGeo, gearRailInner, gearRailRect, gearWorksW, stageActionRect, stageBackRect, stageBuyCountJa, stageFleetJa, stageGearOwnedJa, stageSaveBox, stageTabRect, stageWalletRect, type StageRect,
} from '../src/config/store-stage-config';
import { gearBuyable, nextGear } from '../src/core/store-next';
import { stripCardX, stripGeo, stripHidden, stripOrder, stripReveal } from '../src/core/store-strip';
import type { StoreState } from '../src/core/store';
import { STORE_EN, STORE_SHORT_EN } from '../src/i18n/en/store';
import { STORE_STAGE_EN } from '../src/i18n/en/store-stage';
import { storeEntryAction, storeEntriesOf, type StoreEntry } from '../src/ui/store-entries';
import { storeEntriesOfEn, storeEntryActionEn } from '../src/ui/store-entries-en';
import { captionRoom } from '../src/ui/store-gear-layout';
import { storeFitCells, storeGains, storeGearMissions, storeWorkCells, type StoreStat } from '../src/ui/store-gains';
import { storeGainsEn } from '../src/ui/store-gains-en';
import { fitBody, layoutName, layoutStats, statText, storeMissionText, storeNoteLines, storeNoticeLines } from '../src/ui/store-info-layout';
import { storeActionView } from '../src/ui/store-action-view';
import { estimateTextPx, formatPoints } from '../src/ui/store-texts';

export interface Box {
  readonly s: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly px: number;
}
/** 任務の id → 任務の選択画面の番号 */
const NOS = new Map(storeGearMissions(gameData).map((m) => [m.id, m.no]));
const memo = new Map<string, number>();
/** 太字も Menlo は同じ幅（等幅） */
export const est = (s: string, px: number): number => {
  let em = memo.get(s);
  if (em === undefined) memo.set(s, (em = estimateTextPx(s, 1)));
  return em * px;
};
export interface TextOpts {
  readonly align?: 'left' | 'center' | 'right';
  readonly v?: 'top' | 'mid' | 'bottom';
  readonly maxW?: number;
  readonly minK?: number;
  readonly k?: number;
}

/** 字を 1 つずつ溜める（v は StoreLabel と同じ: y が字の上端・真ん中・下端） */
export class Page {
  readonly boxes: Box[] = [];
  constructor(readonly W: number, readonly en: boolean) {}
  text(s: string, x: number, y: number, px: number, o: TextOpts = {}): number {
    if (s === '') return 0;
    const w0 = est(s, px);
    const k = o.k ?? (o.maxW !== undefined && w0 > o.maxW ? Math.max(o.minK ?? 0, o.maxW / w0) : 1);
    const w = w0 * k;
    const h = px * k * 0.94;
    const mid = y + (o.v === 'mid' ? 0 : o.v === 'bottom' ? -0.58 * px * k : 0.58 * px * k);
    this.boxes.push({ s, x: o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x, y: mid - h / 2, w, h, px: px * k });
    return w;
  }
}

export interface ShellView {
  readonly tabs: boolean;
  readonly subs: readonly [string, string];
  readonly points: number;
  readonly note: string;
  readonly back: string;
  /** 1 回目の押しの後の点 */
  readonly after?: number;
}
const T = (p: Page, ja: string, en: string): string => (p.en ? en : ja);
const pts = (p: Page, n: number): string => T(p, `${formatPoints(n)} 点`, `${formatPoints(n)} pts`);

export function shellBoxes(p: Page, v: ShellView): void {
  const W = p.W;
  const mid = (r: StageRect): number => r.x + r.w / 2;
  if (v.tabs) {
    [T(p, '艇の装備', STORE_EN.tabGear), T(p, '殴り込み', STORE_EN.tabAlly)].forEach((s, i) => {
      const r = stageTabRect(i, W);
      p.text(s, mid(r), 38, 24, { align: 'center', v: 'mid', maxW: r.w - 16, minK: 16 / 24 });
      p.text(v.subs[i]!, mid(r), 70, 17, { align: 'center', v: 'mid', maxW: r.w - 16, minK: 16 / 17 });
    });
  } else p.text(T(p, STORE_TITLE_JA, STORE_EN.title), STAGE_TITLE.x, STAGE_TITLE.y, STAGE_TITLE.px, { v: 'mid' });
  p.text('main@0123456', W / 2, 24, 18, { align: 'center' });
  const save = stageSaveBox(W);
  storeNoteLines(v.note, save.w, STAGE_SAVE.px).forEach((s, i) => p.text(s, save.cx, STAGE_SAVE.y + i * STAGE_SAVE.lineH, STAGE_SAVE.px, { align: 'center', maxW: save.w, minK: STAGE_SAVE.minK }));
  const b = stageBackRect(W);
  p.text(v.back, mid(b), b.y + b.h / 2, 23, { align: 'center', v: 'mid', maxW: b.w - 20 });
  const w = stageWalletRect(W);
  const right = w.x + w.w - P.padR;
  const uw = p.text(T(p, '点', 'pts'), right, P.unitY, P.unitPx, { align: 'right', v: 'bottom' });
  const tag = p.en ? 0 : p.text(STAGE_OWNED_TAG_JA, w.x + P.padL, P.tagY, P.tagPx) + 8;
  p.text(formatPoints(v.points), right - uw - P.unitGap, P.numY, P.numPx, { align: 'right', v: 'bottom', maxW: right - uw - P.unitGap - w.x - P.padL - tag, minK: 0.6 });
  if (v.after !== undefined) p.text(`→ ${pts(p, v.after)}`, right, P.afterY, P.afterPx, { align: 'right' });
  else p.text(v.tabs ? T(p, STAGE_EARN_JA, STORE_STAGE_EN.earn) : T(p, STAGE_EARN_CLOSED_JA, STORE_STAGE_EN.earnClosed), right, P.capY, P.capPx, { align: 'right', maxW: w.w - 2 * P.padR });
}

export interface InfoBoxView {
  readonly x: number;
  readonly w: number;
  readonly meta: string;
  readonly glyph?: boolean;
  readonly next?: boolean;
  readonly name: string | readonly [string, string];
  readonly stats: readonly StoreStat[];
  readonly text: string;
  readonly textY: number;
  readonly textH: number;
  readonly warn?: string;
  readonly where?: string;
  readonly toPx?: number;
}
/** 説明の列。空いた所の上端と、本文の段 */
export function infoBoxes(p: Page, v: InfoBoxView): { end: number; px: number; statRight: number; nameW: number } {
  const mx = v.x + (v.glyph ? I.glyphDx : 0);
  const nextS = T(p, STORE_GOAL_JA, STORE_STAGE_EN.goal);
  const nextW = est(nextS, I.nextPx) + 14;
  const mw = p.text(v.meta, mx, I.metaY, I.metaPx, { maxW: v.x + v.w - mx - (v.next ? I.nextGap + nextW : 0), minK: 0.8 });
  if (v.next) p.text(nextS, mx + mw + I.nextGap + nextW / 2, I.metaY + 13, I.nextPx, { align: 'center', v: 'mid' });
  const names = typeof v.name === 'string' ? [v.name] : [...v.name];
  const ws = names.map((s) => est(s, I.namePx));
  const at = layoutName(ws, est('→', Math.round(I.namePx * I.arrowK)), v.x, v.w);
  names.forEach((s, i) => p.text(s, at.xs[i]!, I.nameY, I.namePx, { v: 'mid', k: at.k }));
  if (names.length > 1) p.text('→', at.arrowX, I.nameY, Math.round(I.namePx * I.arrowK), { v: 'mid', k: at.k });
  const nameEnd = at.xs[names.length - 1]! + ws[names.length - 1]! * at.k;

  const base = I.statY + S.baseDy;
  const toPx = v.toPx ?? S.toPx;
  const cells = v.stats.map((s) => ({
    label: est(s.label, S.labelPx), from: s.from === null ? 0 : est(statText(s.from, s), S.fromPx), arrow: s.from === null ? 0 : est('→', S.arrowPx), to: est(statText(s.to, s), toPx), unit: est(s.unit, S.unitPx),
  }));
  const row = layoutStats(cells, v.x, v.w);
  v.stats.forEach((s, i) => {
    const c = row.cells[i]!;
    p.text(s.label, c.x, I.statY, S.labelPx);
    if (s.from !== null) {
      p.text(statText(s.from, s), c.x, base - S.smallUp, S.fromPx, { v: 'bottom', k: row.k });
      p.text('→', c.arrowX, base - S.smallUp, S.arrowPx, { v: 'bottom', k: row.ka });
    }
    p.text(statText(s.to, s), c.toX, base, toPx, { v: 'bottom', k: row.k });
    p.text(s.unit, c.unitX, base - S.smallUp, S.unitPx, { v: 'bottom', k: row.ku });
  });

  const f = fitBodyMemo(v.text, v.w, v.textH - (v.warn ? I.warnLh + 1 : 0) - (v.where ? I.whereLh + 2 : 0));
  f.lines.forEach((s, i) => p.text(s, v.x, v.textY + i * f.lh, f.px));
  let end = v.textY + f.h + I.bodyGap;
  if (v.warn) {
    p.text(v.warn, v.x, end, I.warnPx, { maxW: v.w });
    end += I.warnLh;
  }
  if (v.where) {
    p.text(v.where, v.x, end + 1, I.wherePx, { maxW: v.w });
    end += I.whereLh + 1;
  }
  return { end, px: f.px, statRight: row.right, nameW: nameEnd - v.x };
}
const bodies = new Map<string, ReturnType<typeof fitBody>>();
function fitBodyMemo(text: string, w: number, h: number): ReturnType<typeof fitBody> {
  const key = `${w}|${h}|${text}`;
  let f = bodies.get(key);
  if (!f) bodies.set(key, (f = fitBody(text, w, h)));
  return f;
}
export const SMALLEST_BODY = STAGE_BODY_PX[STAGE_BODY_PX.length - 1]!;

/** 主ボタン（見た目ごとの字の大きさ） */
export function actionBoxes(p: Page, look: 'gold' | 'glass' | 'short' | 'done' | 'reward', title: string, sub: string): void {
  const r = stageActionRect(p.W);
  const [a, b] = look === 'gold' ? [A.titlePx, A.subPx] : look === 'glass' ? [A.glassPx, A.glassSubPx] : look === 'short' ? [A.shortPx, A.shortSubPx] : look === 'done' ? [A.donePx, A.glassSubPx] : [A.rewardPx, A.rewardSubPx];
  const ys = look === 'short' ? [r.h / 2 - 18, r.h / 2 + 15] : look === 'reward' ? [30, 61] : [r.h / 2 - b * 0.72, r.h / 2 + a * 0.66];
  const cx = r.x + (look === 'reward' ? A.rewardCx : r.w / 2);
  const w = look === 'reward' ? A.rewardW : r.w - 20;
  p.text(title, cx, r.y + ys[0]!, a, { align: 'center', v: 'mid', maxW: w, minK: 16 / a });
  p.text(sub, cx, r.y + ys[1]!, b, { align: 'center', v: 'mid', maxW: w, minK: 16 / b });
}

/** 艇の装備のタブ 1 枚（sel は表の順の番号）。返すのは本文の段と終わり */
export function gearPage(W: number, en: boolean, s: StoreState, sel: number, o: { closed?: boolean; confirm?: boolean; notice?: boolean } = {}): { p: Page; end: number; px: number; statRight: number; nameW: number; colW: number } {
  const p = new Page(W, en);
  const items = getStoreCatalogue(gameData).items;
  const list: StoreEntry[] = en ? storeEntriesOfEn(gameData, 'gear') : storeEntriesOf(gameData, 'gear');
  const e = list[sel]!;
  const it = items[sel]!;
  const prog = { done: 6, total: 13 };
  const own = items.filter((i) => s.owned.includes(i.id)).length;
  const buy = items.filter((i) => !i.reward && !s.owned.includes(i.id) && s.points >= i.price).length;
  const sub = buy > 0 ? T(p, stageBuyCountJa(buy), STORE_STAGE_EN.buyCount(buy)) : T(p, stageGearOwnedJa(own, items.length), STORE_STAGE_EN.gearOwned(own, items.length));
  const hint = (en ? STORE_EN.hint : STORE_HINT_JA).split('\n');
  shellBoxes(p, { tabs: !o.closed, subs: [sub, T(p, stageFleetJa(8, 4), STORE_STAGE_EN.fleet(8, 4))], points: s.points, note: hint[1]!, back: T(p, '← 任務一覧', STORE_EN.back), ...(o.confirm ? { after: Math.max(0, s.points - e.price) } : {}) });

  const g = gearGeo(W);
  const order = stripOrder(items.map(storeCatIndex), items.map((i) => i.reward));
  const at = order.indexOf(sel);
  const reward = it.reward && !s.owned.includes(it.id);
  const cat = STORE_CATEGORY[it.effect.kind];
  const goal = items.some((q) => gearBuyable(s, q)) ? -1 : nextGear(items, s.owned); // 「次の目標」は貯めている間だけ
  const info = infoBoxes(p, {
    x: I.x, w: g.colW, meta: en ? STORE_STAGE_EN.cat[cat] : STORE_CAT_JA[cat], glyph: true, next: goal === sel, name: e.nameJa,
    stats: en ? storeGainsEn(gameData, it) : storeGains(gameData, it), text: storeMissionText(e.descJa, NOS, en ? STORE_STAGE_EN.missionNo : storeMissionNoJa), textY: GEAR_BODY.y, textH: GEAR_BODY.bottom - GEAR_BODY.y, ...(reward ? { warn: e.subJa } : {}),
  });
  // 効く任務・積める艇
  const words = [T(p, STORE_WORKS_JA, STORE_STAGE_EN.works), T(p, STORE_FITS_JA, STORE_STAGE_EN.fits)];
  const lw = Math.max(...words.map((x) => est(x, GEAR_WORKS.labelPx))) + GEAR_WORKS.labelGap;
  p.text(words[0]!, I.x, GEAR_WORKS.y + GEAR_WORKS.h / 2, GEAR_WORKS.labelPx, { v: 'mid' });
  const cells = storeWorkCells(gameData, it);
  const cw = gearWorksW(g.colW, lw, cells.length);
  cells.forEach((c, i) => p.text(String(c.no), I.x + lw + i * (cw + GEAR_WORKS.gap) + 1 + GEAR_WORKS.noW / 2, GEAR_WORKS.y + 1 + GEAR_WORKS.noH / 2, GEAR_WORKS.noPx, { align: 'center', v: 'mid' }));
  p.text(words[1]!, I.x, GEAR_FITS.y + GEAR_FITS.h / 2, GEAR_FITS.px, { v: 'mid' });
  let x = I.x + lw;
  for (const c of storeFitCells(it)) {
    const name = STORE_BOAT_NAME[c.id];
    const w = est(name, GEAR_FITS.px) + (c.fits ? GEAR_FITS.padOn : GEAR_FITS.padOff);
    p.text(name, x + (c.fits ? 28 : 10), GEAR_FITS.y + GEAR_FITS.h / 2, GEAR_FITS.px, { v: 'mid' });
    x += w + GEAR_FITS.gap;
  }
  // 艇の名と Briefing の一言（保存できなかった一言が出ている間は隠す）
  if (o.notice) {
    const lines = storeNoticeLines(T(p, STORE_SAVE_FAILED_JA, STORE_EN.saveFailed));
    const w = Math.max(...lines.map((l) => est(l, N.px)));
    lines.forEach((l, i) => p.text(l, W - STAGE_M - w - N.padX + N.textDx, N.textY + i * N.lineH, N.px, { v: 'mid' }));
  } else {
    const id = storeShownBoat(it);
    const boat = STORE_BOAT_NAME[id];
    const own = [en ? STORE_STAGE_EN.shown(boat) : storeShownBoatJa(boat), en ? STORE_STAGE_EN.standing(STORE_STANDING_GUNS[id]) : storeStandingJa(STORE_STANDING_GUNS[id])];
    const room = own.map((l, i) => captionRoom(g, W, p.text(l, g.boatX + 2, GEAR_CAPTION.y + i * GEAR_CAPTION.lineH, GEAR_CAPTION.px)));
    storeNoteLines(hint[0]!, [room[0]!, room[1]!], GEAR_CAPTION.px).forEach((l, i) => p.text(l, W - STAGE_M, GEAR_CAPTION.y + i * GEAR_CAPTION.lineH, GEAR_CAPTION.px, { align: 'right' }));
  }
  // 種類の帯
  STORE_CATS.forEach((c, i) => {
    const r = gearRailRect(i, W);
    const inner = gearRailInner(r.w);
    p.text(en ? STORE_STAGE_EN.cat[c] : STORE_CAT_JA[c], r.x + inner.text, GEAR_RAIL.labelY, GEAR_RAIL.labelPx, { v: 'mid', maxW: r.w - inner.text - 8 });
    p.text('2/2', r.x + inner.text, GEAR_RAIL.countY, GEAR_RAIL.countPx, { v: 'mid' });
  });
  // 主ボタン
  const act = storeActionView(s, e, en ? storeEntryActionEn(s, e, prog) : storeEntryAction(s, e, prog));
  if (o.confirm && act.act === 'buy') actionBoxes(p, 'gold', T(p, STORE_CONFIRM_JA, STORE_EN.confirm), T(p, `${formatPoints(e.price)} 点 ・ もう一度押す`, STORE_EN.confirmSub(e.price, formatPoints(e.price))));
  else actionBoxes(p, act.look, act.title, act.sub);
  // 札
  const strip = stripGeo(W, items.length);
  const first = stripReveal(strip, 0, at);
  const hidden = stripHidden(strip, first, at);
  if (strip.scroll) for (const [n, cx] of [[hidden.left, 44], [hidden.right, W - 44]] as const) if (n > 0) p.text(`+${n}`, cx, GEAR_CARD.y + 96, 17, { align: 'center', v: 'mid' });
  for (let i = first; i < first + strip.k; i++) {
    const q = items[order[i]!]!;
    const cx = stripCardX(strip, i, first * strip.pitch);
    p.text(en ? STORE_SHORT_EN[q.id] ?? q.id : q.shortJa, cx + GEAR_CARD.nameDx, GEAR_CARD.y + GEAR_CARD.nameDy, GEAR_CARD.namePx, { v: 'bottom', maxW: strip.w - 18 });
    const state = s.owned.includes(q.id) ? T(p, s.off.includes(q.id) ? '外している' : '装着中', s.off.includes(q.id) ? STORE_EN.unequipped : STORE_EN.equipped) : q.reward ? '6/13' : pts(p, q.price);
    p.text(state, cx + strip.w / 2, GEAR_CARD.y + GEAR_CARD.stripDy + 15, 18, { align: 'center', v: 'mid', maxW: strip.w - 12 });
  }
  return { p, ...info, colW: g.colW };
}

/** 字の箱の困り事（小さい・画面の外・重なり） */
export function problems(p: Page, tag: string): string[] {
  const out: string[] = [];
  const L = p.boxes;
  for (const q of L) {
    if (q.px < 15.9) out.push(`${tag} SMALL ${q.px.toFixed(1)} "${q.s}"`);
    if (q.x < 8 || q.x + q.w > p.W - 8 || q.y < 4 || q.y + q.h > 718) out.push(`${tag} EDGE "${q.s}"`);
  }
  for (let i = 0; i < L.length; i++) {
    for (let j = i + 1; j < L.length; j++) {
      const a = L[i]!;
      const b = L[j]!;
      if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2) out.push(`${tag} OVER "${a.s}" x "${b.s}"`);
    }
  }
  return out;
}
