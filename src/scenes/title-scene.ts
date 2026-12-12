// Title: ゲーム名と任務一覧（米PTキャンペーンの playable_from を持つ任務を order 順。出撃できない任務は「準備中 ・ 版」で押せない）。docs/02 §4、v0.4.0。
// v0.6.0: キャンペーンのタブ（米PT｜日本ハードモード）。日本側は米PTの遊べる任務を 1 回ずつ帰投で終えると開く（core/campaign。一度開いたら閉じない）。
// v0.6.7: 任務が 4 つ以上のタブ（日本。v0.8.0 から米PT も）は 2 列の格子（ui/title-grid。spec-v067 §D.6）。
// 静的な画面: 物体は create で 1 回だけ作り、update は持たない（§7）。任務を選ぶと出撃の seed を決めて Briefing へ。
// v0.7.2 S1: メニューの曲を頼む（同じ場面の頼み直し＝タブの作り直し・Briefing から戻るは何もしない）。右上は［曲］［音］の 2 つ（「曲」は「音」と別に覚える）。
// v0.9.0 IP2: 達成した任務の行の右に印（ui/title-achieved。IP3 から「✓ 達成」だけ・史実 × デフォルトの行は左に小さなトロフィー。達成の無い行は今のまま）・開いているタブの 2 行目に「 ・ 達成 n/N」。
// v0.9.0 S1: 左上に「ストア」（13 任務を達成した端末か ?debug&store=1 だけ。閉じている端末には何も出さない＝Title は v0.8.5 と同じ）。開いて初めての Title で支度金を 1 回配る。
// v0.10.1 S1b: ストアの右に「殴り込み」（13 任務を達成した端末か ?debug&raidopen だけ。2 行目は届いた面。ストアが無ければストアの場所に）→ 編成の画面（scenes/raid-menu-scene）。
// v0.11.0 S1: 英語（使う所で isEn() ? 英語 : 日本語＝日本語は今の文。英語は src/i18n/en・ui/title-en）・「音」の下に言語のボタン（ui/title-lang-button。押すと覚えて作り直す）。
import Phaser from 'phaser';
import { DEBUG_UNLOCK_ALL, DEPTH, GAME_HEIGHT, GAME_WIDTH, REGISTRY_KEY_CAMPAIGN, REGISTRY_KEY_DATA, REGISTRY_KEY_HARD, REGISTRY_KEY_HISTORICAL, REGISTRY_KEY_PENDING_SORTIE, RENDER_SCALE, SCENE_KEYS, sortieSeed } from '../config/game-config';
import { getCampaigns, getMenuEntries, playableMissionIds, unlockPrereqIds } from '../config/campaign-data';
import { titleTabAchievedJa } from '../config/achieved-config';
import { achievedCount } from '../core/achieved-record';
import { getAimAssistLevels, getGameData } from '../config/game-data';
import {
  TITLE_DIFF_H,
  TITLE_DIFF_HARD_JA,
  TITLE_DIFF_NORMAL_JA,
  TITLE_DIFF_PX,
  TITLE_DIFF_SUB_JA,
  TITLE_DIFF_W,
  TITLE_DIFF_X,
  TITLE_DIFF_Y,
  TITLE_HINT_BY_CAMPAIGN_JA,
  TITLE_HINT_JA,
  TITLE_HINT_PX,
  TITLE_HINT_Y,
  TITLE_HIST_OFF_JA,
  TITLE_HIST_ON_JA,
  TITLE_HIST_X,
  TITLE_LOGO_PX,
  TITLE_LOGO_TEXT,
  TITLE_LOGO_Y,
  TITLE_MARKER_JA,
  TITLE_MARKER_LOCKED_JA,
  TITLE_MARKER_OFF_JA,
  TITLE_MARKER_ON_JA,
  TITLE_MARKER_SUB_JA,
  TITLE_MARKER_X,
  TITLE_ROW_STATUS_PX,
  TITLE_MUSIC_OFF_JA,
  TITLE_MUSIC_ON_JA,
  TITLE_MUSIC_X,
  TITLE_SOUND_H,
  TITLE_SOUND_OFF_JA,
  TITLE_SOUND_ON_JA,
  TITLE_SOUND_PX,
  TITLE_SOUND_SUB_JA,
  TITLE_SOUND_SUB_PX,
  TITLE_SOUND_W,
  TITLE_SOUND_X,
  TITLE_SOUND_Y,
  TITLE_TAB_GAP,
  TITLE_TAB_H,
  TITLE_TAB_PX,
  TITLE_TAB_SELECTED_SUB_JA,
  TITLE_TAB_SUB_JA,
  TITLE_TAB_W,
  TITLE_TAB_Y,
  titleCampaignLockedSubJa,
  titleHistSubJa,
  titleMarkerLockedSubJa,
} from '../config/menu-config';
import { MUSIC_CTX_MENU } from '../config/sfx-music-config';
import { HOME_COLOR_TEXT, HUD_COLOR, HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { campaignStatus, type CampaignStatus } from '../core/campaign';
import { AIM_ASSIST_NONE, aimAssistLevelFor, nextAimAssistUnlock } from '../core/progress';
import { seedForBriefing, type BriefingInit } from '../core/sortie';
import { clearedMissionIds, leadMarkerEnabled, markCampaignUnlocked, migrateLegacyUnlocks, setLeadMarkerEnabled, sortiesDone, unlockedCampaignIds } from '../systems/progress-storage';
import { sfxMusic } from '../systems/sfx-bus';
import { musicEnabled, setMusicEnabled, setSoundEnabled, soundEnabled } from '../systems/sfx-settings';
import { MenuButton, addBuildLabel, fitTextEn } from '../ui/menu-ui';
import { isEn, pick } from '../i18n/lang';
import { EN_TITLE } from '../i18n/en/title';
import { chooseLang } from '../systems/lang-storage';
import { campaignNameEn, campaignShortEn } from '../ui/title-en';
import { addTitleLangButton } from '../ui/title-lang-button';
import { hasHardVariant } from '../config/mission-data';
import { shownAchievedRecord } from '../systems/sortie-loadout';
import { addTitleAchievedMark } from '../ui/title-achieved';
import { addTitleCorner } from '../ui/title-corner';
import { TITLE_GRID_W, titleCompactOn, titleGridOn, titleGridSubJa, titleRowLook, titleRowRect } from '../ui/title-grid';

export class TitleScene extends Phaser.Scene {
  private rows: MenuButton[] = [];
  /** キャンペーンのタブ（v0.6.0） */
  private tabs: MenuButton[] = [];
  /** 難易度の切り替え（v0.4.5。registry に持ち回る）と史実モードの切り替え（v0.5.2。同じく registry） */
  private hist?: MenuButton;
  /** 見越し点マーカーの切り替え（v0.5.2 実機 1 回目。localStorage に覚える。解放前は押せない） */
  private marker?: MenuButton;
  private diff?: MenuButton;
  /** 音のオン／オフ（v0.7.1 S1。右上。localStorage に覚える）と、その左の曲のオン／オフ（v0.7.2 S1。別の鍵に覚える） */
  private soundBtn?: MenuButton;
  private musicBtn?: MenuButton;
  /** 左上の「ストア」（v0.9.0 S1。開いている端末だけ） */
  /** 左上の入口（ストア・殴り込み。開いている端末だけ） */
  private corner: MenuButton[] = [];
  /** 言語のボタン（v0.11.0 S1） */
  private langBtn?: MenuButton;
  /** 二重遷移の防止（同じフレームで 2 度 scene.start すると 2 つ起動する） */
  private leaving = false;

  constructor() {
    super(SCENE_KEYS.title);
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.leaving = false;
    this.rows = [];
    this.tabs = [];
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const selected = this.selectCampaign();
    const menu = getMenuEntries(data, selected.id);
    const cx = GAME_WIDTH / 2;

    addBuildLabel(this);
    sfxMusic(MUSIC_CTX_MENU); // メニューの曲（v0.7.2 S1。標本ができていて context が動いていれば上げる。最初のタップは待たない）
    this.add.text(cx, TITLE_LOGO_Y, TITLE_LOGO_TEXT, hudTextStyle(TITLE_LOGO_PX, HUD_COLOR_STRONG)).setOrigin(0.5, 0).setDepth(DEPTH.hud);
    // キャンペーンのタブ（v0.6.0）: 選んでいるタブは枠を強く。未解放は条件と進みを出して押せない。押したら registry に覚えて作り直す（Title は静的な画面。§7）
    const campaigns = getCampaigns(data);
    const achieved = shownAchievedRecord(data); // 達成の記録（v0.9.0 IP2。保存 ＋ ?debug&achieved。行の印とタブの「達成 n/N」）
    const tabsLeft = cx - (campaigns.length * TITLE_TAB_W + (campaigns.length - 1) * TITLE_TAB_GAP) / 2;
    campaigns.forEach((c, i) => {
      const st = selected.status.get(c.id)!;
      const u = c.unlock;
      const prereqName = u.kind === 'complete' ? (campaigns.find((x) => x.id === u.campaignId)?.shortJa ?? '') : '';
      const ids = playableMissionIds(data, c.id);
      const sub = !st.unlocked ? (isEn() ? EN_TITLE.campaignLockedSub(campaignShortEn(u.kind === 'complete' ? u.campaignId : '', prereqName), st.done, st.total) : titleCampaignLockedSubJa(prereqName, st.done, st.total)) : isEn() ? EN_TITLE.tabAchieved(c.id === selected.id ? EN_TITLE.tabSelected : EN_TITLE.tabSub, achievedCount(achieved, ids), ids.length) : titleTabAchievedJa(c.id === selected.id ? TITLE_TAB_SELECTED_SUB_JA : TITLE_TAB_SUB_JA, achievedCount(achieved, ids), ids.length);
      const tab = new MenuButton(this, { x: tabsLeft + i * (TITLE_TAB_W + TITLE_TAB_GAP), y: TITLE_TAB_Y, w: TITLE_TAB_W, h: TITLE_TAB_H, title: isEn() ? campaignNameEn(c.id, c.nameJa) : c.nameJa, titlePx: TITLE_TAB_PX, sub, align: 'center' }, () => this.switchCampaign(c.id));
      tab.setEnabled(st.unlocked);
      tab.setSelected(c.id === selected.id);
      this.tabs.push(tab);
    });
    // 任務の行（v0.6.7）: 4 行以上のタブ（日本。v0.8.0 から米PT も）は 2 列の格子で、副題は最初の「（」か「→」の前まで（titleGridSubJa。列 597 px に状態「出撃準備 →」と並べて収める）
    const n = menu.entries.length;
    const grid = titleGridOn(n);
    const look = titleRowLook(n); // 7 任務からは詰めた行（v0.8.5 S4。spec-v0850 §8.4 の案 A）。6 任務以下は今の行
    menu.entries.forEach((e, i) => {
      const r = titleRowRect(i, n, GAME_WIDTH);
      const row = new MenuButton(
        this,
        {
          x: r.x,
          y: r.y,
          w: r.w,
          h: look.h,
          title: e.title,
          titlePx: look.titlePx,
          sub: grid ? (isEn() ? e.sub : titleGridSubJa(e.sub)) : e.sub,
          subPx: look.subPx,
          ...(look.padY !== undefined ? { padY: look.padY } : {}),
          right: e.status,
          rightPx: TITLE_ROW_STATUS_PX,
          rightColor: e.playable ? HOME_COLOR_TEXT : HUD_COLOR,
          align: 'left',
        },
        () => this.open(e.id),
      );
      row.setEnabled(e.playable);
      this.rows.push(row);
      addTitleAchievedMark(this, row, r, titleCompactOn(n), achieved.get(e.id) ?? 0, hasHardVariant(data, e.id)); // 達成の印（v0.9.0 IP2・IP3「✓ 達成」と IP4 のハード × 史実 × デフォルトのトロフィー。達成していない行は何も作らない）
    });
    fitTextEn(this.add.text(cx, TITLE_HINT_Y, isEn() ? (EN_TITLE.hintByCampaign[selected.id] ?? EN_TITLE.hint) : (TITLE_HINT_BY_CAMPAIGN_JA[selected.id] ?? TITLE_HINT_JA), hudTextStyle(TITLE_HINT_PX, HUD_COLOR)).setOrigin(0.5, 0).setDepth(DEPTH.hud), TITLE_GRID_W);
    // 難易度（v0.4.5）: タップで ノーマル ⇄ ハード。registry に持ち回る（Briefing → Mission → Result の「もう一度」まで同じ難易度）
    const diffSpec = { x: TITLE_DIFF_X, y: TITLE_DIFF_Y, w: TITLE_DIFF_W, h: TITLE_DIFF_H, title: this.hard ? pick(TITLE_DIFF_HARD_JA, EN_TITLE.diffHard) : pick(TITLE_DIFF_NORMAL_JA, EN_TITLE.diffNormal), titlePx: TITLE_DIFF_PX, sub: pick(TITLE_DIFF_SUB_JA, EN_TITLE.diffSub), align: 'center' as const };
    this.diff = new MenuButton(this, diffSpec, () => {
      this.registry.set(REGISTRY_KEY_HARD, !this.hard);
      this.diff?.setTitle(this.hard ? pick(TITLE_DIFF_HARD_JA, EN_TITLE.diffHard) : pick(TITLE_DIFF_NORMAL_JA, EN_TITLE.diffNormal));
      this.diff?.setSelected(this.hard);
    });
    this.diff.setSelected(this.hard);
    // 史実モード（v0.5.2。docs/02 §6.3）: タップで オフ ⇄ オン。題と 2 行目は data の historical_mode から（倍率・不発の確率を直書きしない）
    const hm = getGameData(this.registry, REGISTRY_KEY_DATA).hitRateModel.historical_mode;
    const histTitle = (): string => (isEn() ? EN_TITLE.histTitle(this.historical) : `${hm.title_ja}${this.historical ? TITLE_HIST_ON_JA : TITLE_HIST_OFF_JA}`);
    const histDud = hm.reliability_campaigns.includes(selected.id) ? Math.round(hm.reliability.dud * 100) : null;
    const histSub = (): string => (isEn() ? EN_TITLE.histSub(this.historical, hm.enemy_evasion_multiplier, histDud) : titleHistSubJa(this.historical, hm.enemy_evasion_multiplier, histDud));
    const histSpec = { x: TITLE_HIST_X, y: TITLE_DIFF_Y, w: TITLE_DIFF_W, h: TITLE_DIFF_H, title: histTitle(), titlePx: TITLE_DIFF_PX, sub: histSub(), align: 'center' as const };
    this.hist = new MenuButton(this, histSpec, () => {
      this.registry.set(REGISTRY_KEY_HISTORICAL, !this.historical);
      this.hist?.setTitle(histTitle());
      this.hist?.setSub(histSub());
      this.hist?.setSelected(this.historical);
    });
    this.hist.setSelected(this.historical);
    // 見越し点マーカー（v0.5.2 実機 1 回目「使うかどうか選択制に」）: 解放前は「未解放」で押せず、2 行目に解放までの回数。解放後はタップで 使う ⇄ 使わない（localStorage）
    const levels = getAimAssistLevels(getGameData(this.registry, REGISTRY_KEY_DATA));
    const done = sortiesDone();
    const unlocked = aimAssistLevelFor(levels, done, false).id !== AIM_ASSIST_NONE;
    const next = nextAimAssistUnlock(levels, done);
    const markerTitle = (): string => (isEn() ? EN_TITLE.markerTitle(!unlocked ? 'locked' : leadMarkerEnabled() ? 'on' : 'off') : `${TITLE_MARKER_JA}${!unlocked ? TITLE_MARKER_LOCKED_JA : leadMarkerEnabled() ? TITLE_MARKER_ON_JA : TITLE_MARKER_OFF_JA}`);
    const markerSpec = { x: TITLE_MARKER_X, y: TITLE_DIFF_Y, w: TITLE_DIFF_W, h: TITLE_DIFF_H, title: markerTitle(), titlePx: TITLE_DIFF_PX, sub: unlocked ? pick(TITLE_MARKER_SUB_JA, EN_TITLE.markerSub) : isEn() ? EN_TITLE.markerLockedSub(next ? next.unlockSorties - done : 0) : titleMarkerLockedSubJa(next ? next.unlockSorties - done : 0), align: 'center' as const };
    this.marker = new MenuButton(this, markerSpec, () => {
      setLeadMarkerEnabled(!leadMarkerEnabled());
      this.marker?.setTitle(markerTitle());
      this.marker?.setSelected(leadMarkerEnabled());
    });
    this.marker.setEnabled(unlocked);
    this.marker.setSelected(unlocked && leadMarkerEnabled());
    // 音（v0.7.1 S1）: 右上。タップで オン ⇄ オフ（覚える。オンにした時はボタンの音が鳴る）。2 行目は本体の消音スイッチ（ページからは読めない。v0.7.2 S1 で左の一言から移した）
    const soundTitle = (): string => (soundEnabled() ? pick(TITLE_SOUND_ON_JA, EN_TITLE.soundOn) : pick(TITLE_SOUND_OFF_JA, EN_TITLE.soundOff));
    const soundSpec = { x: TITLE_SOUND_X, y: TITLE_SOUND_Y, w: TITLE_SOUND_W, h: TITLE_SOUND_H, title: soundTitle(), titlePx: TITLE_SOUND_PX, sub: pick(TITLE_SOUND_SUB_JA, EN_TITLE.soundSub), subPx: TITLE_SOUND_SUB_PX, align: 'center' as const };
    this.soundBtn = new MenuButton(this, soundSpec, () => {
      setSoundEnabled(!soundEnabled());
      this.soundBtn?.setTitle(soundTitle());
    });
    // 曲（v0.7.2 S1）: 「音」の左。タップで オン ⇄ オフ（「音」と別に覚える。オフは曲だけ 0.3 秒で消え、オンでメニューの曲を頭から）
    const musicTitle = (): string => (musicEnabled() ? pick(TITLE_MUSIC_ON_JA, EN_TITLE.musicOn) : pick(TITLE_MUSIC_OFF_JA, EN_TITLE.musicOff));
    this.musicBtn = new MenuButton(this, { x: TITLE_MUSIC_X, y: TITLE_SOUND_Y, w: TITLE_SOUND_W, h: TITLE_SOUND_H, title: musicTitle(), titlePx: TITLE_SOUND_PX, align: 'center' }, () => {
      setMusicEnabled(!musicEnabled());
      this.musicBtn?.setTitle(musicTitle());
    });
    // 左上の入口（v0.9.0 S1 のストア・v0.10.1 S1b の殴り込み。開いている端末だけ＝ui/title-corner）
    this.corner = addTitleCorner(this, data, (key, init) => {
      if (this.leaving) return;
      this.leaving = true;
      this.scene.start(key, init);
    });
    // 言語のボタン（v0.11.0 S1）: 押すと言語を替えて覚え、Title を作り直す（registry の難易度・史実モード・タブは残る。二重押しは leaving で防ぐ）
    this.langBtn = addTitleLangButton(this, (next) => { if (this.leaving) return; this.leaving = true; chooseLang(next); this.scene.restart(); });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const b of this.corner) b.destroy();
      this.corner = [];
      this.langBtn?.destroy();
      this.langBtn = undefined;
      for (const r of this.rows) r.destroy();
      this.rows = [];
      for (const t of this.tabs) t.destroy();
      this.tabs = [];
      this.diff?.destroy();
      this.diff = undefined;
      this.hist?.destroy();
      this.hist = undefined;
      this.marker?.destroy();
      this.marker = undefined;
      this.soundBtn?.destroy();
      this.soundBtn = undefined;
      this.musicBtn?.destroy();
      this.musicBtn = undefined;
    });
  }

  /**
   * 解放の状態を求め、選んでいるキャンペーンを決める（create で 1 回だけ。localStorage はここで読み書きする）。
   * v0.5.2 までの端末の移し替えは Boot で 1 回（systems/progress-storage の migrateLegacyUnlocks）。
   * 条件を満たしたキャンペーンには開いた印を書く（一度開いたら閉じない。?debug&unlock だけで開いたときは書かない）
   */
  private selectCampaign(): { id: string; status: Map<string, CampaignStatus> } {
    const data = getGameData(this.registry, REGISTRY_KEY_DATA);
    const campaigns = getCampaigns(data);
    const prereq = (c: (typeof campaigns)[number]): string[] => unlockPrereqIds(data, c); // v0.8.0: campaigns の unlock_mission_ids（日本のタブは米PT の 3 任務のまま）か相手の遊べる任務を全部
    // v0.5.2 までの端末の移し替えは Boot（migrateLegacyUnlocks）で済んでいる。念のためここでも（2 回目からは何もしない）
    migrateLegacyUnlocks(data);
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

  /** タブを押した: 選んだキャンペーンを registry に覚えて作り直す（二重押しは leaving で防ぐ） */
  private switchCampaign(id: string): void {
    if (this.leaving) return;
    this.leaving = true;
    this.registry.set(REGISTRY_KEY_CAMPAIGN, id);
    this.scene.restart();
  }

  /** 選んでいる難易度（未設定ならノーマル） */
  private get hard(): boolean {
    return this.registry.get(REGISTRY_KEY_HARD) === true;
  }

  /** 選んでいる史実モード（未設定なら data の enabled_default＝オフ） */
  private get historical(): boolean {
    const v = this.registry.get(REGISTRY_KEY_HISTORICAL);
    return typeof v === 'boolean' ? v : getGameData(this.registry, REGISTRY_KEY_DATA).hitRateModel.historical_mode.enabled_default;
  }

  /** 任務を選ぶ: 同じ任務の保留（Briefing で選ぶ前に戻った夜）があればその seed、無ければ新しい seed で Briefing へ */
  private open(missionId: string): void {
    if (this.leaving) return;
    this.leaving = true;
    const init: BriefingInit = { missionId, seed: seedForBriefing(this.registry.get(REGISTRY_KEY_PENDING_SORTIE), missionId, sortieSeed()), hard: this.hard, historical: this.historical };
    this.registry.set(REGISTRY_KEY_PENDING_SORTIE, init);
    this.scene.start(SCENE_KEYS.briefing, init);
  }
}
