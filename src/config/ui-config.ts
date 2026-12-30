// HUD・操作系の見た目の寸法（論理座標 GAME_WIDTH×720（幅は画面の縦横比で 1280〜1584。v0.5.1） の px）。ゲームの数値ではないので data/*.json には置かない。
import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN, RENDER_SCALE } from './game-config';
import { padsLeftX } from './hud-dial-config';
// 文の色と距離の刻みは hud-text-config（v0.6.1。DOM 無しで ui/hud-lines・ui/dawn-lines が読む）。速力段・見出し・3 行目の文字サイズも（v0.6.7。ui/result-body が読む）
export { HOME_COLOR_TEXT, HOME_MARKER_DISTANCE_STEP_M, HP_LOW_RATIO, HUD_COLOR_STRONG, HUD_COLOR_WARN, HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX, HUD_FONT_STEP_PX, PLANE_DISTANCE_STEP_M, SHALLOW_WARN_STEP_M } from './hud-text-config';

export const HUD_FONT = 'Menlo, Consolas, monospace';
export const HUD_COLOR = '#9fb3c8';
/** Result の通算の命中率の行の色（v0.5.0。値は v0.6.7 から result-text-config。ui/result-body が DOM 無しで読む） */
export { HUD_COLOR_KPI } from './result-text-config';

/** Text の style。resolution に RENDER_SCALE を渡し、カメラの DPR ズームでぼやけないようにする */
export function hudTextStyle(fontSizePx: number, color: string = HUD_COLOR): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontFamily: HUD_FONT, fontSize: `${fontSizePx}px`, color, resolution: RENDER_SCALE };
}
/** 海の上に直に出る字（端の印・艇と艦の名札・隊の番号）: 白い航跡や照らされた波の上でも読めるよう、まわりを暗く縁取る。縁の太さの分だけ余白を引く＝字の位置・幅・高さは縁の無い字と同じ */
export const MARK_STROKE_PX = 4;
export const MARK_STROKE_COLOR = 'rgba(5,10,22,0.88)';
export function hudMarkStyle(fontSizePx: number, color: string = HUD_COLOR): Phaser.Types.GameObjects.Text.TextStyle {
  return { ...hudTextStyle(fontSizePx, color), stroke: MARK_STROKE_COLOR, strokeThickness: MARK_STROKE_PX, padding: { x: -MARK_STROKE_PX / 2, y: -MARK_STROKE_PX / 2 } };
}

/** HUD の文字サイズと配置（論理 px） */
export const HUD_FONT_DEBUG_PX = 18;

/** バーチャルスティック（docs/02 §5: 左半分、タッチ開始点に出る） */
export const STICK_RADIUS = 110;
export const STICK_DEAD_ZONE = 0.12;
/** スティックの固定位置（左下。v0.3.1 実機の要望）。画面端から HUD_MARGIN＋この余白だけ内側に台座の中心を置く（親指が届く・端に触れても倒し切れる） */
export const STICK_FIXED_MARGIN = 40;
export const STICK_FIXED_CENTER_X = HUD_MARGIN + STICK_FIXED_MARGIN + STICK_RADIUS;
export const STICK_FIXED_CENTER_Y = GAME_HEIGHT - HUD_MARGIN - STICK_FIXED_MARGIN - STICK_RADIUS;
/** 台座のこの倍率の半径内に触れたら台座の中心が原点（固定スティックの直感）。外なら触れた点が原点 */
export const STICK_GRAB_RATIO = 1.3;

/** 僚艇（v0.4.4）: 自艇と同じ船形に掛ける色（薄い青）、下のラベル、被弾の表示 ms */
export const ESCORT_TINT = 0x9ad0ff;
export const ESCORT_TEXT_COLOR = '#9ad0ff';
export const ESCORT_LABEL = '僚艇';
export const ESCORT_LABEL_FONT_PX = 22;
/** ラベルを船体の下（南）に離す m */
export const ESCORT_LABEL_OFFSET_M = 18;
export const ESCORT_EVENT_SHOW_MS = 2500;

export const SPREAD_BUTTON_LABELS = ['狭', '中', '広'] as const;
/** Mission が始まってから魚雷ボタンが押下を受けない ms（v0.4.0）。Briefing の「出撃」（?debug 直行では Result の「もう一度」）の右側が魚雷ボタンと重なるので、2 度押しの 2 回目で出だしに 1 本撃たない。出だしの 0.6 秒に撃つ場面は無い */
export const TORPEDO_BUTTON_ARM_MS = 600;

/** 雷跡の点（見た目）。間隔 m、プール数、消えるまでの実時間秒、濃さ */
export const WAKE_DOT_SPACING_M = 25;
export const WAKE_DOT_POOL_SIZE = 240;
export const WAKE_DOT_LIFETIME_S = 25;
export const WAKE_DOT_ALPHA = 0.55;

/** カメラの先読み（m）。進行方向にこの分だけ視点をずらし、前方の視界を広げる（ズーム 0.75 では前方 ≈ 480+320 = 800 m、典型的な発射距離 800yd が見える） */
export const CAMERA_LOOK_AHEAD_M = 320;

/** 味方＝薄い青（docs/02 §7）。帰投地点の輪・帰投マーカー・燃料の目盛り */
export const HOME_COLOR = 0x8fc8ff;
/** 帰投地点の輪（世界単位 × RENDER_SCALE のテクスチャを半径へ拡縮）。線幅・内側の塗り・濃さ・点滅 */
export const RETURN_RING_TEX_RADIUS_UNITS = 128;
export const RETURN_RING_LINE_WIDTH = 4;
export const RETURN_RING_FILL_ALPHA = 0.08;
export const RETURN_RING_ALPHA = 0.7;
export const RETURN_RING_PULSE_ALPHA = 0.3;
export const RETURN_RING_PULSE_MS = 600;
export const HOME_LABEL_FONT_PX = 28;
/** 浅瀬（docs/02 §6.8）の名のラベル（絵は v0.13.2 から config/shoal-art-config）。警告の距離の刻み m */
export const SHALLOW_LABEL_ALPHA = 0.9;
export const SHALLOW_LABEL_FONT_PX = 26;
export const SHALLOW_TEXT_COLOR = '#c8b078';

export const TARGET_MARKER_SIZE = 18;
export const TARGET_MARKER_DISTANCE_STEP_M = 50;
export const TARGET_MARKER_COLOR = 0xe08a8a;
export const HUD_FONT_MARKER_PX = 18;

/** Result が押しを受け付けるまでの待ち ms（置き方は result-layout-config）。v0.13.6 で 400 → 700: 「もう一度」は魚雷のボタンの所にあり、沈んだ直後の指はまだ魚雷を押している。ボタンはこの時までに現れ終わる */
export const RESULT_INPUT_DELAY_MS = 700;

/** 沈没演出: 縮小率と傾き（度） */
export const SINK_SCALE_TO = 0.6;
export const SINK_TILT_DEG = 18;
/** 見越し点マーカー（docs/02 §6.3。v0.5.1 までは ?debug だけ、v0.5.2 から任務を 3 回終えると解放。?debug では常に） */
export const LEAD_MARKER_ALPHA = 0.8;
/** 到達秒数（v0.5.2。aim_assist の lead_marker_time。任務を 6 回終えると解放）: マーカーの上に「N 秒」。世界座標の px（既定ズーム 0.75 で約 20 px） */
export const LEAD_MARKER_TIME_PX = 26;
export const LEAD_MARKER_TIME_DY = 36;
export const LEAD_MARKER_TIME_COLOR = '#ffe066';

/** デバッグ時（?debug）だけ出す距離の円: テクスチャの半径（世界単位。表示時に必要な半径へ拡縮する）、線幅、色、濃さ */
export const DEBUG_RING_RADIUS_UNITS = 500;
export const DEBUG_RING_LINE_WIDTH = 3;
export const DEBUG_RING_TINT_DETECT = 0xff8a7a;
export const DEBUG_RING_TINT_VIS = 0x9fd0ff;
export const DEBUG_RING_ALPHA = 0.5;

/** 反撃の見た目（v0.2.1）。探照灯は長さ 1 単位のテクスチャを射程へ拡大、星弾は半径 1 単位の円を照明半径へ拡大 */
export const SEARCHLIGHT_TEX_LENGTH_UNITS = 256;
export const SEARCHLIGHT_COLOR = 0xfff2c0;
export const SEARCHLIGHT_ALPHA = 0.2;
/** 煙幕に遮られている間の探照灯の濃さ（SEARCHLIGHT_ALPHA に掛ける。向いてはいるが届いていないことを見せる） */
export const SEARCHLIGHT_BLOCKED_ALPHA_FACTOR = 0.4;
export const STARSHELL_TEX_RADIUS_UNITS = 128;
export const STARSHELL_COLOR = 0xfff0b0;
export const STARSHELL_ALPHA = 0.14;
/** 砲弾（主砲: 点、機銃: 曳光弾の短い線）の寸法（世界単位）と色 */
export const SHELL_DOT_UNITS = 5;
export const TRACER_WIDTH_UNITS = 2.5;
export const TRACER_LENGTH_UNITS = 18;
export const SHELL_COLOR = 0xfff6d0;
export const TRACER_COLOR = 0xffb060;
/** 砲弾プール、着弾の水柱（リング）のプールと寿命・大きさ、砲口の閃光 */
export const SHELL_POOL_SIZE = 48;
export const SPLASH_POOL_SIZE = 32;
export const SPLASH_LIFETIME_S = 0.7;
export const SPLASH_SCALE_MISS = 0.45;
export const MUZZLE_FLASH_LIFETIME_S = 0.15;
export const MUZZLE_FLASH_SCALE = 0.6;
export const MUZZLE_FLASH_TINT = 0xfff0a0;
/** 被弾時のカメラ揺れ（命中演出より弱く）。最大 HP に対してこの比率未満のダメージは小さな（灰色の）爆発で描く */
export const BOAT_HIT_SHAKE_INTENSITY = 0.002;
export const SMALL_HIT_DAMAGE_RATIO = 0.1;

/** ピンチズームが数える指の右端（v0.6.8: 右下の兵装の左端（機銃の円の左 W − 288）− 16 = W − 304。これより右と、ボタンの上で始まった指はズームに使わない） */
export const PINCH_BUTTON_COLUMN_X = padsLeftX(GAME_WIDTH) - 16;
/** ピンチの基準距離の下限（論理 px）。指が重なって距離がほぼ 0 になったときに倍率が跳ねないように */
export const PINCH_MIN_DIST_PX = 40;
/** 味方機のプレースホルダー（上から見た十字。世界単位。味方＝薄い青）: 全長・翼幅・胴の幅・尾翼の幅 */
export const AIRCRAFT_LENGTH_UNITS = 48;
export const AIRCRAFT_SPAN_UNITS = 60;
export const AIRCRAFT_BODY_UNITS = 7;
export const AIRCRAFT_TAIL_SPAN_UNITS = 22;
/** 識別の信号弾（星弾のテクスチャを流用）: 色、半径 m の始まり→終わり、寿命 実秒 */
export const FLARE_TINT = 0x8cff8c;
export const FLARE_RADIUS_FROM_M = 10;
export const FLARE_RADIUS_TO_M = 40;
export const FLARE_LIFETIME_S = 1.2;
/** 掃射の着弾（水柱のプールを流用）: 間隔 実秒、機首のこの先に置く m、真上を過ぎてから続ける秒 */
export const STRAFE_SPLASH_INTERVAL_S = 0.06;
export const STRAFE_SPLASH_LEAD_M = 50;
export const STRAFE_SPLASH_TAIL_S = 0.15;
/** 敵の水上機（docs/02 §6.8、v0.4.1）: 照明弾の色（星弾のテクスチャを流用。艦の星弾・識別の緑と区別）、爆弾の点（爆発の輪を流用）の色と落下中の拡大、敵機の画面外マーカー */
export const SEAPLANE_FLARE_TINT = 0xffc070;
export const BOMB_TINT = 0xc0c0c0;
export const BOMB_SCALE_FROM = 0.6;
export const BOMB_SCALE_TO = 1.4;
/** 暴風の帯（docs/02 §6.8、v0.3.4）: 帯と前線（南の縁）は HP バーの塗りを伸ばして tint、ラベル、雨筋（世界単位。画面内を流れる）、艇の横揺れ、叩きつけの水しぶきの位置と揺れ、HUD の距離の刻み */
export const STORM_LABEL_FONT_PX = 32;
export const STORM_ROLL_DEG = 5;
export const STORM_ROLL_HZ = 0.7;
/** 横揺れの振幅を寄せる割合（1 フレームあたり。帯の出入りで ±5° に跳ねず約 0.3 秒でなめらかに） */
export const STORM_ROLL_LERP = 0.12;
export const STORM_SLAM_BOW_M = 20;
export const STORM_SLAM_SIDE_M = 8;
export const STORM_SLAM_SHAKE_MS = 120;
export const STORM_SLAM_SHAKE_INTENSITY = 0.0012;
export const STORM_WARN_STEP_M = 50;
export const STORM_AHEAD_STEP_M = 100;
/** 煙幕の煙（見た目）: テクスチャ半径（世界単位。表示時に puff_radius_m へ拡縮）、色、濃さ、プール数（core と同じ） */
export const SMOKE_PUFF_TEX_RADIUS_UNITS = 64;
export const SMOKE_PUFF_COLOR = 0x9aa4b0;
export const SMOKE_PUFF_ALPHA = 0.55;
export const SMOKE_POOL_SIZE = 32;
/** 見張りズーム: 1 フレームあたりの補間係数（dt では割らない。カメラ追従と同じ扱い） */
export const ZOOM_LERP = 0.12;

/** 演出の時間（ms）。爆発リング、沈没、任務終了から Result までの間 */
export const EXPLOSION_DURATION_MS = 600;
export const SINK_DURATION_MS = 2000;
export const MISSION_END_DELAY_MS = 1500;
/** 命中時のカメラ揺れ（ms, 強さ） */
export const HIT_SHAKE_MS = 200;
export const HIT_SHAKE_INTENSITY = 0.004;

export const RUDDER_BAR_FULL_DEG = 45;

/** 海のグリッド（世界単位 m）。起動時に Graphics へ 1 回だけ線を記録する（TileSprite は表示サイズ分の canvas を作るため海域全体には使えない） */
export const SEA_GRID_CELL_M = 100;
export const SEA_GRID_LINE_WIDTH = 2;
export const SEA_GRID_COLOR = 0x1a2540;
/** 海域境界線 */
export const SEA_BORDER_WIDTH = 6;
export const SEA_BORDER_COLOR = 0x3a4a6a;
