// 植生: 熱帯の林（v0.13.17）。下草 → 樹冠 3 種（立ち木の群れと、尾根の頂〔明るく低い木〕・谷〔暗い木〕で色が違う）→ 椰子 → 所々の高い木。草の開けた所は open の値で増える。川べりはニッパ椰子。
import type { PieceId } from '../config/land-kit-config';
import { MOON_DIR } from '../config/relief-art-config';
import type { LandBrush } from './land-brush';
import { lerp, smooth, type CellRng } from './land-noise';
import { kunaiAt, paintKunai } from './land-kunai';
import type { LandPass } from './land-pass';
import type { LandVeg } from './land-veg';
import type { LandZones } from './land-zones';

/** 林の床と草の開けた所（ほかの林も使う） */
export function paintForestFloor(b: LandBrush, z: LandZones, open = true): void {
  const { D, e, gr, bu, T, pal: G } = b;
  const veg = Math.max(0, b.sw);
  b.set(G.scrub);
  b.mix(G.floor, smooth(veg + 6, veg + 22, D));
  b.lit = 1 + bu * 0.12;
  const g = open ? z.grass(b.P, e, D, b.look.open) : 0;
  if (g <= 0) return;
  b.mix(G.grass, g * 0.9);
  b.mix(G.grassB, g * 0.8 * smooth(0.35, 0.65, T + gr * 0.3));
  b.lit = lerp(b.lit, 1 + bu * 0.34 + gr * 0.08, g);
}
/** 立ち木の種類: 場所のゆるい濃淡と、尾根のどこか */
export function standAt(z: LandZones, x: number, d: number, r: CellRng): PieceId {
  const t = 0.5 * z.tint.at(x, d) + 0.5 * z.plan.crest.at(x, d) + (r.next() - 0.5) * 0.3;
  return t < 0.42 ? 'canopyB' : t < 0.64 ? 'canopyA' : 'canopyC';
}

/** line: 浜の裏の椰子の列の濃さ・inner: 林の中の椰子の多さ・giant: 高い木の多さ・cove: 椰子は入り江の浜の裏だけ・near: 岸の際から樹冠までの m（既定 7。小さいと水の上まで茂る）・wild: 草の開けた所は skip が決める・skip: 木を置かない所 */
interface ForestSpec { readonly line: number; readonly inner: number; readonly giant: number; readonly cove?: boolean; readonly near?: number; readonly wild?: boolean }
export function forestPasses(name: string, s: ForestSpec, skip: (z: LandZones, x: number, d: number, D: number) => boolean = () => false): (z: LandZones) => readonly LandPass[] {
  return (z) => {
    const veg = (x: number, d: number): number => Math.max(0, z.belt(x, d));
    const no = (x: number, d: number, D: number): boolean => (D < 26 && z.belt(x, d) < -1 && z.bySea(x, d)) || z.blocked(x, d) || skip(z, x, d, D);
    const grass = (x: number, d: number, D: number): number => (s.wild ? 0 : z.grassAt(x, d, D)), near = s.near ?? 7;
    return [
      { id: `${name}-under`, layer: 1, cell: 7.5, jitter: 1, long: true, D: [1, 5000], rule: (x, d, D, r) => {
        const v = veg(x, d), q = r.next();
        if (D < v + 1.5 || no(x, d, D)) return null;
        if (D > v + 34 && z.patch.at(x, d) < 0.6) return null; // 林の奥は高い木の下に隠れる＝置かない
        return q < Math.min(1, grass(x, d, D) * 1.04) ? null : 'under'; // 草地の中には点々と置かない（ゴミに見える）
      } },
      { id: `${name}-canopy`, layer: 2, cell: 11.5, jitter: 0.9, long: false, D: [near - 1, 5000], rule: (x, d, D, r) => {
        const v = veg(x, d), q = r.next();
        if (D < v + near || no(x, d, D)) return null;
        if (q < grass(x, d, D) || q > 0.975) return null;
        if (z.plan.shape.river(x, d) < 24 && d < 420 && r.next() < 0.5) return 'nipa';
        return standAt(z, x, d, r);
      } },
      { id: `${name}-palm`, layer: 3, cell: 13, jitter: 1, long: true, D: [2, 5000], rule: (x, d, D, r) => {
        const v = veg(x, d), q = r.next();
        if (no(x, d, D) || grass(x, d, D) > 0.4) return null;
        const share = s.cove ? s.line * smooth(0.3, 0.7, z.beachQ(x)) : smooth(0.7 - s.line, 0.95 - s.line, z.open.at(x + 1700, 60));
        const line = D > v - 3 && D < v + (s.cove ? 46 : 24) ? share * 0.86 : 0;
        const inner = D > v + 15 && z.open.at(x + 900, d + 500) > 0.8 - s.inner ? 0.5 : D > v + 8 ? 0.012 : 0;
        return q < Math.max(line, inner) ? 'palm' : null;
      } },
      { id: `${name}-giant`, layer: 4, cell: 52, jitter: 1, long: false, D: [40, 5000], rule: (x, d, D, r) => (r.next() < s.giant && grass(x, d, D) < 0.05 && !no(x, d, D) ? 'giant' : null) },
    ];
  };
}
export const FOREST_PIECES: readonly PieceId[] = ['under', 'canopyA', 'canopyB', 'canopyC', 'nipa', 'palm', 'giant'];
/** フォン半島: 水際まで閉じた密林と、クナイの草地（場所の表の open） */
export const RAINFOREST: LandVeg = {
  pieces: FOREST_PIECES,
  floor: (b, z) => { paintForestFloor(b, z, false); paintKunai(b, kunaiAt(z, b.x, b.d, b.look.open)); },
  passes: forestPasses('rain', { line: 0.2, inner: 0, giant: 0.24, near: 4, wild: true }, (z, x, d) => kunaiAt(z, x, d, z.plan.looks.num('open', x)) > 0.5),
};
/** コロンバンガラ島: 途切れない暗い林（椰子も草地もほとんど無い） */
export const CONE_FOREST: LandVeg = { pieces: FOREST_PIECES, floor: paintForestFloor, passes: forestPasses('cone', { line: 0, inner: -0.5, giant: 0.1, near: 2 }) };
export const PALM_FOREST: LandVeg = { pieces: FOREST_PIECES, floor: paintForestFloor, passes: forestPasses('palms', { line: 0.62, inner: 0.22, giant: 0.2 }) };
/** ボホール島: 白い入り江の裏は椰子、奥の石灰岩の丸い丘は、群れになって頂が草（谷は林。丘の草と群れの場所は想定） */
const cap = (z: LandZones, x: number, d: number): number => smooth(0.47, 0.55, z.plan.crest.at(x, d) + 0.22 * (z.edge.at(x, d) - 0.5) + 0.1 * (z.rag.at(x, d) - 0.5)) * smooth(0.5, 0.58, z.open.at(x + 640, d + 400) + 0.16 * (z.rag.at(x + 900, d) - 0.5));
/** 丘の丸み: 月の側の斜面は明るく、反対の側は暗い −1〜1 */
const [MX, MY] = MOON_DIR, MH = Math.hypot(MX, MY) / 9;
const face = (z: LandZones, x: number, d: number): number => z.plan.crest.at(x, d) - z.plan.crest.at(x + MX / MH, d + (MY / MH) * z.plan.shore.sign);
export const PALM_COVE: LandVeg = {
  pieces: FOREST_PIECES,
  floor: (b, z) => {
    paintForestFloor(b, z);
    const g = b.D > 60 ? cap(z, b.x, b.d) : 0;
    if (g <= 0) return;
    b.mix(b.pal.grass, 0.95 * g);
    const f = face(z, b.x, b.d);
    b.mix(b.pal.grassB, g * Math.min(1, 0.4 * smooth(0.4, 0.7, b.T + 0.3 * b.gr) + 0.8 * smooth(0.02, -0.16, f)));
    b.lit = lerp(b.lit, Math.max(0.5, Math.min(1.35, 0.96 + 1.7 * f)) + b.bu * 0.12, g);
  },
  passes: forestPasses('cocove', { line: 1, inner: 0.1, giant: 0.04, cove: true, near: 3 }, (z, x, d, D) => D > 60 && cap(z, x, d) > 0.5),
};
/** 礁の上の小島: 低い草と椰子だけ */
export const PALM_ISLET: LandVeg = {
  pieces: ['under', 'palm'],
  floor: (b) => { b.set(b.pal.scrub); b.mix(b.pal.floor, smooth(b.sw + 3, b.sw + 14, b.D)); b.lit = 1 + b.bu * 0.14; },
  passes: (z) => [
    { id: 'islet-under', layer: 1, cell: 7, jitter: 1, long: true, D: [10, 200], rule: (x, d, D, r) => (D > z.belt(x, d) + 2 && r.next() < 0.45 ? 'under' : null) },
    { id: 'islet-palm', layer: 3, cell: 11, jitter: 1, long: true, D: [6, 200], rule: (x, d, D, r) => (D > z.belt(x, d) - 2 && r.next() < 0.62 ? 'palm' : null) },
  ],
};
