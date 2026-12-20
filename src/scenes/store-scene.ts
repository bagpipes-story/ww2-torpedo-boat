// ストア（v0.9.0 S1。spec-v0900 §4.6）: 財布・品の格子（題・効きの短い文・状態）・選んだ品の説明と効く任務・右下の主ボタン（交換する → 本当に交換 → 交換／外す ⇄ 装着する）・「← 任務一覧」。
// Title の左上の「ストア」から（13 任務の達成か ?debug&store=1）。曲は Title が頼んだメニューの曲のまま（音の層を import しない＝tests/sfx-rules の許可表の外）。静的な画面: 物体は create で 1 回だけ作り、update は持たない（§7）。品を選ぶと変わった物だけ setText・setSelected。
// v0.9.0 IP3: ご褒美「歴戦の乗員」の札（まだなら右に進み n/13・主ボタンは「ご褒美」で押せない。渡した後はほかの品と同じ 外す ⇄ 装着する）。
// 交換と装着の入り切りは保存（systems/store-storage。交換は点を引くのと持ち物に足すのを 1 回の setItem）してから作り直す（格子の状態・財布を組み直す＝Title のタブと同じ作法）。
// v0.10.2: 殴り込みが開いている端末は左上にタブ「艇の装備」「殴り込み」（題の代わり。味方は data の別の表 allies・前の品の後でしか交換できない・装着の入り切りは無い）。1 枚の中身と主ボタンは
// ui/store-entries（v0.9 の主ボタンの決めもそこへ移した）。編成の画面の「味方を足す」から来た時は味方のタブで開き、右上は「← 編成」（来る所はみな init を明示して渡す＝Phaser は省くと前回の物を使い回す）。
// v0.11.0 S6: 英語（札は ui/store-entries-en、語は i18n/en/store の STORE_EN）。言語は Title でしか替わらない＝札は create の 1 回だけ組む（今の言語で）。
// v0.13.1 S1（ユーザーの要望「4隻を1隻ずつスロットで管理…スロットの見た目はドック風に」）: 殴り込みのタブは 左の列に札 3 枚（隊・遠距離雷撃・応急修理）・右の列に 4 つのドック
// （岸壁の絵 assets/dock-art の 1 枚の上に ui/store-dock の行。配備した艦を同じ縮尺で据える）。主ボタンは ドックなら 配備する → 本当に配備。
// v0.13.1 IP3-4（ユーザーの決め U-A22・U-A23・ストアの UI の改修）: 殴り込みのタブの左の列は 隊の札・艦級のタブ 5 つ・見出し・強化の 2 行（ui/store-raid-panel。品の順の選べる物の代わりを入れる）。IP3-4b: 交換の後の見せ方は registry の値段・1 回目の押しは preview・まだの艦級は「第 N ドックへ」（goto）。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_DATA, RENDER_SCALE, SCENE_KEYS } from '../config/game-config';
import { getEnemyRecord, getGameData } from '../config/game-data';
import {
  STORE_ALLY_LEAD_JA, STORE_BACK_JA, STORE_BACK_PX, STORE_BACK_RAID_JA, STORE_CARD_STATE_PX, STORE_CARD_SUB_PX, STORE_CARD_TITLE_PX, STORE_CONFIRM_JA, STORE_CONFIRM_MS, STORE_DESC_GAP,
  STORE_DESC_LINE_GAP, STORE_DESC_PX, STORE_DESC_WRAP, STORE_HINT_JA, STORE_HINT_PX, STORE_LEAD_JA, STORE_LEAD_PX, STORE_LEAD_TABBED_JA, STORE_LEAD_TABS_Y, STORE_LEAD_Y, STORE_MARGIN, STORE_SAVE_FAILED_JA, STORE_TAB_ALLY_JA,
  STORE_TAB_GEAR_JA, STORE_TAB_PX, STORE_TAB_SELECTED_SUB_JA, STORE_TAB_SUB_JA, STORE_TAB_SUB_PX, STORE_TITLE_JA, STORE_TITLE_PX, STORE_TITLE_X, STORE_TITLE_Y, STORE_WALLET_PX, storeBackRect,
  storeCardPadY, storeCardRect, storeDockRect, storeGridBottom, storeGridLeft, storeTabRect, storeWalletAnchor,
} from '../config/store-layout-config';
import { HOME_COLOR_TEXT, HUD_COLOR, HUD_COLOR_STRONG, HUD_COLOR_WARN, hudTextStyle } from '../config/ui-config';
import { getRaidRules } from '../config/raid-data';
import { DOCK_CLASS_JA, DOCK_CONFIRM_JA, DOCK_EMPTY_JA, DOCK_REFIT_CONFIRM_JA, STORE_DOCK_GAP_Y, STORE_DOCK_H } from '../config/store-dock-config';
import { allyTierTextureKey, type AllyTierArtId } from '../config/ally-tier-art-config';
import { raidTierRecordId } from '../config/raid-class-upgrades';
import { ensureAllyTierTextures } from '../assets/ally-tier-art';
import { StoreActions } from '../ui/store-actions';
import { DOCK_PANEL_KEY, ensureDockTextures } from '../assets/dock-art';
import { StoreDockRow, type StoreDockShip } from '../ui/store-dock';
import { StoreRaidPanel } from '../ui/store-raid-panel';
import { STORE_RAID_FX_KEY, STORE_RAID_MAX_TEXT, STORE_RAID_SQUAD_PAD_Y, storeRaidBottom, storeRaidSquadRect } from '../config/store-raid-config';
import { DOCK_EN } from '../i18n/en/store';
import type { StoreState } from '../core/store';
import { raidIsOpen } from '../systems/raid-entry';
import { loadStoreState, purchaseStoreAlly, purchaseStoreItem, setStoreItemEquipped } from '../systems/store-storage';
import { MenuButton, addBuildLabel, menuWrapStyle } from '../ui/menu-ui';
import { STORE_TABS, storeAllyHintJa, storeDockArtTiers, storeDockGhostTier, storeEntriesOf, storeEntryAction, storeEntryState, storeRaidFxPrice, storeRefitAction, type StoreEntry, type StoreTab } from '../ui/store-entries';
import { storeAllyHintEn, storeEntriesOfEn, storeEntryActionEn, storeEntryStateEn, storeRefitActionEn } from '../ui/store-entries-en';
import { formatPoints, walletJa, type StoreCardTone } from '../ui/store-texts';
import { walletEn } from '../ui/store-texts-en';
import { rewardProgress } from '../systems/sortie-loadout';
import { isEn, pick } from '../i18n/lang';
import { STORE_EN } from '../i18n/en/store';
import { EN_TITLE } from '../i18n/en/title';

/** 来る時と作り直しの時に渡す物（選んでいた品・保存できなかった時の一言・タブ・右上の行き先） */
interface StoreInit {
  selected?: number;
  notice?: string;
  tab?: StoreTab;
  /** 右上の行き先のシーンの鍵（編成の画面から来た時だけ。無ければ Title） */
  back?: string;
}

const TONE_COLOR: Record<StoreCardTone, string> = { price: HUD_COLOR_STRONG, short: HUD_COLOR, on: HOME_COLOR_TEXT, off: HUD_COLOR, poor: HUD_COLOR_WARN, max: STORE_RAID_MAX_TEXT };

export class StoreScene extends Phaser.Scene {
  private cards: MenuButton[] = [];
  /** v0.13.1 S1: ドックの行（殴り込みのタブだけ）と、品の順の選べる物（札とドックの行） */
  private docks: StoreDockRow[] = [];
  private picks: { setSelected(v: boolean): void }[] = [];
  private dockPanel?: Phaser.GameObjects.Image;
  /** v0.13.1 IP3-4: 殴り込みのタブの艦級のタブと強化の行 */
  private raid?: StoreRaidPanel;
  private tabs: MenuButton[] = [];
  private action?: StoreActions;
  /** 2 回押しの 1 回目を押したボタン（0＝上か 1 つ・1＝重巡のドックの下＝水上機母艦） */
  private confirmK: 0 | 1 = 0;
  private back?: MenuButton;
  private desc?: Phaser.GameObjects.Text;
  private missions?: Phaser.GameObjects.Text;
  private entries: readonly StoreEntry[] = [];
  private state!: StoreState;
  private selected = 0;
  private notice = '';
  private tab: StoreTab = 'gear';
  private backKey: string = SCENE_KEYS.title;
  /** ご褒美の進み（v0.9.0 IP3。史実 × デフォルトで達成した任務 / 13。create で 1 回） */
  private progress = { done: 0, total: 0 };
  /** 「本当に交換」の 3 秒（押せば交換・過ぎれば「交換する」へ戻る） */
  private confirm?: Phaser.Time.TimerEvent;
  /** 二重遷移の防止 */
  private leaving = false;

  constructor() {
    super(SCENE_KEYS.store);
  }

  init(d: unknown): void {
    const o = (typeof d === 'object' && d !== null ? d : {}) as StoreInit;
    this.selected = typeof o.selected === 'number' && Number.isInteger(o.selected) ? o.selected : 0;
    this.notice = typeof o.notice === 'string' ? o.notice : '';
    this.tab = o.tab === 'ally' ? 'ally' : 'gear';
    this.backKey = o.back === SCENE_KEYS.raidMenu ? SCENE_KEYS.raidMenu : SCENE_KEYS.title;
    this.cards = [];
    this.docks = [];
    this.picks = [];
    this.tabs = [];
    this.confirm = undefined;
    this.raid = undefined;
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.leaving = false;
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const tabbed = raidIsOpen(data); // 殴り込みが開いていなければタブは無い（v0.10.1 と同じ画面）
    if (!tabbed) this.tab = 'gear';
    this.state = loadStoreState(data);
    this.entries = isEn() ? storeEntriesOfEn(data, this.tab, this.state.owned) : storeEntriesOf(data, this.tab, this.state.owned); // 味方は種類ごとに次の品（v0.10.3 IP1。交換の後の組み直しで次の品へ替わる）
    this.progress = rewardProgress(data);
    const n = this.entries.length;
    if (this.selected < 0 || this.selected >= n) this.selected = 0;

    addBuildLabel(this);
    // タブのある時は題を出さず一言の頭に「ストア ・ 」（タブは題の所＝Title の左上と同じ所。ビルド番号にかからない）
    if (!tabbed) this.add.text(STORE_TITLE_X, STORE_TITLE_Y, pick(STORE_TITLE_JA, STORE_EN.title), hudTextStyle(STORE_TITLE_PX, HUD_COLOR_STRONG)).setDepth(DEPTH.hud);
    const lead = isEn() ? (!tabbed ? STORE_EN.lead : this.tab === 'ally' ? STORE_EN.allyLead : STORE_EN.leadTabbed) : !tabbed ? STORE_LEAD_JA : this.tab === 'ally' ? STORE_ALLY_LEAD_JA : STORE_LEAD_TABBED_JA;
    this.add.text(STORE_TITLE_X, tabbed ? STORE_LEAD_TABS_Y : STORE_LEAD_Y, lead, hudTextStyle(STORE_LEAD_PX, HUD_COLOR)).setDepth(DEPTH.hud);
    const wa = storeWalletAnchor(GAME_WIDTH);
    this.add.text(wa.x, wa.y, isEn() ? walletEn(this.state.points) : walletJa(this.state.points), hudTextStyle(STORE_WALLET_PX, HUD_COLOR_STRONG)).setOrigin(1, 0.5).setDepth(DEPTH.hud);
    if (tabbed) {
      STORE_TABS.forEach((t, i) => {
        const on = t === this.tab;
        const title = isEn() ? (t === 'ally' ? STORE_EN.tabAlly : STORE_EN.tabGear) : t === 'ally' ? STORE_TAB_ALLY_JA : STORE_TAB_GEAR_JA;
        const sub = isEn() ? (on ? EN_TITLE.tabSelected : EN_TITLE.tabSub) : on ? STORE_TAB_SELECTED_SUB_JA : STORE_TAB_SUB_JA;
        const spec = { ...storeTabRect(i), title, titlePx: STORE_TAB_PX, sub, subPx: STORE_TAB_SUB_PX };
        const b = new MenuButton(this, { ...spec, align: 'center' }, () => this.switchTab(t));
        b.setSelected(on);
        this.tabs.push(b);
      });
    }

    // 品の格子（1 枚に 題・効きの短い文・右に状態）。押すと選ぶ（説明と主ボタンだけ変わる）。殴り込みのタブは 左の列に札・右の列にドック（v0.13.1 S1）
    const ally = this.tab === 'ally';
    const nDocks = this.entries.filter((e) => e.dock > 0).length;
    if (ally && nDocks > 0) this.addDockPanel(data, nDocks, storeDockArtTiers(this.entries)); // IP3-4b: 次の改装の影の段も開く時に描く
    if (ally) this.raid = new StoreRaidPanel(this, data, GAME_WIDTH, this.entries, this.state, this.selected, (i) => this.select(i));
    const padY = storeCardPadY(n); // 7 品から 10・9 品から 5（v0.9.2）
    this.entries.forEach((e, i) => {
      const st = isEn() ? storeEntryStateEn(this.state, e, this.progress) : storeEntryState(this.state, e, this.progress);
      if (e.dock > 0) {
        const row = this.addDock(data, e, st.text, TONE_COLOR[st.tone], () => this.select(i));
        this.docks.push(row);
        this.picks.push(this.raid ? this.raid.dockPick(row, e) : row);
        return;
      }
      if (e.track && this.raid) {
        this.picks.push(this.raid.trackPick(i, e, st.text, TONE_COLOR[st.tone]));
        return;
      }
      const r = ally ? storeRaidSquadRect(GAME_WIDTH) : storeCardRect(i, n, GAME_WIDTH);
      const card = new MenuButton(
        this,
        { ...r, title: e.nameJa, titlePx: STORE_CARD_TITLE_PX, sub: e.subJa, subPx: STORE_CARD_SUB_PX, ...(ally ? { padY: STORE_RAID_SQUAD_PAD_Y } : padY !== undefined ? { padY } : {}), right: st.text, rightPx: STORE_CARD_STATE_PX, rightColor: TONE_COLOR[st.tone], align: 'left' },
        () => this.select(i),
      );
      this.cards.push(card);
      this.picks.push(card);
    });

    // 下の帯: 説明（格子の下）・効く任務（味方は使う所）・保存できなかった一言・左下の一言
    const left = storeGridLeft(GAME_WIDTH);
    const bottom = ally ? storeRaidBottom(nDocks) : storeGridBottom(n);
    this.desc = this.add.text(left, bottom + STORE_DESC_GAP, '', menuWrapStyle(STORE_DESC_PX, HUD_COLOR_STRONG, STORE_DESC_WRAP)).setDepth(DEPTH.hud);
    this.missions = this.add.text(left, 0, '', menuWrapStyle(STORE_DESC_PX, HUD_COLOR, STORE_DESC_WRAP)).setDepth(DEPTH.hud);
    const hint = isEn() ? (this.tab === 'ally' ? storeAllyHintEn(data) : STORE_EN.hint) : this.tab === 'ally' ? storeAllyHintJa(data) : STORE_HINT_JA;
    this.add.text(left, GAME_HEIGHT - STORE_MARGIN, hint, menuWrapStyle(STORE_HINT_PX, HUD_COLOR, STORE_DESC_WRAP)).setOrigin(0, 1).setDepth(DEPTH.hud);

    this.action = new StoreActions(this, GAME_WIDTH, (k) => this.onAction(k));
    const backJa = isEn() ? (this.backKey === SCENE_KEYS.raidMenu ? STORE_EN.backRaid : STORE_EN.back) : this.backKey === SCENE_KEYS.raidMenu ? STORE_BACK_RAID_JA : STORE_BACK_JA;
    this.back = new MenuButton(this, { ...storeBackRect(GAME_WIDTH), title: backJa, titlePx: STORE_BACK_PX, align: 'center' }, () => this.leave());
    this.select(this.selected);
    if (this.notice !== '') {
      const m = this.missions;
      this.add.text(left, m.y + m.height + STORE_DESC_LINE_GAP, this.notice, menuWrapStyle(STORE_DESC_PX, HUD_COLOR_WARN, STORE_DESC_WRAP)).setDepth(DEPTH.hud);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.confirm?.remove(false);
      this.confirm = undefined;
      for (const c of this.cards) c.destroy();
      for (const d of this.docks) d.destroy();
      for (const t of this.tabs) t.destroy();
      this.cards = [];
      this.docks = [];
      this.picks = [];
      this.dockPanel = undefined;
      this.raid?.destroy();
      this.raid = undefined;
      this.tabs = [];
      this.action?.destroy();
      this.action = undefined;
      this.back?.destroy();
      this.back = undefined;
      this.desc = undefined;
      this.missions = undefined;
    });
  }

  /** 品を選ぶ（押した時だけ）: 枠・説明・効く任務・主ボタンを変える（「本当に交換」は取り消す） */
  select(i: number): void {
    const e = this.entries[i];
    if (!e || !this.desc || !this.missions) return;
    this.selected = i;
    this.picks.forEach((c, k) => c.setSelected(k === i));
    if (this.desc.text !== e.descJa) this.desc.setText(e.descJa);
    this.missions.setText(e.whereJa);
    this.missions.setY(this.desc.y + this.desc.height + STORE_DESC_LINE_GAP);
    this.resetAction();
  }

  /** 主ボタンを選んだ品の今の状態に（中身は ui/store-entries の storeEntryAction。重巡のドックは 2 つ目＝水上機母艦へ改装 も。v0.13.1 S2） */
  private resetAction(): void {
    this.confirm?.remove(false);
    this.confirm = undefined;
    const e = this.entries[this.selected];
    const a = this.action;
    if (!e || !a) return;
    a.layout(e.alt !== null);
    this.raid?.preview(-1, 0);
    a.set(0, isEn() ? storeEntryActionEn(this.state, e, this.progress) : storeEntryAction(this.state, e, this.progress));
    if (e.alt) a.set(1, isEn() ? storeRefitActionEn(this.state, e.alt) : storeRefitAction(this.state, e.alt));
  }

  /** 主ボタン: 交換は 2 段押し（3 秒の内にもう一度）。交換・装着の入り切りは保存して作り直す。k＝1 は重巡のドックの 2 つ目（水上機母艦へ改装。v0.13.1 S2） */
  private onAction(k: 0 | 1 = 0): void {
    if (this.leaving) return;
    const e = this.entries[this.selected];
    if (!e) return;
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const alt = k === 1 ? e.alt : null;
    if (k === 1 && !alt) return;
    const v = alt ? (isEn() ? storeRefitActionEn(this.state, alt) : storeRefitAction(this.state, alt)) : isEn() ? storeEntryActionEn(this.state, e, this.progress) : storeEntryAction(this.state, e, this.progress); // 言語で同じ act
    if (v.act === 'toggle') {
      setStoreItemEquipped(data, e.id, this.state.off.includes(e.id));
      this.rebuild('');
      return;
    }
    if (v.act === 'goto') return this.select(this.entries.findIndex((x) => x.dock === v.dock)); // IP3-4b: まだ届いていない艦級へ進むドック
    if (v.act !== 'buy') return; // ご褒美・交換済み・前の品がまだ・点が足りない（主ボタンは押せない）
    const id = alt ? alt.id : e.id;
    const price = alt ? alt.price : e.price;
    if (!this.confirm || this.confirmK !== k) {
      this.resetAction();
      const refit = e.ship !== null;
      const title = e.dock > 0 ? (refit ? pick(DOCK_REFIT_CONFIRM_JA, DOCK_EN.refitConfirm) : pick(DOCK_CONFIRM_JA, DOCK_EN.confirm)) : pick(STORE_CONFIRM_JA, STORE_EN.confirm);
      this.action?.confirm(k, title, isEn() ? STORE_EN.confirmSub(price, formatPoints(price)) : `${formatPoints(price)} 点 ・ もう一度押す`);
      this.confirmK = k;
      this.confirm = this.time.delayedCall(STORE_CONFIRM_MS, () => this.resetAction());
      this.raid?.preview(price, k);
      return;
    }
    const r = e.ally ? purchaseStoreAlly(data, id) : purchaseStoreItem(data, id);
    const fx = storeRaidFxPrice(r, e, price); // IP3-4b: 作り直しの後の 1 回の見せ方（ui/store-raid-panel が読んで消す）。IP3-4c: 保存できた交換だけ
    if (fx !== null) this.registry.set(STORE_RAID_FX_KEY, fx);
    this.rebuild(r.ok && !r.saved ? pick(STORE_SAVE_FAILED_JA, STORE_EN.saveFailed) : '');
  }

  /** ドックの岸壁の絵（1 枚。右の列の上端から）。v0.13.1 S2: ドックにいる段の艦の絵（軽巡・重巡・戦艦・水上機母艦）を初めて使う時に 1 回 */
  private addDockPanel(data: ReturnType<typeof getGameData>, rows: number, tiers: readonly AllyTierArtId[]): void {
    const r0 = storeDockRect(0, GAME_WIDTH);
    ensureDockTextures(this, data, getRaidRules(data).allies.enemyId, r0.w, rows);
    ensureAllyTierTextures(this, data, tiers);
    const h = rows * STORE_DOCK_H + (rows - 1) * STORE_DOCK_GAP_Y;
    this.dockPanel = this.add.image(r0.x + r0.w / 2, r0.y + h / 2, DOCK_PANEL_KEY).setScale(1 / RENDER_SCALE).setDepth(DEPTH.hud - 2);
  }

  /** ドックの 1 行（配備した艦は今の段の味方の青い絵を同じ縮尺で。v0.13.1 S2: 改装で艦が替わる） */
  private addDock(data: ReturnType<typeof getGameData>, e: StoreEntry, state: string, color: string, onTap: () => void): StoreDockRow {
    const ship = e.ship;
    const art = (t: AllyTierArtId | null): StoreDockShip | null => {
      if (t === null) return null;
      const rec = getEnemyRecord(data, raidTierRecordId(getRaidRules(data), t));
      return { key: allyTierTextureKey(t), lengthM: rec.length_m, beamM: rec.beam_m };
    };
    const cls = ship !== null ? pick(DOCK_CLASS_JA[ship], DOCK_EN.cls[ship]) : pick(DOCK_EMPTY_JA, DOCK_EN.empty);
    const spec = { rect: storeDockRect(e.dock - 1, GAME_WIDTH), n: e.dock, cls, state, stateColor: color, ship: art(ship), ghost: art(storeDockGhostTier(e)), spriteScale: data.hitRateModel.world.sprite_scale };
    return new StoreDockRow(this, spec, onTap); // IP3-4b: 次の改装の影（ghost）も同じ縮尺で
  }

  private switchTab(t: StoreTab): void {
    if (this.leaving || t === this.tab) return;
    this.leaving = true;
    this.scene.restart({ selected: 0, notice: '', tab: t, back: this.backKey } satisfies StoreInit);
  }

  private rebuild(notice: string): void {
    this.leaving = true;
    this.scene.restart({ selected: this.selected, notice, tab: this.tab, back: this.backKey } satisfies StoreInit);
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    if (this.backKey === SCENE_KEYS.raidMenu) this.scene.start(SCENE_KEYS.raidMenu, {});
    else this.scene.start(SCENE_KEYS.title);
  }
}
