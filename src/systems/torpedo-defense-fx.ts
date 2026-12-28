// 魚雷への射撃（v0.10.0 S0b Part B。史実モードだけ。ユーザーの決め U-T1）の見た目の持ち主（絵だけ）。world-art が隊に torpedoDefense（systems/torpedo-defense）のある世界だけ作る
// （ほかの世界は作らない＝毎フレームの仕事も物も増えない）。世界・Scene・音の層には何も足さない（新しい出来事を通さない）。毎フレーム読むだけ:
//   撃っている口（core/torpedo-defense の target＝艦 × 口 → 魚雷の枠。準備の reaction_s の後＝inRangeForS ≥ reaction_s の艦だけ）ごとに、艦の軽い砲の発射の間隔（記録の rof_per_min ×
//   口に要る門数）で曳光弾を 1 発（普段の砲と同じ絵 tex-tracer-glow を長さだけ TDEF_TRACER_LENGTH_SCALE 倍・速さは記録の shell_speed_mps × time_scale の実秒の速さ）を艦から魚雷の行く先の周り（TDEF_AIM_SPREAD_M）へ飛ばす。
//   撃つたびに砲口の火花と機銃の音（世界の水柱のプール SplashPool の muzzle＝fx-bus の今の口）、TDEF_SPLASH_EVERY 発に 1 発は着いた所に小さな水柱（SplashPool の splash＝水柱の音）。
//   壊された魚雷（枠ごとの killed）は 1 回だけ、その位置に水中爆発（explosion-fx の魚雷の命中の見た目＝大きな水柱と torp_hit の音）。
// 散らばりは乱数を使わない（通し番号の黄金比の小数＝R2 の列）。時計は見た目の実秒（world-art の realDt）。論理の状態は読むだけ（tests/art-rules）。確保は作る時だけ（曳光弾は固定長のプール）。
// v0.10.1 IP1（ユーザーの実機の感想「射出元が艦の中心から全部出ているため不自然」）: 曳光弾と砲口の火花は艦の絵の軽い砲の砲座から（艦の絵 sprite の鍵と大きさ・軽い砲の id。
//   systems/mount-shells の gunMountsForSprite。絵の無い艦＝tests の偽物は今のまま艦の中心から）。
import type Phaser from 'phaser';
import { TRACER_GLOW_KEY } from '../config/fire-art-config';
import { DEPTH, RENDER_SCALE } from '../config/game-config';
import { TDEF_AIM_SPREAD_M, TDEF_BLAST_SIZE, TDEF_SPLASH_EVERY, TDEF_TRACER_LENGTH_SCALE, TDEF_TRACER_MIN_S, TDEF_TRACER_POOL } from '../config/torpedo-defense-art-config';
import type { GunMounts, MountPoint } from '../core/gun-mounts';
import type { GunParams } from '../core/gunnery';
import type { TorpedoState } from '../core/torpedo';
import { degToRad, radToDeg } from '../core/units';
import { gunMountsForSprite, type HullSprite } from './mount-shells';

/** 爆発のプールの使う口（systems/explosion-fx の ExplosionFx がそのまま満たす。tests は偽物） */
export interface TdefBlastPool {
  play(x: number, y: number, dud: boolean, torpedo?: boolean, size?: number): void;
}

/** 世界の水柱のプールの使う口（systems/splash-pool の SplashPool がそのまま満たす） */
export interface TdefSplashes {
  splash(x: number, y: number, hit: boolean): void;
  muzzle(x: number, y: number, big: boolean, deg?: number, calMm?: number): void;
}

/** 魚雷への射撃の読む所（systems/torpedo-defense の ShipTorpedoDefense がそのまま満たす） */
export interface TdefDefenseView {
  readonly st: { readonly slots: number; readonly target: Int16Array; readonly inRangeForS: Float32Array };
  readonly p: { readonly reactionS: number; readonly gunsPerEngagement: number; readonly lightGunMaxEffectiveM: number };
  readonly engagements: Uint8Array;
  readonly killed: Uint8Array;
  readonly killX: Float64Array;
  readonly killY: Float64Array;
}

/** 世界から読む物（MissionWorld がそのまま満たす。world-art の ArtWorldView に入る） */
export interface TorpedoDefenseFxWorldView {
  readonly destroyers: {
    readonly torpedoDefense: TdefDefenseView | null;
    /** 艦（sprite は砲座の表の元＝v0.10.1 IP1。無い艦・向きの無い艦は中心から） */
    readonly ships: readonly { readonly out: boolean; readonly state: { readonly x: number; readonly y: number; readonly headingDeg?: number }; readonly sprite?: HullSprite }[];
    gunneryAt(i: number): { readonly guns: readonly GunParams[] };
  } | null;
  readonly torpedoes: { readonly states: readonly TorpedoState[] };
  readonly splashes: TdefSplashes;
  readonly setup: { readonly timeScale: number; readonly torpedoParams: { readonly speedMps: number } };
}

type Group = NonNullable<TorpedoDefenseFxWorldView['destroyers']>;

/** 黄金比の小数（R2 の列。乱数を使わない散らばり） */
const R2_A = 0.7548776662466927;
const R2_B = 0.5698402909980532;

export class TorpedoDefenseFx {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  /** 曳光弾の枠ごと: 出た点・着く点・経った秒（Infinity は空き）・飛ぶ秒・着いたら水柱（1） */
  private readonly x0 = new Float64Array(TDEF_TRACER_POOL);
  private readonly y0 = new Float64Array(TDEF_TRACER_POOL);
  private readonly x1 = new Float64Array(TDEF_TRACER_POOL);
  private readonly y1 = new Float64Array(TDEF_TRACER_POOL);
  private readonly age = new Float64Array(TDEF_TRACER_POOL).fill(Infinity);
  private readonly life = new Float64Array(TDEF_TRACER_POOL);
  private readonly wet = new Uint8Array(TDEF_TRACER_POOL);
  private next = 0;
  private seq = 0;
  /** 口ごとの次の発射までの秒（艦 × 口） */
  private readonly cool: Float64Array;
  /** 艦ごと: 口 1 つの発射の間隔（実秒）と曳光弾の速さ（実秒あたりの m）。軽い砲の無い艦は撃たない（口 0）ので使わない */
  private readonly interval: Float64Array;
  private readonly speed: Float64Array;
  /** 魚雷の枠ごと: 水中爆発を見せた（1） */
  private readonly shown: Uint8Array;
  /** 魚雷の速さ（実秒あたりの m。曳光弾の着く点の見越し） */
  private readonly torpSpeed: number;
  /** 艦ごと: 砲座の表（v0.10.1 IP1。無ければ null＝中心から）と軽い砲の番号（gunIndex）・砲口の点 */
  private readonly mounts: (GunMounts | null)[] = [];
  private readonly lightGun: Int16Array;
  private readonly pt: MountPoint = { x: 0, y: 0 };

  private constructor(
    scene: Phaser.Scene,
    private readonly blast: TdefBlastPool,
    private readonly def: TdefDefenseView,
    private readonly g: Group,
    private readonly torps: readonly TorpedoState[],
    private readonly splashes: TdefSplashes,
    timeScale: number,
    torpedoSpeedMps: number,
  ) {
    const n = g.ships.length;
    this.cool = new Float64Array(n * def.st.slots);
    this.interval = new Float64Array(n);
    this.speed = new Float64Array(n);
    this.lightGun = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      // 軽い砲（夜間の有効射程が light_gun_max_effective_m 以下・近くの機銃を除く）の 1 門の速さで、口に要る門数がそろって撃つ間隔
      const guns = g.gunneryAt(i).guns;
      const li = guns.findIndex((x) => x.firesWhenSighted !== true && x.effectiveM <= def.p.lightGunMaxEffectiveM);
      const light = li >= 0 ? guns[li] : undefined;
      this.interval[i] = light ? 60 / (light.roundsPerMinPerGun * def.p.gunsPerEngagement) : Infinity;
      this.speed[i] = light ? light.shellSpeedMps * timeScale : Infinity;
      this.lightGun[i] = li;
      const sp = g.ships[i]!.sprite;
      this.mounts.push(sp && light && g.ships[i]!.state.headingDeg !== undefined ? gunMountsForSprite(sp, guns) : null);
    }
    this.shown = new Uint8Array(def.killed.length);
    this.torpSpeed = torpedoSpeedMps * timeScale;
    for (let j = 0; j < TDEF_TRACER_POOL; j++) this.imgs.push(scene.add.image(0, 0, TRACER_GLOW_KEY).setScale(1 / RENDER_SCALE, TDEF_TRACER_LENGTH_SCALE / RENDER_SCALE).setDepth(DEPTH.shell).setVisible(false));
  }

  /** 隊に魚雷への射撃のある世界だけ作る（無ければ null＝world-art は毎フレーム何もしない） */
  static of(scene: Phaser.Scene, blast: TdefBlastPool, w: TorpedoDefenseFxWorldView): TorpedoDefenseFx | null {
    const g = w.destroyers;
    const def = g ? g.torpedoDefense : null;
    return g && def ? new TorpedoDefenseFx(scene, blast, def, g, w.torpedoes.states, w.splashes, w.setup.timeScale, w.setup.torpedoParams.speedMps) : null;
  }

  /** 毎フレーム（world-art から。realDt は見た目の時計）: 撃っている口の曳光弾を出し、飛んでいる曳光弾を進め、壊された魚雷の水中爆発を 1 回ずつ */
  update(realDt: number): void {
    const def = this.def;
    const st = def.st;
    const slots = st.slots;
    const ships = this.g.ships;
    for (let i = 0; i < ships.length; i++) {
      const sh = ships[i]!;
      const firing = def.engagements[i]! > 0 && !sh.out && st.inRangeForS[i]! >= def.p.reactionS;
      for (let k = 0; k < slots; k++) {
        const c = i * slots + k;
        const ti = firing ? st.target[c]! : -1;
        const t = ti >= 0 ? this.torps[ti] : undefined;
        if (t === undefined || !t.active) {
          this.cool[c] = 0;
          continue;
        }
        this.cool[c]! -= realDt;
        if (this.cool[c]! > 0) continue;
        this.cool[c] = Math.max(0, this.cool[c]! + this.interval[i]!);
        this.launch(i, sh.state.x, sh.state.y, t, this.speed[i]!);
      }
    }
    for (let j = 0; j < TDEF_TRACER_POOL; j++) {
      const a0 = this.age[j]!;
      if (a0 === Infinity) continue;
      const a = a0 + realDt;
      const img = this.imgs[j]!;
      if (a >= this.life[j]!) {
        this.age[j] = Infinity;
        img.setVisible(false);
        if (this.wet[j] === 1) this.splashes.splash(this.x1[j]!, this.y1[j]!, false);
        continue;
      }
      this.age[j] = a;
      const f = a / this.life[j]!;
      img.setPosition(this.x0[j]! + (this.x1[j]! - this.x0[j]!) * f, this.y0[j]! + (this.y1[j]! - this.y0[j]!) * f);
    }
    const killed = def.killed;
    for (let n = 0; n < killed.length; n++) {
      if (killed[n] !== 1 || this.shown[n] === 1) continue;
      this.shown[n] = 1;
      this.blast.play(def.killX[n]!, def.killY[n]!, false, true, TDEF_BLAST_SIZE);
    }
  }

  /** 曳光弾を 1 発（艦 i の軽い砲の砲座から＝v0.10.1 IP1、魚雷が着くまでに進む分を見越した点の周りへ）。砲口の火花と機銃の音 */
  private launch(i: number, cx: number, cy: number, t: TorpedoState, speed: number): void {
    let sx = cx;
    let sy = cy;
    const j = this.next;
    this.next = (j + 1) % TDEF_TRACER_POOL;
    const q = ++this.seq;
    const dx = t.x - sx;
    const dy = t.y - sy;
    const life = Math.max(TDEF_TRACER_MIN_S, Math.sqrt(dx * dx + dy * dy) / speed);
    const th = degToRad(t.headingDeg);
    const ang = 2 * Math.PI * ((q * R2_A) % 1);
    const r = TDEF_AIM_SPREAD_M * Math.sqrt((q * R2_B) % 1);
    const ax = t.x + Math.sin(th) * this.torpSpeed * life + Math.cos(ang) * r;
    const ay = t.y - Math.cos(th) * this.torpSpeed * life + Math.sin(ang) * r;
    const m = this.mounts[i];
    if (m) {
      // 砲座の砲口から（飛ぶ秒は中心からの距離のまま＝着く時と水柱は今のまま）
      m.muzzle(this.pt, 0, this.lightGun[i]!, this.g.ships[i]!.state as { x: number; y: number; headingDeg: number }, ax, ay);
      sx = this.pt.x;
      sy = this.pt.y;
    }
    this.x0[j] = sx;
    this.y0[j] = sy;
    this.x1[j] = ax;
    this.y1[j] = ay;
    this.age[j] = 0;
    this.life[j] = life;
    this.wet[j] = q % TDEF_SPLASH_EVERY === 0 ? 1 : 0;
    this.imgs[j]!.setPosition(sx, sy).setAngle(radToDeg(Math.atan2(ax - sx, -(ay - sy)))).setVisible(true);
    this.splashes.muzzle(sx, sy, false, radToDeg(Math.atan2(ax - sx, -(ay - sy))), 25);
  }

  destroy(): void {
    for (const img of this.imgs) img.destroy();
  }
}
