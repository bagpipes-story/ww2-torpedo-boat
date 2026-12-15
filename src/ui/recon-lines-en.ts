// 報告の任務（us_05）の英語（v0.11.0 S5）: ui/recon-texts の reconLine・reconStandingJa・reconCallJa と ui/objective-specs の RECON_OBJECTIVE の文・ui/recon-result の 2 行と
// 同じ分かれ・同じ色・同じ数。句は i18n/en/recon。出来事の文は ui/recon-lines の時計が出来事の時に今の言語で 1 回組む。Phaser・DOM を読まない。
import { HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import type { BoatTelemetry, ReconTelemetry } from '../core/boat-telemetry';
import { RECON_PENDING, RECON_RELAYED, RECON_SENT, RECON_TRACKING } from '../core/recon-report';
import { OBJECTIVE_RECON_EN, RECON_RESULT_EN, RECON_STANDING_EN } from '../i18n/en/recon';
import { jaWidthPx } from './evac-text';
import type { HudLine } from './hud-lines';
import { RECON_RESULT_MAX_PX, RECON_RESULT_PX, type ReconResult } from './recon-result';
import { RECON_LN_BOOM, RECON_LN_NONE, RECON_LN_RADIO, reconDeliveredStage, type ReconLineView } from './recon-texts';

/** 常の文（reconStandingJa の英語） */
export function reconStandingEn(r: ReconTelemetry): string {
  const radio = r.radioBroken ? RECON_STANDING_EN.radioTag : '';
  if (r.stage === RECON_TRACKING) return RECON_STANDING_EN.tracking(radio);
  if (r.stage === RECON_PENDING) return RECON_STANDING_EN.pending(r.relayJa);
  if (r.stage === RECON_SENT || r.stage === RECON_RELAYED) return RECON_STANDING_EN.sent;
  return RECON_STANDING_EN.look(r.identifyJa, radio);
}

/** モード 42・43 の行（reconLine の英語。出来事の文は時計が今の言語で組んだ物） */
export function reconLineEn(t: BoatTelemetry, standing: boolean, c: ReconLineView | undefined): HudLine | null {
  if (!t.recon) return null;
  if (standing) return { text: reconStandingEn(t.recon), color: t.recon.stage === RECON_PENDING ? HUD_COLOR_WARN : HUD_COLOR_STRONG };
  if (!c || c.kind === RECON_LN_NONE) return null;
  return { text: c.text, color: c.kind === RECON_LN_BOOM || c.kind === RECON_LN_RADIO ? HUD_COLOR_WARN : HUD_COLOR_STRONG };
}

/** 呼びかけの行の頭（reconCallJa の英語。届いた後の「撃沈！」の代わり） */
export function reconCallEn(t: BoatTelemetry): string {
  return t.recon && reconDeliveredStage(t.recon.stage) ? RECON_STANDING_EN.callHead : '';
}

/** 4 行目の任務の行（RECON_OBJECTIVE の文の英語） */
export function reconObjectiveTextEn(r: ReconTelemetry): string {
  const radio = r.radioBroken ? RECON_STANDING_EN.radioTag : '';
  if (r.stage === RECON_SENT || r.stage === RECON_RELAYED) return OBJECTIVE_RECON_EN.sent;
  if (r.stage === RECON_PENDING) return OBJECTIVE_RECON_EN.pending;
  if (r.stage === RECON_TRACKING) return OBJECTIVE_RECON_EN.tracking(Math.floor(r.trackedS), Math.ceil(r.trackLeftS), radio);
  return OBJECTIVE_RECON_EN.look(r.identifyJa, radio);
}

/** Result の 1 行目（reconReportLineJa の英語） */
export function reconReportLineEn(r: ReconResult): string {
  const seen = Number.isNaN(r.seenAtS) ? '' : RECON_RESULT_EN.seen(r.identifyJa, Math.round(r.seenAtS));
  if (r.stage === RECON_SENT) return RECON_RESULT_EN.sent(Math.round(r.sentAtS), seen);
  if (r.stage === RECON_RELAYED) return RECON_RESULT_EN.relayed(r.relayJa, Math.round(r.relayedAtS), seen);
  if (r.stage === RECON_PENDING) return RECON_RESULT_EN.pending(seen);
  if (r.stage === RECON_TRACKING) return RECON_RESULT_EN.tracking(Math.floor(r.trackedS), seen);
  return RECON_RESULT_EN.none(r.identifyJa);
}

/** Result の 2 行目（reconFleetLineJa の英語。尾は行の幅に収まらなければ落とす） */
export function reconFleetLineEn(r: ReconResult): string {
  const bb = RECON_RESULT_EN.bb(r.bbHits, r.detonations, r.bbSunk - r.detonations, r.bbSunk);
  const head = RECON_RESULT_EN.head(r.total, bb, RECON_RESULT_EN.ca(r.caHits, r.caSunk > 0), RECON_RESULT_EN.dd(r.ddHits, r.ddSunk), r.gone);
  return jaWidthPx(head + RECON_RESULT_EN.kpiTail, RECON_RESULT_PX) > RECON_RESULT_MAX_PX ? head : head + RECON_RESULT_EN.kpiTail;
}
