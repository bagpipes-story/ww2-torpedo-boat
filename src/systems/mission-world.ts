// 任務の「世界」（v0.2.2 で mission-scene から分割）: 自艇・敵（駆逐艦か大発の隊。v0.4.2。米PT の隊 v0.6.3）・魚雷・艇の砲・反撃・煙幕・被害・燃料（v0.3.0）・危険（味方機・暴風・水上機・夜の哨戒機 v0.6.7）・出撃（v0.4.0）を持ち、固定ステップで進める。
// 数値は world-setup.ts、Scene への通知は world-events.ts、入力の消費は world-input.ts、自艇の運動は world-boat.ts（v0.6.5）、固定ステップの敵の側の段は world-enemy-step.ts（v0.6.7）、見た目の同期と破棄は world-visuals.ts（v0.6.9）、機関の不調は engine-trouble.ts（v0.6.5。jp_05）、危険の生成は world-hazards.ts、敵の側の生成は world-enemies.ts（v0.6.3）、敵の側の読み口は enemy-side.ts、大発と艇の砲は barge-hunt.ts、米PT は pt-squadron.ts、駆逐艦側の固定ステップは destroyer-step.ts（v0.4.4）、僚艇は escort-boat.ts（v0.4.4）。
// カメラ・テレメトリ・終了判定・Result は MissionScene が持つ。§7: 毎ステップ確保しない。発射・命中・終了のときだけ確保する。
import type Phaser from 'phaser';
import { missionAircraftId, paintMissionAircraft } from '../assets/aircraft-art';
import { FIXED_STEP_S, MAX_STEPS_PER_FRAME, boatTextureKey } from '../config/game-config';
import { debugSetupOptions } from '../config/debug-setup';
import { getBoatTorpedoCount, type GameData } from '../config/game-data';
import { getKpiMinTargetSpeedMps } from '../config/kpi-data';
import { SMALL_HIT_DAMAGE_RATIO, SMOKE_POOL_SIZE, SPLASH_POOL_SIZE, SPLASH_SCALE_MISS } from '../config/ui-config';
import { nextSpeedBand, setPerformance, type BoatParams, type SpeedStep } from '../core/boat-motion';
import { SilentThrottle, boostFactorOf, boostedFrames } from '../core/control-toggles';
import { FixedStepper } from '../core/fixed-stepper';
import { crewAccelFactor, crewExtinguishFactor, crewLost, crewTurnFactor } from '../core/crew';
import { createFuelState, type FuelCurve, type FuelState } from '../core/fuel';
import { stepDamage, type DamageParams, type DamageState, type HitSpec } from '../core/gunnery';
import type { ShotRecord } from '../core/hit-rate';
import type { InputState } from '../core/input-state';
import type { MissionEndReason, ReturnPoint } from '../core/mission-flow';
import { SeededRng } from '../core/rng';
import { SHALLOW_NONE, type ShallowStatus } from '../core/shallows';
import { createSmokeState, losBlocked, updateSmoke, type SmokeParams, type SmokeState } from '../core/smoke';
import { startDamageState, type Sortie } from '../core/sortie';
import { enemyDetectRangeM, speedFactorForBand, type VisibilityParams } from '../core/visibility';
import { PlayerBoat } from '../entities/player-boat';
import type { BargeHunt } from './barge-hunt';
import { BoatDamage } from './boat-damage';
import { Convoy } from './convoy';
import { EngineTrouble } from './engine-trouble';
import type { DestroyerGroup } from './destroyer-group';
import type { EscortBoat } from './escort-boat';
import { buildEvac, type WorldEvac } from './evac-flights';
import type { EnemySide } from './enemy-side';
import type { EnemySeaplane } from './enemy-seaplane';
import type { FriendlyFire } from './friendly-fire';
import type { Gunboat } from './gunboat';
import type { PatrolAir } from './patrol-air';
import type { PtSquadron } from './pt-squadron';
import { buildRadar, type WorldRadar } from './radar-view';
import { SmokeScreen } from './smoke-screen';
import { SplashPool } from './splash-pool';
import type { StormFront } from './storm-front';
import { TorpedoLauncher } from './torpedo-launcher';
import { TorpedoPool, type TorpedoEvents } from './torpedo-pool';
import { torpedoEventsFor } from './torpedo-hits';
import { WorldDawn } from './world-dawn';
import { refreshShallowStatus, stepPlayerBoat } from './world-boat';
import { buildEnemies } from './world-enemies';
import type { WorldRecon } from './world-recon';
import type { WorldRescue } from './world-rescue';
import { buildRescue } from './rescue-build';
import type { ShoreGuns } from './shore-guns';
import { stepEnemySide } from './world-enemy-step';
import { buildHazards } from './world-hazards';
import { buildArms, type WorldArms } from './world-arms';
import { buildLanding, type WorldLanding } from './world-landing';
import type { ExplosionLook, WorldEvents } from './world-events';
import { consumeFrameInput } from './world-input';
import { buildWorldSetup, type WorldSetup } from './world-setup';
import { destroyWorldVisuals, updateWorldVisuals } from './world-visuals';
import { WorldArt } from './world-art';
import { TorpedoUnder } from './torpedo-under';
import { TorpedoCallClock } from './torpedo-call';
export type { WorldEvents } from './world-events';

export class MissionWorld {
  lastHit: MissionEndReason | null = null; // 今知らせている自艇への命中の出どころ（知らせの間だけ。v0.13.20。HUD の「撃たれた向き」＝systems/strike-feed だけが読む）
  readonly boat: PlayerBoat;
  readonly destroyers: DestroyerGroup | null; // 駆逐艦の隊とその反撃（us_02・us_01。v0.4.5 から複数隻）。大発の任務では null。敵の有無を問わない読み口は enemy
  readonly hunt: BargeHunt | null; // 大発の隊と艇の砲（docs/02 §6.4、v0.4.2）。任務に barges が無ければ null
  readonly pts: PtSquadron | null; // 敵の米PT の隊（docs/02 §6.4、v0.6.3）。任務に pt_boats が無ければ null
  readonly convoy: Convoy | null; // 味方の大発の輸送隊（docs/02 §6.4、v0.6.4。jp_01）。任務に convoy が無ければ null。米PT の標的スロットの的
  readonly escort: EscortBoat | null; // 僚艇（docs/02 §6.4、v0.4.4。要人脱出）。任務に escort が無ければ null
  readonly gunboat: Gunboat | null; // 隼艇（docs/02 §6.4、v0.6.6。jp_01 のハード）。WorldSetup.gunboat が無ければ null。米PT の隊が持ち（絵・25mm・破棄）、世界は判断と運動の段だけ呼ぶ
  readonly engine: EngineTrouble | null; // 機関の不調（docs/02 §6.8、v0.6.5。jp_05）。WorldSetup.engine が無い任務・?debug&engoff では null（world-boat は w.input をそのまま渡す）
  readonly enemy: EnemySide;
  readonly torpedoes: TorpedoPool;
  readonly torpedoUnder: TorpedoUnder;
  readonly torpedoCall: TorpedoCallClock; // 撃ち尽くしの呼びかけ（v0.8.2 IP2。決着か最後の発射から 8 秒。mission-scene が読む） // 武装の前に狙える艦の船体の下を通った魚雷の数（v0.8.2 IP1。systems/destroyer-step が数え、2 行目の「近すぎて船体の下を通過」が読む）
  readonly launcher: TorpedoLauncher;
  readonly splashes: SplashPool; // 水柱（砲弾・掃射・爆弾・波。v0.4.2 で EnemyFire から出した）
  /** 味方機（友軍誤射）・暴風の帯・敵の水上機（docs/02 §6.8）。任務の block が無いか ?debug で切れば null */
  readonly friendly: FriendlyFire | null;
  readonly storm: StormFront | null;
  readonly seaplane: EnemySeaplane | null;
  readonly patrol: PatrolAir | null; // 夜の哨戒機（v0.6.7。jp_02。門番と夜の出撃。systems/patrol-air）。setup.patrolAir が無い任務・?debug&nopatrol では null
  readonly dawn: WorldDawn; // 夜明けのラッチと夜明けの空襲（v0.6.1。world-dawn.ts）。夜明けは任務の終わりではない
  readonly arms: WorldArms | null; // 兵装の新しい道（v0.6.8。world-arms.ts）: 狙う艦の無い魚雷の数と文・終わりの待ち。艇が魚雷も砲も積まなければ null
  readonly landing: WorldLanding | null; // 停泊して揚陸する味方の輸送船と米PT の雷撃（v0.6.9。jp_04。world-landing.ts）。setup.landing の無い任務は null
  readonly evac: WorldEvac | null; // 空襲下の退避（v0.6.11 S4。jp_03。world-evac.ts・evac-flights.ts）: 18 隻の隊・座席・空襲の波。setup.evac の無い任務は null
  readonly radar: WorldRadar | null; // 自艇のレーダー（v0.8.0 S2。us_04。world-radar.ts・radar-view.ts）: 掃引と輝点。読むだけ（目・発見・AI は変えない）。setup.radar の無い任務・?debug&noradar は null
  readonly recon: WorldRecon | null; // 報告・無線・中継（v0.8.2 S2。us_05。world-recon.ts。world-enemies が作り、world-enemy-step がレーダーの後に進める）。setup.recon の無い任務は null
  readonly rescue: WorldRescue | null; // 生存者の救助・機雷原・フィッチの砲火（v0.8.5 S2。us_07。world-rescue.ts。seed+47。world-enemy-step が米PT の隊の段の後に進める）。setup.rescue の無い任務は null
  readonly shoreGuns: ShoreGuns | null; // 大発の無い任務の沿岸砲（v0.8.5 S2。us_07 の 210 mm。shore-guns.ts。world-enemies が作る。seed+8〜）。無い任務は null
  readonly art: WorldArt; // 世界の絵＝演出の持ち主（v0.7.0 S3a。world-art.ts: 海の模様・夜明けの光・きらめき）。全任務。乱数は絵だけ・論理には書かない
  flareLit = false; // 艇が水上機の照明弾の光の中（駆逐艦が遠くから見つけ、射程内なら撃つ）
  readonly params: BoatParams;
  readonly returnPoint: ReturnPoint;
  readonly fuelCurve: FuelCurve;
  readonly fuel: FuelState;
  readonly fuelAllotmentGal: number;
  atHome = false;
  grounded = false;
  /** 浅瀬の HUD 状態（毎フレーム更新。Scene のテレメトリと味方機の開始条件が読む） */
  readonly shallowStatus: ShallowStatus = { state: SHALLOW_NONE, aheadM: 0 };
  stepTimeS = 0; // 固定ステップで実際に進んだ実秒（夜明けの時計。低フレームレートで捨てた時間は数えない＝移動・燃料と揃う）
  fuelAtFirstLaunchGal = NaN;
  readonly vis: VisibilityParams;
  readonly damage: DamageState;
  readonly damageParams: DamageParams;
  readonly smoke: SmokeState | null;
  readonly smokeParams: SmokeParams | null;
  readonly shots: ShotRecord[] = [];
  readonly seed: number;
  readonly kpiMinTargetSpeedMps: number; // 命中率の KPI の的の目標の速さの下限 m/s（v0.8.1 S2。config/kpi-data を data から 1 回。setup には入れない＝systems/torpedo-free）
  hits = 0;
  band: SpeedStep = 'stop';
  readonly detect = { count: 0, prev: false }; // 駆逐艦（v0.6.3 から米PT の隊も）に見つかった回数と前ステップの発見状態（destroyer-step・pt-squadron が数える。Result の「回避」。v0.4.4）
  detectRangeM = 0; // 敵が自艇を見つける距離（大発の任務では煙幕を掛けない値。煙幕は大発ごと）
  hiddenBySmoke = false;
  visRange2: number; // 自艇の視程の二乗（敵の表示判定。暴風の雨で毎ステップ更新）
  slowMoLeftS = 0;

  readonly setup: WorldSetup; // data から組み立てた数値（world-setup.ts）。固定ステップはここから読み、Scene は crew / storm を読む
  readonly events: WorldEvents; // Scene への通知（world-events.ts）。world-boat の座礁も呼ぶ
  readonly smokeScreen: SmokeScreen | null; // 煙幕の絵（world-visuals が同期と破棄に読む。v0.6.9 S0 で private から出した）
  readonly gunRng: SeededRng; // 砲撃のばらつき（seed+1。world-enemies が作る。ヘッドレスの再生が状態を読む）
  private readonly boatDamage: BoatDamage; // 命中の適用と沈没の開始（砲弾・機銃・掃射・爆弾はすべてここを通る。v0.4.1 で切り出し）
  /** 旋回率・加速の基準（暴風 × 乗員の倍率を掛けて毎ステップ書く） */
  private readonly turnBaseDegS: number;
  private readonly accelBaseMps2: number;
  crewLostNow = 0; // 失った乗員（HP から。毎ステップ更新し、生成時は出撃時の HP から決める）
  extinguishHeldS = 0; // 消火ボタンを押し続けている実秒（world-input だけが書く）
  private readonly stepper = new FixedStepper(FIXED_STEP_S, MAX_STEPS_PER_FRAME);
  readonly silent = new SilentThrottle(); // 静音（v0.8.3。world-boat が速度の指令に通す。入り切りは input.silentOn）

  readonly torpedoEvents: TorpedoEvents; // 魚雷の命中・外れの記録と撃沈の開始（torpedo-hits.ts。v0.4.2 で切り出し。destroyer-step が読む）

  private readonly stepFn = (realDt: number): void => {
    const c = this.setup;
    const factor = this.slowMoLeftS > 0 ? c.slowMoFactor : 1;
    const feelDt = realDt * factor;
    const dt = feelDt * c.timeScale;
    this.stepTimeS += realDt;
    this.dawn.latch(this); // 夜明けのラッチ（v0.6.1）は時計を進めた直後・自艇を動かす前（atHome は夜明けの瞬間の位置）
    const boat = this.boat.state;
    const g = this.destroyers;
    // 最寄りの浮いている駆逐艦（雨の線・煙幕の線の相手。1 隻ならその艦。v0.4.5）
    const dn = g ? g.nearestAfloat(boat.x, boat.y) : null;
    // 暴風（v0.3.4）: 帯を進め、速すぎれば波の叩きつけ（HP 0 で沈没）。判定は艇を動かす前の位置。雨の線は駆逐艦とだけ（大発の任務は線なし）
    if (this.storm?.step(feelDt, boat, dn ? dn.state : boat, dn !== null, this.damage, this.boat.sinking)) this.sinkBoat('storm');
    // 旋回率・加速 = 基準 × 暴風の帯の中 × 乗員の減り（v0.3.5。書く場所はここだけ）
    this.crewLostNow = crewLost(c.crew, this.damageParams.maxHp, this.damage.hp);
    setPerformance(this.params, this.turnBaseDegS, this.accelBaseMps2, (this.storm ? this.storm.turnFactor : 1) * crewTurnFactor(c.crewEffects, this.crewLostNow), crewAccelFactor(c.crewEffects, this.crewLostNow));
    stepPlayerBoat(this, dt); // 自艇の運動（座礁・縁・浅瀬・燃料・輪。world-boat.ts。沈み始めたら何もしない）
    this.evac?.stepBoats(dt, feelDt); // 空襲下の退避（v0.6.11。jp_03）の隊の動きと帰投（spec-v0611-r2 §8 の段 3。模擬 core/evac-sim と同じ順）
    this.escort?.step(dt, boat, !this.boat.sinking); // 僚艇（v0.4.4）は自艇を動かした後・駆逐艦の前（同じステップの位置を駆逐艦が狙う）
    this.convoy?.step(dt); // 輸送隊（v0.6.4）も自艇の後・米PT の前（同じステップの大発の位置を米PT が狙う。模擬 core/convoy-sim と同じ順）
    this.gunboat?.step(dt, this.pts?.targets ? this.pts.targets.set.current : 0, this.boat.sinking, this.visRange2); // 隼艇（v0.6.6）は輸送隊の直後（判断 → 運動 → 帯 → valid。模擬と同じ順）
    if (this.smoke && this.smokeParams) {
      updateSmoke(this.smoke, this.smokeParams, boat, c.boundsMarginM, feelDt);
      if (g) this.hiddenBySmoke = dn !== null && losBlocked(this.smoke, this.smokeParams, dn.state.x, dn.state.y, boat.x, boat.y);
    }
    this.band = nextSpeedBand(this.band, boat.speedMps, this.params);
    this.seaplane?.step(feelDt, this); // 水上機（v0.4.1）は帯の後・発見距離の前（同じステップの帯で航跡を判定し、照明弾の上書きが同じステップの発見に効く）
    this.patrol?.step(feelDt, this); // 夜の哨戒機（v0.6.7）: 水上機の直後・発見距離の前（門番 → 発見なら再出撃 → 夜の出撃。同じステップの帯で見え方を決める）
    this.flareLit = this.seaplane ? this.seaplane.flareLit : false;
    this.detectRangeM = enemyDetectRangeM(c.baseDetectM, speedFactorForBand(this.band, this.vis.speedFactor), this.vis, g !== null && this.hiddenBySmoke, this.storm ? this.storm.detectFactor : 1);
    if (this.flareLit && this.detectRangeM < c.seaplane!.flareRevealM) this.detectRangeM = c.seaplane!.flareRevealM;
    this.visRange2 = this.storm ? c.visRange2 * this.storm.visFactor2 : c.visRange2;
    stepEnemySide(this, g, dt, feelDt, boat); // 駆逐艦の隊か大発の隊 → 米PT の隊 → 機関の不調（world-enemy-step.ts。v0.6.6 までここに書いていた段。同じ順）
    if (!this.boat.sinking && stepDamage(this.damage, this.damageParams, feelDt)) this.sinkBoat(this.boatDamage.fireReason);
    this.friendly?.step(feelDt, this); // 味方機は敵の処理の後（v0.3.2 までの順序と乱数の系列を変えない）
    this.evac?.stepAir(feelDt); // 港の空襲の段（v0.6.11。jp_03。§8 の段 5: 予告・狙い・編隊・着弾・操作していない隊長艇の火災）は夜明けの空襲（240 秒の後の 4 機）の前
    this.dawn.step(feelDt, this); // 夜明けの空襲は最後（夜明け前は何もしない＝夜の順序と乱数は v0.6.0 のまま）
  };

  constructor(
    scene: Phaser.Scene,
    data: GameData,
    readonly sortie: Sortie,
    readonly input: InputState,
    events: WorldEvents,
  ) {
    this.events = events;
    const seed = (this.seed = sortie.seed);
    this.kpiMinTargetSpeedMps = getKpiMinTargetSpeedMps(data);
    // data からの数値はすべて world-setup で組み立てる（?debug の上書き込み）。ここではそれを持ち、エンティティを作るだけ
    const s = buildWorldSetup(data, sortie.missionId, debugSetupOptions(sortie, sortie.hard));
    this.setup = s;
    const mission = s.mission;
    paintMissionAircraft(scene, missionAircraftId(mission)); // 敵機の絵をこの任務の機の種類で描き直す（v0.7.0 S2b。D4。絵だけ・乱数も状態も触らない）
    this.params = s.boatParams;
    this.returnPoint = mission.returnPoint;
    this.fuelCurve = s.fuelCurve;
    this.fuelAllotmentGal = s.fuelAllotmentGal;
    this.fuel = createFuelState(s.fuelStartGal);
    this.turnBaseDegS = this.params.turnRateDegS;
    this.accelBaseMps2 = this.params.accelMps2;
    this.damageParams = s.damageParams;
    this.damage = startDamageState(this.damageParams, s.start);
    this.crewLostNow = crewLost(s.crew, this.damageParams.maxHp, this.damage.hp);
    this.vis = s.vis;
    this.visRange2 = s.visRange2;
    this.detectRangeM = s.detectRangeAtStartM;

    // スティック中立=停止なので、出発時は停止している（docs/02 §5、v0.2.1）
    this.boat = new PlayerBoat(scene, s.playerStart, 0, boatTextureKey(s.mission.playerBoatId));
    this.boatDamage = new BoatDamage(this.boat, this.damage, this.damageParams, this.params, events, SMALL_HIT_DAMAGE_RATIO);
    this.splashes = new SplashPool(scene, SPLASH_POOL_SIZE, SPLASH_SCALE_MISS);
    this.torpedoes = new TorpedoPool(scene, s.torpedoParams, getBoatTorpedoCount(data, mission.playerBoatId), mission.bounds); // 艇が積む本数（v0.6.8。setup.torpedoCapacity は主兵装の本数のまま）
    this.torpedoUnder = new TorpedoUnder(this.torpedoes.capacity, s.torpedoParams.armingM);
    this.torpedoCall = new TorpedoCallClock(this.torpedoes.capacity);
    const hit = (spec: HitSpec, rng: SeededRng, x: number, y: number, reason: MissionEndReason): void => { this.lastHit = reason; this.hitBoat(spec, rng, x, y, reason); this.lastHit = null; };
    const onSunk = (x: number, y: number, look: ExplosionLook = 'craft'): void => { if (!s.evac) this.slowMoLeftS = s.slowMoSeconds; this.events.onTargetDestroyed(x, y, look); }; // 撃破（大発・僚艇の沈没）は命中スロー＋Scene の爆発。jp_03（撃墜だけが届く）は爆発だけ（r2 M1）。look は見た目だけ（IP4: 魚雷で沈んだ輸送船は 'torpedo'）
    this.convoy = s.convoy && s.ptBoats ? new Convoy(scene, s.convoy, s.ptBoats.baseDetectM, s.vis, onSunk) : null; // 味方の大発の輸送隊（v0.6.4。乱数なし）は敵の側の前に（米PT の標的スロットの的。沈没は撃破と同じ演出）
    this.rescue = buildRescue(scene, s, seed, this.splashes, hit); // 救助と機雷原（v0.8.5 S2。us_07 だけ。seed+47 の組み立て＝S3 の模擬と同じ関数）は敵の側の前（沿岸砲の着弾が群を奪う）
    // 敵の側（駆逐艦の隊 seed+1・見張り seed+17・僚艇・大発の隊・米PT の隊 seed+18・v0.8.5 の大発の無い任務の沿岸砲 seed+8）は world-enemies.ts（v0.6.3 で切り出し。生成の順は同じ）。data は煙幕への乱射の値（v0.8.4）と PT の絵の鍵・名（v0.8.5）
    const en = buildEnemies(scene, s, seed, this.boat.state, this.splashes, events, hit, onSunk, this, this.convoy, data, this.rescue, this.boat.sprite);
    this.gunRng = en.gunRng; this.destroyers = en.destroyers; this.escort = en.escort; this.hunt = en.hunt; this.pts = en.pts; // 敵の側の持ち物（v0.8.5 S2 で 1 行にまとめた。順は同じ）
    this.gunboat = en.gunboat; this.enemy = en.enemy; this.recon = en.recon; this.shoreGuns = en.shoreGuns;
    this.launcher = new TorpedoLauncher(this.torpedoes, new SeededRng(seed), s.torpedoReliability, s.torpedoJitterDeg, s.launchOffsetM, s.salvoIntervalS, s.torpedoParams.speedMps);
    this.torpedoEvents = torpedoEventsFor(this, events);
    this.smokeParams = s.smokeParams;
    this.smoke = this.smokeParams ? createSmokeState(SMOKE_POOL_SIZE) : null;
    this.smokeScreen = this.smokeParams ? new SmokeScreen(scene, this.smokeParams) : null;
    // 味方機（seed+2）・暴風（seed+3）・水上機（seed+5）・夜明けの空襲（seed+19）・夜の哨戒機（seed+23。v0.6.7。哨戒のある任務だけ）。被害はすべて hitBoat（僚艇は escortHit）
    const hz = buildHazards(scene, s, seed, this.boat.state, this.splashes, hit, (x, y) => this.events.onSlam(x, y), en.escortHit);
    this.friendly = hz.friendly;
    this.storm = hz.storm;
    this.seaplane = hz.seaplane; this.patrol = hz.patrol;
    this.dawn = new WorldDawn(scene, s, hz.strike); // 夜明けのラッチ・海の明るさ・夜明けの空襲（空襲の無い任務は null）
    this.engine = s.engine ? new EngineTrouble(s.engine) : null; // 機関の不調（v0.6.5。乱数なし＝生成の順と乱数の系列に触らない）
    this.arms = buildArms(scene, this, data, seed, onSunk); // 兵装（v0.6.8）は最後（S2 は乱数の系列を作らない）
    this.landing = buildLanding(scene, s, this.pts, seed, events, onSunk); // 揚陸と米PT の雷撃（v0.6.9。jp_04 だけ）は兵装の後＝最後（seed+26 はここだけ。ほかの系列の生成の順は変わらない）
    this.evac = buildEvac(scene, this, seed, hit, this.boatDamage); // 空襲下の退避（v0.6.11 S4。jp_03 だけ。+29〜+43 はここだけ）は揚陸の後＝最後
    this.radar = buildRadar(scene, this); // レーダー（v0.8.0 S2。us_04 だけ。乱数なし・世界には書かない）は論理の後・絵の前。進めるのは敵の側の段の最後（world-enemy-step）
    this.art = new WorldArt(scene, this); // 世界の絵（v0.7.0 S3a。絵だけ＝ゲームの乱数の系列も生成の順も触らない）は論理の全部の後
    refreshShallowStatus(this);
  }

  /** 毎フレーム: 世界の 1 回分を回し（倍速 v0.8.3 は 2 回。命中スローの間は 1 回。core/control-toggles）、見た目を同期する（見た目の時計は実秒のまま）。戻りは進めたゲームの秒 */
  updateFrame(realDt: number): number {
    const n = boostedFrames(this.input.fastOn, boostFactorOf(this.input), this, this.subFrame, realDt);
    updateWorldVisuals(this, realDt); // 見た目の同期（world-visuals.ts。v0.6.9 S0 で切り出し。順は同じ）
    return n * realDt;
  }

  /** 世界の 1 回分（v0.8.2 までの updateFrame の中身。順は同じ）: 入力の消費（world-input.ts）→ 固定ステップ → 命中スローの時計 → 浅瀬の警告（world-boat） */
  private readonly subFrame = (realDt: number): void => {
    consumeFrameInput(this, realDt);
    this.stepper.advance(realDt, this.stepFn);
    if (this.slowMoLeftS > 0) this.slowMoLeftS -= realDt;
    refreshShallowStatus(this);
  };

  /** 水上機か夜明けの空襲の機体が来ている（味方機の開始条件が読む）。夜の哨戒機（v0.6.7）も（無い任務は false＝同じ値） */
  get seaplaneActive(): boolean {
    return (this.seaplane ? this.seaplane.active : false) || this.dawn.strikeActive || (this.patrol ? this.patrol.active : false);
  }

  /** 消火の長押し秒に掛ける倍率（定員/生存。v0.3.5） */
  get extinguishHoldScale(): number {
    return crewExtinguishFactor(this.setup.crewEffects, this.setup.crew.total - this.crewLostNow, this.setup.crew.total);
  }

  /** 走っている魚雷か発射待ちがある（帰投の輪の中で決着を待つ判定に使う） */
  get torpedoesRunning(): boolean {
    return this.torpedoes.unresolvedCount > 0 || this.launcher.queued > 0;
  }

  /**
   * 「撃沈！帰投せよ」の呼びかけの元（生の真偽。Result の達成は mission-telemetry が終了理由から決める）: 揚陸の任務（v0.6.9。jp_04）は決着（揚陸完了か沈没）、
   * 輸送隊の任務（v0.6.4）は決着（みな上陸か沈没）、ほかは敵の側の目標（報告の任務＝v0.8.2 の us_05 は報告が届いても）。救助の任務（v0.8.5。us_07）は渡した数が達成の数に届いた
   */
  get returnCallDone(): boolean { return this.rescue ? this.rescue.objectiveReached : this.landing ? this.landing.resolved : this.convoy ? this.convoy.resolved : this.enemy.objectiveDone || (this.recon !== null && this.recon.delivered); }

  /** 撃ち尽くし（砲の任務の「大発なし 帰投せよ」）。揚陸の任務（v0.6.9）と輸送隊の任務（v0.6.4）では立てない（PT・大発は狩る相手ではない。決着は returnCallDone） */
  get noTargetsLeft(): boolean { return this.landing ? false : this.convoy ? false : this.enemy.noTargetsLeft; }

  /** 走っている魚雷を外れとして確定する（終了時。Result の集計から漏れないようにする） */
  resolveRemainingAsMisses(): void {
    this.torpedoes.resolveRemainingAsMisses(this.torpedoEvents);
  }

  destroy(): void {
    destroyWorldVisuals(this); // 破棄（world-visuals.ts。v0.6.9 S0 で切り出し。順は同じ）
  }

  /** 砲弾・機銃・掃射・爆弾の命中（中身は boat-damage）。沈み始めたら命中スローを掛ける */
  private hitBoat(spec: HitSpec, rng: SeededRng, x: number, y: number, reason: MissionEndReason): void {
    if (this.boatDamage.applyHit(spec, rng, x, y, reason)) this.slowMoLeftS = this.setup.slowMoSeconds;
  }

  /** 自艇の沈没（体当たり・火災・荒波。中身は boat-damage）。始まったら命中スローを掛ける。世界の中（destroyer-step）だけが呼ぶ */
  sinkBoat(reason: MissionEndReason): void {
    if (this.boatDamage.sink(reason)) this.slowMoLeftS = this.setup.slowMoSeconds;
  }
}
