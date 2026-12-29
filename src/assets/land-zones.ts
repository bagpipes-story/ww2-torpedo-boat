// 陸の区分（v0.13.17。Phaser に依らない）: 岸の際の幅・林の疎密（草の開けた所）・濃淡・岩の多い岬・よける所。地の絵（assets/land-ground）と部品の置き方（land-edge-*・land-veg-*・land-mark-*）が同じ物を読む。
// ゆるい値は LAND_HILL_GRID_M の格子に 1 回だけ求める。
import { LAND_BANDS, LAND_HILL_GRID_M } from '../config/land-art-config';
import { avoidGap } from './land-avoid';
import { BocageMap } from './land-bocage';
import { connectCreeks } from './land-creeks';
import { LAND_EDGES } from './land-edge';
import { FieldMap } from './land-fields';
import { LandGrid } from './land-grid';
import { LAND_MARKS } from './land-mark';
import { grainTiles, lerp, Noise2, smooth, wholeTiles, wrapDx, type GrainTiles } from './land-noise';
import type { LandPlan } from './land-plan';

/** 岸の際の幅が、川べりの幅へ細くなる奥行き m */
const INLAND_M: readonly [number, number] = [60, 170];

export class LandZones {
  readonly edge: Noise2;
  readonly open: Noise2;
  readonly tint: LandGrid;
  /** 林の疎密（格子の跡が見えないように、曲げて細かい乱れを足した物） */
  readonly patch: LandGrid;
  readonly fields: FieldMap | null;
  /** ノルマンディーの畑と湿地 */
  bocage: BocageMap | null = null;
  /** 粒の表を引く 1 m あたりの升 [粒, 起伏]（約 1.6 と 1.2。岸の 1 周がちょうど表の整数枚＝縁の外の続きとの間に縦の線が出ない） */
  readonly grainX: readonly [number, number];
  /** 大きいまだら（段の奥の端・農園の道・崩れた岩） */
  readonly rag: Noise2;
  private readonly rock: Noise2;
  private readonly beach: Float32Array;

  private constructor(readonly plan: LandPlan, readonly grain: GrainTiles) {
    const { seed, period: P, place } = plan.shore;
    this.open = new Noise2(seed + 62, P, 330, 230);
    this.edge = new Noise2(seed + 64, P, 24);
    this.rock = new Noise2(seed + 65, P, 210);
    this.rag = new Noise2(seed + 68, P, 77);
    this.grainX = [wholeTiles(1.6, P), wholeTiles(1.2, P)];
    this.fields = place.fields ? new FieldMap(place.fields, plan.shore) : null;
    const S = LAND_HILL_GRID_M, nx = Math.round(P / S), nd = Math.ceil((LAND_BANDS[1][1] + 80) / S);
    this.tint = new LandGrid(nx, nd, S, -40, P);
    this.patch = new LandGrid(nx, nd, S, -40, P);
    const b = new Noise2(seed + 61, P, 330), b2 = new Noise2(seed + 60, P, 84);
    this.beach = Float32Array.from({ length: nx }, (_, i) => smooth(0.2, 0.8, 0.78 * b.at(i * this.tint.stepX, 9) + 0.22 * b2.at(i * this.tint.stepX, 4)));
  }

  static *make(plan: LandPlan): Generator<void, LandZones> {
    const { seed, period: P } = plan.shore;
    const tiles = yield* grainTiles(seed + 66, [16, 9, 5]);
    yield;
    const z = new LandZones(plan, tiles);
    yield;
    const { bocage } = plan.shore.place;
    if (bocage) z.bocage = yield* BocageMap.make(bocage, plan.shore);
    const t = new Noise2(seed + 63, P, 210), m = new Noise2(seed + 67, P, 118), S = LAND_HILL_GRID_M;
    for (let j = 0; j < z.tint.nd; j++) {
      const d = j * S - 40;
      for (let i = 0; i < z.tint.nx; i++) {
        const x = i * z.tint.stepX, o = j * z.tint.nx + i;
        z.tint.v[o] = t.at(x, d);
        const wx = x + 190 * (t.at(x, d + 900) - 0.5), wd = d + 190 * (t.at(x + 1300, d) - 0.5);
        z.patch.v[o] = z.closed(x, d) * (0.6 * z.open.at(wx + 0.6 * wd, wd - 0.12 * d) + 0.4 * m.at(wx - 0.4 * wd, wd));
      }
      yield;
    }
    if (plan.looks.looks.some((l) => l.veg === 'swampForest')) yield* connectCreeks(z);
    return z;
  }
  /** 揚陸の帯・壕・崖の陰・字のまわりは草の開けた所を作らない（疎密を下げる） */
  private closed(x: number, d: number): number {
    let k = 1;
    for (const a of this.plan.shore.avoid) if (a.kind !== 'gun') k = Math.min(k, 0.72 + 0.28 * smooth(0, 70, avoidGap(a, x, d, this.plan.shore.period)));
    return k;
  }

  /** 沼の岸の中で、砂の浜の入り江（揚陸地点）か */
  landing(x: number): boolean { return (this.plan.shape.siteAt(x) ?? 0) > 0.35; }
  /** 名の字・揚陸の帯・壕・崖の陰のすぐそばか */
  closedAt(x: number, d: number): boolean { return this.closed(x, d) < 0.8; }

  /** 浜の広さの乱れ 0〜1（岸に沿ってゆっくり変わる）。入り江の表のある岸は、入り江で 1 へ・ほかは 0〜0.5・岬で −1 へ */
  beachQ(x: number): number {
    const s = this.plan.shape.siteAt(x);
    if (s === null) return this.beachRaw(x);
    return s < 0 ? lerp(0.5 * this.beachRaw(x), -1, -s) : lerp(0.5 * this.beachRaw(x), 1, s);
  }
  /** 海の沼の内か（川に沿うマングローブの帯が、島の奥まで続かない） */
  bySea(x: number, d: number): boolean { return this.inland(x, d) < 120 + 150 * this.rag.at(x, d); }
  /** 本当の波打ち際からの奥行き m（川べりは数えない） */
  inland(x: number, d: number): number { return d - this.plan.shape.wanderAt(x); }
  private beachRaw(x: number): number {
    const u = x / this.tint.stepX, i = Math.floor(u), n = this.beach.length;
    return lerp(this.beach[((i % n) + n) % n]!, this.beach[(((i + 1) % n) + n) % n]!, u - i);
  }
  /** 岸の際（浜・岩棚・砂丘）の幅 m。負は水の上まで木の沼。奥の川べりは細い */
  belt(x: number, d: number): number {
    const { looks, shore } = this.plan;
    for (const q of shore.place.islets ?? []) if (Math.abs(x - q.x) < q.rM * 2 && Math.abs(d - q.d) < q.rM * 2) return q.rM * (0.26 + 0.2 * this.edge.at(x * 0.6, d * 0.6)); // 小島は砂の縁がぐるりと
    const e = LAND_EDGES[looks.looks[looks.index(x, 0)]!.edge];
    return lerp(e.width(this.beachQ(x), looks.num('beach0', x), looks.num('beach1', x)), e.inlandM, smooth(INLAND_M[0], INLAND_M[1], d));
  }
  /** 岩の多さ 0〜1: 表の岬（points）と、rocks の値で時々。川べり・奥・揚陸の帯・砲台・斜路の前は 0 */
  rocky(x: number, d: number): number {
    const { shape, shore, looks } = this.plan;
    if (d > 60 || shape.river(x, d) < 46) return 0;
    let v = smooth(1 - 0.42 * looks.num('rocks', x), 1.02 - 0.32 * looks.num('rocks', x), this.rock.at(x, 30));
    for (const p of shape.points) v = Math.max(v, 1 - smooth(p.halfM * 0.35, p.halfM * 0.95, Math.abs(wrapDx(x - p.x, shore.period))));
    for (const a of shore.avoid) if (a.kind !== 'label' && avoidGap(a, x, d, shore.period) < 24) return 0;
    return v;
  }
  /** 草の開けた所 0〜1（疎密・縁の乱れ・水からの距離・表の open） */
  grass(patch: number, e: number, D: number, open: number): number {
    if (open <= 0) return 0;
    const t = lerp(0.8, 0.52, open);
    return patch < t - 0.05 ? 0 : smooth(t, t + 0.04, patch + e * 0.05) * smooth(60, 100, D);
  }
  grassAt(x: number, d: number, D: number): number {
    const p = this.patch.at(x, d);
    return p < 0.46 ? 0 : this.grass(p, this.edge.at(x, d) - 0.5, D, this.plan.looks.num('open', x));
  }
  /** 木と垣を置かない所か: 砲台のまわり・斜路・目印の敷地 */
  blocked(x: number, d: number): boolean {
    const { shore } = this.plan;
    for (const a of shore.avoid) {
      if (a.kind === 'gun' ? avoidGap(a, x, d, shore.period) < (this.edge.at(x, d) - 0.5) * 22 : a.kind === 'slip' && avoidGap(a, x, d, shore.period) < (this.edge.at(x, d) - 0.9) * 22) return true; // 斜路: 角の無い切れ込みに
    }
    for (const m of shore.place.marks ?? []) if (LAND_MARKS[m.id].clear(m, wrapDx(x - m.x, shore.period), d - m.d)) return true;
    return false;
  }
  /** 名の字の下（畑は静かな牧場に） */
  calm(x: number, d: number): boolean {
    const { shore } = this.plan;
    for (const a of shore.avoid) if (a.kind === 'label' && avoidGap(a, x, d, shore.period) < 14 * (this.edge.at(x, d) - 0.3)) return true;
    return false;
  }
  /** 岸の砲台（75 mm）の後ろから林の奥へ続く細い道 0〜1。砲台のまわりの地は砲台の地面の絵（assets/battery-ground）が持つ・重い砲台の道は land-bocage */
  worn(x: number, d: number): number {
    const { shore } = this.plan;
    let m = 0;
    for (const a of shore.avoid) {
      if (a.kind !== 'gun' || a.d > 200) continue;
      const dx = wrapDx(x - a.x, shore.period), dy = d - a.d;
      if (Math.abs(dx) > a.hw * 1.3 || dy < 70 || dy > 460) continue;
      const path = Math.abs(dx - 2 - 60 * Math.sin((dy - 84) / 170)) + (this.edge.at(x, d) - 0.5) * 6;
      m = Math.max(m, (1 - smooth(3, 5.6, path)) * 0.8 * smooth(70, 84, dy) * (1 - smooth(300, 460, dy)));
    }
    return m;
  }
}
