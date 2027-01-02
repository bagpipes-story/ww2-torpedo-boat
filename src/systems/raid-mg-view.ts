// 殴り込みモード（v0.10.1 S1a）の艇の機銃の曳光弾（絵だけ）: 閃光の時計（RaidBoat.flashLeftS。陽動の役＝core/raid-decoy と、人の操縦の［機銃］＝core/raid-manual の raidManualGun が書く）が
// 残っている艇から、最寄りの沈んでいない敵の艦の方へ曳光弾を流す。殴り込みの世界に艇の弾は無い（機銃は艦に効かず、閃光で doctrines.decoy の flash_reveal_m の内の敵に見つかるだけ）ので、
// 絵の時計（実秒）で動かす。間隔・弾の速さ・消える距離は艇の gun_battery（boats.json）の速い組（発射速度の一番多い組）と range_m（弾は任務と同じく game 秒＝× time_scale で飛ぶ）。
// 散らばりは発の通し番号の hash（core/damage-smoke の smokeHash01。乱数は引かない＝世界の系列に触らない）。§7: Image は作る時だけ（RAID_MG_TRACER_POOL）・毎フレームは位置だけ。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 曳光弾は艇の絵の銃座から（速い組の銃座のうち敵の艦の側を向く物を艇ごとに順に。systems/mount-shells）。
// v0.10.4 S2b（ユーザーの要望「機銃の優先順位は水上機にしてください」）: 乗っている隊の機銃が水上機を撃っている間（core/raid-air の raidAaAim）は、その機の方へ流す（いなければ今までどおり最寄りの艦）。
// v0.10.4 IP4（ユーザーの決め U-A15「900mでお願いします」→「やっぱり800mにしてください」）: 機を撃つ弾は機銃が機を撃てる距離（data の enemy.air.aa_range_m）まで飛ぶ（艦の方へ流す弾は今までどおり range_m で消える）
import type Phaser from 'phaser';
import { MUZZLE_MG_FAR } from '../config/fire-art-config';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS } from '../config/game-config';
import { getBoatRecord, type GameData } from '../config/game-data';
import { GUN_TRACER_TINT } from '../config/hunt-config';
import { RAID_MG_FLASH_MM, RAID_MG_SPAWN_MAX_PER_FRAME, RAID_MG_SPREAD_DEG, RAID_MG_TRACER_POOL } from '../config/raid-art-config';
import type { BoatState } from '../core/boat-motion';
import { smokeHash01 } from '../core/damage-smoke';
import { gunBatteryParamsFromData, isGunBatteryDataRecord } from '../core/gun-battery';
import type { GunMounts, MountPoint } from '../core/gun-mounts';
import { raidAaAim } from '../core/raid-air-aa';
import { raidRocketFlash } from '../core/raid-rockets';
import { RAID_END_NONE, type RaidWorld } from '../core/raid-types';
import { raidBoatActive } from '../core/raid-units';
import { bearingDeg } from '../core/ship-ai';
import { degToRad } from '../core/units';
import { emitGunFlash } from './fx-bus';
import { dressTracers, gunMountsForSprite, type HullSprite } from './mount-shells';

export class RaidMgView {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  /** 玉ごと: 出てからの実秒（Infinity は空き）・位置・速さ（実秒あたりの m） */
  private readonly age: Float32Array;
  /** 玉ごと: 消えるまでの実秒（艦の方は lifeS・機の方は airLifeS。v0.10.4 IP4） */
  private readonly life: Float32Array;
  /** 玉ごとの絵の倍（引いた画面では太く長く。v0.13.16）と、今の画面の倍 */
  private readonly sx: Float32Array;
  private readonly sy: Float32Array;
  private far = 1;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  /** 艇ごと: 次の 1 発までの実秒（撃っていない間は艇ごとの始めのずれ＝撃ち始めにすぐ 1 発） */
  private readonly nextS: Float32Array;
  private nextImg = 0;
  private shots = 0;
  private readonly gapS: number;
  private readonly tracerMps: number;
  private readonly lifeS: number;
  /** 機を撃つ弾が消えるまでの実秒（機銃が機を撃てる距離まで。水上機のいない面は lifeS） */
  private readonly airLifeS: number;
  /** 艇の絵の銃座（v0.10.1 IP1。艇ごとに回す番。無ければ艇の中心から）・速い組の番号・砲口の点 */
  private readonly mounts: GunMounts | null;
  private readonly fastGroup: number;
  private readonly pt: MountPoint = { x: 0, y: 0 };
  /** v0.10.4 S2b: 撃っている水上機の位置（使い回し） */
  private readonly aim = { x: 0, y: 0 };

  constructor(private readonly scene: Phaser.Scene, private readonly w: RaidWorld, data: GameData, hull: HullSprite | null = null) {
    const id = w.setup.rules.player.boatId;
    const g = (getBoatRecord(data, id) as unknown as Record<string, unknown>)['gun_battery'];
    if (!isGunBatteryDataRecord(g)) throw new Error(`boats.json の ${id}.gun_battery が無い（殴り込みの艇の機銃の曳光弾）`);
    const gun = gunBatteryParamsFromData(g);
    let rpm = 0;
    let speed = 0;
    let fast = 0;
    gun.groups.forEach((gr, k) => {
      if (gr.roundsPerMin > rpm) {
        rpm = gr.roundsPerMin;
        speed = gr.shellSpeedMps;
        fast = k;
      }
    });
    this.fastGroup = fast;
    this.mounts = hull ? gunMountsForSprite(hull, gun.groups, w.boats.length) : null;
    this.gapS = 60 / rpm;
    this.tracerMps = speed * w.setup.timeScale;
    this.lifeS = gun.rangeM / this.tracerMps;
    this.airLifeS = Math.max(this.lifeS, w.air !== null ? w.air.setup.aa.rangeM / this.tracerMps : 0);
    const n = RAID_MG_TRACER_POOL;
    for (let i = 0; i < n; i++) this.imgs.push(scene.add.image(0, 0, TEXTURE_KEYS.gunTracer).setScale(1 / RENDER_SCALE).setTint(GUN_TRACER_TINT).setDepth(DEPTH.shell).setVisible(false));
    dressTracers(this.imgs);
    this.sx = Float32Array.from(this.imgs, (im) => im.scaleX);
    this.sy = Float32Array.from(this.imgs, (im) => im.scaleY);
    this.age = new Float32Array(n).fill(Infinity);
    this.life = new Float32Array(n).fill(this.lifeS);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.nextS = new Float32Array(w.boats.length);
  }

  /** 毎フレーム（固定ステップの後。realDt は実秒）。決着の後は新しく撃たない（飛んでいる玉は消えるまで） */
  update(realDt: number): void {
    const w = this.w;
    const ended = w.end !== RAID_END_NONE;
    this.fit();
    for (let i = 0; i < w.boats.length; i++) {
      const b = w.boats[i]!;
      if (ended || b.flashLeftS <= 0 || !raidBoatActive(b) || raidRocketFlash(w, i)) { // v0.14.0: ロケット弾の火だけで見つかっている艇は機銃を撃っていない
        this.nextS[i] = ((i * 0.37) % 1) * this.gapS; // 隊の艇がそろって瞬かない（撃ち始めを少しずつずらす）
        continue;
      }
      let t = this.nextS[i]! - realDt;
      for (let k = 0; k < RAID_MG_SPAWN_MAX_PER_FRAME && t <= 0; k++) {
        t += this.gapS * 0.5;
        this.fire(i, b.state); // 前と後ろの連装が交互に（銃座の番は core/gun-mounts が回す。絵だけ。同時に光らず、火線が途切れない）
      }
      this.nextS[i] = t > 0 ? t : this.gapS * 0.5;
    }
    for (let i = 0; i < this.imgs.length; i++) {
      const a = this.age[i]!;
      if (a === Infinity) continue;
      const img = this.imgs[i]!;
      const next = a + realDt;
      if (next >= this.life[i]!) {
        this.age[i] = Infinity;
        img.setVisible(false);
        continue;
      }
      this.age[i] = next;
      if (next < 0) continue;
      if (!img.visible) img.setVisible(true);
      this.px[i] = this.px[i]! + this.vx[i]! * realDt;
      this.py[i] = this.py[i]! + this.vy[i]! * realDt;
      img.setPosition(this.px[i]!, this.py[i]!);
    }
  }

  /** 引いた画面でも火線が読める太さに（1 / ズーム、MUZZLE_MG_FAR まで） */
  private fit(): void {
    const cam = this.scene.cameras?.main;
    const far = cam ? Math.min(MUZZLE_MG_FAR, Math.max(1, RENDER_SCALE / cam.zoom)) : 1;
    if (Math.abs(far - this.far) < 0.02) return;
    this.far = far;
    for (let i = 0; i < this.imgs.length; i++) this.imgs[i]!.setScale(this.sx[i]! * far, this.sy[i]! * (0.5 + 0.5 * far));
  }

  /** 1 発（艇 u）: 最寄りの沈んでいない敵の艦の方位（いなければ艇首）＋散らばり。出る所はその方位を向く銃座（v0.10.1 IP1） */
  private fire(u: number, st: BoatState): void {
    let x = st.x;
    let y = st.y;
    const headingDeg = st.headingDeg;
    const ships = this.w.ships;
    const air = this.w.air;
    const plane = air !== null ? raidAaAim(air, u, this.aim) : null;
    let best = -1;
    let bd = Infinity;
    for (let k = 0; plane === null && k < ships.length; k++) {
      const s = ships[k]!;
      if (s.sinking) continue;
      const dx = s.state.x - x;
      const dy = s.state.y - y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    const base = plane !== null ? bearingDeg(x, y, plane.x, plane.y) : best >= 0 ? bearingDeg(x, y, ships[best]!.state.x, ships[best]!.state.y) : headingDeg;
    const deg = base + (smokeHash01(this.shots++) - 0.5) * RAID_MG_SPREAD_DEG;
    const r = degToRad(deg);
    if (this.mounts) {
      this.mounts.muzzle(this.pt, u, this.fastGroup, st, x + Math.sin(r) * this.lifeS * this.tracerMps, y - Math.cos(r) * this.lifeS * this.tracerMps);
      x = this.pt.x;
      y = this.pt.y;
    }
    const i = this.nextImg;
    this.nextImg = (i + 1) % this.imgs.length;
    this.age[i] = 0;
    this.life[i] = plane !== null ? this.airLifeS : this.lifeS;
    this.px[i] = x;
    this.py[i] = y;
    this.vx[i] = Math.sin(r) * this.tracerMps;
    this.vy[i] = -Math.cos(r) * this.tracerMps;
    this.imgs[i]!.setPosition(x, y).setAngle(deg).setVisible(true);
    emitGunFlash(x, y, deg, RAID_MG_FLASH_MM); // 砲口の短い火（v0.13.16。音は今までどおり無し）
  }

  destroy(): void {
    for (const s of this.imgs) s.destroy();
    this.imgs.length = 0;
  }
}
