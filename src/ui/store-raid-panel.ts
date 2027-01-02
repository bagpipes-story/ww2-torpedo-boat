// ストアの殴り込みのタブの選びと見せ方の持ち主（v0.13.1 IP3-4。ユーザーの決め U-A22・U-A23「艦級ごと」。v0.13.8 で母港の画面に作り直した）: 桟橋（隊）・4 つのドック・強化の札 5 枚（v0.13.9。前は帯 2 本）・改装の道の札 5 枚を
// 1 つの選びでつなぐ。画面の物は ui/store-basin・store-dock・store-track-row・store-path、選んだ札・2 回押し・保存はシーンのまま（StoreHost の pick・branch・armSwitch で頼む）。
// ・今のドック＝最後に選んだドック。改装の道と影はこのドックの物。強化を選ぶと、その艦級の艦がいる一番若いドックへ移る（今のドックにいればそのまま）。
// ・見せている艦級（▲）＝強化の札の中身。ドックを選べば出撃する艦の級、道の札を押せばその級。v0.14.0: 魚雷艇の桟橋（隊の札）を押せば魚雷艇の強化 5 枚（▲ は出さない＝改装の道の艦級ではない）。
// ・太い琥珀の枠は主ボタンが行う 1 つだけ: 次の隊・選んだ強化・選んだ改装か替える先の札。
// ・道の札（v0.13.1 IP4-1 の艦級のタブと重巡の 2 つ目の主ボタンを 1 つに）: 次の改装 → そのドックの改装を選ぶ・持っている艦級 → 無料で替える先・出撃する艦と先の艦級 → その強化を選ぶ（ui/store-path-model）。
// ・交換の後の 1 回（registry の値段か前の艦級。作る時に読んで消す）: 隊は 3 隻が入る・強化は札の光と段の印の跳ねとその艦級のドックの光・ドックは入渠か伸び縮み。財布は減り「−N 点」・着いた音は 1 つ（入れ替えは無し）。
import type { StoreArtQueue } from '../assets/store-art-queue';
import { shipPiece, tierSize } from '../assets/store-path-paint';
import { ensureUpgrade } from '../assets/store-upgrade-paint';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { STORE_RAID_ARRIVE_MS, STORE_RAID_FX_KEY } from '../config/store-raid-config';
import { PORT_BARS } from '../config/store-port-config';
import { RAID_ALLY_EFFECT_KINDS, RAID_UPGRADE_CLASSES } from '../core/raid-allies';
import { RAID_TIER_IDS, type RaidTierId } from '../core/raid-refit';
import { openingBranch } from '../core/store-next';
import type { MenuButton } from './menu-ui';
import { StoreBasin } from './store-basin';
import { StoreDockRow } from './store-dock';
import { storeEntryBuyable, storeRaidFxRead, type StoreEntry } from './store-entries';
import { storeFit } from './store-moment';
import { StorePath } from './store-path';
import { dockForTier, packRaidView, pathCards, pathTap, unpackRaidView, type PathCard } from './store-path-model';
import { storeBasinSpecOf, storeDockStateOf, storeTrackViewOf, type StoreTrackView } from './store-raid-parts';
import type { StoreShell } from './store-shell';
import { storeRaidChipSummary } from './store-track-entries';
import { StoreTrackRow } from './store-track-row';
import type { StoreHost } from './store-view';

/** 魚雷艇の強化の番号（RAID_UPGRADE_CLASSES の順＝友軍艦の 5 つの後。v0.14.0） */
const PT_AT = RAID_UPGRADE_CLASSES.indexOf('pt');
/** 改装の前の段（交換の後に前の段の長さから伸びる。駆逐艦は配備＝水路から入る） */
const PREV_TIER: Readonly<Record<RaidTierId, RaidTierId | null>> = { dd: null, cl: 'dd', ca: 'cl', bb: 'ca', av: 'ca' };

/** 説明の列が要る、いまの選び */
export interface RaidSelection {
  readonly entry: StoreEntry;
  readonly branch: 0 | 1;
  readonly swap: RaidTierId | null;
}

export class StoreRaidPanel {
  /** 強化の札 5 枚（鎖の並びの順。ヘッドレスの道具が raid.rows.N.btn を押す） */
  readonly rows: StoreTrackRow[] = [];
  readonly docks: StoreDockRow[] = [];
  readonly basin: StoreBasin;
  private readonly path: StorePath;
  /** 艦級 k の強化 s の札の番号（無ければ −1）と、札の番号ごとの中身 */
  private readonly at: number[][];
  private readonly views: (StoreTrackView | undefined)[] = [];
  /** 第 n ドックの札の番号（n − 1） */
  private readonly dockAt: number[] = [];
  private cards: PathCard[] = [];
  private cardsOf = -1;
  private sel = -1;
  private dock: number;
  private shown: number;
  private slot: number;
  private branch: 0 | 1 = 0;
  private swap: RaidTierId | null = null;
  /** 1 回目を押している（影と印の点滅） */
  private pressed = false;
  private ahead = false;
  /** 交換の後に 1 回だけ見せる: 引いた点（0 は入れ替え）と前の艦の級 */
  private fx: ReturnType<typeof storeRaidFxRead>;

  constructor(
    private readonly host: StoreHost,
    private readonly shell: Pick<StoreShell, 'spend'>,
    private readonly art: StoreArtQueue,
    private readonly onChange: (s: RaidSelection) => void,
  ) {
    const { scene, data, width, entries, state } = host;
    this.at = RAID_UPGRADE_CLASSES.map(() => new Array<number>(PORT_BARS).fill(-1));
    const buyable = (e: StoreEntry): boolean => storeEntryBuyable(state, e);
    entries.forEach((e, i) => {
      if (e.dock > 0) this.dockAt[e.dock - 1] = i;
      if (!e.track || e.track.era !== 'base') return; // 後の時代の鎖の置き場は画面の作り直しで足す（v0.14.0 の後の段）
      this.at[RAID_UPGRADE_CLASSES.indexOf(e.track.cls)]![e.track.slot] = i;
      this.views[i] = storeTrackViewOf(state, e);
    });
    const squad = entries.findIndex((e) => e.ally?.kind === 'squad');
    this.basin = new StoreBasin(scene, art, data, width, storeBasinSpecOf(data, state, entries[squad]!), () => host.pick(squad));
    this.dockAt.forEach((i) => this.docks.push(new StoreDockRow(scene, art, data, width, entries[i]!, () => host.pick(i))));
    this.path = new StorePath(scene, art, data, width, storeRaidChipSummary(entries, buyable), (k) => this.tapTier(k));
    for (let s = 0; s < PORT_BARS; s++) this.rows.push(new StoreTrackRow(scene, art, width, s, () => this.tapRow(s)));
    const was = unpackRaidView(host.first, this.docks.length);
    this.dock = was.dock;
    this.shown = was.shown;
    this.slot = was.slot;
    this.fx = storeRaidFxRead(scene.registry.get(STORE_RAID_FX_KEY));
    if (this.fx !== null) scene.registry.remove(STORE_RAID_FX_KEY);
  }

  /** 艦級の札（RAID_TIER_IDS の順。ヘッドレスの道具が raid.chips.N を押す） */
  get chips(): MenuButton[] {
    return this.path.chips;
  }
  get selection(): RaidSelection {
    return { entry: this.host.entries[this.sel]!, branch: this.branch, swap: this.swap };
  }
  /** 見せている艦級の番号（RAID_UPGRADE_CLASSES の順＝0〜4 は RAID_TIER_IDS・5 は魚雷艇） */
  get tier(): number {
    return Math.max(0, this.shown);
  }
  /** 作り直しをまたいで覚える物 */
  get memo(): number {
    return packRaidView({ dock: this.dock, shown: this.shown, slot: this.slot });
  }

  /** 札 i を選ぶ（シーンの select。ドック → 出撃する艦の級を見せる・強化 → その艦級・隊 → 魚雷艇の強化） */
  show(i: number): void {
    const e = this.host.entries[i];
    if (!e) return;
    this.sel = i;
    this.swap = null;
    this.branch = openingBranch(this.host.state, e); // シーンの select と同じ決め
    this.pressed = false;
    if (e.dock > 0) {
      this.dock = e.dock;
      this.shown = RAID_TIER_IDS.indexOf(e.fit ?? 'dd');
    } else if (e.track) {
      this.shown = RAID_UPGRADE_CLASSES.indexOf(e.track.cls);
      this.slot = e.track.slot;
      if (e.track.cls !== 'pt') this.dock = dockForTier(this.host.entries, this.dock, e.track.cls);
    } else this.shown = PT_AT;
    this.refresh();
    if (this.fx !== null) this.celebrate(e);
    if (!this.ahead) this.paintAhead();
  }
  /** 今は見えていない絵（ほかの艦級の強化の印・これからドックに入る艦）も列の最後に描いておく＝交換の直後や艦級を替えた時に薄くから出ない */
  private paintAhead(): void {
    this.ahead = true;
    const { scene, data, width } = this.host;
    const later = [...RAID_ALLY_EFFECT_KINDS.map((k) => ensureUpgrade(scene, k)), ...RAID_TIER_IDS.map((t) => shipPiece(scene, data, t, 'dock', width))];
    for (const p of later) this.art.want(p, () => undefined);
  }

  /** 1 回目の押し（price ≥ 0）と取り消し（−1）。k は改装の 2 択（シーンの今の値） */
  preview(price: number, k: 0 | 1): void {
    this.pressed = price >= 0;
    const branch = this.selection.entry.alt ? k : 0;
    if (branch !== this.branch) {
      this.branch = branch;
      if (this.target !== null) this.shown = RAID_TIER_IDS.indexOf(this.target); // 札を押した時と同じ（▲ は選んだ最終段）
      this.refresh();
      return;
    }
    this.beat();
  }

  /** 初めて開いた時: 港の絵が出るまで、桟橋とドックの上の物を隠しておく（絵と一緒に 0 → 1） */
  veil(v: number): void {
    this.basin.veil(v);
    for (const d of this.docks) d.veil(v);
  }

  destroy(): void {
    for (const x of [this.basin, this.path, ...this.docks, ...this.rows]) x.destroy();
    this.docks.length = this.rows.length = 0;
  }

  private get dockEntry(): StoreEntry {
    return this.host.entries[this.dockAt[this.dock - 1]!]!;
  }

  /** 改装の道の札 k */
  private tapTier(k: number): void {
    const act = pathTap(this.cards[k]!, this.swap);
    if (act.to === 'track') {
      const i = this.at[k]![this.slot]! >= 0 ? this.at[k]![this.slot]! : this.at[k]![0]!;
      return this.host.pick(i);
    }
    // 桟橋か強化を選んでいた時も、今のドックを選んでから
    if (this.host.entries[this.sel]!.dock !== this.dock || act.to === 'refit') this.host.pick(this.dockAt[this.dock - 1]!);
    this.shown = k;
    if (act.to === 'refit') {
      this.branch = act.branch;
      this.refresh();
      return this.host.branch(act.branch);
    }
    this.branch = act.tier === null ? openingBranch(this.host.state, this.dockEntry) : 0; // 取り消し＝ドックを選んだ時の 2 択へ
    this.swap = act.tier;
    this.refresh();
    this.host.armSwitch(act.tier);
  }
  private tapRow(s: number): void {
    const i = this.at[this.shown]?.[s] ?? -1;
    if (i >= 0) this.host.pick(i);
  }

  /** 選びを画面へ（押した時だけ） */
  private refresh(): void {
    const { entries, state, data } = this.host;
    const e = entries[this.sel]!;
    const d = this.dockEntry;
    if (this.cardsOf !== this.dock) {
      this.cards = pathCards(state, d, getRaidAllyCatalogue(data).allies);
      this.cardsOf = this.dock;
    }
    this.path.show(this.cards, e.dock > 0 ? this.target : null, this.shown, state.points);
    this.rows.forEach((r, s) => {
      const i = this.at[this.shown]?.[s] ?? -1;
      const v = i >= 0 ? this.views[i] : undefined;
      if (v) r.show(v, i === this.sel);
    });
    this.basin.setSelected(e.dock === 0 && !e.track);
    const t = e.track && e.track.cls !== 'pt' ? e.track.cls : null; // 強化を選んだ艦級（魚雷艇はドックに入らない）
    const any = t !== null && entries.some((x) => x.dock > 0 && x.fit === t);
    this.docks.forEach((row, j) => {
      row.setCurrent(j === this.dock - 1 && (e.dock > 0 || t !== null));
      const x = entries[this.dockAt[j]!]!;
      row.setDim(any && x.fit !== t);
      row.setState(storeDockStateOf(state, x, x === e && this.swap === null ? this.branch : null));
    });
    this.beat();
    this.onChange(this.selection);
  }
  /** 主ボタンが行う札（替える先 → 2 択の改装。最終段は null） */
  private get target(): RaidTierId | null {
    return this.swap ?? this.cards.find((c) => c.state === 'next' && c.branch === this.branch)?.tier ?? null;
  }
  /** 主ボタンがする事の影（改装・配備は琥珀の形、無料の入れ替えはその艦）と、1 回目の押しの間の点滅 */
  private beat(): void {
    const e = this.host.entries[this.sel]!;
    const ghost = e.dock > 0 ? this.target : null;
    this.docks.forEach((row, j) => row.setGhost(j === this.dock - 1 ? ghost : null, this.swap !== null, this.pressed));
    this.rows.forEach((r, s) => r.preview(this.pressed && e.track?.slot === s));
    this.basin.preview(this.pressed && e.dock === 0 && !e.track);
  }

  /** 交換の後に 1 回（作り直した画面が初めて札を選んだ時＝いま交換した札） */
  private celebrate(e: StoreEntry): void {
    const { price, from } = this.fx!;
    this.fx = null;
    if (e.track) {
      this.rows[e.track.slot]!.celebrate();
      this.docks.forEach((row, j) => this.host.entries[this.dockAt[j]!]!.fit === e.track!.cls && row.shine());
    } else if (e.dock > 0 && e.fit !== null) {
      const prev = from ?? PREV_TIER[e.fit]; // 替えた後・下げていたドックの改装も、出ていた艦の長さから
      this.docks[e.dock - 1]!.arrive(prev === null ? null : tierSize(this.host.data, prev).lengthM, price > 0);
    } else this.basin.arrive();
    if (price === 0) return; // 入れ替え（無料）
    this.shell.spend(this.host.state.points + price, price);
    // 納まる音は艦と艇が着いた時（強化は札が光る時）
    if (e.track) storeFit();
    else this.host.scene.time.delayedCall(STORE_RAID_ARRIVE_MS, storeFit);
  }
}
