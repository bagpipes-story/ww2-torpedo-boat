// v0.10.0 S0b Part B 2 行目「魚雷が敵の銃撃で爆発」（ui/torpedo-defense-lines。モード 49・旗 131072。史実モードの魚雷への射撃で自艇の魚雷が壊された時）と Result の 1 行:
// 時計（数が増えたら始め、出ている間に増えたら 4 秒を数え直す・通し番号は変えない）・上の行に隠れている間は待つ・煙の中へ乱射されているの下でレーダーの出来事の上・special-line と
// mission-line-keys の配線・テレメトリの配線・音の層は読まない。Result: 1 本以上の夜だけ 1 行目の下に「敵の銃撃で爆発した魚雷 N 本」・1 行目の「発射」はその本数も数える。
import { describe, expect, it } from 'vitest';
import { HUD_COLOR_WARN } from '../src/config/hud-text-config';
import { TORPEDO_DEFENSE_EVENT_SHOW_MS, TORPEDO_DEFENSE_LINE_JA } from '../src/config/torpedo-defense-hud-config';
import type { BandSummary } from '../src/core/hit-rate';
import { composeLineKeys, createLineKeys } from '../src/ui/mission-line-keys';
import { MISSION_BARRAGE_EVENT, MISSION_RADAR_EVENT, MISSION_TDEF_EVENT, MODE_FLAG_BARRAGE_EVENT, MODE_FLAG_RADAR_EVENT, MODE_FLAG_TDEF_EVENT, missionMode } from '../src/ui/mission-mode';
import { resultBodyLines, type ResultBodySource } from '../src/ui/result-body';
import { specialLine } from '../src/ui/special-line';
import { StraitLineClock } from '../src/ui/strait-line-clock';
import { TORPEDO_DEFENSE_LINE, torpedoDefenseResultLineJa } from '../src/ui/torpedo-defense-lines';
import { code } from './core-rules-kit';
import { SFX } from './sfx-rules-kit';
import { LINE2_MAX_PX, tele, textWidthPx } from './pt-ui-kit';

const frame = (c: StraitLineClock, n: number, ms: number): number => {
  const t = tele({}, { torpedoesShotDown: n });
  const f = c.flags(t, ms);
  const mode = missionMode(t, 0, f);
  c.shown(mode, ms);
  return mode;
};

describe('2 行目「魚雷が敵の銃撃で爆発」（ui/torpedo-defense-lines）', () => {
  it('文・警告の色・22 px で 840 px の内。出す秒は 4 秒（見せ方の定数）。旗はほかの旗と重ならない', () => {
    expect(TORPEDO_DEFENSE_LINE_JA).toBe('魚雷が敵の銃撃で爆発');
    expect(TORPEDO_DEFENSE_LINE).toEqual({ text: TORPEDO_DEFENSE_LINE_JA, color: HUD_COLOR_WARN });
    expect(textWidthPx(TORPEDO_DEFENSE_LINE_JA, 22)).toBeLessThanOrEqual(LINE2_MAX_PX);
    expect(TORPEDO_DEFENSE_EVENT_SHOW_MS).toBe(4000);
    expect([MISSION_TDEF_EVENT, MODE_FLAG_TDEF_EVENT]).toEqual([49, 131072]);
  });
  it('数が増えたら出す。出ている間に増えれば 4 秒を数え直す（キーは同じ＝setText しない）。増えなくなって 4 秒で消え、次に増えたら新しいキー。数が 0 なら出ない', () => {
    const c = new StraitLineClock();
    let ms = 0;
    expect(frame(c, 0, ms)).not.toBe(MISSION_TDEF_EVENT);
    expect(c.tdef.key).toBe(0);
    expect(frame(c, 1, (ms += 16))).toBe(MISSION_TDEF_EVENT);
    expect(c.tdef.key).toBe(1);
    const t = tele({}, { torpedoesShotDown: 1 });
    expect(specialLine(t, MISSION_TDEF_EVENT, { landingEv: null as never, strait: c })).toEqual(TORPEDO_DEFENSE_LINE);
    expect(composeLineKeys(createLineKeys(), t, MISSION_TDEF_EVENT, MODE_FLAG_TDEF_EVENT, -1, 0, 0, null as never, c).lKey).toBe(1);
    for (let i = 0; i < 200; i++) frame(c, 1, (ms += 16)); // 3.2 秒
    expect(frame(c, 2, (ms += 16))).toBe(MISSION_TDEF_EVENT); // 数え直し
    let shown = 0;
    while (frame(c, 2, (ms += 16)) === MISSION_TDEF_EVENT) shown += 16;
    expect(shown).toBeGreaterThanOrEqual(TORPEDO_DEFENSE_EVENT_SHOW_MS - 32);
    expect(shown).toBeLessThanOrEqual(TORPEDO_DEFENSE_EVENT_SHOW_MS);
    expect(c.tdef.key).toBe(1);
    expect(frame(c, 3, (ms += 16))).toBe(MISSION_TDEF_EVENT);
    expect(c.tdef.key).toBe(2);
  });
  it('上の行（燃料切れ）に隠れている間は数えず待つ。煙の中へ乱射されているの下・レーダーの出来事の上', () => {
    const c = new StraitLineClock();
    let ms = 0;
    for (let i = 0; i < 400; i++) {
      const t = tele({}, { torpedoesShotDown: 1, fuelEmpty: true });
      c.shown(missionMode(t, 0, c.flags(t, (ms += 16))), ms);
    }
    expect(frame(c, 1, (ms += 16))).toBe(MISSION_TDEF_EVENT);
    const t = tele({}, {});
    expect(missionMode(t, 0, MODE_FLAG_BARRAGE_EVENT | MODE_FLAG_TDEF_EVENT)).toBe(MISSION_BARRAGE_EVENT);
    expect(missionMode(t, 0, MODE_FLAG_TDEF_EVENT | MODE_FLAG_RADAR_EVENT)).toBe(MISSION_TDEF_EVENT);
    expect(missionMode(t, 0, MODE_FLAG_RADAR_EVENT)).toBe(MISSION_RADAR_EVENT);
  });
  it('配線: 海峡の時計が tdef を持ち旗を足し shown を渡す・テレメトリは隊の数（射撃の無い世界は 0）・音の層は読まない', () => {
    const clock = code('src/ui/strait-line-clock.ts');
    expect(clock).toContain('readonly tdef = new TorpedoDefenseLineClock();');
    expect(clock).toContain('this.tdef.flags(t, nowMs)');
    expect(clock).toContain('this.tdef.shown(mode, nowMs);');
    expect(code('src/ui/special-line.ts')).toContain('if (mode === MISSION_TDEF_EVENT) return pick(TORPEDO_DEFENSE_LINE, TORPEDO_DEFENSE_LINE_EN);'); // v0.11.0 S5: 英語の行
    expect(code('src/ui/mission-line-keys.ts')).toContain('mode === MISSION_TDEF_EVENT ? (strait?.tdef ? strait.tdef.key : 0)');
    expect(code('src/systems/mission-telemetry.ts')).toContain('t.torpedoesShotDown = g && g.torpedoDefense ? g.torpedoDefense.destroyed : 0;');
    expect(code('src/systems/telemetry-create.ts')).toContain('torpedoesShotDown: 0,');
    for (const f of SFX) expect(code(f), f).not.toMatch(/torpedo-defense|torpedoesShotDown|torpedoDefense/);
  });
});

const bands = (shots: readonly number[]): BandSummary[] => ['<=400yd', '400-800yd', '800-1200yd', '1200-2000yd', '>=2000yd'].map((band, i) => ({ band, shots: shots[i]!, hits: 0, duds: 0 }));
const base = (o: Partial<ResultBodySource>): ResultBodySource => ({
  hunt: null, pt: null, convoy: null, engine: null, gunboat: null, detections: 0, returned: true, objectiveDone: false,
  shots: [{}, {}], capacity: 4, hits: 1, duds: 0, misses: 1, bands: bands([0, 1, 1, 0, 0]), kpi: null, sortie: { historical: true }, ...o,
});

describe('Result（ui/result-body の魚雷の枝）', () => {
  it('壊された魚雷のある夜: 1 行目の「発射」に数え（未発射に入れない）、その下に「敵の銃撃で爆発した魚雷 N 本」。無い夜は今の行のまま', () => {
    const plain = resultBodyLines(base({}), false).map((l) => l.text);
    expect(plain[0]).toBe('命中 1 / 発射 2（不発 0、外れ 1、未発射 2）');
    expect(plain.some((x) => x.includes('銃撃'))).toBe(false);
    const lines = resultBodyLines(base({ torpedoDefense: { destroyed: 2 } }), false);
    expect(lines[0]!.text).toBe('命中 1 / 発射 4（不発 0、外れ 1）');
    expect(lines[1]!.text).toBe(torpedoDefenseResultLineJa(2));
    expect(lines[1]!.text).toBe('敵の銃撃で爆発した魚雷 2 本');
    expect([lines[0]!.sectionAfter, lines[1]!.sectionAfter]).toEqual([false, true]);
    expect(lines.slice(2).map((l) => l.text)).toEqual(plain.slice(1));
  });
});
