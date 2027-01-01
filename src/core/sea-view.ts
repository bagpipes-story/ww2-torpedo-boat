// 海の上の物が画面のどこに写っているか（v0.13.20）: 世界の場面（systems/sea-watch）が毎フレーム書き、HUD の場面が「命令の板・命中の印・端の印を物に重ねない」ために読む。
// 世界は読むだけ＝見た目だけ。敵は絵が出ている（目で見えている）船だけを入れる＝板のよけ方から見えない敵が分からない。Phaser 非依存・確保は作る時の 1 回。
export const SEA_ENEMY = 1;
/** 守る船・目的の物（僚艇・輸送船・生存者の群） */
export const SEA_FRIEND = 2;
/** 海の上の字（隠れ場所の名・4 名 …）: 端の印だけがよける */
export const SEA_LABEL = 3;
/** 沿岸砲（絵は陸の上にいつも出ている） */
export const SEA_BATTERY = 4;
/** 覚える箱の数の上限 */
const SEA_BOX_MAX = 48;

export interface SeaView {
  /** カメラの真ん中（世界の m）と、論理 px / m */
  camX: number; camY: number; zoom: number;
  /** 自艇の画面の点（論理 px） */
  boatX: number; boatY: number;
  /** 全景の間 */
  pano: boolean;
  /** 見越し点が出ているか・その画面の点 */
  leadOn: boolean; leadX: number; leadY: number;
  /** 見つかった瞬間の通し番号（自艇から赤い輪が広がる時。HUD が「発見された！」を出す合図） */
  spotSeq: number;
  /** 船と字の箱（論理 px。真ん中と半分の大きさ）と種類（SEA_*） */
  n: number;
  readonly kind: Uint8Array; readonly x: Float32Array; readonly y: Float32Array; readonly hw: Float32Array; readonly hh: Float32Array;
}
export const REGISTRY_KEY_SEA_VIEW = 'hudSeaView';

export function createSeaView(): SeaView {
  const f = (): Float32Array => new Float32Array(SEA_BOX_MAX);
  return { camX: 0, camY: 0, zoom: 1, boatX: 0, boatY: 0, pano: false, leadOn: false, leadX: 0, leadY: 0, spotSeq: 0, n: 0, kind: new Uint8Array(SEA_BOX_MAX), x: f(), y: f(), hw: f(), hh: f() };
}

/** 世界の点 → 画面の論理 px（W は論理幅。真ん中は (W/2, 360)） */
export const seaX = (v: SeaView, W: number, wx: number): number => W / 2 + (wx - v.camX) * v.zoom;
export const seaY = (v: SeaView, wy: number): number => 360 + (wy - v.camY) * v.zoom;

/** 箱を足す（いっぱいなら捨てる） */
export function pushSeaBox(v: SeaView, kind: number, x: number, y: number, hw: number, hh: number): void {
  if (v.n >= SEA_BOX_MAX) return;
  const i = v.n++;
  v.kind[i] = kind;
  v.x[i] = x;
  v.y[i] = y;
  v.hw[i] = hw;
  v.hh[i] = hh;
}

/** 長さ len・幅 beam・向き rad（絵の rotation のまま）の船体を囲む箱の半分の大きさ（横・縦） */
export const hullHalfW = (len: number, beam: number, rad: number): number => (Math.abs(Math.sin(rad)) * len + Math.abs(Math.cos(rad)) * beam) / 2;
export const hullHalfH = (len: number, beam: number, rad: number): number => (Math.abs(Math.cos(rad)) * len + Math.abs(Math.sin(rad)) * beam) / 2;

/** 箱 (x, y, hw, hh) と箱 i が重なる広さの、箱 i に対する割合 0〜1 */
export function seaCover(v: SeaView, i: number, x: number, y: number, hw: number, hh: number): number {
  const w = Math.min(x + hw, v.x[i]! + v.hw[i]!) - Math.max(x - hw, v.x[i]! - v.hw[i]!);
  const h = Math.min(y + hh, v.y[i]! + v.hh[i]!) - Math.max(y - hh, v.y[i]! - v.hh[i]!);
  if (w <= 0 || h <= 0) return 0;
  return Math.min(1, (w * h) / Math.max(1, 4 * v.hw[i]! * v.hh[i]!));
}
