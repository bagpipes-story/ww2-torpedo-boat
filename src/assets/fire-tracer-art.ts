// 飛ぶ弾の絵（v0.13.16）: 光る芯と後ろへ冷えていく尾。機銃は細く、大砲の弾は太く長い（一目で見分ける）。どの絵も先が上で、原点は弾の頭（customPivot＝Image を作る所と setTexture が読む）＝
// 弾の今の位置に頭が来て、尾が来た道に残る。鍵は tex-gun-tracer・tex-shell が前のまま、敵の曳光弾は tex-tracer-glow（tex-tracer は予告の線の地の帯）。白い絵は表示側の tint で色を付ける（自艇の黄・米PT の赤・味方の薄い青）。
import type Phaser from 'phaser';
import { SHELL_L_M, SHELL_W_M, SHELL_WHITE_KEY, TRACER_GLOW_KEY, TRACER_HEAD, TRACER_L_M, TRACER_W_M } from '../config/fire-art-config';
import { RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { TRACER_COLOR, TRACER_LENGTH_UNITS, TRACER_WIDTH_UNITS } from '../config/ui-config';
import { streakPixels } from './fire-bits-shape';
import { paintCanvas } from './sea-art';

type Rgb = readonly [number, number, number];

function paint(scene: Phaser.Scene, key: string, wM: number, lM: number, coreShare: number, core: Rgb, tail: Rgb): void {
  const w = Math.ceil(wM * RENDER_SCALE) + 1;
  const h = Math.ceil(lM * RENDER_SCALE);
  const head = Math.round(h * TRACER_HEAD);
  paintCanvas(scene, key, w, h, (ctx) => {
    const img = ctx.createImageData(w, h);
    img.data.set(streakPixels(w, h, head, w * coreShare, w * 0.5, core, tail));
    ctx.putImageData(img, 0, 0);
  });
  const f = scene.textures.get(key).get();
  f.customPivot = true;
  f.pivotX = 0.5;
  f.pivotY = TRACER_HEAD;
}

/** 敵の弾（赤みの橙）と、色を付ける白い弾 */
export function paintEnemyShellTextures(scene: Phaser.Scene): void {
  paint(scene, TRACER_GLOW_KEY, TRACER_W_M, TRACER_L_M, 0.24, [255, 220, 160], [255, 78, 22]);
  paint(scene, TEXTURE_KEYS.shell, SHELL_W_M, SHELL_L_M, 0.34, [255, 226, 172], [232, 62, 16]);
  // 空襲と米PT の「赤い線」（予告の線）の地＝前の曳光弾と同じ一色の帯（光の尾の絵では線がかすれる）
  paintCanvas(scene, TEXTURE_KEYS.tracer, Math.ceil(TRACER_WIDTH_UNITS * RENDER_SCALE) + 1, Math.ceil(TRACER_LENGTH_UNITS * RENDER_SCALE), (ctx) => {
    ctx.fillStyle = `#${TRACER_COLOR.toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  });
  paint(scene, SHELL_WHITE_KEY, SHELL_W_M, SHELL_L_M, 0.34, [255, 255, 255], [190, 214, 255]);
}

export function paintWhiteTracerTexture(scene: Phaser.Scene): void {
  paint(scene, TEXTURE_KEYS.gunTracer, TRACER_W_M, TRACER_L_M, 0.24, [255, 255, 255], [255, 196, 160]);
}
