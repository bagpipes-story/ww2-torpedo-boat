// 命中と撃沈の印の英語（v0.13.20。ui/stamp）。相手の名は core/hud-telemetry の TARGET_* の順
export const STAMP_EN = {
  hit: 'HIT!',
  sunk: 'SUNK!',
  kill: 'DESTROYED!',
  /** 見つかった瞬間（ui/sea-side の SPOTTED_JA） */
  seen: 'SEEN!',
  target: ['Destroyer', 'Transport', 'Battleship', 'Heavy cruiser', 'Light cruiser', 'Seaplane tender', 'Barge', 'Flagship'],
} as const;
