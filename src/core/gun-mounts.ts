// 艦艇の砲座（v0.10.1 IP1。ユーザーの実機の感想 2026-12-04「各艦艇機銃や砲撃の射出元が艦の中心から全部出ているため不自然です。」）: 1 つの船体の絵の砲座の表（世界の m）と、
// 1 発ごとに撃つ砲座を選んで砲口の点を出す（見た目だけ。世界の弾・乱数・当たりには触らない＝世界は今のまま船体の中心から撃つ）。
// 表は config/gun-mount-art-config の形ごとの組（割合）を、作る時に 1 回だけ絵の長さ L・幅 B（世界の m）と砲の id の並び（gunIndex の順）で解く。
// 選び方: 砲（gunIndex）の砲座のうち、的の相対方位が射界に入る物を順に回す（一斉射が何基かの砲塔から出る）。入る物が無ければ的の側へ一番出ている砲座。
// 砲口は砲座の中心から的の方へ砲口までの長さ（的へ向けた砲身の先）。撃ち手が何隻かいる表（米PT の隊・大発・殴り込みの艇）は撃ち手ごとに回す番を持つ。
// Phaser 非依存・確保は作る時だけ（muzzle は out に書く）。
import { MOUNT_ARCS, type MountGroup } from '../config/gun-mount-art-config';
import { degToRad, radToDeg, wrapDeg180 } from './units';

/** 位置（世界の m） */
export interface MountPoint {
  x: number;
  y: number;
}

/** 撃ち手の姿勢（BoatState がそのまま満たす。向きは北 0・右回りの度） */
export interface MountPose {
  readonly x: number;
  readonly y: number;
  readonly headingDeg: number;
}

/** 解いた砲座の表（1 つの船体の絵）。砲座ごと: along は艦首へ＋・across は右舷へ＋（m）・射界の中心と半幅（度）・砲口までの長さ（m）。砲（gunIndex）ごとの砲座の範囲 [from, from + count) */
export interface GunMountTable {
  readonly along: Float32Array;
  readonly across: Float32Array;
  readonly arcMid: Float32Array;
  readonly arcHalf: Float32Array;
  readonly reach: Float32Array;
  readonly from: Int16Array;
  readonly count: Int16Array;
}

/** 砲の id → 組の番号（表に無い id は 0 番の砲なら最初の組・ほかは最後の組。組が無ければ −1） */
export function mountGroupOf(groups: readonly MountGroup[], id: string, gunIndex: number): number {
  for (let k = 0; k < groups.length; k++) if (groups[k]!.guns.includes(id)) return k;
  if (groups.length === 0) return -1;
  return gunIndex === 0 ? 0 : groups.length - 1;
}

/** 形の組と絵の長さ L・幅 B（m）と砲の id の並び（gunIndex の順）から表を解く（作る時に 1 回） */
export function buildGunMountTable(groups: readonly MountGroup[], gunIds: readonly string[], L: number, B: number): GunMountTable {
  let n = 0;
  const pick: number[] = [];
  for (let g = 0; g < gunIds.length; g++) {
    const k = mountGroupOf(groups, gunIds[g]!, g);
    pick.push(k);
    if (k >= 0) n += groups[k]!.mounts.length;
  }
  const t: GunMountTable = {
    along: new Float32Array(n), across: new Float32Array(n), arcMid: new Float32Array(n), arcHalf: new Float32Array(n), reach: new Float32Array(n),
    from: new Int16Array(gunIds.length), count: new Int16Array(gunIds.length),
  };
  let m = 0;
  for (let g = 0; g < gunIds.length; g++) {
    const k = pick[g]!;
    t.from[g] = m;
    if (k < 0) continue;
    for (const [f, x, arc, reach] of groups[k]!.mounts) {
      t.along[m] = (0.5 - f) * L;
      t.across[m] = x * B;
      t.arcMid[m] = MOUNT_ARCS[arc][0];
      t.arcHalf[m] = MOUNT_ARCS[arc][1];
      t.reach[m] = reach;
      m++;
    }
    t.count[g] = m - t.from[g]!;
  }
  return t;
}

/** 砲座の表と撃ち手ごとの回す番（撃ち手 shooters 隻 × 砲） */
export class GunMounts {
  /** 撃ち手 × 砲ごとの次に試す砲座（範囲の中の番号） */
  private readonly next: Int16Array;
  private readonly guns: number;

  constructor(readonly t: GunMountTable, readonly shooters = 1) {
    this.guns = t.from.length;
    this.next = new Int16Array(Math.max(1, shooters) * Math.max(1, this.guns));
  }

  /**
   * 砲口の点を out へ（撃ち手 shooter の砲 gun が、姿勢 pose の船体から (tx, ty) の方へ 1 発）: 射界に入る砲座を順に回し、入る物が無ければ的の側へ一番出ている砲座。
   * 砲座の無い砲（表に無い・範囲の外の番号）は船体の中心
   */
  muzzle(out: MountPoint, shooter: number, gun: number, pose: MountPose, tx: number, ty: number): MountPoint {
    const t = this.t;
    const n = gun >= 0 && gun < this.guns ? t.count[gun]! : 0;
    if (n <= 0) {
      out.x = pose.x;
      out.y = pose.y;
      return out;
    }
    const from = t.from[gun]!;
    const h = degToRad(pose.headingDeg);
    const sh = Math.sin(h);
    const ch = Math.cos(h);
    const dx = tx - pose.x;
    const dy = ty - pose.y;
    // 艦首の向き (sin h, −cos h)・右舷の向き (cos h, sin h) の成分 → 艦首から右回りの相対方位
    const fwd = dx * sh - dy * ch;
    const stb = dx * ch + dy * sh;
    const rel = radToDeg(Math.atan2(stb, fwd));
    const slot = (shooter >= 0 && shooter < this.shooters ? shooter : 0) * this.guns + gun;
    const start = this.next[slot]! % n;
    let m = -1;
    for (let k = 0; k < n; k++) {
      const j = (start + k) % n;
      const i = from + j;
      if (Math.abs(wrapDeg180(rel - t.arcMid[i]!)) <= t.arcHalf[i]!) {
        m = i;
        this.next[slot] = (j + 1) % n;
        break;
      }
    }
    if (m < 0) {
      // 射界に入る砲座が無い: 的の側へ一番出ている砲座（艦首・右舷の成分への射影が最大）
      let best = -Infinity;
      for (let i = from; i < from + n; i++) {
        const p = t.along[i]! * fwd + t.across[i]! * stb;
        if (p > best) {
          best = p;
          m = i;
        }
      }
    }
    const a = t.along[m]!;
    const c = t.across[m]!;
    let x = pose.x + a * sh + c * ch;
    let y = pose.y - a * ch + c * sh;
    const ex = tx - x;
    const ey = ty - y;
    const d = Math.sqrt(ex * ex + ey * ey);
    const r = t.reach[m]!;
    if (d > r) {
      x += (ex / d) * r;
      y += (ey / d) * r;
    }
    out.x = x;
    out.y = y;
    return out;
  }
}
