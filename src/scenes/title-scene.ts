// Title: 任務の選択画面（docs/02 §4、v0.4.0。v0.13.3 で作り直した）。選んでいる任務の一枚絵を画面いっぱいに敷き（ui/title-hero）、左に任務の中身（ui/title-info）、
// 下に切り替え 3 つと「出撃準備」、いちばん下に任務の札を年代順に 1 段（ui/title-cards）。札を押すと選び、選んでいる札をもう一度押すか「出撃準備」で Briefing へ。絵の上を横に払っても替わる。
// - キャンペーンのタブ（v0.6.0。米PT｜日本ハードモード）: 日本側は米PT の 3 任務を帰投で終えると開く（core/campaign。一度開いたら閉じない）。
// - 初めに選ぶ任務: 前に選んでいた任務。出撃で新しく達成していたら次のまだの任務（ui/title-layout の titleInitialIndex。registry に覚える＝保存しない）。
// - ストアと殴り込みの入口は開いている端末だけ（ui/title-corner）。開いて初めての Title で支度金を 1 回配る。
// - 曲と音・言語のボタン（押すと覚えて作り直す）。英語は使う所で isEn() ? 英語 : 日本語。
// update は絵の動きと札の絵（1 コマに 1 枚）と、眺めている間の余りで任務の陸などを先に作る仕事（systems/title-bake）だけ（確保なし。§7）。
import Phaser from 'phaser';
import { startFxArt } from '../assets/fx-art-queue';
import { DEBUG_UNLOCK_ALL, DEPTH, GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_CAMPAIGN, REGISTRY_KEY_DATA, REGISTRY_KEY_PENDING_SORTIE, RENDER_SCALE, SCENE_KEYS } from '../config/game-config';
import { titleTabAchievedJa } from '../config/achieved-config';
import { missionAchieveEn, missionAchieveJa } from '../config/briefing-data';
import { getCampaigns, getMenuEntries, playableMissionIds, unlockPrereqIds } from '../config/campaign-data';
import { getGameData, type GameData } from '../config/game-data';
import { TITLE_HINT_BY_CAMPAIGN_JA, TITLE_HINT_JA, TITLE_TAB_SELECTED_SUB_JA, TITLE_TAB_SUB_JA, titleCampaignLockedSubJa } from '../config/menu-config';
import { hasHardVariant } from '../config/mission-data';
import { MUSIC_CTX_MENU } from '../config/sfx-music-config';
import {
  REGISTRY_KEY_HERO_CLOCK, REGISTRY_KEY_HERO_UNDER, REGISTRY_KEY_TITLE_PICK, TITLE_CTA_JA, TITLE_CTA_PX, TITLE_LOGO_PX, TITLE_LOGO_TEXT, TITLE_LOGO_Y, TITLE_M, TITLE_MIN_PX, TITLE_SKIN_GLASS, TITLE_SKIN_GOLD, TITLE_SWIPE_MIN, TITLE_SWIPE_Y0, TITLE_SWIPE_Y1, TITLE_TAB_PAD_X, TITLE_TAB_PX, TITLE_TAB_SUB_PX,
} from '../config/title-layout-config';
import { HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { achievedCount, type AchievedRecord } from '../core/achieved-record';
import type { MenuEntry } from '../core/briefing';
import { campaignStatus, type CampaignStatus } from '../core/campaign';
import type { BriefingInit } from '../core/sortie';
import { isEn, pick } from '../i18n/lang';
import { EN_TITLE } from '../i18n/en/title';
import { chooseLang } from '../systems/lang-storage';
import { clearedMissionIds, markCampaignUnlocked, migrateLegacyUnlocks, unlockedCampaignIds } from '../systems/progress-storage';
import { sfxMusic } from '../systems/sfx-bus';
import { shownAchievedRecord } from '../systems/sortie-loadout';
import { TitleBake } from '../systems/title-bake';
import { titleMark } from '../ui/achieved-texts';
import { MenuButton, addBuildLabel } from '../ui/menu-ui';
import { TitleCards } from '../ui/title-cards';
import { addTitleCorner } from '../ui/title-corner';
import { campaignNameEn, campaignShortEn } from '../ui/title-en';
import { TitleHero } from '../ui/title-hero';
import { TitleInfo } from '../ui/title-info';
import { addTitleLangButton } from '../ui/title-lang-button';
import { titleInitialIndex, titleLayout, titleNextIndex, type TitlePick } from '../ui/title-layout';
import { addTitleSound, addTitleToggles, titleHard, titleHistorical } from '../ui/title-toggles';

export class TitleScene extends Phaser.Scene {
  /** 任務の札のボタン（order 順） */
  private rows: MenuButton[] = [];
  /** キャンペーンのタブ（v0.6.0） */
  private tabs: MenuButton[] = [];
  private diff?: MenuButton;
  private hist?: MenuButton;
  private marker?: MenuButton;
  private soundBtn?: MenuButton;
  private musicBtn?: MenuButton;
  private langBtn?: MenuButton;
  /** 「出撃準備」 */
  private cta?: MenuButton;
  /** ストア・殴り込み（開いている端末だけ） */
  private corner: MenuButton[] = [];
  private hero?: TitleHero;
  /** 出撃準備へ渡す一枚絵の任務（描き直さない。v0.13.5） */
  private keepPoster?: string;
  private info?: TitleInfo;
  /** 見ている任務の陸などを先に作り始める（v0.13.17） */
  private bake?: TitleBake;
  private cards?: TitleCards;
  private data0!: GameData;
  private entries: MenuEntry[] = [];
  private achieved!: AchievedRecord;
  private campaignId = '';
  private index = 0;
  /** 払い始めの x（払っていなければ NaN） */
  private swipeX = NaN;
  /** 二重遷移の防止（同じフレームで 2 度 scene.start すると 2 つ起動する） */
  private leaving = false;

  constructor() {
    super(SCENE_KEYS.title);
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.leaving = false;
    this.swipeX = NaN;
    const data = (this.data0 = getGameData(this.registry, REGISTRY_KEY_DATA));
    const selected = this.selectCampaign();
    this.campaignId = selected.id;
    this.entries = getMenuEntries(data, selected.id).entries;
    const campaigns = getCampaigns(data);
    const lay = titleLayout(GAME_WIDTH, this.entries.length, campaigns.length);
    this.achieved = shownAchievedRecord(data); // 達成の記録（v0.9.0 IP2。保存 ＋ ?debug&achieved）
    const ids = this.entries.map((e) => e.id);
    const done = (id: string): boolean => (this.achieved.get(id) ?? 0) > 0;
    this.index = titleInitialIndex(ids, done, this.pickOf());

    this.hero = new TitleHero(this, ids[this.index]!, { t: Number(this.registry.get(REGISTRY_KEY_HERO_CLOCK) ?? 0) }); // 出撃準備から戻った時は絵の動きの続き（v0.13.5）
    this.keepPoster = undefined;
    this.bake = new TitleBake(this, data);
    addBuildLabel(this);
    sfxMusic(MUSIC_CTX_MENU); // メニューの曲（v0.7.2 S1。標本ができていて context が動いていれば上げる。最初のタップは待たない）
    this.add.text(TITLE_M, TITLE_LOGO_Y, TITLE_LOGO_TEXT, { ...hudTextStyle(TITLE_LOGO_PX, HUD_COLOR_STRONG), fontStyle: 'bold' }).setDepth(DEPTH.hud).setShadow(0, 2, 'rgba(0,0,0,0.8)', 6);
    // キャンペーンのタブ: 選んでいるタブは枠を強く。未解放は条件と進みを出して押せない。押したら registry に覚えて作り直す
    this.tabs = campaigns.map((c, i) => {
      const st = selected.status.get(c.id)!;
      const u = c.unlock;
      const prereqName = u.kind === 'complete' ? (campaigns.find((x) => x.id === u.campaignId)?.shortJa ?? '') : '';
      const own = playableMissionIds(data, c.id);
      const sub = !st.unlocked ? (isEn() ? EN_TITLE.campaignLockedSub(campaignShortEn(u.kind === 'complete' ? u.campaignId : '', prereqName), st.done, st.total) : titleCampaignLockedSubJa(prereqName, st.done, st.total)) : isEn() ? EN_TITLE.tabAchieved(c.id === selected.id ? EN_TITLE.tabSelected : EN_TITLE.tabSub, achievedCount(this.achieved, own), own.length) : titleTabAchievedJa(c.id === selected.id ? TITLE_TAB_SELECTED_SUB_JA : TITLE_TAB_SUB_JA, achievedCount(this.achieved, own), own.length);
      const tab = new MenuButton(this, { ...lay.tabs[i]!, title: isEn() ? campaignNameEn(c.id, c.nameJa) : c.nameJa, titlePx: TITLE_TAB_PX, sub, subPx: TITLE_TAB_SUB_PX, align: 'center', skin: TITLE_SKIN_GLASS, padX: TITLE_TAB_PAD_X, fitPx: TITLE_MIN_PX }, () => this.switchCampaign(c.id));
      tab.setEnabled(st.unlocked);
      tab.setSelected(c.id === selected.id);
      return tab;
    });
    this.info = new TitleInfo(this, isEn() ? (EN_TITLE.hintByCampaign[selected.id] ?? EN_TITLE.hint) : (TITLE_HINT_BY_CAMPAIGN_JA[selected.id] ?? TITLE_HINT_JA));
    this.cards = new TitleCards(this, this.entries, lay.cards, { mask: (id) => this.achieved.get(id) ?? 0, hardVariant: (id) => hasHardVariant(data, id), next: titleNextIndex(ids, done) }, (i) => (i === this.index ? this.open() : this.select(i)));
    this.rows = this.cards.buttons;
    this.cta = new MenuButton(this, { ...lay.cta, title: pick(TITLE_CTA_JA, EN_TITLE.cta), titlePx: TITLE_CTA_PX, align: 'center', skin: TITLE_SKIN_GOLD }, () => this.open());
    Object.assign(this, addTitleToggles(this, data, lay.toggles, selected.id, () => this.info?.setCond(this.condOf(this.entries[this.index]!.id))), addTitleSound(this, lay));
    this.corner = addTitleCorner(this, data, lay.doors, (key, init) => {
      if (this.leaving) return;
      this.leaving = true;
      this.scene.start(key, init);
    });
    // 言語のボタン（v0.11.0 S1）: 押すと言語を替えて覚え、Title を作り直す（registry の難易度・史実モード・タブ・選んだ任務は残る）
    this.langBtn = addTitleLangButton(this, lay.lang, (next) => { if (this.leaving) return; this.leaving = true; chooseLang(next); startFxArt(this.game); this.scene.restart(); }); // 計器の 1 枚は替えた言語の字で焼き直す（画面の裏で）
    this.show(0);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onSwipeStart, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onSwipeEnd, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onSwipeStart, this);
      this.input.off(Phaser.Input.Events.POINTER_UP, this.onSwipeEnd, this);
      for (const b of this.corner) b.destroy();
      this.corner = [];
      for (const t of this.tabs) t.destroy();
      this.tabs = [];
      this.cards?.destroy();
      this.cards = undefined;
      this.rows = [];
      this.info = undefined;
      for (const b of [this.diff, this.hist, this.marker, this.soundBtn, this.musicBtn, this.langBtn, this.cta]) b?.destroy();
      this.diff = this.hist = this.marker = this.soundBtn = this.musicBtn = this.langBtn = this.cta = undefined;
      this.registry.set(REGISTRY_KEY_HERO_CLOCK, this.keepPoster ? this.hero?.clock ?? 0 : 0); // 絵を渡す時だけ時計も渡す
      const under = this.keepPoster ? (this.hero?.under ?? null) : null; // 絵が切り替わる途中なら、下の絵と濃さも（札の 2 度押し）
      this.registry.set(REGISTRY_KEY_HERO_UNDER, under);
      this.hero?.destroy(this.keepPoster, under);
      this.hero = undefined;
    });
  }

  override update(_time: number, deltaMs: number): void {
    this.hero?.update(deltaMs);
    this.cards?.step();
    const e = this.entries[this.index];
    if (e?.playable && !this.leaving) this.bake?.update(deltaMs, e.id, titleHard(this), this.hero?.busy !== false || this.input.activePointer.isDown);
  }

  /** 札 i を選ぶ（絵と中身を替え、registry に覚える） */
  private select(i: number): void {
    if (this.leaving || i === this.index || i < 0 || i >= this.entries.length) return;
    const dir = i > this.index ? 1 : -1;
    this.index = i;
    this.hero?.show(this.entries[i]!.id);
    this.show(dir);
  }

  /** 選んでいる任務の中身を出す */
  private show(dir: number): void {
    const e = this.entries[this.index]!;
    const mask = this.achieved.get(e.id) ?? 0;
    const hardVariant = hasHardVariant(this.data0, e.id);
    this.info?.show({ entry: e, no: this.index + 1, total: this.entries.length, cond: this.condOf(e.id), mark: titleMark(mask, hardVariant), hardVariant }, dir);
    this.cards?.select(this.index);
    this.cta?.setEnabled(e.playable);
    const pick0: TitlePick = { id: e.id, achieved: mask > 0 };
    this.registry.set(`${REGISTRY_KEY_TITLE_PICK}.${this.campaignId}`, pick0);
  }

  /** 前に選んでいた任務（このタブ。無ければ null） */
  private pickOf(): TitlePick | null {
    return (this.registry.get(`${REGISTRY_KEY_TITLE_PICK}.${this.campaignId}`) as TitlePick | undefined) ?? null;
  }

  /** 達成の条件（ハードの文があればハードの時はそれ） */
  private condOf(id: string): string {
    return isEn() ? missionAchieveEn(this.data0, id, titleHard(this)) : missionAchieveJa(this.data0, id, titleHard(this));
  }

  /** 絵の上（ボタンの無い所）で横に払うと前後の任務へ */
  private onSwipeStart(p: Phaser.Input.Pointer, over: readonly unknown[]): void {
    this.swipeX = over.length === 0 && p.worldY >= TITLE_SWIPE_Y0 && p.worldY <= TITLE_SWIPE_Y1 ? p.worldX : NaN;
  }
  private onSwipeEnd(p: Phaser.Input.Pointer): void {
    const dx = p.worldX - this.swipeX;
    this.swipeX = NaN;
    if (Math.abs(dx) >= TITLE_SWIPE_MIN && !p.wasCanceled) this.select(this.index + (dx < 0 ? 1 : -1));
  }

  /**
   * 解放の状態を求め、選んでいるキャンペーンを決める（create で 1 回だけ。localStorage はここで読み書きする）。
   * v0.5.2 までの端末の移し替えは Boot で 1 回（systems/progress-storage の migrateLegacyUnlocks）。
   * 条件を満たしたキャンペーンには開いた印を書く（一度開いたら閉じない。?debug&unlock だけで開いたときは書かない）
   */
  private selectCampaign(): { id: string; status: Map<string, CampaignStatus> } {
    const data = this.data0;
    const campaigns = getCampaigns(data);
    const prereq = (c: (typeof campaigns)[number]): string[] => unlockPrereqIds(data, c); // v0.8.0: campaigns の unlock_mission_ids（日本のタブは米PT の 3 任務のまま）か相手の遊べる任務を全部
    migrateLegacyUnlocks(data); // Boot で済んでいる。念のためここでも（2 回目からは何もしない）
    const cleared = clearedMissionIds();
    const flagged = unlockedCampaignIds();
    const status = new Map<string, CampaignStatus>();
    for (const c of campaigns) {
      const st = campaignStatus(c.unlock, prereq(c), cleared, flagged.has(c.id), DEBUG_UNLOCK_ALL);
      if (c.unlock.kind === 'complete' && !flagged.has(c.id) && st.total > 0 && st.done === st.total) markCampaignUnlocked(c.id);
      status.set(c.id, st);
    }
    const want = this.registry.get(REGISTRY_KEY_CAMPAIGN);
    const fallback = campaigns.find((c) => c.unlock.kind === 'default')!.id;
    const id = typeof want === 'string' && status.get(want)?.unlocked ? want : fallback;
    return { id, status };
  }

  /** タブを押した: 選んだキャンペーンを registry に覚えて作り直す（選んでいるタブ・二重押しは何もしない） */
  private switchCampaign(id: string): void {
    if (this.leaving || id === this.campaignId) return;
    this.leaving = true;
    this.registry.set(REGISTRY_KEY_CAMPAIGN, id);
    this.scene.restart();
  }

  /** 出撃準備: 同じ任務の保留（Briefing で選ぶ前に戻った夜）があればその seed、無ければ新しい seed（先に引いてある物。systems/title-bake）で Briefing へ */
  private open(): void {
    const e = this.entries[this.index];
    if (this.leaving || !e || !e.playable) return;
    this.leaving = true;
    const missionId = (this.keepPoster = e.id);
    const init: BriefingInit = { missionId, seed: this.bake!.seedFor(missionId), hard: titleHard(this), historical: titleHistorical(this, this.data0) };
    this.registry.set(REGISTRY_KEY_PENDING_SORTIE, init);
    this.scene.start(SCENE_KEYS.briefing, init);
  }
}
