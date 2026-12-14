// 止まった艦の任務（us_06）の英語（v0.11.0 S5）: ui/anchor-texts の anchorLine・anchorWithdrawJa と ui/anchor-result の anchorResultLineJa と同じ分かれ・同じ色・同じ数。
// 句は i18n/en/anchor。Phaser・DOM を読まない。
import { HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { ANCHOR_LINE_EN, ANCHOR_RESULT_EN, ANCHOR_WITHDRAW_EN } from '../i18n/en/anchor';
import type { AnchorResult } from './anchor-result';
import { ANCHOR_EV_BACKDROP, ANCHOR_EV_HINT, ANCHOR_EV_UNDERWAY, type AnchorLineView } from './anchor-texts';
import { DETECT_RANGE_STEP_M, type HudLine } from './hud-lines';

/** モード 41 の行（anchorLine の英語） */
export function anchorLineEn(c: AnchorLineView): HudLine | null {
  if (c.kind === ANCHOR_EV_UNDERWAY) return { text: ANCHOR_LINE_EN.underway, color: HUD_COLOR_WARN };
  if (c.kind === ANCHOR_EV_HINT) return { text: ANCHOR_LINE_EN.hint, color: HUD_COLOR_STRONG };
  return c.kind === ANCHOR_EV_BACKDROP ? { text: ANCHOR_LINE_EN.backdrop(c.step * DETECT_RANGE_STEP_M), color: HUD_COLOR_STRONG } : null;
}

/** 夜明けの帯の退く行（anchorWithdrawJa の英語。base は英語の帯の退く行） */
export function anchorWithdrawEn(t: BoatTelemetry, base: string): string {
  if (!t.anchor || base === '' || !t.transportEnabled || t.transportSunk) return base;
  if (t.shipsSunk < t.shipsTotal) return ANCHOR_WITHDRAW_EN.ships(t.dawn.forceJa, t.dawn.retireJa, t.torpedoesLeft > 0);
  return ANCHOR_WITHDRAW_EN.transport(t.torpedoesLeft > 0);
}

/** Result の 1 行（anchorResultLineJa の英語） */
export function anchorResultLineEn(a: AnchorResult): string {
  const moved = Number.isNaN(a.underwayS) ? '' : ANCHOR_RESULT_EN.moved(Math.round(a.underwayS), a.reason);
  const held = a.heldShots > 0 ? ANCHOR_RESULT_EN.held(a.heldShots, a.heldHits) : '';
  return ANCHOR_RESULT_EN.line(a.nameJa, a.sunk, moved || (a.sunk ? ANCHOR_RESULT_EN.beforeMoving : ''), held, Math.round(a.backdropS));
}
