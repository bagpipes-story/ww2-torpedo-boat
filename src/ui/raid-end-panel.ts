// 殴り込みモード（v0.10.1 S1a）の夜の終わりの板（本当の結果の画面は S1b）: 世界の決着（勝利 — 旗艦撃沈・夜明け・撃ち尽くし・全滅）の題と数の行（旗艦への命中・撃った魚雷・命中・
// 銃撃で爆発・撃沈した護衛・沈んだ艇と味方の駆逐艦・面と方針と終わった秒）と、「タイトルへ」「もう一度」（同じ出撃の値で同じ夜）のボタン。決着から RAID_END_PANEL_DELAY_MS 後に 1 回だけ作る
// （ui/raid-hud を作る時ではない＝毎フレームは何もしない）。文は ui/raid-lines。ボタンは任務の Result と同じ ui/menu-ui の MenuButton（2 度押しを受けない間あり）。
import type Phaser from 'phaser';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import { RESULT_BUTTON_H, RESULT_BUTTON_PX } from '../config/menu-config';
import {
  RAID_END_LINE_GAP, RAID_END_LINE_PX, RAID_END_LOSE_COLOR, RAID_END_PANEL_ALPHA, RAID_END_PANEL_TOP_Y, RAID_END_PANEL_W, RAID_END_TITLE_PX, RAID_END_WIN_COLOR, RAID_RETRY_JA, RAID_TO_TITLE_JA,
} from '../config/raid-hud-config';
import { HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { RAID_END_WIN, RAID_FLAGSHIP, type RaidWorld } from '../core/raid-types';
import { MenuButton } from './menu-ui';
import { raidEndLinesJa, raidEndTitleJa, type RaidEndCounts } from './raid-lines';

/** 板の中の余白・題と行の間・行とボタンの間・2 つのボタンの間（論理 px） */
const PAD = 24;
const TITLE_GAP = 20;
const BUTTON_GAP_Y = 24;
const BUTTON_GAP_X = 40;

/** 世界の記録から板の数（決着の後に 1 回） */
export function raidEndCountsOf(w: RaidWorld, stageNameJa: string): RaidEndCounts {
  let boatsSunk = 0;
  for (const b of w.boats) if (!b.afloat) boatsSunk++;
  let alliesSunk = 0;
  for (const a of w.allies) if (!a.afloat) alliesSunk++;
  const flag = w.ships[RAID_FLAGSHIP]!;
  return {
    stage: w.setup.stage.n, stageNameJa, doctrine: w.doctrine, autoPick: w.autoPick, endS: w.endS, flagHits: flag.hitsTaken, flagHitsToSink: flag.kit.hitsToSink, fired: w.torpedoesFired, hits: w.torpedoHits,
    shotDown: w.torpedoesShotDown, escortsSunk: w.escortsSunk, escorts: w.ships.length - 1, boatsSunk, boats: w.boats.length, alliesSunk, allies: w.allies.length,
  };
}

export class RaidEndPanel {
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly buttons: MenuButton[] = [];

  constructor(scene: Phaser.Scene, w: RaidWorld, stageNameJa: string, onRetry: () => void, onTitle: () => void) {
    const lines = raidEndLinesJa(raidEndCountsOf(w, stageNameJa));
    const x0 = GAME_WIDTH / 2 - RAID_END_PANEL_W / 2;
    const y0 = RAID_END_PANEL_TOP_Y;
    const linesY = y0 + PAD + RAID_END_TITLE_PX + TITLE_GAP;
    const buttonsY = linesY + lines.length * (RAID_END_LINE_PX + RAID_END_LINE_GAP) + BUTTON_GAP_Y - RAID_END_LINE_GAP;
    const h = buttonsY + RESULT_BUTTON_H + PAD - y0;
    // 板の黒は HUD と同じ深さ（後に作る＝先に作った HUD の物の上・後に作るボタンの下。Phaser の深さの並べ替えは同じ深さなら作った順）。下の操作に指を通さない
    this.objs.push(scene.add.rectangle(x0, y0, RAID_END_PANEL_W, h, 0x000000, RAID_END_PANEL_ALPHA).setOrigin(0, 0).setDepth(DEPTH.hud).setInteractive());
    const win = w.end === RAID_END_WIN;
    this.objs.push(scene.add.text(GAME_WIDTH / 2, y0 + PAD, raidEndTitleJa(w.end, w.magazineBoom), hudTextStyle(RAID_END_TITLE_PX, win ? RAID_END_WIN_COLOR : RAID_END_LOSE_COLOR)).setOrigin(0.5, 0).setDepth(DEPTH.hud + 1));
    lines.forEach((l, i) => {
      this.objs.push(scene.add.text(GAME_WIDTH / 2, linesY + i * (RAID_END_LINE_PX + RAID_END_LINE_GAP), l, hudTextStyle(RAID_END_LINE_PX, HUD_COLOR_STRONG)).setOrigin(0.5, 0).setDepth(DEPTH.hud + 1));
    });
    const bw = (RAID_END_PANEL_W - 2 * PAD - BUTTON_GAP_X) / 2;
    const spec = (x: number, title: string) => ({ x, y: buttonsY, w: bw, h: RESULT_BUTTON_H, title, titlePx: RESULT_BUTTON_PX, align: 'center' as const });
    this.buttons.push(new MenuButton(scene, spec(x0 + PAD, RAID_TO_TITLE_JA), onTitle));
    this.buttons.push(new MenuButton(scene, spec(x0 + PAD + bw + BUTTON_GAP_X, RAID_RETRY_JA), onRetry));
  }

  destroy(): void {
    for (const o of this.objs) o.destroy();
    for (const b of this.buttons) b.destroy();
    this.objs.length = 0;
    this.buttons.length = 0;
  }
}
