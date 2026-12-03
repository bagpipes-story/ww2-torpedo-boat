// 魚雷への射撃（v0.10.0 S0b Part B。ユーザーの決め U-T1「殴り込みモードと史実については敵側が魚雷を撃つようにしてください」。CLAUDE.md §2「殴り込みモード」）の 13 任務の世界の側:
// 史実モードだけ。world-enemies が史実モード・艦の隊・data のある世界に 1 回作って隊の torpedoDefense に付ける（?debug&nodefense では作らない＝S0b の世界そのもの）。乱数は seed+59 の 1 系列で、
// 作るのはここだけ（史実モードでない世界は系列を作らず引かない）。規則は core/torpedo-defense の stepTorpedoDefenseShip（殴り込みの core/raid-enemy と同じ物）。
// 撃つ艦: 隊の艦の全部（駆逐艦・列の艦〔us_05 の戦艦・重巡も〕・輸送船・駆潜艇＝systems/enemy-fire の EnemyFire を持つ艦）。口の数は艦の砲（隊の gunneryAt）から作る時に 1 回。
//   輸送船の近くの機銃（v0.9.1 IP2 の close_guns＝firesWhenSighted）は数えない＝記録の guns だけ（輸送船 0・駆逐艦 2・戦艦と重巡 4・駆潜艇 1＝data の source の表のとおり）。
//   大発・沿岸砲・米PT・機・味方の駆逐艦 卯月（jp_04）は隊にいない＝撃たない。
// 気づいている: 艇を見つけている（砲と同じ ai.playerDetected）か、見張りが向かってくる雷跡に気づいている（core/ship-ai の ai.wakeSpotted）。出た艦（沈み始めた・退いた・海域の外）は撃たない（口を空にする）。
// 撃てる魚雷: 自艇の魚雷のプール（us_01 の僚艇は魚雷を積まない＝プールは自艇の 1 つだけ）のうち、雷跡の見える型（torpedoes.json の wake_visible）で、走っていて決着していない魚雷
//   （毎ステップ枠ごとに印を合わせる＝命中・外れ・狙う艦の無い魚雷は撃たない）。
// 壊した魚雷は core が active を落として resolved を立てる＝命中でも外れでもない（記録 ShotRecord に入らない・武装の前でも「近すぎて船体の下を通過」に数えない・撃ち尽くしの呼びかけと
//   終わりの魚雷の待ちでは決着）。壊した数と枠ごとの位置を残す（絵 systems/torpedo-defense-fx・HUD の 2 行目・Result が読む）。
// systems/destroyer-step が魚雷のプールを進める直前に 1 回呼ぶ（殴り込みと同じ: 艦を動かした後・魚雷を動かす前）。realDt は艦の AI と同じ体感の実秒（命中スローの間は遅い）。
// Phaser 非依存。確保は作る時だけ（毎ステップは型付き配列を読んで書くだけ）。
import { getTorpedoDefenseParams, torpedoWakeVisible } from '../config/raid-data';
import { getBoatTorpedoCount, type GameData } from '../config/game-data';
import type { GunParams } from '../core/gunnery';
import { SeededRng } from '../core/rng';
import type { TorpedoState } from '../core/torpedo';
import {
  TORPEDO_DEFENSE_SEED_OFFSET, createTorpedoDefense, stepTorpedoDefenseShip, torpedoDefenseEngagements, type TorpedoDefenseFx, type TorpedoDefenseParams, type TorpedoDefenseState,
} from '../core/torpedo-defense';

/** 撃つ艦の隊の読む部分（systems/destroyer-group がそのまま満たす） */
export interface DefenseShips {
  readonly ships: readonly { readonly out: boolean; readonly state: { readonly x: number; readonly y: number }; readonly ai: { readonly playerDetected: boolean; readonly wakeSpotted: boolean } }[];
  gunneryAt(i: number): { readonly guns: readonly GunParams[] };
}

/** 口の数に数える砲（輸送船の近くの機銃＝firesWhenSighted は除く。core の torpedoDefenseEngagements へ渡す形） */
export function defenseGuns(guns: readonly GunParams[]): { count: number; effectiveM: number }[] {
  return guns.filter((g) => g.firesWhenSighted !== true).map((g) => ({ count: g.count, effectiveM: g.effectiveM }));
}

export class ShipTorpedoDefense implements TorpedoDefenseFx {
  readonly st: TorpedoDefenseState;
  /** 艦ごとの口の数（作る時に 1 回） */
  readonly engagements: Uint8Array;
  /** 壊した本数（夜の通し。HUD の 2 行目・Result） */
  destroyed = 0;
  /** 魚雷のプールの枠ごと: 壊した（1）とその位置（絵の水中爆発。枠は 1 発で使い切る＝作り直さない） */
  readonly killed: Uint8Array;
  readonly killX: Float64Array;
  readonly killY: Float64Array;
  private readonly rng: SeededRng;

  /** 世界は of から（tests は値を替えて直に作る）。capacity は魚雷のプールの長さ・wakeVisible はプールの魚雷の型の雷跡が見えるか */
  constructor(readonly p: TorpedoDefenseParams, g: DefenseShips, capacity: number, private readonly wakeVisible: boolean, seed: number) {
    this.st = createTorpedoDefense(p, g.ships.length, capacity);
    this.engagements = new Uint8Array(g.ships.length);
    for (let i = 0; i < g.ships.length; i++) this.engagements[i] = torpedoDefenseEngagements(p, defenseGuns(g.gunneryAt(i).guns));
    this.killed = new Uint8Array(capacity);
    this.killX = new Float64Array(capacity);
    this.killY = new Float64Array(capacity);
    this.rng = new SeededRng((seed + TORPEDO_DEFENSE_SEED_OFFSET) >>> 0);
  }

  /** 史実モードの世界だけ world-enemies が呼ぶ（値は hit_rate_model.json の historical_mode.torpedo_defense＝V-TD1・任務の倍率は 1。プールの長さは世界の魚雷のプールと同じ式） */
  static of(data: GameData, mission: { readonly torpedoId: string; readonly playerBoatId: string }, g: DefenseShips, seed: number): ShipTorpedoDefense {
    return new ShipTorpedoDefense(getTorpedoDefenseParams(data), g, getBoatTorpedoCount(data, mission.playerBoatId), torpedoWakeVisible(data, mission.torpedoId), seed);
  }

  /** 固定ステップ（魚雷のプールを進める直前）: 撃てる魚雷の印を合わせ、艦の順に core の 1 ステップ（乱数は準備の後の撃っている口ごとに 1 回） */
  step(g: DefenseShips, torps: readonly TorpedoState[], realDt: number): void {
    const st = this.st;
    const n = st.eligible.length;
    for (let i = 0; i < n; i++) {
      const t = torps[i];
      st.eligible[i] = this.wakeVisible && t !== undefined && t.active && !t.resolved ? 1 : 0;
    }
    for (let i = 0; i < g.ships.length; i++) {
      const d = g.ships[i]!;
      stepTorpedoDefenseShip(st, this.p, i, this.engagements[i]!, d.state.x, d.state.y, !d.out && (d.ai.playerDetected || d.ai.wakeSpotted), torps, realDt, this.rng, this);
    }
  }

  /** core の口（TorpedoDefenseFx）: 壊した魚雷を数えて位置を残す */
  onTorpedoShotDown(_ship: number, torpedo: number, x: number, y: number): void {
    this.destroyed++;
    if (torpedo < this.killed.length) {
      this.killed[torpedo] = 1;
      this.killX[torpedo] = x;
      this.killY[torpedo] = y;
    }
  }
}

/** Result の鍵（壊した魚雷が 1 本以上の夜だけ。無い夜・史実モードでない夜は鍵ごと無い＝Result は今のまま） */
export function torpedoDefenseResultPart(w: { readonly destroyers: { readonly torpedoDefense: ShipTorpedoDefense | null } | null }): { torpedoDefense?: { destroyed: number } } {
  const d = w.destroyers ? w.destroyers.torpedoDefense : null;
  return d && d.destroyed > 0 ? { torpedoDefense: { destroyed: d.destroyed } } : {};
}
