// 戦闘の画面の値を書く（v0.13.20。core/hud-telemetry の HudTelemetry）: systems/mission-telemetry が最後に毎フレーム呼ぶ。世界は読むだけ・確保しない（覚えは作る時の 1 個）。
import { interceptHeadingDeg } from '../core/torpedo-solver';
import type { MagazineParams, MagazineState } from '../core/magazine';
import {
  RunClock, TARGET_BARGE, TARGET_BATTLESHIP, TARGET_DESTROYER, TARGET_HEAVY_CRUISER, TARGET_LIGHT_CRUISER, TARGET_TENDER, TARGET_TRANSPORT, bearingDeg, createHudTelemetry, type HudTelemetry,
} from '../core/hud-telemetry';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { degToRad, mpsToKt } from '../core/units';
import type { MissionWorld } from './mission-world';

const CLASS_CODE: Readonly<Record<string, number>> = {
  destroyer: TARGET_DESTROYER, battleship: TARGET_BATTLESHIP, heavy_cruiser: TARGET_HEAVY_CRUISER, light_cruiser: TARGET_LIGHT_CRUISER, seaplane_tender: TARGET_TENDER,
};

export class HudTelemetryFeed {
  readonly t: HudTelemetry = createHudTelemetry();
  private readonly run = new RunClock();
  private readonly hits: Uint8Array;
  private readonly sunk: Uint8Array;
  private bargesSunk = 0;
  private lastHp: number;
  private readonly magP: MagazineParams | null;

  constructor(private readonly w: MissionWorld) {
    const n = w.destroyers ? w.destroyers.ships.length : 0;
    this.hits = new Uint8Array(n);
    this.sunk = new Uint8Array(n);
    this.lastHp = w.damage.hp;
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
    t.running = w.torpedoes.activeCount;
    t.fired = w.torpedoes.capacity - w.torpedoes.remaining;
    this.run.step(t.fired, t.running, w.stepTimeS, this.etaS(b));
    t.runLeftS = this.run.leftS;
    this.lookers(b);
    if (w.damage.hp < this.lastHp - 0.6) {
      t.hurtSeq++;
      t.hurtDeg = !Number.isNaN(t.litDeg) ? t.litDeg : b.enemySighted ? bearingDeg(b.enemyDx, b.enemyDy) : NaN;
    }
    this.lastHp = w.damage.hp;
    this.targets();
    if (w.hunt && w.hunt.flotilla.sunk > this.bargesSunk) {
      this.bargesSunk = w.hunt.flotilla.sunk;
      t.sinkSeq++;
      t.sinkKind = TARGET_BARGE;
    }
  }

  /** 今撃てば会合点に着くまでの実秒（目で見えている一番近い艦。いなければ NaN） */
  private etaS(b: BoatTelemetry): number {
    const { w } = this;
    if (!w.destroyers || !b.enemySighted || !w.setup.torpedoParams) return NaN;
    const e = w.enemy.focus(w.boat.state.x, w.boat.state.y);
    if (!e) return NaN;
    const v = w.setup.torpedoParams.speedMps;
    const h = degToRad(e.headingDeg);
    const vx = Math.sin(h) * e.speedMps;
    const vy = -Math.cos(h) * e.speedMps;
    const deg = interceptHeadingDeg(0, 0, v, b.enemyDx, b.enemyDy, vx, vy);
    if (deg === null) return NaN;
    // 会合の秒: |d + v t| = V t の小さい解（針路が解けた時だけ）
    const a = vx * vx + vy * vy - v * v;
    const bb = 2 * (b.enemyDx * vx + b.enemyDy * vy);
    const c = b.enemyDx * b.enemyDx + b.enemyDy * b.enemyDy;
    const disc = Math.sqrt(Math.max(0, bb * bb - 4 * a * c));
    return (-bb - disc) / (2 * a) / w.setup.timeScale;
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

  /** 艦ごとの命中と撃沈の増え */
  private targets(): void {
    const g = this.w.destroyers;
    const { t } = this;
    if (!g) return;
    for (let i = 0; i < g.ships.length; i++) {
      const d = g.ships[i]!;
      const kind = i === g.transportIndex ? TARGET_TRANSPORT : (CLASS_CODE[g.kits.classes?.[i] ?? 'destroyer'] ?? TARGET_DESTROYER);
      if (d.hitsTaken > this.hits[i]!) {
        this.hits[i] = d.hitsTaken;
        t.hitSeq++;
        t.hitKind = kind;
        t.hitN = d.hitsTaken;
        t.hitOf = d.spec.hitsToSink;
      }
      if (d.sinking && this.sunk[i] === 0) {
        this.sunk[i] = 1;
        t.sinkSeq++;
        t.sinkKind = kind;
      }
    }
  }
}
