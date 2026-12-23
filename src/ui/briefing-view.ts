// 出撃準備の画面の組み立て（v0.13.5）: 一枚絵（Title の絵をそのまま使い、カメラが寄る）・暗がり・左の列・右の柱・計器を、1 コマに 1 つずつの仕事で作り（初めのコマは頭と題と目的と灯りだけ）、入りの動きに入れる。
// ボタンと規則はシーン（scenes/briefing-scene）が持つ。update は仕事を 1 つ・動き・絵だけで、終わった後は絵の揺れだけ（§7）。
import type Phaser from 'phaser';
import { GlyphSheet, beginBriefTextures, briefImage, dropBriefTextures } from '../assets/briefing-art';
import { recogLength } from '../assets/briefing-recog';
import { paintScrim } from '../assets/briefing-scrim';
import { posterOf } from '../assets/poster-paint';
import { BRF_CAMERA_MS, BRF_CUP_LABEL_DX, BRF_DEPTH_SCRIM, BRF_X, type EntrySpec } from '../config/briefing-layout-config';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/game-config';
import { addRailPanel, chartJobs } from './briefing-chart-view';
import { addFigures, addGauge, addHairline, addNotes, consoleGlyphs } from './briefing-console';
import { BriefEntry, easeInOutCubic } from './briefing-entry';
import { briefHeroFrame, briefMoonVeil } from './briefing-hero-frame';
import { briefLayout } from './briefing-layout';
import { addGoal, addHeadLine, addSuccessAndHazards, addTitle, addTrophy, leftGlyphs } from './briefing-left';
import { addEnemyList } from './briefing-rail';
import { stageBlock, type BriefContent, type BriefStage } from './briefing-stage';
import { titleFrame, type TitleHero } from './title-hero';
import { titleEm } from './title-layout';

export class BriefingView {
  readonly stage: BriefStage;
  private readonly jobs: (() => void)[];

  /** still = 装備の切り替えの作り直し（動かさず、全部を 1 回で作る） */
  constructor(scene: Phaser.Scene, private readonly hero: TitleHero, data: BriefContent, still: boolean) {
    const layout = briefLayout(GAME_WIDTH, {
      view: data.view, title: data.title, trophy: data.trophy, history: data.history, historyLabel: data.historyLabel, loadout: data.loadout, shipLengths: data.enemyIds.map(recogLength), raid: data.raid,
    });
    // 海図・印・暗がりの中身が前と同じなら（装備の切り替え）描いた絵を使い回す
    beginBriefTextures(scene, JSON.stringify([data.chart, data.chartWords, layout.rail, layout.L, layout.console.hairY, layout.cupX, data.moon, data.hazardIds, data.enemyIds, data.view.notes, data.view.weapon, layout.console.notePx, layout.console.bars.ys]));
    const s: BriefStage = (this.stage = { scene, data, layout, sheet: new GlyphSheet(scene, 'glyphs'), entry: new BriefEntry(still) });
    leftGlyphs(s);
    consoleGlyphs(s);
    this.addScrim(s);
    this.moveCamera(s);
    addHeadLine(s);
    addTitle(s);
    addGoal(s);
    this.jobs = [
      () => s.sheet.build(),
      () => { addSuccessAndHazards(s); addHairline(s); },
      () => addRailPanel(s),
      ...chartJobs(s),
      () => addEnemyList(s),
      () => addGauge(s),
      () => addFigures(s),
      () => { addNotes(s); addTrophy(s); },
    ];
    if (still) while (this.step());
  }

  /** シーンが作る物（ボタンなど）を入りの段に入れる */
  block<T>(spec: EntrySpec, make: () => T): T {
    return stageBlock(this.stage, spec, make);
  }

  update(dtMs: number): void {
    const busy = this.step();
    this.stage.entry.update(dtMs);
    this.hero.update(dtMs, !busy);
  }

  /** 残りの仕事と動きを終わりまで（空襲の 2 択を選ぶ前・画面写し） */
  finish(): void {
    while (this.step());
    this.stage.entry.finish();
  }

  /** 絵のテクスチャを消す（keep = 装備の切り替えで作り直す時は残す） */
  destroy(keep: boolean): void {
    this.jobs.length = 0;
    if (!keep) dropBriefTextures(this.stage.scene);
  }

  /** 仕事を 1 つ。まだあったか */
  private step(): boolean {
    const f = this.jobs.shift();
    f?.();
    return f !== undefined;
  }

  private addScrim(s: BriefStage): void {
    const { layout, data } = s;
    const cup = data.trophy === '' ? null : { x: layout.cupX, w: BRF_CUP_LABEL_DX + titleEm(data.trophy) * layout.cupPx };
    const { pal, spec: art } = posterOf(data.missionId);
    const moon = briefMoonVeil(art.moon, briefHeroFrame(data.missionId, layout), cup ? cup.x + cup.w : BRF_X + titleEm(data.title) * layout.titlePx);
    briefImage(s.scene, 'scrim', 0, 0, GAME_WIDTH, GAME_HEIGHT, (c) => paintScrim(c, { W: GAME_WIDTH, H: GAME_HEIGHT, L: layout.L, hairY: layout.console.hairY, railX: layout.rail.cta.x, day: pal.day === true, cup, moon }), 0.25).setDepth(BRF_DEPTH_SCRIM);
  }

  /** Title の置き方から、この画面の置き方へ寄る */
  private moveCamera(s: BriefStage): void {
    const f = this.hero.frame;
    const a = titleFrame();
    const b = briefHeroFrame(s.data.missionId, s.layout);
    s.entry.motion(0, BRF_CAMERA_MS, (u) => {
      const e = easeInOutCubic(u);
      f.z = a.z + (b.z - a.z) * e;
      f.ox = a.ox + (b.ox - a.ox) * e;
      f.oy = a.oy + (b.oy - a.oy) * e;
    });
  }
}
