// v0.11.0 S1（英語版の言語の口）: src/i18n/lang の決めの順と既定・英語の部品（src/i18n/en/format）。vitest は Boot の initLang を呼ばない＝いつも日本語で始まる。
import { afterEach, describe, expect, it } from 'vitest';
import { isEn, isLang, lang, pick, resolveLang, setLang } from '../src/i18n/lang';
import { NBSP, SEP, count, dateEn, listEn, plural, pts } from '../src/i18n/en/format';

afterEach(() => setLang('ja'));

describe('言語の口（src/i18n/lang）', () => {
  it('vitest は日本語で始まる（Boot の initLang を呼ばない）', () => {
    expect(lang()).toBe('ja');
    expect(isEn()).toBe(false);
    expect(pick('日', 'E')).toBe('日');
  });

  it('setLang で英語・日本語に替わる', () => {
    setLang('en');
    expect([isEn(), pick('日', 'E')]).toEqual([true, 'E']);
    setLang('ja');
    expect([isEn(), pick('日', 'E')]).toEqual([false, '日']);
  });

  it('決めの順: ?debug&lang= の上書き → 保存 → ?debug なら日本語 → 端末の言語（ユーザーの決め U-L1）', () => {
    expect(resolveLang('en', 'ja', ['ja-JP'], 'device', true)).toBe('en');
    expect(resolveLang('xx', 'en', ['ja-JP'], 'device', false)).toBe('en');
    expect(resolveLang(null, 'ja', ['en-US'], 'device', false)).toBe('ja');
    expect(resolveLang(null, null, ['en-US'], 'device', true)).toBe('ja');
    expect(resolveLang(null, null, ['en-US'], 'device', false)).toBe('en');
    expect(resolveLang(null, null, ['ja-JP', 'en-US'], 'device', false)).toBe('ja');
    expect(resolveLang(null, null, ['JA'], 'device', false)).toBe('ja');
    expect(resolveLang(null, null, ['fr-FR', 'ja-JP'], 'device', false)).toBe('en');
    expect(resolveLang(null, null, [], 'device', false)).toBe('ja');
    expect(resolveLang(null, 'garbage', ['en-US'], 'ja', false)).toBe('ja');
    expect([isLang('ja'), isLang('en'), isLang('EN'), isLang(null)]).toEqual([true, true, false, false]);
  });
});

describe('英語の部品（src/i18n/en/format）', () => {
  it('数え方・並べ方・日付・点・区切り', () => {
    expect([count(1, 'boat'), count(3, 'boat'), count(2, 'man', 'men'), plural(1, 'pt'), plural(0, 'pt')]).toEqual(['1 boat', '3 boats', '2 men', 'pt', 'pts']);
    expect([listEn([]), listEn(['a']), listEn(['a', 'b']), listEn(['a', 'b', 'c'])]).toEqual(['', 'a', 'a and b', 'a, b and c']);
    expect([dateEn('1942-03-11', 'short'), dateEn('1944-10-24', 'long'), dateEn('bad', 'short'), dateEn('1942-13-01', 'short')]).toEqual(['Mar 11, 1942', 'October 24, 1944', 'bad', '1942-13-01']);
    expect([pts(1, '1'), pts(3000, '3,000')]).toEqual(['1 pt', '3,000 pts']);
    expect([SEP, NBSP.charCodeAt(0)]).toEqual([' · ', 0xa0]);
  });
});
