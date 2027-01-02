// ストアの「殴り込み」のタブの字の箱（v0.13.8。tests/store-stage の網）: 置き方は config/store-port-config、説明の列は ui/store-raid-info の中身、上の段と主ボタンは store-stage-kit。
import { gameData } from '../src/config/game-data';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../src/config/store-dock-config';
import {
  PORT_BAR, PORT_BERTH, PORT_BERTHS, PORT_DOCK, PORT_INFO, PORT_IN_SERVICE_JA, PORT_LADDER, PORT_NEXT_REFIT_JA, PORT_NOT_CHOSEN_JA, PORT_OR_JA, PORT_PATH, PORT_SWAP_JA, portActionRect, portBarRect, portDockPlate, portGeo, portLadderRect, portPathGap, portPathRect,
  portRowY, portTagRect, portWide,
} from '../src/config/store-port-config';
import { STORE_RAID_LOCKED_JA, storeRaidChipSubJa } from '../src/config/store-raid-config';
import { STAGE_INFO as I, stageBuyCountJa } from '../src/config/store-stage-config';
import { raidOwnedFromAllies, type RaidUpgradeClass } from '../src/core/raid-allies';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import type { StoreState } from '../src/core/store';
import { DOCK_EN, STORE_EN } from '../src/i18n/en/store';
import { STORE_RAID_EN } from '../src/i18n/en/store-raid';
import { PORT_EN, STORE_STAGE_EN } from '../src/i18n/en/store-stage';
import { storeActionView } from '../src/ui/store-action-view';
import { storeAllyHintJa, storeDockSwitchAction, storeEntriesOf, storeEntryAction, storeEntryBuyable, storeRefitAction, type StoreEntry } from '../src/ui/store-entries';
import { storeAllyHintEn, storeDockSwitchActionEn, storeEntriesOfEn, storeEntryActionEn, storeRefitActionEn } from '../src/ui/store-entries-en';
import { storeNoteLines } from '../src/ui/store-info-layout';
import { dockNextTiers } from '../src/ui/store-path-model';
import { raidInfoOf } from '../src/ui/store-raid-info';
import { raidInfoOfEn } from '../src/ui/store-raid-info-en';
import { storeBerthPrice, storeDockStateOf, storePathTitle, storeTrackLine, storeTrackViewOf, trackLinePx } from '../src/ui/store-raid-parts';
import { storeConfirmText } from '../src/ui/store-scene-parts';
import { setLang } from '../src/i18n/lang';
import { formatPoints } from '../src/ui/store-texts';
import { Page, actionBoxes, est, infoBoxes, shellBoxes } from './store-stage-kit';

const P13 = { done: 6, total: 13 };
export interface RaidPick {
  /** 選んだ札の番号と、強化の札が見せる艦級 */
  readonly sel: number;
  readonly shown: RaidUpgradeClass;
  readonly branch: 0 | 1;
  readonly swap: RaidTierId | null;
  readonly confirm?: boolean;
}

export function raidPage(W: number, en: boolean, s: StoreState, o: RaidPick): { p: Page; end: number; px: number; statRight: number; nameW: number; colW: number } {
  const p = new Page(W, en);
  const wide = portWide(W);
  const w01 = wide ? 1 : 0;
  const E: StoreEntry[] = en ? storeEntriesOfEn(gameData, 'ally', s.owned, s.off) : storeEntriesOf(gameData, 'ally', s.owned, s.off);
  const e = E[o.sel]!;
  const pts = (n: number): string => (en ? `${formatPoints(n)} pts` : `${formatPoints(n)} 点`);
  const hint = (en ? storeAllyHintEn(gameData) : storeAllyHintJa(gameData)).split('\n');
  const act0 = o.swap !== null && e.dock > 0 ? (en ? storeDockSwitchActionEn(e, o.swap) : storeDockSwitchAction(e, o.swap)) : o.branch === 1 && e.alt ? (en ? storeRefitActionEn(s, e.alt) : storeRefitAction(s, e.alt)) : en ? storeEntryActionEn(s, e, P13) : storeEntryAction(s, e, P13);
  const act = storeActionView(s, e, act0, o.branch === 1 ? e.alt : null);
  const price = o.branch === 1 && e.alt ? e.alt.price : e.price;
  shellBoxes(p, { tabs: true, subs: [en ? STORE_STAGE_EN.buyCount(9) : stageBuyCountJa(9), en ? STORE_STAGE_EN.buyCount(14) : stageBuyCountJa(14)], points: s.points, note: hint[1]!, back: en ? STORE_EN.backRaid : '← 任務一覧', ...(o.confirm ? { after: Math.max(0, s.points - price) } : {}) });

  // 説明の列
  const g = portGeo(W);
  const info = (en ? raidInfoOfEn : raidInfoOf)({ data: gameData, state: s, entry: e, branch: o.branch, swap: o.swap });
  const textY = info.ladder ? PORT_LADDER.y + PORT_LADDER.h + PORT_LADDER.bodyGap : I.bodyY;
  const col = infoBoxes(p, { x: g.colX, w: g.colW, meta: info.meta, name: info.name, stats: info.stats, text: info.text, textY, textH: PORT_INFO.bodyBottom - textY, warn: info.warn, where: info.where, toPx: PORT_INFO.statPx[w01] });
  info.ladder?.forEach((c, j) => {
    const r = portLadderRect(j, info.ladder!.length, g.colW);
    p.text(c.level, r.x + r.w / 2, r.y + PORT_LADDER.lvDy, PORT_LADDER.lvPx, { align: 'center', v: 'mid' });
    p.text(c.value, r.x + r.w / 2, r.y + PORT_LADDER.valueDy, PORT_LADDER.valuePx, { align: 'center', v: 'mid' });
  });
  storeNoteLines(hint[0]!, g.colW, PORT_INFO.hintPx).forEach((l, i) => p.text(l, g.colX, PORT_INFO.hintY + i * PORT_INFO.hintLh, PORT_INFO.hintPx, { maxW: g.colW }));

  // 桟橋: 泊まる所の番号と、次の隊の値段の札
  const allies = getRaidAllyCatalogue(gameData).allies;
  const pl = getRaidRules(gameData).player;
  const n = raidOwnedFromAllies({ squadsStart: pl.squadsStart, squadsMax: pl.squadsMax, destroyersMax: 0 }, s.owned, allies).squads;
  for (let k = 1; k <= PORT_BERTHS; k++) p.text(String(k), k % 2 === 1 ? g.px0 + PORT_BERTH.numberL : g.px0 + g.ptW - PORT_BERTH.numberR, portRowY(Math.floor((k - 1) / 2)) + g.rowH / 2, PORT_BERTH.numberPx, { align: 'center', v: 'mid' });
  if (n < PORT_BERTHS) {
    const r = portTagRect(n + 1, W);
    const price = E.find((q) => q.ally?.kind === 'squad')!.price;
    const tag = storeBerthPrice(pts(price), formatPoints(price), r.w);
    p.text(tag.text, r.x + r.w / 2, r.y + r.h / 2 + 1, tag.px, { align: 'center', v: 'mid' });
  }

  // ドック
  setLang(en ? 'en' : 'ja'); // ドックの状態と確かめの文は画面と同じ関数（今の言語で組む）
  const docks = E.filter((q) => q.dock > 0).map((q) => storeDockStateOf(s, q, q === e && o.swap === null ? o.branch : null));
  const confirm = storeConfirmText(e, o.branch === 1 && e.alt ? e.alt : e.ally, price);
  setLang('ja');
  E.filter((q) => q.dock > 0).forEach((q, i) => {
    const y = portRowY(i);
    p.text(String(q.dock), g.textX + PORT_DOCK.numberDx[w01], y + g.rowH / 2, PORT_DOCK.numberPx, { align: 'center', v: 'mid' });
    const x = g.textX + PORT_DOCK.textDx[w01];
    const w = g.x1 - x - PORT_DOCK.textPad;
    p.text(q.fit ? (en ? DOCK_EN.cls[q.fit] : DOCK_CLASS_JA[q.fit]) : en ? DOCK_EN.empty : DOCK_EMPTY_JA, x, y + PORT_DOCK.classDy, PORT_DOCK.classPx, { maxW: w });
    const state = docks[i]!.text;
    p.text(state, x + PORT_DOCK.dotGap[w01], y + PORT_DOCK.stateDy, PORT_DOCK.statePx[w01], { maxW: w - PORT_DOCK.dotGap[w01] + 1, minK: PORT_DOCK.stateMinK });
    const plate = portDockPlate(i, W);
    if (est(state, 16) > plate.x + plate.w - x - PORT_DOCK.dotGap[w01] + 1) p.boxes.push({ s: `ドックの状態が板に入らない: ${state}`, x: 0, y: 0, w: 1, h: 1, px: 1 });
  });

  // 強化の札 5 枚（名・値の行・段の印・値段の帯。画面と同じ関数で字を選ぶ）
  setLang(en ? 'en' : 'ja');
  E.filter((q) => q.track?.cls === o.shown).forEach((q, k) => {
    const r = portBarRect(k, W);
    const v = storeTrackViewOf(s, q);
    const px = PORT_BAR.namePx[w01];
    p.text(v.name, r.x + PORT_BAR.nameDx, r.y + PORT_BAR.nameDy, px, { v: 'mid', maxW: r.w - PORT_BAR.namePad - (v.buy ? PORT_BAR.dotRoom : 0), minK: 16 / px });
    const vp = PORT_BAR.valuePx[w01];
    const room = r.w - PORT_BAR.valuePad;
    const line = storeTrackLine(v.lines, vp, room);
    if (trackLinePx(line, vp) > room * 1.0001) p.boxes.push({ s: `値の行が札に入らない: ${line}`, x: 0, y: 0, w: 1, h: 1, px: 1 });
    p.boxes.push({ s: line, x: r.x + PORT_BAR.valueDx, y: r.y + PORT_BAR.valueDy - 0.47 * vp, w: trackLinePx(line, vp), h: 0.94 * vp, px: vp }); // 矢印は半角の幅
    // 段の印（字ではないが、名・値・印の絵と重ならない所）
    const [size, pitch] = [PORT_BAR.pip[w01], PORT_BAR.pipPitch[w01]];
    p.boxes.push({ s: `段の印 ${q.id}`, x: r.x + r.w - PORT_BAR.pipDx - v.levels * pitch + pitch - size, y: r.y + PORT_BAR.pipDy - size / 2, w: v.levels * pitch - pitch + size, h: size, px: 99 });
    const strong = v.buy || v.level === v.levels;
    p.text(v.price, r.x + r.w / 2 + (v.level === v.levels || !v.open ? PORT_BAR.markDx : 0), r.y + PORT_BAR.stripDy + PORT_BAR.stripH / 2, strong ? PORT_BAR.strongPx : PORT_BAR.softPx, { align: 'center', v: 'mid', maxW: r.w - 36 });
  });
  setLang('ja');

  // 主ボタン
  if (o.confirm && act.act === 'buy') actionBoxes(p, 'gold', confirm.title, confirm.sub, portActionRect(W));
  else actionBoxes(p, act.look, act.title, act.sub, portActionRect(W));

  // 改装の道
  RAID_TIER_IDS.forEach((t, k) => {
    const r = portPathRect(k, W);
    const tracks = E.filter((q) => q.track?.cls === t).map((q) => q.track!);
    const lv = tracks.reduce((a, q) => a + q.level, 0);
    const ls = tracks.reduce((a, q) => a + q.levels, 0);
    const next = e.dock > 0 && t !== 'dd' && !tracks[0]!.open && dockNextTiers(e).includes(t); // 重巡のドックは 2 枚とも
    const level = next ? (en ? PORT_EN.nextRefit : PORT_NEXT_REFIT_JA) : tracks[0]!.open ? (en ? STORE_RAID_EN.chipSub(lv, ls) : storeRaidChipSubJa(lv, ls)) : en ? STORE_RAID_EN.locked : t === 'dd' ? DOCK_EMPTY_JA : STORE_RAID_LOCKED_JA;
    const lw = p.text(level, r.x + r.w - PORT_PATH.levelDx, r.y + PORT_PATH.nameDy + 1, PORT_PATH.levelPx, { align: 'right', v: 'mid' });
    setLang(en ? 'en' : 'ja');
    const name = storePathTitle(t, W, r.w, tracks[0]!.open ? (en ? STORE_RAID_EN.chipSub(lv, ls) : storeRaidChipSubJa(lv, ls)) : level, E.some((q) => q.track?.cls === t && storeEntryBuyable(s, q)));
    setLang('ja');
    p.text(name, r.x + PORT_PATH.nameDx, r.y + PORT_PATH.nameDy, PORT_PATH.namePx, { v: 'mid', maxW: r.w - 24 - lw - 20, minK: 0.8 });
    const strip = [en ? PORT_EN.inService : PORT_IN_SERVICE_JA, en ? PORT_EN.swap : PORT_SWAP_JA, pts(25000), pts(42000), en ? PORT_EN.notChosen : PORT_NOT_CHOSEN_JA][k]!;
    p.text(strip, r.x + r.w / 2 + 8, r.y + PORT_PATH.stripDy + PORT_PATH.stripH / 2, PORT_PATH.stripPx, { align: 'center', v: 'mid' });
  });
  const last = portPathRect(4, W);
  p.text(en ? PORT_EN.or : PORT_OR_JA, last.x - portPathGap(W) / 2, last.y + last.h / 2, PORT_PATH.orPx[w01], { align: 'center', v: 'mid' });
  return { p, ...col, colW: g.colW };
}
