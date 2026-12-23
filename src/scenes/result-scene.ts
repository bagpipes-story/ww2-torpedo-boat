// Result（任務達成・未達。v0.13.6 で作り直した）: 終わり方の一枚絵の上に、大きな判定の語 → 理由と条件か金の杯 → 艇の様子 → 得点の升と合計が 2 秒ほどで現れ、「戦闘記録」に今までの Result の行を全部置く（docs/02 §4）。
// 文は ui/result-view-data が今の関数（ui/result-lines・result-body・result-heading ほか。英語は隣の -en）から切り出し、置き方と絵は ui/result-view から先。ここは押しと行き先だけ。
// 「もう一度」は同じ任務の Briefing へ新しい seed で（?debug 直行では Mission へ）、「任務一覧」は Title へ（v0.4.0）。金のボタンは次にしそうな方（達成 = 任務一覧・未達 = もう一度）で、場所は変えない。
import Phaser from 'phaser';
import { DEBUG_DIRECT_MISSION, DEBUG_RAID_OVERRIDE, GAME_HEIGHT, GAME_WIDTH, HUD_MARGIN, REGISTRY_KEY_DATA, REGISTRY_KEY_PENDING_SORTIE, RENDER_SCALE, SCENE_KEYS, DEPTH, sortieSeed } from '../config/game-config';
import { getGameData } from '../config/game-data';
import { RESULT_LIST_JA, RESULT_RETRY_JA, RESULT_RETRY_SUB_JA } from '../config/menu-config';
import { RESULT_COL, RESULT_LIST_SUB_JA, RESULT_LOG_CLOSE_JA, RESULT_LOG_JA, RESULT_LOG_SUB_JA, RESULT_UI } from '../config/result-layout-config';
import { MUSIC_CTX_MENU, MUSIC_FADE } from '../config/sfx-music-config';
import { SFX_RESULT_BELL } from '../config/sfx-config';
import { TITLE_MIN_PX, TITLE_SKIN_GLASS, TITLE_SKIN_GOLD } from '../config/title-layout-config';
import { RESULT_INPUT_DELAY_MS, hudTextStyle } from '../config/ui-config';
import { RESULT_BUTTON_FADE, seg } from '../core/result-reveal';
import { directSortie, isSortie, type BriefingInit } from '../core/sortie';
import { RESULT_BUTTONS_EN, RESULT_SCREEN_EN } from '../i18n/en/result';
import { pick } from '../i18n/lang';
import { sfxMusic, sfxResultBell } from '../systems/sfx-bus';
import { MenuButton, addBuildLabel } from '../ui/menu-ui';
import type { MissionResult } from '../ui/mission-result';
import { resultButtons } from '../ui/result-layout';
import { ResultView } from '../ui/result-view';
import { buildResultDoc } from '../ui/result-view-data';

export type { MissionEndReason } from '../core/mission-flow';
export type { BargeResult, ConvoyResult, EscortResult, PtResult } from '../ui/result-types'; // 任務ごとの記録の型（v0.6.3 で ui/result-types.ts へ。今までの import のため）
export type { MissionResult } from '../ui/mission-result'; // 材料の型（v0.11.0 S3b で ui/mission-result へ＝文の組み立て ui/result-lines が Phaser なしで読む。今までの import のため）

/** 3 つのボタンの物の名 */
const RESULT_BUTTON_NAME = 'result-button';

export class ResultScene extends Phaser.Scene {
  private result?: MissionResult;
  private view?: ResultView;
  private buttons: MenuButton[] = [];
  private logButton?: MenuButton;
  /** ボタンが現れ切ったか（濃さを書くのはそれまで） */
  private buttonsShown = false;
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
    this.buttonsShown = false;
    this.buttons = [];
    addBuildLabel(this);
    sfxResultBell(r.returned); // 任務の終わりの鐘（v0.7.1 S4。帰投 2 打・それ以外は低く 1 打）
    sfxMusic(MUSIC_CTX_MENU, r.returned ? MUSIC_FADE.resultReturnedDelayS : MUSIC_FADE.resultLostDelayS); // 鐘の後にタイトルの曲を頭から（v0.7.2 S1・D10）
    const doc = buildResultDoc(r, getGameData(this.registry, REGISTRY_KEY_DATA));
    this.view = new ResultView(this, r.sortie.missionId, doc, SFX_RESULT_BELL.gapS * 1000);
    this.add.text(GAME_WIDTH - HUD_MARGIN, HUD_MARGIN, doc.seed, hudTextStyle(RESULT_UI.IDENT_MARK_PX, RESULT_COL.soft)).setOrigin(1, 0).setDepth(DEPTH.hud).setAlpha(0.75);

    // ボタンは任務中から押しっぱなしの指（スティック・魚雷）の離しでは反応しない（ボタンの上で新しく押した指だけ。少し待ってから受け付ける）
    const at = resultButtons(GAME_WIDTH);
    const look = { name: RESULT_BUTTON_NAME, titlePx: RESULT_UI.BTN_PX, subPx: RESULT_UI.BTN_SUB_PX, align: 'center' as const, fitPx: TITLE_MIN_PX };
    const list = { ...at.list, ...look, title: pick(RESULT_LIST_JA, RESULT_BUTTONS_EN.list), skin: doc.achieved ? TITLE_SKIN_GOLD : TITLE_SKIN_GLASS, ...(doc.achieved ? { sub: pick(RESULT_LIST_SUB_JA, RESULT_SCREEN_EN.listSub) } : {}) };
    const log = { ...at.log, ...look, titlePx: RESULT_UI.LOG_BTN_PX, title: pick(RESULT_LOG_JA, RESULT_SCREEN_EN.log), sub: pick(RESULT_LOG_SUB_JA, RESULT_SCREEN_EN.logSub), skin: TITLE_SKIN_GLASS };
    const retry = { ...at.retry, ...look, title: pick(RESULT_RETRY_JA, RESULT_BUTTONS_EN.retry), sub: pick(RESULT_RETRY_SUB_JA, RESULT_BUTTONS_EN.retrySub), skin: doc.achieved ? TITLE_SKIN_GLASS : TITLE_SKIN_GOLD };
    this.buttons.push(new MenuButton(this, list, () => this.leave(null), RESULT_INPUT_DELAY_MS));
    this.logButton = new MenuButton(this, log, () => this.toggleLog(), RESULT_INPUT_DELAY_MS);
    this.buttons.push(this.logButton);
    this.buttons.push(new MenuButton(this, retry, () => this.leave(r.sortie.missionId), RESULT_INPUT_DELAY_MS));
    // 高さ 88 の中で題と 2 行目の上下の空きをそろえる（MenuButton の 2 行の間は高さ 96 のボタンの値）
    for (const o of this.children.getAll('name', RESULT_BUTTON_NAME)) if (o instanceof Phaser.GameObjects.Text && o.style.fontSize === `${RESULT_UI.BTN_SUB_PX}px`) o.y += RESULT_UI.BTN_SUB_DY;
    for (const b of this.buttons) b.setAlpha(0);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPress, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPress, this);
      for (const b of this.buttons) b.destroy();
      this.buttons = [];
      this.logButton = undefined;
      this.view?.destroy();
      this.view = undefined;
    });
  }

  override update(_time: number, deltaMs: number): void {
    if (!this.view) return;
    this.view.update(deltaMs);
    if (!this.buttonsShown) this.showButtons();
  }

  /** 現れている途中を飛ばす。all は絵と戦闘記録も作り切る（scripts/headless が写す前に呼ぶ） */
  finishReveal(all = false): void {
    if (!this.view) return;
    if (all) this.view.complete();
    else this.view.finish();
    this.showButtons();
  }

  private showButtons(): void {
    const a = seg(this.view!.time, RESULT_BUTTON_FADE.t0, RESULT_BUTTON_FADE.ms);
    for (const b of this.buttons) b.setAlpha(a);
    this.buttonsShown = a >= 1;
  }

  /** どこを押しても残りを飛ばす（受け付ける前の押し＝任務の終わりの指は数えない） */
  private onPress(): void {
    if (this.view && this.view.time >= RESULT_INPUT_DELAY_MS) this.finishReveal();
  }

  private toggleLog(): void {
    const open = this.view!.toggleLog();
    this.logButton!.setTitle(open ? pick(RESULT_LOG_CLOSE_JA, RESULT_SCREEN_EN.close) : pick(RESULT_LOG_JA, RESULT_SCREEN_EN.log));
    this.logButton!.setSub(open ? '' : pick(RESULT_LOG_SUB_JA, RESULT_SCREEN_EN.logSub));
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
