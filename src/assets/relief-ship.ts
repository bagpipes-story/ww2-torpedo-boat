// 艦の部品の並び（destroyer-plan・capital-plan）→ 高さの地図 → 絵の材料。船体（素材・段・木の甲板）→ 甲板の決まった物 → 甲板室（塔・煙突・後部をつなぐ 1 段高い床）→ 部品の順に置く。
// Phaser に依らない。起動時と殴り込みの戦闘の始めに 1 隻 1 回（毎フレームは呼ばない）。
import type { MatColor } from '../config/relief-art-config';
import { breakwaterOf, plankZoneOf } from './capital-kinds';
import { isCapitalKind } from './capital-plan';
import type { DestroyerPlan } from './destroyer-plan';
import type { ReliefWork } from './relief-bake';
import { newDistance } from './relief-edge';
import { ReliefField } from './relief-field';
import { dressDeck, placeDeckHouses, placeFittings } from './relief-fit';

import { carveHull, deckHeightAt, type HullSpec } from './relief-hull';
import { placePart } from './relief-parts';
import type { PartScale } from './relief-turret';

const US_KINDS: readonly string[] = ['fletcher', 'cleveland', 'baltimore', 'northcarolina', 'curtiss'];

export function shipHullSpec(plan: DestroyerPlan): HullSpec {
  const cap = isCapitalKind(plan.kind);
  const us = US_KINDS.includes(plan.kind);
  const big = plan.B > 55;
  const deckH = big ? 10 : cap ? 7.5 : 5;
  const st = plan.forecastle;
  return {
    L: plan.L, B: plan.B, hull: plan.hull, deckEdge: plan.deckEdge, deckH, sideW: big ? 3 : cap ? 2.3 : 1.75, camber: big ? 3 : cap ? 2 : 1.2, sheer: big ? 5 : cap ? 4 : 3,
    step: st ? [st[0], st[1] === 'notch' ? deckH * 0.28 : deckH * 0.24] : null,
    deck: cap || us ? 'plate' : 'lino', plankZone: cap && isCapitalKind(plan.kind) ? plankZoneOf(plan.kind) : null,
  };
}

/** 1 隻の絵の材料（d は 1 単位の画素・pad は余白の画素・w × h は余白を含む頁の画素） */
export function reliefShip(plan: DestroyerPlan, pal: readonly MatColor[], d: number, w: number, h: number, pad: number): ReliefWork {
  const F = new ReliefField(w, h, d, pad, pal);
  const dist = newDistance(F);
  const cap = isCapitalKind(plan.kind);
  const spec = shipHullSpec(plan);
  const big = plan.B > 55;
  carveHull(F, spec, dist);
  return { F, dist, dress };

  function dress(): void {
    const kind = plan.kind;
    dressDeck(F, spec, { breakwater: isCapitalKind(kind) ? breakwaterOf(kind) : null, anchorF: cap ? 0.085 : 0.075, wheel: big ? 3.1 : cap ? 1.9 : 1.15 });
    const k: PartScale = { u: big ? 1.3 : cap ? 1 : 0.78, deckAt: (y) => deckHeightAt(spec, y) + spec.camber, ijn: !US_KINDS.includes(kind), kind };
    placeDeckHouses(F, plan, k);
    for (const p of plan.parts) placePart(F, p, k);
    placeFittings(F, plan, k);
  }
}
