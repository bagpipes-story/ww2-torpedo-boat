// 海域の縁の線を引かない区間（v0.13.17。entities/sea が読む）: 岸の絵が海に続く所。水道の切れ目では、丸い岬の描いた波打ち際が縁の線のそばへ来る所まで線を続ける（何も無い海の真ん中で艇が止まって見えない）。
import { LAND_GRID_M } from '../config/land-art-config';
import { LandLooks } from './land-looks';
import { LandShape } from './land-shape';
import { landLines, landShores, type LandSource, type LandSpan } from './land-source';

/** 縁の線からこの奥行き m に陸が描いてあれば、岸が見えている */
const SHORE_SEEN_M = 30;

export function coastSpans(s: LandSource): LandSpan[] {
  const shores = landShores(s);
  return landLines(s, 0).map((l) => {
    const sh = shores.find((q) => q.north === l.north)!;
    if (sh.gaps.length === 0) return l;
    const shape = new LandShape(sh, new LandLooks(sh.place, sh.period)), row = new Float32Array(shape.wander.length);
    shape.row(SHORE_SEEN_M, row, 0);
    /** 切れ目の端 x から向き dir へ、陸の見える所まで */
    const trim = (x: number, dir: 1 | -1, end: number): number => {
      let i = Math.round(x / LAND_GRID_M);
      while (row[i]! <= 0 && (end - i * LAND_GRID_M) * dir > 0) i += dir;
      return i * LAND_GRID_M;
    };
    let { x0, x1 } = l;
    for (const g of sh.gaps) {
      if (g.x1 === x0) x0 = trim(x0, 1, l.x1);
      if (g.x0 === x1) x1 = trim(x1, -1, l.x0);
    }
    return { ...l, x0, x1 };
  });
}
