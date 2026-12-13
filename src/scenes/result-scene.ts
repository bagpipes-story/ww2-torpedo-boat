// Result: 命中数・距離帯別の命中・駆逐艦の状態・帰投・燃料・出撃前の空襲・夜明け（v0.6.1）を表示する（docs/02 §4）。終了理由の型は core/mission-flow、見出しの文は ui/result-heading.ts（v0.6.1 で切り出し）、夜明けの行は ui/dawn-lines.ts、
// 本文の枝（大発掃討／米PT／夜の哨戒機（v0.6.7）／空襲下の退避（v0.6.11 S6）／魚雷）は ui/result-body.ts（v0.6.7 S0 で切り出し。y の足し方と縮めはここ）。空襲下の退避（jp_03）の
// 見出し・時の行・得点の項は ui/evac-result と ui/result-heading（昼の任務に「夜明け」と言わない）。
// 「もう一度」は同じ任務の Briefing へ新しい seed で（?debug 直行では Mission へ）、「任務一覧」は Title へ（v0.4.0）。v0.11.0 S3b: 見出し・得点・状況の行の文は ui/result-lines へ移し、
// 英語（ui/result-lines-en・ui/result-body-en）を isEn() で選ぶ（材料の型は ui/mission-result）。
import Phaser from 'phaser';
import { DEBUG_DIRECT_MISSION, DEBUG_RAID_OVERRIDE, DEPTH, GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN, REGISTRY_KEY_DATA, REGISTRY_KEY_PENDING_SORTIE, RENDER_SCALE, SCENE_KEYS, sortieSeed } from '../config/game-config';
import { getGameData, getScoringParams } from '../config/game-data';
import { hasHardVariant } from '../config/mission-data';
import { MENU_PRIMARY_W, MENU_PRIMARY_X, RESULT_BODY_MAX_Y, RESULT_BUTTON_H, RESULT_BUTTON_PX, RESULT_BUTTON_Y, RESULT_LIST_JA, RESULT_LIST_X, RESULT_RETRY_JA, RESULT_RETRY_SUB_JA } from '../config/menu-config';
import { missionAchieveEn, missionAchieveJa } from '../config/briefing-data';
import { computeScore } from '../core/scoring';
import { sortieAchieved } from '../core/store';
import { missionScoreInput } from '../systems/mission-score';
import { rewardResultEn } from '../ui/store-texts';
import { getStoreCatalogue, storeItemById } from '../config/store-data';
import { RESULT_TROPHY_LABEL_PX, TROPHY_TEXT_COLOR, rewardResultJa } from '../config/trophy-config';
import { addResultTrophyCup, resultTrophyEn, resultTrophyJa } from '../ui/result-trophy';
import {
  HOME_COLOR_TEXT,
  HUD_COLOR_STRONG,
  HUD_COLOR_WARN,
  HUD_FONT_HEADING_PX,
  HUD_FONT_SPEED_PX,
  RESULT_INPUT_DELAY_MS,
  RESULT_LINE_GAP,
  RESULT_SECTION_GAP,
  RESULT_SEED_Y,
  RESULT_TOP_Y,
  hudTextStyle,
} from '../config/ui-config';
import { sfxMusic, sfxResultBell } from '../systems/sfx-bus';
import { MUSIC_CTX_MENU, MUSIC_FADE } from '../config/sfx-music-config';
import { resultConditionEn, resultConditionJa } from '../ui/result-heading';
import { directSortie, isSortie, type BriefingInit } from '../core/sortie';
import { MenuButton, addBuildLabel } from '../ui/menu-ui';
import { resultBodyLines, resultFitLiftPx } from '../ui/result-body';
import { resultBodyLinesEn } from '../ui/result-body-en';
import { resultHeadLineJa, resultPointsLineJa, resultScoreLineJa, resultTailLinesJa } from '../ui/result-lines';
import { resultHeadLineEn, resultPointsLineEn, resultScoreLineEn, resultTailLinesEn } from '../ui/result-lines-en';
import type { MissionResult } from '../ui/mission-result';
import { RESULT_BUTTONS_EN } from '../i18n/en/result';
import { isEn, pick } from '../i18n/lang';

export type { MissionEndReason } from '../core/mission-flow';
export type { BargeResult, ConvoyResult, EscortResult, PtResult } from '../ui/result-types'; // 任務ごとの記録の型（v0.6.3 で ui/result-types.ts へ。今までの import のため）
export type { MissionResult } from '../ui/mission-result'; // 材料の型（v0.11.0 S3b で ui/mission-result へ＝文の組み立て ui/result-lines が Phaser なしで読む。今までの import のため）

export class ResultScene extends Phaser.Scene {
  private result?: MissionResult;
  private buttons: MenuButton[] = [];
  /** 二重遷移の防止（同じフレームで 2 度 scene.start すると 2 つ起動する） */
  private leaving = false;

  constructor() {
    super(SCENE_KEYS.result);
  }

  init(data: MissionResult): void {
    this.result = data;
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    const r = this.result;
    if (!r || !isSortie(r.sortie)) {
      this.scene.start(SCENE_KEYS.title);
      return;
    }
    this.leaving = false;
    this.buttons = [];
    addBuildLabel(this);
    sfxResultBell(r.returned); // 任務の終わりの鐘（v0.7.1 S4。帰投 2 打・それ以外は低く 1 打）
    sfxMusic(MUSIC_CTX_MENU, r.returned ? MUSIC_FADE.resultReturnedDelayS : MUSIC_FADE.resultLostDelayS); // 鐘の後にタイトルの曲を頭から（v0.7.2 S1・D10）
    const cx = GAME_WIDTH / 2;
    let y = RESULT_TOP_Y;
    // 行は画面の幅（左右に HUD_MARGIN）に収まらなければ作るときに 1 回だけ縮める（v0.6.1 レビュー: 夜明けの後の見出し・夜明けの行がはみ出した。毎フレームの処理は無い）
    const maxW = GAME_WIDTH - 2 * HUD_MARGIN;
    const texts: Phaser.GameObjects.Text[] = []; // 作った行（最後にボタンの上へ収める。v0.6.8 レビュー ux-result-height-arms）
    const line = (text: string, size: number, color?: string): Phaser.GameObjects.Text => {
      const tx = this.add.text(cx, y, text, hudTextStyle(size, color)).setOrigin(0.5, 0).setDepth(DEPTH.hud);
      if (tx.width > maxW) tx.setScale(maxW / tx.width);
      texts.push(tx);
      y += size + RESULT_LINE_GAP;
      return tx;
    };
    // ハードの違いが無い任務（jp_05）は「（ハード）」を付けない（v0.6.3 レビュー）。ハードの輸送隊（jp_01）は 1 行目にノルマの達成／未達（v0.6.6 レビュー ux:ux-7）
    const base = getGameData(this.registry, REGISTRY_KEY_DATA);
    const hardV = r.sortie.hard && hasHardVariant(base, r.sortie.missionId);
    // 頭の語と色は達成（core/store の sortieAchieved。v0.9.0 IP2）: 「任務達成 — …」は味方の青、「任務未達 — …」は警告の色。未達はすぐ下に「達成の条件: …」（Briefing の「成功」の文）
    const achieved = sortieAchieved(r);
    // 文は ui/result-lines（v0.11.0 S3b で移した。英語は ui/result-lines-en・ui/result-body-en＝同じ分かれ。大きさと色はここで両方に同じ物）
    line(isEn() ? resultHeadLineEn(r, achieved, hardV) : resultHeadLineJa(r, achieved, hardV), HUD_FONT_SPEED_PX, achieved ? HOME_COLOR_TEXT : HUD_COLOR_WARN); // 救助の任務（v0.8.5 S4。ui/rescue-result）・カスタムの印（v0.9.0 S1。デフォルトは ''）
    const cond = achieved ? '' : isEn() ? resultConditionEn(missionAchieveEn(base, r.sortie.missionId, hardV)) : resultConditionJa(missionAchieveJa(base, r.sortie.missionId, hardV));
    if (cond) line(cond, HUD_FONT_HEADING_PX);
    const hasHard = hasHardVariant(base, r.sortie.missionId);
    const trophyLabel = isEn() ? resultTrophyEn(achieved, r.sortie, hasHard) : resultTrophyJa(achieved, r.sortie, hasHard); // 頑張った証の形で達成した出撃だけ杯と 1 行（v0.9.0 IP5。ui/result-trophy）
    const trophyText = trophyLabel ? line(trophyLabel, RESULT_TROPHY_LABEL_PX, TROPHY_TEXT_COLOR) : null;
    // 本文（大発掃討 v0.4.2／米PT v0.6.3（輸送隊・隼艇・機関）／魚雷 v0.5.0）: 文・大きさ・色・節の間は ui/result-body（v0.6.7 S0 で移した）。y の足し方と縮めはここの line()
    for (const b of isEn() ? resultBodyLinesEn(r, hardV) : resultBodyLines(r, hardV)) {
      line(b.text, b.px, b.color);
      if (b.sectionAfter) y += RESULT_SECTION_GAP;
    }
    y += RESULT_SECTION_GAP;
    // スコア（docs/02 §6.9、data/scoring.json）。得点していない項目も 0 で出す（何が評価されるかを見せる）
    const scoringParams = getScoringParams(base);
    // 材料は systems/mission-score（v0.9.0 で抜き出し。ストアの点は Mission の endMission が同じ式で 1 回だけ足す＝ここでは計算して出すだけ）
    const score = computeScore(missionScoreInput(r), scoringParams);
    line(isEn() ? resultScoreLineEn(r, score) : resultScoreLineJa(r, score), HUD_FONT_SPEED_PX, HUD_COLOR_STRONG); // ストアの点（v0.9.0 S1。開いている端末だけ）
    line(isEn() ? resultPointsLineEn(r, score, scoringParams) : resultPointsLineJa(r, score, scoringParams), HUD_FONT_HEADING_PX);
    if (r.store && r.store.rewards.length > 0) line(isEn() ? rewardResultEn(r.store.rewards) : rewardResultJa(r.store.rewards.map((id) => storeItemById(getStoreCatalogue(base), id)?.nameJa ?? id)), HUD_FONT_HEADING_PX, TROPHY_TEXT_COLOR); // ご褒美を渡した出撃だけ（v0.9.0 IP3）
    y += RESULT_SECTION_GAP;
    // 状況・「出撃前」と夜明け・僚艇・味方機・敵の水上機・乗員の死傷・暴風・帰投地点まで（ui/result-lines。無い行は出さない）
    for (const l of isEn() ? resultTailLinesEn(r, score, scoringParams) : resultTailLinesJa(r, score, scoringParams)) line(l, HUD_FONT_HEADING_PX);
    // 最後の行の下端がボタンの上端 − 8 を超える夜だけ、見出しを残して行の間を同じだけ縮める（作るときに 1 回。超えなければ位置は今まで通り）
    const last = texts[texts.length - 1]!;
    const lastBottom = last.y + last.displayHeight;
    for (let i = 1; i < texts.length; i++) texts[i]!.y -= resultFitLiftPx(i, texts.length, lastBottom, RESULT_BODY_MAX_Y);
    if (trophyText) addResultTrophyCup(this, trophyText); // 持ち上げた後の字の横に杯（v0.9.0 IP5）
    this.add
      .text(cx, GAME_HEIGHT - RESULT_SEED_Y, `seed ${r.seed}`, hudTextStyle(HUD_FONT_HEADING_PX))
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.hud);

    // ボタンは任務中から押しっぱなしの指（スティック）の離しでは反応しない（ボタンの上で新しく押した指だけ。少し待ってから受け付ける）
    const listSpec = { x: RESULT_LIST_X, y: RESULT_BUTTON_Y, w: MENU_PRIMARY_W, h: RESULT_BUTTON_H, title: pick(RESULT_LIST_JA, RESULT_BUTTONS_EN.list), titlePx: RESULT_BUTTON_PX, align: 'center' as const };
    const retrySpec = { x: MENU_PRIMARY_X, y: RESULT_BUTTON_Y, w: MENU_PRIMARY_W, h: RESULT_BUTTON_H, title: pick(RESULT_RETRY_JA, RESULT_BUTTONS_EN.retry), titlePx: RESULT_BUTTON_PX, sub: pick(RESULT_RETRY_SUB_JA, RESULT_BUTTONS_EN.retrySub), align: 'center' as const };
    this.buttons.push(new MenuButton(this, listSpec, () => this.leave(null), RESULT_INPUT_DELAY_MS));
    this.buttons.push(new MenuButton(this, retrySpec, () => this.leave(r.sortie.missionId), RESULT_INPUT_DELAY_MS));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const b of this.buttons) b.destroy();
      this.buttons = [];
    });
  }

  /** missionId が null なら任務一覧（Title）へ。あれば同じ任務を新しい seed で: 通しは Briefing、?debug 直行は Mission */
  private leave(missionId: string | null): void {
    if (this.leaving) return;
    this.leaving = true;
    const r = this.result!;
    if (missionId === null) {
      this.scene.start(SCENE_KEYS.title);
      return;
    }
    if (DEBUG_DIRECT_MISSION) {
      this.scene.start(SCENE_KEYS.mission, directSortie(missionId, sortieSeed(), DEBUG_RAID_OVERRIDE, r.sortie.hard, r.sortie.historical));
      return;
    }
    const init: BriefingInit = { missionId, seed: sortieSeed(), hard: r.sortie.hard, historical: r.sortie.historical };
    this.registry.set(REGISTRY_KEY_PENDING_SORTIE, init);
    this.scene.start(SCENE_KEYS.briefing, init);
  }
}
