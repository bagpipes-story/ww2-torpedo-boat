// 殴り込みモード（v0.10.1 S1b）の一時停止の画面で全体方針を替える（ユーザーの決め U-A2「方針は出撃前の編成の画面と一時停止の画面で変える」）:
// 戦闘の持ち主の setDoctrine（systems/raid-battle → core/raid-doctrine の raidSetDoctrine・出来事の行）・一時停止の画面の札（ui/pause-raid。v0.13.12 で作り直し）・
// 「出撃をやめる」の行き先（編成の画面）。任務の一時停止は今のまま。menu-config・game-config は DOM を読むので値はソースを読んで結ぶ。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RAID_PAUSE_QUIT_SUB_JA } from '../src/config/raid-hud-config';
import { createInputState } from '../src/core/input-state';
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_AUTO, RAID_DOCTRINE_ENVELOP, RAID_ROLE_ASSAULT, RAID_ROLE_FLANK } from '../src/core/raid-data';
import { RAID_EV_DOCTRINE_SET, raidEventIndex } from '../src/core/raid-events';
import { RAID_END_NONE, RAID_PH_APPROACH } from '../src/core/raid-types';
import { RaidBattle } from '../src/systems/raid-battle';
import { raidForceOf } from '../src/systems/raid-setup';
import { raidEventJa, raidEventTone, RAID_TONE_INFO } from '../src/ui/raid-lines';
import { RAID_SETUP } from './raid-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');

/** 夜を秒まで進める（入力なし＝方針のまま） */
function run(b: RaidBattle, s: number): void {
  for (let t = 0; t < s && b.w.end === RAID_END_NONE; t += 1 / 60) b.frame(1 / 60);
}

describe('戦闘の持ち主の setDoctrine（systems/raid-battle）', () => {
  it('替えると全体方針が替わり、出来事の行に「方針を〜に替えた（寄る前の隊から）」・同じ方針は何もしない', () => {
    const b = new RaidBattle(RAID_SETUP, raidForceOf(4, 2, 'auto'), 1, createInputState());
    run(b, 5);
    const seq = b.events.seq;
    expect(b.setDoctrine(RAID_DOCTRINE_AUTO)).toBe(false);
    expect(b.events.seq).toBe(seq);
    expect(b.setDoctrine(RAID_DOCTRINE_ENVELOP)).toBe(true);
    expect(b.w.doctrine).toBe(RAID_DOCTRINE_ENVELOP);
    expect(b.events.seq).toBe(seq + 1);
    const k = raidEventIndex(b.events, b.events.seq);
    expect([b.events.kind[k], b.events.a[k]]).toEqual([RAID_EV_DOCTRINE_SET, RAID_DOCTRINE_ENVELOP]);
    expect(raidEventJa(RAID_EV_DOCTRINE_SET, RAID_DOCTRINE_ENVELOP, 0)).toBe('方針を包囲連携に替えた（寄る前の隊から）');
    expect(raidEventTone(RAID_EV_DOCTRINE_SET)).toBe(RAID_TONE_INFO);
  });
  it('寄る前の隊は次のステップで新しい方針の役になる（包囲連携＝側面・強襲＝強襲）', () => {
    const b = new RaidBattle(RAID_SETUP, raidForceOf(4, 0, 'auto'), 3, createInputState());
    run(b, 3);
    const approach = b.w.squads.filter((sq) => sq.phase === RAID_PH_APPROACH && !sq.manual && sq.leader >= 0);
    expect(approach.length).toBeGreaterThan(0);
    b.setDoctrine(RAID_DOCTRINE_ENVELOP);
    run(b, 1 / 30);
    for (const sq of b.w.squads) if (sq.phase === RAID_PH_APPROACH && !sq.manual && sq.leader >= 0) expect(sq.role, `第 ${sq.index + 1} 隊`).toBe(RAID_ROLE_FLANK);
    b.setDoctrine(RAID_DOCTRINE_ASSAULT);
    run(b, 1 / 30);
    for (const sq of b.w.squads) if (sq.phase === RAID_PH_APPROACH && !sq.manual && sq.leader >= 0) expect(sq.role, `第 ${sq.index + 1} 隊`).toBe(RAID_ROLE_ASSAULT);
  });
  it('決着の後は替えない', () => {
    const b = new RaidBattle(RAID_SETUP, raidForceOf(1, 0, 'auto'), 2, createInputState());
    run(b, RAID_SETUP.stage.durationS + 30);
    expect(b.w.end).not.toBe(RAID_END_NONE);
    const d = b.w.doctrine;
    expect(b.setDoctrine(d === RAID_DOCTRINE_ASSAULT ? RAID_DOCTRINE_ENVELOP : RAID_DOCTRINE_ASSAULT)).toBe(false);
    expect(b.w.doctrine).toBe(d);
  }, 60_000);
  it('替えなければ世界は今のまま（同じ seed の 2 つの夜が同じ）', () => {
    const a = new RaidBattle(RAID_SETUP, raidForceOf(3, 1, 'decoy_stealth'), 5, createInputState());
    const c = new RaidBattle(RAID_SETUP, raidForceOf(3, 1, 'decoy_stealth'), 5, createInputState());
    run(a, 40);
    run(c, 40);
    expect(c.setDoctrine(c.w.doctrine)).toBe(false);
    run(a, 40);
    run(c, 40);
    expect(JSON.stringify(c.w.squads.map((s) => [s.role, s.phase]))).toBe(JSON.stringify(a.w.squads.map((s) => [s.role, s.phase])));
    expect(c.w.nowS).toBe(a.w.nowS);
  }, 60_000);
});

describe('一時停止の画面の段（ui/pause-raid。置き方は tests/pause-view）', () => {
  it('配線（ソース）: 殴り込みの時だけ段を作り SHUTDOWN で壊す・「出撃をやめる」は編成の画面へ（{}）・任務は Title のまま', () => {
    const p = src('scenes/pause-scene.ts');
    expect(p).toContain('    if (raid) this.doctrine = PauseRaid.of(this, art, title, note);\n');
    expect(p).toContain('      this.doctrine?.destroy();\n');
    expect(p).toContain('      if (to !== undefined) this.scene.start(to, {}); //');
    expect(p).toContain('      else this.scene.start(SCENE_KEYS.title);\n');
    expect(src('scenes/raid-hud-scene.ts')).toContain('{ ja: pick(RAID_PAUSE_QUIT_JA, PAUSE_EN.raidQuit), subJa: pick(RAID_PAUSE_QUIT_SUB_JA, PAUSE_EN.raidQuitSub), noteJa: pick(RAID_PAUSE_NOTE_JA, PAUSE_EN.raidNote), scene: SCENE_KEYS.raidMenu });'); // v0.11.0 S2: 英語は今の言語で
    expect(src('scenes/hud-scene.ts')).not.toContain('quitScene');
    expect(RAID_PAUSE_QUIT_SUB_JA).toBe('1 秒長押しで編成へ');
    const d = src('ui/pause-raid.ts');
    expect(d).toContain('    this.battle.setDoctrine(d);\n    this.refresh();\n');
  });
});
