// 殴り込みモード（v0.10.1 S1a）の世界を、任務の絵の層（systems/wake-fx・fire-fx・ship-damage-fx・magazine-fx・torpedo-defense-fx）の読み口の形に写す（作る時に 1 回。中身は世界と絵への
// 参照と getter だけ＝毎フレーム確保しない・世界は読むだけ）。任務の自艇の枠（wake-fx の 0 番・fire-fx の自艇）は見えない空の物（殴り込みには「自艇」が無い。艇は米PT の枠＝隊の 12 隻）。
// 味方の艦は艦の枠（航跡・傷みの 3 段階・沈没）に入れ、誘爆・魚雷への射撃は敵の艦だけ。
// v0.13.1 IP6（ユーザーの要望 2026-12-22「小破、中破、大破の3段階」）: 艦の傷みは魚雷の本数と砲で失った船体の割合（gunShare）: 敵の護衛は味方の砲とブラックキャットの爆弾で削った船体
//   （前は絵に出なかった）・旗艦は砲と爆弾の「魚雷 1 本ぶん」が本数に入っている・味方の艦は九三式の本数（段と応急修理の沈む本数）と失った船体（応急修理で延びた船体の割合）。
import type Phaser from 'phaser';
import { PT_FATE_NONE, PT_FATE_SUNK } from '../core/pt-state';
import { RAID_FLAGSHIP, type RaidWorld } from '../core/raid-types';
import { lostShare } from '../core/ship-damage';
import type { FireWorldView } from './fire-fx';
import type { MagazineFxWorldView } from './magazine-fx';
import type { ShipDamageWorldView } from './ship-damage-view';
import type { TdefSplashes, TorpedoDefenseFxWorldView } from './torpedo-defense-fx';
import type { WakeWorldView } from './wake-fx';

type Img = Phaser.GameObjects.Image;

/** 見えない空の船体（任務の自艇の枠を埋める） */
const NO_HULL = { visible: false, alpha: 0, displayWidth: 1, displayHeight: 1, rotation: 0 } as const;
const NO_STATE = { x: 0, y: 0, headingDeg: 0, speedMps: 0 } as const;

/** 艦の枠（敵の艦 → 味方の艦の順）: 船体の絵・状態・魚雷の命中の数・砲で失った船体の割合・沈み始めたか・去ったか・寸法 */
interface ShipProbe {
  readonly sprite: Img;
  readonly state: RaidWorld['ships'][number]['state'];
  readonly hitsTaken: number;
  readonly gunShare: number;
  readonly sinking: boolean;
  readonly out: boolean;
  readonly spec: { readonly hitsToSink: number; readonly lengthM: number; readonly beamM: number };
  /** 旗艦（v0.13.16: 沈没の段がもっと大きい） */
  readonly flagship?: boolean;
}

/** 艇の枠（米PT の枠の形）: 位置・HP・燃えている（命中の数 1）・沈んだか海域を出た（結末） */
interface BoatProbe {
  readonly x: number;
  readonly y: number;
  readonly headingDeg: number;
  readonly speedMps: number;
  readonly hp: number;
  readonly hitsTaken: number;
  readonly fate: number;
}

export interface RaidArtViews {
  readonly wake: WakeWorldView;
  readonly fire: FireWorldView;
  readonly shipDamage: ShipDamageWorldView;
  readonly magazine: MagazineFxWorldView;
  readonly tdef: TorpedoDefenseFxWorldView;
  /** 魚雷への射撃で壊れた魚雷の記録（壊れた順の番号。torpedo-defense-fx が 1 回ずつ水中爆発。1 夜に撃てる本数＝プールの長さを超えない） */
  readonly killed: Uint8Array;
  readonly killX: Float64Array;
  readonly killY: Float64Array;
}

/** 絵の層の読み口を組む（hulls・allyHulls・boatImgs は systems/raid-ships-view・raid-boats-view の Image） */
export function buildRaidArtViews(w: RaidWorld, hulls: readonly Img[], allyHulls: readonly Img[], boatImgs: readonly Img[], splashes: TdefSplashes): RaidArtViews {
  const enemy: ShipProbe[] = w.ships.map((s, i) => ({
    sprite: hulls[i]!,
    state: s.state,
    get hitsTaken() { return s.hitsTaken; },
    get gunShare() { return lostShare(s.hullHp, s.kit.hullHp); },
    get sinking() { return s.sinking; },
    get out() { return s.sinking; },
    spec: { hitsToSink: s.kit.hitsToSink, lengthM: s.kit.lengthM, beamM: s.kit.beamM },
    flagship: i === RAID_FLAGSHIP,
  }));
  // v0.13.1 S2: 味方の艦は段ごとの記録の寸法と満ちた船体（IP6: 沈む本数は九三式の段ごとの本数。母艦の応急修理で増えた本数も）
  const allies: ShipProbe[] = w.allies.map((a, i) => ({
    sprite: allyHulls[i]!,
    state: a.state,
    get hitsTaken() { return a.torpedoHitsTaken; },
    get gunShare() { return lostShare(a.hp, a.maxHp); },
    get sinking() { return !a.afloat; },
    get out() { return !a.afloat; },
    spec: { hitsToSink: w.setup.allyTiers[a.tier]!.torpedoHitsToSink, lengthM: a.kit.lengthM, beamM: a.kit.beamM },
  }));
  const ships = [...enemy, ...allies];
  const boats: BoatProbe[] = w.boats.map((b) => ({
    get x() { return b.state.x; },
    get y() { return b.state.y; },
    get headingDeg() { return b.state.headingDeg; },
    get speedMps() { return b.state.speedMps; },
    get hp() { return b.damage.hp; },
    get hitsTaken() { return b.damage.fireLeftS > 0 ? 1 : 0; },
    get fate() { return b.afloat && !b.gone ? PT_FATE_NONE : PT_FATE_SUNK; },
  }));
  const pts = { sprites: boatImgs, section: { boats } };
  const killed = new Uint8Array(Math.max(1, w.torpedoes.length));
  const killX = new Float64Array(killed.length);
  const killY = new Float64Array(killed.length);
  const log = w.magazine;
  let hasMagazine = false;
  for (const s of w.ships) if (s.kit.magazine !== null) hasMagazine = true;
  const magazine = hasMagazine
    ? {
        get detonations() {
          let n = 0;
          for (let i = 0; i < log.n; i++) if (!Number.isNaN(log.detonatedAtS[i]!)) n++;
          return n;
        },
        log,
      }
    : null;
  const engagements = Uint8Array.from(w.setup.stage.engagements);
  return {
    wake: { band: 'stop', boat: { sprite: NO_HULL, state: NO_STATE }, escort: null, gunboat: null, destroyers: { ships }, hunt: null, convoy: null, pts, evac: null },
    fire: { boat: { sprite: NO_HULL, state: NO_STATE, sinking: false }, damage: { fireLeftS: 0, hp: 0 }, escort: null, destroyers: { ships }, pts, landing: null },
    shipDamage: { destroyers: { ships } },
    magazine: { destroyers: { magazine, ships: enemy } },
    tdef: {
      destroyers: { torpedoDefense: { st: w.defense, p: w.setup.stage.defense, engagements, killed, killX, killY }, ships: enemy, gunneryAt: (i: number) => w.ships[i]!.kit.gunnery },
      torpedoes: { states: w.torpedoes },
      splashes,
      setup: { timeScale: w.setup.timeScale, torpedoParams: { speedMps: w.setup.torpedo.speedMps } },
    },
    killed,
    killX,
    killY,
  };
}
