// この任務の岸の線の一覧（systems/coast-fx が作った時に置き、消える時に空にする）: 着弾の絵（systems/splash-pool）が、陸に落ちた弾で土煙を上げる（水柱を立てない）ために読む。見た目だけ。何も import しない。§7: 確保しない。
export interface LandLine { readonly y: number; readonly x0: number; readonly x1: number; /** 陸が線の北（y の小さい側）か */ readonly north: boolean }

const NONE: readonly LandLine[] = [];
let lines: readonly LandLine[] = NONE;
/** y は波打ち際 */
export function setLandLines(l: readonly LandLine[] | null): void {
  lines = l ?? NONE;
}

/** 世界の点が、岸の線の陸の側か */
export function onLand(x: number, y: number): boolean {
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (x >= l.x0 && x <= l.x1 && (l.north ? y < l.y : y > l.y)) return true;
  }
  return false;
}
