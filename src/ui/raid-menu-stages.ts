// 殴り込みの編成の画面の左上の面の帯（v0.13.11）: ◀・番号の札 4〜5 枚（今の面を真ん中に寄せる。勝った面は ✓・届いた面は未勝利・まだの面は錠）・▶。札を押せばその面へ飛べる。
// 物は作る時に 1 回。面を替えた時だけ札の番号と印を替える（§7）。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { PATH_MARK, markRef } from '../assets/store-path-paint';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import {
  RAID_MENU_ARROW_NEXT_JA, RAID_MENU_ARROW_PREV_JA, RAID_MENU_ARROW_PX, RAID_MENU_NODE as N, RAID_MENU_NOT_WON_JA, RAID_MENU_SKIN_GLASS, RAID_MENU_SKIN_OFF, RAID_MENU_SKIN_PICK, RAID_MENU_WON_JA, raidMenuFirstNode,
  raidMenuStageRects,
} from '../config/raid-menu-config';
import { STAGE_COL } from '../config/store-stage-config';
import { pick } from '../i18n/lang';
import { RAID_MENU_EN } from '../i18n/en/raid';
import { MenuButton } from './menu-ui';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';

interface Node {
  readonly btn: MenuButton;
  readonly num: StoreLabel;
  readonly state: StoreLabel;
  readonly mark: StorePic;
  readonly cx: number;
  stage: number;
}

export class RaidMenuStages {
  readonly prev: MenuButton;
  readonly next: MenuButton;
  readonly nodes: Node[] = [];

  /** onStage は面の番号（届いた面の内かは呼ぶ側が見る） */
  constructor(scene: Phaser.Scene, art: StoreArtQueue, private readonly reached: number, onStage: (n: number) => void, step: (d: 1 | -1) => void) {
    const r = raidMenuStageRects(GAME_WIDTH);
    const arrow = (at: typeof r.prev, title: string, d: 1 | -1): MenuButton => new MenuButton(scene, { ...at, title, titlePx: RAID_MENU_ARROW_PX, align: 'center', padX: 4, skin: RAID_MENU_SKIN_GLASS }, () => step(d));
    this.prev = arrow(r.prev, RAID_MENU_ARROW_PREV_JA, -1);
    r.nodes.forEach((q, i) => {
      const node: Node = {
        btn: new MenuButton(scene, { ...q, title: '', titlePx: N.numPx, align: 'center', bare: true, skin: RAID_MENU_SKIN_GLASS, name: `stage-node-${i}` }, () => onStage(node.stage)),
        num: new StoreLabel(scene, q.x + q.w / 2, q.y + N.numY, N.numPx, STAGE_COL.text, { bold: true, align: 'center', v: 'mid' }),
        state: new StoreLabel(scene, q.x + q.w / 2, q.y + N.stateY, N.statePx, STAGE_COL.soft, { align: 'center', v: 'mid' }),
        mark: new StorePic(scene, art, q.x + q.w / 2, q.y + N.stateY, DEPTH.hud + 1),
        cx: q.x + q.w / 2, stage: 0,
      };
      this.nodes.push(node);
    });
    this.next = arrow(r.next, RAID_MENU_ARROW_NEXT_JA, 1);
  }

  /** 今の面: 札を並べ直す */
  set(stage: number): void {
    const first = raidMenuFirstNode(stage, this.nodes.length);
    this.nodes.forEach((n, i) => {
      const s = first + i;
      const open = s <= this.reached;
      const on = s === stage;
      const won = s < this.reached;
      n.stage = s;
      n.btn.setSkin(on ? RAID_MENU_SKIN_PICK : open ? RAID_MENU_SKIN_GLASS : RAID_MENU_SKIN_OFF);
      n.btn.setSelected(on);
      n.btn.setEnabled(open);
      n.num.set(String(s), Infinity, 0, on ? STAGE_COL.points : open ? STAGE_COL.text : STAGE_COL.dim);
      const word = won ? pick(RAID_MENU_WON_JA, RAID_MENU_EN.won) : open ? pick(RAID_MENU_NOT_WON_JA, RAID_MENU_EN.notWon) : '';
      n.state.set(word, raidMenuStageRects(GAME_WIDTH).nodes[i]!.w - 6 - (won ? 18 : 0), 0.9, won ? STAGE_COL.blue : on ? STAGE_COL.amber : STAGE_COL.soft);
      n.state.move(n.cx + (won ? 9 : 0));
      const id = won ? 'check' : 'lock';
      n.mark.set(markRef(id), (img) => void img.setDisplaySize(PATH_MARK[id].w * 0.8, PATH_MARK[id].h * 0.8));
      n.mark.img.setPosition(won ? n.cx - n.state.width / 2 - 3 : n.cx, n.mark.img.y).setTint(won ? 0x8fc8ff : 0x8fa9c2);
      n.mark.show(won || !open).alpha(won ? 1 : N.lockA);
    });
    this.prev.setEnabled(stage > 1);
    this.next.setEnabled(stage < this.reached);
  }

  destroy(): void {
    this.prev.destroy();
    this.next.destroy();
    for (const n of this.nodes) {
      n.btn.destroy();
      n.num.destroy();
      n.state.destroy();
      n.mark.destroy();
    }
    this.nodes.length = 0;
  }
}
