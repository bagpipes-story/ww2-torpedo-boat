// 扇の間隔の選び（v0.13.20 で systems/spread-button から中身だけ）: 押すたびに 狭 → 中 → 広。選んだ間隔は覚える（Registry と localStorage。前の版と同じ鍵）。絵は ui/pad-faces。
import type Phaser from 'phaser';
import { SPREAD_BUTTON_LABELS } from '../config/ui-config';
import { nextSpacing, spacingChoices, type SpreadConfig } from '../core/salvo';

/** 覚える場所（Registry の鍵と localStorage の鍵。前の版と同じ） */
export const REGISTRY_KEY_SPREAD_DEG = 'salvoSpacingDeg';
const STORAGE_KEY = 'night-hunters.salvo-spacing-deg';
function loadStored(): number {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return v === null || v === undefined ? NaN : Number(v);
  } catch {
    return NaN;
  }
}

export class FanChoice {
  private readonly choices: number[];

  constructor(private readonly scene: Phaser.Scene, readonly spread: SpreadConfig, private readonly defaultDeg: number, choices: readonly number[]) {
    this.choices = spacingChoices(choices, defaultDeg, SPREAD_BUTTON_LABELS.length);
    const remembered = scene.registry.get(REGISTRY_KEY_SPREAD_DEG) as number | undefined;
    spread.spacingDeg = [remembered ?? NaN, loadStored()].find((d) => this.choices.includes(d)) ?? defaultDeg;
  }
  /** 今の選び（0 狭・1 中・2 広） */
  get index(): number {
    return Math.max(0, this.choices.indexOf(this.spread.spacingDeg));
  }
  next(): void {
    this.spread.spacingDeg = nextSpacing(this.choices, this.spread.spacingDeg, this.defaultDeg);
    this.scene.registry.set(REGISTRY_KEY_SPREAD_DEG, this.spread.spacingDeg);
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, String(this.spread.spacingDeg));
    } catch {
      // 覚えないだけ
    }
  }
}
