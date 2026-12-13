// 日本の任務の固有の文の英語（v0.11.0 S4a）: 米PT（jp_01・jp_05。us_07 の S ボートの名も）・輸送隊と隼艇（jp_01 とハード）・機関（jp_05）・夜の哨戒機（jp_02）の
// 2 行目・3 行目・右下の字・任務の行・呼びかけと、Result の本文と状況の行の頭。英語の組み立てが日本語と同じ状態で同じ色を返し、英語の字だけで、数が日本語と同じか
// （分かれの取り違えの網）、置き場に収まるか（2 行目は W 1280 で lineFitScale に縮んで 16 px 以上・任務の行は 556 px に縮んで 16 px 以上・Result は 1232 px に縮んで 16 px 以上・
// 3 行目と右下の字は日本語の一番長い文の内）、data の値（PT の隊の名・沈む時の言葉・隼艇の名・砲の名）が表に全部あるか、呼ぶ側が言語で分けているかを見る。
// 揚陸の任務（jp_04）の行は S4b まで日本語（ptLineEn が日本語の ptLine を返す）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENGINE_FONT_PX } from '../src/config/engine-config';
import { gameData } from '../src/config/game-data';
import { HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX, HUD_FONT_STEP_PX } from '../src/config/hud-text-config';
import { OBJECTIVE_LINE_PX } from '../src/config/objective-hud-config';
import { PT_SUNK_BY_FUEL_JA } from '../src/config/pt-look-data';
import { AS_T_FALLING, AS_T_INBOUND, AS_T_ORBIT, AS_T_REST, AS_T_RUN } from '../src/core/air-strike';
import type { BoatTelemetry, SpeedStep } from '../src/core/boat-motion';
import { createDawnTelemetry, DAWN_AIR_ENEMY, type DawnTelemetry } from '../src/core/dawn-air';
import { ENGINE_FINAL, ENGINE_LIMP, ENGINE_OK, ENGINE_WARN } from '../src/core/engine-trouble';
import { createGunboatTelemetry, type GunboatTelemetry } from '../src/core/gunboat';
import { CALL_DAWN, CALL_EXPENDED, CALL_FUEL, CALL_SUNK } from '../src/core/mission-flow';
import { PA_HUNT, PA_LEAVE, PA_OFF, PA_ORBIT, PA_PASS, PA_SORTIE, createPatrolTelemetry, type PatrolTelemetry } from '../src/core/patrol-air-state';
import { PT_BREAK, PT_CHASE, PT_RUN_IN, type PtTelemetry } from '../src/core/pt-boats';
import { PT_GUN_EV_CREW, PT_GUN_EV_SUNK, PT_GUN_EV_SUPPRESS } from '../src/core/pt-damage';
import { PT_EN_KEYS, gunboatLabelEn } from '../src/i18n/en/pt';
import { CONVOY_LABEL_EN } from '../src/i18n/en/pt';
import { statusLineEn } from '../src/i18n/en/result';
import { COAST_LABEL_KEYS, coastLabelEn } from '../src/i18n/en/hud';
import { setLang } from '../src/i18n/lang';
import { CONVOY_EV_ARRIVED, CONVOY_EV_GB_BEACH, CONVOY_EV_GB_SUNK, CONVOY_EV_SUNK, convoyHeadJa, convoyResultLine } from '../src/ui/convoy-lines';
import { convoyEventLineGbEn, convoyHeadEn, convoyResultLineEn, gunboatResultRowEn } from '../src/ui/convoy-lines-en';
import { callLineText, lineFitScale } from '../src/ui/dawn-lines';
import { callLineTextEn } from '../src/ui/dawn-lines-en';
import { engineGaugeLabel, engineLine, engineResultLine, engineTagJa } from '../src/ui/engine-lines';
import { convoyEventLineGb, gunboatResultLineJa } from '../src/ui/gunboat-lines';
import { MISSION_ENGINE_EVENT, MISSION_ENGINE_FINAL, MISSION_ENGINE_STATUS, MISSION_PT, MISSION_PT_CONTACT, MISSION_PT_GUN, MISSION_PT_GUN_EVENT, MISSION_PT_PASS, missionMode } from '../src/ui/mission-mode';
import { convoyObjective } from '../src/ui/objective-specs';
import { patrolLine, patrolModeOf, patrolStatusLine } from '../src/ui/patrol-lines';
import { engineGaugeLabelEn, engineLineEn, engineResultLineEn, engineTagEn, patrolBombResultEn, patrolLineEn, patrolSearchResultEn, patrolStatusLineEn } from '../src/ui/patrol-lines-en';
import { patrolBombResultJa, patrolSearchResultJa } from '../src/ui/patrol-result-lines';
import { ptHeadJa, ptLine, ptResultLines } from '../src/ui/pt-lines';
import { ptHeadEn, ptLineEn, ptResultLinesEn } from '../src/ui/pt-lines-en';
import { resultBodyLines, type ResultBodySource } from '../src/ui/result-body';
import { resultBodyLinesEn } from '../src/ui/result-body-en';
import { K_ALLY_EVENT } from '../src/ui/ally-lines';
import type { ConvoyResult, EngineResult, GunboatResult, LandingResult, PatrolResult, PtResult } from '../src/ui/result-types';
import { PASSING, VARIANTS, t01 } from './pt-line-bits-kit';
import { PT0, tele, textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
/** 英語の字（ASCII と · × — → ← − ✓ ° NBSP） */
const ALLOWED = /^[\x20-\x7e·×—→←−✓° \n]*$/;
/** 数の並び（順も比べる＝「Runs 4/1」のような入れ替えも落とす。日本語と英語で数の順が同じ文だけを並べる） */
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
/** 8 方位の並び（日本語の語・英語の短い字と全部の語を同じ番号に。S ボートの「S-」は方位ではない） */
const DIR_JA = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
const DIR_EN = [['N', 'north'], ['NE', 'northeast'], ['E', 'east'], ['SE', 'southeast'], ['S', 'south'], ['SW', 'southwest'], ['W', 'west'], ['NW', 'northwest']];
const dirsJa = (s: string): number[] => (s.match(/北東|南東|南西|北西|北|東|南|西/g) ?? []).map((d) => DIR_JA.indexOf(d));
const dirsEn = (s: string): number[] => (s.replace(/S-boat/g, '').match(/\b(NE|SE|SW|NW|N|E|S|W|northeast|southeast|southwest|northwest|north|east|south|west)\b/g) ?? []).map((d) => DIR_EN.findIndex((p) => p.includes(d)));
/** 語の対（日本語にある時だけ英語にもある。分かれの取り違え＝去る／去った・艇首／艇尾・レーダー／目などの網） */
const TOKENS: readonly (readonly [string, string])[] = [
  ['掃射！', 'strafing!'], ['航過！', 'attack run!'], ['追撃！', 'in pursuit!'], ['連射！', 'firing bursts!'], ['から追', 'chasing from'], ['へ去った', 's withdrew'], ['へ去る ・', 's withdrawing'],
  ['全隻撃沈', 'All '], ['そのまま 艇首', 'Bow'], ['そのまま 艇尾', 'Stern'], ['右下の機銃', 'Gun button'], ['赤い線で転舵', 'Red line: turn'], ['のエンジン音', 'engines heard'], ['そのまま全速で離れろ', 'Hold course, full speed away'],
  ['へ全速で転舵', 'at full speed'], ['被弾で沈黙', 'silenced'], ['撃退！', 'repelled'], ['死傷者', 'Casualties'], ['穴だらけ', 'holes'], ['大発を守った', 'Barges saved'], ['大発への航過 撃たず', 'Run on barges, no fire'],
  ['撃たせなかった！', 'denied!'], ['夜明け ・ ', 'Dawn · '], ['まで引きつけよ', 'Let it close to'], ['大発のそばへ戻れ', 'Back to the barges'], ['上陸を待て', 'Wait for the'], ['弾倉交換', 'Reloading'],
  ['射界外', 'Out of arc'], ['射程外', 'Out of range'], ['速くて散る', 'shots scatter'], ['遠くて速い', 'Too far, too fast'], ['遠い（', 'Too far (within'], ['は浜に残る', 'stays at the beach'], ['全滅', 'wiped out'],
  ['レーダーで発見', 'Found by radar'], ['レーダーで捉えられた', 'Caught on radar'], ['レーダーに捉えられている', 'Radar has you'], ['発見された！', 'Spotted!'], ['航跡を見られた', 'Wake seen!'], ['今すぐ止まれ', 'Stop now!'],
  ['止まったまま待て', 'Stay stopped ·'], ['付近を捜索', 'nearby'], ['見つけられずに去る', 'gave up'], ['航跡が出ている', 'Wake showing'], ['夜の哨戒機は去った', 'Night patrol plane gone'], ['空襲下', 'Air raid'],
];
function expectTokens(ja: string, en: string): void {
  for (const [j, e] of TOKENS) expect(en.includes(e), `${j} ⇔ ${e}: ${ja} ⇔ ${en}`).toBe(ja.includes(j));
  expect(dirsEn(en), `方位 ${ja} ⇔ ${en}`).toEqual(dirsJa(ja));
}
/** 2 行目（22 px）を W 1280 で lineFitScale に縮めた字の px（左右の時計の避け 24 + 184 + 12） */
const line2Px = (s: string): number => 22 * lineFitScale(textWidthPx(s, 22), 1280, 220);
/** Result の行（px）を W 1280 の幅 1,232 px に縮めた字の px */
const resultPx = (s: string, px: number): number => px * Math.min(1, 1232 / textWidthPx(s, px));
/** 任務の行（20 px）を W 1280 の幅 556 px に縮めた字の px */
const objectivePx = (s: string): number => OBJECTIVE_LINE_PX * Math.min(1, 556 / textWidthPx(s, OBJECTIVE_LINE_PX));

/** 日本語と英語の行を並べて見る（色・字・数・2 行目の縮み） */
function expectTwin(ja: { text: string; color: string }, en: { text: string; color: string }, extraEn = ''): void {
  expect(en.color, en.text).toBe(ja.color);
  expect(en.text, en.text).toMatch(ALLOWED);
  expect(digits(en.text), `${en.text} ⇔ ${ja.text}`).toEqual(digits(ja.text));
  expectTokens(ja.text, en.text);
  expect(line2Px(en.text + extraEn), en.text + extraEn).toBeGreaterThanOrEqual(16);
}

const MODE_OF: Record<string, number> = { pass: MISSION_PT_PASS, contact: MISSION_PT_CONTACT, normal: MISSION_PT, gun: MISSION_PT_GUN, event: MISSION_PT_GUN_EVENT };
const gbt = (o: Partial<GunboatTelemetry> = {}): GunboatTelemetry => ({ ...createGunboatTelemetry(), enabled: true, dx: -300, dy: 300, distM: 424, hp: 60, maxHp: 60, labelJa: '隼艇', ...o });
/** 機関の札の一番長い英語（jp_05 の米PT の行の後ろ） */
const TAG_MAX_EN = engineTagEn(2);

/** 米PT の行の場面（tests/pt-line-bits-kit の変種の全部の試し × jp_01（輸送隊）・jp_05（機関の札）・S ボートの名）と隼艇の場面 */
function ptCases(): { name: string; t: BoatTelemetry; mode: number; key: number; tag: string }[] {
  const out: { name: string; t: BoatTelemetry; mode: number; key: number; tag: string }[] = [];
  for (const v of VARIANTS) {
    if (v.group === 'convoy') continue;
    for (const pr of [null, ...v.probes]) {
      const pt = { ...v.base.pt, ...pr?.pt };
      const over = { ...v.base.over, ...pr?.over };
      const probe = { ...v.base, ...pr, fields: [] };
      const mode = MODE_OF[v.group]!;
      const t1 = t01(pt, over, { ...v.base.cv, ...pr?.cv });
      out.push({ name: `jp_01 ${v.name}`, t: t1, mode, key: v.key(t1, probe), tag: '' });
      const t5 = tele({ ...PT0, ...pt }, over);
      out.push({ name: `jp_05 ${v.name}`, t: t5, mode, key: v.key(t5, probe), tag: mode === MISSION_PT_PASS || mode === MISSION_PT_CONTACT ? TAG_MAX_EN : '' });
      const ts = tele({ ...PT0, ...pt }, { ...over, ptNames: { nameJa: 'Sボート', sunkJa: '炎上' } });
      out.push({ name: `S-boat ${v.name}`, t: ts, mode, key: v.key(ts, probe), tag: '' });
    }
  }
  // 隼艇（jp_01 のハード）: 航過・連射・突撃・追撃・結果と隼艇の砲の出来事
  const gb = { gunboat: gbt() } as Partial<BoatTelemetry>;
  const gbCases: [string, number, Partial<PtTelemetry>][] = [
    ['gb pass', MISSION_PT_PASS, { ...PASSING, targetKind: 2 }],
    ['gb strafe', MISSION_PT_PASS, { ...PASSING, targetKind: 2, fired: true }],
    ['gb burst', MISSION_PT_PASS, { ...PASSING, burst: true, threatPhase: PT_CHASE, targetKind: 2, fired: true }],
    ['gb pursuit', MISSION_PT_PASS, { ...PASSING, burst: true, threatPhase: PT_CHASE, targetKind: 2 }],
    ['gb rush', MISSION_PT_CONTACT, { detected: true, threatPhase: PT_RUN_IN, sighted: true, dx: 0, dy: -300, targetKind: 2 }],
    ['gb rush heard', MISSION_PT_CONTACT, { detected: true, threatPhase: PT_RUN_IN, sighted: false, dx: 0, dy: -300, targetKind: 2 }],
    ['gb chase', MISSION_PT_CONTACT, { detected: true, threatPhase: PT_CHASE, sighted: true, dx: 0, dy: -2500, targetKind: 2 }],
  ];
  for (const [name, mode, pt] of gbCases) {
    const t = t01(pt, gb);
    out.push({ name, t, mode, key: (mode === MISSION_PT_PASS ? VARIANTS[0]!.key : VARIANTS.find((v) => v.name === 'contact-rush')!.key)(t, { fields: [] }), tag: '' });
  }
  const resultKey = VARIANTS.find((v) => v.name === 'contact-result')!.key;
  for (const [hits, fired, silenced, burst] of [[0, true, false, false], [3, true, false, false], [0, false, true, false], [0, false, false, false], [5, true, false, true], [0, false, false, true]] as const) {
    const t = t01({ detected: true, threatPhase: PT_BREAK, passes: 2, maxPasses: 4, lastPassFired: fired, lastPassHits: hits, lastPassTargetKind: 2, lastPassSilenced: silenced, burstFired: burst, bursts: burst ? 3 : 0 }, { gunboat: gbt({ hp: 41 }) } as Partial<BoatTelemetry>);
    out.push({ name: `gb result ${hits}/${fired}/${silenced}/${burst}`, t, mode: MISSION_PT_CONTACT, key: resultKey(t, { fields: [] }), tag: '' });
  }
  for (const ev of [PT_GUN_EV_CREW, PT_GUN_EV_SUNK, PT_GUN_EV_SUPPRESS]) {
    for (const fighting of [0, 2]) {
      const t = t01({ gunEvent: ev, fighting, gunEventByGunboat: true }, gb, { resolved: fighting === 0 ? false : true });
      out.push({ name: `gb event ${ev}/${fighting}`, t, mode: MISSION_PT_GUN_EVENT, key: VARIANTS.find((v) => v.name === 'event')!.key(t, { fields: [] }), tag: '' });
      const ts = tele({ ...PT0, gunEvent: ev, fighting }, { ptNames: { nameJa: 'Sボート', sunkJa: '炎上' } });
      out.push({ name: `S-boat event ${ev}/${fighting}`, t: ts, mode: MISSION_PT_GUN_EVENT, key: VARIANTS.find((v) => v.name === 'event')!.key(ts, { fields: [] }), tag: '' });
    }
  }
  return out;
}

describe('米PT・輸送隊・隼艇の 2 行目の英語（ui/pt-lines-en・pt-gun-lines-en・convoy-lines-en）', () => {
  const cases = ptCases();
  it('場面の数（変種の試しの全部 × 3 と隼艇・S ボートの出来事）', () => {
    expect(cases.length).toBeGreaterThan(150);
  });
  it.each(cases.map((c) => [c.name, c] as const))('%s: 同じ色・英語の字・同じ数・W 1280 で 16 px 以上', (_n, c) => {
    expectTwin(ptLine(c.t, c.mode, c.key), ptLineEn(c.t, c.mode, c.key), c.tag);
  });
  it('S ボートの任務（us_07）の行は名が S-boat で、米PT の任務は PT（日本語の「米PT」「Sボート」を出さない）', () => {
    const named = cases.filter((c) => c.name.startsWith('S-boat')).map((c) => ptLineEn(c.t, c.mode, c.key).text);
    expect(named.some((s) => s.includes('S-boat'))).toBe(true);
    const sunk = ptLineEn(tele({ ...PT0, gunEvent: PT_GUN_EV_SUNK, fighting: 1 }, { ptNames: { nameJa: 'Sボート', sunkJa: '炎上' } }), MISSION_PT_GUN_EVENT, PT_GUN_EV_SUNK | (1 << 3)).text;
    expect(sunk).toContain('S-boat sunk! Ablaze');
    expect(ptLineEn(tele({ ...PT0, gunEvent: PT_GUN_EV_SUNK, fighting: 1 }), MISSION_PT_GUN_EVENT, PT_GUN_EV_SUNK | (1 << 3)).text).toContain('PT sunk! Gasoline fire');
  });
  it('揚陸の任務（jp_04）は S4b まで日本語の行のまま（平常と、卯月の砲の出来事＝英語の名の無い頭を出さない）', () => {
    const t = tele({ ...PT0, alive: 2 }, { landing: { ...tele().landing, enabled: true }, ally: { ...tele().ally, labelJa: '卯月' } } as Partial<BoatTelemetry>);
    expect(ptLineEn(t, MISSION_PT, 3)).toEqual(ptLine(t, MISSION_PT, 3));
    const ev = PT_GUN_EV_SUPPRESS | (1 << 3) | K_ALLY_EVENT;
    expect(ptLineEn(t, MISSION_PT_GUN_EVENT, ev)).toEqual(ptLine(t, MISSION_PT_GUN_EVENT, ev));
  });
});

describe('輸送隊の出来事と呼びかけ・任務の行の英語', () => {
  const ev: [string, number, Partial<BoatTelemetry['convoy']>, Partial<GunboatTelemetry> | null][] = [
    ['上陸・残り', CONVOY_EV_ARRIVED, { afloat: 2, arrived: 1 }, null],
    ['上陸・帰投', CONVOY_EV_ARRIVED, { afloat: 0, arrived: 3 }, null],
    ['上陸・浜に隼艇', CONVOY_EV_ARRIVED | CONVOY_EV_GB_BEACH, { afloat: 0, arrived: 2 }, {}],
    ['沈没・残り', CONVOY_EV_SUNK, { afloat: 2, arrived: 0 }, null],
    ['全滅', CONVOY_EV_SUNK, { afloat: 0, arrived: 0 }, null],
    ['沈没・帰投', CONVOY_EV_SUNK, { afloat: 0, arrived: 2 }, null],
    ['沈没・帰投・浜に隼艇', CONVOY_EV_SUNK | CONVOY_EV_GB_BEACH, { afloat: 0, arrived: 2 }, {}],
    ['隼艇の沈没', CONVOY_EV_GB_SUNK, { afloat: 2, arrived: 1 }, {}],
  ];
  it.each(ev)('出来事 %s', (_n, event, cv, gb) => {
    const t = t01({}, gb ? ({ gunboat: gbt(gb) } as Partial<BoatTelemetry>) : {}, cv);
    expectTwin(convoyEventLineGb(t, event), convoyEventLineGbEn(t, event));
  });
  it('呼びかけ（決着の語・決着の前の夜明け近しの待ち・燃料少・撃ち尽くし）は同じ数で W 1280 で 16 px 以上', () => {
    for (const call of [CALL_SUNK, CALL_DAWN, CALL_FUEL, CALL_EXPENDED]) {
      for (const cv of [{ arrived: 0, afloat: 0, resolved: true }, { arrived: 2, afloat: 0, resolved: true }, { arrived: 1, afloat: 2, resolved: false, leftM: 2350 }]) {
        for (const dawn of [{}, { reached: true, air: DAWN_AIR_ENEMY }]) {
          const t = t01({}, { dawn: { ...createDawnTelemetry(), ...dawn } as DawnTelemetry }, cv);
          const ja = callLineText(t, call, 19);
          const en = callLineTextEn(t, call, 19);
          expect(en).toMatch(ALLOWED);
          expect(digits(en), `${en} ⇔ ${ja}`).toEqual(digits(ja));
          expectTokens(ja, en);
          expect(line2Px(en), en).toBeGreaterThanOrEqual(16);
        }
      }
    }
  });
  it('任務の行（輸送隊）: 英語の字・同じ数・同じ色の段・556 px に縮んで 16 px 以上', () => {
    for (const quota of [2, 3]) {
      for (let arrived = 0; arrived <= 3; arrived++) {
        for (let afloat = 0; afloat + arrived <= 3; afloat++) {
          const spec = convoyObjective(quota);
          const t = t01({}, {}, { arrived, afloat, total: 3 });
          setLang('en');
          const en = spec.text(t);
          setLang('ja');
          const ja = spec.text(t);
          expect(en).toMatch(ALLOWED);
          expect(digits(en), `${en} ⇔ ${ja}`).toEqual(digits(ja));
          expect(objectivePx(en), en).toBeGreaterThanOrEqual(16);
        }
      }
    }
  });
});

describe('機関の不調（jp_05）の英語', () => {
  it('2 行目・札・右下の字は同じ色と数で、右下の字は日本語の一番長い字より短い', () => {
    const t = tele({ ...PT0 });
    for (const [mode, key] of [[MISSION_ENGINE_EVENT, 1], [MISSION_ENGINE_FINAL, 2], [MISSION_ENGINE_STATUS, ENGINE_FINAL], [MISSION_ENGINE_STATUS, ENGINE_LIMP | (8 << 2)], [MISSION_ENGINE_STATUS, ENGINE_LIMP | (1 << 2)]] as const) {
      expectTwin(engineLine(t, mode, key), engineLineEn(t, mode, key));
    }
    for (let k = 0; k <= 2; k++) {
      expect(engineTagEn(k)).toMatch(ALLOWED);
      expect(digits(engineTagEn(k))).toEqual(digits(engineTagJa(k)));
    }
    const keys = [ENGINE_OK, ENGINE_WARN, ENGINE_FINAL, ...[1, 8].map((n) => ENGINE_LIMP | (n << 2))];
    const jaMax = Math.max(...keys.map((k) => textWidthPx(engineGaugeLabel(k), ENGINE_FONT_PX)));
    for (const k of keys) {
      const en = engineGaugeLabelEn(k);
      expect(en).toMatch(ALLOWED);
      expect(digits(en)).toEqual(digits(engineGaugeLabel(k)));
      expect(textWidthPx(en, ENGINE_FONT_PX), en).toBeLessThanOrEqual(jaMax);
    }
  });
});

/** jp_02 の出撃時の t.patrol（tests/patrol-lines の P0 と同じ） */
const P0: PatrolTelemetry = { ...createPatrolTelemetry(), enabled: true, planes: 2, quietKt: 14, wakeDetectM: 4200, lockM: 1500, nearM: 900, passes: 1, phase: PA_HUNT };
const tp = (o: Partial<PatrolTelemetry>, band: SpeedStep = 'full', dawn: Partial<DawnTelemetry> = {}): BoatTelemetry =>
  tele({ enabled: false }, { targetStep: band, dawn: { ...createDawnTelemetry(), ...dawn }, patrol: { ...P0, ...o } });
/** tests/patrol-lines の場面（入力だけ）と夜明けの後の平常 */
const PATROL_CASES: [string, Partial<PatrolTelemetry>, SpeedStep, Partial<DawnTelemetry>][] = [
  ['レーダーの前', { passes: 0, bearingDeg: 56, nextPassS: 2.4 }, 'stop', {}],
  ['捜索中', { nextPassS: 11.2, wakeLeftS: NaN, bearingDeg: 146 }, 'silent', {}],
  ['航跡を数えている', { nextPassS: 8, wakeLeftS: 2.4, bearingDeg: 146 }, 'full', {}],
  ['レーダーの捜索', { phase: PA_PASS, passes: 1, radar: true, bearingDeg: 56, distM: 4200, countdownS: 6 }, 'stop', {}],
  ['航跡で来た', { phase: PA_PASS, passes: 2, viaWake: true, bearingDeg: 146, distM: 4200, countdownS: 6 }, 'full', {}],
  ['定時の捜索', { phase: PA_PASS, passes: 2, bearingDeg: 146, distM: 4200, countdownS: 6 }, 'silent', {}],
  ['今すぐ（航跡）', { phase: PA_PASS, passes: 2, viaWake: true, bearingDeg: 146, distM: 2350, countdownS: 0 }, 'full', {}],
  ['今すぐ（静音）', { phase: PA_PASS, passes: 2, viaWake: true, bearingDeg: 146, distM: 1150, countdownS: 0 }, 'silent', {}],
  ['止まって待つ', { phase: PA_PASS, passes: 2, viaWake: true, bearingDeg: 146, distM: 1800, countdownS: 0 }, 'stop', {}],
  ['付近の捜索', { phase: PA_ORBIT, passes: 2, bearingDeg: 200, distM: 900, orbitLeftS: 5.3 }, 'stop', {}],
  ['発見（レーダー）', { phase: PA_SORTIE, radar: true, threat: AS_T_INBOUND, bearingDeg: 56, distM: 1499.6 }, 'full', {}],
  ['発見（目で）', { phase: PA_SORTIE, passes: 4, threat: AS_T_INBOUND, bearingDeg: 326, distM: 1500 }, 'silent', {}],
  ['旋回', { phase: PA_SORTIE, threat: AS_T_ORBIT, plane: 1, bombsLeft: 3 }, 'full', {}],
  ['爆撃進路', { phase: PA_SORTIE, threat: AS_T_RUN, plane: 0 }, 'full', {}],
  ['落下', { phase: PA_SORTIE, threat: AS_T_FALLING, plane: 0 }, 'full', {}],
  ['落下（旋回中）', { phase: PA_SORTIE, threat: AS_T_FALLING, plane: 1, fallingArc: true }, 'full', {}],
  ['見つけられずに去る', { phase: PA_LEAVE, passes: 2, resultKind: 1, resultLeftS: 2 }, 'stop', {}],
  ['出撃が去る', { phase: PA_SORTIE, threat: AS_T_REST, resultKind: 2, sortieBombs: 6, sortieHits: 1, sortieDamage: 35 }, 'full', {}],
  ['出撃が去る（命中なし）', { phase: PA_HUNT, resultKind: 2, resultLeftS: 1, sortieBombs: 6 }, 'full', {}],
  ['夜の哨戒の後', { phase: PA_OFF }, 'full', {}],
  ['夜の哨戒の後（夜明けの空襲）', { phase: PA_OFF }, 'full', { reached: true, air: DAWN_AIR_ENEMY }],
];

describe('夜の哨戒機（jp_02）の英語（ui/patrol-lines-en）', () => {
  it.each(PATROL_CASES)('%s: 同じモード・同じ色・英語の字・同じ数・16 px 以上', (_n, o, band, dawn) => {
    const t = tp(o, band, dawn);
    const mode = missionMode(t, 0, 0);
    if (!patrolModeOf(mode)) return;
    expectTwin(patrolLine(t, mode), patrolLineEn(t, mode));
  });
  it('3 行目（空からの見え方）は同じ警告で、日本語の一番長い文より短い', () => {
    const p = { ...P0 };
    const jaMax = Math.max(...[40, 41, 42, 43, 44, 45].map((s) => textWidthPx(patrolStatusLine(p, s).text, HUD_FONT_STATUS_PX)));
    for (const s of [40, 41, 42, 43, 44, 45]) {
      const ja = patrolStatusLine(p, s);
      const en = patrolStatusLineEn(p, s);
      expect(en.warn).toBe(ja.warn);
      expect(en.text).toMatch(ALLOWED);
      expect(digits(en.text)).toEqual(digits(ja.text));
      expect(textWidthPx(en.text, HUD_FONT_STATUS_PX), en.text).toBeLessThanOrEqual(jaMax);
    }
  });
});

/** 種付きの乱数（tests の材料だけ） */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

describe('Result の英語（米PT・輸送隊・隼艇・機関・夜の哨戒機）', () => {
  const r = rng(47);
  const n = (max: number): number => Math.floor(r() * (max + 1));
  const ptRes = (): PtResult => {
    const shots = n(1) ? n(300) : 0;
    return {
      enemyId: 'us_pt_enemy', ...(n(3) === 0 ? { nameJa: 'Sボート' } : {}), total: 2 + n(1), out: n(2), alive: n(2), leftAtDawn: n(1) === 1, passes: n(6), maxPasses: 4, firedPasses: n(6), cleanPasses: n(3),
      shots: n(400), hits: n(9), damagePerHit: 10, hpMax: 100, firstDetectM: 300 + n(1500), firstDetectBand: (['', 'stop', 'silent', 'cruise', 'full'] as const)[n(4)]!, lostContacts: n(4),
      closestM: n(4) === 0 ? Infinity : n(3000), minWarnS: n(3) === 0 ? Infinity : r() * 5, gunEnabled: n(4) !== 0, gunShots: shots, gunHits: Math.min(shots, n(40)), retired: n(2), sunk: n(2), flashFirst: n(3) === 0,
      bursts: n(4), suppressions: n(3), passesOnBarges: n(3), firstDetectKind: n(2), gunLabel: (['25mm', '13mm', '40mm・20mm・12.7mm'] as const)[n(2)]!,
    };
  };
  const gbRes = (): GunboatResult => ({ labelJa: '隼艇', hp: n(60), maxHp: 60, hitsTaken: n(9), sunk: n(1) === 1, sunkS: r() * 400, shots: n(1) ? n(80) : 0, hits: n(9), retired: n(1), ptSunk: n(1), suppressions: n(2), attacked: n(6) });
  it('米PT の本文の 4 行と状況の行の頭（2,000 の材料）: 英語の字・同じ数・字の大きさで 1,232 px に縮んで 16 px 以上', () => {
    for (let i = 0; i < 2000; i++) {
      const p = ptRes();
      const gb = n(2) === 0 ? gbRes() : null;
      const det = n(1) ? n(5) : 0;
      const ret = n(1) === 1;
      const convoy = n(1) === 1;
      const ja = ptResultLines(p, det, ret, convoy, gb);
      const en = ptResultLinesEn(p, det, ret, convoy, gb);
      const px = [HUD_FONT_STEP_PX, HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX, HUD_FONT_STATUS_PX];
      for (let k = 0; k < 4; k++) {
        expect(en[k], en[k]).toMatch(ALLOWED);
        expect(digits(en[k]!), `${en[k]} ⇔ ${ja[k]}`).toEqual(digits(ja[k]!));
        expect(en[k] === '').toBe(ja[k] === '');
        expect(resultPx(en[k]!, px[k]!), en[k]).toBeGreaterThanOrEqual(16);
      }
      const hj = ptHeadJa(p);
      const he = ptHeadEn(p);
      expect(he).toMatch(ALLOWED);
      expect(digits(he)).toEqual(digits(hj));
      // 状況の行（20 px）: 輸送隊の頭は米PT の任務（jp_01）だけ＝名のある隊（us_07 の S ボート）とは重ならない
      const c: ConvoyResult = { total: 3, arrived: n(3), sunk: n(3), quota: 2 + n(1), hitsTaken: n(30) };
      const { nameJa: _named, ...us } = p;
      const head = p.nameJa === undefined ? convoyHeadEn(c, he) : he;
      const status = statusLineEn(head, 'Home', 'yes', 41, 100, 9, 12, 33, 71, 512);
      expect(resultPx(status, HUD_FONT_HEADING_PX), status).toBeGreaterThanOrEqual(16);
      expect(digits(convoyHeadEn(c, ptHeadEn(us)))).toEqual(digits(convoyHeadJa(c, ptHeadJa(us))));
    }
  });
  it('輸送隊の 1 行目（ノーマル・ハードの達成・帰投なし・未達）と隼艇の 1 行', () => {
    for (let i = 0; i < 400; i++) {
      const c: ConvoyResult = { total: 3, arrived: n(3), sunk: n(3), quota: 2 + n(1), hitsTaken: n(30) };
      for (const v of [undefined, true, false]) {
        const en = convoyResultLineEn(c, v);
        expect(en).toMatch(ALLOWED);
        expect(digits(en)).toEqual(digits(convoyResultLine(c, v)));
        expect(resultPx(en, HUD_FONT_STEP_PX), en).toBeGreaterThanOrEqual(16);
      }
      const g = gbRes();
      const ge = gunboatResultRowEn(g);
      expect(ge).toMatch(ALLOWED);
      expect(digits(ge)).toEqual(digits(gunboatResultLineJa(g)));
      expect(resultPx(ge, HUD_FONT_HEADING_PX), ge).toBeGreaterThanOrEqual(16);
    }
  });
  it('機関と夜の哨戒機の Result の行', () => {
    for (let i = 0; i < 400; i++) {
      const e: EngineResult = { warns: n(3), finals: n(2), limps: n(2), limpS: r() * 40 };
      expect(engineResultLineEn(e)).toMatch(ALLOWED);
      expect(digits(engineResultLineEn(e))).toEqual(digits(engineResultLine(e)));
      const bombs = n(1) ? n(9) : 0;
      const p: PatrolResult = { passes: 3 + n(5), passesWake: n(3), hides: n(3), finds: n(3), findsVisual: n(1), bombs, hits: n(2), damage: r() * 80, dodgeS: Array.from({ length: bombs }, () => (n(3) === 0 ? NaN : r() * 2)), restartDelayed: 0 };
      for (const [en, ja, px] of [[patrolSearchResultEn(p), patrolSearchResultJa(p), HUD_FONT_HEADING_PX], [patrolBombResultEn(p), patrolBombResultJa(p), HUD_FONT_STATUS_PX]] as const) {
        expect(en, en).toMatch(ALLOWED);
        expect(digits(en), `${en} ⇔ ${ja}`).toEqual(digits(ja));
        expect(resultPx(en, px), en).toBeGreaterThanOrEqual(16);
      }
    }
  });
});

describe('Result の本文の枝（ui/result-body-en の resultBodyLinesEn）', () => {
  const pt: PtResult = {
    enemyId: 'us_pt_enemy', total: 2, out: 1, alive: 1, leftAtDawn: false, passes: 3, maxPasses: 4, firedPasses: 3, cleanPasses: 1, shots: 40, hits: 2, damagePerHit: 4, hpMax: 60,
    firstDetectM: 620, firstDetectBand: 'silent', lostContacts: 1, closestM: 300, minWarnS: 1.4, gunEnabled: true, gunShots: 120, gunHits: 9, retired: 1, sunk: 0, flashFirst: false,
    bursts: 2, suppressions: 1, passesOnBarges: 1, firstDetectKind: 1, gunLabel: '25mm',
  };
  const base: ResultBodySource = {
    hunt: null, pt: null, convoy: null, engine: null, gunboat: null, detections: 2, returned: true, objectiveDone: false,
    shots: [], capacity: 2, hits: 0, duds: 0, misses: 0, bands: [], kpi: null, sortie: { historical: false },
  };
  const convoy: ConvoyResult = { total: 3, arrived: 2, sunk: 1, quota: 2, hitsTaken: 9 };
  const gunboat: GunboatResult = { labelJa: '隼艇', hp: 41, maxHp: 60, hitsTaken: 5, sunk: false, sunkS: NaN, shots: 39, hits: 9, retired: 1, ptSunk: 0, suppressions: 2, attacked: 4 };
  const engine: EngineResult = { warns: 3, finals: 2, limps: 1, limpS: 8 };
  const patrol: PatrolResult = { passes: 5, passesWake: 3, hides: 3, finds: 1, findsVisual: 0, bombs: 6, hits: 1, damage: 35, dodgeS: [0.4, NaN, 0.6], restartDelayed: 0 };
  const landing: LandingResult = {
    phase: 2, pct: 100, pctAtSink: NaN, hits: 1, duds: 0, sunkAfterDone: false, endKind: 0, dirJa: ['北', '東'], outcome: [1, 2], launchM: [900, NaN], salvoHits: [1, 0], salvoDuds: [0, 0], salvoLeft: [0, 0],
    fired: 4, hurriedFired: 0, engagedFired: 2,
  };
  const cases: [string, Partial<ResultBodySource>][] = [
    ['米PT（jp_05）', { pt, engine }], ['米PT（S ボートの名）', { pt: { ...pt, nameJa: 'Sボート' } }], ['輸送隊（jp_01）', { pt, convoy }], ['輸送隊と隼艇（jp_01 のハード）', { pt, convoy, gunboat }],
    ['夜の哨戒機（jp_02）', { patrol }], ['揚陸（jp_04 は S4b まで日本語）', { pt, landing }],
  ];
  it.each(cases)('%s: 行の数・大きさ・色・節の間が日本語と同じで、英語の字だけ', (name, o) => {
    for (const hardV of [false, true]) {
      const r = { ...base, ...o };
      const ja = resultBodyLines(r, hardV);
      const en = resultBodyLinesEn(r, hardV);
      expect(en.map((l) => [l.px, l.color, l.sectionAfter])).toEqual(ja.map((l) => [l.px, l.color, l.sectionAfter]));
      if (name.startsWith('揚陸')) {
        expect(en).toEqual(ja);
        continue;
      }
      for (let i = 0; i < en.length; i++) {
        expect(en[i]!.text, en[i]!.text).toMatch(ALLOWED);
        expect(digits(en[i]!.text), `${en[i]!.text} ⇔ ${ja[i]!.text}`).toEqual(digits(ja[i]!.text));
        expect(resultPx(en[i]!.text, en[i]!.px), en[i]!.text).toBeGreaterThanOrEqual(16);
      }
    }
  });
});

describe('data の値の表と世界の札・呼ぶ側', () => {
  it('PT の隊の名・沈む時の言葉・隼艇の名・ASCII でない砲の名は表に全部ある', () => {
    const enemies = gameData.enemies.enemies as readonly Record<string, unknown>[];
    for (const e of enemies) if (typeof e['name_short_ja'] === 'string') expect(PT_EN_KEYS.names).toContain(e['name_short_ja']);
    for (const w of Object.values(PT_SUNK_BY_FUEL_JA)) expect(PT_EN_KEYS.sunk).toContain(w);
    const seed = JSON.stringify(gameData.missionsSeed);
    for (const m of seed.matchAll(/"gunboat":\{[^}]*?"label_ja":"([^"]+)"/g)) expect(PT_EN_KEYS.gunboats).toContain(m[1]);
    for (const b of gameData.boats.boats as readonly Record<string, unknown>[]) {
      const g = b['gun_battery'] as Record<string, unknown> | undefined;
      if (!g || typeof g['label_ja'] !== 'string') continue;
      const label = g['label_ja'].replace('機銃', '');
      if (!/^[\x20-\x7e]*$/.test(label)) expect(PT_EN_KEYS.guns, label).toContain(label);
    }
  });
  it('岸の陸の名（全任務の coast.label_ja）は表に全部あって英語の字だけで、一番長い日本語の名の幅の内', () => {
    const labels = (gameData.missionsSeed.missions as readonly Record<string, unknown>[]).flatMap((m) => {
      const c = (m['v0_1_prototype'] as Record<string, unknown> | undefined)?.['coast'] as Record<string, unknown> | undefined;
      return c && typeof c['label_ja'] === 'string' ? [c['label_ja']] : [];
    });
    expect(labels.length).toBeGreaterThanOrEqual(6);
    for (const l of labels) {
      expect(COAST_LABEL_KEYS, l).toContain(l);
      expect(coastLabelEn(l)).toMatch(ALLOWED);
      expect(textWidthPx(coastLabelEn(l), 22), l).toBeLessThanOrEqual(textWidthPx('コタンタン半島（サン＝マルクフ〜ユタ・ビーチ）', 22)); // 陸の帯は海域の幅いっぱい＝一番長い日本語の名の幅の内
    }
  });
  it('世界の札（大発・狙われている・上陸・上陸地点・隼艇）は英語の字だけで、大発の札の 1 行は日本語の「狙われている」の幅の内', () => {
    const lines = [CONVOY_LABEL_EN.barge, ...CONVOY_LABEL_EN.targeted.split('\n'), CONVOY_LABEL_EN.landed];
    for (const l of [...lines, CONVOY_LABEL_EN.landingPoint, gunboatLabelEn('隼艇', true, 44, true)]) expect(l).toMatch(ALLOWED);
    for (const l of lines) expect(textWidthPx(l, 22)).toBeLessThanOrEqual(textWidthPx('狙われている', 22));
    expect(gunboatLabelEn('隼艇', false, -1, false)).toBe('Hayabusa');
  });
  it('呼ぶ側は言語で分ける（2 行目・3 行目・右下の字・端の印・世界の札・Result）', () => {
    const ml = src('ui/mission-line.ts');
    expect(ml).toContain('isEn() ? ptLineEn(t, mode, pKey) : ptLine(t, mode, pKey)');
    expect(ml).toContain('isEn() ? patrolLineEn(t, mode) : patrolLine(t, mode)');
    expect(ml).toContain('isEn() ? engineLineEn(t, mode, eKey) : engineLine(t, mode, eKey)');
    expect(ml).toContain('isEn() ? convoyEventLineGbEn(t, this.ptClock.convoyEvent) : convoyEventLineGb(t, this.ptClock.convoyEvent)');
    expect(ml).toContain('isEn() ? engineTagEn(eTag) : engineTagJa(eTag)');
    expect(src('ui/boat-hud.ts')).toContain('isEn() ? patrolStatusLineEn(t.patrol, pst) : patrolStatusLine(t.patrol, pst)');
    expect(src('ui/engine-hud.ts')).toContain('isEn() ? engineGaugeLabelEn(key) : engineGaugeLabel(key)');
    expect(src('ui/hud-markers.ts')).toContain('pick(CONVOY_MARKER_LABEL, CONVOY_LABEL_EN.barge)');
    const cv = src('systems/convoy.ts');
    expect(cv).toContain('pick(CONVOY_TARGET_LABEL, CONVOY_LABEL_EN.targeted)');
    expect(cv).toContain('pick(CONVOY_BEACHED_LABEL, CONVOY_LABEL_EN.landed)');
    expect(cv).toContain('pick(CONVOY_LANDING_MARK_LABEL, CONVOY_LABEL_EN.landingPoint)');
    expect(cv).toContain('pick(CONVOY_MARKER_LABEL, CONVOY_LABEL_EN.barge)');
    expect(src('entities/shallows.ts')).toContain('isEn() ? coastLabelEn(coast.label) : coast.label');
    expect(src('systems/gunboat.ts')).toContain('isEn() ? gunboatLabelEn(');
    expect(src('ui/result-body-en.ts')).toContain('ptResultLinesEn(');
    expect(src('ui/result-lines-en.ts')).toContain('convoyHeadEn(r.convoy, ptHeadEn(r.pt))');
  });
});
