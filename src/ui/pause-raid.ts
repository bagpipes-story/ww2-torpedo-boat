// 一時停止の画面の殴り込みの中身（v0.13.12）: 左に面の名・旗艦（撃沈まであと何本と帯）・状態の升・効いている全体方針とその説明、右に今の戦況の図、下の段の上に全体方針の札 5 枚（ユーザーの決め U-A2
// 「方針は出撃前の編成の画面と一時停止の画面で変える」。札は編成の画面と同じ ui/raid-doctrine-cards）。押すと戦闘の持ち主の setDoctrine（世界は止まっている＝次の固定ステップから寄る前の隊の役が替わる）。
import type Phaser from 'phaser';
import { paintRaidMap } from '../assets/pause-art';
import { storePiece, type StoreArtQueue } from '../assets/store-art-queue';
import { GAME_WIDTH, REGISTRY_KEY_DATA } from '../config/game-config';
import { getGameData } from '../config/game-data';
import { PAUSE_COLOR, PAUSE_DOCTRINE_JA, PAUSE_DOCTRINE_NOTE as DN, PAUSE_DOCTRINE_NOTE_JA, PAUSE_FLAG_JA, PAUSE_MAP_JA, PAUSE_RAID as R, PAUSE_X, pauseDoctrineRect, pauseLeftW } from '../config/pause-config';
import { REGISTRY_KEY_RAID } from '../config/raid-hud-config';
import { STAGE_COL } from '../config/store-stage-config';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_IDS, raidStageNameJa } from '../core/raid-data';
import { RAID_FLAGSHIP } from '../core/raid-types';
import { PAUSE_EN } from '../i18n/en/pause';
import { RAID_DOCTRINE_DESC_EN, RAID_DOCTRINE_EN, raidFlagshipClassEn } from '../i18n/en/raid';
import { isEn, pick } from '../i18n/lang';
import type { RaidBattle } from '../systems/raid-battle';
import { pauseBar, pauseCells, pauseHead, pauseNum, pausePanel } from './pause-parts';
import { raidPauseMap } from './pause-raid-map';
import { raidCells } from './pause-status';
import { RaidDoctrineCards } from './raid-doctrine-cards';
import { RAID_DOCTRINE_JA, raidDoctrineLineJa, raidStageJa } from './raid-lines';
import { raidDoctrineLineEn, raidStageEn, raidStageNameEn } from './raid-lines-en';
import { RAID_DOCTRINE_DESC_JA, raidEnemyNameJa } from './raid-menu-texts';
import { wrapPara } from './store-info-layout';
import { StoreLabel } from './store-label';

export class PauseRaid {
  private readonly cards: RaidDoctrineCards;
  private readonly head: StoreLabel;
  /** 説明（字の段ごとに 1 つ） */
  private readonly desc: readonly StoreLabel[];
  private readonly w = pauseLeftW(GAME_WIDTH);

  /** 止めた戦闘（Registry の REGISTRY_KEY_RAID）があれば作る */
  static of(scene: Phaser.Scene, art: StoreArtQueue, title: string, note: string): PauseRaid | null {
    const b = scene.registry.get(REGISTRY_KEY_RAID) as RaidBattle | undefined;
    return b ? new PauseRaid(scene, art, b, title, note) : null;
  }

  private constructor(scene: Phaser.Scene, art: StoreArtQueue, private readonly battle: RaidBattle, title: string, note: string) {
    const w = battle.w;
    const n = w.setup.stage.n;
    const rules = w.setup.rules;
    pauseHead(scene, title, note, isEn() ? raidStageEn(n, raidStageNameEn(rules, n)) : raidStageJa(n, raidStageNameJa(rules, n)));
    // 旗艦: あと何本で沈むか（HUD の「旗艦に命中 N/M」と同じ数）
    const f = w.ships[RAID_FLAGSHIP]!;
    const need = f.kit.hitsToSink;
    const left = f.sinking ? 0 : Math.max(1, need - f.hitsTaken);
    const id = f.kit.enemyId;
    new StoreLabel(scene, PAUSE_X, R.flagY, R.flagPx, STAGE_COL.gold, { bold: true }).set(isEn() ? PAUSE_EN.flag(raidFlagshipClassEn(id), left) : PAUSE_FLAG_JA(raidEnemyNameJa(getGameData(scene.registry, REGISTRY_KEY_DATA), id), left), this.w);
    pauseBar(scene, PAUSE_X, R.barY, this.w - 16, R.barH, { k: 1 - left / need, color: PAUSE_COLOR.flag });
    pauseCells(scene, raidCells(w), R.gridY, R.rowH);
    this.head = new StoreLabel(scene, PAUSE_X, R.docY, R.docPx, STAGE_COL.amber, { bold: true });
    this.desc = R.descPx.map((px) => new StoreLabel(scene, PAUSE_X, R.docY + R.descDy, px, STAGE_COL.body, { lineH: px * R.descLhK }));

    const words = pick(PAUSE_MAP_JA, PAUSE_EN.map);
    const a = battle.anchor;
    const dist = Math.hypot(f.state.x - a.x, f.state.y - a.y);
    pausePanel(scene, art, true, words.head, f.sinking ? '' : words.flag(pauseNum(Math.ceil(dist / 50) * 50)), words.note, (cw, ch, k) => {
      const m = raidPauseMap(w, battle.boarded, cw, ch);
      return storePiece(scene, 'pause-map', cw, ch, k, (ctx) => [() => paintRaidMap(ctx, m, cw, ch)]);
    });

    const enabled = rules.doctrines.enabled;
    const ids = RAID_DOCTRINE_IDS.map((_, d) => d).filter((d) => enabled.includes(RAID_DOCTRINE_IDS[d]!));
    this.cards = new RaidDoctrineCards(scene, art, ids, (i) => pauseDoctrineRect(i, ids.length, GAME_WIDTH), (d) => this.pick(d));
    new StoreLabel(scene, GAME_WIDTH / 2, DN.y, DN.px, STAGE_COL.soft, { align: 'center', v: 'mid' }).set(pick(PAUSE_DOCTRINE_NOTE_JA, PAUSE_EN.doctrineNote));
    this.refresh();
  }

  /** 札のボタン（道具が押す。並びは data の enabled） */
  get buttons(): RaidDoctrineCards['buttons'] {
    return this.cards.buttons;
  }

  private pick(d: number): void {
    this.battle.setDoctrine(d);
    this.refresh();
  }

  /** 効いている方針の札と、その名と説明（自動は今選んでいる方針も） */
  private refresh(): void {
    const { doctrine: d, autoPick } = this.battle.w;
    const auto = pick(RAID_DOCTRINE_JA, RAID_DOCTRINE_EN)[autoPick] ?? '';
    this.cards.set(d, d === RAID_DOCTRINE_AUTO ? auto : '');
    this.head.set(isEn() ? PAUSE_EN.doctrine(raidDoctrineLineEn(d, autoPick)) : PAUSE_DOCTRINE_JA(raidDoctrineLineJa(d, autoPick)), this.w);
    const text = pick(RAID_DOCTRINE_DESC_JA, RAID_DOCTRINE_DESC_EN)[d === RAID_DOCTRINE_AUTO ? autoPick : d] ?? '';
    let shown = false;
    R.descPx.forEach((px, i) => {
      const lines = wrapPara(text, px, this.w);
      const fits = R.docY + R.descDy + lines.length * px * R.descLhK <= R.descBottom || i === R.descPx.length - 1;
      this.desc[i]!.set(!shown && fits ? lines.join('\n') : '');
      if (fits) shown = true;
    });
  }

  destroy(): void {
    this.cards.destroy();
  }
}
