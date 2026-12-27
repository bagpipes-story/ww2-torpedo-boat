// 絵の重さの段（systems/gfx-level）と Phaser をつなぐ所: Boot で 1 回だけ付ける（戦闘の無い画面の 1 コマの間を測る・遅いわけを確かめる時だけ 1 コマの仕事を測る・段に合わせて塗る画素を減らす・?debug&gfx=0|1|2 で段を決めて試す）。
// 戦闘の世界の絵の持ち主（world-art・raid-art）は毎フレーム watchBattle を呼ぶ。
// 塗る画素を減らす＝canvas の画素の数だけを小さくする（画面の大きさは CSS のまま）。Phaser の座標・カメラ・タッチ・字の絵は元の大きさのまま、描く先の四角（gl の viewport）だけが縮む
// ＝枠を狭めたカメラと、途中で描く先を替える物（RenderTexture・前後の FX・マスク）が無いことが条件（tests/gfx-level が見張る）。一時停止の画面は字が小さいので、元の細かさに戻す。
import type Phaser from 'phaser';
import { DEBUG_ENABLED } from '../config/game-config';
import { RENDERER_WEBGL } from '../config/sea-art-config';
import { GFX_MIN_DPR } from '../config/ship-light-config';
import { gfxLevel } from './gfx-level';

type Gl = {
  drawingBufferHeight: number; RGBA: number; UNSIGNED_BYTE: number;
  viewport(x: number, y: number, w: number, h: number): void; scissor(x: number, y: number, w: number, h: number): void;
  readPixels(x: number, y: number, w: number, h: number, format: number, type: number, out: Uint8Array): void;
};
type Renderer = { type: number; width: number; height: number; drawingBufferHeight: number; gl: Gl; contextLost: boolean; on(e: string, f: () => void): void };
/** 戦闘の絵が動かないこの数のコマの後に、元の細かさへ（一時停止） */
const STILL_FRAMES = 3;
let still = 0;

/** canvas の画素を share（辺の割合）に。描き始める前に呼ぶ（canvas の中身は消える） */
function paintShare(game: Phaser.Game, r: Renderer, share: number): void {
  const w = Math.max(1, Math.floor(r.width * share));
  const h = Math.max(1, Math.floor(r.height * share));
  if (game.canvas.width !== w) game.canvas.width = w;
  if (game.canvas.height !== h) game.canvas.height = h;
  r.gl.viewport(0, 0, w, h);
  r.gl.scissor(0, 0, w, h);
  r.drawingBufferHeight = share < 1 ? r.height : r.gl.drawingBufferHeight; // Phaser の切り抜きは元の高さで数える
}

export function installGfxLevel(game: Phaser.Game): void {
  if (DEBUG_ENABLED) {
    const q = new URLSearchParams(window.location.search).get('gfx');
    if (q !== null && /^[012]$/.test(q)) gfxLevel.force(Number(q));
    (window as unknown as Record<string, unknown>)['__gfx'] = gfxLevel;
  }
  game.events.on('postrender', () => gfxLevel.rest(game.loop.rawDelta));
  const r = game.renderer as unknown as Renderer;
  if (r.type !== RENDERER_WEBGL) return;
  let now = 1;
  let stale = false; // 描く先の四角を Phaser が元の大きさに戻した（文脈を失って戻った時・画面の大きさの作り直し）
  const forget = (): void => {
    stale = true;
  };
  r.on('restorewebgl', forget);
  r.on('resize', forget);
  game.events.on('poststep', () => { // 世界を進めた後・描き始める前
    const want = still > STILL_FRAMES ? 1 : gfxLevel.share;
    still++;
    if ((want === now && !stale) || r.contextLost) return;
    if (now === 1 && want === 1) {
      stale = false;
      return;
    }
    now = want;
    stale = false;
    paintShare(game, r, want === 1 ? 1 : Math.min(1, Math.max(want, (GFX_MIN_DPR * game.canvas.clientWidth) / r.width)));
  });
  let t0 = 0;
  const px = new Uint8Array(4);
  game.events.on('prestep', () => {
    t0 = gfxLevel.asks ? performance.now() : 0;
  });
  game.events.on('postrender', () => { // 1 画素を読む＝GPU がこのコマを描き終わるまで待つ（遅いわけを確かめる 9 コマだけ）
    if (t0 === 0 || !gfxLevel.asks || still > 1 || r.contextLost) return;
    r.gl.readPixels(0, 0, 1, 1, r.gl.RGBA, r.gl.UNSIGNED_BYTE, px);
    gfxLevel.work(performance.now() - t0);
  });
}

/** 戦闘の 1 コマ（hold は命中スローの間＝数えない。一時停止の間は呼ばれない） */
export function watchBattle(scene: Phaser.Scene, hold = false): void {
  still = 0;
  gfxLevel.frame(scene.sys?.game?.loop?.rawDelta ?? 0, hold);
}
