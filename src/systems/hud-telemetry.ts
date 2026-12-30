// 戦闘の画面の値を書く（v0.13.20。core/hud-telemetry の HudTelemetry）: systems/mission-telemetry が最後に毎フレーム呼ぶ。世界は読むだけ・確保しない（覚えは作る時の 1 個）。
import type { MagazineParams, MagazineState } from '../core/magazine';
import { bearingDeg, createHudTelemetry, type HudTelemetry } from '../core/hud-telemetry';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { mpsToKt } from '../core/units';
import type { MissionWorld } from './mission-world';
import { StrikeFeed } from './strike-feed';

export class HudTelemetryFeed {
  readonly t: HudTelemetry = createHudTelemetry();
  /** 命中・撃沈・狙った艦・自艇の被弾（systems/strike-feed） */
  readonly strikes: StrikeFeed;
  private readonly magP: MagazineParams | null;

  constructor(private readonly w: MissionWorld) {
    this.strikes = new StrikeFeed(w, this.t);
    this.magP = w.hunt?.g.magazine ?? w.pts?.gun?.g.magazine ?? w.arms?.magazineParams ?? null;
    const t = this.t;
    t.stopKt = mpsToKt(w.params.stopMaxMps);
    t.silentKt = mpsToKt(w.params.silentMaxMps);
    t.cruiseKt = mpsToKt(w.params.cruiseMaxMps);
    t.maxKt = mpsToKt(w.params.speedMaxMps);
  }

  /** いま使っている弾倉（主兵装の砲か、艦と機への新しい道） */
  private magazine(): MagazineState | null {
    const { w } = this;
    return w.hunt?.mag ?? w.pts?.gun?.state ?? w.arms?.mag ?? null;
  }

  refresh(b: BoatTelemetry): void {
    const { w, t } = this;
    const m = this.magazine();
    const mp = this.magP;
    t.magMax = m && mp ? Math.max(mp.rounds, m.magLeft, t.magMax) : 0;
    t.magLeft = m ? Math.max(0, m.magLeft) : 0;
    t.reload01 = m && mp && m.reloadLeftS > 0 ? 1 - m.reloadLeftS / mp.reloadS : NaN;
    t.douse01 = b.onFire && b.extinguishHoldS > 0 ? Math.min(1, w.extinguishHeldS / b.extinguishHoldS) : 0;
    this.strikes.refresh(b);
    this.lookers(b);
  }


  /** 照らしている艦の方位と、見失うまでの残り */
  private lookers(b: BoatTelemetry): void {
    const { w, t } = this;
    const g = w.destroyers;
    t.litDeg = NaN;
    t.hold01 = b.playerDetected ? 1 : 0;
    if (!g) return;
    let hold = 0;
    for (let i = 0; i < g.ships.length; i++) {
      const d = g.ships[i]!;
      if (d.out) continue;
      if (d.ai.playerDetected) hold = Math.max(hold, d.ai.detectHoldLeftS);
      if (b.illuminated && g.lightOnPlayer(i)) t.litDeg = bearingDeg(d.state.x - w.boat.state.x, d.state.y - w.boat.state.y);
    }
    if (b.playerDetected && w.vis.detectHoldS > 0) t.hold01 = Math.min(1, hold / w.vis.detectHoldS);
  }
}
