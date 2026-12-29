// 殴り込みモード（v0.10.1 S1b。CLAUDE.md §2「殴り込みモード」）の編成の画面。v0.13.11 で作り直し（ユーザーの要望「殴り込みの編成の画面の作り直し…プロの凄腕ゲームクリエイターとして」）:
// 夜の海の上に今夜の敵の艦隊を上から見せ、選んだ隊・ドック・全体方針の攻め方を線で見せる（置き方は config/raid-menu-config・部品は ui/raid-menu-*・ui/raid-doctrine-cards・絵は assets/raid-menu-art）。
// ここは選びの流れだけ: 面（届いた面の内）・全体方針（ユーザーの決め U-A3。出撃の後も一時停止の画面で替えられる＝U-A2）・隊の数とドック（手持ちの内。何も買っていない手持ちは 1 隊・駆逐艦 0）・
// 「装備」（殴り込みで効く装着中の品＝config/raid-loadout がある時だけ。U1）・「味方を足す」（ストアの殴り込みのタブへ）・「出撃」・「← タイトルへ」。選びの規則・保存・出撃の値は v0.13.10 と同じ。
// Title の「殴り込み」と結果の板の「編成へ」・一時停止の「出撃をやめる」から来る。出撃は選びを覚えて（systems/raid-storage の recordRaidChoice。1 回の setItem）新しい夜（seed は sortieSeed）で Raid へ。
// 曲は Title と同じメニューの曲（戦闘では systems/raid-art が止める）。update は持たない（動くのは ui/raid-menu-chart の tween だけ）。
import Phaser from 'phaser';
import { dropMissionArt } from '../assets/mission-art';
import { StoreArtQueue, dropStoreTextures } from '../assets/store-art-queue';
import { pathPieces } from '../assets/store-path-paint';
import { DEBUG_RAID_TIERS } from '../config/debug-raid';
import { GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_DATA, RENDER_SCALE, SCENE_KEYS, sortieSeed } from '../config/game-config';
import { getGameData, type GameData } from '../config/game-data';
import { raidEffectiveGear } from '../config/raid-loadout';
import { validateRaid } from '../config/raid-data';
import {
  RAID_MENU_AUTO_JA, RAID_MENU_BACK_JA, RAID_MENU_BACK_PX, RAID_MENU_LOADOUT_DEFAULT_SUB_JA, RAID_MENU_LOADOUT_PX, RAID_MENU_LOADOUT_SUB_MAX_PX, RAID_MENU_LOADOUT_SUB_PX, RAID_MENU_SEA, RAID_MENU_SKIN_GLASS, RAID_MENU_SKIN_ON,
  RAID_MENU_SORTIE_JA, RAID_MENU_SORTIE_PX, RAID_MENU_STORE_JA, RAID_MENU_STORE_PX, RAID_MENU_STORE_SUB_PX, raidMenuBackRect, raidMenuDoctrineRect, raidMenuLoadoutRect, raidMenuSortieRect, raidMenuStoreRect,
  type RaidMenuRect,
} from '../config/raid-menu-config';
import { getRaidAllyCatalogue } from '../config/raid-store-data';
import { MUSIC_CTX_MENU } from '../config/sfx-music-config';
import { getStoreCatalogue, storeItemById } from '../config/store-data';
import { BRIEF_LOADOUT_CUSTOM_JA, BRIEF_LOADOUT_DEFAULT_JA } from '../config/store-layout-config';
import { TITLE_SKIN_GOLD, TITLE_SWIPE_MIN, type TitleSkin } from '../config/title-layout-config';
import { raidUpgradesOwned } from '../core/raid-allies';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_IDS, type RaidRules } from '../core/raid-data';
import { raidAutoPick, raidCruiserTier, raidPlanLanes } from '../core/raid-plan';
import { RAID_TIER_BB } from '../core/raid-refit';
import { raidDocksOf, raidMenuInitial, type RaidLoadout, type RaidOwned } from '../core/raid-progress';
import type { RaidStageSetup } from '../core/raid-types';
import { RAID_DOCTRINE_DESC_EN, RAID_DOCTRINE_EN, RAID_MENU_EN } from '../i18n/en/raid';
import { LOADOUT_EN, STORE_SHORT_EN } from '../i18n/en/store';
import { isEn, pick } from '../i18n/lang';
import { raidDockTiersStored, raidOwned } from '../systems/raid-entry';
import { raidStagePlanes, raidStageSetup } from '../systems/raid-setup';
import type { RaidStart } from '../systems/raid-start';
import { loadRaidProgress, recordRaidChoice } from '../systems/raid-storage';
import { sfxMusic } from '../systems/sfx-bus';
import { storeIsOpen } from '../systems/sortie-loadout';
import { equippedStoreItems, loadStoreState } from '../systems/store-storage';
import { MenuButton, addBuildLabel } from '../ui/menu-ui';
import { RaidDoctrineCards } from '../ui/raid-doctrine-cards';
import { RAID_DOCTRINE_JA } from '../ui/raid-lines';
import { RaidMenuChart } from '../ui/raid-menu-chart';
import { RaidMenuDesc } from '../ui/raid-menu-desc';
import { RaidMenuForce } from '../ui/raid-menu-force';
import { RaidMenuInfo } from '../ui/raid-menu-info';
import { RaidMenuStages } from '../ui/raid-menu-stages';
import { RAID_DOCTRINE_DESC_JA, raidLabelMore, raidLabelUpgrades, raidUpgradeTailJa } from '../ui/raid-menu-texts';
import { raidUpgradeTailEn } from '../ui/raid-menu-texts-en';
import { spreadLabels } from '../ui/store-label';
import { loadoutSubEn, loadoutSubJa, walletJa } from '../ui/store-texts';
import { walletEn } from '../ui/store-texts-en';

export class RaidMenuScene extends Phaser.Scene {
  private data0!: GameData;
  private rules!: RaidRules;
  private owned: RaidOwned = { squads: 1, destroyers: 0 };
  private reached = 1;
  private stage = 0;
  private sg!: RaidStageSetup;
  private doctrine = '';
  private squads = 0;
  /** 選んだドック（ビット 0 が第 1 ドック。v0.13.1 S1） */
  private docks = -1;
  private buttons: MenuButton[] = [];
  private stages!: RaidMenuStages;
  private info!: RaidMenuInfo;
  private chart!: RaidMenuChart;
  private force!: RaidMenuForce;
  private cards!: RaidDoctrineCards;
  private desc!: RaidMenuDesc;
  /** 「装備」（v0.10.3）: 殴り込みで効く装着中の品（品の表の順）・選び・ボタン（効く品が無ければ作らない） */
  private gearIds: string[] = [];
  private loadout: RaidLoadout = 'custom';
  private loadoutBtn?: MenuButton;
  /** 持っている補強の id（v0.10.3 S2。いつも出撃の値へ） */
  private upgradeIds: string[] = [];
  /** ドックごとの段（v0.13.1 S2。core/raid-refit の RAID_TIER_*。ストアの改装か ?debug&tiers） */
  private dockTiers: number[] = [];
  /** 海の上の払い始めの x（払っていなければ NaN） */
  private swipeX = NaN;
  /** 二重遷移の防止と、初めの選びを並べ終えた印（それまでは線を描かない） */
  private leaving = false;
  private ready = false;

  constructor() {
    super(SCENE_KEYS.raidMenu);
  }

  /** 来る所はみな {} を渡す（値は保存の選びから。Phaser は data を省くと前回の物を使い回す） */
  init(): void {
    this.buttons = [];
    this.leaving = this.ready = false;
    this.stage = this.squads = 0;
    this.doctrine = '';
    this.docks = -1;
    this.swipeX = NaN;
  }

  create(): void {
    dropMissionArt(this); // 前の任務の陸と礁と砲台の絵を下ろす（約 20 MB。v0.13.17）
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.data0 = getGameData(this.registry, REGISTRY_KEY_DATA);
    this.rules = validateRaid(this.data0);
    this.owned = raidOwned(this.data0, this.rules);
    const progress = loadRaidProgress();
    this.reached = progress.reached;
    const first = raidMenuInitial(progress, this.owned, this.rules.doctrines.enabled);
    sfxMusic(MUSIC_CTX_MENU); // メニューの曲（Title と同じ。戦闘から戻った時も上げる）

    const W = GAME_WIDTH;
    const { player, allies } = this.rules;
    const art = new StoreArtQueue(this);
    spreadLabels(this, 'raid-menu');
    art.want(pathPieces(this, W), () => undefined);
    this.chart = new RaidMenuChart(this, art, this.data0, player.squadsMax);
    addBuildLabel(this);
    this.stages = new RaidMenuStages(this, art, this.reached, (n) => this.setStage(n), (d) => this.setStage(this.stage + d));
    this.button({ ...raidMenuBackRect(W), title: pick(RAID_MENU_BACK_JA, RAID_MENU_EN.back), titlePx: RAID_MENU_BACK_PX }, () => this.leave(null));
    this.info = new RaidMenuInfo(this, this.data0, this.rules);

    // 味方の段（手持ちと持っている補強）。段は v0.13.1 IP4-1: ストアで替えた艦
    const ups = raidUpgradesOwned(loadStoreState(this.data0).owned, getRaidAllyCatalogue(this.data0).allies);
    this.upgradeIds = ups.map((u) => u.id);
    this.dockTiers = DEBUG_RAID_TIERS ? [...DEBUG_RAID_TIERS] : raidDockTiersStored(this.data0, allies.destroyersMax);
    const named = raidLabelUpgrades(ups);
    this.force = new RaidMenuForce(this, art, this.data0, {
      squadsMax: player.squadsMax, docksMax: allies.destroyersMax, boatsPerSquad: player.boatsPerSquad, ownedSquads: this.owned.squads, ownedShips: this.owned.destroyers, tiers: this.dockTiers,
      upgrades: isEn() ? raidUpgradeTailEn(named.map((u) => u.id), raidLabelMore(ups)) : raidUpgradeTailJa(named.map((u) => u.shortJa), raidLabelMore(ups)),
    }, { dock: (k) => this.setDocks(this.docks ^ (1 << k)), squads: (n) => this.setSquads(n), step: (d) => this.setSquads(this.squads + d) });

    // 全体方針（data の enabled だけ。並びは RAID_DOCTRINE_IDS）
    const ids = RAID_DOCTRINE_IDS.map((_, d) => d).filter((d) => this.rules.doctrines.enabled.includes(RAID_DOCTRINE_IDS[d]!));
    this.cards = new RaidDoctrineCards(this, art, ids, (i) => raidMenuDoctrineRect(i, ids.length, W), (d) => this.setDoctrine(RAID_DOCTRINE_IDS[d]!));

    this.button({ ...raidMenuSortieRect(W), title: pick(RAID_MENU_SORTIE_JA, RAID_MENU_EN.sortie), titlePx: RAID_MENU_SORTIE_PX, skin: TITLE_SKIN_GOLD }, () => this.sortie());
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
    this.desc = new RaidMenuDesc(this, this.loadoutBtn !== undefined);

    // 初めの選び（保存の選びを届いた面・手持ちの内へ。初めての出撃は手持ちの全部）
    this.setStage(first.stage);
    this.setDoctrine(first.doctrine);
    this.setSquads(first.squads);
    this.setDocks(first.docks);
    this.ready = true;
    this.refreshPlan();

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onSwipeStart, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onSwipeEnd, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onSwipeStart, this);
      this.input.off(Phaser.Input.Events.POINTER_UP, this.onSwipeEnd, this);
      for (const b of this.buttons) b.destroy();
      for (const x of [this.stages, this.info, this.chart, this.force, this.cards, this.desc]) x.destroy();
      this.buttons = [];
      dropStoreTextures(this);
    });
  }

  private button(spec: RaidMenuRect & { title: string; titlePx: number; sub?: string; subPx?: number; skin?: TitleSkin }, onTap: () => void): MenuButton {
    const b = new MenuButton(this, { skin: RAID_MENU_SKIN_GLASS, ...spec, align: 'center', padX: 12, fitPx: 16 }, onTap);
    this.buttons.push(b);
    return b;
  }

  /** 道具（scripts/headless）が押す物の名（v0.13.10 までと同じ） */
  get stagePrev(): MenuButton { return this.stages.prev; }
  get stageNext(): MenuButton { return this.stages.next; }
  get squadPrev(): MenuButton { return this.force.squadPrev; }
  get squadNext(): MenuButton { return this.force.squadNext; }
  get dockBtns(): readonly MenuButton[] { return this.force.dockBtns; }
  get doctrineBtns(): readonly MenuButton[] { return this.cards.buttons; }

  /** 面（届いた面の内）: 帯・中身・艦隊（data の面の組み立て＝押した時だけ） */
  private setStage(n: number): void {
    const v = Math.min(this.reached, Math.max(1, n));
    if (v === this.stage) return;
    this.stage = v;
    this.sg = raidStageSetup(this.data0, this.rules, v);
    this.stages.set(v);
    this.info.set(v, this.sg, raidStagePlanes(this.data0, this.rules, v));
    this.chart.setFleet(this.sg);
    this.refreshPlan();
  }

  /** 海の上（ボタンの無い所）を横に払うと前後の面へ（任務の選択画面と同じ） */
  private onSwipeStart(p: Phaser.Input.Pointer, over: readonly unknown[]): void {
    this.swipeX = over.length === 0 && p.worldY >= RAID_MENU_SEA.top && p.worldY <= RAID_MENU_SEA.bottom ? p.worldX : NaN;
  }
  private onSwipeEnd(p: Phaser.Input.Pointer): void {
    const dx = p.worldX - this.swipeX;
    this.swipeX = NaN;
    if (Math.abs(dx) >= TITLE_SWIPE_MIN && !p.wasCanceled) this.setStage(this.stage + (dx < 0 ? 1 : -1));
  }

  private setDoctrine(id: string): void {
    if (id === this.doctrine) return;
    this.doctrine = id;
    this.desc.set(pick(RAID_DOCTRINE_DESC_JA, RAID_DOCTRINE_DESC_EN)[this.doctrineIndex] ?? '');
    this.refreshPlan();
  }
  private get doctrineIndex(): number {
    return (RAID_DOCTRINE_IDS as readonly string[]).indexOf(this.doctrine);
  }

  private setSquads(n: number): void {
    const v = Math.min(this.owned.squads, Math.max(1, n));
    if (v === this.squads) return;
    this.squads = v;
    this.force.setSquads(v);
    this.refreshPlan();
  }

  /** ドックの選び（配備したドックのビットだけ） */
  private setDocks(mask: number): void {
    const v = mask & ((1 << this.owned.destroyers) - 1);
    if (v === this.docks) return;
    this.docks = v;
    this.force.setDocks(v);
    this.refreshPlan(); // 自動は友軍の巡洋艦と戦艦の数で替わる（v0.13.14）
  }

  /** 攻め方の線と方針の札（面・方針・隊の数・ドックのどれかが替わった時。自動は今夜の最初の選びの線） */
  private refreshPlan(): void {
    if (!this.ready) return;
    const au = this.rules.doctrines.auto;
    const tiers = raidDocksOf(this.docks).map((k) => this.dockTiers[k - 1] ?? 0);
    const auto = raidAutoPick(this.sg.durationS, this.squads, this.sg.kits.length - 1, this.sg.fleetSpeedMps, tiers.filter(raidCruiserTier).length, tiers.filter((t) => t === RAID_TIER_BB).length, au);
    const d = this.doctrineIndex;
    const name = pick(RAID_DOCTRINE_JA, RAID_DOCTRINE_EN)[auto] ?? '';
    this.cards.set(d, isEn() ? RAID_MENU_EN.auto(name) : RAID_MENU_AUTO_JA(name));
    this.chart.setLanes(raidPlanLanes(d === RAID_DOCTRINE_AUTO ? auto : d, this.squads, au.decoyMinSquads, this.rules.doctrines.waves));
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
    b.setSkin(custom ? RAID_MENU_SKIN_ON : RAID_MENU_SKIN_GLASS);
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
