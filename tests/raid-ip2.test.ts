// 殴り込みモード（v0.10.1 IP2）: 味方の駆逐艦の両舷からの雷撃（core/raid-tubes・raid-ally）と離脱、味方の駆逐艦がいる夜の集中砲火（core/raid-enemy-guns の砲の組・raid-enemy-torpedoes の
// 護衛の九三式）、駆逐艦のいない夜は今のまま（組も護衛の魚雷も無く、新しい乱数 +60・+61 を引かない）、出来事の口（systems/raid-fx-bridge）。
// ユーザーの要望（2026-12-05）「駆逐艦の魚雷発射が魚雷艇と同じく正面から発射しているため、通常の駆逐艦と同じく両舷から射出するようにしてください。また、駆逐艦が優遇されているというか、
// 実際に敵艦と距離詰めると主砲、副砲、敵の駆逐艦の魚雷から集中砲火浴びると思うんだよね」
import { describe, expect, it } from 'vitest';
import { RAID_EV_ALLY_TORPEDOED, RAID_EV_ENEMY_TORPEDO, raidEventIndex } from '../src/core/raid-events';
import { raidNearestSeenAlly } from '../src/core/raid-enemy-guns';
import { raidEnemyTorpedoAttack, stepRaidEnemyTorpedoes } from '../src/core/raid-enemy-torpedoes';
import { raidBeamHeading, raidTubePoint, raidTubeSide } from '../src/core/raid-tubes';
import { RAID_END_NONE, RAID_FLAGSHIP, RAID_SEED_ENEMY_TORPEDO, RAID_SEED_SHIP_GUN, type RaidFx, type RaidWorld } from '../src/core/raid-types';
import { stepRaidAllies } from '../src/core/raid-ally';
import { raidUnitState } from '../src/core/raid-units';
import { stepRaidWorld } from '../src/core/raid-world';
import { SeededRng } from '../src/core/rng';
import { launchTorpedo } from '../src/core/torpedo';
import { wrapDeg180 } from '../src/core/units';
import { RaidFxBridge, type RaidFxOut } from '../src/systems/raid-fx-bridge';
import { createRaidEventLog } from '../src/core/raid-events';
import { createRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_RULES, RAID_SETUP, raidRun, raidSetup, raidWorld } from './raid-kit';

const ids = (p: { guns: readonly { id: string }[] } | null): string[] | null => (p === null ? null : p.guns.map((g) => g.id));

/** 発射ごとの記録（fx の onTorpedoLaunch の時点＝出たばかりの魚雷と撃った味方の駆逐艦の姿勢） */
interface Shot { x: number; y: number; h: number; ax: number; ay: number; ah: number }

function quietFx(over: Partial<RaidFx> = {}): RaidFx {
  return {
    onShellFire: () => {}, onShellImpact: () => {}, onTorpedoHit: () => {}, onShipSinking: () => {}, onUnitSunk: () => {}, onTorpedoLaunch: () => {}, onTorpedoShotDown: () => {},
    onGroupFire: () => {}, onGroupImpact: () => {}, onEnemyTorpedoLaunch: () => {}, onAllyTorpedoed: () => {}, ...over,
  };
}

/** 味方の駆逐艦 1 隻の夜（記録の発射は shots へ） */
function allyNight(seed: number, shots: Shot[]): RaidWorld {
  let w: RaidWorld | null = null;
  const fx = quietFx({
    onTorpedoLaunch: (unit: number) => {
      const ww = w!;
      if (unit < ww.boats.length) return;
      const a = ww.allies[unit - ww.boats.length]!;
      for (let i = 0; i < ww.torpedoes.length; i++) {
        const t = ww.torpedoes[i]!;
        if (t.active && t.runM === 0 && ww.torpedoOwner[i] === unit) shots.push({ x: t.x, y: t.y, h: t.baseHeadingDeg - t.erraticBiasDeg, ax: a.state.x, ay: a.state.y, ah: a.state.headingDeg });
      }
    },
  });
  w = createRaidWorld(RAID_SETUP, raidForceOf(1, 1, 'assault'), seed, fx);
  return w;
}

/** 味方の駆逐艦だけを 1 ステップ（照らされの旗 lit を世界の敵の目で上書きさせない） */
function stepAlly1(w: RaidWorld): void {
  stepRaidAllies(w, w.setup.stepS * w.setup.timeScale, w.setup.stepS);
}

/** 味方の駆逐艦を旗艦から bearing の方へ range m に置き、艦首を heading に（止めて） */
function placeAlly(w: RaidWorld, bearingDeg: number, rangeM: number, headingDeg: number): void {
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const a = w.allies[0]!;
  const r = (bearingDeg * Math.PI) / 180;
  a.state.x = f.x + Math.sin(r) * rangeM;
  a.state.y = f.y - Math.cos(r) * rangeM;
  a.state.headingDeg = headingDeg;
  a.state.speedMps = 0;
  // v0.13.1 IP4-4（ユーザーの決め: 開戦 6 秒は艦が撃たない）: 場面は開戦の enemy.open_fire_s 秒の後（その前は味方の艦も撃たない＝tests/raid-open-fire）
  w.nowS = Math.max(w.nowS, RAID_RULES.enemy.openFireS);
}

describe('発射管（core/raid-tubes）', () => {
  it('射界は艦首から左右どちらかの舷へ測った [下, 上]（境は含む）。正面・真後ろは撃てない', () => {
    const arc: [number, number] = [45, 135];
    expect(raidTubeSide(0, 90, arc)).toBe(1);
    expect(raidTubeSide(0, -90, arc)).toBe(-1);
    expect(raidTubeSide(0, 45, arc)).toBe(1);
    expect(raidTubeSide(0, 135, arc)).toBe(1);
    expect(raidTubeSide(350, 80, arc)).toBe(1);
    for (const aim of [0, 30, -30, 150, 180, -170]) expect(raidTubeSide(0, aim, arc)).toBe(0);
  });
  it('射界の外の見越しは近い方の正横へ回す', () => {
    for (const [h, aim] of [[0, 10], [0, -10], [200, 170], [90, 280]] as const) {
      const turned = raidBeamHeading(h, aim);
      expect(Math.abs(Math.abs(wrapDeg180(aim - turned)) - 90)).toBeLessThan(1e-9);
      expect(Math.sign(wrapDeg180(aim - turned))).toBe(Math.sign(wrapDeg180(aim - h)) || 1);
    }
  });
  it('発射点は艦首へ along・舷へ半幅（北向きの右舷は東・東向きの左舷は北）', () => {
    const out = { x: 0, y: 0 };
    expect(raidTubePoint(1000, 1000, 0, 10, 1, 12, out)).toEqual({ x: 1012, y: 990 });
    const p = raidTubePoint(1000, 1000, 90, 10, -1, 12, out);
    expect(p.x).toBeCloseTo(1010, 9);
    expect(p.y).toBeCloseTo(988, 9);
  });
});

describe('味方の駆逐艦の両舷からの雷撃（core/raid-ally）', () => {
  const kit = RAID_SETUP.ally;
  const halfBeam = (kit.beamM * kit.hitScale) / 2;

  it('旗艦が正横なら針路はそのまま、舷側の発射管 2 基を交互に、見越し ± 扇で 10 本（艦首の向きには撃たない）', () => {
    const shots: Shot[] = [];
    const w = allyNight(3, shots);
    placeAlly(w, 180, 3000, 90); // 旗艦は北＝東向きの艦の左舷の正横
    raidRun(w, 8);
    expect(shots.length).toBe(RAID_RULES.allies.torpedoes);
    shots.forEach((s, k) => {
      const rel = wrapDeg180(s.h - s.ah);
      expect(Math.abs(rel), `本 ${k}`).toBeGreaterThanOrEqual(RAID_RULES.allies.tubeArcDeg[0] - 15);
      expect(rel, `本 ${k} は左舷`).toBeLessThan(0);
      // 発射点＝撃った時の姿勢の発射管（2 基を交互）の左舷
      const want = raidTubePoint(s.ax, s.ay, s.ah, kit.tubeOffsetsM[k % kit.tubeOffsetsM.length]!, -1, halfBeam, { x: 0, y: 0 });
      expect(s.x).toBeCloseTo(want.x, 6);
      expect(s.y).toBeCloseTo(want.y, 6);
    });
    // 発射管の位置は記録の長さ × 当たりの倍で、艦の中ほどの後ろ寄り（フレッチャー級の絵の tubes と同じ割合）
    expect(kit.tubeOffsetsM.map((m) => Math.round(m * 10) / 10)).toEqual(RAID_RULES.allies.tubePositions.map((f) => Math.round((0.5 - f) * kit.lengthM * kit.hitScale * 10) / 10));
    expect(Math.max(...kit.tubeOffsetsM)).toBeLessThan(0);
  });

  it('旗艦が艦首の向き（射界の外）なら撃たずに近い方の正横へ回り、回ってから舷側へ撃つ', () => {
    const shots: Shot[] = [];
    const w = allyNight(4, shots);
    placeAlly(w, 180, 3000, 0); // 旗艦は真正面
    stepRaidWorld(w);
    expect(w.allies[0]!.salvoLeft).toBe(0);
    expect(shots.length).toBe(0);
    raidRun(w, 30);
    expect(shots.length).toBeGreaterThan(0);
    for (const s of shots) {
      const rel = Math.abs(wrapDeg180(s.h - s.ah));
      expect(rel).toBeGreaterThanOrEqual(RAID_RULES.allies.tubeArcDeg[0] - 15);
      expect(rel).toBeLessThanOrEqual(RAID_RULES.allies.tubeArcDeg[1] + 15);
    }
  });

  // v0.10.3 IP1（ユーザーの要望 2026-12-08「駆逐艦は魚雷撃っても逃げずに砲撃で戦う」・答え「10本を打ち切り後、主砲で応戦」）: IP2 の「撃ち終えたら離脱して海域を出る」をやめた
  it('撃ち終えても離れず、hold_range_m の輪の上に残って砲を撃ち続ける（gone にならない。v0.10.3 IP1）', () => {
    let w: RaidWorld | null = null;
    let allyShots = 0;
    const fx = quietFx({
      onShellFire: (x: number, y: number) => {
        const s = w!.allies[0]!.state;
        if (Math.hypot(x - s.x, y - s.y) < 80) allyShots++;
      },
    });
    w = createRaidWorld(RAID_SETUP, raidForceOf(1, 1, 'assault'), 5, fx);
    const a = w.allies[0]!;
    placeAlly(w, 180, 3000, 90);
    a.hp = 1e6; // 集中砲火で 20〜30 秒で沈む（輪に残る動きだけを見るため砲では沈まないように。九三式の 1 本では沈む）
    raidRun(w, 8);
    expect(a.torpedoesLeft).toBe(0);
    const shots0 = allyShots;
    const f = w.ships[RAID_FLAGSHIP]!.state;
    const far = RAID_RULES.allies.holdRangeM + RAID_RULES.doctrines.decoy.orbitBandM + 800; // IP2 の離脱なら 30 秒ほどで超える
    let checked = 0;
    for (let k = 0; k < 10 && w.end === RAID_END_NONE && a.afloat; k++) {
      raidRun(w, 5);
      if (!a.afloat) break;
      expect(a.gone).toBe(false);
      expect(raidUnitState(w, a.unit)).not.toBeNull();
      expect(Math.hypot(a.state.x - f.x, a.state.y - f.y)).toBeLessThan(far);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(3);
    expect(allyShots).toBeGreaterThan(shots0);
  }, 30_000);

  it('照らされている時だけ lit_torpedo_range_m から撃つ（遠距離雷撃の写しで 3,800 m。照らされていなければ torpedo_range_m まで寄る。v0.10.3 IP1）', () => {
    const rules = { ...RAID_SETUP.rules, allies: { ...RAID_SETUP.rules.allies, litTorpedoRangeM: 3800 } };
    const su = { ...RAID_SETUP, rules };
    for (const lit of [true, false]) {
      const w = createRaidWorld(su, raidForceOf(1, 1, 'assault'), 4, quietFx());
      const a = w.allies[0]!;
      placeAlly(w, 180, 3600, 90); // 正横（舷側の射界の内）・3,300 と 3,800 の間
      a.lit = lit;
      w.ships[RAID_FLAGSHIP]!.state.speedMps = 0;
      stepAlly1(w);
      expect(a.salvoLeft > 0, `lit ${lit}`).toBe(lit);
    }
  });
});

describe('駆逐艦のいない夜は今のまま（組も護衛の魚雷も無い・新しい乱数を引かない）', () => {
  it('砲は記録の全部の砲の 1 組・護衛の魚雷のプールは 0・seed+60 と +61 は 1 夜回しても引かない', () => {
    const seed = 11;
    const w = raidWorld(4, 0, 'auto', seed);
    expect(w.split).toBe(false);
    expect(w.enemyTorpedoes.length).toBe(0);
    for (const s of w.ships) {
      expect(s.gunParams).toBe(s.kit.gunnery);
      expect([s.priority, s.main, s.torpedoesLeft]).toEqual([null, null, 0]);
    }
    raidRun(w, RAID_SETUP.stage.durationS);
    expect(w.rng.shipGun.next()).toBe(new SeededRng(seed + RAID_SEED_SHIP_GUN).next());
    expect(w.rng.enemyTorpedo.next()).toBe(new SeededRng(seed + RAID_SEED_ENEMY_TORPEDO).next());
    expect([RAID_SEED_SHIP_GUN, RAID_SEED_ENEMY_TORPEDO]).toEqual([60, 61]);
  }, 60_000);
});

describe('駆逐艦がいる夜の集中砲火（core/raid-enemy-guns・raid-enemy-torpedoes）', () => {
  it('砲の組: 扶桑型は主砲（ship_guns）・副砲（priority）・高角砲と 25 mm（今の目標）、護衛は主砲（priority）・25 mm、最上は主砲・高角砲と 25 mm。護衛は九三式 8 本', () => {
    const w = raidWorld(4, 2, 'auto', 1);
    expect(w.split).toBe(true);
    const [flag, ...escorts] = w.ships;
    expect([ids(flag!.gunParams), ids(flag!.priority?.params ?? null), ids(flag!.main?.params ?? null), flag!.torpedoesLeft]).toEqual([['aa_127mm', 'aa_25mm'], ['sec_152mm'], ['main_356mm'], 0]);
    for (const e of escorts) expect([ids(e.gunParams), ids(e.priority?.params ?? null), e.main, e.torpedoesLeft]).toEqual([['aa_25mm'], ['main_127mm'], null, 8]);
    expect(w.enemyTorpedoes.length).toBe(8 * escorts.length);
    const w3 = createRaidWorld(raidSetup(3), raidForceOf(4, 2, 'auto'), 1);
    expect([ids(w3.ships[0]!.gunParams), w3.ships[0]!.priority, ids(w3.ships[0]!.main?.params ?? null)]).toEqual([['sec_127mm', 'aa_25mm'], null, ['main_203mm']]);
    // 主砲の届く距離と組の弾のプール
    expect(flag!.main!.reachM).toBe(6000);
    expect(flag!.main!.state.shells.length).toBe(RAID_RULES.enemy.shipFire.shellPool);
  });

  it('主砲は照らされた味方の駆逐艦だけを撃つ（艇は撃たない）・副砲と護衛の主砲は照らされた味方の駆逐艦を先に、いなければ今の目標・主砲は実際に撃つ', () => {
    let mainFired = 0;
    let prioAtAlly = 0;
    for (const seed of [1, 2, 3]) {
      const w = createRaidWorld(RAID_SETUP, raidForceOf(4, 2, 'auto'), seed, quietFx({ onGroupFire: (_s, g) => void (g === 2 && mainFired++) }));
      raidRun(w, 150, () => {
        for (const s of w.ships) {
          if (s.sinking) continue;
          if (s.main !== null) {
            expect(s.main.target === -1 || s.main.target >= w.boats.length).toBe(true);
            if (s.main.target >= 0) expect(w.allies[s.main.target - w.boats.length]!.lit).toBe(true);
          }
          if (s.priority !== null) {
            // 味方の駆逐艦を撃っていればその艦が見えていて照らされている（同じステップの後半の魚雷で沈むことはある）。そうでなければ見えていて届く照らされた味方の駆逐艦は無く、今の目標を撃つ
            // （今の目標が味方の駆逐艦なら、照らされていなくても今の目標として持つ＝撃つのは light の組が照らした時だけ）
            const t = s.priority.target;
            if (t >= w.boats.length && t !== s.target) {
              prioAtAlly++;
              expect(s.seenLeftS[t]!).toBeGreaterThan(0);
              expect(w.allies[t - w.boats.length]!.lit).toBe(true);
            } else if (t >= w.boats.length) prioAtAlly++;
            else if (w.nowS >= RAID_RULES.enemy.openFireS) {
              // v0.13.1 IP4-4: 開戦の open_fire_s 秒は砲の組を進めない（目標は -1 のまま）＝その後だけ見る
              expect(t).toBe(s.target);
              expect(raidNearestSeenAlly(w, s, s.priority.reachM, true)).toBe(-1);
            }
          }
        }
      });
    }
    expect(mainFired).toBeGreaterThan(0);
    expect(prioAtAlly).toBeGreaterThan(0);
  }, 60_000);

  it('護衛の雷撃: 見えていて射程の内の味方の駆逐艦が舷側の射界にあれば、舷側の発射管から 4 本の扇を 1 度に（間を空けて 2 回まで）。正面・見えない・遠いは撃たない', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(1, 1, 'assault'), 7, quietFx());
    const ta = RAID_RULES.enemy.torpedoAttack;
    const s = w.ships[1]!;
    const a = w.allies[0]!;
    const put = (relDeg: number, rangeM: number): void => {
      const b = ((s.state.headingDeg + relDeg) * Math.PI) / 180;
      a.state.x = s.state.x + Math.sin(b) * rangeM;
      a.state.y = s.state.y - Math.cos(b) * rangeM;
      a.state.headingDeg = s.state.headingDeg;
      a.state.speedMps = 0;
    };
    const live = (): number => w.enemyTorpedoes.filter((t) => t.active).length;
    // 見えていない
    put(90, 3000);
    s.seenLeftS[a.unit] = 0;
    raidEnemyTorpedoAttack(w, s, RAID_SETUP.stepS);
    expect(live()).toBe(0);
    // 見えていても正面（射界の外）・射程の外
    s.seenLeftS[a.unit] = 10;
    put(0, 3000);
    raidEnemyTorpedoAttack(w, s, RAID_SETUP.stepS);
    put(90, ta.fireRangeM + 200);
    raidEnemyTorpedoAttack(w, s, RAID_SETUP.stepS);
    expect(live()).toBe(0);
    // 右舷の正横 3,000 m: 4 本・右舷の発射点・向きは右舷へ
    put(90, 3000);
    raidEnemyTorpedoAttack(w, s, RAID_SETUP.stepS);
    const runs = w.enemyTorpedoes.filter((t) => t.active);
    expect(runs.length).toBe(ta.salvo);
    const kit = s.kit;
    const pt = raidTubePoint(s.state.x, s.state.y, s.state.headingDeg, kit.tubeOffsetsM[0]!, 1, (kit.beamM * kit.hitScale) / 2, { x: 0, y: 0 });
    for (const t of runs) {
      expect([t.x, t.y]).toEqual([pt.x, pt.y]);
      const rel = wrapDeg180(t.baseHeadingDeg - t.erraticBiasDeg - s.state.headingDeg);
      expect(rel).toBeGreaterThan(ta.tubeArcDeg[0] - 15);
      expect(rel).toBeLessThan(ta.tubeArcDeg[1] + 15);
    }
    expect([s.torpedoesLeft, s.salvosFired, s.torpedoGapS, w.enemyTorpedoesFired]).toEqual([ta.torpedoes - ta.salvo, 1, ta.salvoGapS, ta.salvo]);
    // 間の内は撃たない
    raidEnemyTorpedoAttack(w, s, RAID_SETUP.stepS);
    expect(w.enemyTorpedoesFired).toBe(ta.salvo);
  });

  it('護衛の魚雷は艇と敵の艦の下を抜け、味方の駆逐艦に当たれば 1 本で沈める（不発は沈めない）', () => {
    const torpedoed: number[] = [];
    const w = createRaidWorld(RAID_SETUP, raidForceOf(1, 1, 'assault'), 9, quietFx({ onAllyTorpedoed: (i, _x, _y, dud) => void torpedoed.push(dud ? -1 : i) }));
    const tp = RAID_SETUP.enemyTorpedo;
    const t = w.enemyTorpedoes[0]!;
    const shoot = (x: number, y: number, dud: boolean): void => {
      launchTorpedo(t, x, y, 0, dud, false, 0, 0, 0);
      t.runM = tp.armingM + 1;
      stepRaidEnemyTorpedoes(w, RAID_SETUP.stepS * RAID_SETUP.timeScale, RAID_SETUP.stepS);
    };
    const boat = w.boats[0]!;
    shoot(boat.state.x, boat.state.y, false);
    expect(t.active).toBe(true);
    expect(boat.afloat).toBe(true);
    const ship = w.ships[2]!;
    shoot(ship.state.x, ship.state.y, false);
    expect(t.active).toBe(true);
    const a = w.allies[0]!;
    shoot(a.state.x, a.state.y, true);
    expect([t.active, a.afloat, torpedoed]).toEqual([false, true, [-1]]);
    shoot(a.state.x, a.state.y, false);
    expect([t.active, a.afloat, a.torpedoHitsTaken, w.allyTorpedoHits, torpedoed]).toEqual([false, false, 1, 1, [-1, 0]]);
    expect(RAID_RULES.enemy.torpedoAttack.hitsToSinkAlly).toBe(1);
  });

  it('1 面の全戦力の夜で護衛は九三式を撃ち、味方の駆逐艦に当たる夜がある（決まった seed）', () => {
    let fired = 0;
    let hits = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = raidWorld(4, 2, 'auto', seed);
      raidRun(w, RAID_SETUP.stage.durationS);
      fired += w.enemyTorpedoesFired;
      hits += w.allyTorpedoHits;
      for (let i = 0; i < w.enemyTorpedoes.length; i++) if (w.enemyTorpedoOwner[i]! >= 0) expect(w.ships[w.enemyTorpedoOwner[i]!]!.kit.enemyId).toBe('ijn_destroyer');
    }
    expect(fired).toBeGreaterThan(0);
    expect(hits).toBeGreaterThan(0);
  }, 60_000);
});

describe('出来事の口（systems/raid-fx-bridge）', () => {
  it('主砲は大きい閃光と水柱・副砲は普段の閃光と水柱・護衛の雷撃の知らせは間を空ける・敵の魚雷の命中は魚雷の命中の見た目と知らせ', () => {
    const calls: string[] = [];
    const out: RaidFxOut = {
      muzzle: () => void calls.push('muzzle'), splash: () => void calls.push('splash'), torpedoHit: (_x, _y, dud) => void calls.push(`hit${dud ? '-dud' : ''}`), unitSunk: () => {}, shotDown: () => {},
      bigMuzzle: () => void calls.push('bigMuzzle'), bigSplash: (_x, _y, _hit, gunId) => void calls.push(`bigSplash:${gunId}`),
    };
    const log = createRaidEventLog(16);
    const fx = new RaidFxBridge(log, 4);
    fx.w = raidWorld(4, 2, 'auto', 1);
    fx.out = out;
    fx.onGroupFire(0, 2, 100, 100);
    fx.onGroupImpact(0, 2, 0, 100, 100, false);
    fx.onGroupFire(1, 1, 100, 100);
    fx.onGroupImpact(1, 1, 0, 100, 100, true);
    expect(calls).toEqual(['bigMuzzle', 'bigSplash:main_356mm', 'muzzle', 'splash']);
    fx.onEnemyTorpedoLaunch(1);
    fx.onEnemyTorpedoLaunch(2);
    fx.onAllyTorpedoed(1, 5, 5, false);
    expect(log.seq).toBe(2);
    expect([log.kind[raidEventIndex(log, 1)], log.a[raidEventIndex(log, 1)]]).toEqual([RAID_EV_ENEMY_TORPEDO, 1]);
    expect([log.kind[raidEventIndex(log, 2)], log.a[raidEventIndex(log, 2)], log.b[raidEventIndex(log, 2)]]).toEqual([RAID_EV_ALLY_TORPEDOED, 1, 0]);
    expect(calls[calls.length - 1]).toBe('hit');
  });
});
