// 空襲下の退避（jp_03）の HUD の文の英語（v0.11.0 S4b）: 2 行目（evacLine）・予告の行（evacAnnounceJa）・予告の帯（evacBannerLines）・3 行目（evacStatusLine）・
// 決着の帯（evacSettleBannerLines）。日本語の ui/evac-lines・ui/evac-announce と同じ分かれ・同じ色・同じキー（モードとキーは日本語の関数のまま）で、句は i18n/en/evac。
// 呼ぶ側（ui/special-line・ui/boat-hud・ui/dawn-banner・ui/dawn-lines-en）が isEn() ? 英語 : 日本語。長い行は日本語と同じく隠れ場所の名を短くし、それでも 840 px を超える行は
// 2 行目の縮め（lineFitScale）が受ける。Phaser も DOM を読む config も使わない。
import { EVAC_DIST_STEP_M } from '../config/evac-config';
import { HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import { G_HIDDEN, G_UNDERWAY, SW_WAIT_NEUTRAL } from '../core/evac-data';
import { EVA_REPASS, EVE_FOUND, EVE_SINK, EVS_GONE, EVS_LEADER, EVS_SEAT, EVS_SEAT_END, type EvacTelemetry } from '../core/evac-telemetry';
import { EVAC_ANNOUNCE_EN, EVAC_BANNER_EN, EVAC_LINE_EN, EVAC_STATUS_EN, evacFromEn, evacGroupNameEn, evacGroupShortEn, evacShelterNameEn, evacShelterShortEn } from '../i18n/en/evac';
import {
  EVL_ANNOUNCE, EVL_DOWN, EVL_ENTERING, EVL_FALL, EVL_FIRE, EVL_FOUND, EVL_FULL, EVL_GUN, EVL_HAULING, EVL_HIDDEN, EVL_LOST, EVL_NO_ENTRY, EVL_NO_SHELTER, EVL_OUTSIDE, EVL_SETTLE, EVL_SINK,
  EVL_TAKEN, EVL_WAIT, evacLineMode,
} from './evac-lines';
import { evacAnnounceForm } from './evac-announce';
import { EVAC_LINE_MAX_PX, EVAC_LINE_PX, jaWidthPx, mssJa } from './evac-text';
import type { HudLine } from './hud-lines';

const groupEn = (e: EvacTelemetry, gi: number): string => evacGroupNameEn(e.groupLabels[gi] ?? '');
const groupShortEn = (e: EvacTelemetry, gi: number): string => evacGroupShortEn(e.groupLabels[gi] ?? '');
const placeJaOf = (e: EvacTelemetry, s: number): string => e.shelterLabels[s] ?? '';
const distM = (mm: number): number => Math.ceil(mm / EVAC_DIST_STEP_M) * EVAC_DIST_STEP_M;

/** 長い方が 840 px に収まればそれ、収まらなければ隠れ場所の名を短くした方（日本語の fit と同じ役） */
function fit(make: (place: string) => string, placeJa: string): string {
  const full = make(evacShelterNameEn(placeJa));
  return jaWidthPx(full, EVAC_LINE_PX) <= EVAC_LINE_MAX_PX ? full : make(evacShelterShortEn(placeJa));
}

const takenGone = (e: EvacTelemetry): boolean => e.event === EVE_SINK && e.eventSub === EVS_GONE && e.eventGroup !== e.control;

/** 機の数（予告の行。日本語の planesJa と同じ分かれ） */
function planesEn(e: EvacTelemetry): string {
  if (e.annKind !== EVA_REPASS) return EVAC_ANNOUNCE_EN.planesWave(e.annPlanes, e.annFlights);
  const n = e.annCount;
  if (n === 0) return EVAC_ANNOUNCE_EN.planesOne(e.annPlanes);
  let lo = e.annTargetPlanes[0]!;
  let hi = lo;
  for (let i = 1; i < n; i++) {
    lo = Math.min(lo, e.annTargetPlanes[i]!);
    hi = Math.max(hi, e.annTargetPlanes[i]!);
  }
  if (n === 1) return EVAC_ANNOUNCE_EN.planesOne(lo);
  return lo === hi ? EVAC_ANNOUNCE_EN.planesSame(lo, n) : EVAC_ANNOUNCE_EN.planesRange(lo, hi, n);
}

/** 予告の行（evacAnnounceJa の英語。形＝方角と「is hidden」を落とすかは日本語の決め evacAnnounceForm と同じ＝同じ尾が出る。英語が長くても 2 行目の縮めが受ける） */
export function evacAnnounceEn(e: EvacTelemetry): string {
  const repass = e.annKind === EVA_REPASS;
  const head = EVAC_ANNOUNCE_EN.head(e.annWave + 1, planesEn(e), repass);
  let aim = '';
  let lost = '';
  for (let i = 0; i < e.annCount; i++) {
    const gi = e.annTargets[i]!;
    if ((e.annLost & (1 << i)) !== 0) lost += `${lost ? EVAC_ANNOUNCE_EN.join : ''}${groupShortEn(e, gi)}`;
    else aim += `${aim ? EVAC_ANNOUNCE_EN.join : ''}${groupShortEn(e, gi)}${gi === e.control ? EVAC_ANNOUNCE_EN.you : ''}`;
  }
  const aimT = aim ? EVAC_ANNOUNCE_EN.aim(aim) : lost ? '' : EVAC_ANNOUNCE_EN.none;
  const lostT = lost ? EVAC_ANNOUNCE_EN.lost(lost) : '';
  const hidT = e.phase === G_HIDDEN && !lost ? EVAC_ANNOUNCE_EN.hidden(groupShortEn(e, e.control)) : '';
  const noneT = !repass && e.annNoTarget > 0 && e.annCount > 0 ? EVAC_ANNOUNCE_EN.noTarget(e.annNoTarget) : '';
  const f = evacAnnounceForm(e);
  if (f === 0) return `${head}${EVAC_ANNOUNCE_EN.from(evacFromEn(e.fromJa))}${aimT}${lostT}${hidT}${noneT}`;
  return f === 1 ? `${head}${aimT}${lostT}${hidT}${noneT}` : `${head}${aimT}${lostT}${noneT}`;
}

/** 予告の中央の帯（evacBannerLines の英語） */
export function evacBannerLinesEn(e: EvacTelemetry): readonly string[] {
  return [e.annKind === EVA_REPASS ? EVAC_ANNOUNCE_EN.bannerRepass(e.annWave + 1) : EVAC_ANNOUNCE_EN.bannerWave(e.annWave + 1, e.annPlanes, e.annFlights)];
}

/** 沈没の行（sinkJa の英語） */
function sinkEn(e: EvacTelemetry): string {
  const g = groupEn(e, e.eventGroup);
  const n = e.eventN;
  if (e.eventSub === EVS_SEAT_END) return n === 0 ? EVAC_LINE_EN.sinkAll(e.total) : EVAC_LINE_EN.sinkNoSeat(n);
  if (e.eventSub === EVS_GONE) return EVAC_LINE_EN.sinkGone(g, n, e.eventTargeted);
  if (e.eventSub === EVS_SEAT) return EVAC_LINE_EN.sinkSeat(n, e.eventTargeted);
  if (e.eventSub === EVS_LEADER) return EVAC_LINE_EN.sinkLeader(g, n, e.eventTargeted);
  return EVAC_LINE_EN.sinkWing(g, n);
}

/** 2 行目の文と色（evacLine の英語。モードとキーは日本語の evacLineMode・evacLineKey のまま） */
export function evacLineEn(e: EvacTelemetry): HudLine {
  const g = groupEn(e, e.control);
  const warn = (text: string): HudLine => ({ text, color: HUD_COLOR_WARN });
  const strong = (text: string): HudLine => ({ text, color: HUD_COLOR_STRONG });
  const held = e.latch === SW_WAIT_NEUTRAL;
  switch (evacLineMode(e)) {
    case EVL_FALL:
      return warn(EVAC_LINE_EN.fall(held));
    case EVL_ANNOUNCE:
      return warn(evacAnnounceEn(e));
    case EVL_SETTLE:
      return strong(e.early ? EVAC_LINE_EN.settleEarly(e.eventN) : EVAC_LINE_EN.settle(e.eventN));
    case EVL_LOST:
      return strong(EVAC_LINE_EN.lost(groupEn(e, e.eventGroup), e.eventSub));
    case EVL_SINK:
      return warn(sinkEn(e));
    case EVL_DOWN:
      return strong(EVAC_LINE_EN.down(groupEn(e, e.eventGroup), e.eventN));
    case EVL_OUTSIDE: {
      const head = EVAC_LINE_EN.outside(g, e.dawnPlanes);
      return warn(e.near >= 0 ? fit((p) => EVAC_LINE_EN.outsideNear(head, p, distM(e.nearEdgeM)), placeJaOf(e, e.near)) : head);
    }
    case EVL_TAKEN: {
      const gone = takenGone(e) ? groupEn(e, e.eventGroup) : '';
      const text = EVAC_LINE_EN.taken(gone, g, e.phase === G_UNDERWAY && gone === '', held);
      return held ? warn(text) : strong(text);
    }
    case EVL_NO_ENTRY:
      return warn(fit((p) => EVAC_LINE_EN.noEntry(p), placeJaOf(e, e.hintShelter)));
    case EVL_FOUND: {
      const ev = e.event === EVE_FOUND;
      return warn(fit((p) => EVAC_LINE_EN.found(p, groupEn(e, ev ? e.eventGroup : e.control)), placeJaOf(e, ev ? e.eventShelter : e.shelter)));
    }
    case EVL_FULL:
      return warn(fit((p) => EVAC_LINE_EN.full(p, e.hintFree, g, e.afloat), placeJaOf(e, e.hintShelter)));
    case EVL_HAULING: {
      const n = `${Math.min(e.afloat, e.upCount + (e.hauling ? 1 : 0))}/${e.afloat}`;
      const pct = e.haulPct >= 0 ? EVAC_LINE_EN.haulPct(e.haulPct) : '';
      const place = placeJaOf(e, e.shelter);
      for (const stop of [true, false]) {
        const text = fit((p) => EVAC_LINE_EN.hauling(p, n, pct, stop), place);
        if (jaWidthPx(text, EVAC_LINE_PX) <= EVAC_LINE_MAX_PX) return strong(text);
      }
      return strong(fit((p) => EVAC_LINE_EN.hauling(p, n, '', true), place));
    }
    case EVL_ENTERING:
      return strong(fit((p) => EVAC_LINE_EN.entering(g, p), placeJaOf(e, e.shelter)));
    case EVL_HIDDEN:
      return strong(fit((p) => EVAC_LINE_EN.hidden(groupEn(e, e.eventGroup), p), placeJaOf(e, e.eventShelter)));
    case EVL_FIRE:
      return warn(EVAC_LINE_EN.fire(groupEn(e, e.fireGroup)));
    case EVL_GUN:
      return strong(EVAC_LINE_EN.gun(e.eventN));
    case EVL_WAIT:
      if (e.coverHold > 0) return strong(EVAC_LINE_EN.coverHold(e.coverHold));
      return strong(fit((p) => EVAC_LINE_EN.wait(g, p, held), placeJaOf(e, e.shelter)));
    case EVL_NO_SHELTER:
      return warn(EVAC_LINE_EN.noShelter);
    default:
      return strong(fit((p) => EVAC_LINE_EN.normal(g, p, e.nearFree, distM(e.nearEdgeM)), placeJaOf(e, e.near)));
  }
}

/** 3 行目（evacStatusLine の英語。キーは日本語の evacStatusKey のまま） */
export function evacStatusLineEn(e: EvacTelemetry): string {
  let hp = '';
  for (let i = 0; i < 3; i++) hp += `${i > 0 ? EVAC_STATUS_EN.join : ''}${e.hp[i]! < 0 ? EVAC_STATUS_EN.sunk : Math.ceil(e.hp[i]!)}`;
  const next = e.settled ? EVAC_STATUS_EN.settled : Number.isNaN(e.nextWaveS) ? EVAC_STATUS_EN.noWave : EVAC_STATUS_EN.next(mssJa(e.nextWaveS));
  return EVAC_STATUS_EN.line(groupEn(e, e.control), hp, next);
}

/** 決着（240 秒）の中央の帯（evacSettleBannerLines の英語）。strike は英語の空襲の説明（来ない夜は ''） */
export function evacSettleBannerLinesEn(e: EvacTelemetry, strike: string): readonly string[] {
  if (e.early) return [EVAC_BANNER_EN.earlyHead, EVAC_BANNER_EN.final(e.survivors, e.total, e.quota)];
  if (!strike) return [EVAC_BANNER_EN.head, EVAC_BANNER_EN.final(e.survivors, e.total, e.quota)];
  return [EVAC_BANNER_EN.head, EVAC_BANNER_EN.open(e.survivors, e.total, e.quota), EVAC_BANNER_EN.strike(strike)];
}
