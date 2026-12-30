// HUD の 1 枚の絵を Phaser に置く（v0.13.20）: ふだんは起動の後の画面の裏の列（assets/fx-art-queue）が少しずつ焼く（hudArtWork）。間に合わなければ・言語が替わっていれば、戦う画面の始めに残りを焼く（ensureHudAtlas）。
// 鍵は config/hud-atlas-config の HUD_ATLAS_KEY（TEXTURE_KEYS には入れない）。
import type Phaser from 'phaser';
import { HUD_ATLAS_KEY } from '../config/hud-atlas-config';
import { RENDER_SCALE } from '../config/game-config';
import { isEn } from '../i18n/lang';
import { hudAtlasWork, type HudAtlas } from './hud-atlas-build';

let atlas: HudAtlas | null = null;
let atlasEn = false;
let job: Generator<void, HudAtlas> | null = null;
let jobEn = false;
/** 焼いた時間の印（道具と Safari の記録が performance.getEntriesByName で読む） */
const MEASURE = 'hud-atlas';

/** 仕事を 1 つ進める（今の言語の絵ができていれば false） */
function step(): boolean {
  const en = isEn() ? true : false;
  if (atlas && atlasEn === en) return false;
  if (!job || jobEn !== en) {
    job = hudAtlasWork(RENDER_SCALE, en);
    jobEn = en;
  }
  const t0 = performance.now();
  const r = job.next();
  performance.measure(MEASURE, { start: t0 });
  if (!r.done) return true;
  atlas = r.value;
  atlasEn = en;
  job = null;
  return false;
}

export const hasHudArt = (): boolean => atlas !== null && atlasEn === (isEn() ? true : false);
export function* hudArtWork(): Generator<void> {
  while (step()) yield;
}

/** 絵を用意して枠の表を返す。絵の棚に無ければ（起動し直し・WebGL の作り直し・言語が替わった）置き直す */
export function ensureHudAtlas(scene: Phaser.Scene): HudAtlas {
  while (step()) { /* 残りを続けて */ }
  const { textures } = scene;
  const a = atlas!;
  if (textures.exists(HUD_ATLAS_KEY) && textures.get(HUD_ATLAS_KEY).getSourceImage() !== a.canvas) textures.remove(HUD_ATLAS_KEY);
  if (!textures.exists(HUD_ATLAS_KEY)) textures.addCanvas(HUD_ATLAS_KEY, a.canvas);
  return a;
}
