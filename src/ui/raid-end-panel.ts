// 殴り込みモード（v0.10.1 S1a）の夜の終わりの板（本当の結果の画面は S1b）: 世界の決着（勝利 — 旗艦撃沈・夜明け・撃ち尽くし・全滅）の題と数の行（旗艦への命中・撃った魚雷・命中・
// 銃撃で爆発・撃沈した護衛・沈んだ艇と味方の駆逐艦・面と方針と終わった秒）と、「タイトルへ」「もう一度」（同じ出撃の値で同じ夜）のボタン。決着から RAID_END_PANEL_DELAY_MS 後に 1 回だけ作る
// （ui/raid-hud を作る時ではない＝毎フレームは何もしない）。文は ui/raid-lines。ボタンは任務の Result と同じ ui/menu-ui の MenuButton（2 度押しを受けない間あり）。
// v0.10.1 S1b（結果の画面）: 題のすぐ下に面の進みの行（systems/raid-storage の記録＝勝てば次の面が開く・?debug は写し）。ボタンは 1 列に「編成へ」「もう一度」「次の面へ」
//   （次の面まで届いていなければ押せない。S1a の「タイトルへ」は編成の画面の「← タイトルへ」へ）。板の下端は 6 行で 582（画面 720 の内）。
// v0.10.2: 面の進みの行の下にストアの行「ストア +N（計 T 点）」（殴り込みの夜の点＝ユーザーの決め U-A7）。板の下端は 7 行で 618。
// v0.11.0 S6: 英語（ui/raid-lines-en・i18n/en/raid の RAID_END_EN）。英語の題と行は板の中へ縮める（ui/menu-ui の fitTextEn。日本語は何もしない）。
// v0.13.9: 日本語の行も板の幅を超える時だけ縮める（fitLine。水上機母艦のいる夜の「沈んだ艇 … ・ ブラックキャットの航過 23 回・命中 5」は 24 px で約 930 px＝板の左右へはみ出していた。字は変えない・16 px まで）。
// v0.13.9: 友軍艦の追加装備の行「装備: …」が加わって 9 行になる夜は行の間を詰める（config/raid-hud-config の raidEndLineGap＝板の高さは 8 行の時と同じ）。
import type Phaser from 'phaser';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { RESULT_BUTTON_H, RESULT_BUTTON_PX } from '../config/menu-config';
import {
  RAID_END_LINE_GAP, RAID_END_LINE_PX, RAID_END_LOSE_COLOR, RAID_END_PANEL_ALPHA, RAID_END_PANEL_TOP_Y, RAID_END_PANEL_W, RAID_END_TITLE_PX, RAID_END_WIN_COLOR, RAID_NEXT_JA, RAID_RETRY_JA,
  RAID_TO_MENU_JA, raidEndLineGap,
} from '../config/raid-hud-config';
import { HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { raidNextOpen, type RaidEndNote } from '../core/raid-progress';
import type { RaidStoreNote } from '../core/raid-allies';
import { RAID_END_WIN, type RaidWorld } from '../core/raid-types';
import { MenuButton, fitTextEn } from './menu-ui';
import { raidEndPanelLines, raidEndTitleJa } from './raid-lines';
import { raidEndPanelLinesEn, raidEndTitleEn, raidStageNameEn } from './raid-lines-en';
import { isEn, pick } from '../i18n/lang';
import { RAID_END_EN } from '../i18n/en/raid';

/** 板の中の余白・題と行の間・行とボタンの間・ボタンどうしの間（論理 px） */
const PAD = 24;
const TITLE_GAP = 20;
const BUTTON_GAP_Y = 24;
const BUTTON_GAP_X = 24;

/** 結果の板のボタンの頼み（v0.10.1 S1b） */
export interface RaidEndActions {
  menu(): void;
  retry(): void;
  next(): void;
}

/** 日本語の行を縮め始める幅: 板の枠の内 12 px（水上機の行「敵の水上機: 照明弾 4 発 …」は 24 px で約 735 px＝今までのまま） */
const JA_LINE_W = RAID_END_PANEL_W - PAD;
/** 行を板の中に収める: 英語は今までどおり（余白の内の幅 w へ fitTextEn）・日本語は枠に触れる行だけ縮める（字は 16 px まで。収まる行は触らない＝今までと同じ） */
function fitLine(t: Phaser.GameObjects.Text, w: number): Phaser.GameObjects.Text {
  if (isEn()) return fitTextEn(t, w);
  if (t.width <= JA_LINE_W) return t;
  const k = Math.max(16 / RAID_END_LINE_PX, JA_LINE_W / t.width);
  return t.setScale(k).setY(t.y + (t.height * (1 - k)) / 2); // 行の真ん中に
}

export class RaidEndPanel {
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly buttons: MenuButton[] = [];

  constructor(scene: Phaser.Scene, w: RaidWorld, stageNameJa: string, note: RaidEndNote | null, store: RaidStoreNote | null, on: RaidEndActions) {
    const lines = isEn() ? raidEndPanelLinesEn(w, raidStageNameEn(w.setup.rules, w.setup.stage.n), note, store) : raidEndPanelLines(w, stageNameJa, note, store);
    const fitW = RAID_END_PANEL_W - 2 * PAD;
    const x0 = GAME_WIDTH / 2 - RAID_END_PANEL_W / 2;
    const y0 = RAID_END_PANEL_TOP_Y;
    const linesY = y0 + PAD + RAID_END_TITLE_PX + TITLE_GAP;
    const step = RAID_END_LINE_PX + raidEndLineGap(lines.length);
    const buttonsY = linesY + lines.length * step + BUTTON_GAP_Y - RAID_END_LINE_GAP;
    const h = buttonsY + RESULT_BUTTON_H + PAD - y0;
    // 板の黒は HUD と同じ深さ（後に作る＝先に作った HUD の物の上・後に作るボタンの下。Phaser の深さの並べ替えは同じ深さなら作った順）。下の操作に指を通さない
    this.objs.push(scene.add.rectangle(x0, y0, RAID_END_PANEL_W, h, 0x000000, RAID_END_PANEL_ALPHA).setOrigin(0, 0).setDepth(DEPTH.hud).setInteractive());
    const win = w.end === RAID_END_WIN;
    const title = isEn() ? raidEndTitleEn(w.end, w.magazineBoom) : raidEndTitleJa(w.end, w.magazineBoom);
    this.objs.push(fitTextEn(scene.add.text(GAME_WIDTH / 2, y0 + PAD, title, hudTextStyle(RAID_END_TITLE_PX, win ? RAID_END_WIN_COLOR : RAID_END_LOSE_COLOR)).setOrigin(0.5, 0).setDepth(DEPTH.hud + 1), fitW));
    lines.forEach((l, i) => {
      this.objs.push(fitLine(scene.add.text(GAME_WIDTH / 2, linesY + i * step, l, hudTextStyle(RAID_END_LINE_PX, HUD_COLOR_STRONG)).setOrigin(0.5, 0).setDepth(DEPTH.hud + 1), fitW));
    });
    const bw = (RAID_END_PANEL_W - 2 * PAD - 2 * BUTTON_GAP_X) / 3;
    const spec = (k: number, title: string) => ({ x: x0 + PAD + k * (bw + BUTTON_GAP_X), y: buttonsY, w: bw, h: RESULT_BUTTON_H, title, titlePx: RESULT_BUTTON_PX, align: 'center' as const });
    this.buttons.push(new MenuButton(scene, spec(0, pick(RAID_TO_MENU_JA, RAID_END_EN.toMenu)), () => on.menu()));
    this.buttons.push(new MenuButton(scene, spec(1, pick(RAID_RETRY_JA, RAID_END_EN.retry)), () => on.retry()));
    const next = new MenuButton(scene, spec(2, pick(RAID_NEXT_JA, RAID_END_EN.next)), () => on.next());
    next.setEnabled(note !== null && raidNextOpen(note));
    this.buttons.push(next);
  }

  destroy(): void {
    for (const o of this.objs) o.destroy();
    for (const b of this.buttons) b.destroy();
    this.objs.length = 0;
    this.buttons.length = 0;
  }
}
