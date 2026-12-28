// 殴り込みモード（v0.10.1 S1a）の艦の絵: 敵の艦隊（旗艦は記録の id の絵＝扶桑型 tex-battleship-fuso・最上 tex-cruiser-mogami、護衛は tex-destroyer。ship-art-config の shipArtKey。
// v0.10.4 S1 から金剛型・大和型・妙高型・長良型の絵 tex-battleship-kongo・tex-battleship-yamato・tex-cruiser-myoko・tex-cruiser-nagara、S2c から水上機母艦 日進の tex-tender-nisshin）と
// 味方の駆逐艦（us_07 の青いフレッチャー級 tex-destroyer-ally-us）の船体・探照灯の扇（世界の light が点いている艦だけ。艦が多いので任務より薄く・煙幕で線が切れていれば更に薄く＝systems/enemy-fire と同じ）・星弾の光・
// 飛んでいる砲弾（艦ごとの弾のプールの数だけ。主砲は点・ほかは曳光弾）。沈む絵は tween を使わず、絵が沈み始めを見てからの実秒で縮み・傾き・薄れ（sea.sink_s。決着の後は世界の時計が
// 止まるので見た目の時計で）。敵の艦は殴り込みでは見張りの距離で隠さない（艦隊は分かっている相手＝設計の既定）。世界は読むだけ。§7: Image は作る時だけ・毎フレームは位置と見え方だけ。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 砲弾の絵と砲口の閃光は艦の絵の砲座から（艦ごとの砲座の表と弾の口＝systems/mount-shells・core/shell-muzzles。
//   閃光の点は世界の出来事の口 systems/raid-fx-bridge が muzzleOf で聞く＝撃った艦は位置で見分ける）。世界の弾は今のまま中心から（着弾の点と秒は同じ）。
// v0.10.1 IP2: 味方の駆逐艦がいる夜は艦の砲が組に分かれる（core/raid-enemy-guns）: 組（priority・main）ごとに弾の絵と砲座の口を持ち（muzzleOfGroup）、弾はどれも点（主砲は大きい点）。
//   弾の絵は砲の id で選ぶ（main_・sec_ は点・ほかは曳光弾＝記録の全部の砲の組では今までの「0 番は点」と同じ）。
// v0.13.1 S2（ユーザーの要望「１スロットずつ軽巡→重巡→戦艦or水上機母艦とグレードアップできるように」）: 味方の艦は段ごとの絵（config/ally-tier-art-config の鍵。駆逐艦の段は今の青いフレッチャー級）と
//   段の記録の砲（砲座の表と弾の絵）。駆逐艦の段は今までと 1 ビットも同じ鍵と砲。
// v0.13.9（追加装備）: 戦艦の両用砲指揮装置は味方の艦の弾の組をもう 1 つ（組の番号 RAID_GROUP_BATTERY・艦の番号は敵の艦の後ろ。記録の両用砲の砲座から。持っていない夜は作らない）・
//   軽巡の無閃光火薬は砲口の閃光の大きさの倍（夜の設定の当たる長さの倍率から＝config/raid-art-config の raidFlashScale）を muzzleOf が返す。
import type Phaser from 'phaser';
import { DEPTH, RENDER_SCALE, TEXTURE_KEYS, artImageScale } from '../config/game-config';
import { RAID_SEARCHLIGHT_ALPHA, raidFlashScale } from '../config/raid-art-config';
import { SHELL_WHITE_KEY, TRACER_GLOW_KEY, gunCaliberMm, shellScale } from '../config/fire-art-config';
import { GUNBOAT_TRACER_TINT } from '../config/gunboat-config';
import { allyTierTextureKey } from '../config/ally-tier-art-config';
import { shipArtKey } from '../config/ship-art-config';
import { SEARCHLIGHT_BLOCKED_ALPHA_FACTOR, SEARCHLIGHT_TEX_LENGTH_UNITS, SINK_SCALE_TO, SINK_TILT_DEG, STARSHELL_ALPHA, STARSHELL_TEX_RADIUS_UNITS } from '../config/ui-config';
import type { BoatState } from '../core/boat-motion';
import type { MountPoint } from '../core/gun-mounts';
import type { GunParams, GunneryParams, GunneryState } from '../core/gunnery';
import { RAID_TIER_IDS } from '../core/raid-refit';
import { RAID_END_NONE, type RaidWorld } from '../core/raid-types';
import { raidSmokeBlocked, raidUnitState } from '../core/raid-units';
import { ShellMuzzles } from '../core/shell-muzzles';
import { gunMountsForSprite, syncShellSprites, type ShellRetexture } from './mount-shells';
import { RAID_GROUP_BATTERY, type RaidMuzzlePoint } from './raid-fx-ports';
import { SHIP_LIGHT } from './ship-lights';
import { dressBeam, dressPool } from './sea-light';

/** 見えている絵だけ隠す */
function hideAll(list: readonly Phaser.GameObjects.Image[]): void {
  for (let i = 0; i < list.length; i++) if (list[i]!.visible) list[i]!.setVisible(false);
}

/** 弾の絵が点の砲（主砲・副砲。ほかは曳光弾） */
function dotShell(gun: GunParams | undefined): boolean {
  return gun !== undefined && (gun.id.startsWith('main_') || gun.id.startsWith('sec_'));
}

/** v0.10.1 IP2: 艦の砲の組 1 つの弾の絵（組の弾のプール・砲座の口）。ship は艦の番号（敵 → 味方の順。v0.13.9 から味方の戦艦の組も） */
interface GroupArt {
  readonly ship: number;
  readonly group: number;
  readonly shells: Phaser.GameObjects.Image[];
  readonly state: BoatState;
  readonly gunnery: GunneryState;
  readonly muzzles: ShellMuzzles;
  /** 砲ごとの口径 mm（v0.13.16） */
  readonly cals: readonly number[];
}

/** 艦 1 隻の絵（船体・弾。探照灯と星弾は敵だけ） */
interface ShipArt {
  readonly hull: Phaser.GameObjects.Image;
  readonly scale: number;
  readonly light: Phaser.GameObjects.Image | null;
  readonly star: Phaser.GameObjects.Image | null;
  readonly shells: Phaser.GameObjects.Image[];
  /** 弾の Image ごとの今の砲（-1 は未設定。主砲・副砲は点・ほかは曳光弾） */
  readonly shellGun: Int8Array;
  /** 枠の砲が変わった時に絵を替える（砲の id で点か曳光弾か） */
  readonly retex: ShellRetexture;
  readonly state: BoatState;
  readonly gunnery: GunneryState;
  readonly params: GunneryParams;
  /** 砲座からの弾の口（v0.10.1 IP1。艦の絵の砲座の表） */
  readonly muzzles: ShellMuzzles;
  /** v0.13.9: 砲口の閃光の大きさの倍（無閃光火薬の軽巡だけ 1 未満） */
  readonly flash: number;
  /** 砲ごとの口径 mm（砲口の火の大きさ。v0.13.16） */
  readonly cals: readonly number[];
}

export class RaidShipsView {
  /** 敵の艦の船体（艦の番号の順。絵の層 systems/raid-art の航跡・炎・中破の煙・誘爆が読む） */
  readonly hulls: Phaser.GameObjects.Image[] = [];
  /** 味方の艦の船体（v0.13.1 S2 から段ごとの絵） */
  readonly allyHulls: Phaser.GameObjects.Image[] = [];
  private readonly arts: ShipArt[] = [];
  /** v0.10.1 IP2: 味方の駆逐艦がいる夜の砲の組の弾の絵（艦の番号 × 組。v0.13.9: 味方の戦艦の両用砲の別の組も） */
  private readonly groups: GroupArt[] = [];
  /** 艦ごと（敵 → 味方の順）: 沈み始めてからの見た目の秒（NaN は浮いている・Infinity は沈み終えた）と、煙幕で薄くしているか */
  private readonly sinkAge: Float32Array;
  private readonly dim: Uint8Array;
  private readonly sinkS: number;
  /** 決着の後に弾を隠した */
  private shellsHidden = false;
  /** 弾の絵の位置（毎フレームの 1 個） */
  private readonly pt: MountPoint = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, private readonly w: RaidWorld) {
    this.sinkS = w.setup.rules.sea.sinkS;
    for (const s of w.ships) {
      const key = shipArtKey(s.kit.enemyId);
      const a = this.add(scene, key, s.state, s.gunnery, s.gunParams, true);
      this.hulls.push(a.hull);
      if (s.priority !== null) this.addGroup(scene, a.hull, s.index, 1, s.state, s.priority.state, s.priority.params, true);
      if (s.main !== null) this.addGroup(scene, a.hull, s.index, 2, s.state, s.main.state, s.main.params, true);
    }
    for (const al of w.allies) {
      const a = this.add(scene, allyTierTextureKey(RAID_TIER_IDS[al.tier] ?? 'dd'), al.state, al.gunnery, al.kit.gunnery, false, raidFlashScale(w.setup.allyTiers[al.tier]!.fit.hitLength));
      this.allyHulls.push(a.hull);
      if (al.battery !== null) this.addGroup(scene, a.hull, w.ships.length + this.allyHulls.length - 1, RAID_GROUP_BATTERY, al.state, al.battery.state, al.battery.params, false);
    }
    this.sinkAge = new Float32Array(this.arts.length).fill(NaN);
    this.dim = new Uint8Array(this.arts.length);
  }

  private add(scene: Phaser.Scene, key: string, state: BoatState, gunnery: GunneryState, params: GunneryParams, enemy: boolean, flash = 1): ShipArt {
    const scale = artImageScale(key);
    const hull = scene.add.image(state.x, state.y, key).setScale(scale).setPipeline(SHIP_LIGHT).setDepth(DEPTH.destroyer).setAngle(state.headingDeg);
    const light = enemy
      ? scene.add.image(0, 0, TEXTURE_KEYS.searchlight).setOrigin(0.5, 1).setAlpha(RAID_SEARCHLIGHT_ALPHA).setDepth(DEPTH.light).setScale(params.searchlight.rangeM / SEARCHLIGHT_TEX_LENGTH_UNITS / RENDER_SCALE).setVisible(false)
      : null;
    const star = enemy
      ? scene.add.image(0, 0, TEXTURE_KEYS.starshell).setAlpha(STARSHELL_ALPHA).setDepth(DEPTH.light).setScale(params.starshell.illumRadiusM / STARSHELL_TEX_RADIUS_UNITS / RENDER_SCALE).setVisible(false)
      : null;
    if (light !== null) dressBeam(scene, light, RAID_SEARCHLIGHT_ALPHA); // 光の筋と照らされた海（systems/sea-light）
    if (star !== null) dressPool(scene, star);
    const cals = params.guns.map((g) => gunCaliberMm(g.id));
    // 敵の弾は赤みの橙・味方の艦の弾は薄い青（jp_01 の隼艇・jp_04 の卯月と同じ色）＝撃ち合いがどちらの弾か読める（v0.13.16）
    const small = enemy ? TRACER_GLOW_KEY : TEXTURE_KEYS.gunTracer;
    const large = enemy ? TEXTURE_KEYS.shell : SHELL_WHITE_KEY;
    const tint = enemy ? 0xffffff : GUNBOAT_TRACER_TINT;
    const shells: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < gunnery.shells.length; i++) shells.push(scene.add.image(0, 0, small).setScale(1 / RENDER_SCALE).setTint(tint).setDepth(DEPTH.shell).setVisible(false));
    const muzzles = new ShellMuzzles(shells.length, gunMountsForSprite(hull, params.guns));
    const retex: ShellRetexture = (img, gun) => {
      const big = dotShell(params.guns[gun]);
      img.setTexture(big ? large : small).setScale((big ? shellScale(cals[gun]!) : 1) / RENDER_SCALE);
    };
    const a: ShipArt = { hull, scale, light, star, shells, shellGun: new Int8Array(shells.length).fill(-1), retex, state, gunnery, params, muzzles, flash, cals };
    this.arts.push(a);
    return a;
  }

  /** v0.10.1 IP2: 砲の組の弾の絵（どれも点・shellScale は点の大きさの倍） */
  private addGroup(scene: Phaser.Scene, hull: Phaser.GameObjects.Image, ship: number, group: number, state: BoatState, gunnery: GunneryState, params: GunneryParams, enemy: boolean): void {
    const cals = params.guns.map((g) => gunCaliberMm(g.id));
    const shells: Phaser.GameObjects.Image[] = [];
    for (let i = 0; i < gunnery.shells.length; i++) shells.push(scene.add.image(0, 0, enemy ? TEXTURE_KEYS.shell : SHELL_WHITE_KEY).setScale(shellScale(cals[0] ?? 0) / RENDER_SCALE).setTint(enemy ? 0xffffff : GUNBOAT_TRACER_TINT).setDepth(DEPTH.shell).setVisible(false));
    this.groups.push({ ship, group, shells, state, gunnery, muzzles: new ShellMuzzles(shells.length, gunMountsForSprite(hull, params.guns)), cals });
  }

  /** v0.10.1 IP2: 艦 ship の砲の組 group の出たばかりの弾の砲口（systems/raid-fx-bridge の onGroupFire が固定ステップの中で聞く）。見つからなければ out は (x, y) */
  muzzleOfGroup(ship: number, group: number, x: number, y: number, out: MountPoint & { deg?: number; cal?: number }): MountPoint & { deg?: number; cal?: number } {
    out.deg = NaN;
    out.cal = 0;
    for (let k = 0; k < this.groups.length; k++) {
      const g = this.groups[k]!;
      if (g.ship === ship && g.group === group) {
        g.muzzles.fire(out, g.gunnery.shells, x, y, 0, g.state);
        out.deg = g.muzzles.lastDeg;
        out.cal = g.cals[g.muzzles.lastGun] ?? 0;
        return out;
      }
    }
    out.x = x;
    out.y = y;
    return out;
  }

  /**
   * 砲口の点（v0.10.1 IP1。systems/raid-fx-bridge の onShellFire が固定ステップの中で聞く）: (x, y) にいる艦（敵 → 味方の順。撃った艦の中心＝位置で見分ける）の出たばかりの弾に
   * 砲座を当て、砲口を out へ（v0.13.9: 閃光の大きさの倍も）。見つからなければ out は (x, y)
   */
  muzzleOf(x: number, y: number, out: RaidMuzzlePoint): RaidMuzzlePoint {
    out.flash = 1;
    out.deg = NaN;
    out.cal = 0;
    for (let k = 0; k < this.arts.length; k++) {
      const a = this.arts[k]!;
      if (a.state.x === x && a.state.y === y) {
        out.flash = a.flash;
        a.muzzles.fire(out, a.gunnery.shells, x, y, 0, a.state);
        out.deg = a.muzzles.lastDeg;
        out.cal = a.cals[a.muzzles.lastGun] ?? 0;
        return out;
      }
    }
    out.x = x;
    out.y = y;
    return out;
  }

  /** 艦 k（敵 → 味方の順）が戦いの外（沈み始めた・味方の駆逐艦は沈んだか海域を出た） */
  private out(k: number): boolean {
    const w = this.w;
    return this.sunk(k) || (k >= w.ships.length && w.allies[k - w.ships.length]!.gone);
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
      // v0.10.1 IP2: 沈み始めた艦・沈んだか海域を出た味方の駆逐艦の弾は世界が進めない（飛んだまま止まる）ので隠す（見た目だけ）
      if (!ended && !this.out(k)) this.updateShells(a);
      else if (!this.shellsHidden) hideAll(a.shells);
    }
    for (let k = 0; k < this.groups.length; k++) {
      const g = this.groups[k]!;
      if (!ended && !this.out(g.ship)) syncShellSprites(g.gunnery.shells, g.shells, g.muzzles, 0, g.state, this.pt);
      else if (!this.shellsHidden) hideAll(g.shells);
    }
    if (ended) this.shellsHidden = true;
  }

  private updateHull(k: number, a: ShipArt, realDt: number): void {
    const hull = a.hull;
    // v0.10.1 IP2: 魚雷を撃ち終えて海域を出た味方の駆逐艦は隠す（艇の離脱と同じ）
    if (k >= this.w.ships.length && this.w.allies[k - this.w.ships.length]!.gone) {
      if (this.sinkAge[k] !== Infinity) {
        this.sinkAge[k] = Infinity;
        hull.setVisible(false);
      }
      return;
    }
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

  /** 飛んでいる弾（世界の弾のプールの位置に砲座からのずれ＝着弾までに 0 へ。主砲は点・ほかは曳光弾＝砲が変わった時だけ絵を替える） */
  private updateShells(a: ShipArt): void {
    syncShellSprites(a.gunnery.shells, a.shells, a.muzzles, 0, a.state, this.pt, a.shellGun, a.retex);
  }

  destroy(): void {
    for (const a of this.arts) {
      a.hull.destroy();
      a.light?.destroy();
      a.star?.destroy();
      for (const s of a.shells) s.destroy();
    }
    for (const g of this.groups) for (const s of g.shells) s.destroy();
    this.arts.length = 0;
    this.groups.length = 0;
  }
}
