// ストア（v0.9.0 S1。v0.13.7 で作り直した）: ここは流れだけ＝選ぶ・2 回押し（交換する → 本当に交換）・保存・作り直し・タブ・戻る。物は描かない: 上の段は ui/store-shell、主ボタンは ui/store-actions、
// 左の説明の列は ui/store-info、タブの中身は ui/store-gear-view（艇の装備＝桟橋）と ui/store-raid-view（殴り込み＝母港）。約束は ui/store-view の StoreHost・StoreTabView、文の選びは ui/store-scene-parts。
// Title の「ストア」から（13 任務の達成か ?debug&store=1）。編成の画面の「味方を足す」から来た時は殴り込みのタブで開き、右上は「← 編成」（来る所はみな init を明示して渡す＝Phaser は省くと前回の物を使い回す）。
// 曲は Title が頼んだメニューの曲のまま（音の層を import しない＝tests/sfx-rules の許可表の外。交換の音は ui/store-moment）。update は持たない（§7）。
// 交換と装着の入り切りは保存（systems/store-storage。交換は点を引くのと持ち物に足すのを 1 回の setItem）してから作り直す。絵のテクスチャは作り直しとタブでは残す（同じコマで濃いまま出る＝ちらつかない）・
// 出る時に消す。選んだ札・札の帯の位置・種類ごとの前の札は作り直しをまたいで渡す。
// 札の並び（表の順）・状態・主ボタンの act は ui/store-entries のまま。重巡のドックの改装の 2 択は主ボタン 1 つと、改装の道の札で選ぶ branch（0 戦艦・1 水上機母艦。v0.13.7）。
import Phaser from 'phaser';
import { dropMissionArt } from '../assets/mission-art';
import { dropStoreTextures } from '../assets/store-art-queue';
import { GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_DATA, RENDER_SCALE, SCENE_KEYS } from '../config/game-config';
import { getGameData } from '../config/game-data';
import type { StoreCat } from '../config/store-gear-config';
import { STORE_BACK_JA, STORE_BACK_RAID_JA, STORE_BG, STORE_CONFIRM_MS, STORE_SAVE_FAILED_JA, STORE_SAVE_FAILED_TOGGLE_JA } from '../config/store-layout-config';
import { PORT_INFO, portActionRect, portGeo, portWide } from '../config/store-port-config';
import { STORE_RAID_FX_KEY } from '../config/store-raid-config';
import { STAGE_INFO, STORE_GEAR_FX_KEY, gearGeo, stageActionRect } from '../config/store-stage-config';
import type { RaidTierId } from '../core/raid-refit';
import type { StoreState } from '../core/store';
import { openingBranch, openingEntry } from '../core/store-next';
import { STORE_EN } from '../i18n/en/store';
import { pick } from '../i18n/lang';
import { raidIsOpen } from '../systems/raid-entry';
import { loadRaidCleared } from '../systems/raid-storage';
import { rewardProgress } from '../systems/sortie-loadout';
import { loadStoreState, purchaseStoreAlly, purchaseStoreItem, setStoreItemEquipped, switchStoreDock } from '../systems/store-storage';
import { StoreActions } from '../ui/store-actions';
import { storeDockSwitchFx, storeRaidFxPrice, storeRaidFxValue, type StoreEntry, type StoreTab } from '../ui/store-entries';
import { StoreGearView } from '../ui/store-gear-view';
import { StoreInfo } from '../ui/store-info';
import { spreadLabels } from '../ui/store-label';
import { StoreRaidView } from '../ui/store-raid-view';
import { storeConfirmText, storeHintLines, storeMainAction, storeTabEntries, storeTabSubs } from '../ui/store-scene-parts';
import { StoreShell } from '../ui/store-shell';
import { storeItemMissionIds } from '../ui/store-texts';
import type { StoreHost, StoreTabView } from '../ui/store-view';

/** 来る時と作り直しの時に渡す物。selected が無ければ開いた時の札（core/store-next の openingEntry） */
interface StoreInit {
  selected?: number;
  /** 保存できなかった時の一言 */
  notice?: string;
  tab?: StoreTab;
  /** 右上の行き先のシーンの鍵（編成の画面から来た時だけ。無ければ Title） */
  back?: string;
  /** 札の帯の左端の札・種類ごとに前に選んだ札・改装の 2 択（作り直しの前の物） */
  first?: number;
  cat?: Partial<Record<StoreCat, number>>;
  branch?: 0 | 1;
}
/** 殴り込みのタブの中身のうち、道具（scripts/headless）が読む所 */
type RaidParts = { readonly docks?: readonly unknown[]; readonly raid?: unknown };

const nat = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined);

export class StoreScene extends Phaser.Scene {
  private shell?: StoreShell;
  private info?: StoreInfo;
  private view?: StoreTabView & RaidParts;
  private gear?: StoreGearView;
  private action?: StoreActions;
  private entries: readonly StoreEntry[] = [];
  private state!: StoreState;
  private selected = 0;
  /** 選んだドックの替える先（持っている艦級を押した。無ければ null）と、重巡のドックの改装の 2 択 */
  private swapTier: RaidTierId | null = null;
  private branchK: 0 | 1 = 0;
  private notice = '';
  private tab: StoreTab = 'gear';
  private backKey: string = SCENE_KEYS.title;
  private came: StoreInit = {};
  /** ご褒美の進み（史実 × デフォルトで達成した任務 / 13。create で 1 回） */
  private progress = { done: 0, total: 0 };
  /** 「本当に交換」を待っている（押せば交換。3 秒は主ボタンの帯が数え、縮み切れば戻る＝時計は 1 つ） */
  private confirming = false;
  /** 二重遷移の防止と、ストアを出る（絵を消す） */
  private leaving = false;
  private gone = false;

  constructor() {
    super(SCENE_KEYS.store);
  }

  init(d: unknown): void {
    const o = (typeof d === 'object' && d !== null ? d : {}) as StoreInit;
    this.came = o;
    this.tab = o.tab === 'ally' ? 'ally' : 'gear';
    this.backKey = o.back === SCENE_KEYS.raidMenu ? SCENE_KEYS.raidMenu : SCENE_KEYS.title;
    this.confirming = false;
    this.notice = '';
    this.gone = false;
  }

  create(): void {
    dropMissionArt(this); // 前の任務の陸と礁と砲台の絵を下ろす（約 20 MB。v0.13.17）
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2).setBackgroundColor(STORE_BG);
    this.leaving = false;
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const tabs = raidIsOpen(data); // 殴り込みが開いていなければタブは無い
    if (!tabs) this.tab = 'gear';
    const ally = this.tab === 'ally';
    const s = (this.state = loadStoreState(data));
    const gear = storeTabEntries(data, 'gear', s, 0); // 今の言語で 1 回（言語は Title でしか替わらない）
    const raid = tabs ? storeTabEntries(data, 'ally', s, loadRaidCleared()) : []; // 勝った一番先の面＝時代の品が開いているか（v0.14.0）
    this.entries = ally ? raid : gear;
    this.progress = rewardProgress(data);
    const want = nat(this.came.selected);
    this.selected = want === undefined ? openingEntry(s, this.entries, (i) => storeItemMissionIds(data, this.entries[i]!.item!).length) : want < this.entries.length ? want : 0;

    spreadLabels(this, `store-${this.tab}`);
    const W = GAME_WIDTH;
    const back = this.backKey === SCENE_KEYS.raidMenu ? pick(STORE_BACK_RAID_JA, STORE_EN.backRaid) : pick(STORE_BACK_JA, STORE_EN.back);
    const note = storeHintLines(data, this.tab)[1] ?? '';
    this.shell = new StoreShell(this, W, { tab: this.tab, tabs, ...storeTabSubs(data, s, gear, raid), points: s.points, back, note }, { tab: (t) => this.switchTab(t), back: () => this.leave() });
    this.info = ally ? new StoreInfo(this, STAGE_INFO.x, portGeo(W).colW, PORT_INFO.statPx[portWide(W) ? 1 : 0]) : new StoreInfo(this, STAGE_INFO.x, gearGeo(W).colW);
    const host: StoreHost = {
      scene: this, data, width: W, entries: this.entries, state: s, progress: this.progress, first: nat(this.came.first) ?? 0,
      pick: (i) => this.select(i), branch: (k) => this.arm(null, k), armSwitch: (t) => this.arm(t, t === null ? this.home : 0),
    };
    if (ally) this.view = new StoreRaidView(host, this.shell, this.info);
    else this.view = this.gear = new StoreGearView(host, this.shell, this.info, this.came.cat);
    this.action = new StoreActions(this, W, () => this.onAction(), (ally ? portActionRect(W) : stageActionRect(W)).h);
    this.select(this.selected);
    if (this.came.branch === 1) this.arm(null, 1);
    this.say(typeof this.came.notice === 'string' ? this.came.notice : '');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.close());
  }

  /** 道具と試験が読む物（番号は entries と同じ） */
  get cards(): StoreTabView['cards'] {
    return this.view?.cards ?? [];
  }
  get docks(): readonly unknown[] {
    return this.view?.docks ?? [];
  }
  get raid(): unknown {
    return this.view?.raid;
  }
  get tabs(): StoreShell['tabs'] {
    return this.shell?.tabs ?? [];
  }
  get back(): StoreShell['back'] | undefined {
    return this.shell?.back;
  }

  /** 選んだドックの 2 択の初め（重巡のドックで、戦艦の点が足りず水上機母艦には足りる時だけ 1） */
  private get home(): 0 | 1 {
    return openingBranch(this.state, this.entries[this.selected]!);
  }

  /** 品を選ぶ（押した時だけ）: 替える先と 2 択は元に戻し、「本当に交換」は取り消す */
  select(i: number): void {
    if (!this.entries[i] || !this.view) return;
    this.selected = i;
    this.view.show(i);
    this.arm(null, this.home);
  }

  /** 選んだドックの替える先（null は取り消し）と、重巡のドックの改装の 2 択（0 戦艦・1 水上機母艦）。主ボタンは選んだ方 1 つ */
  private arm(t: RaidTierId | null, k: 0 | 1): void {
    this.say('');
    this.swapTier = t;
    this.branchK = k === 1 && this.entries[this.selected]?.alt ? 1 : 0;
    this.resetAction();
  }

  /** 保存できなかった一言（'' で消す＝次に押した時） */
  private say(text: string): void {
    if (text === this.notice) return;
    this.notice = text;
    this.shell?.notice(text);
    this.gear?.captions(text === '');
  }

  /** 主ボタンを選んだ品の今の状態に戻す。タブの中身へは preview(−1, 今の 2 択)（初めの 1 回も）。財布の「→ N 点」は 1 回目を押していた時だけ消す（交換の直後の「−N 点」を消さない） */
  private resetAction(): void {
    if (this.confirming) {
      this.confirming = false;
      this.shell?.after(null);
    }
    const e = this.entries[this.selected];
    if (!e) return;
    this.view?.preview(-1, this.branchK);
    this.action?.set(storeMainAction(this.state, e, this.progress, this.swapTier, this.branchK));
  }

  /** 主ボタン: 交換は 2 段押し（3 秒の内にもう一度）。交換・装着の入り切り・艦の入れ替えは保存して作り直す */
  private onAction(k: 0 | 1 = this.branchK): void {
    const e = this.entries[this.selected];
    if (this.leaving || !e || (k === 1 && !e.alt)) return;
    if (k !== this.branchK) this.arm(null, k);
    this.say('');
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const v = storeMainAction(this.state, e, this.progress, this.swapTier, k);
    if (v.act === 'switch') {
      const r = switchStoreDock(data, e.dock, v.tier!); // 1 回押しで替えて保存。保存できた時だけ前の艦の級を置く（作り直しの後にその長さから）
      const fx = storeDockSwitchFx(r, e.fit);
      if (fx !== null) this.registry.set(STORE_RAID_FX_KEY, fx);
      return this.rebuild(r.ok && !r.saved ? 'keep' : null);
    }
    if (v.act === 'toggle') {
      const off = this.state.off.includes(e.id);
      setStoreItemEquipped(data, e.id, off);
      const saved = loadStoreState(data).off.includes(e.id) !== off; // 書けなければ前のまま＝一言を出す
      if (saved) this.registry.set(STORE_GEAR_FX_KEY, { id: e.id, price: 0 });
      return this.rebuild(saved ? null : 'keep');
    }
    if (v.act === 'goto') {
      // まだ届いていない艦級へ進むドック。重巡のドックなら、点に依らず来た強化の艦級の方の改装を選んでおく（水上機母艦の強化から来て戦艦の改装を出さない・逆も＝最終段は替えられない）
      const i = this.entries.findIndex((x) => x.dock === v.dock);
      this.select(i);
      const alt = this.entries[i]?.alt;
      if (alt && this.branchK === 1) this.arm(null, 0); // もう水上機母艦を選んである時も、下で選び直して ▲ をその艦級へ
      if (alt && alt.tier === e.track?.cls) this.arm(null, 1);
      return;
    }
    if (v.act !== 'buy') return; // ご褒美・交換済み・前の品がまだ・点が足りない（主ボタンは押せない）
    const alt = k === 1 ? e.alt : null;
    const id = alt ? alt.id : e.id;
    const price = alt ? alt.price : e.price;
    if (!this.confirming) {
      const c = storeConfirmText(e, alt ?? e.ally, price);
      this.confirming = true;
      this.action?.confirm(c.title, c.sub, STORE_CONFIRM_MS, () => this.resetAction());
      this.shell?.after(this.state.points - price);
      this.view?.preview(price, k);
      return;
    }
    const r = e.ally ? purchaseStoreAlly(data, id) : purchaseStoreItem(data, id);
    const fx = storeRaidFxPrice(r, e, price); // 作り直しの後の 1 回の見せ方（保存できた交換だけ。ドックは出ていた艦の級も）
    if (fx !== null) this.registry.set(STORE_RAID_FX_KEY, storeRaidFxValue(fx, e));
    if (e.item && r.ok && r.saved) this.registry.set(STORE_GEAR_FX_KEY, { id, price });
    this.rebuild(r.ok && !r.saved ? 'buy' : null);
  }

  private switchTab(t: StoreTab): void {
    if (this.leaving || t === this.tab) return;
    this.leaving = true;
    this.scene.restart({ tab: t, back: this.backKey } satisfies StoreInit);
  }

  /** 作り直す（選んだ札・帯の位置はそのまま。failed ＝ 保存できなかった物〔交換・入り切りと入れ替え〕の一言と、選んでいた 2 択） */
  private rebuild(failed: 'buy' | 'keep' | null): void {
    this.leaving = true;
    const notice = failed === 'buy' ? pick(STORE_SAVE_FAILED_JA, STORE_EN.saveFailed) : failed ? pick(STORE_SAVE_FAILED_TOGGLE_JA, STORE_EN.saveFailedToggle) : '';
    this.scene.restart({ selected: this.selected, notice, tab: this.tab, back: this.backKey, first: this.view?.scroll() ?? 0, cat: this.gear?.last ?? {}, branch: failed ? this.branchK : 0 } satisfies StoreInit);
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = this.gone = true;
    if (this.backKey === SCENE_KEYS.raidMenu) this.scene.start(SCENE_KEYS.raidMenu, {});
    else this.scene.start(SCENE_KEYS.title);
  }

  /** 閉じる（作り直し・タブ・戻る）。絵のテクスチャは出る時だけ消す */
  private close(): void {
    this.confirming = false;
    for (const x of [this.view, this.info, this.action, this.shell]) x?.destroy();
    this.view = this.gear = this.info = this.action = this.shell = undefined;
    if (this.gone) dropStoreTextures(this);
  }
}
