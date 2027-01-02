// ストアの殴り込みのタブ（ui/store-raid-view＝母港。v0.13.8）を Phaser なしで動かす組み（tests/store-raid-view・store-raid-fx）: 偽のシーン（tests/store-fake-scene）と、字・絵・説明の列・上の段の偽物、
// シーン（scenes/store-scene）の選び・2 択・替える先・1 回目の押し・作り直しと同じ順の呼び。mock の工場は使う試験の側が vi.mock で入れる（kit の mocks を渡す）。
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { raidTierRecordId } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { STORE_RAID_FX_KEY } from '../src/config/store-raid-config';
import type { RaidUpgradeClass } from '../src/core/raid-allies';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { openingBranch } from '../src/core/store-next';
import { isEn } from '../src/i18n/lang';
import { storeEntriesOf, type StoreEntry } from '../src/ui/store-entries';
import { storeEntriesOfEn } from '../src/ui/store-entries-en';
import { FakeButton, FakeScene, type FakeObj } from './store-fake-scene';

export { FakeButton, FakeScene, type FakeObj };

/** 字（ui/store-label の StoreLabel の代わり）。作った順に labels に並ぶ */
export class FakeLabel {
  text = '';
  shown = true;
  a = 1;
  width = 0;
  dead = false;
  name: string;
  constructor(scene: FakeScene, public x: number, public y: number, readonly px: number, public c: string, o: { name?: string } = {}) {
    this.name = o.name ?? '';
    labelsOf(scene).push(this);
  }
  setName(n: string): this {
    this.name = n;
    return this;
  }
  set(s: string, maxW = Infinity, minK = 0, c?: string): number {
    this.text = s;
    if (c !== undefined) this.c = c;
    const w = [...s].length * this.px * 0.6;
    return (this.width = w <= maxW ? w : Math.max(minK * w, maxW));
  }
  color(c: string): this {
    this.c = c;
    return this;
  }
  move(x: number, y?: number): this {
    this.x = x;
    if (y !== undefined) this.y = y;
    return this;
  }
  show(v: boolean): this {
    this.shown = v;
    return this;
  }
  alpha(a: number): this {
    this.a = a;
    return this;
  }
  destroy(): void {
    this.dead = true;
  }
}
const LABELS = new WeakMap<FakeScene, FakeLabel[]>();
export function labelsOf(s: FakeScene): FakeLabel[] {
  let l = LABELS.get(s);
  if (!l) LABELS.set(s, (l = []));
  return l;
}

interface Piece {
  readonly key: string;
  readonly jobs: readonly (() => void)[];
}
/** 絵の列の代わり: ふだんはすぐ描けている（show(false)）。hold の間は頼みを溜め、release で 1 度に描けた事にする（show(true)） */
export class FakeArt {
  static hold = false;
  static waiting: { key: string; show: (fresh: boolean) => void }[] = [];
  static wants: string[] = [];
  dead = false;
  want(p: Piece | readonly Piece[], show: (fresh: boolean) => void): void {
    const key = 'key' in p ? p.key : p.map((x) => x.key).join('+');
    FakeArt.wants.push(key);
    if (FakeArt.hold) FakeArt.waiting.push({ key, show });
    else show(false);
  }
  destroy(): void {
    this.dead = true;
  }
  static release(): void {
    FakeArt.hold = false;
    for (const w of FakeArt.waiting.splice(0)) w.show(true);
  }
}
const piece = (key: string): Piece => ({ key, jobs: [] });
const size = (t: RaidTierId): { lengthM: number; beamM: number } => {
  const r = getEnemyRecord(gameData, raidTierRecordId(getRaidRules(gameData), t));
  return { lengthM: r.length_m, beamM: r.beam_m };
};
/** 着いた音の数・火花・行の光（作った所） */
export const fits = { n: 0, bursts: [] as { x: number; r: number }[], flashes: 0 };
/** vi.mock の工場が返す物（src の名 → 中身） */
export const mocks = {
  menu: { MenuButton: FakeButton, fitTextEn: (): void => undefined },
  label: { StoreLabel: FakeLabel },
  moment: { storeFit: (): void => void fits.n++, storeBurst: (_s: unknown, x: number, _y: number, r: number): void => void fits.bursts.push({ x, r }), storeFlash: (): void => void fits.flashes++ },
  queue: { StoreArtQueue: FakeArt, storeKey: (n: string): string => n },
  pier: { scrimPiece: (_s: unknown, n: string) => piece(`scrim-${n}`) },
  port: { portPiece: () => piece('port'), wetPiece: (_s: unknown, _w: number, i: number) => piece(`wet-${i}`), portWetRect: () => ({ x: 0, y: 0, w: 1, h: 1 }) },
  upgrade: { ensureUpgrade: (_s: unknown, k: string) => piece(`up-${k}`), UPGRADE_ART_W: 118 },
  path: {
    PATH_ART_K: 2, SHIP_PAD: 14, PATH_MARK: { check: {}, lock: {}, arrow: {}, notch: {}, glow: { w: 128, h: 64 } },
    markRef: (id: string) => piece(`mark-${id}`), plateRef: (id: string) => piece(`path-${id}`), cardRef: (id: string) => piece(`card-${id}`), pathPieces: () => [piece('mark-check')],
    tierPiece: (_s: unknown, _d: unknown, t: RaidTierId) => piece(`tier-${t}`), tierSize: (_d: unknown, t: RaidTierId) => size(t),
    shipPiece: (_s: unknown, _d: unknown, t: RaidTierId, at: string) => piece(`ship-${t}-${at}`), boatPiece: () => piece('pt'),
  },
} as const;

export interface InfoShown {
  readonly meta: string;
  readonly name: string | readonly [string, string];
  readonly warn: string;
}
interface Row {
  readonly btn: FakeButton;
}
interface Pic {
  readonly img: FakeObj;
  readonly shown: boolean;
  readonly fade: { v: number };
}
export interface DockView {
  readonly btn: FakeButton;
  readonly ship: Pic | null;
  readonly wet: Pic | null;
  readonly shade: Pic;
  readonly ghostTier: RaidTierId | null;
  readonly frame: FakeObj;
  readonly labels: FakeLabel[];
  readonly dim: boolean;
  readonly shipScale: number;
}
export interface TrackView {
  readonly btn: FakeButton;
  readonly blinkJ: number;
  readonly flash: FakeObj;
  readonly pips: FakeObj[];
  readonly dot: FakeObj;
  readonly name: FakeLabel;
  readonly value: FakeLabel;
  readonly words: readonly (FakeLabel | null)[];
  readonly plate: Pic;
  readonly emblem: Pic;
  readonly mark: Pic;
  readonly strip: FakeObj;
  readonly top: FakeObj;
  readonly gauge: FakeObj;
}
export interface BasinView {
  readonly btn: FakeButton;
  readonly boats: Pic[];
  readonly next: FakeObj[];
  readonly frame: FakeObj | null;
}
interface View {
  readonly cards: readonly unknown[];
  readonly docks: readonly DockView[];
  readonly raid: { readonly chips: FakeButton[]; readonly rows: readonly (TrackView & Row)[]; readonly basin: BasinView; readonly dock: number; readonly shown: number; readonly path: { notch: Pic; cards: { ship: Pic; plate: Pic; strip: FakeObj; words: (FakeLabel | null)[] }[] } };
  show(i: number): void;
  preview(price: number, k: 0 | 1): void;
  scroll(): number;
  destroy(): void;
}

/** 組んだ画面（シーンの代わり） */
export interface Mounted {
  readonly scene: FakeScene;
  readonly view: View;
  readonly entries: readonly StoreEntry[];
  readonly info: InfoShown[];
  /** 財布の減り（spend の引数） */
  readonly spent: [number, number][];
  /** シーンの今の選び・2 択・替える先 */
  readonly at: { sel: number; branch: 0 | 1; swap: RaidTierId | null };
  select(i: number): void;
  /** 主ボタンの 1 回目・3 秒が過ぎた */
  press(): void;
  lapse(): void;
}
export interface MountOpts {
  readonly points?: number;
  readonly sel?: number;
  readonly fx?: unknown;
  readonly off?: readonly string[];
  readonly W?: number;
  readonly first?: number;
}

type ViewClass = new (host: object, shell: object, info: object) => View;
let StoreRaidView: ViewClass;
/** 画面の class を読む（試験の側が vi.mock の後に 1 回呼ぶ。ここの頭で読むと、この kit を待つ mock の工場と待ち合って止まる。名を組んで読む＝tsconfig.node.json の型検査に DOM の module を入れない） */
export async function loadRaidView(): Promise<void> {
  ({ StoreRaidView } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'store-raid-view'].join('/'))) as { StoreRaidView: ViewClass });
}

/** scenes/store-scene の create・select・arm・resetAction・onAction の 1 回目と同じ順で動かす */
export function mount(owned: readonly string[], o: MountOpts = {}): Mounted {
  const scene = new FakeScene();
  if (o.fx !== undefined) scene.registry.set(STORE_RAID_FX_KEY, o.fx);
  const off = o.off ?? [];
  const state: StoreState = { ...emptyStoreState(), owned: [...owned], off: [...off], points: o.points ?? 0 };
  const entries = isEn() ? storeEntriesOfEn(gameData, 'ally', owned, off) : storeEntriesOf(gameData, 'ally', owned, off);
  const at: Mounted['at'] = { sel: o.sel ?? 0, branch: 0, swap: null };
  const info: InfoShown[] = [];
  const spent: [number, number][] = [];
  const arm = (t: RaidTierId | null, k: 0 | 1): void => {
    at.swap = t;
    at.branch = k === 1 && entries[at.sel]?.alt ? 1 : 0;
    view.preview(-1, at.branch);
  };
  const select = (i: number): void => {
    at.sel = i;
    view.show(i);
    arm(null, openingBranch(state, entries[i]!));
  };
  const host = {
    scene, data: gameData, width: o.W ?? 1560, entries, state, progress: { done: 0, total: 13 }, first: o.first ?? 0,
    pick: select, branch: (k: 0 | 1) => arm(null, k), armSwitch: (t: RaidTierId | null) => arm(t, t === null ? openingBranch(state, entries[at.sel]!) : 0),
  };
  const view: View = new StoreRaidView(host, { spend: (a: number, b: number) => void spent.push([a, b]) }, { meta: new FakeLabel(scene, 0, 0, 20, ''), show: (v: InfoShown) => void info.push(v) });
  select(at.sel);
  return {
    scene, view, entries, info, spent, at, select,
    press: () => {
      const e = entries[at.sel]!;
      view.preview(at.branch === 1 ? e.alt!.price : e.price, at.branch);
    },
    lapse: () => view.preview(-1, at.branch),
  };
}

export const dockAt = (m: Mounted, n: number): number => m.entries.findIndex((e) => e.dock === n);
export const trackAt = (m: Mounted, t: RaidUpgradeClass, slot: number): number => m.entries.findIndex((e) => e.track?.cls === t && e.track.era === 'base' && e.track.slot === slot);
export const chip = (m: Mounted, t: RaidTierId): FakeButton => m.view.raid.chips[RAID_TIER_IDS.indexOf(t)]!;
/** 太い琥珀の枠が付いている物（改装の道の札の級・強化の札の番号・隊）。主ボタンが行う 1 つだけのはず */
export function amber(m: Mounted): string[] {
  return [
    ...RAID_TIER_IDS.filter((t) => chip(m, t).selected),
    ...m.view.raid.rows.flatMap((r, s) => (r.btn.selected ? [`row${s}`] : [])),
    ...(m.view.raid.basin.frame?.visible ? ['squad'] : []),
  ];
}
/** 見えている字 */
export const seen = (m: Mounted): string[] => labelsOf(m.scene).filter((l) => l.shown && !l.dead && l.text !== '').map((l) => l.text);
