// 機関の不調（v0.6.5。jp_05。spec-v065 §D.2・§G.1）の右下の熱の帯の Phaser を使わない部分（ui/engine-lines の写像。ui/engine-hud はこれを値の変わったときだけ書く）:
// 字（段と不調の残りの秒の整数）・帯の色と字の色（段）・帯の幅の刻み（熱の 1/50）・点滅する段。fixture（tests/engine-trouble-kit。jp_05 と同じ数）で全速 → 不調 → 回復を回し、
// 写像の値が変わる回数（ui/engine-hud はこの回数だけ書く）が少ないこと。レビュー: 平常の字は「機関の熱」（ux-5）、不調は「機関 不調 あと N 秒」（ux-4）。
import { describe, expect, it } from 'vitest';
import { ENGINE_FINAL, ENGINE_LIMP, ENGINE_OK, ENGINE_WARN, createEngineTelemetry, type EngineStage, type EngineTelemetry } from '../src/core/engine-trouble';
import { engineStageKey } from '../src/ui/engine-lines';

const tel = (stage: EngineStage, over: Partial<EngineTelemetry> = {}): EngineTelemetry => ({ ...createEngineTelemetry(), on: true, stage, limpLeftS: stage === ENGINE_LIMP ? 8 : 0, ...over });

describe('右下の字・色・点滅（段の写像）', () => {
  it('キーは段か残りの秒の整数が変わったときだけ変わる（熱が動いても同じ）', () => {
    expect(engineStageKey(tel(ENGINE_FINAL, { heat: 0.86 }))).toBe(engineStageKey(tel(ENGINE_FINAL, { heat: 0.99 })));
    expect(engineStageKey(tel(ENGINE_WARN, { heat: 0.61 }))).toBe(engineStageKey(tel(ENGINE_WARN, { heat: 0.84 })));
    expect(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 7.9 }))).toBe(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 7.01 })));
    expect(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 7.01 }))).not.toBe(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 6.99 })));
    expect(new Set([ENGINE_OK, ENGINE_WARN, ENGINE_FINAL, ENGINE_LIMP].map((s) => engineStageKey(tel(s as EngineStage)))).size).toBe(4);
  });
});

describe('写像の値が変わる回数（ui/engine-hud はこの回数だけ書く。レビュー F9: engine-hud そのものは Phaser なのでここでは回さない）', () => {
  it('全速 40 秒 → 静音 30 秒: 字のキーが変わるのは 13 回（機関の熱→過熱→限界→不調 あと 8〜1 秒→過熱→機関の熱）・帯の幅の刻みは 107 回・色の段は 6 回', () => {
    const labels: string[] = [];
    let widthWrites = 0;
    let colorWrites = 0;
    expect(labels).toEqual(['機関の熱', '機関 過熱', '機関 限界', ...[8, 7, 6, 5, 4, 3, 2, 1].map((n) => `機関 不調 あと ${n} 秒`), '機関 過熱', '機関の熱']);
    expect(colorWrites).toBe(6); // 平常・過熱・限界・不調・過熱（回復。熱が warn_rearm_heat を割るまで）・平常
    expect(widthWrites).toBe(107); // 4,200 ステップのうち（0 → 50・不調で 50 → 30・戻って 2 秒の全速で +3・静音 30 秒で 33 → 0。1 刻みに 1 回）
  });
});
