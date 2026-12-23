// Result の一枚絵の場面（v0.13.6。純粋）: 終わり方だけから決める。絵は結果に書いてある事だけを見せる（敵の艦・敵の炎・敵機は描かない）。
import type { MissionEndReason } from './mission-flow';

/** home = 達成して帰る・cold = 帰ったが未達・sunk = 沈む・storm = 荒波で沈む・adrift = 漂流・grounded = 座礁 */
export type ResultSceneKind = 'home' | 'cold' | 'sunk' | 'storm' | 'adrift' | 'grounded';

export function resultSceneKind(achieved: boolean, returned: boolean, reason: MissionEndReason): ResultSceneKind {
  if (achieved) return 'home';
  if (returned) return 'cold';
  return reason === 'adrift' || reason === 'grounded' || reason === 'storm' ? reason : 'sunk';
}
