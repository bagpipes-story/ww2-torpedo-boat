// ストアの殴り込みのタブの札の中身を部品の形に（v0.13.8）: 点の字・強化の帯・ドックの行・桟橋。状態と値段と「今の点で進めるか」は ui/store-entries のまま（ここは今の言語の字と色を選ぶだけ）。
// 前の画面の赤い値段はやめた（足りない値段は灰と、主ボタンと改装の道の割合の帯。赤は保存できなかった時だけ）。確保は作る時だけ。
import type { GameData } from '../config/game-data';
import { getRaidRules } from '../config/raid-data';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { dockRefitFromJa, dockRefitStateJa } from '../config/store-dock-config';
import { PORT_BERTH } from '../config/store-port-config';
import { PORT_COL, STORE_RAID_MAX_JA } from '../config/store-raid-config';
import { STAGE_COL, STAGE_UNIT_JA } from '../config/store-stage-config';
import { raidAllyLocked, raidOwnedFromAllies, type RaidAllyEffectKind } from '../core/raid-allies';
import type { StoreState } from '../core/store';
import { pts } from '../i18n/en/format';
import { DOCK_EN } from '../i18n/en/store';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import { isEn, pick } from '../i18n/lang';
import { storeEntryBuyable, storeEntryState, type StoreEntry } from './store-entries';
import { storeEntryStateEn } from './store-entries-en';
import { estimateTextPx, formatPoints } from './store-texts';

/** 桟橋（ui/store-basin） */
export interface StoreBasinSpec {
  /** 持っている隊の数・次の隊の値段の字（みな持っていれば ''）・今の点で交換できるか */
  readonly squads: number;
  readonly price: string;
  /** 単位なしの数（狭い札） */
  readonly bare: string;
  readonly buy: boolean;
}
/** ドックの行の状態の字と色・今の点で進めるか（琥珀の点。ui/store-dock） */
export interface StoreDockState {
  readonly text: string;
  readonly color: string;
  readonly buy: boolean;
}
/** 強化の帯の中身（言語の字と段の数。ui/store-track-row） */
export interface StoreTrackView {
  readonly kind: RaidAllyEffectKind;
  readonly name: string;
  readonly delta: string;
  /** 右の字（値段か「最大」）と、今の点で交換できるか */
  readonly price: string;
  readonly buy: boolean;
  /** 持っている段（0 から）・段の数・その艦級へ届いたか */
  readonly level: number;
  readonly levels: number;
  readonly open: boolean;
}

/** 「12,000 点」 */
export function storePtsText(n: number): string {
  return isEn() ? pts(n, formatPoints(n)) : `${formatPoints(n)} ${STAGE_UNIT_JA}`;
}

/** 強化の帯の中身（まだの艦級も値段を出す＝先の計画が立つ） */
export function storeTrackViewOf(s: StoreState, e: StoreEntry): StoreTrackView {
  const t = e.track!;
  const max = t.level === t.levels;
  return { kind: e.ally!.effect!.kind, name: e.nameJa, delta: e.subJa, price: max ? pick(STORE_RAID_MAX_JA, STORE_RAID_EN.max) : storePtsText(e.price), buy: storeEntryBuyable(s, e), level: t.level, levels: t.levels, open: t.open };
}

const NONE = { done: 0, total: 0 };
/**
 * ドックの行の状態。重巡のドックは改装が 2 つ: 主ボタンがしている方（armed 0 戦艦・1 水上機母艦）の値段、選んでいない間（null）は安い方の「30,000 点〜」＝琥珀の点はいつも出ている値段が払える時だけ
 */
export function storeDockStateOf(s: StoreState, e: StoreEntry, armed: 0 | 1 | null): StoreDockState {
  if (e.alt && e.ally?.kind === 'refit') {
    const price = armed === null ? Math.min(e.price, e.alt.price) : armed === 1 ? e.alt.price : e.price;
    const n = formatPoints(price);
    const buy = s.points >= price;
    return { text: isEn() ? (armed === null ? DOCK_EN.refitFrom : DOCK_EN.refitState)(n) : (armed === null ? dockRefitFromJa : dockRefitStateJa)(n), color: buy ? STAGE_COL.price : STAGE_COL.soft, buy };
  }
  const st = isEn() ? storeEntryStateEn(s, e, NONE) : storeEntryState(s, e, NONE);
  const buy = storeEntryBuyable(s, e);
  const locked = e.ship === null && e.ally !== null && raidAllyLocked(s.owned, e.ally);
  return { text: st.text, color: st.tone === 'on' ? STAGE_COL.blue : locked ? PORT_COL.later : buy ? STAGE_COL.price : STAGE_COL.soft, buy };
}

/** 桟橋の中身（持っている隊の数と次の隊の値段） */
export function storeBasinSpecOf(data: GameData, s: StoreState, e: StoreEntry): StoreBasinSpec {
  const p = getRaidRules(data).player;
  const squads = raidOwnedFromAllies({ squadsStart: p.squadsStart, squadsMax: p.squadsMax, destroyersMax: 0 }, s.owned, getRaidAllyCatalogue(data).allies).squads;
  return { squads, price: storePtsText(e.price), bare: formatPoints(e.price), buy: storeEntryBuyable(s, e) };
}
/** 桟橋の値段の札（幅 w の帯）の字: 枠の内に入る一番大きい字（17 → 16 px）・入らなければ単位を省く（同じ値段は主ボタンに単位つきで出る） */
export function storeBerthPrice(price: string, bare: string, w: number): { text: string; px: number } {
  const room = w - PORT_BERTH.frame - 2 * PORT_BERTH.pricePad;
  const px = PORT_BERTH.pricePx.find((p) => estimateTextPx(price, p) <= room);
  return px === undefined ? { text: bare, px: PORT_BERTH.pricePx[0] } : { text: price, px };
}
