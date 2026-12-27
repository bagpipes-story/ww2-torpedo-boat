// 殴り込みの編成の画面の海の図（v0.13.11）: 流れる夜の海（任務と同じ模様）・上から見た今夜の敵の艦隊（位置は夜の世界の置き方・艦の絵は戦闘の物）・探照灯・選んだ方針の攻め方の線と、その上を走る
// 味方の艇。面を替えると艦隊が右から入り、方針か隊の数を替えると線を描き直す。物は初めに 1 回だけ作り（艦の枠は面の一番多い数まで足す）、毎フレームは位置と濃さだけ（§7。確保しない）。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { PATH_ART_K } from '../assets/store-path-paint';
import { PLAN_KEY, enemyPiece, menuBoatPiece, paintPlan, planBox, scrimPiece, smokePiece } from '../assets/raid-menu-art';
import { MENU_BEAM_KEY, MENU_WAKE_KEY, ensureMenuSeaArt } from '../assets/raid-menu-sea-art';
import { seaReliefWait } from '../assets/water-art';
import { DEPTH, GAME_HEIGHT, GAME_WIDTH, TEXTURE_KEYS } from '../config/game-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import {
  RAID_MENU_DECOY_JA, RAID_MENU_DECOY_PX, RAID_MENU_FLAGSHIP_JA, RAID_MENU_FLAGSHIP_PX, RAID_MENU_LIGHT as LT, RAID_MENU_MS as MS, RAID_MENU_WAVES as WV,
} from '../config/raid-menu-config';
import { SEA_TILE_LOCAL_H, SEA_TILE_LOCAL_W, SEA_TILE_PERIOD_M } from '../config/sea-art-config';
import { STAGE_COL } from '../config/store-stage-config';

import type { RaidLane } from '../core/raid-plan';
import type { RaidStageSetup } from '../core/raid-types';
import { pick } from '../i18n/lang';
import { RAID_MENU_EN } from '../i18n/en/raid';
import { curveAt, raidFleetPlan, raidLaneCurves, type FleetPlan, type LaneCurve } from './raid-menu-plan';
import { raidPlanLift, raidPlanLifted, raidWaveBadges, raidWaveSmokes, raidWaveCurves, raidWaveCycle, raidWaveRunner, raidWaveSmoke, type WaveSmoke } from './raid-menu-waves';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';

const D = DEPTH.hud - 4;
const WEBGL = 2;
/** 海の模様の 1 周期の大きさ（論理 px）: 絵の細かさ（assets/water-art が端末で決める）が変わっても図の波の大きさは同じ */
const SEA_PERIOD_PX = SEA_TILE_PERIOD_M / 2;
/** 海の面を待つ間、1 コマに描き進める ms */
const SEA_WAIT_MS = 10;
/** 線の上の艇の 1 回りの秒（走る＋間） */
const CYCLE = MS.run + MS.rest;

interface FleetArt {
  readonly pic: StorePic;
  readonly wake: Phaser.GameObjects.Image;
  x: number;
  y: number;
  len: number;
  on: boolean;
}

/** 艦の絵の現れ方（航跡と光は、艦の絵が描けてから一緒に出る） */
const seen = (p: StorePic): number => (p.ready ? p.fade.v : 0);

export class RaidMenuChart {
  private sea: Phaser.GameObjects.TileSprite | null = null;
  private readonly fleet: FleetArt[] = [];
  private readonly lights: Phaser.GameObjects.Image[] = [];
  private readonly runners: StorePic[] = [];
  private readonly planImg: Phaser.GameObjects.Image;
  private readonly flag: StoreLabel;
  private readonly decoy: StoreLabel;
  /** 波状攻撃の煙の筋（1 列目の隊ごと。初めて要る時に足す）と波の番号 */
  private readonly smokes: StorePic[] = [];
  private readonly nums: StoreLabel[] = [];
  private streaks: readonly WaveSmoke[] = [];
  private readonly tween: Phaser.Tweens.Tween;
  private plan: FleetPlan | null = null;
  private curves: readonly LaneCurve[] = [];
  /** 波の数（波状攻撃の線の時だけ。ほかは 0）・艦隊を上へ寄せている px と行き先 */
  private ranks = 0;
  private lift = 0;
  private liftTo = 0;
  /** 艦隊が入る進み（0 → 1）・線の上の艇の時計（ms）・見た目の時計（ms） */
  private enter = 1;
  private runMs = 0;
  private ms = 0;
  private last = 0;
  private readonly pt = { x: 0, y: 0, deg: 0 };

  constructor(private readonly scene: Phaser.Scene, private readonly art: StoreArtQueue, private readonly data: GameData, private readonly squadsMax: number) {
    const W = GAME_WIDTH;
    // 海: 任務と同じ模様（Canvas の端末は出さない＝任務の海と同じ）。まだ描けていなければ（起動してすぐ開いた時）描けたところで薄くから
    if (scene.sys.game.renderer.type === WEBGL) {
      art.want({ key: TEXTURE_KEYS.seaTile, jobs: [], wait: scene.textures.exists(TEXTURE_KEYS.seaTile) ? undefined : seaReliefWait(scene.game, SEA_WAIT_MS) }, (fresh) => {
        const k = SEA_PERIOD_PX / scene.textures.getFrame(TEXTURE_KEYS.seaTile).width;
        this.sea = scene.add.tileSprite(0, 0, SEA_TILE_LOCAL_W, SEA_TILE_LOCAL_H, TEXTURE_KEYS.seaTile).setOrigin(0, 0).setScale(W / SEA_TILE_LOCAL_W, GAME_HEIGHT / SEA_TILE_LOCAL_H).setTileScale((SEA_TILE_LOCAL_W / W) * k, (SEA_TILE_LOCAL_H / GAME_HEIGHT) * k).setTint(LT.sea).setDepth(D - 1);
        if (fresh) scene.tweens.add({ targets: this.sea.setAlpha(0), alpha: 1, duration: MS.fleetIn });
      });
    }
    new StorePic(scene, art, W / 2, GAME_HEIGHT / 2, D + 0.6).set(scrimPiece(scene), (img) => void img.setDisplaySize(W, GAME_HEIGHT));
    ensureMenuSeaArt(scene);
    for (let i = 0; i < LT.max; i++) {
      this.lights.push(scene.add.image(0, 0, MENU_BEAM_KEY).setOrigin(0.5, 1).setAlpha(LT.a).setTint(LT.beam).setDisplaySize(LT.len * LT.spread, LT.len).setDepth(D + 0.1).setVisible(false));
    }
    const b = planBox(W);
    this.planImg = scene.add.image(b.x, b.y, '__DEFAULT').setOrigin(0, 0).setDepth(D + 0.8).setVisible(false);
    const boat = menuBoatPiece(scene, data);
    for (let i = 0; i < squadsMax; i++) this.runners.push(new StorePic(scene, art, 0, 0, D + 0.9).show(false).set(boat, (img) => void img.setScale(1 / PATH_ART_K)));
    this.flag = new StoreLabel(scene, 0, 0, RAID_MENU_FLAGSHIP_PX, STAGE_COL.gold, { bold: true, align: 'center', v: 'bottom', depth: D + 1 });
    this.decoy = new StoreLabel(scene, 0, 0, RAID_MENU_DECOY_PX, STAGE_COL.amber, { bold: true, align: 'center', v: 'top', depth: D + 1 });
    for (let i = 0; i < squadsMax; i++) this.nums.push(new StoreLabel(scene, 0, 0, WV.badgePx, STAGE_COL.ink, { bold: true, flat: true, align: 'center', v: 'mid', depth: D + 1 }));
    this.tween = scene.tweens.addCounter({ from: 0, to: 1, duration: 60_000, repeat: -1, onUpdate: () => this.tick() });
    this.last = scene.time.now;
  }

  /** 面の艦隊を出す（first は開いた時＝入る動きも同じ） */
  setFleet(sg: RaidStageSetup): void {
    const W = GAME_WIDTH;
    const recs = sg.kits.map((k) => getEnemyRecord(this.data, k.enemyId));
    const plan = raidFleetPlan(W, sg.stationBearingDeg, sg.stationRangeM, recs.map((r) => r.length_m), recs.map((r) => r.beam_m));
    this.plan = plan;
    while (this.fleet.length < plan.ships.length) {
      this.fleet.push({
        pic: new StorePic(this.scene, this.art, 0, 0, D + 0.4),
        wake: this.scene.add.image(0, 0, MENU_WAKE_KEY).setOrigin(0.5, 0).setTint(LT.foam).setAngle(-90).setDepth(D + 0.2).setVisible(false),
        x: 0, y: 0, len: 0, on: false,
      });
    }
    let lit = 0;
    this.fleet.forEach((f, i) => {
      const s = plan.ships[i];
      const kit = sg.kits[i];
      f.on = s !== undefined && kit !== undefined;
      f.pic.show(f.on);
      f.wake.setVisible(f.on);
      if (!s || !kit) return;
      f.x = s.x;
      f.y = s.y;
      f.len = s.len;
      f.pic.set(enemyPiece(this.scene, this.data, kit.enemyId, W), (img) => void img.setScale(plan.shrink / PATH_ART_K), true); // 今夜の敵が先
      f.wake.setDisplaySize(s.len * 0.3 + 10, s.len * 1.05 + 24);
      // 探照灯は前の方の護衛から（艦首の側の 2 隻）
      if (i > 0 && lit < LT.max && s.x < plan.fx) this.lights[lit++]!.setPosition(s.x - s.len * 0.3, s.y - this.lift).setData({ y: s.y, deg: s.y < plan.fy ? -62 : -118, i });
    });
    this.lights.forEach((l, i) => l.setVisible(i < lit));
    this.enter = 0;
    this.flag.set(pick(RAID_MENU_FLAGSHIP_JA, RAID_MENU_EN.flagship));
    this.placeFlag();
  }

  /** 攻め方の線（隊の札の上から。面か方針か隊の数を替えた時） */
  setLanes(lanes: readonly RaidLane[]): void {
    if (!this.plan) return;
    this.liftTo = raidPlanLift(lanes);
    const plan = raidPlanLifted(this.plan, this.liftTo);
    const waves = this.liftTo > 0;
    this.curves = waves ? raidWaveCurves(plan, lanes) : raidLaneCurves(GAME_WIDTH, this.squadsMax, plan, lanes);
    paintPlan(this.scene, GAME_WIDTH, plan, this.curves);
    if (this.scene.textures.exists(PLAN_KEY)) {
      const b = planBox(GAME_WIDTH);
      this.planImg.setTexture(PLAN_KEY).setDisplaySize(b.w, b.h).setVisible(true);
    }
    const d = this.curves.find((c) => c.lane.role === 'decoy');
    this.decoy.set(d ? pick(RAID_MENU_DECOY_JA, RAID_MENU_EN.decoy) : '');
    if (d) this.decoy.move(d.p[3][0] + 6, d.p[3][1] + 12);
    const badges = raidWaveBadges(this.curves);
    this.ranks = badges.length;
    this.nums.forEach((t, i) => {
      const b = badges[i];
      t.set(b ? String(b.n) : '');
      if (b) t.move(b.x, b.y);
    });
    this.streaks = raidWaveSmokes(this.curves);
    while (this.smokes.length < this.streaks.length) this.smokes.push(new StorePic(this.scene, this.art, 0, 0, D + 0.85));
    this.smokes.forEach((p, k) => {
      p.show(k < this.streaks.length);
      if (k >= this.streaks.length) return;
      p.set(smokePiece(this.scene), () => this.placeSmoke(k)); // 絵は初めて波状攻撃を選んだ時に 1 回だけ描く
      if (p.ready) this.placeSmoke(k);
    });
    this.runners.forEach((r, i) => r.show(i < this.curves.length));
    this.runMs = 0;
    if (this.ms === 0) this.tick(); // 開いたコマから正しい置き方で（航跡と光が隅に出ない）
    else this.run();
  }

  private placeSmoke(k: number): void {
    const b = this.streaks[k];
    if (b) this.smokes[k]!.img.setPosition(b.x, b.y).setDisplaySize(b.w, WV.bandH).setAngle(b.deg);
  }
  private placeFlag(): void {
    const { plan } = this;
    if (plan) this.flag.move(plan.fx, plan.fy - this.lift - plan.ships[0]!.beam / 2 - 15);
  }

  /** 毎フレーム: 海の流れ・艦隊が入る動き・探照灯の振り・線の上の艇 */
  private tick(): void {
    const now = this.scene.time.now;
    const dt = Math.min(100, Math.max(0, now - this.last));
    this.last = now;
    this.ms += dt;
    this.sea?.setTilePosition(-(this.ms / 1000) * MS.seaPxS, (this.ms / 1000) * MS.seaPxS * 0.25);
    if (this.enter < 1) this.enter = Math.min(1, this.enter + dt / MS.fleetIn);
    const e = 1 - (1 - this.enter) ** 3;
    if (this.lift !== this.liftTo) {
      const step = (dt / MS.lift) * WV.lift;
      this.lift = this.lift < this.liftTo ? Math.min(this.liftTo, this.lift + step) : Math.max(this.liftTo, this.lift - step);
      this.placeFlag();
    }
    const settled = 1 - Math.abs(this.lift - this.liftTo) / WV.lift; // 艦隊が寄る間、線は薄くから
    for (let i = 0; i < this.fleet.length; i++) {
      const f = this.fleet[i]!;
      if (!f.on) continue;
      const x = f.x + (1 - e) * MS.fleetDx + Math.sin(this.ms / 2100 + i * 1.7) * 1.6;
      const y = f.y - this.lift + Math.sin(this.ms / 1700 + i * 2.3) * 1.1;
      f.pic.img.setPosition(x, y);
      f.pic.alpha(e);
      f.wake.setPosition(x + f.len * 0.42, y).setAlpha(LT.wake * e * seen(f.pic));
    }
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i]!;
      if (l.visible) l.setY((l.getData('y') as number) - this.lift).setAlpha(LT.a * e * seen(this.fleet[l.getData('i') as number]!.pic)).setAngle((l.getData('deg') as number) + Math.sin((this.ms / MS.sweep) * Math.PI * 2 + i * 2.1) * LT.swing);
    }
    this.planImg.setAlpha(e * settled);
    for (let i = 0; i < this.ranks; i++) this.nums[i]!.alpha(e * settled);
    this.flag.alpha(e);
    this.runMs += dt;
    this.run();
  }

  private run(): void {
    if (this.ranks > 0) {
      const cycle = raidWaveCycle(this.ranks);
      const ms = this.runMs % cycle;
      const a = raidWaveSmoke(ms, cycle);
      for (let i = 0; i < this.smokes.length; i++) this.smokes[i]!.alpha(a);
      for (let i = 0; i < this.curves.length; i++) {
        const r = this.runners[i]!;
        r.alpha(raidWaveRunner(this.curves[i]!, ms, this.pt));
        r.img.setPosition(this.pt.x, this.pt.y).setAngle(this.pt.deg + 180);
      }
      return;
    }
    for (let i = 0; i < this.curves.length; i++) {
      const c = this.curves[i]!;
      const t = (this.runMs % CYCLE) / MS.run;
      const r = this.runners[i]!;
      if (t > 1) {
        r.alpha(0);
        continue;
      }
      curveAt(c.p, t * 0.97, this.pt);
      r.img.setPosition(this.pt.x, this.pt.y).setAngle(this.pt.deg + 180);
      r.alpha(Math.min(1, t * 8, (1 - t) * 7));
    }
  }

  destroy(): void {
    this.tween.remove();
  }
}
