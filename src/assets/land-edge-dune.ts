// 岸の際: ノルマンディーの広い砂浜と草の砂丘（v0.13.17）。濡れて光る砂と引いた波の筋 → 乾いた砂 → ところどころに低い石の壁（記録: 高さ 1.2〜2.4 m・壁に砂が吹き寄せる）→ 草がつながった砂丘。砂丘の奥は湿地と畑（assets/land-veg-bocage）へ。
// 草は株を置かずに地の絵の中でつなげる（ばらばらの粒にしない）。
import type { LandRgb } from '../config/land-palette-config';
import type { LandEdge } from './land-edge';
import { lerp, smooth } from './land-noise';

/** 砂丘の奥行き m（浜の奥から） */
export const DUNE_M = 56;
/** 石の壁: 上から見た幅の半分 m・色（日の当たる頂と、陸の側の影） */
const WALL_M = 1.9;
const WALL: LandRgb = [206, 206, 198];
const WALL_SHADE: LandRgb = [96, 88, 70];
const SHEEN: LandRgb = [150, 152, 142];
/** 海域の幅 6,000 m で 1 周する波の数 → 1 m あたりの角（縁の外の続きと継ぎ目が無い） */
const W = (2 * Math.PI) / 6000;

export const DUNE: LandEdge = {
  width: (q, b0, b1) => b0 + (b1 - b0) * q + DUNE_M,
  inlandM: 1,
  blendM: 24,
  straight: true,
  paint: (b) => {
    const { D, T, e, gr, bu, x, d, pal: G } = b;
    const sand = Math.max(4, b.sw - DUNE_M), R = b.river + 40 * (T - 0.5) + 14 * e; // 川からの遠さ（岸の両側でちがう乱れ）
    b.set(G.wetSand);
    // 引いた波が残した筋と、水の膜の光る所（岸に沿って長い）
    const rip = Math.sin((D + 26 * T + 12 * e) * 0.5 + 3 * Math.sin(x * 12 * W)) * smooth(0.25, 0.7, T + 0.3 * e);
    const wetTo = 14 + 26 * b.q + 12 * (T - 0.5);
    b.mix(SHEEN, 0.6 * smooth(-0.1, 0.55, Math.sin(D * 0.34 + 6 * T + 2.2 * Math.sin(x * 18 * W) + 3 * e) - 0.4 * gr) * (1 - smooth(wetTo * 0.5, wetTo, D)));
    b.mix(G.drySand, smooth(wetTo * 0.55, wetTo * 1.25, D + rip * 2 + e * 14));
    b.mix(G.drySandB, 0.5 * smooth(0.3, 0.8, T + gr * 0.15));
    b.lit = 1 + 0.045 * rip * (1 - smooth(20, 44, D)) + bu * 0.05;
    b.mix(G.weed, 0.2 * (1 - smooth(0.6, 4, Math.abs(D - sand * 0.7 - e * 14 - 12 * (T - 0.5)))) * smooth(-0.4, 0.3, gr));
    const flat = (1 - smooth(16, 44, R)) * (1 - smooth(sand + 20, sand + 44, D)); // 川の浜: 砂丘の切れた、濡れた平らな砂と細い流れの網
    if (flat > 0) {
      b.mix(G.wetSand, 0.85 * flat);
      const braid = Math.abs(Math.sin(b.river * 0.3 + 2.6 * Math.sin(d * 0.055 + 5 * T) + 5 * e));
      b.mix(SHEEN, 0.75 * flat * (1 - smooth(0.1, 0.34, braid)) * (1 - smooth(20, 40, R)));
    }
    const at = D - sand - 12 * e, du = smooth(-4, 6, at) * (1 - flat);
    if (du > 0) {
      // 砂丘のうねり: 岸に平行な尾根が 2〜3 本、斜めにずれながら続く
      const f = at * 0.15 + 5.5 * T + 3.2 * e + 1.5 * Math.sin(x * 17 * W), ridge = Math.sin(f), side = Math.cos(f);
      const blow = 0.55 * Math.sin(x * 29 * W + 5 * T) * Math.sin(x * 11 * W + 2) - 0.5 * (T - 0.5); // 砂の出る所と草のつながる所が岸に沿って替わる
      b.mix(G.dune, du);
      const grass = smooth(-0.25, 0.55, 0.8 * ridge + (at - 20) * 0.028 + 0.8 * e + 0.12 * gr + blow);
      b.mix(G.marram, du * grass);
      b.mix(G.grassB, du * grass * 0.5 * smooth(30, 60, at + 14 * (T - 0.5)));
      b.lit = lerp(b.lit, 1 - 0.2 * side + bu * 0.12, du);
    }
    // 低い石の壁（砂丘の裾の、岸に沿う長い区間だけ。切れ目は砂に埋もれる）
    const run = smooth(0.2, 0.42, Math.sin(x * 6 * W + 1.1) + 0.5 * Math.sin(x * 3 * W + 4)) * smooth(-0.75, -0.55, Math.sin(x * 45 * W) + 0.4 * gr) * (1 - smooth(60, 90, d - b.sw));
    if (run > 0 && b.river > 40) {
      const w = D - sand + 3;
      b.mix(WALL_SHADE, run * 0.5 * smooth(0, WALL_M, w) * (1 - smooth(WALL_M + 0.8, WALL_M + 4, w)));
      const top = run * (1 - smooth(WALL_M - 0.5, WALL_M + 0.4, Math.abs(w)));
      b.mix(WALL, top);
      b.lit = lerp(b.lit, 1.04 + 0.05 * gr, top);
    }
    const inland = smooth(90, 150, d); // 川べりの奥は砂でなく湿った草
    if (inland > 0) { b.mix(G.grassB, inland); b.lit = lerp(b.lit, 1 + bu * 0.1, inland); }
  },
  wet: () => undefined,
  pieces: [],
  passes: () => [],
};
