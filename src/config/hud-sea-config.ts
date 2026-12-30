// 戦闘の画面の「海の側」の寸法（v0.13.20。論理 px・高さ 720）: 避ける物（左上の札・一時停止の塊・舵輪・右の盤）、自艇のそばの命令の板、上の 1 行、命中の印、端の印の通り道。何も import しない＝tests が node で読む。
export const SEA_H = 720;
/** 左上の札（右端は札が渡す。3 つ目の列がある時は 440 まで）・一時停止と 4 つの丸・舵輪・魚雷の弧・機銃・技能の列 */
export const KEEP = {
  card: { x1: 440, y1: 149 },
  pause: { x: 56, y: 297, r: 108 },
  dial: { x: 174, y: 546, r: 138 },
  tubes: { dx: 88, y: 560, r: 84 },
  gun: { dx: 232, y: 589, r: 72 },
  column: { dx: 122, half: 50 },
  /** 左下のビルド番号 */
  build: { x1: 330 },
} as const;

/** 命令の板: 自艇から板の近い辺まで・板の余白・高さ（1 段・2 段）・大きい字と小さい字・小さい 1 段の行の y */
export const PLATE = { gap: 64, gapTurn: 116, padX: 20, h1: 52, h2: 76, actPx: 31, whyPx: 20, actY: 25, whyY: 57, maxW: 540 } as const;
/** 自艇がこれより上にいる時は板を下に（戻る時は少し余分に下がってから） */
export const PLATE_FLIP_Y = { down: 235, up: 290 } as const;
/** カメラは艇首の先を写す＝自艇は画面の真ん中から、艇首と反対の側へこの px の所に来る（ふだんの引き） */
export const BOAT_SWING = 240;
/** 夜の水上機の「減速！」が板になる機までの距離 m（遠い間は上の 1 行。ui/mission-desk） */
export const PLANE_ORDER_M = 3000;
/** 板が場所を替える間は最低この秒 */
export const PLATE_FLIP_S = 1;

/** 上の行: ［任務］の行の上端・その下の行・字・行の間・左右の限り（札の右・技能の列の左） */
export const TOP_LINE = { y: 22, y2: 51, px: 20, rowPx: 27, left: 18, right: 146 } as const;

/** 端の印: 真ん中から上・下（数字つき）・下（数字なし）・左右 */
export const PIN = { up: 28, down: 40, downBare: 27, half: 27 } as const;
/** 印の通り道（真ん中の点）: 画面の縁から・印を縁に沿ってずらす限り px・本当の向きからの限り（度）・内へ下げる段・上の縁だけの深い段（［任務］の行の下で知らせの横・その 1 行の下・2 段の下をくぐる。帰る段に 1.28 倍になる帰投の印も入る深さ） */
export const RIM = { top: 34, side: 34, bottom: 652, step: 8, slidePx: 176, maxDeg: 68, dips: [0, 22, 40], textDips: [56, 96, 124] } as const;

/** 命中の印: 爆発の点から字の真ん中まで（命中・撃沈＝名の行まで含めて沈んでいく船体の上に出す。長い船は upMax まで）・押す物から離す（gunTop より下がる時は右の限りを機銃の左 rightLow に）・両脇の細い線の右の限り lineRight（消火の盤の「火災！」の札の左） */
export const STAMP = { up: 104, upSunk: 150, upMax: 230, left: 330, right: 170, top: 168, bottom: 560, gunTop: 470, rightLow: 314, lineRight: 250 } as const;
