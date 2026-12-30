// HUD の 1 枚の絵を Phaser に置く（v0.13.20）: 初めて使う時に 1 回だけ焼き（assets/hud-atlas-build）、言語が替わったら焼き直す。鍵は config/hud-atlas-config の HUD_ATLAS_KEY（TEXTURE_KEYS には入れない）。
import type Phaser from 'phaser';
import { HUD_ATLAS_KEY } from '../config/hud-atlas-config';
import { RENDER_SCALE } from '../config/game-config';
import { isEn } from '../i18n/lang';
import { buildHudAtlas, type HudAtlas } from './hud-atlas-build';

let atlas: HudAtlas | null = null;
let atlasEn = false;
/** 焼くのにかかった ms（道具が読む） */
export let hudAtlasMs = 0;

/** 絵を用意して枠の表を返す。絵の棚に無ければ（起動し直し・WebGL の作り直し）置き直す */
export function ensureHudAtlas(scene: Phaser.Scene): HudAtlas {
  const en = isEn();
  if (!atlas || atlasEn !== en) {
    const t0 = performance.now();
    atlas = buildHudAtlas(RENDER_SCALE, en);
    atlasEn = en;
    if (scene.textures.exists(HUD_ATLAS_KEY)) scene.textures.remove(HUD_ATLAS_KEY);
    hudAtlasMs = performance.now() - t0;
  }
  if (!scene.textures.exists(HUD_ATLAS_KEY)) scene.textures.addCanvas(HUD_ATLAS_KEY, atlas.canvas);
  return atlas;
}
