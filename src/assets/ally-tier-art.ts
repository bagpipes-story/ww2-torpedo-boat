// v0.13.1 S2（殴り込みの友軍艦の改装の段。ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」・決め U-A20「照明弾と嫌がらせ」）:
// 段ごとの艦の絵（軽巡 クリーブランド級・重巡 バルチモア級・戦艦 ノースカロライナ級・水上機母艦 カーチス。駆逐艦の段は今の味方の青いフレッチャー級）と、
// 水上機母艦の飛行艇 ブラックキャット（黒い PBY）の絵。艦は殴り込みの敵の艦と同じ描き方（assets/capital-*）を味方の青で、寸法は記録 × sprite_scale（当たりと同じ大きさ）× 密度 2。
// 初めて使う時に 1 回だけ（ストアの殴り込みのタブのドックと、殴り込みの戦闘の始め＝その夜の段だけ）。Boot は作らない（13 任務の起動は同じ）。毎フレームは呼ばない。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { ALLY_TIER_TEX, BLACK_CAT_COLORS, BLACK_CAT_RIM_UNITS, BLACK_CAT_LENGTH_M, BLACK_CAT_SPAN_M, BLACK_CAT_TEX, BLACK_CAT_TEX_DENSITY, type AllyTierArtId } from '../config/ally-tier-art-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import { getRaidRules } from '../config/raid-data';
import { paintAllyCapitalTexture, paintAllyFletcherTexture } from './destroyer-art';
import { paintCanvas } from './sea-art';

const ALL_TIERS: readonly AllyTierArtId[] = ['dd', 'cl', 'ca', 'bb', 'av'];

/** 段の艦の絵のうち無い物を作る（tiers は使う段。無ければ全部）。作った数を返す */
export function ensureAllyTierTextures(scene: Phaser.Scene, data: GameData, tiers: readonly AllyTierArtId[] = ALL_TIERS): number {
  const al = getRaidRules(data).allies;
  const k = data.hitRateModel.world.sprite_scale;
  let made = 0;
  for (const t of tiers) {
    const key = ALLY_TIER_TEX[t];
    if (scene.textures.exists(key)) continue;
    const r = getEnemyRecord(data, t === 'dd' ? al.enemyId : al.refits[t].enemyId);
    const spec = { lengthUnits: r.length_m * k, beamUnits: r.beam_m * k };
    if (t === 'dd') paintAllyFletcherTexture(scene, spec, key);
    else paintAllyCapitalTexture(scene, spec, key);
    made++;
  }
  return made;
}

/** ブラックキャットの絵の論理の寸法（世界単位: 翼幅 × 全長 × sprite_scale） */
export function blackCatUnits(spriteScale: number): { span: number; len: number } {
  return { span: BLACK_CAT_SPAN_M * spriteScale, len: BLACK_CAT_LENGTH_M * spriteScale };
}

/** ブラックキャットの絵（水上機母艦のいる夜に 1 回）。表示は 1 / (RENDER_SCALE × BLACK_CAT_TEX_DENSITY) */
export function ensureBlackCatTexture(scene: Phaser.Scene, spriteScale: number): void {
  const { span, len } = blackCatUnits(spriteScale);
  const s = RENDER_SCALE * BLACK_CAT_TEX_DENSITY;
  paintCanvas(scene, BLACK_CAT_TEX, Math.ceil(span * s), Math.ceil(len * s), (ctx) => {
    ctx.scale(s, s);
    paintBlackCat(ctx, span, len);
  });
}

const css = (c: number, a = 1): string => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
/** 中心線 cx の左右対称の多角形（右半分の点 [x, y] を艦首から。左は鏡） */
function sym(ctx: CanvasRenderingContext2D, cx: number, right: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  ctx.moveTo(cx + right[0]![0], right[0]![1]);
  for (let i = 1; i < right.length; i++) ctx.lineTo(cx + right[i]![0], right[i]![1]);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(cx - right[i]![0], right[i]![1]);
  ctx.closePath();
}
function fillRim(ctx: CanvasRenderingContext2D, fill: number, rimW: number): void {
  ctx.fillStyle = css(fill);
  ctx.fill();
  ctx.strokeStyle = css(BLACK_CAT_COLORS.rim);
  ctx.lineWidth = rimW;
  ctx.stroke();
}

/**
 * PBY-5A を上から（機首が上・世界単位）: 水平尾翼と垂直尾翼 → 高翼（中央部はまっすぐ・外翼は細る・丸い翼端）→ 艇体（丸い機首・翼の下で一番太い・段のついた細い尾部）→
 * 翼の前縁の 2 発の発動機とプロペラの円 → 胴の両脇の銃座のふくらみ → 風防
 */
function paintBlackCat(ctx: CanvasRenderingContext2D, span: number, len: number): void {
  const C = BLACK_CAT_COLORS;
  const cx = span / 2;
  const u = len / 39; // 寸法は全長 39 単位（19.5 m × 2）を基準に
  const rim = BLACK_CAT_RIM_UNITS * u;
  // 水平尾翼（全長の 86〜93%・翼幅 16 単位）と垂直尾翼（中心線の細い板）
  sym(ctx, cx, [[0, 0.855 * len], [7.6 * u, 0.88 * len], [8 * u, 0.905 * len], [7.6 * u, 0.93 * len], [0, 0.935 * len]]);
  fillRim(ctx, C.body, rim);
  // 主翼: 前縁は全長の 30%・中央部（±7 単位）の翼弦 7.6・翼端の翼弦 4.4（後縁が前へ細る）・丸い翼端
  const le = 0.3 * len;
  const half = span / 2 - 0.6 * u;
  sym(ctx, cx, [[0, le], [7 * u, le], [half - 2.2 * u, le + 0.4 * u], [half, le + 1.6 * u], [half, le + 3.4 * u], [half - 1.6 * u, le + 4.6 * u], [7 * u, le + 7.6 * u], [0, le + 7.6 * u]]);
  fillRim(ctx, C.body, rim);
  // 艇体（幅 6.2 単位＝3.1 m）
  sym(ctx, cx, [[0, 0], [1.4 * u, 0.02 * len], [2.4 * u, 0.06 * len], [3 * u, 0.13 * len], [3.1 * u, 0.25 * len], [3.1 * u, 0.55 * len], [2.6 * u, 0.66 * len], [1.8 * u, 0.8 * len], [1.1 * u, 0.94 * len], [0.6 * u, len - 0.4 * u], [0, len - 0.2 * u]]);
  fillRim(ctx, C.body, rim);
  // 発動機（翼の前縁から前へ）とプロペラの円（薄い）
  for (const s of [-1, 1]) {
    const x = cx + s * 5.4 * u;
    ctx.beginPath();
    ctx.ellipse(x, le + 1.4 * u, 1.7 * u, 4.6 * u, 0, 0, Math.PI * 2);
    fillRim(ctx, C.engine, rim * 0.7);
    ctx.beginPath();
    ctx.ellipse(x, le - 2.9 * u, 3.7 * u, 0.9 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = css(C.prop, 0.28);
    ctx.fill();
  }
  // 胴の両脇の銃座のふくらみ（PBY-5 の見分けの形）
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + s * 3.2 * u, 0.63 * len, 1.5 * u, 2.3 * u, 0, 0, Math.PI * 2);
    fillRim(ctx, C.engine, rim * 0.7);
  }
  // 風防（翼の前の操縦席）と機首の銃座
  ctx.fillStyle = css(C.glass, 0.9);
  ctx.fillRect(cx - 1.4 * u, 0.15 * len, 2.8 * u, 0.07 * len);
  ctx.beginPath();
  ctx.ellipse(cx, 0.045 * len, 1.1 * u, 1.1 * u, 0, 0, Math.PI * 2);
  ctx.fill();
}
