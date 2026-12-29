// Briefing（出撃準備）: 任務の 6 行（目的・成功・月・敵・危険・条件）と史実、出撃前の港内空襲の 2 択、「出撃」（docs/02 §4・§6.8、v0.4.0）。v0.13.5 で Title の一枚絵の続きの画面に作り直した
// （組み立ては ui/briefing-view、文は ui/briefing-content、置き方は ui/briefing-layout。ここは規則とボタンだけ）。
// 数値は world-setup で Mission と同じに組む（?debug の上書き込み）。空襲は create で 1 回だけ振り（seed+4）、選んだ Sortie を Mission に渡す。
// update は画面の仕事 1 つ・入りの動き・絵の揺れと、任務の礁・陸・砲台・暴風の絵を 1 コマの余りで少しずつ（v0.13.2・v0.13.4・v0.13.17。出撃の瞬間に止まらないように）。
// v0.9.0 IP3: 史実モード × デフォルトで達成した任務だけ、任務名の右にトロフィー（IP5 から語は「ハード・史実・装備デフォルトで達成」）。
// v0.9.0 S1: 「出撃」の上に「装備: デフォルト／カスタム」（ストアが開いていて効く装着中の品がある時だけ。ui/briefing-loadout。IP1 から史実モードでも）。カスタムなら出撃に custom の印を付け、数値の行もその data で組む。
import Phaser from 'phaser';
import { prepareMissionArt, stepMissionArt } from '../assets/mission-art';
import { MISSION_ART_BRIEF, MISSION_ART_ENTRY, MISSION_ART_ENTRY_MS } from '../config/mission-art-config';
import { BRF_AMBER, BRF_BACK_PAD, BRF_BACK_PX, BRF_CTA_PX, BRF_CTA_WAIT_PX, BRF_ENTRY, BRF_MIN_PX, BRF_RAID_SUB_PX } from '../config/briefing-layout-config';
import { DEBUG_RAID_OVERRIDE, GAME_HEIGHT, GAME_WIDTH, PROTOTYPE_MISSION_ID, REGISTRY_KEY_DATA, REGISTRY_KEY_PENDING_SORTIE, RENDER_SCALE, SCENE_KEYS, sortieSeed } from '../config/game-config';
import { getGameData, getRaidParams } from '../config/game-data';
import { debugSetupOptions } from '../config/debug-setup';
import { getPrototypeMission } from '../config/mission-data';
import { BRIEF_BACK_JA, BRIEF_SORTIE_JA, BRIEF_SORTIE_WAIT_JA } from '../config/menu-config';
import { REGISTRY_KEY_HERO_CLOCK, REGISTRY_KEY_HERO_UNDER, TITLE_SKIN_GLASS, TITLE_SKIN_GOLD, type TitleSkin } from '../config/title-layout-config';
import { HOME_COLOR_TEXT, HUD_COLOR_STRONG, HUD_COLOR_WARN } from '../config/ui-config';
import { isEn, pick } from '../i18n/lang';
import { BRIEF_EN } from '../i18n/en/briefing';
import { RAID_DISPERSE, RAID_NONE, RAID_STAY, isBriefingInit, raidOutcomeText, raidOutcomeTextEn, rollRaid, type RaidParams, type Sortie } from '../core/sortie';
import { frameRoomMs } from '../systems/frame-clock';
import { buildWorldSetup } from '../systems/world-setup';
import { MenuButton, addBuildLabel } from '../ui/menu-ui';
import { sortieGameData } from '../config/custom-loadout';
import { briefingLoadout, briefingTrophy, sortieWithBriefingLoadout } from '../systems/sortie-loadout';
import { setStoreLoadoutMode } from '../systems/store-storage';
import { briefContent } from '../ui/briefing-content';
import { addLoadoutToggle } from '../ui/briefing-loadout';
import { addCtaGlow, addRaidCard, addRaidHead } from '../ui/briefing-rail';
import { cssColor } from '../ui/briefing-text';
import { BriefingView } from '../ui/briefing-view';
import { TitleHero, type HeroUnder } from '../ui/title-hero';

/** 「出撃」の 2 択を待つ間の見た目（硝子の地に琥珀の一言） */
const SKIN_WAIT: TitleSkin = { ...TITLE_SKIN_GLASS, subText: cssColor(BRF_AMBER) };

export class BriefingScene extends Phaser.Scene {
  /** この出撃（create で空襲を振る。ヘッドレスが読む） */
  sortie!: Sortie;
  private missionId = PROTOTYPE_MISSION_ID;
  private seed = 0;
  /** 難易度ハード（v0.4.5。Title から） */
  private hard = false;
  /** 史実モード（v0.5.2。Title の切り替え） */
  private historical = false;
  /** 装備の切り替えの作り直し（入りの動きを繰り返さない。v0.13.5） */
  private still = false;
  private raid: RaidParams | null = null;
  /** 2 択（[分散, 残る]。空襲の夜だけ） */
  private options: MenuButton[] = [];
  private go?: MenuButton;
  private back?: MenuButton;
  /** 装備の切り替え（v0.9.0 S1。出す時だけ） */
  private loadoutBtn?: MenuButton;
  /** 警報の札の見出し（選ぶと答えに替わる） */
  private outcome?: Phaser.GameObjects.Text;
  private view?: BriefingView;
  /** 画面を開いてからの ms（絵を作る仕事の控えめな間） */
  private artMs = 0;
  /** 次の画面でも一枚絵を使う（Title へ戻る・装備の切り替え）／海図も使う（装備の切り替え） */
  private keepPoster = false;
  private keepArt = false;
  /** 二重遷移の防止（同じフレームで 2 度 scene.start すると 2 つ起動する） */
  private leaving = false;

  constructor() {
    super(SCENE_KEYS.briefing);
  }

  init(d: unknown): void {
    // 呼ぶ側は必ず BriefingInit を渡す（Phaser は data を省くと前回の data を使い回す）。外れたら us_02・新しい seed
    const ok = isBriefingInit(d);
    this.missionId = ok ? d.missionId : PROTOTYPE_MISSION_ID;
    this.seed = ok ? d.seed : sortieSeed();
    this.hard = ok && d.hard;
    this.historical = ok && d.historical;
    this.still = ok && (d as { still?: unknown }).still === true;
    this.options = [];
    this.go = undefined;
    this.back = undefined;
    this.loadoutBtn = undefined;
    this.outcome = undefined;
    this.keepPoster = false;
    this.keepArt = false;
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2).setBackgroundColor('#04070d');
    this.leaving = false;
    const base = getGameData(this.registry, REGISTRY_KEY_DATA);
    const id = this.missionId;
    // 空襲を振ってから、Mission と同じ組み立て（?debug の上書き・今夜の揺らぎ込み。v0.4.6）。危険の行は今夜いるものだけ
    const p = getRaidParams(base, getPrototypeMission(base, id, this.hard));
    this.raid = p;
    // 装備（v0.9.0 S1）: カスタムを選んでいれば出撃に印を付け、数値の行もその data で（デフォルトは base そのもの・印なし＝v0.8.5 と同じ）
    const loadout = briefingLoadout(base, id, p !== null);
    this.sortie = sortieWithBriefingLoadout(rollRaid(id, this.seed, p, DEBUG_RAID_OVERRIDE, this.hard, this.historical), base, loadout);
    const data = sortieGameData(base, this.sortie);
    const setup = buildWorldSetup(data, id, debugSetupOptions(this.sortie, this.hard));

    prepareMissionArt(this, setup); // 礁・壕・沿岸砲・陸・暴風の絵を、読んでいる間に画面の裏で作る（選択画面の続き。assets/mission-art。update）
    this.artMs = this.still ? MISSION_ART_ENTRY_MS : 0;

    // 一枚絵は Title の続き（同じ絵・同じ時計・切り替わりの途中ならその続き。Result から来た時は後のコマで描いて浮かべる）
    const hero = new TitleHero(this, id, { briefing: true, t: Number(this.registry.get(REGISTRY_KEY_HERO_CLOCK) ?? 0), under: (this.registry.get(REGISTRY_KEY_HERO_UNDER) as HeroUnder | null | undefined) ?? null });
    this.registry.set(REGISTRY_KEY_HERO_UNDER, null); // 1 回だけ
    addBuildLabel(this);
    const content = briefContent({ data, missionId: id, hard: this.hard, setup, sortie: this.sortie, raid: p, loadout: loadout.show, trophy: briefingTrophy(base, id) });
    const view = (this.view = new BriefingView(this, hero, content, this.still));
    this.addButtons(view, base, loadout, content.raid);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const b of [...this.options, this.go, this.back, this.loadoutBtn]) b?.destroy();
      this.options = [];
      this.go = this.back = this.loadoutBtn = undefined;
      this.outcome = undefined;
      this.registry.set(REGISTRY_KEY_HERO_CLOCK, this.keepPoster ? hero.clock : 0);
      view.destroy(this.keepArt);
      hero.destroy(this.keepPoster ? id : undefined);
      this.view = undefined;
    });
  }

  /** ボタン: 「出撃」・港内空襲の 2 択（空襲の夜だけ）・装備・「← 任務一覧」 */
  private addButtons(view: BriefingView, base: ReturnType<typeof getGameData>, loadout: ReturnType<typeof briefingLoadout>, raid: ReturnType<typeof briefContent>['raid']): void {
    const l = view.stage.layout;
    const { rail } = l;
    const s = this.sortie;
    const waiting = s.raid && s.choice === RAID_NONE;
    if (!waiting) addCtaGlow(view.stage);
    const goSpec = { ...rail.cta, title: pick(BRIEF_SORTIE_JA, BRIEF_EN.sortie), titlePx: BRF_CTA_PX, sub: waiting ? pick(BRIEF_SORTIE_WAIT_JA, BRIEF_EN.sortieWait) : '', subPx: BRF_CTA_WAIT_PX, align: 'center' as const, skin: waiting ? SKIN_WAIT : TITLE_SKIN_GOLD, stack: true };
    this.go = view.block(BRF_ENTRY.cta, () => new MenuButton(this, goSpec, () => this.sortieNow()));
    if (waiting) this.go.setEnabled(false); // 入りの段が覚えた濃さ 1 へ戻す＝押せない間も「先に 2 択を選ぶ」が読める
    const card = rail.raid;
    if (raid && card) {
      view.block(BRF_ENTRY.raid, () => {
        addRaidCard(view.stage, card);
        this.outcome = addRaidHead(this, card, raid.heads[0]!);
        [RAID_DISPERSE, RAID_STAY].forEach((c, i) => {
          const spec = { ...(i === 0 ? card.a : card.b), title: raid.titles[i]!, titlePx: card.titlePx, sub: card.subs[i]!, subPx: BRF_RAID_SUB_PX, align: 'center' as const, skin: TITLE_SKIN_GLASS, padX: 5, fitPx: BRF_MIN_PX, stack: true };
          this.options.push(new MenuButton(this, spec, () => this.choose(c)));
        });
      });
    }
    this.loadoutBtn = view.block(BRF_ENTRY.loadout, () => addLoadoutToggle(this, base, loadout, rail.loadout, this.still, (custom) => {
      if (this.leaving) return;
      this.leaving = this.keepPoster = this.keepArt = true;
      setStoreLoadoutMode(base, custom ? 'custom' : 'default');
      this.scene.restart({ missionId: this.missionId, seed: this.seed, hard: this.hard, historical: this.historical, still: true }); // 同じ夜（seed）で数値の行を組み直す
    }));
    // 任務一覧へ（選ぶ前だけ。registry の保留は残すので、同じ任務を選び直すと同じ夜）
    this.back = new MenuButton(this, { ...l.back, title: pick(BRIEF_BACK_JA, BRIEF_EN.back), titlePx: BRF_BACK_PX, align: 'center', skin: TITLE_SKIN_GLASS, padX: BRF_BACK_PAD }, () => {
      if (this.leaving) return;
      this.leaving = this.keepPoster = true;
      this.scene.start(SCENE_KEYS.title);
    });
  }

  /** 画面の仕事と動き（v0.13.5）→ 残った時間で任務の絵（v0.13.17。入りの動きの間は控えめに） */
  override update(_time: number, deltaMs: number): void {
    this.view?.update(deltaMs);
    this.artMs += deltaMs;
    stepMissionArt(this, frameRoomMs(this.artMs < MISSION_ART_ENTRY_MS ? MISSION_ART_ENTRY : MISSION_ART_BRIEF));
  }

  /** 空襲の 2 択（空襲の夜に 1 回だけ。ヘッドレスからも呼べる） */
  choose(c: number): void {
    const s = this.sortie;
    const p = this.raid;
    const view = this.view;
    const card = view?.stage.layout.rail.raid;
    if (!p || !view || !card || !s.raid || s.choice !== RAID_NONE || (c !== RAID_DISPERSE && c !== RAID_STAY)) return;
    view.finish(); // 入りの途中なら終わらせる（この後で濃さを変える）
    s.choice = c;
    const color = c === RAID_DISPERSE ? HUD_COLOR_STRONG : s.stayHit ? HUD_COLOR_WARN : HOME_COLOR_TEXT;
    this.outcome?.destroy();
    this.outcome = addRaidHead(this, card, isEn() ? raidOutcomeTextEn(s, p) : raidOutcomeText(s, p), color);
    this.options[c - 1]?.setSelected(true);
    this.options[2 - c]?.setEnabled(false);
    this.back?.setEnabled(false);
    addCtaGlow(view.stage);
    this.go?.setEnabled(true);
    this.go?.setSub('');
    this.go?.setSkin(TITLE_SKIN_GOLD);
  }

  /** 出撃（空襲の夜は選んだ後だけ）: 保留を消して Mission へ */
  private sortieNow(): void {
    if (this.leaving) return;
    if (this.sortie.raid && this.sortie.choice === RAID_NONE) return;
    this.leaving = true;
    this.registry.set(REGISTRY_KEY_PENDING_SORTIE, null);
    this.scene.start(SCENE_KEYS.mission, this.sortie);
  }
}
