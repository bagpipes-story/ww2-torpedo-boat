// 殴り込みモード（v0.10.1 S1b）の一時停止の画面で全体方針を替える（ユーザーの決め U-A2「方針は出撃前の編成の画面と一時停止の画面で変える」）:
// 戦闘の持ち主の setDoctrine（systems/raid-battle → core/raid-doctrine の raidSetDoctrine・出来事の行）・一時停止の画面の段（ui/raid-pause-doctrine・config/raid-hud-config）・
// 「出撃をやめる」の行き先（編成の画面）。任務の一時停止は今のまま。menu-config・game-config は DOM を読むので値はソースを読んで結ぶ。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  RAID_PAUSE_DOCTRINE_BACK_PAD, RAID_PAUSE_DOCTRINE_LABEL_JA, RAID_PAUSE_DOCTRINE_LABEL_PX, RAID_PAUSE_DOCTRINE_LABEL_Y, RAID_PAUSE_DOCTRINE_PX, RAID_PAUSE_QUIT_SUB_JA, raidPauseDoctrineRect,
} from '../src/config/raid-hud-config';
import { createInputState } from '../src/core/input-state';
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_AUTO, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_IDS, RAID_ROLE_ASSAULT, RAID_ROLE_FLANK } from '../src/core/raid-data';
import { RAID_EV_DOCTRINE_SET, raidEventIndex } from '../src/core/raid-events';
import { RAID_END_NONE, RAID_PH_APPROACH } from '../src/core/raid-types';
import { RaidBattle } from '../src/systems/raid-battle';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_DOCTRINE_JA, raidEventJa, raidEventTone, RAID_TONE_INFO } from '../src/ui/raid-lines';
import { textWidthPx } from './pt-ui-kit';
import { RAID_SETUP } from './raid-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const numConst = (file: string, name: string): number => Number(new RegExp(`export const ${name} = (\\d+);`).exec(src(file))![1]);
const HUD_MARGIN = numConst('config/game-config.ts', 'HUD_MARGIN');
const PAUSE_NOTE_Y = numConst('config/menu-config.ts', 'PAUSE_NOTE_Y');
const PAUSE_NOTE_PX = numConst('config/menu-config.ts', 'PAUSE_NOTE_PX');
const RESULT_BUTTON_H = numConst('config/menu-config.ts', 'RESULT_BUTTON_H');
const PAUSE_MUSIC_GAP = numConst('config/menu-config.ts', 'PAUSE_MUSIC_GAP');
const PAUSE_MUSIC_Y = 720 - HUD_MARGIN - RESULT_BUTTON_H - PAUSE_MUSIC_GAP - RESULT_BUTTON_H; // menu-config の式（RESULT_BUTTON_Y − 間 − 高さ）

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

describe('一時停止の画面の段（config/raid-hud-config・ui/raid-pause-doctrine）', () => {
  it('論理幅 1,280〜1,584 の全部: 題の下の一言の下・中央の「曲」の上・画面の内・ボタンの字が収まる・見出しも収まる', () => {
    const n = RAID_DOCTRINE_IDS.length;
    for (let w = 1280; w <= 1584; w += 8) {
      const first = raidPauseDoctrineRect(0, n, w);
      const last = raidPauseDoctrineRect(n - 1, n, w);
      expect(RAID_PAUSE_DOCTRINE_LABEL_Y - RAID_PAUSE_DOCTRINE_BACK_PAD, `${w}`).toBeGreaterThan(PAUSE_NOTE_Y + PAUSE_NOTE_PX * 1.25);
      expect(first.y + first.h + RAID_PAUSE_DOCTRINE_BACK_PAD, `${w}`).toBeLessThan(PAUSE_MUSIC_Y);
      expect(first.x - RAID_PAUSE_DOCTRINE_BACK_PAD, `${w}`).toBeGreaterThanOrEqual(HUD_MARGIN);
      expect(last.x + last.w + RAID_PAUSE_DOCTRINE_BACK_PAD, `${w}`).toBeLessThanOrEqual(w - HUD_MARGIN);
      for (let i = 0; i < n; i++) expect(textWidthPx(RAID_DOCTRINE_JA[i]!, RAID_PAUSE_DOCTRINE_PX), `${w} ${i}`).toBeLessThanOrEqual(raidPauseDoctrineRect(i, n, w).w - 16);
      expect(textWidthPx(RAID_PAUSE_DOCTRINE_LABEL_JA, RAID_PAUSE_DOCTRINE_LABEL_PX), `${w}`).toBeLessThan(last.x + last.w - first.x);
    }
    expect(PAUSE_MUSIC_Y).toBe(488);
  });
  it('配線（ソース）: 殴り込みの時だけ段を作り SHUTDOWN で壊す・「出撃をやめる」は編成の画面へ（{}）・任務は Title のまま', () => {
    const p = src('scenes/pause-scene.ts');
    expect(p).toContain('    this.doctrine = this.target.world === SCENE_KEYS.raid ? RaidPauseDoctrine.of(this) : null; //');
    expect(p).toContain('      this.doctrine?.destroy();\n');
    expect(p).toContain('      if (to !== undefined) this.scene.start(to, {}); //');
    expect(p).toContain('      else this.scene.start(SCENE_KEYS.title);\n');
    expect(src('scenes/raid-hud-scene.ts')).toContain('{ ja: pick(RAID_PAUSE_QUIT_JA, PAUSE_EN.raidQuit), subJa: pick(RAID_PAUSE_QUIT_SUB_JA, PAUSE_EN.raidQuitSub), noteJa: pick(RAID_PAUSE_NOTE_JA, PAUSE_EN.raidNote), scene: SCENE_KEYS.raidMenu });'); // v0.11.0 S2: 英語は今の言語で
    expect(src('scenes/hud-scene.ts')).not.toContain('quitScene');
    expect(RAID_PAUSE_QUIT_SUB_JA).toBe('1 秒長押しで編成へ');
    const d = src('ui/raid-pause-doctrine.ts');
    expect(d).toContain('    this.battle.setDoctrine(d);\n    this.refresh();\n');
  });
});
