// 知らせの窓の置き直し（ui/line-split。v0.13.20）: する事が大きい・どの字も失わない・集計は出さない
import { describe, expect, it } from 'vitest';
import { linePieces, lineShape, quietNews, splitLine } from '../src/ui/line-split';

describe('splitLine', () => {
  it('する事の一言を大きくする', () => {
    expect(splitLine('爆弾投下！ 旋回と逆へ転舵！', true)).toEqual({ head: '旋回と逆へ転舵！', rest: '爆弾投下！' });
    expect(splitLine('暴風 ・ 18 kt 以下に減速！ 波で損傷', true)).toEqual({ head: '18 kt 以下に減速！', rest: '暴風 ・ 波で損傷' });
    expect(splitLine('味方機接近 ・ 識別せよ 7', true).head).toBe('識別せよ 7');
    expect(splitLine('米PT 掃射！ 南へ全速で転舵', true).head).toBe('南へ全速で転舵');
  });
  it('知らせは先頭を大きく', () => {
    expect(splitLine('レーダー探知！ 北西 3200 m ・ 接触 3', false)).toEqual({ head: 'レーダー探知！', rest: '北西 3200 m ・ 接触 3' });
  });
  it('字を失わない', () => {
    for (const s of ['航跡を見られた！ 敵機 東 1800 m ・ あと 4 秒で止まれ', '僚艇 沈没 — 要人を失った ・ 帰投せよ 2100 m', 'Bomb away! Turn!']) {
      const { head, rest } = splitLine(s, true);
      const flat = (x: string): string => [...x.replace(/[ ・·—]/g, '')].sort().join('');
      expect(flat(head + rest)).toBe(flat(s));
      expect(linePieces(s).length).toBeGreaterThan(1);
    }
  });
  it('平常の集計は出さない', () => {
    expect(quietNews('命中 0 ・ 輸送船 健在')).toBe('');
    expect(quietNews('命中 0 ・ 輸送船 健在 ・ 北に暴風 900 m')).toBe('北に暴風 900 m');
    expect(lineShape('北に暴風 900 m')).toBe(lineShape('北に暴風 800 m'));
  });
});
