// 左右の safe-area へはみ出して描く幅（論理 px・片側）。config/game-config が起動の時に 1 回だけ入れる（無い端末・試験は 0＝今までと同じ画面）。
// 何も import しない（game-config を偽物に替える試験でも 0 のまま動く）。
export const SCREEN_BLEED = { x: 0 };
