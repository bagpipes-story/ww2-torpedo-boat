// 任務の値から陸の岸の一覧を作る（v0.13.17。Phaser に依らない・世界は読むだけ）。岸 1 本ごとに 場所の表・避ける物・種。形を解く（重い）のは assets/land-plan。
import { ART_SEED_LAND } from '../config/land-art-config';
import { shorePlaceOf } from '../config/land-place-config';
import type { LandShorePlace } from '../config/land-place-types';
import { LAND_BEYOND } from '../config/sea-art-config';
import type { ConvoyParams } from '../core/convoy';
import { avoidList, type LandAvoid } from './land-avoid';

/** 岸の 1 辺（config/shores-mission-data の ShoreSide が形で満たす）: 陸の幅・名の字・切れ目 */
export interface ShoreSideView {
  readonly landM: number;
  readonly labels: readonly { readonly labelJa: string; readonly x: number }[];
  readonly gaps: readonly { readonly x0: number; readonly x1: number }[];
}
/** 陸を読む世界の値（WorldSetup が満たす） */
export interface LandSource {
  readonly mission: {
    readonly id: string;
    readonly moon: 'dark' | 'half' | 'full' | 'day';
    readonly bounds: { readonly width: number; readonly height: number };
    readonly coast: { readonly landM: number; readonly label: string } | null;
    readonly shallows?: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[];
  };
  readonly playerStart?: { readonly x: number; readonly y: number };
  readonly evac?: { readonly params: { readonly shelters: readonly { readonly x: number; readonly y: number; readonly kind: number }[] }; readonly raid: { readonly northShoreLabelJa: string } };
  readonly shores?: { readonly north: ShoreSideView; readonly south: ShoreSideView };
  readonly shoreBatteries: readonly { readonly x: number; readonly y: number; readonly gun: { readonly id: string } }[];
  readonly convoy?: { readonly params: ConvoyParams } | null;
  /** 暗い岸を背に（config/backdrop-mission-data。us_06 だけ） */
  readonly backdrop?: unknown;
  readonly landing?: { readonly params: { readonly x: number; readonly y: number; readonly headingDeg: number } };
}
export interface LandShore {
  readonly key: string;
  readonly seed: number;
  readonly place: LandShorePlace;
  readonly north: boolean;
  /** 論理の岸の線の y と陸の側（南 1・北 −1） */
  readonly y: number;
  readonly sign: 1 | -1;
  /** 海域の幅と、絵が 1 周する長さ m（ふつうは幅そのもの＝縁の外は反対の端の続き。左の端に陸が無い岸は、右の縁の外までを焼く） */
  readonly width: number;
  readonly period: number;
  readonly gaps: readonly { readonly x0: number; readonly x1: number }[];
  /** 縁の外（左・右）へ陸が続くか */
  readonly left: boolean;
  readonly right: boolean;
  readonly avoid: readonly LandAvoid[];
  /** 岸に浅瀬の絵（systems/shoal-fx）が付いている任務: 水の底は浅瀬の絵の続きに任せる */
  readonly shoal: boolean;
  /** 際を「暗い岸を背に」の黒い尾根にする岸か（assets/land-dark-shore） */
  readonly dark: boolean;
}

/** 任務の岸の一覧（岸の無い任務は空） */
export function landShores(s: LandSource): LandShore[] {
  const { id, bounds, coast, shallows } = s.mission;
  const { width, height } = bounds;
  const out: LandShore[] = [];
  const seed = ART_SEED_LAND + ([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973);
  const onShoal = (shallows ?? []).some((r) => r.w >= width && r.y + r.h >= height);
  const add = (north: boolean, gaps: LandShore['gaps']): void => {
    const left = !gaps.some((g) => g.x0 <= 0);
    const right = !gaps.some((g) => g.x1 >= width);
    const avoid = avoidList(s, north);
    const place = shorePlaceOf(id, north);
    out.push({
      key: `${id}-${north ? 'n' : 's'}-${avoid.filter((a) => a.kind === 'gun').map((a) => Math.round(a.x)).join('.')}${!north && s.backdrop !== undefined ? 'd' : ''}`, seed: seed + (north ? 500 : 0), place, north, y: north ? 0 : height, sign: north ? -1 : 1,
      width, period: left || !right ? width : width + LAND_BEYOND.fadeM, gaps, left, right, avoid, shoal: !north && onShoal, dark: !north && s.backdrop !== undefined,
    });
  };
  const open = (g: LandShore['gaps']): boolean => g.reduce((a, q) => a + q.x1 - q.x0, 0) < width;
  if (coast) {
    add(false, []);
    if (s.evac) add(true, []);
  }
  if (s.shores) {
    if (open(s.shores.north.gaps)) add(true, s.shores.north.gaps);
    if (open(s.shores.south.gaps)) add(false, s.shores.south.gaps);
  }
  return out;
}

export interface LandSpan { readonly y: number; readonly x0: number; readonly x1: number; readonly north: boolean }
/** 岸の線ごとの陸の区間（縁の外へ beyond m まで）: 陸に落ちた弾の土煙（systems/land-near）・境界の線を引かない所（entities/sea）が読む */
export function landLines(s: LandSource, beyond: number): LandSpan[] {
  return landShores(s).flatMap((h) => {
    const cut = [h.left ? 0 - beyond : 0, ...h.gaps.flatMap((g) => [g.x0, g.x1]), h.right ? h.width + beyond : h.width];
    const out: LandSpan[] = [];
    for (let i = 0; i + 1 < cut.length; i += 2) if (cut[i + 1]! > cut[i]!) out.push({ y: h.y, x0: cut[i]!, x1: cut[i + 1]!, north: h.north });
    return out;
  });
}

/** 右の縁の外へ続ける絵のずれ m（x の絵は x − ずれ から取る）。水道のある岸（左の端にも陸がある）は水道の先の陸から取る。0 は 1 周ぶん（period）そのもの＝継ぎ目なし */
export function beyondShift(sh: LandShore): number {
  if (!sh.right || !sh.left || sh.gaps.length === 0) return 0;
  return sh.width - Math.ceil(Math.max(...sh.gaps.map((q) => q.x1)) + 320);
}
