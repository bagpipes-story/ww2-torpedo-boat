// 暴風の絵のテクスチャ（v0.13.4。画素の式は assets/storm-*-shape・定数は config/storm-art-config）: 9 枚を 1 回だけ canvas に描く。外のファイルなし（コードで描く絵＝CLAUDE.md §2 アート）。
// 重さ（§7）: 全部で 0.25〜0.4 秒かかる＝出撃前の説明（Briefing）の間に、礁の絵の後で 1 コマ 1 切れずつ作る（prepareStorm → stepStormPrep）。急いで出撃した時・?debug の直行は任務の開始に残りを作る（ensureStormTextures）。
// 切れ目は行の数で決まる（時計で決めない）＝どの端末でも同じ画素。絵は任務に依らない＝us_01 と us_02・やり直しで使い回し、暴風の無い任務の支度で捨てる。
import type Phaser from 'phaser';
import { ART_SEED_STORM, ART_SEED_STORM_SEA, STORM_CAP_TEX, STORM_CLOUD_H, STORM_CLOUD_W, STORM_FRONT_H, STORM_FRONT_W, STORM_RAIN_TEX, STORM_REAR_H, STORM_SEA_H, STORM_SEA_W, STORM_SLAM_TEX } from '../config/storm-art-config';
import { SeededRng } from '../core/rng';
import { stormCloudPixels } from './storm-cloud-shape';
import { stormFrontPixels, stormRearPixels } from './storm-edge-shape';
import type { Steps } from './storm-noise';
import { stormSeaPixels } from './storm-sea-shape';
import { stormCapPixels, stormLeePixels, stormRainPixels, stormRampPixels, stormSlamPixels, type Pixels } from './storm-spray-shape';

export const STORM_TEX = {
  sea: 'tex-storm-sea', front: 'tex-storm-front', rear: 'tex-storm-rear', cloud: 'tex-storm-cloud',
  cap: 'tex-storm-cap', slam: 'tex-storm-slam', rain: 'tex-rain-streak', ramp: 'tex-storm-ramp', lee: 'tex-storm-lee',
} as const;

function put(scene: Phaser.Scene, key: string, p: Pixels, frameW = 0): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, p.w, p.h);
  if (!tex) return;
  const img = tex.context.createImageData(p.w, p.h);
  img.data.set(p.px);
  tex.context.putImageData(img, 0, 0);
  if (frameW > 0) for (let f = 0; f * frameW < p.w; f++) tex.add(`p${f}`, 0, f * frameW, 0, frameW, p.h);
  tex.refresh();
}

/** 全部の絵を順に作る仕事（1 回の next ＝ 1 切れ） */
function* job(scene: Phaser.Scene): Steps<void> {
  const sized = (w: number, h: number, px: Uint8ClampedArray): Pixels => ({ w, h, px });
  put(scene, STORM_TEX.sea, sized(STORM_SEA_W, STORM_SEA_H, yield* stormSeaPixels(new SeededRng(ART_SEED_STORM_SEA))));
  yield;
  put(scene, STORM_TEX.cloud, sized(STORM_CLOUD_W, STORM_CLOUD_H, yield* stormCloudPixels(new SeededRng(ART_SEED_STORM + 1))));
  yield;
  put(scene, STORM_TEX.front, sized(STORM_FRONT_W, STORM_FRONT_H, yield* stormFrontPixels(new SeededRng(ART_SEED_STORM + 2))));
  yield;
  put(scene, STORM_TEX.rear, sized(STORM_FRONT_W, STORM_REAR_H, yield* stormRearPixels(new SeededRng(ART_SEED_STORM + 3))));
  yield;
  put(scene, STORM_TEX.slam, yield* stormSlamPixels(new SeededRng(ART_SEED_STORM + 4)), STORM_SLAM_TEX[0]);
  yield;
  put(scene, STORM_TEX.cap, yield* stormCapPixels(new SeededRng(ART_SEED_STORM + 5)), STORM_CAP_TEX[0]);
  put(scene, STORM_TEX.rain, stormRainPixels(new SeededRng(ART_SEED_STORM + 6)), STORM_RAIN_TEX[0]);
  put(scene, STORM_TEX.ramp, stormRampPixels());
  put(scene, STORM_TEX.lee, stormLeePixels()); // 最後の鍵＝これがあれば全部ある
}

let pending: Steps<void> | null = null;

/** 任務に暴風があれば絵を作る仕事を始め（作りかけは続きから）、無ければ絵と仕事を捨てる */
export function prepareStorm(scene: Phaser.Scene, hasStorm: boolean): void {
  if (!hasStorm) {
    pending = null;
    for (const k of Object.values(STORM_TEX)) if (scene.textures.exists(k)) scene.textures.remove(k);
    return;
  }
  if (pending === null && !scene.textures.exists(STORM_TEX.lee)) pending = job(scene);
}

/** 1 切れぶん進める（Briefing の update。礁の絵が終わってから）。仕事が無ければ何もしない */
export function stepStormPrep(): boolean {
  if (pending === null) return false;
  if (pending.next().done) pending = null;
  return true;
}

/** 任務の開始: 残りを全部作る */
export function ensureStormTextures(scene: Phaser.Scene): void {
  prepareStorm(scene, true);
  while (pending !== null) stepStormPrep();
}
