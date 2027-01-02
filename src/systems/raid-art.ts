// 殴り込みモード（v0.10.1 S1a）の世界の絵の持ち主（systems/world-art の殴り込み版）: 夜の海（systems/sea-fx。data/raid.json の sea.moon）・航跡・火花・爆発・沈没の段・艇の炎と煙・艦の傷みの 3 段階・
// 弾薬庫の誘爆・魚雷への射撃の曳光弾と水中爆発を任務と同じ物で作り（読み口は systems/raid-art-views）、世界の見た目と音の口（systems/raid-fx-bridge の RaidFxOut）を受ける:
// 砲口（閃光のプール＋水柱のプールの砲口の火花と大砲の音）・着弾の水柱・魚雷の命中（魚雷の命中の見た目）・艇と味方の駆逐艦の沈み（大きい爆発）・魚雷への射撃で壊れた魚雷（曳光弾の絵が水中爆発）。
// カメラの近くの命中と沈みは揺らす。音の聞き手はカメラが追う点（乗っている隊の隊長艇＝systems/raid-battle の anchor）。乱数を引かない（絵の乱数は各演出の ART_SEED の物）。
// §7: 物は作る時だけ・毎フレームは位置と濃さだけ。世界は読むだけ（RaidFxOut の口は世界の出来事の瞬間に呼ばれる）。
// v0.10.1 IP2: 扶桑型・最上の主砲（味方の駆逐艦がいる夜の main の組）は閃光を config/raid-art-config の倍で大きく（閃光の大きさは置くたびに書く。水柱は IP3 で下の柱に）。
// v0.10.1 IP3（ユーザーの要望 2026-12-06「戦艦の主砲の水柱はもっと大きく差別化してください。」）: 主砲の外れ弾は魚雷の命中と同じ高い水柱（systems/torpedo-column-fx の 2 つ目・
//   枠 RAID_MAIN_COLUMN_SLOTS）を砲ごとの大きさで（35.6 cm は 0.6 倍・20.3 cm は 0.4 倍・v0.10.4 S0 の大和型の 46 cm は 0.75 倍）立てて大きい水柱の音、直撃は爆発の大きい版を砲ごとの大きさで（近ければ揺らす）。
// v0.13.1 IP3（ユーザーの言葉 2026-12-18「ブラックキャットの爆撃が外れても…爆発のグラフィックが表示されている」）: ブラックキャットの爆弾の外れは白い水柱（torpedo-column-fx の 3 つ目の使い手＝
//   枠は柱が見えている間に着きうる爆弾の数＝core/raid-blackcat の raidCatBombsWithin・上限 RAID_BOMB_COLUMN_SLOTS_MAX。水上機母艦のいる夜だけ作る）と大きい水柱の音
//   （前は水柱のプールの橙の命中の飛沫＝爆発に見えた）。
// v0.10.1 S1b: 殴り込みに曲は無い（S1a の設計の既定）＝作る時にメニューの曲を止める（Title → 編成の画面から来ると鳴っている。戻る編成の画面がまたメニューの曲を頼む）。
// v0.13.9（友軍艦の追加装備）: 大型弾頭の命中は水柱と爆発を大きく・無閃光火薬の軽巡は砲口の閃光を小さく・水中聴音の輪（raid-sonar-view）と星弾（raid-star-view）は持っている夜だけ作る・
//   1,000 ポンド爆弾の当たりは爆発を大きく・両用砲の別の組を持つ戦艦のいる夜は閃光と水柱の枠を足す（見えている途中の枠を使い直さない）。買っていない夜の物と枠は前と同じ。
import type Phaser from 'phaser';
import {
  RAID_BATTERY_SPLASH_ADD, RAID_BOMB_BLAST_SIZE, RAID_BOMB_COLUMN_SLOTS_MAX, RAID_MAIN_COLUMN_SLOTS, RAID_MAIN_SHELL_ART, RAID_MAIN_SHELL_ART_FALLBACK, RAID_SHAKE_NEAR_M, RAID_SPLASH_POOL,
} from '../config/raid-art-config';
import { HIT_SHAKE_INTENSITY, HIT_SHAKE_MS, SPLASH_SCALE_MISS } from '../config/ui-config';
import { BOAT_BLAST_SIZE } from '../config/fire-art-config';
import { ROCKET_HIT_MM, ROCKET_SFX } from '../config/raid-rocket-art-config';
import { SINK_REF_BEAM_M } from '../config/sink-art-config';
import { TIME_BOOST_LONG_FACTOR } from '../config/control-toggle-config';
import { SPOUT_ART } from '../config/water-art-config';
import { raidCatBombsWithin } from '../core/raid-blackcat';
import type { RaidWorld } from '../core/raid-types';
import { raidLeaderOf } from '../core/raid-manual';
import { ExplosionFx } from './explosion-fx';
import { FireFx } from './fire-fx';
import { emitHullHit, emitMuzzle, registerSparkFx } from './fx-bus';
import { MagazineFx } from './magazine-fx';
import { registerExplosionFx } from './mission-effects';
import type { RaidFxOut } from './raid-fx-bridge';
import { buildRaidArtViews, type RaidArtViews } from './raid-art-views';
import { RaidRocketView } from './raid-rocket-view';
import { RaidSonarView } from './raid-sonar-view';
import { RaidStarView } from './raid-star-view';
import { SeaFx } from './sea-fx';
import { registerSfxListener, sfxAt, sfxMusic, type SfxListenerPos } from './sfx-bus';
import { SFX_CUE } from '../config/sfx-config';
import { MUSIC_CTX_NONE } from '../config/sfx-music-config';
import { ShipDamageFx } from './ship-damage-fx';
import { SinkFx } from './sink-fx';
import { SparkFx } from './spark-fx';
import { SplashPool } from './splash-pool';
import { TorpedoColumnFx } from './torpedo-column-fx';
import { TorpedoDefenseFx } from './torpedo-defense-fx';
import { WakeFx } from './wake-fx';
import { gfxLevel } from './gfx-level';
import { watchBattle } from './gfx-watch';
import { HudVeil } from './hud-veil';
import { lightHulls } from './hull-lights';
import { dropLitTextures } from './lit-textures';
import { shipLightsReset } from './ship-lights';

/** 絵の層が読む Image（systems/raid-ships-view・raid-boats-view が作った物） */
export interface RaidArtImages {
  readonly hulls: readonly Phaser.GameObjects.Image[];
  readonly allyHulls: readonly Phaser.GameObjects.Image[];
  readonly boatImgs: readonly Phaser.GameObjects.Image[];
}

export class RaidArt implements RaidFxOut {
  readonly splashes: SplashPool;
  private readonly sea: SeaFx;
  private readonly wake: WakeFx;
  private readonly veil: HudVeil;
  private readonly sparks: SparkFx;
  private readonly explosions: ExplosionFx;
  private readonly sink: SinkFx;
  private readonly fire: FireFx;
  /** v0.13.1 IP6: 敵と味方の全部の艦の傷みの 3 段階（小破・中破・大破） */
  private readonly shipDamage: ShipDamageFx | null;
  private readonly magazine: MagazineFx | null;
  private readonly tdef: TorpedoDefenseFx | null;
  /** v0.10.1 IP3: 主砲の外れ弾の高い水柱 */
  private readonly mainColumns: TorpedoColumnFx;
  /** v0.13.1 IP3: ブラックキャットの爆弾の外れの白い水柱（水上機母艦のいない夜は null） */
  private readonly bombColumns: TorpedoColumnFx | null;
  private readonly views: RaidArtViews;
  private readonly allyHulls: readonly Phaser.GameObjects.Image[];
  private readonly boatImgs: readonly Phaser.GameObjects.Image[];
  /** v0.13.9: 駆逐艦の水中聴音の輪・軽巡の星弾とブラックキャットの誘導の光（持っていない夜は null） */
  private readonly sonar: RaidSonarView | null;
  private readonly stars: RaidStarView | null;
  /** v0.14.0: 魚雷艇のロケット弾（積んでいない夜は null） */
  private readonly rockets: RaidRocketView | null;
  /** 魚雷への射撃で壊れた魚雷の数（views.killed の次の番号） */
  private kills = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly w: RaidWorld, img: RaidArtImages, private readonly listener: SfxListenerPos) {
    let batteries = 0; // v0.13.9: 両用砲の別の組を持つ戦艦の数
    for (const a of w.allies) if (a.battery !== null) batteries++;
    this.splashes = new SplashPool(scene, RAID_SPLASH_POOL + batteries * RAID_BATTERY_SPLASH_ADD, SPLASH_SCALE_MISS);
    this.allyHulls = img.allyHulls;
    this.boatImgs = img.boatImgs;
    this.views = buildRaidArtViews(w, img.hulls, img.allyHulls, img.boatImgs, this.splashes);
    gfxLevel.setBattle(true); // 1 コマの間を測り始める（systems/gfx-level）
    this.sea = new SeaFx(scene, w.setup.rules.sea.moon, false, w.setup.bounds);
    this.wake = new WakeFx(scene, this.views.wake);
    this.veil = new HudVeil(scene); // 上の縁の暗がり（HUD の字の下）
    this.sparks = new SparkFx(scene);
    registerSparkFx(this.sparks);
    this.explosions = new ExplosionFx(scene, this.sparks);
    registerExplosionFx(this.explosions);
    this.sink = new SinkFx(scene, this.explosions, this.sparks);
    this.shipDamage = ShipDamageFx.of(scene, this.views.shipDamage, this.sparks.kit);
    this.fire = new FireFx(scene, this.views.fire, this.sink, this.sparks.kit.light);
    this.magazine = MagazineFx.of(this.explosions, this.views.magazine);
    this.tdef = TorpedoDefenseFx.of(scene, this.explosions, this.views.tdef);
    this.mainColumns = new TorpedoColumnFx(scene, RAID_MAIN_COLUMN_SLOTS, 'column');
    // 柱と水面の泡が見えている実秒に着きうる爆弾の数（倍速は世界の秒が 2 倍）＝見えている柱を使い直さない。上限 RAID_BOMB_COLUMN_SLOTS_MAX
    const cats = w.cats;
    this.bombColumns = cats !== null ? new TorpedoColumnFx(scene, Math.max(1, Math.min(RAID_BOMB_COLUMN_SLOTS_MAX, raidCatBombsWithin(cats.cats.length, w.setup.blackCat, SPOUT_ART.column.foamS * TIME_BOOST_LONG_FACTOR))), 'column') : null;
    this.sonar = RaidSonarView.of(scene, w);
    this.stars = RaidStarView.of(scene, w);
    this.rockets = RaidRocketView.of(scene, w);
    registerSfxListener(this.listener); // 音の聞き手はカメラが追う点（乗っている隊の隊長艇。読むだけ）
    sfxMusic(MUSIC_CTX_NONE); // 殴り込みに曲は無い（v0.10.1 S1b。編成の画面から来た時のメニューの曲を止める）
  }

  /** 砲口（v0.13.9: flash は火の大きさの倍＝無閃光火薬の軽巡だけ 1 未満。v0.13.16: deg は撃つ向き・calMm は口径＝向きのある火の玉と煙と光） */
  muzzle(x: number, y: number, flash = 1, deg = NaN, calMm = 0): void {
    emitMuzzle(x, y, true, deg, calMm > 0 ? calMm : 127, flash);
  }

  /** v0.10.1 IP2: 戦艦と重巡の主砲（大きい火の玉） */
  bigMuzzle(x: number, y: number, deg = NaN, calMm = 0): void {
    emitMuzzle(x, y, true, deg, calMm > 0 ? calMm : 356, 1);
  }

  /** v0.13.16: 船体への着弾（火の玉と火花。口径が分からない時は中くらい） */
  hullHit(x: number, y: number, calMm: number): void {
    emitHullHit(x, y, calMm > 0 ? calMm : 90);
  }

  splash(x: number, y: number, hit: boolean): void {
    this.splashes.splash(x, y, hit);
  }

  /** v0.10.1 IP3: 主砲の着弾（外れは高い水柱と大きい水柱の音・直撃は爆発の大きい版。大きさは砲の id で） */
  bigSplash(x: number, y: number, hit: boolean, gunId: string): void {
    const art = RAID_MAIN_SHELL_ART[gunId] ?? RAID_MAIN_SHELL_ART_FALLBACK;
    if (hit) {
      this.explosions.play(x, y, false, false, art.blast);
      this.shakeNear(x, y);
      return;
    }
    this.mainColumns.play(x, y, art.column);
    sfxAt('splash_l', x, y);
  }

  /** 水上機の爆弾の外れ（白い水柱。音は今までの大きい水柱のまま） */
  bombSplash(x: number, y: number): void {
    this.splashes.bomb(x, y);
  }

  /** v0.10.4 S2: 水上機の爆弾が艇に当たった（小さめの爆発。近ければ揺らす）。外れは bombSplash。v0.13.9: size はブラックキャットの爆弾の倍（1,000 ポンド爆弾） */
  bombBurst(x: number, y: number, size = 1): void {
    this.explosions.play(x, y, false, false, RAID_BOMB_BLAST_SIZE * size);
    this.shakeNear(x, y);
  }

  /** v0.13.1 IP3: ブラックキャットの爆弾の外れ（的の艦の脇に白い水柱と大きい水柱の音。systems/raid-cat-view から） */
  bombColumn(x: number, y: number, size: number): void {
    (this.bombColumns ?? this.mainColumns).play(x, y, size);
    sfxAt('splash_l', x, y);
  }

  /** v0.10.4 S2b: 照明弾が開いた音・爆弾の落ちる音（任務と同じ flare_pop・bomb_fall と冷却。systems/raid-air-view から） */
  flareSound(x: number, y: number): void {
    sfxAt('flare_pop', x, y, 1, 1, SFX_CUE.flareCooldownS);
  }

  bombFallSound(x: number, y: number): void {
    sfxAt('bomb_fall', x, y, 1, 1, SFX_CUE.bombCooldownS);
  }

  /** v0.10.4 S2b: 機銃が水上機を撃墜した（空中の小さめの爆発。揺らさない） */
  planeBurst(x: number, y: number): void {
    this.explosions.plane(x, y); // 小さな火の玉と、火と煙を引いて落ちる跡（v0.13.16）
  }

  torpedoHit(x: number, y: number, dud: boolean, size = 1): void {
    this.explosions.play(x, y, dud, true, size);
    if (!dud) this.shakeNear(x, y);
  }

  /** v0.13.9: 駆逐艦が魚雷を聞きつけて舵を切った（輪だけ＝音は無し） */
  sonarTurn(ally: number): void {
    this.sonar?.ping(ally);
  }

  /** v0.13.9: 軽巡の星弾が開いた（光と、任務の照明弾と同じ音と冷却） */
  starShell(ally: number, ship: number): void {
    this.stars?.open(ally, ship);
    const st = this.w.ships[ship]!.state;
    this.flareSound(st.x, st.y);
  }

  /** v0.13.9: ブラックキャットが艇の求めで旗艦を照らした（金色の光。照明弾の音は投下＝systems/raid-cat-view がもう鳴らしている） */
  flagCall(): void {
    this.stars?.flagCall();
  }

  /** v0.14.0: 魚雷艇のロケット弾の斉射（噴き出す音は隊に 1 回＝隊長艇の所。1 発ごとには鳴らさない） */
  rocketSalvo(squad: number): void {
    const st = raidLeaderOf(this.w.squads[squad]!)?.state;
    if (st) sfxAt('smoke', st.x, st.y, ROCKET_SFX.launchGain, ROCKET_SFX.launchRate, ROCKET_SFX.launchGapS);
  }

  rocketLaunch(slot: number, x: number, y: number): void {
    this.rockets?.launch(slot, x, y, this.boatImgs[Math.floor(slot / this.w.setup.rules.player.rockets.rounds)]!);
  }

  /** 着弾: 船体に当たれば砲弾と同じ火の玉と小さい爆発の音・外れは小さな飛沫と水の音 */
  rocketImpact(x: number, y: number, hit: boolean): void {
    if (hit) {
      emitHullHit(x, y, ROCKET_HIT_MM);
      sfxAt('blast_s', x, y, ROCKET_SFX.hitGain, ROCKET_SFX.hitRate);
      return;
    }
    this.rockets?.splash(x, y);
    sfxAt('splash_s', x, y, ROCKET_SFX.missGain);
  }

  unitSunk(unit: number): void {
    const w = this.w;
    const st = unit < w.boats.length ? w.boats[unit]!.state : w.allies[unit - w.boats.length]!.state;
    this.explosions.play(st.x, st.y, false, false, unit < w.boats.length ? BOAT_BLAST_SIZE : Math.min(1.7, Math.pow(this.allyHulls[unit - w.boats.length]!.displayWidth / SINK_REF_BEAM_M, 0.8))); // 艇は小さく（隣の艇と隊の輪を隠さない）・艦は船幅で
    if (unit < w.boats.length) this.sink.start(st.x, st.y, this.boatImgs[unit]!.rotation, this.boatImgs[unit]!.displayHeight, this.boatImgs[unit]!.displayWidth, false, this.boatImgs[unit]!, false, true); // 沈む艇とガソリンの火（音は前のまま無し）
    this.shakeNear(st.x, st.y);
  }

  shotDown(x: number, y: number): void {
    const k = this.kills;
    if (k >= this.views.killed.length) return;
    this.kills = k + 1;
    this.views.killX[k] = x;
    this.views.killY[k] = y;
    this.views.killed[k] = 1;
  }

  /** カメラが追う点から RAID_SHAKE_NEAR_M の内なら揺らす（任務と同じ強さ。ズームの 2 乗で弱まる分を戻す） */
  private shakeNear(x: number, y: number): void {
    const dx = x - this.listener.x;
    const dy = y - this.listener.y;
    if (dx * dx + dy * dy > RAID_SHAKE_NEAR_M * RAID_SHAKE_NEAR_M) return;
    const cam = this.scene.cameras.main;
    const z = cam.zoom;
    cam.shake(HIT_SHAKE_MS, HIT_SHAKE_INTENSITY / (z * z), true);
  }

  /** 毎フレーム（艦・艇・魚雷の絵の同期の後。realDt は見た目の秒） */
  update(realDt: number): void {
    watchBattle(this.scene);
    this.splashes.updateVisuals(realDt);
    this.sea.update(realDt, 0);
    this.wake.update(realDt, this.views.wake);
    this.explosions.update(realDt);
    this.magazine?.update(realDt);
    this.tdef?.update(realDt);
    this.mainColumns.update(realDt);
    this.bombColumns?.update(realDt);
    this.sonar?.update(realDt);
    this.stars?.update(realDt);
    this.rockets?.update(realDt);
    this.shipDamage?.update(realDt);
    this.fire.update(realDt);
    this.sink.update(realDt);
    this.sparks.update(realDt);
    lightHulls(this.scene, this.sparks.kit.light, realDt); // このフレームの火の光と灯りを船体の絵へ（全部の演出の後）
  }

  destroy(): void {
    gfxLevel.setBattle(false);
    registerExplosionFx(null);
    registerSparkFx(null);
    registerSfxListener(null);
    this.splashes.destroy(); // 水の層 → 火と光（道具箱は spark-fx の中＝最後）
    this.sea.destroy();
    this.wake.destroy();
    this.veil.destroy();
    this.mainColumns.destroy();
    this.bombColumns?.destroy();
    this.sonar?.destroy();
    this.stars?.destroy();
    this.rockets?.destroy();
    this.tdef?.destroy();
    this.explosions.destroy();
    this.shipDamage?.destroy();
    this.fire.destroy();
    this.sink.destroy();
    this.sparks.destroy();
    shipLightsReset();
    dropLitTextures(); // 艦と艇の光の表を GPU から下ろす（次の出撃で要る物だけまた上がる）
  }
}
