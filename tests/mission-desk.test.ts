// 任務の知らせの机（ui/mission-desk。v0.13.20）: 夜の水上機の「減速！」はいつ板になるか・機雷の板は新しい一群ごとに 2.5 秒・壕へ入る途中は転舵と言わない・帰投の印の無い間の距離・us_03 の手引きと、沈めて帰る任務の出だしの 1 行・沈没。
import { afterEach, describe, expect, it } from 'vitest';
import { missionAchieveEn, missionAchieveJa } from '../src/config/briefing-data';
import { gameData } from '../src/config/game-data';
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../src/config/hud-text-config';
import { AS_T_FALLING, AS_T_RUN } from '../src/core/air-strike';
import type { BoatTelemetry } from '../src/core/boat-telemetry';
import { createDawnTelemetry } from '../src/core/dawn-air';
import { G_ENTERING, G_HAULING, G_HIDDEN, G_UNDERWAY } from '../src/core/evac-data';
import { EVE_DOWN, EVE_SINK, createEvacTelemetry } from '../src/core/evac-telemetry';
import { createHudTelemetry } from '../src/core/hud-telemetry';
import { TURN_LEFT, TURN_NONE, TURN_READY, createHudView, type HudView } from '../src/core/hud-view';
import { SHALLOW_NONE } from '../src/core/shallows';
import { setLang } from '../src/i18n/lang';
import { objectiveSpecOf } from '../src/ui/objective-specs';
import { LineBuffer } from '../src/ui/line-buffer';
import { LINE_EVENT, LINE_GUIDE, LINE_INFO, LINE_NONE } from '../src/ui/line-level';
import { MissionDesk, openingOf } from '../src/ui/mission-desk';
import { MISSION_CALL, MISSION_EVAC, MISSION_NORMAL, MISSION_PLANE, MISSION_PT_PASS, MISSION_RESCUE_EVENT, MISSION_SHALLOWS, MISSION_STRIKE } from '../src/ui/mission-mode';
import { tele } from './pt-ui-kit';

const DT = 1 / 60;
const mission = (over: Partial<BoatTelemetry> = {}): BoatTelemetry =>
  tele({}, { hud: createHudTelemetry(), hp: 100, hpMax: 100, rudder: 0, headingDeg: 0, planeDistM: 1500, playerDetected: false, illuminated: false, starLit: false, enemySighted: false, gunMission: false, shallowState: SHALLOW_NONE, shallowSafeKt: 12, ...over });
interface Kit { d: MissionDesk; v: HudView; b: LineBuffer; run: (mode: number, s: number, t?: BoatTelemetry) => { act: string; line: string }[] }
const mount = (): Kit => {
  const b = new LineBuffer();
  const d = new MissionDesk(b);
  const v = createHudView();
  return {
    b, d, v,
    run: (mode, s, t = mission()) => {
      const out: { act: string; line: string }[] = [];
      for (let i = 0; i < Math.round(s / DT); i++) {
        d.update(mode, t, v, DT);
        if (out.at(-1)?.act !== d.act || out.at(-1)?.line !== d.line) out.push({ act: d.act, line: d.line });
      }
      return out;
    },
  };
};
afterEach(() => setLang('ja'));

describe('夜の水上機の「減速！」', () => {
  const text = '敵機 1200 m ・ 航跡を見られた ・ 18 kt 以下に減速！';
  it('近くて、どの艦にも見つかっていない間だけ琥珀の板。遠い・撃たれている間は上の 1 行', () => {
    for (const [o, plate] of [[{}, true], [{ planeDistM: 3000 }, true], [{ planeDistM: 3001 }, false], [{ playerDetected: true }, false], [{ illuminated: true }, false], [{ starLit: true }, false]] as const) {
      const { d, b, run } = mount();
      b.setText(text).setColor(HUD_COLOR_WARN);
      run(MISSION_PLANE, 0.5, mission(o));
      expect([d.act !== '', d.red], JSON.stringify(o)).toEqual([plate, false]);
      expect(plate ? d.act : d.line, JSON.stringify(o)).toContain('18 kt 以下に減速！');
    }
  });
});

describe('機雷（us_07）', () => {
  it('新しい一群ごとに 2.5 秒だけ赤い板「機雷をよけよ」、後は上の 1 行。数と方角は残る（日本語と英語）', () => {
    for (const [lang, text, act] of [['ja', '機雷！ 南東 110 m に 2 個 ・ 水路の外', '機雷をよけよ'], ['en', 'Mine! 2 mines · SE 110 m · Outside the channel', 'Dodge the mines']] as const) {
      setLang(lang);
      const { d, b, run } = mount();
      b.setText(text).setColor(HUD_COLOR_WARN);
      run(MISSION_RESCUE_EVENT, 2.3);
      expect([d.act, d.red]).toEqual([act, true]);
      expect(d.why).toMatch(/2 個|2 mines/);
      run(MISSION_RESCUE_EVENT, 1);
      expect(d.act).toBe('');
      expect(d.line).toContain(text.slice(0, 3));
      b.setText('［案内］').setColor('#fff');
      run(MISSION_NORMAL, 0.5);
      b.setText(text).setColor(HUD_COLOR_WARN); // 次の一群
      run(MISSION_RESCUE_EVENT, 0.2);
      expect(d.act).toBe(act);
    }
  });
});

describe('空襲下の退避（jp_03）', () => {
  const evac = (phase: number): BoatTelemetry => mission({ evac: { ...createEvacTelemetry(6), enabled: true, phase } });
  it('走っている間の「爆弾投下！ 転舵！」は板と矢印。壕へ入る途中・レールの上では、板も矢印も「転舵」も無く、上の 1 行の「爆弾投下！」だけ', () => {
    for (const [lang, text, said] of [['ja', '爆弾投下！ 転舵！', '爆弾投下！'], ['ja', '爆弾投下！ 一度離してから転舵！', '爆弾投下！'], ['en', 'Bomb away! Turn!', 'Bomb away!'], ['en', 'Bomb away! Release, then turn!', 'Bomb away!']] as const) {
      setLang(lang);
      for (const phase of [G_UNDERWAY, G_ENTERING, G_HAULING, G_HIDDEN]) {
        const { d, v, b, run } = mount();
        b.setText(text).setColor(HUD_COLOR_WARN);
        run(MISSION_EVAC, 0.3, evac(phase));
        if (phase === G_UNDERWAY) expect([d.act !== '', v.turn !== TURN_NONE], text).toEqual([true, true]);
        else expect([d.act, v.turn, d.line], text).toEqual(['', TURN_NONE, said]);
      }
    }
  });
});

describe('空襲下の退避の出来事の行', () => {
  it('沈んだ・撃墜は出来事（1.5 秒は譲らない）・引き継いだと操作中は案内', () => {
    const at = (o: object): BoatTelemetry => mission({ evac: { ...createEvacTelemetry(6), enabled: true, phase: G_UNDERWAY, near: 0, ...o } });
    const kindOf = (o: object): number => {
      const { d, b, run } = mount();
      b.setText('隊長艇 沈没！ 僚艇に乗り移った（残存 17）').setColor(HUD_COLOR_WARN);
      run(MISSION_EVAC, 0.1, at(o));
      return d.kind;
    };
    expect([kindOf({ event: EVE_SINK }), kindOf({ event: EVE_DOWN }), kindOf({})]).toEqual([LINE_EVENT, LINE_EVENT, LINE_GUIDE]);
  });
});

describe('帰投せよの距離', () => {
  const text = '魚雷なし ・ 帰投せよ  2900 m';
  it('縁の帰投の印が出ている間は印に任せ、消えて半秒たてば文が距離を言い、薄くしない。点いたり消えたりには付き合わない', () => {
    const { d, b, run } = mount();
    b.setText(text).setColor(HOME_COLOR_TEXT);
    run(MISSION_CALL, 1);
    expect([d.line, d.bright]).toEqual(['魚雷なし ・ 帰投せよ', false]);
    d.homeShown = false;
    run(MISSION_CALL, 0.4);
    expect(d.bright).toBe(false);
    run(MISSION_CALL, 0.2);
    expect([d.line, d.bright]).toEqual(['魚雷なし ・ 帰投せよ 2900 m', true]);
    for (let k = 0; k < 10; k++) {
      d.homeShown = !d.homeShown;
      expect(run(MISSION_CALL, 0.3)).toHaveLength(1);
    }
    d.homeShown = true;
    run(MISSION_CALL, 0.6);
    expect([d.line, d.bright]).toEqual(['魚雷なし ・ 帰投せよ', false]);
  });
});

describe('案内と出だし', () => {
  it('us_03 の狩り場の手引きは、最初の大発が見えるまで消さない', () => {
    const { d, b, run } = mount();
    b.setText('大発は南の岸沿いを東から').setColor('#fff');
    run(MISSION_NORMAL, 20, mission({ gunMission: true }));
    expect([d.line, d.kind, d.lineStay]).toEqual(['大発は南の岸沿いを東から', LINE_GUIDE, true]);
    run(MISSION_NORMAL, 0.1, mission({ gunMission: true, enemySighted: true }));
    expect([d.kind, d.lineStay]).toEqual([LINE_INFO, false]);
    run(MISSION_NORMAL, 0.1, mission({ gunMission: true })); // 見失っても、もう戻らない
    expect(d.lineStay).toBe(false);
  });
  it('成否の数の行が無い沈めて帰る任務（us_02・jp_06）は、Briefing の「成功」の頭の 1 文を約 6 秒。ほかに言う事が出たら終わり', () => {
    for (const id of ['us_02', 'jp_06']) {
      for (const hard of [false, true]) {
        const ja = missionAchieveJa(gameData, id, hard);
        const en = missionAchieveEn(gameData, id, hard);
        for (const [full, one] of [[ja, openingOf(ja, hard)], [en, openingOf(en, hard)]] as const) {
          expect(one.length, id).toBeGreaterThan(6);
          expect(full.replace(/\s?[（(][^（()）]*[）)]/g, '')).toContain(one.replace(/\s?[（(][^（()）]*[）)]/g, '')); // 新しい文は作らない
          if (!hard) expect(one).not.toMatch(/ハード|Hard/);
        }
      }
    }
    expect(objectiveSpecOf(mission(), 0)).toBeNull(); // ［任務］の行のある任務では場面が渡さない（scenes/hud-scene）
    const { d, b, run } = mount();
    b.setText('').setColor('#fff');
    d.opening = '輸送船 1 隻以上を撃沈して帰投';
    run(MISSION_NORMAL, 6);
    expect([d.line, d.kind]).toEqual(['輸送船 1 隻以上を撃沈して帰投', LINE_INFO]);
    run(MISSION_NORMAL, 1);
    expect([d.line, d.kind, d.opening]).toEqual(['', LINE_NONE, '']);
    const busy = mount();
    busy.d.opening = '出だし';
    busy.b.setText('浅瀬 ・ 12 kt 以下で進め').setColor(HUD_COLOR_STRONG);
    busy.run(MISSION_SHALLOWS, 0.1);
    expect([busy.d.line.includes('浅瀬'), busy.d.opening]).toEqual([true, '']);
  });
});

describe('自艇の沈没・できた命令・矢印', () => {
  it('自艇が沈んだら「沈没」の赤い板だけ（jp_03 の座席の艇は別の隊へ移るので出さない）', () => {
    for (const [lang, word] of [['ja', '沈没'], ['en', 'Sunk']] as const) {
      setLang(lang);
      const { d, v, b, run } = mount();
      b.setText('米PT 航過！ ・ 南東へ全速で転舵').setColor(HUD_COLOR_WARN);
      run(MISSION_PT_PASS, 1);
      run(MISSION_PT_PASS, 2, mission({ hp: 0 }));
      expect([d.act, d.red, d.why, d.line, d.kind, v.turn]).toEqual([word, true, '', '', LINE_NONE, TURN_NONE]);
    }
    const evac = mount();
    evac.b.setText('隊が替わった').setColor('#fff');
    evac.run(MISSION_EVAC, 1, mission({ hp: 0, evac: { ...createEvacTelemetry(6), enabled: true } }));
    expect(evac.d.act).toBe('');
  });
  it('米PT の航過: 言われた方へ向けたら半秒で上の 1 行へ移り、矢印も消える', () => {
    const { d, v, b, run } = mount();
    b.setText('米PT 航過！ ・ 南東へ全速で転舵').setColor(HUD_COLOR_WARN);
    run(MISSION_PT_PASS, 2);
    expect([d.act, d.red]).toEqual(['南東へ全速で転舵', true]);
    v.headingDeg = 130;
    run(MISSION_PT_PASS, 0.1);
    expect([d.act, d.calm, v.turn]).toEqual(['南東へ全速で転舵', true, TURN_NONE]);
    run(MISSION_PT_PASS, 1);
    expect([d.act, d.line]).toEqual(['', '米PT 航過！ 南東へ全速で転舵']);
  });
  it('上の 1 行は、板との間を知らせが細かく行き来しても瞬かない。赤い板が出たら、すぐ譲る', () => {
    const { d, b, run } = mount();
    b.setText('敵機 3500 m ・ 航跡を見られた ・ 18 kt 以下に減速！').setColor(HUD_COLOR_WARN);
    run(MISSION_PLANE, 1, mission({ planeDistM: 3500 }));
    const line = d.line;
    expect(line).not.toBe('');
    for (let k = 0; k < 8; k++) {
      b.setText('浅瀬まで 400 m ・ 12 kt 以下に減速！');
      expect(run(MISSION_SHALLOWS, 0.15).every((x) => x.line === line)).toBe(true);
      b.setText('敵機 3500 m ・ 航跡を見られた ・ 18 kt 以下に減速！');
      expect(run(MISSION_PLANE, 0.15, mission({ planeDistM: 3500 })).every((x) => x.line === line)).toBe(true);
    }
    b.setText('米PT 航過！ ・ 南東へ全速で転舵');
    run(MISSION_PT_PASS, DT);
    expect([d.act, d.line]).toEqual(['南東へ全速で転舵', '']);
  });
  it('赤い板が引っ込んだ後、いつもの案内は 1.5 秒待って戻る（続けて落ちる爆弾の合間に点かない）。出来事と警告の行は待たない', () => {
    const { d, b, run } = mount();
    const evac = mission({ evac: { ...createEvacTelemetry(6), enabled: true, phase: G_UNDERWAY } });
    const seen: string[] = [];
    for (let k = 0; k < 4; k++) {
      b.setText('爆弾投下！ 転舵！').setColor(HUD_COLOR_WARN);
      for (const x of run(MISSION_EVAC, 1.3, evac)) seen.push(x.line);
      expect(d.red && d.act !== '').toBe(true);
      b.setText('第1隊を操作中 ・ 近い隠れ場所 南 400 m').setColor(HUD_COLOR_STRONG);
      for (const x of run(MISSION_EVAC, 0.5, evac)) seen.push(x.line);
    }
    expect(new Set(seen)).toEqual(new Set(['']));
    run(MISSION_EVAC, 0.9, evac);
    expect(d.line).toBe('');
    run(MISSION_EVAC, 0.2, evac);
    expect(d.line).toContain('第1隊を操作中');
    b.setText('爆弾投下！ 転舵！').setColor(HUD_COLOR_WARN);
    run(MISSION_EVAC, 1, evac);
    b.setText('隠れる所が無い ・ 切り替えてほかの隊を見よ').setColor(HUD_COLOR_WARN);
    run(MISSION_EVAC, 0.1, evac);
    expect(d.line).toContain('隠れる所が無い');
  });
  it('落ちてくる爆弾の板と「沈没」は、場所を替えない（steady）', () => {
    const { d, b, run } = mount();
    const at = (threat: number): BoatTelemetry => mission({ hud: { ...createHudTelemetry(), bombDeg: threat === AS_T_FALLING ? 40 : NaN }, dawn: { ...createDawnTelemetry(), threat } });
    b.setText('爆撃進路 ・ 1 番機 ・ 投下で転舵（旋回中は逆へ）').setColor(HUD_COLOR_WARN);
    run(MISSION_STRIKE, 1, at(AS_T_RUN));
    expect(d.steady).toBe(false);
    b.setText('爆弾投下！ 転舵！');
    run(MISSION_STRIKE, 0.1, at(AS_T_FALLING));
    expect(d.steady).toBe(true);
    run(MISSION_STRIKE, 1, mission({ hp: 0 }));
    expect([d.act, d.steady]).toEqual(['沈没', true]);
  });
  it('爆撃: 用意 → 片側。浅瀬の減速の板の間は、文に転舵の語があっても矢印を出さない', () => {
    const { d, v, b, run } = mount();
    const at = (threat: number): BoatTelemetry => mission({ hud: { ...createHudTelemetry(), bombDeg: 40 }, dawn: { ...createDawnTelemetry(), threat } });
    b.setText('爆撃進路 ・ 1 番機 ・ 投下で転舵（旋回中は逆へ）').setColor(HUD_COLOR_WARN);
    run(MISSION_STRIKE, 1, at(AS_T_RUN));
    expect([d.act, v.turn]).toEqual(['投下で転舵', TURN_READY]);
    b.setText('爆弾投下！ 転舵！');
    run(MISSION_STRIKE, 0.1, at(AS_T_FALLING));
    expect([d.act, v.turn]).toEqual(['転舵！', TURN_LEFT]);
    const shoal = mount();
    shoal.b.setText('敵機 旋回 ・ 次の爆撃進路で転舵 ・ 浅瀬 100 m 減速').setColor('#fff');
    shoal.run(MISSION_PLANE, 0.2);
    expect([shoal.d.act, shoal.v.turn]).toEqual(['浅瀬 100 m 減速', TURN_NONE]);
  });
});
