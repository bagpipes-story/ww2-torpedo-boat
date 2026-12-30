// HUD の 1 枚の絵を Phaser に置く（v0.13.20）: ふだんは起動の後の画面の裏の列（assets/fx-art-queue の先頭）が少しずつ焼く（hudArtWork）。言語を替えた時も同じ列が Title の裏で焼き直す。間に合わなければ戦う画面の始めに残りを焼く（ensureHudAtlas）。
// 鍵は config/hud-atlas-config の HUD_ATLAS_KEY（TEXTURE_KEYS には入れない）。
import type Phaser from 'phaser';
import { HUD_ATLAS_KEY } from '../config/hud-atlas-config';
import { RENDER_SCALE } from '../config/game-config';
import { pick } from '../i18n/lang';
import { hudAtlasWork, type HudAtlas } from './hud-atlas-build';

let atlas: HudAtlas | null = null;
let atlasLang = '';
let job: Generator<void, HudAtlas> | null = null;
let jobLang = '';
const lang = (): string => pick('ja', 'en');
/** 焼いた時間の印（道具と Safari の記録が performance.getEntriesByName で読む） */
const MEASURE = 'hud-atlas';
/** 1 回の仕事でまとめて焼く ms（部品 1 つは割らない。一番長い 1 つ＝初めて日本語の太字を測る所が冷えた端末で約 5 ms なので、1 回は 8 ms を超えない） */
const STEP_MS = 1.5;

/** 仕事を数 ms ぶん進める（今の言語の絵ができていれば false） */
function step(): boolean {
  const now = lang();
  if (atlas && atlasLang === now) return false;
  if (!job || jobLang !== now) {
    job = hudAtlasWork(RENDER_SCALE);
    jobLang = now;
  }
  const t0 = performance.now();
  let r = job.next();
  while (!r.done && performance.now() - t0 < STEP_MS) r = job.next();
  performance.measure(MEASURE, { start: t0 });
  if (!r.done) return true;
  atlas = r.value;
  atlasLang = now;
  job = null;
  return false;
}

/** 焼いた絵を絵の棚に置く（GPU へ送るのもここ＝ふだんは画面の裏で済む）。前の言語の絵・WebGL の作り直しの前の絵は替える */
function put(textures: Phaser.Textures.TextureManager, a: HudAtlas): void {
  if (textures.exists(HUD_ATLAS_KEY) && textures.get(HUD_ATLAS_KEY).getSourceImage() !== a.canvas) textures.remove(HUD_ATLAS_KEY);
  if (!textures.exists(HUD_ATLAS_KEY)) textures.addCanvas(HUD_ATLAS_KEY, a.canvas);
}

/** 今の言語の絵が焼けて、棚にもある */
export const hasHudArt = (game: Phaser.Game): boolean => atlas !== null && atlasLang === lang() && game.textures.exists(HUD_ATLAS_KEY) && game.textures.get(HUD_ATLAS_KEY).getSourceImage() === atlas.canvas;
export function* hudArtWork(game: Phaser.Game): Generator<void> {
  while (step()) yield;
  put(game.textures, atlas!);
}

/** 絵を用意して枠の表を返す（まだなら残りを続けて焼く。起動し直し・WebGL の作り直しなら置き直す） */
export function ensureHudAtlas(scene: Phaser.Scene): HudAtlas {
  while (step()) { /* 残りを続けて */ }
  put(scene.textures, atlas!);
  return atlas!;
}
