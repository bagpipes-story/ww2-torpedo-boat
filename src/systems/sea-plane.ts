// いつもの海の升を積む（systems/sea-surface が毎フレーム 1 回）: 世界の内の升は同じ色で 1 回ずつ（光の溜まりに掛かる升は抜く＝systems/sea-pool-sheet が光と一緒に塗る）、
// 世界の縁の外は、縁の線のすぐ外から暗くかすんで無地の海の色へ溶ける海（外が無地の 1 枚板に見えない。動ける広さと縁の線は同じ）。§7: 描く間に確保しない。
import { SEA_BEYOND } from '../config/sea-art-config';
import { packTint } from './quad-pen';
import { beyondShare, GRID_MAX, openGridLines, seaStepM } from './sea-grid';
import { seaPhase } from './sea-phase';
import type { SeaPen } from './sea-pen';

/** 光の溜まりに掛かる升か（systems/sea-pool-sheet の PoolSheet） */
interface Touching {
  touches(x0: number, y0: number, x1: number, y1: number): boolean;
}

export class SeaPlane {
  private readonly xs = new Float64Array(GRID_MAX);
  private readonly ys = new Float64Array(GRID_MAX);
  private readonly v = new Float64Array(4);
  private tint = 0;
  private alpha = 0;

  constructor(private readonly W: number, private readonly H: number) {}

  /** 岸のある縁のすぐ外の升: 縁の線の上は世界の内と同じ濃さ（波打ち際まで線で切れない） */
  private shore = false;
  private beyond(x: number, y: number): number {
    const same = this.shore && (y === 0 || y === this.H) && x >= 0 && x <= this.W;
    return packTint(this.tint, this.alpha * (same ? 1 : beyondShare(x, y, this.W, this.H)));
  }

  /** 陸で隠れる升か */
  private hidden(x0: number, y0: number, x1: number, y1: number): boolean {
    const s = seaPhase.solid;
    for (let i = 0; i < s.length; i++) if (x0 >= s[i]!.x0 && x1 <= s[i]!.x1 && y0 >= s[i]!.y0 && y1 <= s[i]!.y1) return true;
    return false;
  }

  draw(pen: SeaPen, pools: Touching | null, tint: number, alpha: number): void {
    const { xs, ys, v, W, H } = this;
    pen.seenInto(v);
    const step = seaStepM(pen.scale);
    const nx = openGridLines(xs, v[0]!, v[2]!, W, SEA_BEYOND.fadeM, step);
    const ny = openGridLines(ys, v[1]!, v[3]!, H, SEA_BEYOND.fadeM, step);
    this.tint = tint;
    this.alpha = alpha;
    const sea = packTint(tint, alpha);
    for (let i = 0; i + 1 < nx; i++) {
      const x0 = xs[i]!;
      const x1 = xs[i + 1]!;
      let on = 0; // 上の升: 0＝塗っていない・1＝世界の内・2＝縁の外（同じ続きなら上の辺を積み直さない）
      for (let j = 0; j + 1 < ny; j++) {
        const y0 = ys[j]!;
        const y1 = ys[j + 1]!;
        const kind = x0 < 0 || x1 > W || y0 < 0 || y1 > H ? 2 : 1;
        if ((kind === 1 && pools !== null && pools.touches(x0, y0, x1, y1)) || (kind === 2 && this.hidden(x0, y0, x1, y1))) {
          on = 0;
          continue;
        }
        this.shore = kind === 2 && ((y1 <= 0 && seaPhase.coastN) || (y0 >= H && seaPhase.coastS));
        if (on !== kind) {
          pen.cut();
          if (kind === 1) pen.row(x0, y0, 0, 0, sea, x1, y0, 0, 0, sea);
          else pen.row(x0, y0, 0, 0, this.beyond(x0, y0), x1, y0, 0, 0, this.beyond(x1, y0));
        }
        if (kind === 1) pen.row(x0, y1, 0, 0, sea, x1, y1, 0, 0, sea);
        else pen.row(x0, y1, 0, 0, this.beyond(x0, y1), x1, y1, 0, 0, this.beyond(x1, y1));
        on = kind;
      }
    }
  }
}
