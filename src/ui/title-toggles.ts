// Title の切り替え 3 つ（難易度 v0.4.5・史実モード v0.5.2・見越し点マーカー v0.5.2 実機 1 回目）と右上の「曲」「音」（v0.7.1 S1・v0.7.2 S1）。
// v0.13.3 で title-scene から移した（語と規則は同じ・置き場は ui/title-layout）。難易度と史実モードは registry に持ち回り、マーカー・曲・音は localStorage に覚える。
import type Phaser from 'phaser';
import { REGISTRY_KEY_HARD, REGISTRY_KEY_HISTORICAL } from '../config/game-config';
import { getAimAssistLevels, type GameData } from '../config/game-data';
import {
  TITLE_DIFF_HARD_JA, TITLE_DIFF_NORMAL_JA, TITLE_DIFF_SUB_JA, TITLE_HIST_OFF_JA, TITLE_HIST_ON_JA, TITLE_MARKER_JA, TITLE_MARKER_LOCKED_JA, TITLE_MARKER_OFF_JA, TITLE_MARKER_ON_JA, TITLE_MARKER_SUB_JA, TITLE_MUSIC_OFF_JA,
  TITLE_MUSIC_ON_JA, TITLE_SOUND_OFF_JA, TITLE_SOUND_ON_JA, TITLE_SOUND_SUB_JA, titleHistSubJa, titleMarkerLockedSubJa,
} from '../config/menu-config';
import { TITLE_MIN_PX, TITLE_SKIN_GLASS, TITLE_SMALL_PAD_X, TITLE_SOUND_PX, TITLE_SOUND_SUB_PX, TITLE_TOGGLE_PAD_X, TITLE_TOGGLE_PX, TITLE_TOGGLE_SUB_PX } from '../config/title-layout-config';
import { AIM_ASSIST_NONE, aimAssistLevelFor, nextAimAssistUnlock } from '../core/progress';
import { isEn, pick } from '../i18n/lang';
import { EN_TITLE } from '../i18n/en/title';
import { leadMarkerEnabled, setLeadMarkerEnabled, sortiesDone } from '../systems/progress-storage';
import { musicEnabled, setMusicEnabled, setSoundEnabled, soundEnabled } from '../systems/sfx-settings';
import { MenuButton } from './menu-ui';
import type { TitleLayout } from './title-layout';

/** 選んでいる難易度（未設定ならノーマル） */
export function titleHard(scene: Phaser.Scene): boolean {
  return scene.registry.get(REGISTRY_KEY_HARD) === true;
}
/** 選んでいる史実モード（未設定なら data の enabled_default＝オフ） */
export function titleHistorical(scene: Phaser.Scene, data: GameData): boolean {
  const v = scene.registry.get(REGISTRY_KEY_HISTORICAL);
  return typeof v === 'boolean' ? v : data.hitRateModel.historical_mode.enabled_default;
}

const TOGGLE = { titlePx: TITLE_TOGGLE_PX, subPx: TITLE_TOGGLE_SUB_PX, align: 'center' as const, skin: TITLE_SKIN_GLASS, padX: TITLE_TOGGLE_PAD_X, fitPx: TITLE_MIN_PX };
const SMALL = { titlePx: TITLE_SOUND_PX, subPx: TITLE_SOUND_SUB_PX, align: 'center' as const, skin: TITLE_SKIN_GLASS, padX: TITLE_SMALL_PAD_X, fitPx: TITLE_MIN_PX };

export interface TitleToggles {
  diff: MenuButton;
  hist: MenuButton;
  marker: MenuButton;
}

/** 切り替え 3 つ（壊すのは Title の SHUTDOWN）。onHard は難易度が替わった後（達成の条件の文が替わる） */
export function addTitleToggles(scene: Phaser.Scene, data: GameData, rects: TitleLayout['toggles'], campaignId: string, onHard: () => void): TitleToggles {
  const diffTitle = (): string => (titleHard(scene) ? pick(TITLE_DIFF_HARD_JA, EN_TITLE.diffHard) : pick(TITLE_DIFF_NORMAL_JA, EN_TITLE.diffNormal));
  const diff = new MenuButton(scene, { ...rects[0], ...TOGGLE, title: diffTitle(), sub: pick(TITLE_DIFF_SUB_JA, EN_TITLE.diffSub) }, () => {
    scene.registry.set(REGISTRY_KEY_HARD, !titleHard(scene));
    diff.setTitle(diffTitle());
    diff.setSelected(titleHard(scene));
    onHard();
  });
  diff.setSelected(titleHard(scene));
  // 史実モード: 題と 2 行目は data の historical_mode から（倍率・不発の確率を直書きしない）
  const hm = data.hitRateModel.historical_mode;
  const on = (): boolean => titleHistorical(scene, data);
  const dud = hm.reliability_campaigns.includes(campaignId) ? Math.round(hm.reliability.dud * 100) : null;
  const histTitle = (): string => (isEn() ? EN_TITLE.histTitle(on()) : `${hm.title_ja}${on() ? TITLE_HIST_ON_JA : TITLE_HIST_OFF_JA}`);
  const histSub = (): string => (isEn() ? EN_TITLE.histSub(on(), hm.enemy_evasion_multiplier, dud) : titleHistSubJa(on(), hm.enemy_evasion_multiplier, dud));
  const hist = new MenuButton(scene, { ...rects[1], ...TOGGLE, title: histTitle(), sub: histSub() }, () => {
    scene.registry.set(REGISTRY_KEY_HISTORICAL, !on());
    hist.setTitle(histTitle());
    hist.setSub(histSub());
    hist.setSelected(on());
  });
  hist.setSelected(on());
  // 見越し点マーカー: 解放前は「未解放」で押せず、2 行目に解放までの回数。解放後はタップで 使う ⇄ 使わない
  const levels = getAimAssistLevels(data);
  const done = sortiesDone();
  const unlocked = aimAssistLevelFor(levels, done, false).id !== AIM_ASSIST_NONE;
  const next = nextAimAssistUnlock(levels, done);
  const left = next ? next.unlockSorties - done : 0;
  const markerTitle = (): string => (isEn() ? EN_TITLE.markerTitle(!unlocked ? 'locked' : leadMarkerEnabled() ? 'on' : 'off') : `${TITLE_MARKER_JA}${!unlocked ? TITLE_MARKER_LOCKED_JA : leadMarkerEnabled() ? TITLE_MARKER_ON_JA : TITLE_MARKER_OFF_JA}`);
  const markerSub = unlocked ? pick(TITLE_MARKER_SUB_JA, EN_TITLE.markerSub) : isEn() ? EN_TITLE.markerLockedSub(left) : titleMarkerLockedSubJa(left);
  const marker = new MenuButton(scene, { ...rects[2], ...TOGGLE, title: markerTitle(), sub: markerSub }, () => {
    setLeadMarkerEnabled(!leadMarkerEnabled());
    marker.setTitle(markerTitle());
    marker.setSelected(leadMarkerEnabled());
  });
  marker.setEnabled(unlocked);
  marker.setSelected(unlocked && leadMarkerEnabled());
  return { diff, hist, marker };
}

/** 右上の「曲」「音」（別々に覚える。オンにした時はボタンの音が鳴る） */
export function addTitleSound(scene: Phaser.Scene, l: TitleLayout): { soundBtn: MenuButton; musicBtn: MenuButton } {
  const soundTitle = (): string => (soundEnabled() ? pick(TITLE_SOUND_ON_JA, EN_TITLE.soundOn) : pick(TITLE_SOUND_OFF_JA, EN_TITLE.soundOff));
  const soundBtn = new MenuButton(scene, { ...l.sound, ...SMALL, title: soundTitle(), sub: pick(TITLE_SOUND_SUB_JA, EN_TITLE.soundSub) }, () => {
    setSoundEnabled(!soundEnabled());
    soundBtn.setTitle(soundTitle());
  });
  const musicTitle = (): string => (musicEnabled() ? pick(TITLE_MUSIC_ON_JA, EN_TITLE.musicOn) : pick(TITLE_MUSIC_OFF_JA, EN_TITLE.musicOff));
  const musicBtn = new MenuButton(scene, { ...l.music, ...SMALL, title: musicTitle() }, () => {
    setMusicEnabled(!musicEnabled());
    musicBtn.setTitle(musicTitle());
  });
  return { soundBtn, musicBtn };
}
