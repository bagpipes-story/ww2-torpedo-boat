// ストアの品の絵の表（v0.13.7）: config/store-gear-config の art の名 → 描き手。新しい品は store-gear-* に描き手を 1 つ足し、ここに 1 行足す（無ければ種類の印の木箱）。
// 描き手は 760 × 400 の箱（床の線 y 340）へ描く。呼ぶ側は透明な専用の Canvas を ctx.scale した物を渡す（縁の光が Canvas 全体を読むため、ほかの絵の上へは直に描かない）。
import type { StoreCat } from '../config/store-gear-config';
import { paintGun37, paintGun40 } from './store-gear-guns';
import { paintEngine, paintFuelTank, paintSmoke, paintSmokeFitted } from './store-gear-machines';
import { paintCrate, paintCrew, paintRadar } from './store-gear-misc';
import { paintTorpMk13, paintTorpRack6 } from './store-gear-torpedo';
import type { PenCtx } from './store-pen';

export { GEAR_BOX_H, GEAR_BOX_W, GEAR_FLOOR } from './store-pen';

export const STORE_GEAR_PAINTERS: Readonly<Record<string, (ctx: PenCtx) => void>> = {
  torp_mk13: paintTorpMk13,
  torp_rack6: paintTorpRack6,
  gun_37mm: paintGun37,
  gun_40mm: paintGun40,
  fuel_tank: paintFuelTank,
  engine_tuned: paintEngine,
  smoke_large: paintSmoke,
  smoke_fitted: paintSmokeFitted,
  radar_so: paintRadar,
  crew_veteran: paintCrew,
};

/** 品の絵を描く（art が '' か表に無ければ種類の木箱） */
export function paintStoreGear(ctx: PenCtx, art: string, cat: StoreCat): void {
  const paint = STORE_GEAR_PAINTERS[art];
  if (paint) paint(ctx);
  else paintCrate(ctx, cat);
}
