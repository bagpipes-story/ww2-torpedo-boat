// 任務の戦闘の「手柄と痛手」の写し（v0.13.20。core/hud-telemetry の欄を書く）: 命中・撃沈の相手と場所、走っている魚雷が狙った艦とあと何秒、自艇への命中と撃った側の向き。
// systems/hud-telemetry が毎フレーム呼ぶ。世界は読むだけ（乱数なし・確保は作る時だけ）。隠す事: 不発・外れは言わない（狙った艦と秒は「撃った時に見えていた艦」だけで決まる）・目で見えなくなった艦の場所は出さない。
// 自艇への命中は世界の知らせ（scenes/mission-scene の onShellHit）だけ＝波の叩きつけ・火・座礁では出ない（前の試作は HP の減りを見て、暴風のたびに赤い弧が出た）。
// 撃たれた向きは、世界が言う出どころ（mission-world の lastHit）から決める＝沿岸砲の弾を、たまたま見えている大発の方と言わない。分からない物（触雷など）は向きの無い輪だけ。
import {
  RunClock, TARGET_BARGE, TARGET_BATTLESHIP, TARGET_DESTROYER, TARGET_HEAVY_CRUISER, TARGET_LIGHT_CRUISER, TARGET_PT, TARGET_ESCORT, TARGET_TENDER, TARGET_TRANSPORT, bearingDeg, tellLoss, type HudTelemetry,
} from '../core/hud-telemetry';
import { AIM_AWAY_DEG, aimMissDeg, meetS } from '../core/aim-pick';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { MissionEndReason } from '../core/mission-flow';
import type { MissionWorld } from './mission-world';
import type { ShoreBattery } from './shore-battery';

const CLASS_CODE: Readonly<Record<string, number>> = {
  destroyer: TARGET_DESTROYER, battleship: TARGET_BATTLESHIP, heavy_cruiser: TARGET_HEAVY_CRUISER, light_cruiser: TARGET_LIGHT_CRUISER, seaplane_tender: TARGET_TENDER,
};
/** 命中の点がこの m の内の艦のもの */
const STRIKE_M = 160;

export class StrikeFeed {
  private readonly run = new RunClock();
  private readonly hits: Uint8Array;
  private readonly sunk: Uint8Array;
  private bargesSunk = 0;
  private ptsSunk = 0;
  /** 味方の僚艇・揚陸の輸送船の沈没を言った */
  private escortLost = false;
  private shipLost = false;
  /** 狙った艦（隊の添字。−1 は無い）と、覚え直した回 */
  private aimed = -1;
  private shots = 0;
  /** 魚雷が当たった点（知らせが来たフレームだけ） */
  private struckX = NaN;
  private struckY = NaN;
  /** 沿岸砲（大発の狩りの砲台か、任務の砲台）と、数えた命中 */
  private readonly shores: readonly ShoreBattery[];
  private readonly shoreHits: Int32Array;

  constructor(private readonly w: MissionWorld, private readonly t: HudTelemetry) {
    const n = w.destroyers ? w.destroyers.ships.length : 0;
    this.hits = new Uint8Array(n);
    this.sunk = new Uint8Array(n);
    this.shores = w.hunt?.shores ?? w.shoreGuns?.shores ?? [];
    this.shoreHits = new Int32Array(this.shores.length);
  }

  /** 世界の知らせ: 魚雷の命中（不発は出さない＝呼ばない）・撃破の爆発 */
  struck(x: number, y: number): void {
    this.struckX = x;
    this.struckY = y;
  }

  /** 世界の知らせ: 砲弾・爆弾・触雷が自艇に当たった（僚艇の被弾も同じ知らせで来るが、出どころが無い＝数えない） */
  shellHit(b: BoatTelemetry): void {
    const why = this.w.lastHit;
    if (why === null) return;
    this.t.hurtSeq++;
    this.t.hurtDeg = this.sourceDeg(why, b);
  }
  /** 撃った側の方位（度。分からなければ NaN） */
  private sourceDeg(why: MissionEndReason, b: BoatTelemetry): number {
    const { w } = this;
    const s = w.boat.state;
    if (why === 'destroyed') {
      const g = w.destroyers;
      const by = g ? g.hitBy : -1;
      if (!g || by < 0) return NaN;
      g.hitBy = -1;
      return bearingDeg(g.ships[by]!.state.x - s.x, g.ships[by]!.state.y - s.y);
    }
    if (why === 'shore_battery') return this.shoreDeg(s.x, s.y);
    if (why === 'bombed' || why === 'air_strike') return Number.isNaN(b.planeDx) ? NaN : bearingDeg(b.planeDx, b.planeDy);
    if (why === 'barge_fire' || why === 'pt_fire') return b.enemySighted ? bearingDeg(b.enemyDx, b.enemyDy) : NaN;
    return NaN;
  }
  /** 今の 1 発を当てた砲台（命中の数が増えた物。世界は数えてから知らせる）の方位 */
  private shoreDeg(x: number, y: number): number {
    let deg = NaN;
    for (let i = 0; i < this.shores.length; i++) {
      const b = this.shores[i]!;
      if (b.state.hits === this.shoreHits[i]) continue;
      this.shoreHits[i] = b.state.hits;
      deg = bearingDeg(b.p.x - x, b.p.y - y);
    }
    return deg;
  }

  refresh(b: BoatTelemetry): void {
    const { w, t } = this;
    t.running = w.torpedoes.activeCount;
    t.fired = w.torpedoes.capacity - w.torpedoes.remaining;
    this.aim(b);
    this.ships();
    const boat = w.boat.state;
    const near = !Number.isNaN(this.struckX);
    if (w.hunt && w.hunt.flotilla.sunk > this.bargesSunk) {
      this.bargesSunk = w.hunt.flotilla.sunk;
      this.sink(TARGET_BARGE, near ? this.struckX : boat.x + b.enemyDx, near ? this.struckY : boat.y + b.enemyDy, 0);
    }
    if (w.pts && w.pts.section.sunk > this.ptsSunk) {
      this.ptsSunk = w.pts.section.sunk;
      if (near) this.sink(TARGET_PT, this.struckX, this.struckY, 0);
    }
    const e = w.escort?.state;
    if (e && e.sunk && !this.escortLost) {
      this.escortLost = true;
      tellLoss(t, TARGET_ESCORT, e.boat.x, e.boat.y);
    }
    const ship = w.landing?.state;
    if (ship && ship.sunk && !this.shipLost) {
      this.shipLost = true;
      tellLoss(t, TARGET_TRANSPORT, ship.state.x, ship.state.y);
    }
    this.struckX = this.struckY = NaN;
  }

  private sink(kind: number, x: number, y: number, big: number): void {
    const { t } = this;
    t.sinkSeq++;
    t.sinkKind = kind;
    t.sinkX = x;
    t.sinkY = y;
    t.sinkBig = big;
  }

  /** 狙った艦とあと何秒 */
  private aim(b: BoatTelemetry): void {
    const { w, t, run } = this;
    const g = w.destroyers;
    const s = w.boat.state;
    const tp = w.setup.torpedoParams;
    let pick = -1;
    if (g && tp && b.enemySighted && t.fired > run.count) {
      let best = AIM_AWAY_DEG;
      for (let i = 0; i < g.ships.length; i++) {
        if (!this.eyes(i)) continue;
        const miss = aimMissDeg(s.x, s.y, s.headingDeg, tp.speedMps, g.ships[i]!.state);
        if (miss < best) {
          best = miss;
          pick = i;
        }
      }
    }
    const eta = pick < 0 ? NaN : meetS(s.x, s.y, tp.speedMps, g!.ships[pick]!.state) / w.setup.timeScale;
    run.step(t.fired, t.running, w.stepTimeS, eta);
    if (run.shots !== this.shots) {
      this.shots = run.shots;
      this.aimed = pick;
    }
    const d = g && this.aimed >= 0 ? g.ships[this.aimed]! : null;
    if (d === null || d.sinking || d.out) this.aimed = -1;
    t.runLeftS = this.aimed < 0 ? NaN : run.leftS;
    t.aimOn = this.aimed >= 0 && run.leftS > 0 && this.eyes(this.aimed);
    if (t.aimOn && d) {
      t.aimX = d.state.x;
      t.aimY = d.state.y;
    }
  }

  /** 艦 i が今、目で見えている（絵が出ている距離・浮いている） */
  private eyes(i: number): boolean {
    const { w } = this;
    const d = w.destroyers!.ships[i]!;
    if (d.out || d.sinking) return false;
    const s = w.boat.state;
    return (d.state.x - s.x) ** 2 + (d.state.y - s.y) ** 2 <= w.visRange2;
  }

  /** 艦ごとの命中と撃沈の増え（場所は爆発の点。知らせが無ければ艦の真ん中） */
  private ships(): void {
    const g = this.w.destroyers;
    const { t } = this;
    if (!g) return;
    for (let i = 0; i < g.ships.length; i++) {
      const d = g.ships[i]!;
      const kind = i === g.transportIndex ? TARGET_TRANSPORT : (CLASS_CODE[g.kits.classes?.[i] ?? 'destroyer'] ?? TARGET_DESTROYER);
      const near = (d.state.x - this.struckX) ** 2 + (d.state.y - this.struckY) ** 2 < STRIKE_M ** 2;
      const x = near ? this.struckX : d.state.x;
      const y = near ? this.struckY : d.state.y;
      if (d.hitsTaken > this.hits[i]!) {
        this.hits[i] = d.hitsTaken;
        t.hitSeq++;
        t.hitKind = kind;
        t.hitN = d.hitsTaken;
        t.hitOf = d.spec.hitsToSink;
        t.hitX = x;
        t.hitY = y;
      }
      if (d.sinking && this.sunk[i] === 0) {
        this.sunk[i] = 1;
        this.sink(kind, x, y, 1);
      }
    }
  }
}
