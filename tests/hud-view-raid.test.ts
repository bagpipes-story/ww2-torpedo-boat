// 殴り込みの計器の値（v0.13.20。ui/hud-view-raid）: 乗っている隊の舵・役・煙幕、見つかる距離は世界の見張りと同じ式、乗れる隊が無い夜は前の艇の値を残さない。任務の側は tests/hud-view。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import {
  DOING_ASSAULT, DOING_ATTACK, DOING_DECOY, DOING_FLANK, DOING_MANUAL, DOING_NONE, DOING_STEALTH, DOING_WAVE, DOING_WITHDRAW, STEALTH_CLEAR, STEALTH_LIT, STEALTH_SEEN, STEALTH_SMOKE, SWITCH_AUTO, TALLY_ESCORTS, createHudView, type HudView,
} from '../src/core/hud-view';
import { RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH, RAID_ROLE_WAVE } from '../src/core/raid-data';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_WITHDRAW } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

const { writeRaidView } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'hud-view-raid'].join('/'))) as unknown as { writeRaidView(v: HudView, b: unknown, gun: boolean): void };

describe('殴り込みの計器の値', () => {
  const night = (): { w: ReturnType<typeof createRaidWorld>; v: HudView; b: { w: ReturnType<typeof createRaidWorld>; boarded: number } } => {
    const w = createRaidWorld(buildRaidSetup(gameData, 5), raidForceOf(3, 1, 'auto'), 1);
    return { w, v: createHudView(), b: { w, boarded: 0 } };
  };
  it('乗っている隊: 方針が舵を取っていれば「自動」、手を触れれば消える。［切替］は次の隊・1 隊だけなら自動へ', () => {
    const { w, v, b } = night();
    stepRaidWorld(w);
    writeRaidView(v, b, false);
    expect([v.autoHelm, v.squadNo, v.nextSquad, v.squadBoats, v.squadMax, v.hasFuel, v.tubes, v.aboard]).toEqual([true, 0, 1, 3, 3, false, 4, 4]);
    w.squads[0]!.manual = true;
    writeRaidView(v, b, true);
    expect([v.autoHelm, v.firing]).toEqual([false, true]);
    for (const k of [1, 2]) for (const bt of w.squads[k]!.boats) bt.afloat = false;
    writeRaidView(v, b, false);
    expect(v.nextSquad).toBe(SWITCH_AUTO);
  });
  it('乗っている隊が今している事: 人の舵 → 雷撃・離脱の段 → 方針の役', () => {
    const { w, v, b } = night();
    const sq = w.squads[0]!;
    const doing = (o: Partial<{ manual: boolean; phase: number; role: number }>): number => {
      Object.assign(sq, { manual: false, phase: RAID_PH_APPROACH, role: RAID_ROLE_DECOY }, o);
      writeRaidView(v, b, false);
      return v.doing;
    };
    expect([RAID_ROLE_ASSAULT, RAID_ROLE_STEALTH, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_WAVE].map((role) => doing({ role }))).toEqual([DOING_ASSAULT, DOING_STEALTH, DOING_DECOY, DOING_FLANK, DOING_WAVE]);
    expect([doing({ phase: RAID_PH_ATTACK }), doing({ phase: RAID_PH_WITHDRAW }), doing({ manual: true, phase: RAID_PH_ATTACK })]).toEqual([DOING_ATTACK, DOING_WITHDRAW, DOING_MANUAL]);
  });
  it('乗れる隊が無くなれば、前の艇の値を残さない（HP・速さ・火災・煙幕・方位）', () => {
    const { w, v, b } = night();
    const lead = w.squads[0]!.boats[0]!;
    lead.damage.fireLeftS = 3;
    lead.state.speedMps = 18;
    w.squads[0]!.smoke.activeLeftS = 2;
    writeRaidView(v, b, false);
    expect([v.noBoat, v.fire, v.speedKt > 30, v.smokeLeftS]).toEqual([false, true, true, 2]);
    b.boarded = -1;
    writeRaidView(v, b, false);
    expect([v.noBoat, v.squadNo, v.hp, v.speedKt, v.band, v.fire, v.engine, v.smokeLeftS, v.smokeCoolS, v.hold01, v.detectM, v.stealth, v.doing, v.gunOk, v.autoHelm]).toEqual([true, -1, 0, 0, 0, false, false, 0, 0, 0, 0, STEALTH_CLEAR, DOING_NONE, false, false]);
    expect([v.enemyDeg, v.litDeg]).toEqual([NaN, NaN]);
  });
  it('一番近い艦との線が煙で切れていれば「煙幕の中」、見つかる距離も世界と同じ倍で縮む。見つかっている間は「発見された！」のまま', () => {
    const w = createRaidWorld(buildRaidSetup(gameData, 1), raidForceOf(1, 0, 'auto'), 1);
    const v = createHudView();
    const b = { w, boarded: 0 };
    const sq = w.squads[0]!;
    const lead = sq.boats[0]!;
    writeRaidView(v, b, false);
    const open = v.detectM;
    const near = w.ships.filter((s) => !s.sinking).sort((p, q) => Math.hypot(p.state.x - lead.state.x, p.state.y - lead.state.y) - Math.hypot(q.state.x - lead.state.x, q.state.y - lead.state.y))[0]!;
    Object.assign(sq.smoke.puffs[0]!, { active: true, x: (near.state.x + lead.state.x) / 2, y: (near.state.y + lead.state.y) / 2 });
    sq.smokeLive = true;
    writeRaidView(v, b, false);
    expect([v.stealth, v.smoked]).toEqual([STEALTH_SMOKE, true]);
    expect(v.detectM).toBeCloseTo(open * w.setup.vis.smokeFactor, 6);
    near.seenLeftS[lead.unit] = 4;
    writeRaidView(v, b, false);
    expect([v.stealth, v.smoked]).toEqual([STEALTH_SEEN, true]);
  });
  it('旗艦の命中は 0 から数え上げ、護衛は沈んだ数／全部', () => {
    const { w, v, b } = night();
    writeRaidView(v, b, false);
    expect([v.flagHits, v.flagOf, v.tally, v.tallySunk, v.tallyOf]).toEqual([0, w.ships[RAID_FLAGSHIP]!.kit.hitsToSink, TALLY_ESCORTS, 0, w.ships.length - 1]);
    w.ships[RAID_FLAGSHIP]!.hitsTaken = 5;
    w.ships[1]!.sinking = true;
    writeRaidView(v, b, false);
    expect([v.flagHits, v.tallySunk]).toEqual([5, 1]);
  });
  it('見つかる距離は世界の見張りと同じ: 見つかる直前のコマまで、出した距離の外にいる（目だけの面・レーダーの見張り艦のいる面・機銃の閃光）', () => {
    for (const stage of [1, 2, 5, 9]) {
      const w = createRaidWorld(buildRaidSetup(gameData, stage), raidForceOf(3, 0, 'auto'), 3);
      const v = createHudView();
      const b = { w, boarded: 0 };
      const lead = w.squads[0]!.boats[0]!;
      let nearest = Infinity;
      let checked = 0;
      for (let i = 0; i < 60 * 240; i++) {
        stepRaidWorld(w);
        if (!lead.afloat || w.end !== 0) break;
        writeRaidView(v, b, false);
        const hot = w.ships.some((s) => s.seenLeftS[lead.unit]! > 0);
        nearest = Math.min(...w.ships.filter((s) => !s.sinking).map((s) => Math.hypot(s.state.x - lead.state.x, s.state.y - lead.state.y)));
        if (hot) {
          // 見つかったコマの距離は、出していた距離の内（隊の次の 1 歩ぶんの余り）
          expect(nearest, `${stage} 面 ${i}`).toBeLessThan(v.detectM * 1.02 + 5);
          expect(v.stealth === STEALTH_SEEN || v.stealth === STEALTH_LIT).toBe(true);
          expect(v.hold01).toBeGreaterThan(0.9);
          checked++;
          break;
        }
      }
      expect(checked, `${stage} 面`).toBe(1);
    }
    // 見張り艦のレーダーは速さに依らない・沈めば目だけに戻る。閃光の間は遠くまで見える
    const w = createRaidWorld(buildRaidSetup(gameData, 5), raidForceOf(1, 0, 'auto'), 1);
    const sg = w.setup.stage;
    const v = createHudView();
    writeRaidView(v, { w, boarded: 0 }, false);
    expect(sg.radarShip).toBeGreaterThanOrEqual(0);
    expect(v.detectM).toBe(sg.radarRangeM);
    w.ships[sg.radarShip]!.sinking = true;
    writeRaidView(v, { w, boarded: 0 }, false);
    const eyes = v.detectM;
    expect(eyes).toBeLessThan(sg.radarRangeM);
    w.squads[0]!.boats[0]!.flashLeftS = 1;
    writeRaidView(v, { w, boarded: 0 }, false);
    expect(v.detectM).toBe(Math.max(eyes, w.setup.rules.doctrines.decoy.flashRevealM));
  });
});
