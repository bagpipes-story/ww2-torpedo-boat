// 礁と浅瀬の絵のテクスチャ（v0.13.2。画素の式は assets/shoal-shape・定数は config/shoal-art-config）: 浅瀬ごとに底と寄せ波の 2 枚を 1 回だけ canvas に描く。外のファイルなし（コードで描く絵＝CLAUDE.md §2 アート）。
// 重さ（§7）: 1 つの任務で 0.1〜0.4 秒かかる＝出撃の 1 コマで作ると止まって見える。出撃前の説明（Briefing）の間に 1 コマ SHOAL_PREP_ROWS 行ずつ作り（prepareShoals → stepShoalPrep）、
// 任務の開始（ensureShoalTextures）は残りだけを作る（急いで出撃した時・?debug の直行）。やり直しは描き直さない。別の任務の絵は捨てる（大きい絵を溜めない）。
import type Phaser from 'phaser';
import { ART_SEED_SHOAL, SHOAL_ART_PX_PER_M, SHOAL_PREP_ROWS, type ShoalKind } from '../config/shoal-art-config';
import type { ShallowRect } from '../core/shallows';
import { paintCanvas } from './sea-art';
import { shoalJob, shoalPlanOf, type ShoalJob } from './shoal-shape';

const KEY_PREFIX = 'tex-shoal-';

/** 浅瀬を読む任務の値（PrototypeMission が満たす） */
export interface ShoalSource {
  readonly shallows: readonly ShallowRect[];
  readonly coast: unknown;
  readonly bounds: { readonly width: number; readonly height: number };
}

/** 置く絵 1 枚（世界の m の左上）と、並べる数 */
export interface ShoalPlacement {
  readonly kind: ShoalKind;
  readonly bedKey: string;
  readonly foamKey: string;
  readonly x: number;
  readonly y: number;
  /** x に並べる数と間隔 m（海域の幅いっぱいの浅瀬。ほかは 1） */
  readonly copies: number;
  readonly stepM: number;
}

/** 作りかけの絵（鍵 → 仕事）。1 つの任務の分だけ持つ */
const pending = new Map<string, { readonly place: ShoalPlacement; readonly job: ShoalJob }>();

function put(scene: Phaser.Scene, key: string, w: number, h: number, data: Uint8ClampedArray): void {
  paintCanvas(scene, key, w, h, (ctx) => {
    const img = ctx.createImageData(w, h);
    img.data.set(data);
    ctx.putImageData(img, 0, 0);
  });
}

/** 仕事を進める。終われば 2 枚のテクスチャにして片付け、true */
function advance(scene: Phaser.Scene, key: string, rows: number): boolean {
  const q = pending.get(key)!;
  if (!q.job.step(rows)) return false;
  const px = q.job.pixels;
  put(scene, q.place.bedKey, px.w, px.h, px.bed);
  put(scene, q.place.foamKey, px.w, px.h, px.foam);
  pending.delete(key);
  return true;
}

/** 任務の浅瀬の置き場所を求め、まだ無い絵を作る仕事に入れる（作りかけは続きから）。ほかの任務の絵と仕事は捨てる */
export function prepareShoals(scene: Phaser.Scene, m: ShoalSource): ShoalPlacement[] {
  const hasCoast = m.coast !== null && m.coast !== undefined;
  const keep = new Set<string>();
  const out = m.shallows.map((r, i): ShoalPlacement => {
    const { plan, copies } = shoalPlanOf(r, m.bounds, hasCoast);
    const id = `${KEY_PREFIX}${plan.kind}-${i}-${plan.w}x${plan.h}-${plan.padL}.${plan.padR}.${plan.padT}.${plan.padB}`;
    const place: ShoalPlacement = { kind: plan.kind, bedKey: `${id}-bed`, foamKey: `${id}-foam`, x: r.x - plan.padL, y: r.y - plan.padT, copies, stepM: plan.w };
    keep.add(place.bedKey).add(place.foamKey);
    if (!(scene.textures.exists(place.bedKey) && scene.textures.exists(place.foamKey)) && !pending.has(place.bedKey)) {
      pending.set(place.bedKey, { place, job: shoalJob(plan, SHOAL_ART_PX_PER_M, ART_SEED_SHOAL + i) });
    }
    return place;
  });
  for (const key of pending.keys()) if (!keep.has(key)) pending.delete(key);
  for (const key of scene.textures.getTextureKeys()) if (key.startsWith(KEY_PREFIX) && !keep.has(key)) scene.textures.remove(key);
  return out;
}

/** 1 コマぶん進める（Briefing の update）。仕事が無ければ何もせず false */
export function stepShoalPrep(scene: Phaser.Scene): boolean {
  for (const key of pending.keys()) {
    advance(scene, key, SHOAL_PREP_ROWS);
    return true;
  }
  return false;
}

/** 任務の開始: 残りを全部作って置き場所を返す */
export function ensureShoalTextures(scene: Phaser.Scene, m: ShoalSource): ShoalPlacement[] {
  const out = prepareShoals(scene, m);
  for (const key of [...pending.keys()]) while (!advance(scene, key, 1 << 20)) { /* 支度 → 塊 → 残りの行 */ }
  return out;
}
