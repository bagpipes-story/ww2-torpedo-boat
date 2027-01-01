// 殴り込みの戦闘の「手柄と痛手」の写し（v0.13.20）: 任務の systems/strike-feed と同じ欄（core/hud-telemetry）を、殴り込みの世界から書く。印は乗っている隊の手柄と旗艦だけ大きく、ほかの隊が沈めた護衛は小さく。
// 知らせは世界の見た目の口（systems/raid-fx-bridge）が呼ぶ。走っている魚雷と狙った艦は乗っている隊の物だけ。世界は読むだけ（乱数なし・確保は作る時だけ）。敵の艦はどれも見えている戦い（殴り込みの決め）。
import { AIM_AWAY_DEG, aimMissDeg, meetS } from '../core/aim-pick';
import {
  TARGET_BATTLESHIP, TARGET_DESTROYER, TARGET_FLAGSHIP, TARGET_HEAVY_CRUISER, TARGET_LIGHT_CRUISER, TARGET_TENDER, bearingDeg, createHudTelemetry, tellLoss, type HudTelemetry,
} from '../core/hud-telemetry';
import { SP_RUN, bombInAir } from '../core/seaplane';
import { RAID_FLAGSHIP, type RaidWorld } from '../core/raid-types';
import { raidLeaderOf } from '../core/raid-manual';

/** 護衛の艦種の番号（core/raid-events の RAID_SHIP_CLASS_IDS）→ 印の名 */
export const RAID_CLASS_TARGET: readonly number[] = [TARGET_DESTROYER, TARGET_LIGHT_CRUISER, TARGET_HEAVY_CRUISER, TARGET_BATTLESHIP, TARGET_TENDER];
/** 友軍艦の段（core/raid-refit の RAID_TIER_*: 駆逐艦・軽巡・重巡・戦艦・水上機母艦）→ 印の名 */
export const RAID_TIER_TARGET: readonly number[] = [TARGET_DESTROYER, TARGET_LIGHT_CRUISER, TARGET_HEAVY_CRUISER, TARGET_BATTLESHIP, TARGET_TENDER];
/** 着弾がこの m の内の艇の物 */
const OWN_HIT_M = 25;

export class RaidStrikeFeed {
  readonly t: HudTelemetry = createHudTelemetry();
  /** 乗っている隊（−1 は無い） */
  private squad = -1;
  private readonly seen: Uint8Array;
  private aimed = -1;
  private etaAtS = NaN;
  private launchS = -Infinity;

  constructor(private readonly w: RaidWorld) {
    this.seen = new Uint8Array(w.torpedoes.length);
  }

  private kindOf(ship: number): number {
    return ship === RAID_FLAGSHIP ? TARGET_FLAGSHIP : (RAID_CLASS_TARGET[this.w.ships[ship]!.kit.classCode] ?? TARGET_DESTROYER);
  }

  /** 魚雷が艦に当たった（数える前）: 撃ったのが乗っている隊か、相手が旗艦なら大きい印。ほかの隊が護衛に当てた分は出さない（爆発で分かる） */
  torpedoHit(ship: number, x: number, y: number, dud: boolean, n: number, of: number): void {
    if (dud) return;
    const { w, t } = this;
    let own = false;
    for (let i = 0; i < w.torpedoes.length && !own; i++) {
      const q = w.torpedoes[i]!;
      const u = w.torpedoOwner[i]!;
      own = q.x === x && q.y === y && u < w.boats.length && w.boats[u]!.squad === this.squad;
    }
    if (!own && ship !== RAID_FLAGSHIP) return;
    t.hitSeq++;
    t.hitKind = this.kindOf(ship);
    t.hitN = n;
    t.hitOf = ship === RAID_FLAGSHIP ? of : 0;
    t.hitX = x;
    t.hitY = y;
    this.ownShip = own ? ship : this.ownShip;
  }
  private ownShip = -1;

  shipSinking(ship: number): void {
    const { t } = this;
    const s = this.w.ships[ship]!.state;
    t.sinkSeq++;
    t.sinkKind = this.kindOf(ship);
    t.sinkX = s.x;
    t.sinkY = s.y;
    t.sinkBig = ship === RAID_FLAGSHIP || ship === this.ownShip ? 1 : 0;
  }

  /** 友軍艦が沈み始めた（青い「沈没」。艇の沈没は上の 1 行だけ） */
  allySunk(ally: number): void {
    const a = this.w.allies[ally]!;
    tellLoss(this.t, RAID_TIER_TARGET[a.tier] ?? TARGET_DESTROYER, a.state.x, a.state.y);
  }

  /** 砲弾・爆弾の着弾: 乗っている隊の艇に当たった物だけ。向きは、その艇を狙っている一番近い艦（爆弾は分からない） */
  shellHit(x: number, y: number, bomb: boolean): void {
    const { w, t } = this;
    const sq = this.squad >= 0 ? w.squads[this.squad] : undefined;
    if (!sq) return;
    for (const b of sq.boats) {
      if ((b.state.x - x) ** 2 + (b.state.y - y) ** 2 > OWN_HIT_M ** 2) continue;
      t.hurtSeq++;
      t.hurtDeg = bomb ? NaN : this.shooterDeg(b.unit, b.state.x, b.state.y);
      return;
    }
  }
  private shooterDeg(unit: number, x: number, y: number): number {
    let best = Infinity;
    let deg = NaN;
    for (const s of this.w.ships) {
      if (s.sinking) continue;
      const d = (s.state.x - x) ** 2 + (s.state.y - y) ** 2 + (s.target === unit ? 0 : 1e9);
      if (d >= best) continue;
      best = d;
      deg = bearingDeg(s.state.x - x, s.state.y - y);
    }
    return deg;
  }

  /** 毎フレーム（世界を進めた後） */
  update(squad: number): void {
    const { w, t } = this;
    if (squad !== this.squad) {
      this.squad = squad;
      this.aimed = -1;
      this.etaAtS = NaN;
    }
    t.running = 0;
    for (let i = 0; i < w.torpedoes.length; i++) {
      const q = w.torpedoes[i]!;
      if (!q.active) {
        this.seen[i] = 0;
        continue;
      }
      const u = w.torpedoOwner[i]!;
      const own = u < w.boats.length && w.boats[u]!.squad === squad;
      if (this.seen[i] === 0) {
        this.seen[i] = 1;
        if (own && (w.nowS - this.launchS > 2 || this.aimed < 0)) this.launched(q.x, q.y, q.baseHeadingDeg);
        if (own) this.launchS = w.nowS;
      }
      if (own) t.running++;
    }
    const s = this.aimed >= 0 ? w.ships[this.aimed]! : null;
    if (s === null || s.sinking || t.running === 0) this.aimed = -1;
    const left = this.aimed < 0 ? NaN : Math.max(0, this.etaAtS - w.nowS);
    t.runLeftS = left;
    t.aimOn = left > 0;
    if (t.aimOn) {
      t.aimX = s!.state.x;
      t.aimY = s!.state.y;
    }
  }

  /** 斉射の 1 本目: 向きが一番近い艦を「狙った艦」に（どの艦からも大きく外れていれば無し） */
  private launched(x: number, y: number, headingDeg: number): void {
    const { w } = this;
    const v = w.setup.torpedo.speedMps;
    let best = AIM_AWAY_DEG;
    this.aimed = -1;
    for (const s of w.ships) {
      if (s.sinking) continue;
      const miss = aimMissDeg(x, y, headingDeg, v, s.state);
      if (miss >= best) continue;
      best = miss;
      this.aimed = s.index;
    }
    if (this.aimed >= 0) this.etaAtS = w.nowS + meetS(x, y, v, w.ships[this.aimed]!.state) / w.setup.timeScale;
  }

  /** 乗っている隊への 2 つの警告の危険がまだ続いているか（1 爆撃進路か落下中・2 照明弾の光の中・0 なし） */
  airDanger(): number {
    const { air } = this.w;
    if (air === null || this.squad < 0) return 0;
    for (let i = 0; i < air.sorties.length; i++) {
      const s = air.sorties[i]!;
      if (s.squad === this.squad && (s.state.phase === SP_RUN || bombInAir(s.state.ordnance))) return 1;
    }
    const lead = raidLeaderOf(this.w.squads[this.squad]!);
    return lead !== null && air.lit[lead.unit] === 1 ? 2 : 0;
  }
}
