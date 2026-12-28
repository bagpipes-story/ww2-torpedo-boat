// 灯りの 1 つずつの物の形（探照灯の筋・光の溜まり）と、点を照らす一番強い灯りを読む口（systems/sea-light の束が使う。船体の長い影と船体の光が、海に描いている物と同じ場所・広さ・断面で読む）。§7: 確保しない。
import type Phaser from 'phaser';
import { beamLight, poolLight, softLight } from './sea-light-draw';

type Img = Phaser.GameObjects.Image;
export interface LitBeam { readonly img: Img; readonly base: number; readonly lamp: boolean }
/** 光の溜まりと、その落下傘の玉（flare）。bx・by・born＝今燃えている 1 発の位置とともった時（位置が変わったら新しい 1 発） */
export interface LitPool { readonly img: Img; readonly base: number; readonly flare: boolean; readonly heightM: number; /** 0 より大きい＝縁の無いやわらかい溜まり（半径 m。Image の大きさは読まない・Image は自分でも描く） */ readonly softM: number; bx: number; by: number; born: number; /** 重なりの分の弱め 0〜1（毎フレーム書く） */ share: number }
/** 岸で切れた筋の、残っている長さの割合（持ち主が Image を灯の側から setCrop した時。切れていなければ 1） */
export const beamCut = (o: Img): number => (o.isCropped ? (o as unknown as { _crop: { height: number } })._crop.height / o.frame.height : 1);
/** 溜まりの半径 m */
export const radiusOf = (p: LitPool): number => (p.softM > 0 ? p.softM : p.img.displayWidth / 2);

/**
 * 点 (x, y) を照らす一番強い灯り: out ＝ [灯りから遠ざかる向き x, y, 強さ 0〜1, 影の伸び 0〜1]。reach m より近い灯り（自分の探照灯）は数えない。
 * 描いている広さ（扇の角と射程・照明半径）と同じ断面で読む＝影が出ている船体は本当に灯りの中
 */
export function litAt(beams: readonly LitBeam[], pools: readonly LitPool[], x: number, y: number, reach: number, out: Float32Array): void {
  out[2] = 0;
  for (const b of beams) {
    const o = b.img;
    if (!o.visible) continue;
    const a = (o.angle * Math.PI) / 180;
    const dx = x - o.x;
    const dy = y - o.y;
    const f = dx * Math.sin(a) - dy * Math.cos(a);
    if (f <= reach || f >= o.displayHeight * beamCut(o)) continue;
    const q = Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) / ((f * o.displayWidth) / 2 / o.displayHeight);
    if (q >= 1) continue;
    const k = Math.min(1, o.alpha / b.base) * Math.min(1, beamLight(f / o.displayHeight, q) * 1.2);
    if (k <= out[2]!) continue;
    const d = Math.hypot(dx, dy);
    out[0] = dx / d;
    out[1] = dy / d;
    out[2] = k;
    out[3] = 1;
  }
  for (const p of pools) {
    const o = p.img;
    if (!o.visible) continue;
    const dx = x - o.x;
    const dy = y - o.y;
    const R = radiusOf(p);
    const d = Math.hypot(dx, dy);
    if (d >= R || d < 4) continue;
    const k = 0.85 * Math.min(1, o.alpha / p.base) * Math.min(1, (p.softM > 0 ? softLight(d / R) : poolLight(d / R)) * 1.5);
    if (k <= out[2]!) continue;
    out[0] = dx / d;
    out[1] = dy / d;
    out[2] = k;
    out[3] = Math.min(1, 0.25 + (1.5 * d) / R); // 高い所の光＝真下に近いほど影は短い
  }
}
