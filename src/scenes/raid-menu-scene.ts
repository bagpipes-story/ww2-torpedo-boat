// 殴り込みモード（v0.10.1 S1b。CLAUDE.md §2「殴り込みモード」）の編成の画面: 面（届いた面の内を ◀ ▶ で）・全体方針（5 つ。ユーザーの決め U-A3。出撃の後も一時停止の画面で替えられる＝U-A2）・
// 隊と駆逐艦の数（手持ちの内。何も買っていない手持ちは 1 隊・駆逐艦 0＝ユーザーの要望「初期は絶対に勝てない…ストアで味方を追加してようやくクリア」）・右下の「出撃」・右上の「← タイトルへ」。
// Title の「殴り込み」と結果の板の「編成へ」・一時停止の「出撃をやめる」から来る。出撃は選びを覚えて（systems/raid-storage の recordRaidChoice。1 回の setItem）新しい夜（seed は sortieSeed）で Raid へ。
// 曲は Title と同じメニューの曲（戦闘では systems/raid-art が止める）。v0.10.2: 手持ちはストアの味方の品の分を足す（systems/raid-entry）。「出撃」の左に「味方を足す」（ストアの味方のタブへ）。
// v0.10.3: 左下に「装備: デフォルト／カスタム」（ユーザーの決め U1。殴り込みで効く装着中の品＝config/raid-loadout がある時だけ。選びは出撃の時に night-hunters.raid へ。gear はカスタムの時だけ）。
//   S2（U-A9）: 持っている駆逐艦の補強はいつも出撃の値の upgrades へ・見出しに「補強: …」。v0.11.0 S6: 英語（ui/raid-menu-texts-en・i18n/en/raid。英語だけ札の中に縮める＝fitTextEn）。
// 静的な画面（§7）: 物は create で 1 回だけ作り、update は持たない。押した時だけ変わった字を setText（値を覚えて同じなら書かない）・矢印の setEnabled・方針の setSelected。
// v0.13.1 S1（「4隻を1隻ずつスロットで管理するように」）: 駆逐艦の数の代わりにドックの入り切り（配備したドックだけ）→出撃の docks。S2: 題は改装の段の級（軽巡・重巡…）→出撃の dockTiers。
import Phaser from 'phaser';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_DATA, RENDER_SCALE, SCENE_KEYS, sortieSeed } from '../config/game-config';
import { getGameData, type GameData } from '../config/game-data';
import { MENU_FILL_ALPHA, MENU_FILL_COLOR, MENU_STROKE_ALPHA, MENU_STROKE_PX } from '../config/menu-config';
import { validateRaid } from '../config/raid-data';
import {
  RAID_MENU_ARROW_NEXT_JA, RAID_MENU_ARROW_PREV_JA, RAID_MENU_ARROW_PX, RAID_MENU_BACK_JA, RAID_MENU_BACK_PX, RAID_MENU_CARD_PAD_X, RAID_MENU_DOCTRINE_DESC_PX, RAID_MENU_DOCTRINE_DESC_Y,
  RAID_MENU_DOCTRINE_LABEL_JA, RAID_MENU_DOCTRINE_LABEL_Y, RAID_MENU_DOCTRINE_PX, RAID_MENU_FORCE_LABEL_Y, RAID_MENU_FORCE_PX, RAID_MENU_LABEL_PX, RAID_MENU_LEAD_JA, RAID_MENU_LEAD_PX, RAID_MENU_LEAD_Y,
  RAID_MENU_LOADOUT_DEFAULT_SUB_JA, RAID_MENU_LOADOUT_PX, RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX, RAID_MENU_SORTIE_JA, RAID_MENU_SORTIE_PX, RAID_MENU_STAGE_STATE_PX, RAID_MENU_STAGE_SUB_PX, RAID_MENU_STAGE_TITLE_PX, RAID_MENU_STORE_JA,
  RAID_MENU_FORCE_CARD_W, RAID_MENU_STORE_PX, RAID_MENU_STORE_SUB_PX, RAID_MENU_TITLE_JA, RAID_MENU_TITLE_PX, RAID_MENU_TITLE_X, RAID_MENU_TITLE_Y, raidMenuBackRect, raidMenuDescWrap, raidMenuDoctrineRect, raidMenuForceRects,
  RAID_MENU_DOCK_PAD_X, raidMenuDockTitlePx, RAID_MENU_DOCK_SUB_JA, RAID_MENU_DOCK_SUB_PX, raidMenuDockRect, raidMenuLoadoutRect, raidMenuSortieRect, raidMenuStageRects, raidMenuStoreRect, type RaidMenuRect,
} from '../config/raid-menu-config';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../config/store-dock-config';
import { raidEffectiveGear } from '../config/raid-loadout';
import { BRIEF_LOADOUT_CUSTOM_JA, BRIEF_LOADOUT_DEFAULT_JA } from '../config/store-layout-config';
import { getStoreCatalogue, storeItemById } from '../config/store-data';
import { HUD_COLOR, HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { RAID_DOCTRINE_IDS, raidStageNameJa, type RaidRules } from '../core/raid-data';
import { raidDocksOf, raidMenuInitial, type RaidLoadout, type RaidOwned } from '../core/raid-progress';
import { raidDockTiers } from '../core/raid-docks'; import { RAID_TIER_IDS } from '../core/raid-refit'; import { DEBUG_RAID_TIERS } from '../config/debug-raid'; // v0.13.1 S2
import { raidUpgradesOwned } from '../core/raid-allies';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { mpsToKt } from '../core/units';
import { sfxMusic } from '../systems/sfx-bus';
import { MUSIC_CTX_MENU } from '../config/sfx-music-config';
import { raidOwned } from '../systems/raid-entry';
import { raidStageSetup } from '../systems/raid-setup';
import type { RaidStart } from '../systems/raid-start';
import { loadRaidProgress, recordRaidChoice } from '../systems/raid-storage';
import { storeIsOpen } from '../systems/sortie-loadout';
import { equippedStoreItems, loadStoreState } from '../systems/store-storage';
import { loadoutSubEn, loadoutSubJa, walletJa } from '../ui/store-texts';
import { walletEn } from '../ui/store-texts-en';
import { MenuButton, addBuildLabel, fitTextEn, menuWrapStyle } from '../ui/menu-ui';
import { RAID_DOCTRINE_JA, raidStageJa } from '../ui/raid-lines';
import { raidStageEn, raidStageNameEn } from '../ui/raid-lines-en';
import { RAID_DOCTRINE_DESC_JA, raidEnemyNameJa, raidEscortBattleships, raidLabelUpgrades, raidOwnedLabelJa, raidSquadsJa, raidStageStateJa, raidStageSubJa } from '../ui/raid-menu-texts';
import { raidOwnedLabelEn, raidSquadsEn, raidStageStateEn, raidStageSubEn } from '../ui/raid-menu-texts-en';
import { isEn, pick } from '../i18n/lang';
import { RAID_DOCTRINE_DESC_EN, RAID_DOCTRINE_EN, RAID_MENU_EN } from '../i18n/en/raid';
import { LOADOUT_EN, STORE_SHORT_EN } from '../i18n/en/store';

/** 値の札（枠と字。押せない） */
interface ValueCard {
  readonly title: Phaser.GameObjects.Text;
  readonly sub: Phaser.GameObjects.Text | null;
  readonly right: Phaser.GameObjects.Text | null;
}

export class RaidMenuScene extends Phaser.Scene {
  private data0!: GameData;
  private rules!: RaidRules;
  private owned: RaidOwned = { squads: 1, destroyers: 0 };
  private reached = 1;
  private stage = 1;
  private doctrine = 'auto';
  private squads = 1;
  private docks = 0; // 選んだドック（ビット 0 が第 1 ドック。v0.13.1 S1）
  private readonly buttons: MenuButton[] = [];
  private stagePrev?: MenuButton;
  private stageNext?: MenuButton;
  private squadPrev?: MenuButton;
  private squadNext?: MenuButton;
  private dockBtns: MenuButton[] = []; // ドックの入り切り（v0.13.1 S1。data の destroyers_max 個）
  private doctrineBtns: MenuButton[] = [];
  private stageCard?: ValueCard;
  private squadCard?: ValueCard;
  private desc?: Phaser.GameObjects.Text;
  /** 「装備」（v0.10.3）: 殴り込みで効く装着中の品（品の表の順）・選び・ボタン（効く品が無ければ作らない） */
  private gearIds: string[] = [];
  private loadout: RaidLoadout = 'custom';
  private loadoutBtn?: MenuButton;
  private upgradeIds: string[] = []; // 持っている駆逐艦の補強の id（v0.10.3 S2。いつも出撃の値へ）
  private dockTiers: number[] = []; // ドックごとの段（v0.13.1 S2。core/raid-refit の RAID_TIER_*。ストアの改装か ?debug&tiers）
  private leaving = false; // 二重遷移の防止

  constructor() {
    super(SCENE_KEYS.raidMenu);
  }

  /** 来る所はみな {} を渡す（値は保存の選びから。Phaser は data を省くと前回の物を使い回す） */
  init(): void {
    this.buttons.length = 0;
    this.doctrineBtns = [];
    this.dockBtns = [];
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.leaving = false;
    this.data0 = getGameData(this.registry, REGISTRY_KEY_DATA);
    this.rules = validateRaid(this.data0);
    this.owned = raidOwned(this.data0, this.rules);
    const progress = loadRaidProgress();
    this.reached = progress.reached;
    const first = raidMenuInitial(progress, this.owned, this.rules.doctrines.enabled);
    sfxMusic(MUSIC_CTX_MENU); // メニューの曲（Title と同じ。戦闘から戻った時も上げる）

    const W = GAME_WIDTH;
    addBuildLabel(this);
    this.add.text(RAID_MENU_TITLE_X, RAID_MENU_TITLE_Y, pick(RAID_MENU_TITLE_JA, RAID_MENU_EN.title), hudTextStyle(RAID_MENU_TITLE_PX, HUD_COLOR_STRONG)).setDepth(DEPTH.hud);
    this.add.text(RAID_MENU_TITLE_X, RAID_MENU_LEAD_Y, pick(RAID_MENU_LEAD_JA, RAID_MENU_EN.lead), hudTextStyle(RAID_MENU_LEAD_PX, HUD_COLOR)).setDepth(DEPTH.hud);
    this.button({ ...raidMenuBackRect(W), title: pick(RAID_MENU_BACK_JA, RAID_MENU_EN.back), titlePx: RAID_MENU_BACK_PX }, () => this.leave(null));

    // 面の段: ◀・札（面の名・敵の顔ぶれ・右に勝ったか）・▶（届いた面の内）
    const sr = raidMenuStageRects(W);
    this.stagePrev = this.button({ ...sr.prev, title: RAID_MENU_ARROW_PREV_JA, titlePx: RAID_MENU_ARROW_PX }, () => this.setStage(this.stage - 1));
    this.stageCard = this.card(sr.card, RAID_MENU_STAGE_TITLE_PX, RAID_MENU_STAGE_SUB_PX, RAID_MENU_STAGE_STATE_PX);
    this.stageNext = this.button({ ...sr.next, title: RAID_MENU_ARROW_NEXT_JA, titlePx: RAID_MENU_ARROW_PX }, () => this.setStage(this.stage + 1));

    // 全体方針の段: 見出し・data の enabled の方針（並びは RAID_DOCTRINE_IDS）・選んだ方針の説明
    this.add.text(RAID_MENU_TITLE_X, RAID_MENU_DOCTRINE_LABEL_Y, pick(RAID_MENU_DOCTRINE_LABEL_JA, RAID_MENU_EN.doctrineLabel), hudTextStyle(RAID_MENU_LABEL_PX, HUD_COLOR)).setDepth(DEPTH.hud);
    const ids = RAID_DOCTRINE_IDS.filter((id) => this.rules.doctrines.enabled.includes(id));
    ids.forEach((id, i) => {
      const title = isEn() ? (RAID_DOCTRINE_EN[RAID_DOCTRINE_IDS.indexOf(id)] ?? id) : RAID_DOCTRINE_JA[RAID_DOCTRINE_IDS.indexOf(id)] ?? id;
      const b = this.button({ ...raidMenuDoctrineRect(i, ids.length, W), title, titlePx: RAID_MENU_DOCTRINE_PX }, () => this.setDoctrine(id));
      this.doctrineBtns.push(b);
    });
    this.desc = this.add.text(RAID_MENU_TITLE_X, RAID_MENU_DOCTRINE_DESC_Y, '', menuWrapStyle(RAID_MENU_DOCTRINE_DESC_PX, HUD_COLOR_STRONG, raidMenuDescWrap(W))).setDepth(DEPTH.hud);

    // 編成の段: 見出し（手持ちと持っている補強）・隊と駆逐艦（手持ちの内）
    const ups = raidUpgradesOwned(loadStoreState(this.data0).owned, getRaidAllyCatalogue(this.data0).allies);
    this.upgradeIds = ups.map((u) => u.id);
    const dmax = this.rules.allies.destroyersMax;
    this.dockTiers = DEBUG_RAID_TIERS ? [...DEBUG_RAID_TIERS] : raidDockTiers(Array.from({ length: dmax }, (_, k) => k + 1), loadStoreState(this.data0).owned, getRaidAllyCatalogue(this.data0).allies);
    const mixed = this.dockTiers.some((t, k) => t > 0 && k < this.owned.destroyers); // v0.13.1 S2: 改装した艦がいれば見出しは「友軍艦 N 隻」
    const label = isEn() ? raidOwnedLabelEn(this.owned.squads, this.owned.destroyers, raidLabelUpgrades(ups).map((u) => u.id), mixed) : raidOwnedLabelJa(this.owned.squads, this.owned.destroyers, raidLabelUpgrades(ups).map((u) => u.shortJa), mixed);
    this.add.text(RAID_MENU_TITLE_X, RAID_MENU_FORCE_LABEL_Y, label, hudTextStyle(RAID_MENU_LABEL_PX, HUD_COLOR)).setDepth(DEPTH.hud);
    const fs = raidMenuForceRects(0);
    this.squadPrev = this.button({ ...fs.prev, title: RAID_MENU_ARROW_PREV_JA, titlePx: RAID_MENU_ARROW_PX }, () => this.setSquads(this.squads - 1));
    this.squadCard = this.card(fs.card, RAID_MENU_FORCE_PX, null, null);
    this.squadNext = this.button({ ...fs.next, title: RAID_MENU_ARROW_NEXT_JA, titlePx: RAID_MENU_ARROW_PX }, () => this.setSquads(this.squads + 1));
    // ドック（v0.13.1 S1）: 配備したドックは艦の級、まだのドックは「未配備」で押せない（段は上で読んだ dockTiers）
    for (let k = 0; k < dmax; k++) {
      const on = k < this.owned.destroyers;
      const t = RAID_TIER_IDS[this.dockTiers[k] ?? 0] ?? 'dd'; // v0.13.1 S2: ドックの艦の級（改装の段）
      const title = on ? pick(DOCK_CLASS_JA[t], RAID_MENU_EN.dockClass[t]) : pick(DOCK_EMPTY_JA, RAID_MENU_EN.dockEmpty);
      const b = this.button(
        { ...raidMenuDockRect(k, dmax), title, titlePx: raidMenuDockTitlePx(title, k, dmax), sub: isEn() ? RAID_MENU_EN.dockSub(k + 1) : RAID_MENU_DOCK_SUB_JA(k + 1), subPx: RAID_MENU_DOCK_SUB_PX, padX: RAID_MENU_DOCK_PAD_X, name: `dock-${k + 1}` },
        () => this.setDocks(this.docks ^ (1 << k)),
      );
      b.setEnabled(on);
      this.dockBtns.push(b);
    }

    this.button({ ...raidMenuSortieRect(W), title: pick(RAID_MENU_SORTIE_JA, RAID_MENU_EN.sortie), titlePx: RAID_MENU_SORTIE_PX }, () => this.sortie());
    this.gearIds = [];
    this.loadoutBtn = undefined;
    this.loadout = progress.loadout;
    if (storeIsOpen(this.data0)) {
      const points = loadStoreState(this.data0).points;
      const sub = isEn() ? walletEn(points) : walletJa(points);
      this.button({ ...raidMenuStoreRect(W), title: pick(RAID_MENU_STORE_JA, RAID_MENU_EN.addAllies), titlePx: RAID_MENU_STORE_PX, sub, subPx: RAID_MENU_STORE_SUB_PX }, () => this.go(SCENE_KEYS.store, { tab: 'ally', back: SCENE_KEYS.raidMenu }));
      // 「装備」: 殴り込みで効く装着中の品がある時だけ（押すと入れ替わる。覚えるのは出撃の時）
      this.gearIds = raidEffectiveGear(this.data0, equippedStoreItems(this.data0));
      if (this.gearIds.length > 0) this.loadoutBtn = this.button({ ...raidMenuLoadoutRect(W), title: '', titlePx: RAID_MENU_LOADOUT_PX, sub: '', subPx: RAID_MENU_LOADOUT_SUB_PX }, () => this.toggleLoadout());
      this.refreshLoadout();
    }

    // 初めの選び（保存の選びを届いた面・手持ちの内へ。初めての出撃は手持ちの全部）
    this.stage = 0;
    this.setStage(first.stage);
    this.doctrine = '';
    this.setDoctrine(first.doctrine);
    this.squads = 0;
    this.setSquads(first.squads);
    this.docks = -1;
    this.setDocks(first.docks);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const b of this.buttons) b.destroy();
      this.buttons.length = 0;
      this.doctrineBtns = [];
      this.dockBtns = [];
    });
  }

  /** ボタン（中央揃え。作った物は SHUTDOWN で壊す） */
  private button(spec: RaidMenuRect & { title: string; titlePx: number; sub?: string; subPx?: number; padX?: number; name?: string }, onTap: () => void): MenuButton {
    const b = new MenuButton(this, { ...spec, align: 'center' }, onTap);
    this.buttons.push(b);
    return b;
  }

  /** 値の札（MenuButton と同じ枠と塗り・押せない）: 題は左上か中央・2 行目は左下・右は右端の中央 */
  private card(r: RaidMenuRect, titlePx: number, subPx: number | null, rightPx: number | null): ValueCard {
    this.add.rectangle(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, MENU_FILL_COLOR, MENU_FILL_ALPHA).setStrokeStyle(MENU_STROKE_PX, MENU_FILL_COLOR, MENU_STROKE_ALPHA).setDepth(DEPTH.hud);
    const twoLine = subPx !== null;
    const title = this.add
      .text(twoLine ? r.x + RAID_MENU_CARD_PAD_X : r.x + r.w / 2, twoLine ? r.y + r.h * 0.32 : r.y + r.h / 2, '', hudTextStyle(titlePx, HUD_COLOR_STRONG))
      .setOrigin(twoLine ? 0 : 0.5, 0.5)
      .setDepth(DEPTH.hud + 1);
    const sub = subPx === null ? null : this.add.text(r.x + RAID_MENU_CARD_PAD_X, r.y + r.h * 0.72, '', hudTextStyle(subPx, HUD_COLOR)).setOrigin(0, 0.5).setDepth(DEPTH.hud + 1);
    const right = rightPx === null ? null : this.add.text(r.x + r.w - RAID_MENU_CARD_PAD_X, r.y + r.h * 0.32, '', hudTextStyle(rightPx, HUD_COLOR)).setOrigin(1, 0.5).setDepth(DEPTH.hud + 1);
    return { title, sub, right };
  }

  /** 字は変わった時だけ書く（§7）。英語は fitW を渡せば札の中へ縮める（日本語は何もしない＝fitTextEn） */
  private static put(t: Phaser.GameObjects.Text | null | undefined, s: string, fitW = 0): void {
    if (!t || t.text === s) return;
    t.setText(s);
    if (fitW > 0) fitTextEn(t, fitW);
  }

  /** 面（届いた面の内）: 札の名・敵の顔ぶれ（data の面の組み立て＝押した時だけ）・勝ったか */
  private setStage(n: number): void {
    const v = Math.min(this.reached, Math.max(1, n));
    if (v === this.stage) return;
    this.stage = v;
    const sg = raidStageSetup(this.data0, this.rules, v);
    const flag = sg.kits[0]!;
    const inner = raidMenuStageRects(GAME_WIDTH).card.w - 2 * RAID_MENU_CARD_PAD_X;
    RaidMenuScene.put(this.stageCard?.title, isEn() ? raidStageEn(v, raidStageNameEn(this.rules, v)) : raidStageJa(v, raidStageNameJa(this.rules, v))); // v0.10.4 S3: 11 面からは endless.steps の名
    const sub = isEn()
      ? raidStageSubEn(flag.enemyId, flag.hitsToSink, sg.kits.length - 1, mpsToKt(sg.fleetSpeedMps), sg.durationS, raidEscortBattleships(sg))
      : raidStageSubJa(raidEnemyNameJa(this.data0, flag.enemyId), flag.hitsToSink, sg.kits.length - 1, mpsToKt(sg.fleetSpeedMps), sg.durationS, raidEscortBattleships(sg));
    RaidMenuScene.put(this.stageCard?.sub, sub, inner);
    RaidMenuScene.put(this.stageCard?.right, isEn() ? raidStageStateEn(v, this.reached) : raidStageStateJa(v, this.reached));
    this.stagePrev?.setEnabled(v > 1);
    this.stageNext?.setEnabled(v < this.reached);
  }

  private setDoctrine(id: string): void {
    if (id === this.doctrine) return;
    this.doctrine = id;
    const ids = RAID_DOCTRINE_IDS.filter((x) => this.rules.doctrines.enabled.includes(x));
    this.doctrineBtns.forEach((b, i) => b.setSelected(ids[i] === id));
    const k = RAID_DOCTRINE_IDS.indexOf(id as (typeof RAID_DOCTRINE_IDS)[number]);
    RaidMenuScene.put(this.desc, isEn() ? (RAID_DOCTRINE_DESC_EN[k] ?? '') : RAID_DOCTRINE_DESC_JA[k] ?? '');
  }

  private setSquads(n: number): void {
    const v = Math.min(this.owned.squads, Math.max(1, n));
    if (v === this.squads) return;
    this.squads = v;
    RaidMenuScene.put(this.squadCard?.title, isEn() ? raidSquadsEn(v, this.rules.player.boatsPerSquad) : raidSquadsJa(v, this.rules.player.boatsPerSquad), RAID_MENU_FORCE_CARD_W - 2 * RAID_MENU_CARD_PAD_X);
    this.squadPrev?.setEnabled(v > 1);
    this.squadNext?.setEnabled(v < this.owned.squads);
  }

  /** ドックの選び（配備したドックのビットだけ。押した時だけ枠を変える） */
  private setDocks(mask: number): void {
    const v = mask & ((1 << this.owned.destroyers) - 1);
    if (v === this.docks) return;
    this.docks = v;
    this.dockBtns.forEach((b, k) => b.setSelected((v & (1 << k)) !== 0));
  }

  /** 「装備」の入れ替え（押した時だけ。覚えるのは出撃の時） */
  private toggleLoadout(): void {
    this.loadout = this.loadout === 'custom' ? 'default' : 'custom';
    this.refreshLoadout();
  }

  /** 「装備」のボタンの字（カスタムは効く品の短い名・デフォルトは初期の装備） */
  private refreshLoadout(): void {
    const b = this.loadoutBtn;
    if (!b) return;
    const custom = this.loadout === 'custom';
    const cat = getStoreCatalogue(this.data0);
    b.setTitle(isEn() ? (custom ? LOADOUT_EN.customTitle : LOADOUT_EN.defaultTitle) : custom ? BRIEF_LOADOUT_CUSTOM_JA : BRIEF_LOADOUT_DEFAULT_JA);
    b.setSub(
      isEn()
        ? custom ? loadoutSubEn(this.gearIds.map((id) => STORE_SHORT_EN[id] ?? id), RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX) : LOADOUT_EN.defaultSub
        : custom ? loadoutSubJa(this.gearIds.map((id) => storeItemById(cat, id)?.shortJa ?? id), RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX) : RAID_MENU_LOADOUT_DEFAULT_SUB_JA,
    );
    b.setSelected(custom);
  }

  /** 出撃: 選びを覚えて（書けなくても出撃はする）新しい夜で Raid へ。装備はボタンがあってカスタムの時だけ効く品を渡す */
  private sortie(): void {
    if (this.leaving) return;
    recordRaidChoice(this.stage, this.doctrine, this.squads, this.docks, this.owned, this.loadout);
    const gear = this.loadoutBtn && this.loadout === 'custom' ? this.gearIds : [];
    const docks = raidDocksOf(this.docks);
    const start: RaidStart = { stage: this.stage, squads: this.squads, destroyers: docks.length, doctrine: this.doctrine, seed: sortieSeed(), reseed: true, gear, upgrades: this.upgradeIds, docks, dockTiers: this.dockTiers };
    this.leave(start);
  }

  /** start が null なら Title へ */
  private leave(start: RaidStart | null): void {
    if (start) this.go(SCENE_KEYS.raid, start);
    else this.go(SCENE_KEYS.title, {});
  }

  /** 遷移（1 回だけ。渡す物はいつも明示する） */
  private go(key: string, init: object): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start(key, init);
  }
}
