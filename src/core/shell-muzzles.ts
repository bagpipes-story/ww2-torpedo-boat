// 砲座から出る弾の絵（v0.10.1 IP1。ユーザーの実機の感想 2026-12-04「各艦艇機銃や砲撃の射出元が艦の中心から全部出ているため不自然です。」）: 世界の弾（core/shells の ShellState）は今のまま
// 船体の中心から飛び、着弾の点と秒も今のまま。絵の弾だけ、撃った時に砲口へのずれを付け、ずれを残りの飛ぶ秒に比例して 0 へ縮める（絵は砲口から着弾の点へ真っ直ぐ・同じ秒で着く）。
// 弾のプール 1 つに 1 つ（枠ごとの固定長の配列）。撃ち直された枠は着弾の点が変わるので見分ける（付けた時の着弾の点と比べる）。乱数を引かない・世界に書かない。
// Phaser 非依存・確保は作る時だけ（fire・draw は out に書く）。
import type { GunMounts, MountPoint, MountPose } from './gun-mounts';
import type { ShellState } from './shells';
import { radToDeg } from './units';

export class ShellMuzzles {
  /** 枠ごと: 口へのずれ（m）・付けた時の残りの飛ぶ秒・付けた時の着弾の点（撃ち直しの見分け。NaN は付けていない）・絵の向き（度。砲口から着弾の点へ） */
  private readonly ox: Float32Array;
  private readonly oy: Float32Array;
  private readonly l0: Float32Array;
  private readonly ix: Float64Array;
  private readonly iy: Float64Array;
  private readonly ang: Float32Array;
  /** 最後の fire の弾の向き（度。砲口から着弾の点へ。見つからなければ NaN）と砲の番号（砲口の火の向きと大きさ＝v0.13.16） */
  lastDeg = NaN;
  lastGun = -1;

  constructor(
    n: number,
    /** 砲座の表（無ければ口を付けない＝今のまま船体の中心から）。作った後に 1 回だけ置く */
    public mounts: GunMounts | null = null,
  ) {
    this.ox = new Float32Array(n);
    this.oy = new Float32Array(n);
    this.l0 = new Float32Array(n);
    this.ix = new Float64Array(n).fill(NaN);
    this.iy = new Float64Array(n).fill(NaN);
    this.ang = new Float32Array(n);
  }

  /** 枠 i の弾に口が付いている（付けた後に撃ち直されていない） */
  tagged(i: number, s: ShellState): boolean {
    return this.ix[i] === s.impactX && this.iy[i] === s.impactY;
  }

  /**
   * 発射の知らせの中（固定ステップ・launchShell の直後＝弾はまだ (x, y) から進んでいない）: (x, y) から出たばかりでまだ口の無い弾に撃ち手 shooter（姿勢 pose）の砲座を当て、
   * 砲口の点を out へ（閃光と火花の位置）。砲座の表が無い・弾が見つからなければ out は (x, y)
   */
  fire(out: MountPoint, shells: readonly ShellState[], x: number, y: number, shooter: number, pose: MountPose): MountPoint {
    out.x = x;
    out.y = y;
    const m = this.mounts;
    this.lastDeg = NaN;
    this.lastGun = -1;
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i]!;
      if (!s.active || s.x !== x || s.y !== y || this.tagged(i, s)) continue;
      this.lastGun = s.gunIndex;
      if (m === null) {
        this.lastDeg = radToDeg(Math.atan2(s.vx, -s.vy)); // 砲座の無い撃ち手は向きだけ（撃った順に見分けられない時は初めの弾の向き）
        return out;
      }
      m.muzzle(out, shooter, s.gunIndex, pose, s.impactX, s.impactY);
      this.set(i, s, out.x, out.y);
      this.lastDeg = this.ang[i]!;
      return out;
    }
    return out;
  }

  /**
   * 毎フレーム: 枠 i の弾の絵の位置を out へ、向き（度）を返す。口の無い弾（知らせの無い発射＝艇の砲の 2 つ目の組など）は pose があればここで砲座を当てる（閃光は無し）。
   * どちらも無ければ世界の弾の位置と向き（今のまま）
   */
  draw(out: MountPoint, i: number, s: ShellState, shooter: number, pose: MountPose | null): number {
    if (!this.tagged(i, s)) {
      const m = this.mounts;
      if (m === null || pose === null) {
        out.x = s.x;
        out.y = s.y;
        return radToDeg(Math.atan2(s.vx, -s.vy));
      }
      m.muzzle(out, shooter, s.gunIndex, pose, s.impactX, s.impactY);
      this.set(i, s, out.x, out.y);
    }
    const l0 = this.l0[i]!;
    const k = l0 > 0 ? Math.min(1, Math.max(0, s.leftS / l0)) : 0;
    out.x = s.x + this.ox[i]! * k;
    out.y = s.y + this.oy[i]! * k;
    return this.ang[i]!;
  }

  /** 枠 i の弾に口 (mx, my) を付ける（ずれ＝口 − 今の弾の位置） */
  private set(i: number, s: ShellState, mx: number, my: number): void {
    this.ox[i] = mx - s.x;
    this.oy[i] = my - s.y;
    this.l0[i] = s.leftS;
    this.ix[i] = s.impactX;
    this.iy[i] = s.impactY;
    this.ang[i] = radToDeg(Math.atan2(s.impactX - mx, -(s.impactY - my)));
  }
}
