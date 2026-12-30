// 任務の戦闘の「手柄と痛手」の写し（v0.13.20。core/hud-telemetry の欄を書く）: 命中・撃沈の相手と場所、走っている魚雷が狙った艦とあと何秒、自艇への命中と撃った側の向き。
// systems/hud-telemetry が毎フレーム呼ぶ。世界は読むだけ（乱数なし・確保は作る時だけ）。隠す事: 不発・外れは言わない（狙った艦と秒は「撃った時に見えていた艦」だけで決まる）・目で見えなくなった艦の場所は出さない。
// 自艇への命中は世界の知らせ（scenes/mission-scene の onShellHit）だけ＝波の叩きつけ・火・座礁では出ない（前の試作は HP の減りを見て、暴風のたびに赤い弧が出た）。
import {
  RunClock, TARGET_BARGE, TARGET_BATTLESHIP, TARGET_DESTROYER, TARGET_HEAVY_CRUISER, TARGET_LIGHT_CRUISER, TARGET_PT, TARGET_TENDER, TARGET_TRANSPORT, bearingDeg, type HudTelemetry,
} from '../core/hud-telemetry';
import { aimMissDeg, meetS } from '../core/aim-pick';
import type { BoatTelemetry } from '../core/boat-telemetry';
import type { MissionWorld } from './mission-world';

const CLASS_CODE: Readonly<Record<string, number>> = {
  destroyer: TARGET_DESTROYER, battleship: TARGET_BATTLESHIP, heavy_cruiser: TARGET_HEAVY_CRUISER, light_cruiser: TARGET_LIGHT_CRUISER, seaplane_tender: TARGET_TENDER,
};
/** 自艇からこの m より遠い着弾は自艇の命中でない（僚艇の被弾も同じ知らせで来る） */
const OWN_HIT_M = 30;
/** 命中の点がこの m の内の艦のもの */
const STRIKE_M = 160;

export class StrikeFeed {
  private readonly run = new RunClock();
  private readonly hits: Uint8Array;
  private readonly sunk: Uint8Array;
  private bargesSunk = 0;
  private ptsSunk = 0;
  /** 狙った艦（隊の添字。−1 は無い）と、覚え直した回 */
  private aimed = -1;
  private shots = 0;
  /** 魚雷が当たった点（知らせが来たフレームだけ） */
  private struckX = NaN;
  private struckY = NaN;

  constructor(private readonly w: MissionWorld, private readonly t: HudTelemetry) {
    const n = w.destroyers ? w.destroyers.ships.length : 0;
    this.hits = new Uint8Array(n);
    this.sunk = new Uint8Array(n);
  }

  /** 世界の知らせ: 魚雷の命中（不発は出さない＝呼ばない）・撃破の爆発 */
  struck(x: number, y: number): void {
    this.struckX = x;
    this.struckY = y;
  }

  /** 世界の知らせ: 砲弾・爆弾・触雷が当たった。自艇のものだけ数え、撃った側の向きを探す: 砲弾を当てた艦 → 照らしている艦 → 見えている敵 → 来ている機（分からなければ NaN） */
  shellHit(x: number, y: number, b: BoatTelemetry): void {
    const { w, t } = this;
    const s = w.boat.state;
    if ((x - s.x) ** 2 + (y - s.y) ** 2 > OWN_HIT_M ** 2) return;
    t.hurtSeq++;
    const g = w.destroyers;
    const by = g ? g.hitBy : -1;
    if (g) g.hitBy = -1;
    if (g && by >= 0) t.hurtDeg = bearingDeg(g.ships[by]!.state.x - s.x, g.ships[by]!.state.y - s.y);
    else if (!Number.isNaN(b.planeDx) && b.planeDx * b.planeDx + b.planeDy * b.planeDy < 700 * 700) t.hurtDeg = bearingDeg(b.planeDx, b.planeDy);
    else if (b.enemySighted) t.hurtDeg = bearingDeg(b.enemyDx, b.enemyDy);
    else t.hurtDeg = NaN;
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
      let best = Infinity;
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
        t.hitBig = 1;
      }
      if (d.sinking && this.sunk[i] === 0) {
        this.sunk[i] = 1;
        this.sink(kind, x, y, 1);
      }
    }
  }
}
