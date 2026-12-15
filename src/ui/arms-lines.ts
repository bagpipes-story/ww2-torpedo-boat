// 兵装の文（v0.6.8。spec-v068 §4.5〜§4.7）: 右の兵装の上の 1 行（ui/weapon-cue）の文と色。番号は core/arms-cue（世界の systems/arms-step が書く出来事・状態と、HUD だけの EV_TORP_EMPTY）。
// DOM 無し（色は hud-text-config と arms-config。tests が node で読む）。どの文も 22 px で 264 px 以内（tests/arms-lines）。
// 出来事: 狙う艦の無い魚雷（艦なし。大発の下・PT の下は文を出さない）・撃墜（空襲の機は「残り N 機」＝この波の生きている機）・0 本で魚雷を押した。状態（機銃を押している間）: 射界外・射程に敵なし・煙幕・弾倉交換（対空は文を出さない）。
// v0.6.10 S0（v0.6.9 実機 2 回目。ユーザー「魚雷を撃つとかならず「PTの下を抜けた」とでるのをやめてください。PTがいてもいなくても表示されます。（大発も同じ）」「航空機への射撃時の「ほとんど当たらない」もいらないです」）:
// 大発の下・PT の下の出来事と対空の状態は黙る番号（armsCueSilent）。v0.9.1 IP2: 艦を撃っている状態（ST_SHIP。前の「艦に効かず閃光で見つかる」）も黙る（ユーザーが 2026-12-01 に取り除いた。閃光で見つかる規則は今のまま）。世界（core/arms-cue・systems/arms-step）は今までどおり番号を書き、HUD が出さないだけ。Result の魚雷の行き先も「（狙う艦なし）」だけ。
// S5: Briefing の「条件」のもう一つの兵装の一言（armsBriefingJa。WorldSetup だけから）と Result の 1 行（armsResultLineJa。使った夜だけ）。
import { ARMS_CUE_DOWN_MS, ARMS_CUE_TORP_MS, CUE_DOWN_COLOR } from '../config/arms-config';
import { HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/hud-text-config';
import {
  CUE_NONE,
  EV_DOWN_EVAC,
  EV_DOWN_SEAPLANE,
  EV_DOWN_SORTIE,
  EV_DOWN_STRIKE,
  EV_TORP_BARGE,
  EV_TORP_EMPTY,
  EV_TORP_NOSHIP,
  EV_TORP_PT,
  ST_AA,
  ST_ARC,
  ST_NONE,
  ST_RELOAD,
  ST_SHIP,
  ST_SMOKE,
  type ArmsTelemetry,
  type BlindKind,
} from '../core/arms-cue';
import type { ArmsResult } from './result-types';
import { ARMS_BARGE_EN, ARMS_SHIP_EN, ARMS_TRANSPORT_EN } from '../i18n/en/briefing';
import { CUE_EN, cuePlaneDownEn, cueReloadEn } from '../i18n/en/hud';
import { SEP } from '../i18n/en/format';
import { ARMS_RESULT_EN } from '../i18n/en/result';

/** 1 行の文と色（毎回作らない: 呼ぶ側は番号・数が変わったときだけ呼ぶ） */
export interface ArmsCueLine {
  text: string;
  color: string;
}

/** 文の番号と数 → 文と色。知らない番号（CUE_NONE を含む）は空の文 */
export function armsCueJa(code: number, n: number): ArmsCueLine {
  switch (code) {
    case EV_TORP_NOSHIP:
      return { text: '狙う艦がいない', color: HUD_COLOR_STRONG };
    case EV_DOWN_STRIKE:
    case EV_DOWN_EVAC: // 港の空襲の編隊（v0.6.11 S4。n はその編隊の残り）
      return { text: `敵機 撃墜！ 残り ${n} 機`, color: CUE_DOWN_COLOR };
    case EV_DOWN_SEAPLANE:
      return { text: '水上機 撃墜！', color: CUE_DOWN_COLOR };
    case EV_DOWN_SORTIE:
      return { text: '哨戒機 撃墜！', color: CUE_DOWN_COLOR };
    case EV_TORP_EMPTY:
      return { text: '魚雷は撃ち尽くした', color: HUD_COLOR_STRONG };
    case ST_ARC:
      return { text: '射界外 ・ 舷側に向けよ', color: HUD_COLOR_STRONG };
    case ST_NONE:
      return { text: '射程に敵なし', color: HUD_COLOR_STRONG };
    case ST_SMOKE:
      return { text: '煙幕で見えない', color: HUD_COLOR_STRONG };
    case ST_RELOAD:
      return { text: `弾倉交換 ・ あと ${n} 秒`, color: HUD_COLOR_STRONG };
    default:
      return { text: '', color: HUD_COLOR_STRONG };
  }
}

/** armsCueJa の英語（v0.11.0 S3a。同じ番号・同じ色。22 px で幅 264 px の帯に収まる長さ＝tests/i18n-hud） */
export function armsCueEn(code: number, n: number): ArmsCueLine {
  switch (code) {
    case EV_TORP_NOSHIP:
      return { text: CUE_EN.noShip, color: HUD_COLOR_STRONG };
    case EV_DOWN_STRIKE:
    case EV_DOWN_EVAC:
      return { text: cuePlaneDownEn(n), color: CUE_DOWN_COLOR };
    case EV_DOWN_SEAPLANE:
      return { text: CUE_EN.floatplaneDown, color: CUE_DOWN_COLOR };
    case EV_DOWN_SORTIE:
      return { text: CUE_EN.patrolDown, color: CUE_DOWN_COLOR };
    case EV_TORP_EMPTY:
      return { text: CUE_EN.noTorpedoes, color: HUD_COLOR_STRONG };
    case ST_ARC:
      return { text: CUE_EN.arc, color: HUD_COLOR_STRONG };
    case ST_NONE:
      return { text: CUE_EN.noTarget, color: HUD_COLOR_STRONG };
    case ST_SMOKE:
      return { text: CUE_EN.smoke, color: HUD_COLOR_STRONG };
    case ST_RELOAD:
      return { text: cueReloadEn(n), color: HUD_COLOR_STRONG };
    default:
      return { text: '', color: HUD_COLOR_STRONG };
  }
}

/** 黙る番号（v0.6.10 S0）: 大発の下・PT の下を抜けた魚雷の出来事と、対空の状態。ArmsCuePicker が選ばない（ほかの状態・出来事を隠さない） */
export function armsCueSilent(code: number): boolean {
  return code === EV_TORP_BARGE || code === EV_TORP_PT || code === ST_AA || code === ST_SHIP; // 艦を撃っている（v0.9.1 IP2。前は「艦に効かず閃光で見つかる」＝レビュー ux-flash-undisclosed の文。ユーザーが 2026-12-01 に「不要です。無くしてください」）
}

/** 出来事の文が魚雷のもの（魚雷のボタンの上に出す。ほかの出来事と状態の文は機銃のボタンの上） */
export function armsCueOverTorpedo(code: number): boolean {
  return code === EV_TORP_BARGE || code === EV_TORP_PT || code === EV_TORP_NOSHIP || code === EV_TORP_EMPTY;
}

/** 出来事の文が撃墜（金色で、出るときに少し大きく飛び出す） */
export function armsCueIsDown(code: number): boolean {
  return code === EV_DOWN_STRIKE || code === EV_DOWN_SEAPLANE || code === EV_DOWN_SORTIE || code === EV_DOWN_EVAC;
}

/** 出来事の文を出すミリ秒（撃墜は長め） */
export function armsCueDurationMs(code: number): number {
  return armsCueIsDown(code) ? ARMS_CUE_DOWN_MS : ARMS_CUE_TORP_MS;
}

/**
 * どの文を出すか（ui/weapon-cue が毎フレーム呼ぶ。Phaser 非依存でテストする。確保しない）: 魚雷を押している間は無し > 出ている出来事 > 状態 > 無し。
 * 世界の出来事は通し番号（evSeq）が変わったときに始め、HUD だけの出来事（EV_TORP_EMPTY）は local で始める。Hud を作ったときの通し番号は出さない
 */
export class ArmsCuePicker {
  /** 選んだ文の番号（CUE_NONE は無し）と数 */
  code = CUE_NONE;
  n = 0;
  /** 撃墜の出来事を始めた（見せる側が飛び出しに使って false に戻す） */
  popPending = false;
  private lastSeq: number;
  private evCode = CUE_NONE;
  private evN = 0;
  private evUntilMs = -Infinity;

  constructor(startSeq: number) {
    this.lastSeq = startSeq;
  }

  /** HUD だけの出来事を今から出す */
  local(code: number, nowMs: number): void {
    this.start(code, 0, nowMs);
  }

  pick(a: Readonly<Pick<ArmsTelemetry, 'evCode' | 'evN' | 'evSeq' | 'stCode' | 'stN'>>, nowMs: number, torpedoHeld: boolean): void {
    if (a.evSeq !== this.lastSeq) {
      this.lastSeq = a.evSeq;
      if (a.evCode !== CUE_NONE && !armsCueSilent(a.evCode)) this.start(a.evCode, a.evN, nowMs);
    }
    let code = CUE_NONE;
    let n = 0;
    if (!torpedoHeld) {
      if (nowMs < this.evUntilMs) {
        code = this.evCode;
        n = this.evN;
      } else if (a.stCode !== CUE_NONE && !armsCueSilent(a.stCode)) {
        code = a.stCode;
        n = a.stN;
      }
    }
    this.code = code;
    this.n = n;
  }

  private start(code: number, n: number, nowMs: number): void {
    this.evCode = code;
    this.evN = n;
    this.evUntilMs = nowMs + armsCueDurationMs(code);
    if (armsCueIsDown(code)) this.popPending = true;
  }
}

// ---------- Briefing の「条件」（S5。spec-v068 §4.6） ----------

/** 魚雷が主兵装で艦の任務（us_01・us_02・jp_06）の、もう一つの兵装（機銃）の一言。半角スペースを入れない（Phaser は半角スペースでだけ折り返す） */
export const ARMS_BRIEFING_SHIP_JA = '機銃は艦に効かない';
/** 大発の任務（us_03。主兵装は砲）の、もう一つの兵装（魚雷 4 本）の一言 */
export const ARMS_BRIEFING_BARGE_JA = '魚雷は大発の下を抜ける';
/** 輸送船のいる艦の任務（us_02・us_06）の一言（v0.9.1 IP1: 40mm・37mm の重い組は撃ち続けて輸送船を沈められる。その任務の艇 Elco 80 は既定で重い組を積む＝tests/transport-gunfire）。ARMS_BRIEFING_SHIP_JA と同じ 9 字＝行の幅は変わらない */
export const ARMS_BRIEFING_TRANSPORT_JA = '機銃は輸送船に効く';

/** armsBriefingJa が読む WorldSetup の部分（ui から systems を引かない構造の型。WorldSetup がそのまま満たす） */
export interface ArmsBriefingSource {
  readonly mainWeapon: string;
  readonly barges: unknown;
  readonly ptBoats: unknown;
  readonly patrolAir?: unknown;
  /** 輸送船（v0.9.1 IP1。無い任務・?debug&notransport は null） */
  readonly transport?: unknown;
}

/**
 * Briefing の「条件」に足すもう一つの兵装の一言（systems/briefing-numbers の secondaryJa）。WorldSetup だけから決める（新しい引数は無い）:
 * 魚雷が主兵装で米PT・夜の哨戒機の無い任務は「機銃は艦に効かない」（輸送船のいる us_02・us_06 は「機銃は輸送船に効く」。v0.9.1 IP1）、大発の任務は「魚雷は大発の下を抜ける」。ほか（jp_01・jp_05 は武器の句が既に
 * 「魚雷はPTの下を抜ける」、jp_02 は武器の句が「機銃は機にまず当たらない」）は ''（鍵ごと省く）
 */
export function armsBriefingJa(s: ArmsBriefingSource): string {
  if (s.mainWeapon === 'torpedo' && !s.ptBoats && !s.patrolAir) return s.transport ? ARMS_BRIEFING_TRANSPORT_JA : ARMS_BRIEFING_SHIP_JA;
  if (s.barges) return ARMS_BRIEFING_BARGE_JA;
  return '';
}

/** armsBriefingJa の英語（v0.11.0 S2。同じ分かれ方） */
export function armsBriefingEn(s: ArmsBriefingSource): string {
  if (s.mainWeapon === 'torpedo' && !s.ptBoats && !s.patrolAir) return s.transport ? ARMS_TRANSPORT_EN : ARMS_SHIP_EN;
  if (s.barges) return ARMS_BARGE_EN;
  return '';
}

// ---------- Result の 1 行（S5。spec-v068 §4.7） ----------

/** 狙う艦の無い魚雷の行き先（Result の「魚雷 N 本（…）」）。v0.6.10 S0: 大発の下・PT の下は言わない（''）、艦の無い任務だけ「狙う艦なし」 */
export function blindKindJa(kind: BlindKind): string {
  return kind === 'noship' ? '狙う艦なし' : '';
}

/** 撃墜の内訳（水上機だけ・哨戒機だけならその名、混ざれば「うち …」。空襲の機だけなら無し。jp_02 は夜の出撃と夜明けの空襲が 1 夜に混ざる＝レビュー F10） */
function downsSuffixJa(a: ArmsResult): string {
  if (a.downsSeaplane > 0) return a.downsSeaplane === a.downs ? '（水上機）' : `（うち水上機 ${a.downsSeaplane}）`;
  if (a.downsSortie > 0) return a.downsSortie === a.downs ? '（哨戒機）' : `（うち哨戒機 ${a.downsSortie}）`;
  return '';
}

/**
 * Result の兵装の 1 行（使った夜だけ。ui/result-body が本文のどの枝の後ろにも足す）。数が 0 の部分は出さず、この順で「 ・ 」でつなぐ:
 * 「機銃 艦へ N 発（命中 N・効かない）」「対空 N 発 撃墜 N 機（…）」「魚雷 N 本」（艦の無い任務は「魚雷 N 本（狙う艦なし）」。v0.6.10 S0）。20 px で W 1280 の 1,232 px に収まる（最長の例 1,041 px）
 */
export function armsResultLineJa(a: ArmsResult): string {
  const parts: string[] = [];
  const tg = a.transportGunHits ?? 0; // 輸送船に 40mm・37mm が当たった夜（v0.9.1 IP1）は「効かない」の代わりに輸送船への命中と砲での撃沈
  if (a.shipRounds > 0) parts.push(tg > 0 ? `機銃 艦へ ${a.shipRounds} 発（命中 ${a.shipHits}・輸送船に ${tg}${a.transportGunSunk ? '・砲で撃沈' : ''}）` : `機銃 艦へ ${a.shipRounds} 発（命中 ${a.shipHits}・効かない）`);
  if (a.aaRounds > 0) parts.push(`対空 ${a.aaRounds} 発 撃墜 ${a.downs} 機${downsSuffixJa(a)}`);
  if (a.blindTorpedoes > 0) {
    const k = blindKindJa(a.blindKind);
    parts.push(k === '' ? `魚雷 ${a.blindTorpedoes} 本` : `魚雷 ${a.blindTorpedoes} 本（${k}）`);
  }
  return parts.join(' ・ ');
}

/** 撃墜の内訳（downsSuffixJa の英語） */
function downsSuffixEn(a: ArmsResult): string {
  if (a.downsSeaplane > 0) return a.downsSeaplane === a.downs ? ARMS_RESULT_EN.allSeaplanes(a.downs) : ARMS_RESULT_EN.someSeaplanes(a.downsSeaplane);
  if (a.downsSortie > 0) return a.downsSortie === a.downs ? ARMS_RESULT_EN.allPatrol(a.downs) : ARMS_RESULT_EN.somePatrol(a.downsSortie);
  return '';
}

/** Result の兵装の 1 行（armsResultLineJa の英語。v0.11.0 S3b。同じ分かれ・同じ順・0 の部分は出さない） */
export function armsResultLineEn(a: ArmsResult): string {
  const parts: string[] = [];
  const tg = a.transportGunHits ?? 0;
  if (a.shipRounds > 0) parts.push(tg > 0 ? ARMS_RESULT_EN.shipTransport(a.shipRounds, a.shipHits, tg, a.transportGunSunk === true) : ARMS_RESULT_EN.ship(a.shipRounds, a.shipHits));
  if (a.aaRounds > 0) parts.push(ARMS_RESULT_EN.aa(a.aaRounds, a.downs, downsSuffixEn(a)));
  if (a.blindTorpedoes > 0) parts.push(ARMS_RESULT_EN.torpedoes(a.blindTorpedoes, a.blindKind === 'noship'));
  return parts.join(SEP);
}
