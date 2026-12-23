// Result の見出し（v0.6.1 で scenes/result-scene.ts から切り出し。v0.8.5 S4: 救助の任務の言い換えと「（救助の後 N 秒）」＝ui/rescue-result）: 終了理由の文と「任務達成 — …」「任務未達 — …」の 1 行、得点の行の「回避 N」、艦の行（v0.6.2）。
// v0.9.0 IP2（ユーザーの言葉 2026-11-27「各シナリオとも、終了時、終了後にクリアしたのかどうかがよくわかりません。」）: 頭の語を成否で分けた（v0.8.5 までは成否に関わらず「任務終了」）。
// 達成は core/store の sortieAchieved（目的を果たして帰投。ストアを開く条件・Title の印と同じ 1 つの規則）。理由の文・夜明けの尾・ハードと史実の印は 1 字も変えない。
// v0.6.1: 夜明けは終了理由でなくなり（dawn を削除）、夜明けの後に終わった任務は見出しに「（夜明け後 N 秒）」を付ける。
// v0.6.2 実機 1 回目: 制空権下で敵艦隊がいなくなって終えた任務（cleared）は「敵艦隊なし（制空権下・帰投不要）」。帰投と同じに数える（returned が true）。
// v0.6.11 S6（jp_03。空襲下の退避＝昼の任務）: 帰投は「退避完了」、空襲の沈没は「空襲で沈没」、火災は「火災で沈没」（jp_03 に砲撃は無い＝座席へ入れた時の火災の理由の既定 destroyed）、
// 後ろの秒は「（空襲後 N 秒）」（evac の引数。ほかの任務の見出しは 1 字も変わらない）。v0.8.1 S4: 止まった艦の任務（us_06。anchor の引数）の体当たりは「敵艦と衝突した」（ui/anchor-result）。
// Phaser も config（DOM を読む game-config）も使わない（文を組むだけ。tests から型検査ごと読める）。終了理由の型は core/mission-flow。
import type { MissionEndReason } from '../core/mission-flow';
import { ANCHOR_REASON_LABEL } from './anchor-result';
import { RESCUE_AFTER_JA } from '../config/rescue-hud-config';
import { RESULT_ACHIEVED_JA, RESULT_CONDITION_PREFIX_JA, RESULT_NOT_ACHIEVED_JA } from '../config/achieved-config';
import { ANCHOR_REASON_EN, EVAC_REASON_EN, HEAD_TAIL_EN, REASON_EN, RESCUE_HEAD_EN, RESULT_CONDITION_EN, RESULT_HEAD_EN } from '../i18n/en/result';

/** 史実モードの見出しの印（v0.6.1 で config/menu-config から移した。文は同じ） */
export const RESULT_HISTORICAL_TAG_JA = '（史実）';
/** ハードの見出しの印（v0.13.6 で resultHeadingJa の字から名を付けた。結果の画面が見出しから印を切り出す＝ui/result-view-data） */
export const RESULT_HARD_TAG_JA = '（ハード）';

export const REASON_LABEL: Record<MissionEndReason, string> = {
  returned: '帰投した',
  cleared: '敵艦隊なし（制空権下・帰投不要）',
  adrift: '燃料切れで漂流',
  grounded: '浅瀬に座礁',
  rammed: '駆逐艦に体当たりされた',
  destroyed: '砲撃で沈没',
  friendly_fire: '味方機の誤射で沈没',
  storm: '荒波で船体破損・沈没',
  bombed: '敵機の爆撃で沈没',
  air_strike: '夜明けの空襲で沈没',
  barge_fire: '大発の機銃で沈没',
  shore_battery: '沿岸砲で沈没',
  pt_fire: 'PTの掃射で沈没',
  mine: '触雷で沈没', // v0.8.5 S1（us_07 の機雷原。spec-v0850 §8.3 の「触雷 — 沈没」は S4 で「任務終了 — 触雷で沈没」（v0.9.0 IP2 から「任務未達 — 」）のまま＝頭の線と 2 本にしない。ui/rescue-result）
};

/** 空襲下の退避（v0.6.11 S6。jp_03）の理由の言い換え（昼の任務に「夜明け」と言わない＝H6）。ここに無い理由は REASON_LABEL のまま */
export const EVAC_REASON_LABEL: Partial<Record<MissionEndReason, string>> = {
  returned: '退避完了',
  air_strike: '空襲で沈没',
  destroyed: '火災で沈没',
};

/** Result の「帰投: あり／なし」の値（v0.6.2 実機 1 回目: 敵艦隊なしで終えた任務は「不要」。輪に入っていないので「あり」と出さない） */
export function resultReturnJa(reason: MissionEndReason, returned: boolean): string {
  return reason === 'cleared' ? '不要' : returned ? 'あり' : 'なし';
}

/**
 * 見出しに付ける夜明け後の秒（付けなければ NaN）。夜明けの後に終わった任務に付ける（夜明けに輪の外で帰投した、沈んだ・漂流した・座礁した）。
 * 夜明け前に終わった任務と、夜明けに輪の中にいて帰投した任務には付けない（d は MissionResult.dawn）
 */
export function resultDawnSuffixS(returned: boolean, d: { readonly reached: boolean; readonly caughtOutside: boolean; readonly daylightS: number }): number {
  return !d.reached || (returned && !d.caughtOutside) ? NaN : d.daylightS;
}

/** 未達の Result の見出しの下の 1 行「達成の条件: …」（cond は config/briefing-data の missionAchieveJa＝Briefing の「成功」の文。空なら出さない＝''） */
export function resultConditionJa(cond: string): string {
  return cond === '' ? '' : `${RESULT_CONDITION_PREFIX_JA}${cond}`;
}

/**
 * 「任務達成 — 理由」「任務未達 — 理由」の見出し（achieved は core/store の sortieAchieved。v0.9.0 IP2）。dawnSuffixS は夜明け後の秒（NaN なら付けない。付けるときは「（夜明け後 N 秒）」を理由の直後、ハード・史実の前に。resultDawnSuffixS）。
 * evac（v0.6.11 S6。空襲下の退避の任務）は理由を EVAC_REASON_LABEL で言い換え、後ろの秒は「（空襲後 N 秒）」
 */
export function resultHeadingJa(achieved: boolean, reason: MissionEndReason, dawnSuffixS: number, hard: boolean, historical: boolean, evac = false, anchor = false, rescueLabel: string | null = null): string {
  const dawn = Number.isNaN(dawnSuffixS) ? '' : `（${evac ? '空襲後' : rescueLabel !== null ? RESCUE_AFTER_JA : '夜明け後'} ${Math.round(dawnSuffixS)} 秒）`;
  // 止まった艦の任務（v0.8.1 S4。ui/anchor-result）・救助の任務（v0.8.5 S4。ui/rescue-result の rescueReasonJa。'' は言い換えなし）
  const label = (rescueLabel ? rescueLabel : evac ? EVAC_REASON_LABEL[reason] : anchor ? ANCHOR_REASON_LABEL[reason] : undefined) ?? REASON_LABEL[reason];
  return `${achieved ? RESULT_ACHIEVED_JA : RESULT_NOT_ACHIEVED_JA} — ${label}${dawn}${hard ? RESULT_HARD_TAG_JA : ''}${historical ? RESULT_HISTORICAL_TAG_JA : ''}`;
}

/** resultHeadingJa の英語（v0.11.0 S3b。同じ分かれ・尾の順も同じ＝夜明け・ハード・史実）。rescueLabel は ui/rescue-result の rescueReasonEn（'' は言い換えなし） */
export function resultHeadingEn(achieved: boolean, reason: MissionEndReason, dawnSuffixS: number, hard: boolean, historical: boolean, evac = false, anchor = false, rescueLabel: string | null = null): string {
  const s = Math.round(dawnSuffixS);
  const dawn = Number.isNaN(dawnSuffixS) ? '' : evac ? HEAD_TAIL_EN.raid(s) : rescueLabel !== null ? RESCUE_HEAD_EN.tail(s) : HEAD_TAIL_EN.dawn(s);
  const label = (rescueLabel ? rescueLabel : evac ? EVAC_REASON_EN[reason] : anchor ? ANCHOR_REASON_EN[reason] : undefined) ?? REASON_EN[reason];
  return `${achieved ? RESULT_HEAD_EN.achieved : RESULT_HEAD_EN.notAchieved} — ${label}${dawn}${hard ? HEAD_TAIL_EN.hard : ''}${historical ? HEAD_TAIL_EN.historical : ''}`;
}

/** resultConditionJa の英語（v0.11.0 S3b。cond は config/briefing-data の missionAchieveEn＝Briefing の「Success」の文） */
export function resultConditionEn(cond: string): string {
  return cond === '' ? '' : `${RESULT_CONDITION_EN}${cond}`;
}

/**
 * 得点の行の「 ・ 回避 N」（回避に点がある任務＝要人脱出だけ。evadePoints は scoring の evadeByType[type]、無ければ空）。
 * 夜明けだけが理由で 0（帰投・達成・駆逐艦に見つからず、でも夜明けに輪の外）なら「回避 0（夜明け後）」（v0.6.1 レビュー: 「駆逐艦に見つからず」の隣で理由の無い 0 に見えた）
 */
export function resultEvadePartJa(
  evadePoints: number | undefined,
  evade: number,
  r: { readonly returned: boolean; readonly objectiveDone: boolean; readonly detections: number; readonly dawn: { readonly caughtOutside: boolean } },
): string {
  if (evadePoints === undefined) return '';
  const lostAtDawn = resultEvadeLostAtDawn(evade, r);
  return ` ・ 回避 ${evade}${lostAtDawn ? '（夜明け後）' : ''}`;
}

/** 回避が夜明けだけを理由に 0 か（帰投・達成・駆逐艦に見つからず、でも夜明けに輪の外。英語の行 ui/result-lines-en も同じ条件。v0.11.0 S3b で取り出した） */
export function resultEvadeLostAtDawn(evade: number, r: { readonly returned: boolean; readonly objectiveDone: boolean; readonly detections: number; readonly dawn: { readonly caughtOutside: boolean } }): boolean {
  return evade === 0 && r.returned && r.objectiveDone && r.detections === 0 && r.dawn.caughtOutside;
}

/**
 * Result の艦の行（「駆逐艦: …」と輸送船。v0.6.2 で result-scene から切り出し）。1 隻の任務は沈み始めた駆逐艦の数（shipsSunk）で「撃沈」
 * （v0.6.2 レビュー: 隊のすべて＝輸送船込みの destroyerSunk で決めていたので、輸送船が沈まない・退いた夜は沈めた駆逐艦が「健在」と出た）。
 * 夜明けに退いた艦（v0.6.2）は「健在」ではなく「退いた」。複数隻は「撃沈 N/M」
 */
export function resultShipsJa(r: {
  readonly shipsTotal: number;
  readonly shipsSunk: number;
  readonly transportEnabled: boolean;
  readonly transportSunk: boolean;
  readonly dawn: { readonly shipsWithdrawn: number; readonly transportWithdrawn: boolean };
  readonly recon?: unknown;
}): string {
  const ds = r.shipsTotal > 1 ? `${r.recon !== undefined ? '艦隊' : '駆逐艦'}: 撃沈 ${r.shipsSunk}/${r.shipsTotal}` : `駆逐艦: ${r.shipsSunk > 0 ? '撃沈' : r.dawn.shipsWithdrawn > 0 ? '退いた' : '健在'}`;
  return ds + (r.transportEnabled ? ` ・ 輸送船: ${r.transportSunk ? '撃沈' : r.dawn.transportWithdrawn ? '退いた' : '健在'}` : '');
}

/** Result の頭の行の前置き（v0.6.7: 夜の哨戒機の任務は艦も大発も相手にしないので頭を出さない＝head ''）。頭があれば「頭   」、無ければ ''（行は「帰投: …」から） */
export function resultHeadPrefixJa(head: string): string {
  return head === '' ? '' : `${head}   `;
}
