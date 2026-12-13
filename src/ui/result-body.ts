// Result の本文の枝（v0.6.7 S0 で scenes/result-scene から移した。文・字の大きさ・色・後ろの間は v0.6.6 のまま。tests/result-body-neutral が pin）: 大発掃討／米PT／魚雷。
// v0.6.7 S5: 夜の哨戒機（jp_02）の 2 行の枝（ui/patrol-result-lines）。ほかの枝は変えない。
// v0.6.8 S5: 兵装の新しい道（艦への機銃・対空・狙う艦の無い魚雷）を使った夜だけ、どの枝の後ろにも 1 行（ui/arms-lines の armsResultLineJa）。魚雷の枝の「未発射」から狙う艦の無い魚雷を除く。使わなければ今までの行のまま。
// v0.6.9 S7: 停泊して揚陸する輸送船（jp_04）は米PT の枝の頭に 3 行（ui/landing-result。輸送船の結末・PT ごとの雷撃・米PT の魚雷の和）。揚陸の無い任務は今までの行のまま。
// v0.6.10 S7: 卯月のいる夜（LandingResult.ally）はその 3 行の下に卯月の 1 行（ui/ally-result）、米PT の 4 行目（自艇の砲）から卯月の分を引く。卯月の無い夜は前の行のまま。
// v0.6.11 S6: 空襲下の退避（jp_03）は本文の頭に 4 行（ui/evac-result。残存と達成・隠れ場所と隊ごと・編隊・記録）。魚雷の行は出さない。退避の無い任務は今までの行のまま。
// v0.8.0 S4: 海峡の夜（us_04）は魚雷の枝の後ろにレーダーと列の通過の 1 行ずつ（ui/radar-result・strait-result。20 px・KPI の色）。鍵の無い任務は今までの行のまま。v0.8.1 S4: 止まった艦の任務（us_06）の 1 行（ui/anchor-result）。
// v0.8.2 S4: 報告の任務（us_05）の 2 行（ui/recon-result。レーダーの行の後）。v0.8.5 S4: 救助の任務（us_07）は米PT の枝の代わりに 4 行（ui/rescue-result）。
// v0.10.0 S0b Part B: 史実モードで敵の銃撃に壊された魚雷のある夜だけ、魚雷の枝の 1 行目の下に「敵の銃撃で爆発した魚雷 N 本」（ui/torpedo-defense-lines）。1 行目の「発射」はその本数も数える（「未発射」に入れない）。
// 返すのは行の並びだけで、y の足し方・画面の幅への縮め（line() の閉包）は scene に残す。Phaser も DOM を読む config も使わない（tests から型検査ごと読める）。
import { HUD_COLOR_STRONG, HUD_FONT_HEADING_PX, HUD_FONT_STATUS_PX, HUD_FONT_STEP_PX } from '../config/hud-text-config';
import { HUD_COLOR_KPI, RESULT_CAMPAIGN_KPI_JA, RESULT_CUSTOM_KPI_JA, RESULT_HISTORICAL_KPI_JA } from '../config/result-text-config';
import type { BandSummary } from '../core/hit-rate';
import { allyGunShare, allyResultLineJa } from './ally-result';
import { armsResultLineJa } from './arms-lines';
import { anchorResultLineJa, type AnchorResult } from './anchor-result';
import { convoyResultLine } from './convoy-lines';
import { engineResultLine } from './engine-lines';
import { evacResultLines } from './evac-result';
import { gunboatResultLineJa } from './gunboat-lines';
import { landingResultLines } from './landing-result';
import { bargeResultLines } from './hud-lines';
import { patrolBombResultJa, patrolSearchResultJa } from './patrol-result-lines';
import { ptResultLines } from './pt-lines';
import { radarResultLineJa, type RadarResult } from './radar-result';
import { reconFleetLineJa, reconReportLineJa, type ReconResult } from './recon-result';
import { rescueFriendlyLineJa, rescueResultLines } from './rescue-result';
import type { RescueResult } from '../core/rescue-telemetry';
import type { ArmsResult, BargeResult, ConvoyResult, EngineResult, EvacResult, GunboatResult, LandingResult, PatrolResult, PtResult } from './result-types';
import { straitResultLineJa, type StraitResult } from './strait-result';
import { torpedoDefenseResultLineJa } from './torpedo-defense-lines';

/** 本文の 1 行: 文・字の大きさ px・色（undefined なら hudTextStyle の既定の色）・後ろに節の間（RESULT_SECTION_GAP）を足すか（行の間 RESULT_LINE_GAP はいつも） */
export interface ResultBodyLine { text: string; px: number; color: string | undefined; sectionAfter: boolean }

/** 本文が読む Result の材料（scenes/result-scene の MissionResult がそのまま満たす。result-scene は Phaser を import するので構造の型で読む） */
export interface ResultBodySource {
  hunt: BargeResult | null; pt: PtResult | null; convoy: ConvoyResult | null; engine: EngineResult | null; gunboat: GunboatResult | null;
  /** 夜の哨戒機（v0.6.7。jp_02）。無い任務は null（構造の型で読むので鍵が無い材料も null と同じ） */
  patrol?: PatrolResult | null;
  /** 兵装の新しい道（v0.6.8）。使った夜だけ鍵がある（無ければ今までの行のまま） */
  arms?: ArmsResult;
  /** 停泊して揚陸する輸送船と米PT の雷撃（v0.6.9。jp_04）。揚陸の任務だけ鍵がある */
  landing?: LandingResult;
  /** 空襲下の退避（v0.6.11 S6。jp_03）。退避の任務だけ鍵がある */
  evac?: EvacResult;
  /** 海峡の夜（v0.8.0 S4。us_04）のレーダーと列の通過。ある任務だけ鍵がある */
  radar?: RadarResult;
  strait?: StraitResult;
  anchor?: AnchorResult; // 止まった艦の任務（v0.8.1 S4。us_06）
  recon?: ReconResult; // 報告の任務（v0.8.2 S4。us_05）
  rescue?: RescueResult; // 救助の任務（v0.8.5 S4。us_07。米PT の枝の代わりに ui/rescue-result の 4 行）
  torpedoDefense?: { readonly destroyed: number }; // 史実モードの魚雷への射撃で壊された魚雷（v0.10.0 S0b Part B。1 本以上の夜だけ鍵がある）
  detections: number; returned: boolean; objectiveDone: boolean;
  shots: readonly unknown[]; capacity: number; hits: number; duds: number; misses: number; bands: readonly BandSummary[];
  kpi: { readonly byBand: readonly string[]; readonly legend: string } | null;
  sortie: { readonly historical: boolean; readonly custom?: unknown };
}

/** 見出しの下の本文。hardV はハードの違いのある任務のハード（輸送隊の 1 行目にノルマの達成／未達。見出しの「（ハード）」と同じ条件。v0.6.6 レビュー ux:ux-7） */
export function resultBodyLines(r: ResultBodySource, hardV: boolean): ResultBodyLine[] {
  const out = resultMissionBodyLines(r, hardV) ?? resultTorpedoBodyLinesJa(r);
  if (r.arms) out.push({ text: armsResultLineJa(r.arms), px: HUD_FONT_STATUS_PX, color: HUD_COLOR_KPI, sectionAfter: false }); // 兵装の新しい道（v0.6.8）: どの枝の後ろにも。使わなかった夜は無い
  return out;
}

/**
 * 任務の固有の枝（大発掃討・救助・米PT・夜の哨戒機・空襲下の退避）。魚雷の枝の任務は null（v0.11.0 S3b で resultBodyLines から分けた。行は 1 字も変えていない）。
 * 英語の本文（ui/result-body-en）も S4・S5 まで同じ物を出す
 */
export function resultMissionBodyLines(r: ResultBodySource, hardV: boolean): ResultBodyLine[] | null {
  const out: ResultBodyLine[] = [];
  const line = (text: string, px: number, color?: string): void => void out.push({ text, px, color, sectionAfter: false });
  const section = (): void => void (out[out.length - 1]!.sectionAfter = true);
  const h = r.hunt;
  if (h) {
    // 大発掃討（v0.4.2）: 撃破・上陸と、射撃・距離の記録（実機で数値を合わせる根拠）
    line(`大発 撃破 ${h.sunk} / ${h.total}（ノルマ ${h.quota} ・ 上陸 ${h.beached}）`, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
    section();
    for (const l of bargeResultLines(h)) line(l, HUD_FONT_HEADING_PX);
  } else if (r.rescue) {
    // 救助の任務（v0.8.5 S4。us_07）: 生存者の行方（24 px）・機雷と砲台・S ボート・S ボートは想定の注（20 px・KPI の色。data を合わせる根拠＝CLAUDE.md §9）。魚雷の行は出さない（狙う艦が無い）
    const [a, b, c, d] = rescueResultLines(r.rescue, r.pt, r.returned);
    line(a, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
    const fl = rescueFriendlyLineJa(r.rescue); // 味方の艇が拾った（v0.8.5 IP3。0 なら出さない）
    if (fl) line(fl, HUD_FONT_STATUS_PX, HUD_COLOR_STRONG);
    section();
    for (const l of [b, c, d]) line(l, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  } else if (r.pt) {
    // 米PT（v0.6.3）: 航過・かわした・被弾、見つかった距離と見失わせた回数、予告から初弾、13mm の射撃・命中・撃退・撃沈（実機 1 回目。data を合わせる根拠。CLAUDE.md §9）。
    // 味方の大発の輸送隊（v0.6.4。jp_01）はその上に 1 行目「大発 上陸 2/3 ・ 沈没 1（ノルマ 2） ・ 大発の被弾 9 発」（米PT の 1 行目は 20 px に）
    // 揚陸の任務（jp_04）は見つかるのが仕事なので、一度も見つからずに帰っても「抜けた」とほめない（S8 のレビュー game-5。「米PT に一度も見つからなかった」）
    const [a, b, c, d] = ptResultLines(r.pt, r.detections, r.returned && !r.landing, r.convoy !== null, r.gunboat, allyGunShare(r.landing?.ally));
    if (r.convoy) {
      line(convoyResultLine(r.convoy, hardV ? r.objectiveDone : undefined), HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
      if (r.gunboat) line(gunboatResultLineJa(r.gunboat), HUD_FONT_HEADING_PX); // 隼艇（v0.6.6。jp_01 のハード）: 生還／沈没・25mm・狙われた回数（自艇の 25mm の行は自艇の分）
      section();
      line(a, HUD_FONT_HEADING_PX);
    } else if (r.landing) {
      // 停泊して揚陸する輸送船（v0.6.9。jp_04）: 輸送船の結末（24 px）・PT ごとの雷撃と米PT の魚雷の和（20 px・KPI の色。data を合わせる根拠）、その下に米PT の行（20 px）
      const [l1, l2, l3] = landingResultLines(r.landing, r.pt.gunLabel);
      line(l1, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
      line(l2, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
      line(l3, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
      if (r.landing.ally) line(allyResultLineJa(r.landing.ally), HUD_FONT_STATUS_PX, HUD_COLOR_KPI); // 卯月（v0.6.10 S7）: 照らした・照らされて撃った・砲（見張りと砲を合わせる根拠）
      section();
      line(a, HUD_FONT_HEADING_PX);
    } else {
      line(a, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
      section();
    }
    line(b, HUD_FONT_HEADING_PX);
    line(c, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
    if (d) line(d, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
    if (r.engine) line(engineResultLine(r.engine), HUD_FONT_STATUS_PX, HUD_COLOR_KPI); // 機関の不調（v0.6.5。full_to_limp_s を動かす根拠。CLAUDE.md §9）
  } else if (r.patrol) {
    // 夜の哨戒機（v0.6.7。jp_02）: 捜索・隠れた・見つかった回数と、夜の爆撃と投下から転舵の秒（data を合わせる根拠。CLAUDE.md §9）。魚雷の行は出さない（撃たない任務）
    line(patrolSearchResultJa(r.patrol), HUD_FONT_HEADING_PX, HUD_COLOR_STRONG);
    line(patrolBombResultJa(r.patrol), HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  } else if (r.evac) {
    // 空襲下の退避（v0.6.11 S6。jp_03）: 残存と達成（24 px）・隠れ場所と隊ごと・編隊（20 px）・爆撃と切替の記録（20 px・KPI の色。data を合わせる根拠＝CLAUDE.md §9）。魚雷の行は出さない（狙う艦が無い）
    const [a, b, c, d] = evacResultLines(r.evac, r.objectiveDone);
    line(a, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
    section();
    line(b, HUD_FONT_HEADING_PX);
    line(c, HUD_FONT_HEADING_PX);
    line(d, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
  } else return null;
  return out;
}

/** 魚雷の枝（命中と発射・敵の銃撃で爆発した魚雷・距離帯と通算・海峡と止まった艦と報告の行）。英語は ui/result-body-en の resultTorpedoBodyLinesEn */
function resultTorpedoBodyLinesJa(r: ResultBodySource): ResultBodyLine[] {
  const out: ResultBodyLine[] = [];
  const line = (text: string, px: number, color?: string): void => void out.push({ text, px, color, sectionAfter: false });
  const section = (): void => void (out[out.length - 1]!.sectionAfter = true);
  {
    const shotDown = r.torpedoDefense ? r.torpedoDefense.destroyed : 0; // 敵の銃撃で爆発した魚雷（v0.10.0 S0b Part B。命中でも外れでもない＝記録 shots に入らない。撃った魚雷に数える）
    const fired = r.shots.length + shotDown;
    const unfired = r.capacity - fired - (r.arms?.blindTorpedoes ?? 0); // 狙う艦の無い魚雷（v0.6.8。駆逐艦がみな出た後）は撃った魚雷で、下の兵装の行が数える
    line(`命中 ${r.hits} / 発射 ${fired}（不発 ${r.duds}、外れ ${r.misses}${unfired > 0 ? `、未発射 ${unfired}` : ''}）`, HUD_FONT_STEP_PX, HUD_COLOR_STRONG);
    if (shotDown > 0) line(torpedoDefenseResultLineJa(shotDown), HUD_FONT_HEADING_PX); // 「敵の銃撃で爆発した魚雷 N 本」（史実モードで 1 本以上の夜だけ。ui/torpedo-defense-lines）
    section();
    const bandsFired = r.bands.filter((b) => b.shots > 0);
    if (bandsFired.length === 0) line('発射なし', HUD_FONT_HEADING_PX);
    // 通算（v0.5.0）: 撃った帯の行の右に、その帯の通算の命中率と目標帯（命中率チューニングの根拠。CLAUDE.md §9）。凡例は下に 1 行
    const kpi = r.kpi;
    r.bands.forEach((b, i) => {
      if (b.shots > 0) line(`${b.band}: ${b.hits} / ${b.shots}${b.duds > 0 ? `（不発 ${b.duds}）` : ''}${kpi ? `   ${kpi.byBand[i]}` : ''}`, HUD_FONT_HEADING_PX);
    });
    if (kpi) line(kpi.legend, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
    else if (r.sortie.historical) line(RESULT_HISTORICAL_KPI_JA, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
    else if (r.sortie.custom) line(RESULT_CUSTOM_KPI_JA, HUD_FONT_STATUS_PX, HUD_COLOR_KPI); // カスタムの装備（v0.9.0 S1。デフォルトの出撃は今の行のまま）
    else line(RESULT_CAMPAIGN_KPI_JA, HUD_FONT_STATUS_PX, HUD_COLOR_KPI);
    if (r.radar) line(radarResultLineJa(r.radar), HUD_FONT_STATUS_PX, HUD_COLOR_KPI); // レーダー（v0.8.0 S4。us_04）: 最初の接触・目で見えない間に撃った魚雷
    if (r.strait) line(straitResultLineJa(r.strait), HUD_FONT_STATUS_PX, HUD_COLOR_KPI); // 列の通過（v0.8.0 S4。us_04）: 往路・復路・撃沈・揚陸の地
    if (r.anchor) line(anchorResultLineJa(r.anchor), HUD_FONT_STATUS_PX, HUD_COLOR_KPI); // 止まった艦の任務（v0.8.1 S4。us_06）: 卯月の撃沈と動き出し・止まった艦への魚雷・背に岸の秒
    if (r.recon) for (const l of [reconReportLineJa(r.recon), reconFleetLineJa(r.recon)]) line(l, HUD_FONT_STATUS_PX, HUD_COLOR_KPI); // 報告の任務（v0.8.2 S4。us_05）: 報告と艦隊の 2 行
  }
  return out;
}

/**
 * 本文を角のボタンの上に収める（v0.6.8 レビュー ux-result-height-arms: 暴風・味方機・水上機・KPI 4 帯・兵装の 1 行の us_02 で最後の行が 673 まで下り、暴風の行が両方のボタンに重なった）。
 * n 行（0 行目は見出し）の最後の行の下端 lastBottom が limitY を超えた分を、i 行目は over·i/(n − 1) だけ上げる（見出しは動かさず、行の間がみな同じだけ縮む）。超えなければ 0（今までの位置のまま）。
 * scene が作るときに 1 回だけ呼ぶ（毎フレームの処理は無い）
 */
export function resultFitLiftPx(i: number, n: number, lastBottom: number, limitY: number): number {
  const over = lastBottom - limitY;
  if (!(over > 0) || n < 2 || i <= 0) return 0;
  return (over * Math.min(i, n - 1)) / (n - 1);
}
