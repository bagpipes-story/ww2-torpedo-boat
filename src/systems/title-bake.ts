// 選択画面で、見ている任務の絵（礁・壕・沿岸砲・陸）を先に作り始める（v0.13.17。assets/mission-art の列＝出撃準備の画面が同じ仕事を続ける）。数秒眺めてから出撃する人には、陸の焼けていない所がほとんど見えない。
// 邪魔をしない: 起動の後の絵の列（assets/fx-art-queue）が済み・一枚絵を描いても替えてもいない・指が離れていて・同じ任務を TITLE_BAKE_WAIT_MS 見ている時だけ、1 コマの余りで進める。
// 任務を替えると時計だけ戻す（払って次々見る間は何も作らない。前の任務の仕事と絵は、次の任務の用意が捨てる＝持つ陸は 1 つまで）。岸の無い任務では何もしない（できた絵を残す）。
import type Phaser from 'phaser';
import { fxArtDone } from '../assets/fx-art-queue';
import { landShores } from '../assets/land-source';
import { prepareMissionArt, stepMissionArt } from '../assets/mission-art';
import { debugSetupOptions } from '../config/debug-setup';
import { REGISTRY_KEY_PENDING_SORTIE, sortieSeed } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { TITLE_BAKE, TITLE_BAKE_BUSY_MS, TITLE_BAKE_WAIT_MS } from '../config/mission-art-config';
import { rollRaid, seedForBriefing } from '../core/sortie';
import { frameRoomMs, frameSpentMs } from './frame-clock';
import { buildWorldSetup } from './world-setup';

export class TitleBake {
  private key = '';
  private waitedMs = 0;
  private state: 'wait' | 'bake' | 'rest' = 'wait';
  /** 先に引いておいた夜の種（砲台の場所は夜ごとに少し違う＝出撃準備と同じ夜の岸を焼く） */
  private readonly seeds = new Map<string, number>();

  constructor(private readonly scene: Phaser.Scene, private readonly data: GameData) {}

  /** 任務 id で次に開く夜の種（保留の夜があればその種。scenes/title-scene の open も同じ物を使う） */
  seedFor(id: string): number {
    let fresh = this.seeds.get(id);
    if (fresh === undefined) this.seeds.set(id, (fresh = sortieSeed()));
    return seedForBriefing(this.scene.registry.get(REGISTRY_KEY_PENDING_SORTIE), id, fresh);
  }

  /** 毎フレーム: 選んでいる任務 id・難易度 hard・画面が忙しい（一枚絵の仕事・指）か */
  update(deltaMs: number, id: string, hard: boolean, busy: boolean): void {
    const key = hard ? `${id}+` : id;
    if (key !== this.key) {
      this.key = key;
      this.waitedMs = 0;
      this.state = 'wait';
    }
    if (this.state === 'rest' || busy || !fxArtDone(this.scene.game)) return;
    if (this.state === 'wait') {
      this.waitedMs += deltaMs;
      if (this.waitedMs < TITLE_BAKE_WAIT_MS) return;
      const setup = buildWorldSetup(this.data, id, debugSetupOptions(rollRaid(id, this.seedFor(id), null, 'none', hard), hard));
      this.state = landShores(setup).length > 0 ? 'bake' : 'rest';
      if (this.state === 'bake') prepareMissionArt(this.scene, setup);
      return;
    }
    if (frameSpentMs() > TITLE_BAKE_BUSY_MS) return;
    if (!stepMissionArt(this.scene, frameRoomMs(TITLE_BAKE))) this.state = 'rest';
  }
}
