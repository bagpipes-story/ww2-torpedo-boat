// 言語（v0.11.0 S1。CLAUDE.md §2「言語（英語版）」）の保存の鍵・初めての起動の決め方・Title の言語のボタンの置き方。ゲームの強さの値ではない。
// 型のほかは何も import しない（tests が node で読める）。
import type { FirstLaunchPolicy } from '../i18n/lang';

/** 保存の鍵（'ja' か 'en'。ボタンを押した時だけ書く。ほかの値・無い時は選んでいない扱い） */
export const LANG_STORAGE_KEY = 'night-hunters.lang';
/** 何も選んでいない時の言語（ユーザーの決め U-L1 2026-12-11「端末の言語に合わせる（推奨）」＝端末が日本語なら日本語・ほかは英語） */
export const LANG_FIRST_LAUNCH: FirstLaunchPolicy = 'device';

/**
 * Title の言語のボタン（右上の「音」の下・タブの右）: 132 × 96。論理幅 1280 で x 1124〜1256（タブの右端 1112 との間 12）・y 108〜204（「音」の下端 100 との間 8・
 * 任務の行の上端 216 との間 12）。題は切り替える先の言語をその言語の字で（日本語の画面で English・英語の画面で 日本語）、2 行目は「言語」／Language。
 * 余白はボタンだけ 12（MENU_PAD_X 32 では中が 68 px で 'English' 93 px が入らない）
 */
export const LANG_BUTTON_W = 132;
export const LANG_BUTTON_H = 96;
export const LANG_BUTTON_Y = 108;
export const LANG_BUTTON_PAD_X = 12;
export const LANG_BUTTON_TITLE_PX = 22;
export const LANG_BUTTON_SUB_PX = 16;
/** ボタンの物の名（画面の A/B で日本語の画面の差から除く＝v0.10.4 に無い物） */
export const LANG_BUTTON_NAME = 'lang-toggle';
/** 英語だけの縮め（MenuButton・Title の一言）: 収まらなければ作る時に縮めるが、この倍率より小さくしない（字は 16 px 以上＝tests が見る） */
export const EN_FIT_MIN_SCALE = 0.8;
