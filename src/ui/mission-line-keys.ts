// 上中央の 2 行目のキャッシュのキーのうち、米PT・輸送隊・機関・水上機の 4 つ（v0.6.9 S0 で ui/mission-line の refresh から移した。式と順は v0.6.8 のまま）。
// 純粋な関数（Phaser・DOM を読まない）: そのフレームのモード・旗と、前回の米PT のキー・pt-line-clock の 2 つの値（merge・convoyEvent）から、
// mission-line が 1 個だけ持つ入れ物に書く（§7: 毎フレーム確保しない）。mission-line はモードを決めて pt-line-clock の shown を呼んだ後に呼ぶ（v0.6.8 と同じ時点）。
// tests/mission-line-keys が v0.6.8（main 2ad122b）の mission-line.ts:130-138 の写しと、既存のテレメトリの材料のすべてで比べる。
// v0.6.9 S6a: 揚陸（jp_04）の 2 つのキー（ui/landing-lines の landingKey・landingEventKey）を cKey の隣に足した。揚陸の無い任務はどちらも 0（上の 8 つの値は変わらない）。
// v0.6.11 S5: 空襲下の退避（jp_03）のモード 38 の行のキー（ui/evac-lines の evacLineKey）は lKey の欄で渡す（揚陸と同時に無い。mission-line は差し引き 0 行。ほかの任務の lKey は今のまま）。
// v0.8.0 S4: 海峡の夜（us_04）のモード 39・40 の行のキーも lKey の欄で（ui/strait-line-clock の radarKey・bowKey。mission-line は呼び出しの引数を 1 つ足しただけ＝行は増えない）。
// v0.8.2 S4: 報告の任務（us_05）のモード 42（ui/strait-line-clock の recon の key）・43（ui/recon-texts の reconStandingKey）も lKey の欄で（mission-line は 1 字も変えない）。
// v0.8.5 S4: 救助の任務（us_07）のモード 46（ui/strait-line-clock の rescue の key）・47（ui/rescue-texts の rescueStandingKey）も lKey の欄で。
import type { BoatTelemetry } from '../core/boat-motion';
import { convoyKey, convoyWaiting } from './convoy-lines';
import { engineKey, engineTagKey } from './engine-lines';
import { evacLineKey } from './evac-lines';
import { landingEventKey, landingKey, type LandingEventView } from './landing-lines';
import { planeKeyOf, planeModeOf } from './mission-line-air';
import { MISSION_ANCHOR_EVENT, MISSION_BARRAGE_EVENT, MISSION_GUNFIRE_EVENT, MISSION_BOW_ON, MISSION_UNDER_EVENT, MISSION_CALL, MISSION_CONVOY_EVENT, MISSION_ENGINE_EVENT, MISSION_EVAC, MISSION_ENGINE_STATUS, MISSION_LANDING_EVENT, MISSION_PT, MISSION_PT_CONTACT, MISSION_PT_GUN_EVENT, MISSION_PT_PASS, MISSION_RADAR_EVENT, MISSION_RECON, MISSION_RECON_EVENT, MISSION_RESCUE, MISSION_RESCUE_EVENT, MISSION_TDEF_EVENT } from './mission-mode';
import { reconStandingKey } from './recon-texts';
import { rescueStandingKey } from './rescue-texts';
import { ptKey } from './pt-lines';

/** 4 つのキーと、文を選ぶモードの判定（米PT の 5 つ・機関の 3 つ・水上機の 3 つ） */
export interface LineKeys {
  /** 米PT の 5 つ（22〜26）のどれか。距離と方角はこのときだけ ptKey が求める */
  ptMode: boolean;
  pKey: number;
  /** 輸送隊（v0.6.4）。輸送隊の無い任務は 0 */
  cKey: number;
  /** 機関の 3 つ（28〜30。v0.6.5） */
  engineMode: boolean;
  eKey: number;
  /** 赤い線・結果・接触の行の末尾の札（0 なし・1 限界・2 不調） */
  eTag: number;
  /** 水上機の 3 つ（9〜11） */
  planeMode: boolean;
  planeKey: number;
  /** 揚陸（v0.6.9。jp_04）: 平常・呼びかけ・モード 36 の行のキー（landingKey）と、モード 35 の出来事の行のキー（landingEventKey。そのモードのときだけ）。揚陸の無い任務は 0 */
  lKey: number;
  leKey: number;
}

/** mission-line が 1 回だけ作る入れ物 */
export function createLineKeys(): LineKeys {
  return { ptMode: false, pKey: 0, cKey: 0, engineMode: false, eKey: 0, eTag: 0, planeMode: false, planeKey: 0, lKey: 0, leKey: 0 };
}

/**
 * そのフレームの 4 つのキーを out に書いて返す。lastPtKey は前回組み直したときの米PT のキー、merge・convoyEvent・landingEv・strait は pt-line-clock の同じ名の値
 * （landingEv は 2 行目に出す揚陸の出来事の写し。省けばテレメトリの最後の出来事。strait は海峡の夜の時計＝v0.8.0 S4。省けばモード 39・40 のキーは 0）
 */
export function composeLineKeys(
  out: LineKeys, t: BoatTelemetry, mode: number, flags: number, lastPtKey: number, merge: number, convoyEvent: number, landingEv: LandingEventView = t.landing,
  strait: { readonly radarKey: number; readonly bowKey: number; readonly anchor?: { readonly key: number }; readonly recon?: { readonly key: number }; readonly under?: { readonly key: number }; readonly barrage?: { readonly key: number }; readonly rescue?: { readonly key: number }; readonly gunfire?: { readonly key: number }; readonly tdef?: { readonly key: number } } | null = null,
): LineKeys {
  const ptMode = mode >= MISSION_PT_PASS && mode <= MISSION_PT_GUN_EVENT; // 米PT の 5 つ（22〜26）。距離と方角はこのときだけ ptKey が求める
  out.ptMode = ptMode;
  out.pKey = ptMode ? ptKey(t, mode, flags, lastPtKey, merge) : 0;
  // 輸送隊（v0.6.4）: 浜までの刻みは平常の行（米PT が見えていない）と決着の前の呼びかけ（「大発の上陸を待て  浜まで N m」。レビュー ux-1）のときだけ求める。出来事の種類は出来事の行のときだけ
  out.cKey = convoyKey(t.convoy, (mode === MISSION_PT && !t.pt.sighted) || (mode === MISSION_CALL && convoyWaiting(t.convoy)), mode === MISSION_CONVOY_EVENT ? convoyEvent : 0);
  const engineMode = mode >= MISSION_ENGINE_EVENT && mode <= MISSION_ENGINE_STATUS; // 機関の 3 つ（28〜30。v0.6.5）
  out.engineMode = engineMode;
  out.eKey = engineMode ? engineKey(t, mode) : 0;
  out.eTag = mode === MISSION_PT_PASS || mode === MISSION_PT_CONTACT ? engineTagKey(t.engine) : 0; // 札は赤い線・結果・接触の行だけ（13mm の行と平常には付けない）
  const planeMode = planeModeOf(mode); // 水上機の 3 つ（9〜11）。キー（距離は接近中だけ 100 m 刻み）と文は ui/mission-line-air
  out.planeMode = planeMode;
  out.planeKey = planeKeyOf(t, planeMode);
  out.lKey = mode === MISSION_EVAC ? evacLineKey(t.evac) : mode === MISSION_RADAR_EVENT ? (strait ? strait.radarKey : 0) : mode === MISSION_BOW_ON ? (strait ? strait.bowKey : 0) : mode === MISSION_ANCHOR_EVENT ? (strait?.anchor ? strait.anchor.key : 0) : mode === MISSION_RECON_EVENT ? (strait?.recon ? strait.recon.key : 0) : mode === MISSION_UNDER_EVENT ? (strait?.under ? strait.under.key : 0) : mode === MISSION_BARRAGE_EVENT ? (strait?.barrage ? strait.barrage.key : 0) : mode === MISSION_GUNFIRE_EVENT ? (strait?.gunfire ? strait.gunfire.key : 0) : mode === MISSION_TDEF_EVENT ? (strait?.tdef ? strait.tdef.key : 0) : mode === MISSION_RECON ? (t.recon ? reconStandingKey(t.recon) : 0) : mode === MISSION_RESCUE_EVENT ? (strait?.rescue ? strait.rescue.key : 0) : mode === MISSION_RESCUE ? rescueStandingKey(t) : landingKey(t, mode); // 揚陸（v0.6.9）: 揚陸の無い任務は 0。空襲下の退避（v0.6.11 S5）は 38、海峡の夜（v0.8.0 S4）は 39・40、止まった艦の任務（v0.8.1 S4）は 41、報告の任務（v0.8.2 S4）は 42・43 の行のキー
  out.leKey = mode === MISSION_LANDING_EVENT && t.landing.enabled ? landingEventKey(landingEv) : 0;
  return out;
}
