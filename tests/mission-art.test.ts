// 任務の絵を画面の裏で作る列（v0.13.17。assets/mission-art・systems/title-bake・frame-clock・gfx-level の late）: 余った時間だけ・遅れたコマは譲る・選択画面と出撃準備の画面が同じ仕事を続ける・任務でない画面では下ろす。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { landShores } from '../src/assets/land-source';
import { gameData } from '../src/config/game-data';
import { MISSION_ART_BRIEF, MISSION_ART_ENTRY, MISSION_ART_PLAY, TITLE_BAKE } from '../src/config/mission-art-config';
import { hasHardVariant } from '../src/config/mission-data';
import { GfxLevel } from '../src/systems/gfx-level';
import { buildWorldSetup } from '../src/systems/world-setup';
import { LAND_MISSIONS } from './land-kit';

const read = (f: string): string => readFileSync(f, 'utf8');

describe('時間の決め', () => {
  it('どの画面も 1 コマの目標は 60 コマの間（16.7 ms）より短い。任務の中と出撃準備は下限があり、必ず進む', () => {
    for (const [target, least, most] of [MISSION_ART_ENTRY, MISSION_ART_BRIEF, ...MISSION_ART_PLAY]) {
      expect(target).toBeLessThanOrEqual(12);
      expect(least).toBeGreaterThan(0);
      expect(most).toBeGreaterThanOrEqual(least);
    }
    expect(TITLE_BAKE[1]).toBe(0); // 選択画面は余りが無ければ休む
  });
  it('遅れたコマか: 60 コマの端末で 1 コマ落ちた時・30 コマがふつうの端末（低電力モード）では 30 コマは遅れでない', () => {
    const fast = new GfxLevel(), low = new GfxLevel();
    for (let i = 0; i < 400; i++) { fast.rest(16.7); low.rest(33.3); }
    expect([fast.late(16.7), fast.late(33.3)]).toEqual([false, true]);
    expect([low.late(33.3), low.late(66)]).toEqual([false, true]);
  });
  it('陸を焼く間に絵の重さの段が下がらない: 自分の仕事が 12 ms の端末で、焼く仕事が余り（11 ms まで）と下限だけを使い、長く焼いたコマは数えない', () => {
    const g = new GfxLevel();
    for (let i = 0; i < 600; i++) g.rest(16.7);
    g.setBattle(true);
    let last = 16.7;
    for (let t = 0; t < 60; ) {
      const room = MISSION_ART_PLAY[0], bake = t < 40 ? (g.late(last) ? room[1] : Math.max(room[1], Math.min(room[2], room[0] - 7))) : 0; // 世界の仕事 7 ms の後に焼き、描くのに 5 ms
      const work = 12 + bake + 0.5;
      last = work > 16.6 ? 33.3 : 16.7;
      g.frame(last, bake > room[1]);
      if (g.asks) g.work(work);
      t += last / 1000;
      expect(g.level).toBe(0);
    }
  });
});

describe('仕事の引き継ぎ', () => {
  it('選択画面と出撃準備の画面は同じ夜の種で同じ岸を用意する（砲台の場所は夜ごとに違う）。史実モードと港内空襲には依らない', () => {
    for (const id of LAND_MISSIONS) for (const hard of hasHardVariant(gameData, id) ? [false, true] : [false]) {
      const key = (seed: number, historical: boolean, raid: boolean): string => landShores(buildWorldSetup(gameData, id, { hard, historical, sortie: { missionId: id, seed, raid, choice: 0, stayHit: raid, hard, historical } })).map((s) => s.key).join('|');
      for (const seed of [2, 77, 4_000_000_000]) expect(key(seed, true, true), id).toBe(key(seed, false, false));
    }
    expect(read('src/scenes/title-scene.ts')).toContain('seed: this.bake!.seedFor(missionId)');
    expect(read('src/systems/title-bake.ts')).toContain("rollRaid(id, this.seedFor(id), null, 'none', hard)");
  });
  it('順は 礁 → 壕 → 沿岸砲 → 陸 → 暴風（沿岸砲は出撃の時に作り切る物・陸は任務の中で続きを作れる）', () => {
    const s = read('src/assets/mission-art.ts');
    expect(s).toContain('stepShoalPrep(scene) || stepEvacArtPrep(scene, 0) || stepBatteryPrep() || (land && stepLand(scene, 0)) || stepStormPrep()');
  });
  it('任務でない画面（殴り込み・編成・ストア）は始めに任務の絵を下ろす。任務の中の持ち主はどちらも同じ 1 本の列を呼ぶ', () => {
    for (const f of ['raid-scene', 'raid-menu-scene', 'store-scene']) expect(read(`src/scenes/${f}.ts`), f).toMatch(/create\(\): void \{\n( {4}ensureScreenArt.*\n)? {4}dropMissionArt\(this\);/);
    expect(read('src/systems/land-fx.ts')).toContain('growMissionArt(this.scene, boat);');
    expect(read('src/systems/evac-terrain.ts')).toContain('growMissionArt(this.scene);');
    for (const f of ['land-fx', 'evac-terrain']) expect(read(`src/systems/${f}.ts`)).not.toMatch(/stepLand\(/);
    expect(read('src/systems/world-art.ts')).toContain('watchBattle(this.scene, w.slowMoLeftS > 0 || missionArtHeavy());');
  });
  it('選択画面は、起動の後の絵の列が済み・一枚絵の仕事も指も無い時だけ。任務を替えたら時計を戻す', () => {
    const s = read('src/systems/title-bake.ts');
    expect(s).toContain("if (this.state === 'rest' || busy || !fxArtDone(this.scene.game)) return;");
    expect(s).toMatch(/if \(key !== this\.key\) \{\n\s+this\.key = key;\n\s+this\.waitedMs = 0;\n\s+this\.state = 'wait';/);
    expect(read('src/scenes/title-scene.ts')).toContain('this.hero?.busy !== false || this.input.activePointer.isDown');
  });
});
