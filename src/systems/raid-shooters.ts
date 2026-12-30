// 殴り込みで魚雷を押した時に一緒に撃つ艇（v0.13.20）: 乗っている隊の戦える艇。海の上の「離せば出る線」（systems/boat-marks）が読む。使い回す表に詰めるだけ＝確保しない。
import { raidBoatActive } from '../core/raid-units';
import type { MarkBoat } from './boat-marks';
import type { RaidBattle } from './raid-battle';

export function raidSquadShooters(b: RaidBattle, armed = true): () => readonly MarkBoat[] {
  const out: MarkBoat[] = [];
  return () => {
    out.length = 0;
    const sq = b.boarded >= 0 ? b.w.squads[b.boarded] : undefined;
    if (sq) for (const bt of sq.boats) if (raidBoatActive(bt) && (!armed || bt.torpedoesLeft > 0)) out.push(bt.state);
    return out;
  };
}
