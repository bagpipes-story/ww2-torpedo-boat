// 陸の切れ 1 枚を焼く（v0.13.17。Phaser にも canvas にも依らない＝どの端末でも・どう区切って進めても同じ画素）: 地（land-ground）→ 目印（land-mark）→ 部品（land-scatter）→ 丘の明暗 → 縁を溶かす。
// 数行ごとに yield（1 回は数 ms より短い）。呼ぶ側（assets/land-art）が時間を見て止める。
import { LAND_BANDS, LAND_DEEP_BLEND_M, LAND_OUT_MAX_M } from '../config/land-art-config';
import { LAND_SHADE_RGB } from '../config/land-relief-config';
import { SeededRng } from '../core/rng';
import { GroundPainter } from './land-ground';
import { LandKit } from './land-kit';
import { LAND_MARKS } from './land-mark';
import { smooth } from './land-noise';
import { planLand, type LandPlan } from './land-plan';
import { marksIn, passesOf, piecesOf, scatter, type ScatterPass } from './land-scatter';
import { LandSheet, type SheetWindow } from './land-sheet';
import { SoftRow } from './land-soft';
import type { LandShore } from './land-source';
import { blit, landPixels, type LandPixels } from './land-sprite';
import { paintSurf } from './land-surf';
import { LAND_SURF_BAND, type BakeRect, type LandTile } from './land-tiles';
import { LandZones } from './land-zones';

/** 岸 1 本の焼く道具（設計・区分・部品）。初めの 1 枚の前に prepare が作る */
export class LandBaker {
  plan!: LandPlan;
  zones!: LandZones;
  private kit!: LandKit;
  private passes!: ScatterPass[];
  private ready = false;
  /** px0 は手前の段の 1 m あたりの px */
  constructor(readonly shore: LandShore, private readonly px0: number) {}

  *prepare(): Generator<void> {
    if (this.ready) return;
    this.plan = yield* planLand(this.shore);
    this.zones = yield* LandZones.make(this.plan);
    this.kit = new LandKit(this.px0, this.shore.seed + 91);
    this.passes = passesOf(this.zones);
    this.ready = true;
    yield;
  }

  /** 1 枚を焼く（画素は w × h の RGBA） */
  *tile(t: LandTile): Generator<void, LandPixels> {
    yield* this.prepare();
    const { q } = t, { zones: z, plan } = this;
    const out = landPixels(q.w, q.h), { px } = out;
    if (t.band === LAND_SURF_BAND) {
      yield* paintSurf(z, this.passes, q, px);
      return out;
    }
    for (const { look, ids } of piecesOf(z, q)) yield* this.kit.need(ids, q.s, look.leaf);
    const ground = new GroundPainter(z, q, px);
    for (let j = 0; j < q.h; j++) { ground.row(j); if (j % 3 === 2) yield; }
    for (const m of marksIn(z, q)) {
      const art = LAND_MARKS[m.id];
      if (!art.draw) continue;
      const [rx, ry] = art.reach(m), at = windowOf(m.x, m.d, rx, ry, q);
      const sheet = new LandSheet(at, q.s, new SeededRng(this.shore.seed + Math.round(m.x) * 7 + Math.round(m.d)));
      art.draw(sheet, m, q.sign);
      const sp = yield* sheet.render();
      blit(out, sp, (m.x + (at.x0 + at.x1) / 2 - q.x0) * q.s, (at.y0 + at.y1) * 0.5 * q.s + (q.sign > 0 ? m.d - q.d0 : q.d0 + q.dM - m.d) * q.s, true);
      yield;
    }
    yield* scatter(out, this.kit, z, this.passes, q);
    yield* finish(out, plan, z, t);
    return out;
  }
}

/** 目印の紙のうち、この切れに掛かる窓 m（影の分を広く。切れの画素の境にそろえる＝隣の切れと同じ画素） */
function windowOf(x: number, d: number, rx: number, ry: number, q: BakeRect): SheetWindow {
  const PAD = 12, inv = 1 / q.s, cx = q.x0 - x, cy = q.sign > 0 ? q.d0 - d : d - q.d0 - q.dM;
  const snap = (v: number, o: number): number => o + Math.round((v - o) * q.s) * inv;
  return { x0: snap(Math.max(-rx, cx - PAD), cx), x1: snap(Math.min(rx, cx + q.wM + PAD), cx), y0: snap(Math.max(-ry, cy - PAD), cy), y1: snap(Math.min(ry, cy + q.dM + PAD), cy) };
}

/** 丘の明暗と、縁: 海の側は LAND_OUT_MAX_M で必ず消える・段の奥の端はまだらに溶けて次の段が見える */
function* finish(o: LandPixels, plan: LandPlan, z: LandZones, t: LandTile): Generator<void> {
  const { q } = t, inv = 1 / q.s;
  const dOf = (j: number): number => q.d0 + ((q.sign > 0 ? j : q.h - 1 - j) + 0.5) * inv;
  const light = new SoftRow(q.w, 5, (i, j) => { const x = q.x0 + (i + 0.5) * inv, d = Math.max(0, dOf(j)); return plan.light.at(x, d) * (plan.dark && d < plan.dark.nd * plan.dark.step ? Math.max(1, plan.dark.at(x, d)) : 1); });
  const rag = new SoftRow(q.w, 5, (i, j) => { const x = q.x0 + (i + 0.5) * inv, d = dOf(j); return z.edge.at(x, d) + 0.8 * z.rag.at(x, d); });
  const over = overlapOf(t);
  const [sr, sg, sb] = LAND_SHADE_RGB, { px } = o;
  for (let j = 0; j < q.h; j++) {
    const d = dOf(j), near = d < 0 ? smooth(-LAND_OUT_MAX_M, -LAND_OUT_MAX_M + 2.4, d) : 1;
    const melt = d > over[0];
    light.load(j);
    if (melt) rag.load(j);
    for (let i = 0, p = j * q.w * 4; i < q.w; i++, p += 4) {
      const a = px[p + 3]!;
      if (a === 0) continue;
      const L = light.out[i]!;
      if (L < 1) {
        const k = 1 - L;
        px[p] = px[p]! + (sr - px[p]!) * k; px[p + 1] = px[p + 1]! + (sg - px[p + 1]!) * k; px[p + 2] = px[p + 2]! + (sb - px[p + 2]!) * k;
      } else if (L > 1) { px[p] = px[p]! * L; px[p + 1] = px[p + 1]! * L; px[p + 2] = px[p + 2]! * L; }
      if (near < 1) px[p + 3] = a * near;
      if (melt) {
        const u = (d - over[0]) / (over[1] - over[0]);
        px[p + 3] = px[p + 3]! * (over[2] > 0 ? smooth(1, 0.3, u + (rag.out[i]! - 0.9) * 2.6 * u * (1 - u)) : 1 - u);
      }
    }
    if (j % 10 === 9) yield;
  }
}
/** 奥の端の溶け方 [始まり, 終わり, まだらか]: 手前の段は奥の段と重なる所・奥の段は下の続きの絵へまっすぐ */
function overlapOf(t: LandTile): readonly [number, number, number] {
  const end = t.q.d0 + t.q.dM;
  return t.band === 0 ? [LAND_BANDS[1][0] + 2, end, 1] : [end - LAND_DEEP_BLEND_M, end, 0];
}
