// Briefing: 任務の 6 行（目的・成功・月・敵・危険・条件）と史実の 1 行、出撃前の港内空襲の 2 択、「出撃」（docs/02 §4・§6.8、v0.4.0）。
// 数値は world-setup で Mission と同じに組む（?debug の上書き込み）。空襲は create で 1 回だけ振り（seed+4）、選んだ Sortie を Mission に渡す。
// 静的な画面: 物体は create で 1 回だけ作る。変わるのは選択の 1 回だけ（§7）。update は任務の礁と浅瀬の絵を 1 コマに少しずつ作るだけ（v0.13.2。assets/shoal-art＝出撃の瞬間に止まらないように）。
// v0.9.0 IP3: 史実モード × デフォルトで達成した任務だけ、任務名の右にトロフィー（ui/briefing-trophy。IP5 から語は「ハード・史実・装備デフォルトで達成」）。
// v0.9.0 S1: 出撃の左に「装備: デフォルト／カスタム」（ストアが開いていて効く装着中の品がある時だけ。ui/briefing-loadout。IP1 から史実モードでも）。カスタムなら出撃に custom の印を付け、数値の行もその data で組む。
import Phaser from 'phaser';
import { prepareShoals, stepShoalPrep } from '../assets/shoal-art';
import { prepareStorm, stepStormPrep } from '../assets/storm-art';
import {
  DEBUG_RAID_OVERRIDE,
  DEPTH,
  GAME_HEIGHT,
  GAME_WIDTH,
  PROTOTYPE_MISSION_ID,
  REGISTRY_KEY_DATA,
  REGISTRY_KEY_PENDING_SORTIE,
  RENDER_SCALE,
  SCENE_KEYS,
  sortieSeed,
} from '../config/game-config';
import { getAimAssistLevels, getGameData, getRaidParams } from '../config/game-data';
import { debugSetupOptions } from '../config/debug-setup';
import { getPrototypeMission, hasHardVariant } from '../config/mission-data';
import { briefingRecordEn, enemyNameEn, enemyNameJa, getBriefingRecord, riskLabelEn, riskLabelJa } from '../config/briefing-data';
import {
  BRIEF_HISTORICAL_JA,
  BRIEF_BACK_H,
  BRIEF_BACK_JA,
  BRIEF_BACK_PX,
  BRIEF_BACK_W,
  BRIEF_BACK_X,
  BRIEF_BACK_Y,
  BRIEF_CALM_PX,
  BRIEF_CHOICE_GAP,
  BRIEF_CHOICE_H,
  BRIEF_CHOICE_TITLE_PX,
  BRIEF_CHOICE_W,
  BRIEF_CHOICE_Y,
  BRIEF_NOTE_GAP,
  BRIEF_NOTE_LABEL_JA,
  BRIEF_NOTE_PX,
  BRIEF_NOTE_PX_EN,
  BRIEF_OUTCOME_PX,
  BRIEF_OUTCOME_WRAP,
  BRIEF_OUTCOME_Y,
  BRIEF_RAID_PX,
  BRIEF_RAID_Y,
  BRIEF_ROW_GAP,
  BRIEF_ROW_PX,
  BRIEF_ROW_PX_EN,
  BRIEF_ROW_TOP,
  BRIEF_SORTIE_H,
  BRIEF_SORTIE_JA,
  BRIEF_SORTIE_PX,
  BRIEF_SORTIE_WAIT_JA,
  BRIEF_SORTIE_Y,
  BRIEF_SUB_BACK_GAP,
  BRIEF_SUB_PX,
  BRIEF_SUB_Y,
  BRIEF_TITLE_PX,
  BRIEF_TITLE_Y,
  BRIEF_VALUE_WRAP,
  BRIEF_VALUE_X,
  BRIEF_X,
  MENU_PRIMARY_W,
  MENU_PRIMARY_X,
} from '../config/menu-config';
import { HOME_COLOR_TEXT, HUD_COLOR, HUD_COLOR_STRONG, HUD_COLOR_WARN, hudTextStyle } from '../config/ui-config';
import { briefingRows, difficultyJa, formatDateJa } from '../core/briefing';
import { aimAssistStatusEn, aimAssistStatusJa } from '../core/progress';
import { briefingRowsEn } from '../core/briefing-en';
import { isEn, pick } from '../i18n/lang';
import { BRIEF_EN, BRIEF_LABELS_EN, RAID_EN, ptNameEn } from '../i18n/en/briefing';
import { SEP, dateEn } from '../i18n/en/format';
import {
  RAID_ALERT_JA,
  RAID_CALM_JA,
  RAID_DISPERSE,
  RAID_NONE,
  RAID_STAY,
  isBriefingInit,
  raidChoiceText,
  raidChoiceTextEn,
  raidOutcomeText,
  raidOutcomeTextEn,
  rollRaid,
  type RaidParams,
  type Sortie,
} from '../core/sortie';
import { leadMarkerEnabled, sortiesDone } from '../systems/progress-storage';
import { briefingNumbers, buildWorldSetup } from '../systems/world-setup';
import { ptLookOf } from '../config/pt-look-data';
import { MenuButton, addBuildLabel, fitTextEn, menuWrapStyle } from '../ui/menu-ui';
import { sortieGameData } from '../config/custom-loadout';
import { briefingLoadout, briefingTrophy, sortieWithBriefingLoadout } from '../systems/sortie-loadout';
import { setStoreLoadoutMode } from '../systems/store-storage';
import { addLoadoutToggle } from '../ui/briefing-loadout';
import { addBriefingTrophy } from '../ui/briefing-trophy';

export class BriefingScene extends Phaser.Scene {
  /** この出撃（create で空襲を振る。ヘッドレスが読む） */
  sortie!: Sortie;
  private missionId = PROTOTYPE_MISSION_ID;
  private seed = 0;
  /** 難易度ハード（v0.4.5。Title から） */
  private hard = false;
  /** 史実モード（v0.5.2。Title の切り替え） */
  private historical = false;
  private raid: RaidParams | null = null;
  /** 2 択（[分散, 残る]。空襲の夜だけ） */
  private options: MenuButton[] = [];
  private go?: MenuButton;
  private back?: MenuButton;
  /** 装備の切り替え（v0.9.0 S1。出す時だけ） */
  private loadoutBtn?: MenuButton;
  private outcome?: Phaser.GameObjects.Text;
  /** 二重遷移の防止（同じフレームで 2 度 scene.start すると 2 つ起動する） */
  private leaving = false;

  constructor() {
    super(SCENE_KEYS.briefing);
  }

  init(d: unknown): void {
    // 呼ぶ側は必ず BriefingInit を渡す（Phaser は data を省くと前回の data を使い回す）。外れたら us_02・新しい seed
    if (isBriefingInit(d)) {
      this.missionId = d.missionId;
      this.seed = d.seed;
      this.hard = d.hard;
      this.historical = d.historical;
    } else {
      this.missionId = PROTOTYPE_MISSION_ID;
      this.seed = sortieSeed();
      this.hard = false;
      this.historical = false;
    }
    this.options = [];
    this.go = undefined;
    this.back = undefined;
    this.loadoutBtn = undefined;
    this.outcome = undefined;
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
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
    const recJa = { ...getBriefingRecord(data, id, this.hard), hazardIds: setup.hazardsTonight, absentHazardIds: setup.absentHazards };
    const rec = isEn() ? briefingRecordEn(data, recJa, this.hard) : recJa; // 英語は題・場所・目的・成功・史実メモ・月の言い換え（v0.11.0 S2）

    prepareShoals(this, setup.mission); // 礁と浅瀬の絵を読んでいる間に作る（v0.13.2。update）
    prepareStorm(this, setup.storm !== null); // 暴風の絵も（v0.13.4。礁の絵の後）

    addBuildLabel(this);
    const sub = isEn()
      ? `${dateEn(rec.date, 'long')}${SEP}${rec.place}${this.hard ? (hasHardVariant(data, id) ? BRIEF_EN.hard : BRIEF_EN.hardSame) : ''}${this.historical ? BRIEF_EN.historical : ''}`
      : `${formatDateJa(rec.date)} ・ ${rec.place}${difficultyJa(this.hard, hasHardVariant(data, id))}${this.historical ? BRIEF_HISTORICAL_JA : ''}`;
    fitTextEn(this.add.text(BRIEF_X, BRIEF_SUB_Y, sub, hudTextStyle(BRIEF_SUB_PX, HUD_COLOR)).setDepth(DEPTH.hud), BRIEF_BACK_X - BRIEF_SUB_BACK_GAP - BRIEF_X); // 英語の場所は長いので「← Missions」の手前まで縮める（0.8 倍まで）
    this.add.text(BRIEF_X, BRIEF_TITLE_Y, rec.titleJa, hudTextStyle(BRIEF_TITLE_PX, HUD_COLOR_STRONG)).setDepth(DEPTH.hud);
    addBriefingTrophy(this, briefingTrophy(base, id)); // 史実 × デフォルトで達成した任務だけ（v0.9.0 IP3。ほかは何も作らない）

    // 6 行: ラベルと値（値は折り返し、次の行は値の高さぶん下げる）。続けて史実の 1 行
    let y = BRIEF_ROW_TOP;
    // 条件の行に見越し点マーカーの解放の状態（v0.5.2。終えた任務の回数は localStorage。史実モードでは「なし」）
    const levels = getAimAssistLevels(data);
    // PT の隊の名（v0.8.5 S4。us_07 の「Sボート」の機銃の句）。英語は句も名も英語（v0.11.0 S2。行は core/briefing-en、字は 1 段小さく）
    const nums = isEn()
      ? briefingNumbers(setup, aimAssistStatusEn(levels, sortiesDone(), this.historical, leadMarkerEnabled()), ptNameEn(setup.mission.enemyId))
      : briefingNumbers(setup, aimAssistStatusJa(levels, sortiesDone(), this.historical, leadMarkerEnabled()), ptLookOf(data, setup.mission.enemyId).nameJa);
    const rows = isEn() ? briefingRowsEn(rec, nums, (e) => enemyNameEn(data, e), (h) => riskLabelEn(data, h)) : briefingRows(rec, nums, (e) => enemyNameJa(data, e), (h) => riskLabelJa(data, h));
    const rowPx = pick(BRIEF_ROW_PX, BRIEF_ROW_PX_EN);
    const notePx = pick(BRIEF_NOTE_PX, BRIEF_NOTE_PX_EN);
    for (const r of rows) {
      this.add.text(BRIEF_X, y, r.label, hudTextStyle(rowPx, HUD_COLOR)).setDepth(DEPTH.hud);
      const v = this.add.text(BRIEF_VALUE_X, y, r.text, menuWrapStyle(rowPx, HUD_COLOR_STRONG, BRIEF_VALUE_WRAP)).setDepth(DEPTH.hud);
      y += v.height + BRIEF_ROW_GAP;
    }
    y += BRIEF_NOTE_GAP;
    this.add.text(BRIEF_X, y, pick(BRIEF_NOTE_LABEL_JA, BRIEF_LABELS_EN.note), hudTextStyle(notePx, HUD_COLOR)).setDepth(DEPTH.hud);
    this.add.text(BRIEF_VALUE_X, y, rec.noteJa, menuWrapStyle(notePx, HUD_COLOR, BRIEF_VALUE_WRAP)).setDepth(DEPTH.hud);

    // 出撃前の港内空襲（任務の危険にあるときだけ）: 空襲の夜は 2 択、そうでなければ「異状なし」
    const s = this.sortie;
    if (p) {
      if (s.raid) {
        this.add.text(BRIEF_X, BRIEF_RAID_Y, pick(RAID_ALERT_JA, RAID_EN.alert), hudTextStyle(BRIEF_RAID_PX, HUD_COLOR_WARN)).setDepth(DEPTH.hud);
        [RAID_DISPERSE, RAID_STAY].forEach((c, i) => {
          const t = isEn() ? raidChoiceTextEn(p, c) : raidChoiceText(p, c);
          const spec = {
            x: BRIEF_X + i * (BRIEF_CHOICE_W + BRIEF_CHOICE_GAP),
            y: BRIEF_CHOICE_Y,
            w: BRIEF_CHOICE_W,
            h: BRIEF_CHOICE_H,
            title: t.title,
            titlePx: BRIEF_CHOICE_TITLE_PX,
            sub: t.detail,
            align: 'center' as const,
          };
          this.options.push(new MenuButton(this, spec, () => this.choose(c)));
        });
        this.outcome = this.add.text(BRIEF_X, BRIEF_OUTCOME_Y, '', menuWrapStyle(BRIEF_OUTCOME_PX, HUD_COLOR_STRONG, BRIEF_OUTCOME_WRAP)).setDepth(DEPTH.hud);
      } else {
        this.add.text(BRIEF_X, BRIEF_RAID_Y, pick(RAID_CALM_JA, RAID_EN.calm), hudTextStyle(BRIEF_CALM_PX, HUD_COLOR)).setDepth(DEPTH.hud);
      }
    }

    const waiting = s.raid && s.choice === RAID_NONE;
    const goSpec = { x: MENU_PRIMARY_X, y: BRIEF_SORTIE_Y, w: MENU_PRIMARY_W, h: BRIEF_SORTIE_H, title: pick(BRIEF_SORTIE_JA, BRIEF_EN.sortie), titlePx: BRIEF_SORTIE_PX, sub: waiting ? pick(BRIEF_SORTIE_WAIT_JA, BRIEF_EN.sortieWait) : '', align: 'center' as const };
    this.go = new MenuButton(this, goSpec, () => this.sortieNow());
    this.go.setEnabled(!waiting);
    this.loadoutBtn = addLoadoutToggle(this, base, loadout, (custom) => {
      if (this.leaving) return;
      this.leaving = true;
      setStoreLoadoutMode(base, custom ? 'custom' : 'default');
      this.scene.restart({ missionId: id, seed: this.seed, hard: this.hard, historical: this.historical }); // 同じ夜（seed）で数値の行を組み直す
    });
    const backSpec = { x: BRIEF_BACK_X, y: BRIEF_BACK_Y, w: BRIEF_BACK_W, h: BRIEF_BACK_H, title: pick(BRIEF_BACK_JA, BRIEF_EN.back), titlePx: BRIEF_BACK_PX, align: 'center' as const };
    // 任務一覧へ（選ぶ前だけ。registry の保留は残すので、同じ任務を選び直すと同じ夜）
    this.back = new MenuButton(this, backSpec, () => {
      if (this.leaving) return;
      this.leaving = true;
      this.scene.start(SCENE_KEYS.title);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const o of this.options) o.destroy();
      this.options = [];
      this.go?.destroy();
      this.go = undefined;
      this.back?.destroy();
      this.back = undefined;
      this.loadoutBtn?.destroy();
      this.loadoutBtn = undefined;
      this.outcome = undefined;
    });
  }

  /** 礁と浅瀬の絵（v0.13.2）を 1 コマぶん進め、できていれば暴風の絵（v0.13.4）を 1 切れ進める（無い任務・できている時は何もしない） */
  override update(): void {
    if (!stepShoalPrep(this)) stepStormPrep();
  }

  /** 空襲の 2 択（空襲の夜に 1 回だけ。ヘッドレスからも呼べる） */
  choose(c: number): void {
    const s = this.sortie;
    const p = this.raid;
    if (!p || !s.raid || s.choice !== RAID_NONE || (c !== RAID_DISPERSE && c !== RAID_STAY)) return;
    s.choice = c;
    const color = c === RAID_DISPERSE ? HUD_COLOR_STRONG : s.stayHit ? HUD_COLOR_WARN : HOME_COLOR_TEXT;
    this.outcome?.setText(isEn() ? raidOutcomeTextEn(s, p) : raidOutcomeText(s, p)).setColor(color);
    this.options[c - 1]?.setSelected(true);
    this.options[2 - c]?.setEnabled(false);
    this.back?.setEnabled(false);
    this.go?.setEnabled(true);
    this.go?.setSub('');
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
