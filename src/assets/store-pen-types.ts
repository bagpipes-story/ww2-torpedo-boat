// ストアの絵のペン（store-pen）の型（v0.13.7）。型だけ＝何も動かない。
import type { PosterCtx, PosterGradient } from '../config/title-poster-types';

/** 描く先と塗る物（DOM の型を引かない＝tests の node の型検査でも読める。本物の CanvasRenderingContext2D が当てはまる） */
export interface PenCtx extends PosterCtx {
  readonly canvas: { width: number; height: number };
  globalAlpha: number;
  lineJoin: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  getTransform(): { a: number; b: number };
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  quadraticCurveTo(a: number, b: number, x: number, y: number): void;
  setLineDash(d: number[]): void;
  fillText(s: string, x: number, y: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  drawImage(im: unknown, ...at: number[]): void;
}
export type PenFill = string | PosterGradient;
/** [x, y] か、lathe の [軸の位置, 半径] */
export type Pt = readonly [number, number];
/** 丸い物の上から下への色（[0〜1, 色]） */
export type Material = readonly Pt[];

/** 下書きの Canvas */
export interface PenCanvas {
  width: number;
  height: number;
  getContext(kind: '2d'): PenCtx | null;
}
