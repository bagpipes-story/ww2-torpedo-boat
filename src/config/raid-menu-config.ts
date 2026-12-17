// 殴り込みモード（v0.10.1 S1b）の編成の画面（scenes/raid-menu-scene）と Title の入口の置き方と語。論理 px（高さ 720・幅 1280〜1584＝幅は引数で受ける）。
// ゲームの強さの値ではない（data/raid.json と別）。何も import しない（menu-config・game-config は DOM を読む＝tests が node で読めるように。store-layout-config と同じ考え）。

export interface RaidMenuRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** 画面の縁の余白（game-config の HUD_MARGIN と同じ 24）と、左の字の始まり（ストアの題と同じ 64） */
export const RAID_MENU_MARGIN = 24;
const LEFT = 64;
const SCREEN_H = 720;

/**
 * Title の入口（13 任務の達成か ?debug&raidopen の端末だけ。閉じている端末には何も出さない＝Title は今と同じ）: 左上の「ストア」（x 24〜224・y 20〜100）の右に同じ 200 × 80・間 12
 * （右上の「曲」「音」と左右対称。題は「殴り込み」、2 行目は届いた面）
 */
export const TITLE_RAID_RECT: RaidMenuRect = { x: RAID_MENU_MARGIN + 200 + 12, y: 20, w: 200, h: 80 };
/** ストアのボタンが無い時（?debug&raidopen だけの試し）はストアの場所（x 24）へ＝左上に空きを作らない */
export const TITLE_RAID_RECT_ALONE: RaidMenuRect = { ...TITLE_RAID_RECT, x: RAID_MENU_MARGIN };
export const TITLE_RAID_JA = '殴り込み';
export const TITLE_RAID_PX = 26;
export const TITLE_RAID_SUB_PX = 18;

/** 題（ストアの題と同じ 40 px・x 64）とその下の一言（右上の「← タイトルへ」にかからない長さ） */
export const RAID_MENU_TITLE_X = LEFT;
export const RAID_MENU_TITLE_Y = 48;
export const RAID_MENU_TITLE_PX = 40;
export const RAID_MENU_TITLE_JA = '殴り込み — 編成';
export const RAID_MENU_LEAD_Y = 100;
export const RAID_MENU_LEAD_PX = 18;
export const RAID_MENU_LEAD_JA = '敵艦隊の旗艦（戦艦か重巡）を沈めれば勝ち。勝つと次の面が開く';

/** 右上の「← タイトルへ」（ストアの「← 任務一覧」と同じ 240 × 96・上端 24） */
export const RAID_MENU_BACK_JA = '← タイトルへ';
export const RAID_MENU_BACK_PX = 24;
export function raidMenuBackRect(width: number): RaidMenuRect {
  return { x: width - RAID_MENU_MARGIN - 240, y: RAID_MENU_MARGIN, w: 240, h: 96 };
}

/** 右下の「出撃」（ストアの主ボタン・Briefing の出撃と同じ 320 × 112） */
export const RAID_MENU_SORTIE_JA = '出撃';
export const RAID_MENU_SORTIE_PX = 32;
export function raidMenuSortieRect(width: number): RaidMenuRect {
  return { x: width - RAID_MENU_MARGIN - 320, y: SCREEN_H - RAID_MENU_MARGIN - 112, w: 320, h: 112 };
}

/**
 * v0.10.2: 右下の「出撃」の左 16 に「味方を足す」（ストアが開いている端末だけ。押すとストアの「殴り込みの味方」のタブで開き、右上は「← 編成」）。2 行目は財布「所持 N 点」
 */
export const RAID_MENU_STORE_JA = '味方を足す';
export const RAID_MENU_STORE_PX = 28;
export const RAID_MENU_STORE_SUB_PX = 18;
export const RAID_MENU_STORE_W = 280;
export const RAID_MENU_STORE_GAP = 16;
export function raidMenuStoreRect(width: number): RaidMenuRect {
  const s = raidMenuSortieRect(width);
  return { x: s.x - RAID_MENU_STORE_GAP - RAID_MENU_STORE_W, y: s.y, w: RAID_MENU_STORE_W, h: s.h };
}

/** 左右の矢印（◀ ▶）の文字 px と、値の札の中の余白（MenuButton の MENU_PAD_X と同じ 24） */
export const RAID_MENU_ARROW_PREV_JA = '◀';
export const RAID_MENU_ARROW_NEXT_JA = '▶';
export const RAID_MENU_ARROW_PX = 30;
export const RAID_MENU_CARD_PAD_X = 24;
/** 札とボタンの間・節の見出しの字（18 px）とその下の段の間 */
const GAP = 12;
export const RAID_MENU_LABEL_PX = 18;

/**
 * 面の段（上端 140・高さ 96）: ◀（96 × 96）・札（面の名・敵の顔ぶれ・右に勝ったか）・▶。札の題 30 px・2 行目 18 px・右 22 px。届いた面の内だけ回る
 */
export const RAID_MENU_STAGE_Y = 140;
export const RAID_MENU_STAGE_H = 96;
export const RAID_MENU_STAGE_TITLE_PX = 30;
export const RAID_MENU_STAGE_SUB_PX = 18;
export const RAID_MENU_STAGE_STATE_PX = 22;
export function raidMenuStageRects(width: number): { readonly prev: RaidMenuRect; readonly card: RaidMenuRect; readonly next: RaidMenuRect } {
  const h = RAID_MENU_STAGE_H;
  const y = RAID_MENU_STAGE_Y;
  const right = width - LEFT;
  return {
    prev: { x: LEFT, y, w: h, h },
    card: { x: LEFT + h + GAP, y, w: right - LEFT - 2 * (h + GAP), h },
    next: { x: right - h, y, w: h, h },
  };
}

/**
 * 全体方針の段: 見出し（y 252）・5 つのボタン（上端 280・高さ 80・間 16。左右は面の段と同じ）・選んだ方針の説明（y 372・20 px・2 行まで）
 */
export const RAID_MENU_DOCTRINE_LABEL_Y = 252;
export const RAID_MENU_DOCTRINE_LABEL_JA = '全体方針（出撃の後も一時停止の画面で替えられる）';
export const RAID_MENU_DOCTRINE_Y = 280;
export const RAID_MENU_DOCTRINE_H = 80;
export const RAID_MENU_DOCTRINE_GAP = 16;
export const RAID_MENU_DOCTRINE_PX = 24;
export const RAID_MENU_DOCTRINE_DESC_Y = 372;
export const RAID_MENU_DOCTRINE_DESC_PX = 20;
export function raidMenuDoctrineRect(i: number, n: number, width: number): RaidMenuRect {
  const w = (width - 2 * LEFT - (n - 1) * RAID_MENU_DOCTRINE_GAP) / n;
  return { x: LEFT + i * (w + RAID_MENU_DOCTRINE_GAP), y: RAID_MENU_DOCTRINE_Y, w, h: RAID_MENU_DOCTRINE_H };
}
/** 説明の折り返しの幅（左右は面の段と同じ） */
export function raidMenuDescWrap(width: number): number {
  return width - 2 * LEFT;
}

/**
 * 編成の段: 見出し（y 440。手持ちの数）・隊と駆逐艦の 2 組（上端 468・高さ 88）。1 組は ◀（80）・札（300）・▶（80）・間 12＝484、組の間 48（2 組で 1,016。左は 64＝右下の「出撃」の左端 936 にかからない）。
 * v0.10.2 の下の一言（y 584）は v0.10.3 でやめた（左下に「装備」を置く。「沈んでも失わない」はストアの品の説明にある）
 */
export const RAID_MENU_FORCE_LABEL_Y = 440;
export const RAID_MENU_FORCE_Y = 468;
export const RAID_MENU_FORCE_H = 88;
export const RAID_MENU_FORCE_ARROW_W = 80;
export const RAID_MENU_FORCE_CARD_W = 300;
export const RAID_MENU_FORCE_GROUP_GAP = 48;
export const RAID_MENU_FORCE_PX = 26;
/**
 * v0.10.3: 左下の「装備: デフォルト／カスタム」（ユーザーの決め U1「買った装備は…後の殴り込みで使える」・Briefing と同じ語）。ストアが開いていて、殴り込みで効く装着中の品
 * （config/raid-loadout）が 1 つ以上ある時だけ。「出撃」と同じ高さで左 64 から幅 420（効く品の短い名が 2 行目に並ぶ幅。v0.10.3 IP1 で 4 品 → 3 品。1280 で「味方を足す」の左端 640 まで 156 空く）。
 * 2 行目はカスタムなら効く品の短い名・デフォルトは下の語
 */
export const RAID_MENU_LOADOUT_W = 420;
export const RAID_MENU_LOADOUT_PX = 28;
export const RAID_MENU_LOADOUT_SUB_PX = 20;
export const RAID_MENU_LOADOUT_DEFAULT_SUB_JA = '初期の装備 ・ タップで切替';
/** カスタムの 2 行目の幅の上限（枠の幅 − MenuButton の左右の余白 32 × 2） */
export const RAID_MENU_LOADOUT_SUB_MAX_PX = RAID_MENU_LOADOUT_W - 64;
export function raidMenuLoadoutRect(width: number): RaidMenuRect {
  const s = raidMenuSortieRect(width);
  return { x: LEFT, y: s.y, w: RAID_MENU_LOADOUT_W, h: s.h };
}
export function raidMenuForceRects(group: number): { readonly prev: RaidMenuRect; readonly card: RaidMenuRect; readonly next: RaidMenuRect } {
  const aw = RAID_MENU_FORCE_ARROW_W;
  const cw = RAID_MENU_FORCE_CARD_W;
  const gw = 2 * aw + cw + 2 * GAP;
  const x0 = LEFT + group * (gw + RAID_MENU_FORCE_GROUP_GAP);
  const y = RAID_MENU_FORCE_Y;
  const h = RAID_MENU_FORCE_H;
  return { prev: { x: x0, y, w: aw, h }, card: { x: x0 + aw + GAP, y, w: cw, h }, next: { x: x0 + aw + GAP + cw + GAP, y, w: aw, h } };
}

/**
 * v0.13.1 S1（ユーザーの要望「4隻を1隻ずつスロットで管理するようにしてください」）: 駆逐艦の数（◀ ▶）の代わりに、ドックごとの入り切り（編成の段の右の組と同じ所＝幅 484 を
 * ドックの数で分ける・間 12）。題は艦の級（配備していなければ「未配備」で押せない）・2 行目は「ドック N」・選んだドックは枠が太く白い
 */
export const RAID_MENU_DOCK_GAP = 12;
export const RAID_MENU_DOCK_PX = 24;
export const RAID_MENU_DOCK_SUB_PX = 18;
/** 入り切りの左右の余白（英語を縮める幅。字は中央揃え） */
export const RAID_MENU_DOCK_PAD_X = 8;
export const RAID_MENU_DOCK_SUB_JA = (n: number): string => `ドック ${n}`;
export function raidMenuDockRect(k: number, docks: number): RaidMenuRect {
  const g = raidMenuForceRects(1);
  const x0 = g.prev.x;
  const x1 = g.next.x + g.next.w;
  const w = (x1 - x0 - (docks - 1) * RAID_MENU_DOCK_GAP) / docks;
  return { x: x0 + k * (w + RAID_MENU_DOCK_GAP), y: g.card.y, w, h: g.card.h };
}
/** 入り切りの題の大きさの下限（px） */
export const RAID_MENU_DOCK_MIN_PX = 16;
/**
 * v0.13.1 IP1（ユーザーの S2 の実機の感想「編成画面で水上機母艦のドッグ内の文字が見切れてます」）: 題が入り切りの内（幅 − 左右の余白）に収まる大きさ（RAID_MENU_DOCK_PX まで・
 * 下限 RAID_MENU_DOCK_MIN_PX）。字の幅は等幅の見積もり（全角 1 字＝px・半角＝0.602 px）＝「駆逐艦」「未配備」「戦艦」は今の 24 px のまま・「水上機母艦」だけ縮む
 */
export function raidMenuDockTitlePx(title: string, k: number, docks: number): number {
  let units = 0;
  for (const ch of title) units += ch.charCodeAt(0) < 0x2000 ? 0.602 : 1;
  const inner = raidMenuDockRect(k, docks).w - 2 * RAID_MENU_DOCK_PAD_X;
  return Math.max(RAID_MENU_DOCK_MIN_PX, Math.min(RAID_MENU_DOCK_PX, Math.floor(inner / Math.max(units, 1))));
}
