// 任務の一枚絵の形（v0.13.3。Title の選択画面）。何も import しない。場面の中身は title-poster-config、描き方は assets/poster-*。

/** 空と海と陸の色の組 */
export interface PosterPalette {
  skyTop: number;
  skyMid: number;
  skyLow: number;
  stars: number;
  cloudLit: number;
  cloudDark: number;
  land: number;
  landLit: number;
  haze: number;
  hazeA: number;
  seaFar: number;
  seaMid: number;
  seaNear: number;
  seaGlint: number;
  seaDark: number;
  /** 艦影の色と縁の光 */
  hull: number;
  rim: number;
  /** 昼の絵（札を明るくしない） */
  day?: boolean;
}

/** 海に照り返す灯り（x の下に光の筋。reach は届く深さ 0〜1） */
export interface PosterLight {
  x: number;
  c: number;
  a: number;
  w: number;
  reach?: number;
}

export interface PosterRidge {
  x0: number;
  x1: number;
  h: number;
  far: number;
  seed: number;
  steep?: boolean;
  /** 円錐の火山島 */
  cone?: boolean;
  trees?: boolean;
}

export type PosterShipKind = 'dd_jp' | 'dd_us' | 'bb_fuso' | 'ca_mogami' | 'transport' | 'daihatsu' | 'pt' | 'higgins' | 'jp_mtb' | 'wreck' | 'sboat' | 'sc';

/** 艦影（x は船体の中央・y は喫水線・len は長さ px・dir 1 = 艦首が右）。far は霞み・tilt は艦首上げの角（rad） */
export interface PosterShip {
  kind: PosterShipKind;
  x: number;
  y: number;
  len: number;
  dir: 1 | -1;
  far?: number;
  tilt?: number;
  /** 波（0 = 止まっている・1 = 全速） */
  wake?: number;
  /** 航跡をこの x までに薄く消す（v0.13.6。Result の艇の様子の字の下に白い筋を残さない。省けば消さない） */
  wakeFade?: number;
  /** 乗員の影と、その後ろの銃を描かない（Result の沈む艇） */
  empty?: boolean;
}

export interface PosterBeam {
  x: number;
  y: number;
  /** 向き（rad。0 = 右・π = 左・正は下向き）と長さと先の半分の幅 */
  ang: number;
  len: number;
  half: number;
  a: number;
  /** 揺れの幅（rad）と周期（秒） */
  amp: number;
  period: number;
}

export type PosterFx =
  | { t: 'fire'; x: number; y: number; s: number }
  | { t: 'flash'; x: number; y: number; s: number }
  | { t: 'smoke'; x: number; y: number; s: number; lean: number; warm?: number }
  | { t: 'column'; x: number; y: number; h: number; warm?: number }
  | { t: 'flare'; x: number; y: number; s: number }
  | { t: 'tracer'; x0: number; y0: number; x1: number; y1: number; sag: number; n: number; c: number }
  | { t: 'plane'; x: number; y: number; s: number; kind: 'carrier' | 'boat'; rot: number }
  | { t: 'torpedo'; x0: number; y0: number; x1: number; y1: number }
  | { t: 'heads'; x: number; y: number; w: number; n: number; seed: number }
  | { t: 'cave'; x: number; y: number; w: number; h: number }
  | { t: 'blast'; x: number; y: number; s: number };

export interface PosterSpec {
  palette: string;
  seed: number;
  /** 水平線の y */
  horizon: number;
  clouds: number;
  moon?: { x: number; y: number; r: number; lit: number; tilt: number };
  ridges: readonly PosterRidge[];
  lights: readonly PosterLight[];
  /** 奥の艦（描く順） */
  ships: readonly PosterShip[];
  beams: readonly PosterBeam[];
  fx: readonly PosterFx[];
  /** 手前の自艇（ほかの艇も） */
  boats: readonly PosterShip[];
}

/** 描く先（Canvas 2D のうち使う物だけ。DOM の型を引かない＝tests の node の型検査でも読める） */
export interface PosterGradient {
  addColorStop(t: number, color: string): void;
}
export interface PosterCtx {
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineCap: string;
  globalCompositeOperation: string;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  rotate(a: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  bezierCurveTo(a: number, b: number, c: number, d: number, x: number, y: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean): void;
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw?: boolean): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): PosterGradient;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): PosterGradient;
}
