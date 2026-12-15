// Title の言語のボタン（v0.11.0 S1。CLAUDE.md §2「言語（英語版）」）: 右上の「音」の下・タブの右。題は切り替える先の言語をその言語の字で（日本語の画面で English・
// 英語の画面で 日本語）、2 行目は「言語」／Language。押すと言語を替えて覚え（systems/lang-storage）、Title を作り直す（ページは読み直さない＝難易度・史実モード・タブは残る）。
// 矩形と字に名 'lang-toggle'（v0.10.4 に無い物＝画面の A/B が日本語の画面の差から除く）。作るのは Title の create の 1 回だけ（§7）。
import type Phaser from 'phaser';
import { GAME_WIDTH, HUD_MARGIN } from '../config/game-config';
import { LANG_BUTTON_H, LANG_BUTTON_NAME, LANG_BUTTON_PAD_X, LANG_BUTTON_SUB_PX, LANG_BUTTON_TITLE_PX, LANG_BUTTON_W, LANG_BUTTON_Y } from '../config/lang-config';
import { isEn, type Lang } from '../i18n/lang';
import { EN_TITLE } from '../i18n/en/title';
import { MenuButton } from './menu-ui';

/** 言語のボタンを作る（壊すのは Title の SHUTDOWN）。onSwitch は切り替える先の言語で呼ぶ */
export function addTitleLangButton(scene: Phaser.Scene, onSwitch: (next: Lang) => void): MenuButton {
  const x = GAME_WIDTH - HUD_MARGIN - LANG_BUTTON_W;
  const title = isEn() ? '日本語' : 'English';
  const sub = isEn() ? EN_TITLE.langSub : '言語';
  const next: Lang = isEn() ? 'ja' : 'en';
  return new MenuButton(scene, { x, y: LANG_BUTTON_Y, w: LANG_BUTTON_W, h: LANG_BUTTON_H, title, titlePx: LANG_BUTTON_TITLE_PX, sub, subPx: LANG_BUTTON_SUB_PX, padX: LANG_BUTTON_PAD_X, align: 'center', name: LANG_BUTTON_NAME }, () => onSwitch(next));
}
