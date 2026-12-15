// 僚艇（us_01 要人脱出）の英語（v0.11.0 S4a の後。実機の指摘 2026-12-14「僚艇と他二行？日本語でした」）: 2 行目（沈没・遅れ・被弾）・4 行目の任務の行・
// Result の行・海の上の札。英語の組み立てが日本語と同じ色を返し、英語の字だけで、数が日本語と同じ順か、置き場に収まるか（2 行目は W 1280 で lineFitScale に縮んで
// 16 px 以上・任務の行は 556 px に縮んで 16 px 以上・Result は 1,232 px に縮んで 16 px 以上）、呼ぶ側が言語で分けているかを見る。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { OBJECTIVE_LINE_PX } from '../src/config/objective-hud-config';
import { DAWN_AIR_ENEMY } from '../src/core/dawn-air';
import { ESCORT_LABEL_EN, VIP_BOAT_EN } from '../src/i18n/en/escort';
import { setLang } from '../src/i18n/lang';
import { lineFitScale } from '../src/ui/dawn-lines';
import { escortHitLine, escortLagLine, escortLostLine, escortResultLine } from '../src/ui/hud-lines';
import { escortHitLineEn, escortLagLineEn, escortLostLineEn, escortResultLineEn } from '../src/ui/hud-lines-en';
import { ESCORT_OBJECTIVE } from '../src/ui/objective-specs';
import { tele, textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const ALLOWED = /^[\x20-\x7e·×—→←−✓° \n]*$/;
const digits = (s: string): string[] => s.match(/\d+/g) ?? [];
const line2Px = (s: string): number => 22 * lineFitScale(textWidthPx(s, 22), 1280, 220);
const resultPx = (s: string, px: number): number => px * Math.min(1, 1232 / textWidthPx(s, px));
const objectivePx = (s: string): number => OBJECTIVE_LINE_PX * Math.min(1, 556 / textWidthPx(s, OBJECTIVE_LINE_PX));

const us01 = (o: Record<string, unknown> = {}, dawn: Record<string, unknown> = {}) =>
  tele({}, { escortEnabled: true, escortHp: 63.2, escortHpMax: 100, escortSunk: false, escortDistM: 420, escortLagWarnM: 400, ...o, dawn: dawn as never });

function twin(ja: { text: string; color: string }, en: { text: string; color: string }): void {
  expect(en.color).toBe(ja.color);
  expect(en.text, en.text).toMatch(ALLOWED);
  expect(digits(en.text), `${ja.text} ⇔ ${en.text}`).toEqual(digits(ja.text));
  expect(line2Px(en.text), en.text).toBeGreaterThanOrEqual(16);
}

describe('僚艇の 2 行目の英語', () => {
  it('沈没・遅れ（暴風と浅瀬の警告つき）・被弾（夜と空襲の下）が日本語と同じ色・同じ数・16 px 以上', () => {
    for (const homeStep of [1, 19, 40]) twin(escortLostLine(homeStep), escortLostLineEn(homeStep));
    for (const lagStep of [9, 12, 30])
      for (const stormWarn of [false, true])
        for (const shallowStep of [0, 3]) {
          const t = us01({ stormState: stormWarn ? 2 : 0, shallowState: shallowStep > 0 ? 1 : 0 });
          twin(escortLagLine(t, lagStep, shallowStep, stormWarn), escortLagLineEn(t, lagStep, shallowStep, stormWarn));
        }
    for (const air of [false, true]) {
      const t = us01({}, air ? { reached: true, air: DAWN_AIR_ENEMY, strikeEnabled: true } : {});
      const ja = escortHitLine(t);
      const en = escortHitLineEn(t);
      twin(ja, en);
      expect(en.text.includes('Turn, lead it clear'), en.text).toBe(ja.text.includes('転舵して連れて逃げよ'));
      expect(en.text.includes('Smoke'), en.text).toBe(ja.text.includes('煙幕か光の外へ'));
    }
  });
});

describe('僚艇の任務の行の英語', () => {
  afterEach(() => setLang('ja'));
  it('無事と沈没で言語ごとに文が替わり、日本語は前と同じ字・英語は 556 px に縮んで 16 px 以上', () => {
    for (const sunk of [false, true])
      for (const hp of [100, 63.2, 0.4]) {
        const t = us01({ escortSunk: sunk, escortHp: hp });
        setLang('ja');
        const ja = ESCORT_OBJECTIVE.text(t);
        expect(ja).toBe(sunk ? '［任務］要人の僚艇 沈没 ・ 未達' : `［任務］要人の僚艇 HP ${Math.ceil(hp)}/100 ・ 連れて帰投で達成`);
        setLang('en');
        const en = ESCORT_OBJECTIVE.text(t);
        expect(en).toMatch(ALLOWED);
        expect(en).toBe(sunk ? '[Mission] VIP boat sunk · Failed' : `[Mission] VIP boat HP ${Math.ceil(hp)}/100 · Bring it home to win`);
        expect(digits(en)).toEqual(digits(ja));
        expect(objectivePx(en), en).toBeGreaterThanOrEqual(16);
      }
  });
});

describe('僚艇の Result の行の英語', () => {
  it('無事（被弾あり・なし）と沈没・見つかった回数と撃沈で同じ数・1,232 px に縮んで 16 px 以上', () => {
    for (const sunk of [false, true])
      for (const hits of [0, 1, 7])
        for (const detections of [0, 1, 3])
          for (const destroyerSunk of [false, true]) {
            const r = { hpLeft: sunk ? 0 : 41.3, hpMax: 100, hits, damage: hits * 8.4, maxDistM: 269.4, sunk, sunkAtS: 211.6 };
            const ja = escortResultLine(r, detections, destroyerSunk);
            const en = escortResultLineEn(r, detections, destroyerSunk);
            expect(en, en).toMatch(ALLOWED);
            expect(digits(en), `${ja} ⇔ ${en}`).toEqual(digits(ja));
            expect(en.includes('(destroyer sunk)'), en).toBe(ja.includes('（撃沈）'));
            expect(en.includes('Unseen'), en).toBe(ja.includes('見つからず'));
            expect(resultPx(en, 24), en).toBeGreaterThanOrEqual(16);
          }
    expect(escortResultLineEn({ hpLeft: 90, hpMax: 90, hits: 0, damage: 0, maxDistM: 269, sunk: false, sunkAtS: 0 }, 1, true).replace(/ /g, ' ')).toBe(
      'VIP boat: HP 90 / 90 · No hits · Max lag 269 m · Spotted by destroyers 1× (destroyer sunk)',
    );
  });
});

describe('呼ぶ側が言語で分けている', () => {
  it('2 行目・Result・海の上の札・任務の行', () => {
    expect(src('ui/mission-line.ts')).toMatch(/isEn\(\) \? escortLostLineEn\(homeStep\) : escortLostLine\(homeStep\)/);
    expect(src('ui/mission-line.ts')).toMatch(/isEn\(\) \? escortHitLineEn\(t\) : escortHitLine\(t\)/);
    expect(src('ui/mission-line.ts')).toMatch(/isEn\(\) \? escortLagLineEn\(/);
    expect(src('ui/result-lines-en.ts')).toMatch(/escortResultLineEn\(r\.escort/);
    expect(src('systems/escort-boat.ts')).toMatch(/pick\(ESCORT_LABEL, ESCORT_LABEL_EN\)/);
    expect(src('ui/objective-specs.ts')).toMatch(/isEn\(\) \? escortObjectiveTextEn\(t\) : escortObjectiveTextJa\(t\)/);
    expect(ESCORT_LABEL_EN).toBe(VIP_BOAT_EN);
    expect(ESCORT_LABEL_EN).toMatch(ALLOWED);
  });
});
