// v0.7.0 S3a（アートと音①：コードで描く絵。spec-v0700 §5.1・§5.6）: 海の面の絵を Boot で 1 回だけ Canvas の 2D に描いてテクスチャにする（CLAUDE.md §7。毎フレームは描かない）。
// - tex-sea-tile 512 × 512 px（0.5 px/m ＝ 1,024 m 周期。2 の累乗＝WebGL の TileSprite が REPEAT で貼る）: 海の面（IP1a。うねりの明暗の帯・波頭・泡＝周期の縁で合う正弦の和）。
//   画素の式は assets/sea-shape の seaTilePixels（絵だけの乱数 ART_SEED_SEA）を ImageData に書く。白と黒の α だけ（systems/sea-fx が光ごとに TileSprite の tint × α で色を付ける）。
// - tex-dawn-glow 256 × 64 px: 右（東）の橙から左の透明への横のグラデーション（画面へ拡大。α は sea-fx が段ごとに）。
// - tex-glint 16 × 8 px: 横に細長い柔らかい筋（月のきらめき・昼の白波。R9）。
import type Phaser from 'phaser';
import { TEXTURE_KEYS } from '../config/game-config';
import { DAWN_GLOW_COLOR, DAWN_GLOW_TEX_H, DAWN_GLOW_TEX_W, GLINT_TEX_H, GLINT_TEX_W } from '../config/sea-art-config';

/** Canvas のテクスチャを 1 枚作って draw で描き、GPU へ上げる（鍵が既にあれば何もしない＝「もう一度」でも描かない）。frames があれば同じ鍵に縦に並んだ frame を足す */
export function paintCanvas(scene: Pick<Phaser.Scene, 'textures'>, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, frames = 0): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h * (frames > 0 ? frames : 1));
  if (!tex) return;
  draw(tex.context);
  for (let f = 0; f < frames; f++) tex.add(`p${f}`, 0, 0, f * h, w, h);
  tex.refresh();
}

function white(a: number): string {
  return `rgba(255,255,255,${a})`;
}

/** 夜明けの光（東＝右の橙。左端は透明。画面の右端の帯に貼る） */
function paintDawnGlow(scene: Phaser.Scene): void {
  const w = DAWN_GLOW_TEX_W;
  const h = DAWN_GLOW_TEX_H;
  const r = (DAWN_GLOW_COLOR >> 16) & 0xff;
  const g = (DAWN_GLOW_COLOR >> 8) & 0xff;
  const b = DAWN_GLOW_COLOR & 0xff;
  paintCanvas(scene, TEXTURE_KEYS.dawnGlow, w, h, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, `rgba(${r},${g},${b},0)`);
    grad.addColorStop(0.5, `rgba(${r},${g},${b},0.35)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},1)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

/** きらめきの筋（横に細長い楕円の柔らかい光。芯は白） */
function paintGlint(scene: Phaser.Scene): void {
  const w = GLINT_TEX_W;
  const h = GLINT_TEX_H;
  paintCanvas(scene, TEXTURE_KEYS.glint, w, h, (ctx) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, h / w);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    grad.addColorStop(0, white(1));
    grad.addColorStop(0.35, white(0.8));
    grad.addColorStop(1, white(0));
    ctx.fillStyle = grad;
    ctx.fillRect(-w / 2, -w / 2, w, w);
    ctx.restore();
  });
}

/** Boot で 1 回: 夜明けの光・きらめき（鍵は TEXTURE_KEYS.dawnGlow・glint）。海の面（seaTile）は画素の計算が長いので、起動の後の絵の列が作る（v0.13.16。assets/water-art の stepSeaRelief・fx-art-queue） */
export function generateSeaTextures(scene: Phaser.Scene): void {
  paintDawnGlow(scene);
  paintGlint(scene);
}
