// 殴り込みモード（v0.10.1 S1a）の艦の絵: 敵の艦隊（旗艦は記録の id の絵＝扶桑型 tex-battleship-fuso・最上 tex-cruiser-mogami、護衛は tex-destroyer。ship-art-config の shipArtKey）と
// 味方の駆逐艦（us_07 の青いフレッチャー級 tex-destroyer-ally-us）の船体・探照灯の扇（世界の light が点いている艦だけ。艦が多いので任務より薄く・煙幕で線が切れていれば更に薄く＝systems/enemy-fire と同じ）・星弾の光・
// 飛んでいる砲弾（艦ごとの弾のプールの数だけ。主砲は点・ほかは曳光弾）。沈む絵は tween を使わず、絵が沈み始めを見てからの実秒で縮み・傾き・薄れ（sea.sink_s。決着の後は世界の時計が
// 止まるので見た目の時計で）。敵の艦は殴り込みでは見張りの距離で隠さない（艦隊は分かっている相手＝設計の既定）。世界は読むだけ。§7: Image は作る時だけ・毎フレームは位置と見え方だけ。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS, artImageScale } from '../config/game-config';
import { RAID_SEARCHLIGHT_ALPHA } from '../config/raid-art-config';
import { RESCUE_TEX_ALLY_SHIP } from '../config/rescue-art-config';
import { shipArtKey } from '../config/ship-art-config';
import { SEARCHLIGHT_BLOCKED_ALPHA_FACTOR, SEARCHLIGHT_TEX_LENGTH_UNITS, SINK_SCALE_TO, SINK_TILT_DEG, STARSHELL_ALPHA, STARSHELL_TEX_RADIUS_UNITS } from '../config/ui-config';
import type { BoatState } from '../core/boat-motion';
import type { GunneryParams, GunneryState } from '../core/gunnery';
import { RAID_END_NONE, type RaidWorld } from '../core/raid-types';
import { raidSmokeBlocked, raidUnitState } from '../core/raid-units';
import { radToDeg } from '../core/units';

/** 艦 1 隻の絵（船体・弾。探照灯と星弾は敵だけ） */
interface ShipArt {
  readonly hull: Phaser.GameObjects.Image;
  readonly scale: number;
  readonly light: Phaser.GameObjects.Image | null;
  readonly star: Phaser.GameObjects.Image | null;
  readonly shells: Phaser.GameObjects.Image[];
  /** 弾の Image ごとの今の砲（-1 は未設定。主砲 0 は点・ほかは曳光弾） */
  readonly shellGun: Int8Array;
  readonly state: BoatState;
  readonly gunnery: GunneryState;
  readonly params: GunneryParams;
}

export class RaidShipsView {
  /** 敵の艦の船体（艦の番号の順。絵の層 systems/raid-art の航跡・炎・中破の煙・誘爆が読む） */
  readonly hulls: Phaser.GameObjects.Image[] = [];
  /** 味方の駆逐艦の船体 */
  readonly allyHulls: Phaser.GameObjects.Image[] = [];
  private readonly arts: ShipArt[] = [];
  /** 艦ごと（敵 → 味方の順）: 沈み始めてからの見た目の秒（NaN は浮いている・Infinity は沈み終えた）と、煙幕で薄くしているか */
  private readonly sinkAge: Float32Array;
  private readonly dim: Uint8Array;
  private readonly sinkS: number;
  /** 決着の後に弾を隠した */
  private shellsHidden = false;

  constructor(scene: Phaser.Scene, private readonly w: RaidWorld) {
    this.sinkS = w.setup.rules.sea.sinkS;
    for (const s of w.ships) {
      const key = shipArtKey(s.kit.enemyId);
      const a = this.add(scene, key, s.state, s.gunnery, s.kit.gunnery, true);
      this.hulls.push(a.hull);
    }
    for (const al of w.allies) {
      const a = this.add(scene, RESCUE_TEX_ALLY_SHIP, al.state, al.gunnery, w.setup.ally.gunnery, false);
      this.allyHulls.push(a.hull);
    }
    this.sinkAge = new Float32Array(this.arts.length).fill(NaN);
    this.dim = new Uint8Array(this.arts.length);
  }

  private add(scene: Phaser.Scene, key: string, state: BoatState, gunnery: GunneryState, params: GunneryParams, enemy: boolean): ShipArt {
    const scale = artImageScale(key);
    const hull = scene.add.image(state.x, state.y, key).setScale(scale).setDepth(DEPTH.destroyer).setAngle(state.headingDeg);
    const light = enemy
      ? scene.add.image(0, 0, TEXTURE_KEYS.searchlight).setOrigin(0.5, 1).setAlpha(RAID_SEARCHLIGHT_ALPHA).setDepth(DEPTH.light).setScale(params.searchlight.rangeM / SEARCHLIGHT_TEX_LENGTH_UNITS / RENDER_SCALE).setVisible(false)
      : null;
    const star = enemy
      ? scene.add.image(0, 0, TEXTURE_KEYS.starshell).setAlpha(STARSHELL_ALPHA).setDepth(DEPTH.light).setScale(params.starshell.illumRadiusM / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE).setVisible(false)
      : null;
    const shells: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < gunnery.shells.length; i++) shells.push(scene.add.image(0, 0, TEXTURE_KEYS.tracer).setScale(1 / RENDER_SCALE).setDepth(DEPTH.shell).setVisible(false));
    const a: ShipArt = { hull, scale, light, star, shells, shellGun: new Int8Array(shells.length).fill(-1), state, gunnery, params };
    this.arts.push(a);
    return a;
  }

  /** 艦 k（敵 → 味方の順）が沈んでいるか（沈み始めた） */
  private sunk(k: number): boolean {
    const w = this.w;
    return k < w.ships.length ? w.ships[k]!.sinking : !w.allies[k - w.ships.length]!.afloat;
  }

  /** 毎フレーム（固定ステップの後・絵の層の前。realDt は見た目の秒）。決着の後は世界が止まるので、飛んでいる弾は隠す（沈む絵は見た目の時計で続ける） */
  update(realDt: number): void {
    const ended = this.w.end !== RAID_END_NONE;
    for (let k = 0; k < this.arts.length; k++) {
      const a = this.arts[k]!;
      this.updateHull(k, a, realDt);
      this.updateLight(k, a);
      if (!ended) this.updateShells(a);
      else if (!this.shellsHidden) for (let i = 0; i < a.shells.length; i++) a.shells[i]!.setVisible(false);
    }
    if (ended) this.shellsHidden = true;
  }

  private updateHull(k: number, a: ShipArt, realDt: number): void {
    const hull = a.hull;
    if (!this.sunk(k)) {
      hull.setPosition(a.state.x, a.state.y).setAngle(a.state.headingDeg);
      return;
    }
    let age = this.sinkAge[k]!;
    if (age === Infinity) return;
    age = Number.isNaN(age) ? 0 : age + realDt;
    const f = age / this.sinkS;
    if (f >= 1) {
      this.sinkAge[k] = Infinity;
      hull.setVisible(false);
      return;
    }
    this.sinkAge[k] = age;
    hull.setPosition(a.state.x, a.state.y).setAngle(a.state.headingDeg + SINK_TILT_DEG * f).setScale(a.scale * (1 - (1 - SINK_SCALE_TO) * f)).setAlpha(1 - f);
  }

  /** 探照灯（敵だけ。点いている間。目標までの線が煙幕で切れていれば薄く）と星弾の光 */
  private updateLight(k: number, a: ShipArt): void {
    const light = a.light;
    const star = a.star;
    if (light === null || star === null) return;
    const g = a.gunnery;
    const on = g.light.on && !this.sunk(k);
    if (on) {
      light.setPosition(a.state.x, a.state.y).setAngle(g.light.bearingDeg);
      if (!light.visible) light.setVisible(true);
      const s = this.w.ships[k]!;
      const t = s.target >= 0 ? raidUnitState(this.w, s.target) : null;
      const blocked = t !== null && raidSmokeBlocked(this.w, s.state.x, s.state.y, t.x, t.y) ? 1 : 0;
      if (blocked !== this.dim[k]) {
        this.dim[k] = blocked;
        light.setAlpha(blocked ? RAID_SEARCHLIGHT_ALPHA * SEARCHLIGHT_BLOCKED_ALPHA_FACTOR : RAID_SEARCHLIGHT_ALPHA);
      }
    } else if (light.visible) light.setVisible(false);
    const st = g.star;
    if (st.leftS > 0) {
      star.setPosition(st.x, st.y).setAlpha(STARSHELL_ALPHA * Math.min(1, st.leftS / a.params.starshell.durationS + 0.3));
      if (!star.visible) star.setVisible(true);
    } else if (star.visible) star.setVisible(false);
  }

  /** 飛んでいる弾（世界の弾のプールの位置。主砲は点・ほかは曳光弾＝砲が変わった時だけ絵を替える） */
  private updateShells(a: ShipArt): void {
    const shells = a.gunnery.shells;
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i]!;
      const img = a.shells[i]!;
      if (!s.active) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      if (a.shellGun[i] !== s.gunIndex) {
        a.shellGun[i] = s.gunIndex;
        img.setTexture(s.gunIndex === 0 ? TEXTURE_KEYS.shell : TEXTURE_KEYS.tracer);
      }
      if (!img.visible) img.setVisible(true);
      img.setPosition(s.x, s.y).setAngle(radToDeg(Math.atan2(s.vx, -s.vy)));
    }
  }

  destroy(): void {
    for (const a of this.arts) {
      a.hull.destroy();
      a.light?.destroy();
      a.star?.destroy();
      for (const s of a.shells) s.destroy();
    }
    this.arts.length = 0;
  }
}
