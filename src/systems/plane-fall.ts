// 撃ち落とされた機の落ちる道（絵だけ。Phaser に依らない）: 火の尾（systems/explosion-fx の plane）と、回りながら落ちる機の絵（systems/world-arms）が同じ道を同じ秒に通る＝燃えていない機が残って火だけが飛んでいかない。
// 左右どちらへ落ちるかは撃たれた点から決まる（乱数を引かない＝2 つの側が同じ答えになる）。§7: 確保しない。

/** 火の尾の数と、その間の秒・落ち切る（海に着く）秒 */
export const PLANE_FALL_N = 8;
export const PLANE_FALL_STEP_S = 0.13;
export const PLANE_FALL_S = PLANE_FALL_N * PLANE_FALL_STEP_S + 0.12;

const side = (x: number, y: number): number => ((Math.floor(x * 0.37) + Math.floor(y * 0.61)) & 1) === 0 ? 1 : -1;

/** (x, y) で撃たれて s 秒の所（m）: 弧を描いて横へ、落ちる分だけ画面の下へ。海に着いたらそこで止まる */
export function planeFallInto(out: { x: number; y: number }, x: number, y: number, s: number): void {
  const k = Math.min(PLANE_FALL_N, Math.max(0, s / PLANE_FALL_STEP_S));
  out.x = x + side(x, y) * (4 * k + 0.8 * k * (k + 1));
  out.y = y + 5 * k + 0.55 * k * (k + 1);
}
