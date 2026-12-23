// 出撃準備の部品が分け合う物（v0.13.5）: シーン・置き方・中身・印のシート・入りの動き。部品（ui/briefing-left・briefing-console・briefing-rail・briefing-chart-view）はここから読んで物を作るだけ。
import type Phaser from 'phaser';
import type { BriefGlyph } from '../assets/briefing-glyphs';
import type { GlyphSheet } from '../assets/briefing-art';
import type { EntrySpec } from '../config/briefing-layout-config';
import type { BriefView, MoonGlyph } from './briefing-typeset';
import type { ChartModel } from './briefing-chart-model';
import type { ChartWords } from './briefing-chart-plan';
import type { BriefEntry, EntryItem } from './briefing-entry';
import type { BriefLayout, RaidTexts } from './briefing-layout';

export interface BriefTag {
  text: string;
  color: number;
}
/** 画面の中身（シーンが今の言語で作る） */
export interface BriefContent {
  missionId: string;
  view: BriefView;
  title: string;
  date: string;
  /** 区切り ＋ 場所 */
  place: string;
  tags: readonly BriefTag[];
  trophy: string;
  history: string;
  historyLabel: string;
  moon: MoonGlyph;
  /** 成功の最後の括弧の印（帰投の輪・壕） */
  ringGlyph: BriefGlyph;
  /** 危険の項目ごとの id（view.hazards と同じ並び。「なし」の時は空） */
  hazardIds: readonly string[];
  /** 敵の行ごとの id（view.enemy と同じ並び） */
  enemyIds: readonly string[];
  chart: ChartModel;
  chartWords: ChartWords;
  loadout: boolean;
  raid: RaidTexts | null;
}

export interface BriefStage {
  scene: Phaser.Scene;
  data: BriefContent;
  layout: BriefLayout;
  sheet: GlyphSheet;
  entry: BriefEntry;
}

/** make の中で作った物をまとめて 1 つの段に入れる（作った物はシーンの列の後ろに並ぶ） */
export function stageBlock<T>(s: BriefStage, spec: EntrySpec, make: () => T): T {
  const list = s.scene.children.list;
  const from = list.length;
  const r = make();
  s.entry.add(spec, list.slice(from) as EntryItem[]);
  return r;
}
