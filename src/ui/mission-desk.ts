// 任務の 2 行目の文（ui/mission-line が覚え書きに組む）→ 命令の板と上の 1 行（v0.13.20。分け方は ui/line-desk・板の出方は ui/plate-life・矢印は ui/turn-cue）。「今まさに危ない」はテレメトリの段から決める（文は読まない）。
// 自艇が沈んだ後は「沈没」だけ・出だしに何も言う事の無い任務（沈めて帰る us_02・jp_06）は、達成の条件（Briefing の「成功」の頭の 1 文）を 6 秒。
// §7: 文・色・モード・危なさ・帰投の印の有無のどれかが変わった時だけ切り直す（毎フレームは比べるだけ）。
import { HOME_COLOR_TEXT, HUD_COLOR_WARN } from '../config/hud-text-config';
import { HUD_COLOR_KPI } from '../config/result-text-config';
import { AS_T_FALLING, AS_T_RUN } from '../core/air-strike';
import type { BoatTelemetry } from '../core/boat-telemetry';
import { TURN_NONE, type HudView } from '../core/hud-view';
import { SP_RUN } from '../core/seaplane';
import { SUNK_EN } from '../i18n/en/hud-orders';
import { pick } from '../i18n/lang';
import { evacInShelterPhase, evacIsNews } from './evac-lines';
import { planeOrders } from './hud-view-mission';
import { INK_LINE_GOOD, INK_LINE_OWN, INK_LINE_PLAIN, INK_LINE_WARN, createDeskOut, deskOf, type DeskOut } from './line-desk';
import { LINE_EVENT, LINE_GUIDE, LINE_INFO, LINE_NONE, LINE_ORDER, TONE_BAD, TONE_PLAIN, TONE_SLOW } from './line-level';
import { limitKtOf, lineShape, wantsTurn } from './line-split';
import type { LineBuffer } from './line-buffer';
import { MISSION_BATTERY, MISSION_EVAC, MISSION_NORMAL, MISSION_PATROL_ATTACK, MISSION_PLANE, MISSION_PLANE_ATTACK, MISSION_RESCUE_EVENT, MISSION_STRIKE } from './mission-mode';
import { PlateLife, type PlateWant } from './plate-life';
import { TurnCue } from './turn-cue';

const BOMB = /爆弾投下|Bomb away/;
const MINE = /^(機雷！|Mine!)/;
/** 壕や陰へ入る途中・レールの上では、転舵は隠れるのをやめる事＝文から外す */
const TURN_TAIL = /([！!]) .*(?:転舵！|turn!)/i;
/** 成功の文の頭の 1 文・ハードだけの注・守る速さの読み方（どれも読むだけ） */
const SENTENCE = /。|\. /;
const HARD_NOTE = /\s?[（(][^（()）]*(?:ハード|Hard)[^（()）]*[）)]/;
const SHOAL_ACT = /浅瀬|Shoal/;
const CRUISE_ACT = /巡航以下|cruise or less/;
/** 自艇が沈んだ（決着の画面までの約 2 秒） */
export const SUNK_JA = '沈没';
/** 出だしの 1 行を出しておく秒（消えるのは ui/info-line の 6 秒） */
const OPENING_S = 6.4;
/** 帰投の印が出た・消えたを、この秒続いてから文に効かせる（距離が点いたり消えたりしない） */
const BADGE_HOLD_S = 0.5;
/** 上の 1 行が言う事を無くしてから引っ込めるまでの秒（板と行の間を 1 つの知らせが細かく行き来しても、行が瞬かない。赤い板が出たらすぐ譲る） */
const LINE_HOLD_S = 0.4;
/** 赤い板が引っ込んでから、いつもの案内（ふつうの色の行）を戻すまでの秒（続けて落ちてくる爆弾の合間に、読めない長さで点かない） */
const GUIDE_REST_S = 1.5;

/** そのモードの赤い行が、今まさに落ちてくる・進路に入られた・照らされている時か（機の「減速！」は、近くて、どの艦にも見つかっていない時） */
export function dangerNow(mode: number, t: BoatTelemetry, text: string): boolean {
  switch (mode) {
    case MISSION_STRIKE: return t.dawn.threat === AS_T_FALLING || t.dawn.threat === AS_T_RUN;
    case MISSION_PATROL_ATTACK: return t.patrol.threat === AS_T_FALLING || t.patrol.threat === AS_T_RUN;
    case MISSION_PLANE_ATTACK: return t.planeBombAir || t.planePhase === SP_RUN || (t.planeFlareOn && !t.destroyerSunk);
    case MISSION_PLANE: return planeOrders(t);
    case MISSION_BATTERY: return t.batteryAlerted;
    case MISSION_EVAC: return BOMB.test(text) && !evacInShelterPhase(t.evac.phase);
    case MISSION_RESCUE_EVENT: return MINE.test(text);
    default: return false;
  }
}
/** Briefing の「成功」の文 → 出だしの 1 行（頭の 1 文だけ。ハードの注はノーマルでは落とす） */
export function openingOf(success: string, hard: boolean): string {
  const s = success.split(SENTENCE)[0]!;
  return hard ? s : s.replace(HARD_NOTE, '');
}

export class MissionDesk {
  readonly out: DeskOut = createDeskOut();
  private readonly cue = new TurnCue();
  private readonly life = new PlateLife();
  private readonly want: PlateWant = { act: '', why: '', red: false, holdS: Infinity, shape: '', kt: NaN };
  private raw = '';
  private color = '';
  private mode = -1;
  private danger = false;
  private stay = false;
  /** 板の「する事」が曲がれ（浅瀬の減速の板の間は、文のほかの所に転舵の語があっても矢印を出さない） */
  private steer = false;
  /** 縁の帰投の印が本当に出ている（scenes/hud-scene が毎フレーム書く）と、文に効かせている方・変わってからの秒 */
  homeShown = true;
  private badge = true;
  private badgeS = 0;
  /** 出だしの 1 行（言う事の無い任務だけ）と残りの秒 */
  opening = '';
  private openS = OPENING_S;
  /** 上の 1 行に言う事が無くなってからの秒 */
  private goneS = LINE_HOLD_S;
  /** 赤い板が引っ込んでからの秒（出ている間は 0） */
  private afterRedS = GUIDE_REST_S;
  /** 大発を 1 度でも見た（狩り場の手引きを消してよい） */
  private sawBarge = false;
  private sunk = false;
  line = '';
  kind = LINE_NONE;
  tone = TONE_PLAIN;

  constructor(private readonly buffer: LineBuffer) {}

  /** 今 板に出す文（琥珀の「減速」は数秒で、できた「転舵」は半秒で上の 1 行へ移る）・赤い板か・できた後の静かな姿か */
  get act(): string { return this.life.act; }
  get why(): string { return this.life.why; }
  get red(): boolean { return this.life.red; }
  get calm(): boolean { return this.life.calm; }
  /** 爆弾が落ちてくる間の赤い板（と「沈没」）: 消えるまで場所を替えない（読んで舵を切る数秒に、艇の反対側へ跳ばない） */
  get steady(): boolean { return this.sunk || (this.life.red && this.cue.falling); }
  /** 上の 1 行を消さない・薄くしない */
  get lineStay(): boolean { return this.out.stay; }
  get bright(): boolean { return this.out.bright; }

  private read(mode: number, danger: boolean, t: BoatTelemetry, v: HudView): void {
    const { buffer: b, out, want } = this;
    this.raw = b.text;
    this.color = b.color;
    this.mode = mode;
    this.danger = danger;
    const ink = b.color === HUD_COLOR_WARN ? INK_LINE_WARN : b.color === HUD_COLOR_KPI ? INK_LINE_GOOD : b.color === HOME_COLOR_TEXT ? INK_LINE_OWN : INK_LINE_PLAIN;
    const text = mode === MISSION_EVAC && !danger && BOMB.test(b.text) ? b.text.replace(TURN_TAIL, '$1') : b.text;
    deskOf({ mode, ink, danger, text, badge: this.badge, stay: this.stay, news: mode === MISSION_EVAC && evacIsNews(t.evac) }, out);
    this.steer = wantsTurn(out.act);
    want.act = out.act;
    want.why = out.why;
    want.red = out.red;
    want.holdS = out.holdS;
    want.shape = lineShape(out.act);
    want.kt = out.red ? NaN : SHOAL_ACT.test(out.act) ? t.shallowSafeKt : CRUISE_ACT.test(out.act) ? v.cruiseKt : limitKtOf(out.act);
  }

  /** 帰投の印の有無を 0.5 秒ならす。変わったら真 */
  private settle(dt: number): boolean {
    this.badgeS = this.homeShown === this.badge ? 0 : this.badgeS + dt;
    if (this.badgeS < BADGE_HOLD_S) return false;
    this.badge = this.homeShown;
    this.badgeS = 0;
    return true;
  }

  /** 毎フレーム（mission-line の refresh の後）。dt は実秒 */
  update(mode: number, t: BoatTelemetry, v: HudView, dt: number): void {
    if (t.hp <= 0 && !t.evac.enabled) return this.sink(v, dt);
    const { buffer: b, out, life, want } = this;
    if (t.enemySighted) this.sawBarge = true;
    const stay = mode === MISSION_NORMAL && t.gunMission && !this.sawBarge;
    const danger = dangerNow(mode, t, b.text);
    const moved = this.settle(dt);
    if (moved || b.text !== this.raw || b.color !== this.color || mode !== this.mode || danger !== this.danger || stay !== this.stay) {
      this.stay = stay;
      this.read(mode, danger, t, v);
    }
    this.cue.write(v, t, this.raw, this.steer ? LINE_ORDER : LINE_NONE, t.rudder);
    life.step(want, this.cue.obeyed, v.overKt, dt);
    if (life.act !== want.act || life.calm) v.turn = TURN_NONE; // 矢印は、その命令が板に出ている間だけ
    // 板が言い終えた命令と、低い速さに譲った命令は、上の 1 行が元の文で言う
    const told = life.moved || life.other;
    this.afterRedS = life.act !== '' && life.red ? 0 : this.afterRedS + dt;
    const rest = !told && this.afterRedS > 0 && this.afterRedS < GUIDE_REST_S && out.tone === TONE_PLAIN && out.kind !== LINE_EVENT;
    const line = told ? out.full : rest ? '' : out.line;
    this.goneS = line === '' ? this.goneS + dt : 0;
    if (line !== '' || (life.act !== '' && life.red) || this.goneS >= LINE_HOLD_S) {
      this.line = line;
      this.kind = told ? LINE_GUIDE : out.kind;
      this.tone = told && out.tone !== TONE_BAD ? TONE_SLOW : out.tone;
    }
    this.open(dt);
  }

  /** 出だし: ほかに言う事が出たら終わり */
  private open(dt: number): void {
    if (this.opening === '') return;
    this.openS -= dt;
    if (this.openS <= 0 || this.line !== '' || this.life.act !== '') {
      this.opening = '';
      return;
    }
    this.line = this.opening;
    this.kind = LINE_INFO;
    this.tone = TONE_PLAIN;
  }

  /** 自艇が沈んだ: 「沈没」の板だけ（ほかの知らせはもう意味が無い） */
  private sink(v: HudView, dt: number): void {
    const { want } = this;
    if (!this.sunk) {
      this.sunk = true;
      want.act = want.shape = pick(SUNK_JA, SUNK_EN);
      want.why = this.line = '';
      want.red = true;
      want.holdS = Infinity;
      want.kt = NaN;
      this.kind = LINE_NONE;
      this.out.stay = this.out.bright = false;
    }
    this.life.step(want, false, NaN, dt);
    v.turn = TURN_NONE;
  }
}
