// Result の材料の型（v0.11.0 S3b で scenes/result-scene から移した。中身は 1 字も変えていない。result-scene が再 export する＝今までの import のまま）。
// 文の組み立て（ui/result-lines・ui/result-lines-en）が Phaser も DOM を読む config も import せずに読めるように型だけの file に置く。
import type { MissionEndReason } from '../core/mission-flow';
import type { BandSummary, ShotRecord } from '../core/hit-rate';
import type { DawnResult } from '../core/dawn-air';
import type { Sortie } from '../core/sortie';
import type { KpiResultLines } from '../systems/kpi-storage';
import type { StoreSortieRecord } from '../systems/store-storage';
import type { ArmsResult, BargeResult, ConvoyResult, EngineResult, EscortResult, EvacResult, GunboatResult, LandingResult, PatrolResult, PtResult, StraitNightResult } from './result-types';

export interface MissionResult extends StraitNightResult { // v0.8.0 S4: us_04 のレーダーと列の通過の鍵（ui/result-types。ある任務だけ）
  reason: MissionEndReason;
  /** 任務の種類（scoring.json の達成点） */
  missionType: string;
  shots: ShotRecord[];
  bands: BandSummary[];
  /** 通算の命中率（正しく狙った 1 本。v0.5.0）。Mission の終わりに 1 回だけ記録して作る（魚雷の任務だけ。大発の任務は null） */
  kpi: KpiResultLines | null;
  hits: number;
  duds: number;
  misses: number;
  capacity: number;
  destroyerSunk: boolean;
  /** 駆逐艦の隊（v0.4.5）: 沈み始めた隻数と隻数（駆逐艦のいない任務は 0） */
  shipsSunk: number;
  shipsTotal: number;
  /** 輸送船（v0.4.7）: 任務にいる、沈めた（撃破 400） */
  transportEnabled: boolean;
  transportSunk: boolean;
  /** 帰投地点の輪に入って終わった（生還。夜明けの後の帰投も含む）。漂流・沈没・座礁は false */
  returned: boolean;
  elapsedS: number;
  seed: number;
  /** 艇の残り HP と最大 HP（docs/02 §6.6） */
  hpLeft: number;
  hpMax: number;
  /** 燃料の残り %（ceil）と、初めて発射したときの残り %（未発射なら NaN）。割当を調整するための実機の記録（docs/02 §6.7） */
  fuelLeftPct: number;
  fuelAtFirstLaunchPct: number;
  /** 帰投地点の輪の縁までの距離 m（帰投していれば 0。帰投していないのに 0 なら、輪の中で魚雷の決着を待つ間に沈んだ） */
  ringDistM: number;
  /** 味方機（docs/02 §6.8、v0.3.3）: 任務にいるか、段階・結果・撃たれた回数（core/friendly の FF_*）、識別までの秒とそのときの猶予（押していなければ NaN）。猶予を調整するための実機の記録 */
  friendlyEnabled: boolean;
  friendlyPhase: number;
  friendlyOutcome: number;
  friendlyPasses: number;
  friendlyReactS: number;
  friendlyPeriodS: number;
  /** 乗員（v0.3.4）: 生存と定員（HP から決まる） */
  crewAlive: number;
  crewTotal: number;
  /** v0.3.5: 乗員の減りによる旋回率・加速の倍率と消火の長押し秒（Result の説明用） */
  crewTurnFactor: number;
  crewAccelFactor: number;
  extinguishHoldS: number;
  /** 暴風（v0.3.4）: 任務にあるか、安全速力 kt、帯の中にいた秒、安全速力を超えていた秒、中の平均 kt（NaN なら入らず）、叩きつけの回数と被害 */
  stormEnabled: boolean;
  stormSafeKt: number;
  stormInsideS: number;
  stormOverS: number;
  stormMeanKt: number;
  stormSlams: number;
  stormSlamDamage: number;
  /** 敵の水上機（v0.4.1。core/seaplane の SP_*）: 任務にいるか、段階・結果、接近と見失わせた回数、減速までの秒（NaN なら無し）、照明弾の下にいた秒とその間の砲撃数、落とした爆弾と命中、各爆弾の転舵までの秒（NaN なら転舵なし）。猶予と散布を調整するための実機の記録 */
  seaplaneEnabled: boolean;
  seaplanePhase: number;
  seaplaneOutcome: number;
  seaplaneAttacked: boolean;
  seaplaneSorties: number;
  seaplaneLost: number;
  seaplaneSlowReactS: number;
  seaplaneFlareLitS: number;
  seaplaneShellsUnderFlare: number;
  seaplaneBombs: number;
  seaplaneBombHits: number;
  seaplaneDodgeS: number[];
  /** 水上機を撃墜した（v0.6.8。「敵機: … 撃墜（…）」。落とさなかった夜は鍵ごと無い） */
  seaplaneDowned?: boolean;
  /** 1 夜に複数回の攻撃の任務（v0.8.1 IP2。us_06）だけ: 爆弾を落とし切って去った攻撃の数（ui/seaplane-night-lines。無い任務は鍵ごと無い） */
  seaplaneAttacks?: number;
  /** 任務の目標を達した（駆逐艦の撃沈／大発のノルマ。v0.4.2 で destroyerSunk から分けた） */
  objectiveDone: boolean;
  /** 大発掃討（v0.4.2）の記録。任務に大発がいなければ null */
  hunt: BargeResult | null;
  /** 僚艇（v0.4.4）の記録。任務に僚艇がいなければ null。detections は駆逐艦に見つかった回数（回避の点の根拠。駆逐艦のいない任務は 0） */
  escort: EscortResult | null;
  pt: PtResult | null; // 敵の米PT（v0.6.3）の記録。米PT の任務でなければ null（detections は米PT の隊に見つかった回数）
  convoy: ConvoyResult | null; // 味方の大発の輸送隊（v0.6.4）の記録。輸送隊の任務でなければ null
  engine: EngineResult | null; // 機関の不調（v0.6.5。jp_05）の記録。不調の無い任務・?debug&engoff の夜は null
  gunboat: GunboatResult | null; // 隼艇の僚艇（v0.6.6。jp_01 のハード）の記録。隼艇のいない任務・?debug&nogunboat の夜は null
  detections: number;
  /** 出撃（v0.4.0。「もう一度」の任務と再現用） */
  sortie: Sortie;
  /** 「出撃前」の行（空襲の無い任務は空。空なら出さない） */
  raidLine: string;
  dawn: DawnResult; // 夜明け（v0.6.1。systems/dawn-telemetry の dawnResult）: ラッチ・輪の外・夜明け後の秒・空の持ち主・空襲の集計（見出し・帰投点 ×0.9・夜明けの行）
  patrol: PatrolResult | null; // 夜の哨戒機（v0.6.7。jp_02。systems/patrol-telemetry の patrolResult）の記録。無い任務は null（本文の 2 行・得点の内訳に撃沈なし・頭の行なし）
  arms?: ArmsResult; // 兵装の新しい道（v0.6.8。systems/arms-telemetry の armsResultPart）: 艦への機銃・対空・狙う艦の無い魚雷を使った夜だけ（本文の後ろに 1 行。点は無い）
  landing?: LandingResult; // 揚陸と米PT の雷撃（v0.6.9。jp_04。systems/landing-telemetry の landingResultPart）: 揚陸の任務だけ（本文の頭の 3 行・状況の行の頭・揚陸 300 点）
  store?: StoreSortieRecord; // ストアの点（v0.9.0 S1。ストアが開いている端末だけ Mission の endMission が入れる＝得点の行の後ろ「 ・ ストア +M（計 T 点）」）
  evac?: EvacResult; // 空襲下の退避（v0.6.11 S6。jp_03。core/evac-result）: 退避の任務だけ（本文の頭の 4 行・見出しの理由・時の行・残った艇の点）
}
