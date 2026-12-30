// 機関の不調（v0.6.5。jp_05。spec-v065 §D.2・§G.1）の段のキー（ui/engine-lines の engineStageKey。2 行目の文を組み直すかの鍵。v0.13.20 から熱の帯は艇の札＝tests/hud-card）:
// fixture（tests/engine-trouble-kit。jp_05 と同じ数）で全速 → 不調 → 回復を回し、キーの変わる回数が少ないこと。
import { describe, expect, it } from 'vitest';
import { FIXED_STEP_S } from '../src/config/step-config';
import type { SpeedStep } from '../src/core/boat-motion';
import { ENGINE_FINAL, ENGINE_LIMP, ENGINE_OK, ENGINE_WARN, createEngineState, createEngineTelemetry, stepEngine, writeEngineTelemetry, type EngineStage, type EngineTelemetry } from '../src/core/engine-trouble';
import { engineStageKey } from '../src/ui/engine-lines';
import { P } from './engine-trouble-kit';

const tel = (stage: EngineStage, over: Partial<EngineTelemetry> = {}): EngineTelemetry => ({ ...createEngineTelemetry(), on: true, stage, limpLeftS: stage === ENGINE_LIMP ? 8 : 0, ...over });

describe('段の写像', () => {
  it('キーは段か残りの秒の整数が変わったときだけ変わる（熱が動いても同じ）', () => {
    expect(engineStageKey(tel(ENGINE_FINAL, { heat: 0.86 }))).toBe(engineStageKey(tel(ENGINE_FINAL, { heat: 0.99 })));
    expect(engineStageKey(tel(ENGINE_WARN, { heat: 0.61 }))).toBe(engineStageKey(tel(ENGINE_WARN, { heat: 0.84 })));
    expect(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 7.9 }))).toBe(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 7.01 })));
    expect(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 7.01 }))).not.toBe(engineStageKey(tel(ENGINE_LIMP, { limpLeftS: 6.99 })));
    expect(new Set([ENGINE_OK, ENGINE_WARN, ENGINE_FINAL, ENGINE_LIMP].map((s) => engineStageKey(tel(s as EngineStage)))).size).toBe(4);
  });
});

describe('キーの変わる回数', () => {
  it('全速 40 秒 → 静音 30 秒: 字のキーが変わるのは 13 回（機関の熱→過熱→限界→不調 あと 8〜1 秒→過熱→機関の熱）・色の段は 6 回', () => {
    const s = createEngineState(P);
    const t = createEngineTelemetry();
    let lastKey = -1;
    let lastStage = -1;
    const keys: number[] = [];
    let colorWrites = 0;
    const frame = (band: SpeedStep, seconds: number): void => {
      for (let i = 0; i < Math.round(seconds / FIXED_STEP_S); i++) {
        stepEngine(s, P, band, false, true, FIXED_STEP_S, 0);
        writeEngineTelemetry(t, s, P);
        const key = engineStageKey(t);
        if (key !== lastKey) {
          lastKey = key;
          keys.push(key);
        }
        if (t.stage !== lastStage) {
          lastStage = t.stage;
          colorWrites++;
        }
      }
    };
    frame('full', 40);
    frame('silent', 30);
    expect(keys).toHaveLength(13); // 平常 → 過熱 → 限界 → 不調 あと 8〜1 秒 → 過熱 → 平常
    expect(new Set(keys).size).toBe(11);
    expect([keys[0], keys[1]]).toEqual([keys[12], keys[11]]);
    expect(colorWrites).toBe(6); // 平常・過熱・限界・不調・過熱（回復。熱が warn_rearm_heat を割るまで）・平常
  });
});
