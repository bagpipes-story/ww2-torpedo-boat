// ストアで「次に何ができるか」の規則（v0.13.7）: 次の目標（まだ持っていない一番安い品）・今の点で交換できる数（タブの 2 行目）・種類のボタンが選ぶ品・画面を開いた時に選ぶ品。
// 点と持ち物は変えない（読むだけ）。Phaser 非依存・乱数なし（tests/store-next）。確保は呼ぶ時だけ（画面の create と押した時）。
import { raidAllyLocked, type RaidAlly } from './raid-allies';
import type { StoreState } from './store';

/** 艇の装備の品の、ここで見る所（core/store の StoreItem が満たす） */
export interface NextItem {
  readonly id: string;
  readonly price: number;
  readonly reward: boolean;
}
/** 札の、ここで見る所（ui/store-entries の StoreEntry が満たす） */
export interface NextEntry {
  readonly price: number;
  readonly item: NextItem | null;
  readonly ally: RaidAlly | null;
  readonly dock: number;
  readonly ship: string | null;
  readonly alt: { readonly price: number } | null;
  readonly track: { readonly open: boolean; readonly level: number; readonly levels: number } | null;
  /** 勝った一番先の面（v0.14.0。札を組んだ時の値＝まだ開いていない面の品は交換できない） */
  readonly cleared: number;
}
type Purse = Pick<StoreState, 'points' | 'owned'>;

/** 今の点で交換できる艇の装備か（ご褒美は交換できない） */
export function gearBuyable(s: Purse, it: NextItem): boolean {
  return !it.reward && !s.owned.includes(it.id) && s.points >= it.price;
}

/** 次の目標: まだ持っていないご褒美でない品のうち一番安い物の番号（同じ値段は表の順・無ければ −1） */
export function nextGear(items: readonly NextItem[], owned: readonly string[]): number {
  let best = -1;
  items.forEach((it, i) => {
    if (it.reward || owned.includes(it.id)) return;
    if (best < 0 || it.price < items[best]!.price) best = i;
  });
  return best;
}

/** 今の点で交換できる数（タブごと）。殴り込みは呼ぶ側の規則（ui/store-entries の storeEntryBuyable）で数える */
export function buyCounts<E>(s: Purse, items: readonly NextItem[], raid: readonly E[], raidBuyable: (e: E) => boolean): { gear: number; raid: number } {
  let gear = 0;
  for (const it of items) if (gearBuyable(s, it)) gear++;
  let n = 0;
  for (const e of raid) if (raidBuyable(e)) n++;
  return { gear, raid: n };
}

/** 種類のボタンが選ぶ品（members はその種類の品の番号・札の順）: 前にその種類で選んだ品 → その種類の次の目標 → 最初の品（無ければ −1） */
export function railPick(items: readonly NextItem[], members: readonly number[], last: number | undefined, owned: readonly string[]): number {
  if (last !== undefined && members.includes(last)) return last;
  const next = nextGear(members.map((i) => items[i]!), owned);
  return next >= 0 ? members[next]! : (members[0] ?? -1);
}

/** 殴り込みの札の足りない点（0 = 今交換できる）。交換する物が無い・前の品がまだの札は null */
export function raidShortfall(s: Purse, e: NextEntry): number | null {
  const a = e.ally;
  if (!a || e.ship === 'bb' || e.ship === 'av') return null;
  if (e.track && (!e.track.open || e.track.level === e.track.levels)) return null;
  const refit = e.dock > 0 && e.ship !== null;
  if (!refit && (s.owned.includes(a.id) || raidAllyLocked(s.owned, a, e.cleared))) return null;
  return Math.max(0, Math.min(e.price, e.alt?.price ?? e.price) - s.points);
}

/** 重巡のドックを選んだ時（開いた時も）に主ボタンがする改装: 戦艦の点が足りず水上機母艦には足りる時だけ 1（ドックの行の「30,000 点〜」が指す方。押した所で足りない戦艦を出さない）。ほかは 0 */
export function openingBranch(s: Pick<StoreState, 'points'>, e: Pick<NextEntry, 'price' | 'alt'>): 0 | 1 {
  return e.alt && s.points < e.price && s.points >= e.alt.price ? 1 : 0;
}

/**
 * 画面を開いた時に選ぶ札の番号: 艇の装備は 今の点で交換できる品のうち一番多くの任務で効く物（works は札ごとの任務の数。同じなら安い方 → 表の順）→ 無ければ次の目標 → みな持っていれば最後の品。殴り込みは 次へ進めるドックの番号の小さい方 → 交換できる隊 → 足りない点の一番少ない札（同じなら表の順）→
 * 第 1 ドック
 */
export function openingEntry(s: Purse, entries: readonly NextEntry[], works: (i: number) => number = () => 0): number {
  if (entries.length === 0) return 0;
  if (entries[0]!.item) {
    let best = -1;
    let most = 0;
    entries.forEach((e, k) => {
      if (!gearBuyable(s, e.item!)) return;
      const n = works(k);
      if (best >= 0 && (n < most || (n === most && e.price >= entries[best]!.price))) return;
      best = k;
      most = n;
    });
    if (best >= 0) return best;
    const i = nextGear(entries.map((e) => e.item!), s.owned);
    return i >= 0 ? i : entries.length - 1;
  }
  const lack = entries.map((e) => raidShortfall(s, e));
  let dock = -1;
  entries.forEach((e, i) => {
    if (e.dock > 0 && lack[i] === 0 && (dock < 0 || e.dock < entries[dock]!.dock)) dock = i;
  });
  if (dock >= 0) return dock;
  const squad = entries.findIndex((e, i) => e.ally?.kind === 'squad' && lack[i] === 0);
  if (squad >= 0) return squad;
  let best = -1;
  lack.forEach((v, i) => {
    if (v !== null && v !== undefined && (best < 0 || v < lack[best]!)) best = i;
  });
  return best >= 0 ? best : Math.max(0, entries.findIndex((e) => e.dock > 0));
}
