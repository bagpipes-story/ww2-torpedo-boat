// Title（任務の選択画面）の置き方・色・語（論理 px。高さ 720・幅 1280〜1584）。v0.13.3 で作り直した: 選んでいる任務の一枚絵を画面いっぱいに敷き、
// 左上から 題 → タブ → 任務の中身、下に 切り替え 3 つと「出撃準備」、いちばん下に任務の札を年代順に 1 段（v0.13.2 までは 2 列の行の格子）。
// 何も import しない（ui/title-layout・tests が node の型検査で読んでも game-config → screen-fit の DOM を引かない。title-hint-config と同じ）。
// ユーザーの要望（2026-12-23）「シナリオ選択画面を凄腕のゲームクリエイターとして改良して欲しい」。値と語は設計の既定。

/** registry の鍵: Title で選んでいる任務（キャンペーンごと。後ろに .<id>。{ id, 選んだ時に達成していたか }。v0.13.3） */
export const REGISTRY_KEY_TITLE_PICK = 'titlePick';
/** registry の鍵: 一枚絵の動きの時計（秒。Title と出撃準備の間で渡す＝画面が替わっても絵が飛ばない。v0.13.5） */
export const REGISTRY_KEY_HERO_CLOCK = 'heroClock';
/** registry の鍵: 絵が切り替わる途中で出撃準備へ移った時の、下の絵と上の絵の濃さ（ui/title-hero の HeroUnder。途中でなければ null。v0.13.5） */
export const REGISTRY_KEY_HERO_UNDER = 'heroUnder';

/** 画面の左右の余白 */
export const TITLE_M = 24;
/** 上の段（題・曲・音・言語）とその下の段（キャンペーンのタブ・ストア・殴り込み） */
export const TITLE_TOP_Y = 16;
export const TITLE_BAR_H = 76;
export const TITLE_NAV_Y = 100;
export const TITLE_LOGO_TEXT = 'NIGHT HUNTERS';
export const TITLE_LOGO_Y = 26;
export const TITLE_LOGO_PX = 44;
/** 右上の 3 つ（曲・音・言語） */
export const TITLE_MUSIC_W = 126;
export const TITLE_SOUND_W = 172;
export const TITLE_LANG_W = 120;
export const TITLE_TOP_GAP = 8;
export const TITLE_SOUND_PX = 24;
export const TITLE_SOUND_ON_JA = '音: オン';
export const TITLE_SOUND_OFF_JA = '音: オフ';
export const TITLE_MUSIC_ON_JA = '曲: オン';
export const TITLE_MUSIC_OFF_JA = '曲: オフ';
/** 「音」の 2 行目（本体の消音スイッチはページから読めない。v0.7.1 L1） */
export const TITLE_SOUND_SUB_JA = '本体の消音も確認';
export const TITLE_SOUND_SUB_PX = 17;
/** 小さいボタンの左右の余白 */
export const TITLE_SMALL_PAD_X = 12;

/** キャンペーンのタブ（左から）とストア・殴り込み（右から） */
export const TITLE_TAB_W = 292;
export const TITLE_TAB_GAP = 12;
export const TITLE_TAB_PX = 24;
export const TITLE_TAB_SUB_PX = 17;
export const TITLE_TAB_PAD_X = 10;
export const TITLE_DOOR_W = 180;

/** 任務の中身（左の列） */
export const TITLE_INFO_X = 32;
export const TITLE_INFO_W = 610;
export const TITLE_INFO_META_Y = 188;
export const TITLE_INFO_META_PX = 20;
export const TITLE_INFO_TITLE_Y = 212;
export const TITLE_INFO_TITLE_PX = 50;
export const TITLE_INFO_PLACE_Y = 274;
export const TITLE_INFO_PLACE_PX = 20;
/** 達成の条件: 小さい見出しと、その下の文（3 行まで） */
export const TITLE_INFO_COND_LABEL_Y = 302;
export const TITLE_INFO_COND_LABEL_PX = 16;
export const TITLE_INFO_COND_Y = 322;
export const TITLE_INFO_COND_PX = 20;
export const TITLE_INFO_COND_LINES = 3;
/** 条件が 2 行までの時は見出しと文をこれだけ下げて間を空ける */
export const TITLE_INFO_COND_AIR = 10;
export const TITLE_INFO_MARK_Y = 399;
export const TITLE_INFO_MARK_PX = 20;
export const TITLE_INFO_TROPHY_PX = 28;
/** 操作の一言の下端と幅（区切りの所で 2 行まで） */
export const TITLE_HINT_BOTTOM = 470;
export const TITLE_HINT_W = 700;

/** 切り替え 3 つと「出撃準備」 */
export const TITLE_ACTION_Y = 480;
export const TITLE_ACTION_H = 88;
export const TITLE_ACTION_GAP = 12;
export const TITLE_CTA_W = 330;
export const TITLE_CTA_PX = 34;
export const TITLE_CTA_JA = '出撃準備 →';
export const TITLE_TOGGLE_PX = 22;
export const TITLE_TOGGLE_SUB_PX = 16;
export const TITLE_TOGGLE_PAD_X = 4;
/** 文を余白に収めて縮める時の字の下限 */
export const TITLE_MIN_PX = 16;

/** 任務の札 */
export const TITLE_CARD_Y = 580;
export const TITLE_CARD_H = 124;
export const TITLE_CARD_GAP = 10;
export const TITLE_CARD_PAD_X = 10;
export const TITLE_CARD_PAD_Y = 7;
export const TITLE_CARD_TITLE_PX = 17;
export const TITLE_CARD_NO_PX = 18;
export const TITLE_CARD_MARK_PX = 20;
/** まだ達成していない一番早い任務の札の印 */
export const TITLE_NEXT_JA = '次';

/** 横に払って任務を替える所（y の範囲）と、払ったとみなす px */
export const TITLE_SWIPE_Y0 = 184;
export const TITLE_SWIPE_Y1 = 472;
export const TITLE_SWIPE_MIN = 70;

/** ボタンの見た目（一枚絵の上でも読める濃い地） */
export interface TitleSkin {
  fill: number;
  fillA: number;
  pressA: number;
  pressFill: number;
  stroke: number;
  strokeA: number;
  selStroke: number;
  /** 題と 2 行目の色（省けば今の字の色） */
  text?: string;
  subText?: string;
}
export const TITLE_SKIN_GLASS: TitleSkin = { fill: 0x071220, fillA: 0.66, pressFill: 0x2a4a68, pressA: 0.86, stroke: 0x8fc8ff, strokeA: 0.42, selStroke: 0xffc66b };
/** 「出撃準備」: 琥珀の地に濃い字 */
export const TITLE_SKIN_GOLD: TitleSkin = { fill: 0xf2b04c, fillA: 0.96, pressFill: 0xffd48a, pressA: 1, stroke: 0xffe2ae, strokeA: 0.9, selStroke: 0xffffff, text: '#1b1206', subText: '#4a3210' };
/** 任務の札（絵が下にある） */
export const TITLE_SKIN_CARD: TitleSkin = { fill: 0x04080f, fillA: 0.001, pressFill: 0xffffff, pressA: 0.2, stroke: 0xa8cdf0, strokeA: 0.36, selStroke: 0xffc66b };
export const TITLE_ACCENT_TEXT = '#ffc66b';
/** 選んでいない札にかける暗さ */
export const TITLE_CARD_DIM_A = 0.36;

/** 一枚絵の置き方: 倍率と、絵の左上（論理 px）。Title は中央（ui/title-hero の titleFrame）、出撃準備は寄る（ui/briefing-hero-frame） */
export interface HeroFrame {
  z: number;
  ox: number;
  oy: number;
}
/** 一枚絵の動き: 横と縦のゆれ px・倍率・秒、灯りの明滅、切り替わる ms */
export const TITLE_HERO_PAN_PX = 9;
export const TITLE_HERO_PAN_S = 23;
export const TITLE_HERO_ZOOM = 1.022;
export const TITLE_HERO_ZOOM_AMP = 0.008;
export const TITLE_HERO_ZOOM_S = 17;
export const TITLE_HERO_FADE_MS = 340;
export const TITLE_HERO_GLOW_A = 0.8;
export const TITLE_HERO_GLOW_AMP = 0.2;

/** 一枚絵の物の名（時間で動く絵。画面の比べの道具が文とボタンだけを比べる時に除く） */
export const TITLE_ART_NAME = 'title-art';

/** 任務の種類の語（missions_seed の type ごと） */
export const TITLE_TYPE_JA: Readonly<Record<string, string>> = {
  escort_vip: '護衛',
  intercept_destroyer: '雷撃',
  barge_hunt: '大発狩り',
  recon_and_attack: '偵察',
  rescue: '救助',
  escort_convoy: '護衛',
  patrol_and_evade: '哨戒',
  evacuate_under_air_raid: '退避',
  attack_and_survive: '雷撃',
};
/** 「任務 3 / 7 ・ 雷撃 ・ 1943年8月1日」 */
export function titleMetaJa(no: number, total: number, type: string, date: string): string {
  return `任務 ${no} / ${total} ・ ${TITLE_TYPE_JA[type] ?? type} ・ ${date}`;
}
export const TITLE_COND_LABEL_JA = '達成の条件';
