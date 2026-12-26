// 画面の A/B（v0.11.0 S0。英語版の前の網）: 同じ URL・同じ状態を 2 つのビルド A（基準）と B（今の木）で開き、同じ台本で動かして、写す点ごとに「動いている全部のシーン」
// （running と、止まっていて見えている＝一時停止の下の Mission・Hud・Raid・RaidHud）の lib.mjs の objects(key, { paused, shapes })（文・大きさ・色・位置・原点・α・見えるか・倍率・深さ、絵は鍵・色・角度、
// 四角は大きさ・塗り・枠＝ボタンの選んだ印、Graphics は描いた命令の指紋）を比べる。
// 日本語の画面は英語版の後も 1 ビットも同じでなければならない（ブラウザの言語は lib.mjs の既定 ja-JP）。ab-replay・hud-ab（Mission と Hud と一部の Result）・brief-result（Briefing の折り返し・Result の本文）が
// 見ていない Title・Briefing（13 任務 × ノーマル・ハード × 史実のオフ・オン）・一時停止・ストア・編成の画面・殴り込みの戦闘（世界の札と端の印・HUD・夜の終わりの板）・13 任務の Result・任務の始まりの世界の札を見る。
// 台本は node が 1 歩ずつ両方のページへ同時に送る（page 側の道具 window.__sx。下の sxInit）。写す歩は指紋（FNV-1a）を比べ、違えば両方の写しの文字列を取り出して最初に違った物の番号と欄を出し、その件を終える。
// 写さない歩（押す・遷移・呼ぶ）も戻り値を比べる（片方だけボタンが無い・押せないのも違い）。どちらかのページのエラー（pageerror・console の error）と歩の例外も件の失敗。
// 時計: lib.mjs の偽の時計（rAF を止めて __hl.frame）に加えて、ページの Date.now を偽の時計から作る（Phaser の TweenManager は Date.now で進む＝自艇の沈む絵・帰投の輪の脈・魚雷のボタンの揺れが
// 壁の時計に依らない。seed の無い sortieSeed も同じ値）。決まった待ち（sleep）は使わない。
// ストアを作り直した版（v0.13.7）を前の版と比べる時は SKIP_SCENES=Store NAME_DROP=store-art（store/*・brief-gear・raidmenu/own83 はストアを通る＝飛ばさなければそこで違いが出て、後の Briefing と編成の画面が比べられない。
// ストアの画面そのものは en-sweep の store/*・raid-store-flow・tests/store-stage が見る）。
// 編成と一時停止を作り直した版（v0.13.11・v0.13.12）を前の版と比べる時は SKIP_SCENES=RaidMenu,Pause（編成の画面は raid-flow・raid-store-flow・en-sweep の raidmenu/*、一時停止は en-sweep の pause/* が見る。再開した後の Mission と Hud はここで比べる）。
// v0.13.6: Result だけは行の集まり（文の中身）を比べる（置き方は brief-result と en-sweep が見る）。
// 件の組（各 W。既定 W=1280,1560）:
//   title/*   Title: 何も無い端末（日本のタブは閉じている）・&unlock（米 → 日本 → 米）・&store=1&raidopen&points（左上のストアと殴り込み。届いた面は localStorage の写し）・
//             &achieved=all:hardhist（✓ 達成・金の杯・達成 n/N）・&sorties=6 で難易度・史実モード・見越し点マーカー・音・曲を 1 回ずつ押す（日本のタブでも）・
//             ?debug の上書きの無い本当の進み（localStorage の写し: 途中の端末＝米 3 任務を帰投／13 任務を達成した端末＝ストアと殴り込みが開き支度金）。下の一言（ヒント）は毎回の写しに入る。
//   brief/<任務>  Briefing: data/missions_seed.json の 13 任務 × {seed 1 のノーマル・ハード × 史実のオフ・オン、seed 2 のノーマル}（Title から ScenePlugin.start で入る）。
//   brief-ach    &achieved=all:hardhist の金の杯（13 任務 × ノーマルとハード＋史実）。
//   brief-gear   &store=1&points で艇の装備 8 品をストアで交換（装着される）→ 13 任務の Briefing の「装備: カスタム／デフォルト」を押して入れ替える（&custom=all は Mission だけに効き、
//                Briefing の切り替えの段を出さない＝持ち物と装着がある時だけ出るので、本当の交換の道で出す）。
//   brief-harbor/<hit|stay|calm|force>  出撃前の港内空襲の 2 択（core/sortie の RAID_ALERT_JA・raidChoiceText・raidOutcomeText・Result の raidLine）。今の data ではどの任務の
//                v0_1_prototype.hazards にも harbor_fire_explosion が無く画面に出ない（v0.4.1 で us_02 から外した・jp_03 は入れない）ので、両方のページで同じに registry の data の jp_06 の
//                hazards にこの id を足してから（poke harbor。保存はしない）、&title の &raid=hit|stay・&noraid・&raid（seed で振る）で Briefing → 選ぶ → 出撃 → 終える。
//   pause/<us_01|jp_03|us_07|raid1>  一時停止（任務の 3 つは Hud の pause.open、殴り込みは RaidHud の pause.open＝全体方針の段の 5 つを 1 回ずつ）→ 音・曲 → 再開。
//   store/<gear|ally|poor>  ストア: 艇の装備の 9 枚を 1 枚ずつ選ぶ・交換（2 回押し・3 秒で戻る）・外す・装着・殴り込みのタブ（&raidopen）の札と交換・点が 0 の店。
//   raidmenu/<own1|own83>  編成の画面（届いた面 18 の localStorage の写し・&raidown=1,0 と 8,3＋ストア）: 全体方針を 1 回ずつ・▶ で 10 面と 18 面・◀・隊と駆逐艦の矢印・
//                「味方を足す」→ ストアで機関の整備を交換 →「装備: カスタム／デフォルト」→「← タイトルへ」。
//   raid/<s1|s10|s18>  殴り込みの戦闘（&raid=1・&raid=10&raidforce=8,3・&raid=18&raidforce=8,3&custom=all）: Raid（世界の札＝旗艦の札など）と RaidHud（端の印・上の行・パネル）を
//                1 秒ごとに 60 秒、続けて夜明け（w.nowS を面の durationS の直前へ＝poke raidDawn）で夜を終え、夜の終わりの板（決着から 2.5 秒）を比べる。
//   raid/<win|winmag|spent|wiped>  夜明けのほかの決着の板（2 秒の後に決着の歩: 旗艦を沈み始めに＝勝利と次の面が開いた行・ストアの行／同じに弾薬庫の誘爆の題（18 面）／
//                艇と味方の駆逐艦の魚雷の残りを 0＝撃ち尽くし（10 面・水上機の行）／それに艇の船体 0＝本当の raidSinkBoat で沈み隊がみな全滅）。決着は core/raid-world の本当の道。
//   result/<任務>  Result: 13 任務を ?debug&mission=<任務>&seed=1&dawn=25 で開き、台本（ab-replay の abRun と同じ寄り方と撃ち方）で 30 秒（jp_02 は自分から沈む前の 10 秒）→ MissionScene の
//                endMission（帰投の理由。us_02 は cleared）→ Result を写し、材料（s.result）の符号化（NaN・Infinity・undefined・型付き配列・Map を残す）も A と B で比べる → Result から
//                Mission（seed 1・ハード（ある任務）・史実）を出し 40 秒（jp_02 は 10 秒）→ HP 1 → endMission（任務ごとの沈んだ理由）→ 写す → 同じ材料の理由だけ替えた言い換え（EXTRA）→
//                材料を達成の形（returned・objectiveDone）にして Result を作り直す（杯）。us_01・us_05・jp_01・jp_04 は &store=1&points=1000（「ストア +M（計 T 点）」の行）。
//                RESULT_FEED=1 は B の Result を A の材料で作り直してからも写す（材料が違っても画面を比べる）。台本の途中で任務が自分から終われば（endMission が呼べない）歩の失敗。
// 網: 全部の result/* と raid/* を走らせた時（ONLY で絞らない）、見出しの理由の文（core/mission-flow の MissionEndReason の全部・退避と止まった艦の言い換え・救助の 3 つ）と
//   夜の終わりの題 5 つを、どれかの写しが少なくとも 1 回写したかを見る（A の写しの印から。欠けていれば終了コード 1）。
//   world/<任務>  任務の始まり（2 秒）の Mission と Hud（帰投地点・浅瀬・岸・艦の名などの世界の札）: ノーマルと、ハード（ある任務）か史実。world/custom は &custom=all（［カスタム］・［史実・カスタム］）。
// 選び（環境変数）: A=<基準の site> B=<今の site>（どちらも VITE_BASE=/ww2-torpedo-boat/ でビルド）・W=1280,1560・JOBS=3・ONLY=<件の名の一部（, で区切れば どれか）>・
//   NAME_DROP=a,b（objects() が .name の一致する物を除く＝lib.mjs の hl.nameDrop。例 lang-toggle は B にだけある言語のボタン）・
//   MUTATE=1（自己試験: B のページだけ、写す前に写すシーンごとに最初の見えている Text の文の末尾に 'X' を足す＝どの件も違いを出さなければならない。終了コードは全部の件が違えば 0）・
//   MUTATE=last（同じ自己試験を件の最後の写しだけで＝途中の写しがみな同じと比べられ、台本が最後まで届いて最後の写しも比べていることを見る。違いが最後の写しで出なければ失敗）・
//   RESULT_FEED=1（上）・DUMP=<dir>（A の写しの見えている文を件ごとに <dir>/<件>.json へ＝台本が狙った画面に届いているかを目で確かめる）。行は件ごとに 1 行・最後に「cases N same S diff D」と経過秒。終了コード 1 は違い・ページのエラー・歩の失敗のどれか（MUTATE は逆: 決めた写しで違わない件・歩の失敗・ページのエラーがあれば 1）。
// 実行: A=<site A> B=<site B> [W=1280,1560] [JOBS=3] [ONLY=title,raid/] [MUTATE=1|last] [NAME_DROP=lang-toggle] [SKIP_SCENES=Title,Mission] [RESULT_FEED=1] [DUMP=<dir>] node scripts/headless/screens-ab.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRIEF_FRAMES } from './brief-read.mjs'; // 出撃準備（v0.13.5）は入りの動きが終わるまで回してから写す
import { chromium, envNum, openGame, pool, serve } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
/** 13 任務（missions_seed.json の並び。遊べる＝v0_1_prototype と playable_from のある任務）とハードの違いがあるか */
const MISSIONS = JSON.parse(readFileSync(join(HERE, '../../data/missions_seed.json'), 'utf8'))
  .missions.filter((m) => m.v0_1_prototype && m.playable_from)
  .map((m) => ({ id: m.id, hard: m.v0_1_prototype.hard !== undefined }));
const WIDTHS = (process.env.W ?? '1280,1560').split(',').map(Number);
/** MUTATE: '1' は毎回の写し・'last' は件の最後の写しだけ（B のページだけ） */
const MUTATE = process.env.MUTATE === '1' || process.env.MUTATE === 'last' ? process.env.MUTATE : '';
const FEED = process.env.RESULT_FEED === '1';
const NAME_DROP = (process.env.NAME_DROP ?? '').split(',').filter((s) => s !== '');
/** 写さないシーン（わざと変えた画面を除いて、ほかが同じかを見る。v0.13.3＝Title の作り直し・Mission の礁の絵、v0.13.5＝Briefing の作り直し） */
const SKIP_SCENES = (process.env.SKIP_SCENES ?? '').split(',').filter((s) => s !== '');
const ONLY = (process.env.ONLY ?? '').split(',').filter((s) => s !== '');
const DUMP = process.env.DUMP ?? '';
/** 殴り込みの届いた面の写し（localStorage の night-hunters.raid。core/raid-progress の形） */
const raidReached = (n) => ({ 'night-hunters.raid': JSON.stringify({ v: 1, reached: n, stage: 1 }) });

// ---------- ページの中の道具（addInitScript の文字列。lib.mjs の pageInit の後に入る） ----------

/** cfg: { mutate（写しの番号 → 足すか: -1 は毎回・-2 はしない・0 以上はその番号の写しだけ）, nameDrop, storage } */
function sxInit(cfg) {
  try {
    for (const k of Object.keys(cfg.storage)) window.localStorage.setItem(k, cfg.storage[k]);
  } catch {
    // 保存の無いページでも動く（写しが無いだけ）
  }
  const T0 = 1767225600000; // 偽の Date.now の起点（2026-01-01。値は使い道に効かない＝差だけ）
  Date.now = () => T0 + Math.floor(window.__hl ? window.__hl.t : 0);
  if (window.__hl) {
    window.__hl.nameDrop = cfg.nameDrop;
    window.__hl.nameDropped = 0;
  }
  const F = 1000 / 60;
  const PAGE_SCENES = ['Result', 'Briefing', 'Store', 'RaidMenu', 'Title', 'Pause', 'Mission', 'Raid'];
  const sx = {
    last: null,
    caps: 0,
    payloadStr: '',
    sc(key) {
      return window.__game.scene.getScene(key);
    },
    run(n) {
      for (let i = 0; i < n; i++) window.__hl.frame(F);
      return n;
    },
    /** 'a.b.0.c' の道をたどる（無ければ undefined） */
    path(obj, p) {
      if (p === '') return obj;
      for (const k of p.split('.')) {
        if (obj === null || obj === undefined) return undefined;
        obj = obj[k];
      }
      return obj;
    },
    /** 写す: running と（止まっていて見える）シーンの物。MUTATE は写す前に各シーンの最初の見えている Text に 'X' を足す */
    cap(point) {
      const g = window.__game;
      const paused = cfg.skipScenes.includes('Pause') && g.scene.isActive('Pause');
      const keys = [];
      for (const s of g.scene.scenes) {
        const k = s.sys.settings.key;
        if (cfg.skipScenes.includes(k)) continue;
        if (paused && (k === 'Hud' || k === 'RaidHud')) continue; // v0.13.12: 止めている間は HUD を隠す（SKIP_SCENES=Pause の時は止めた HUD を比べない。再開の後は比べる）
        if (g.scene.isActive(k) || (g.scene.isPaused(k) && g.scene.isVisible(k))) keys.push(k);
      }
      const nth = sx.caps++;
      if (cfg.mutate === -1 || cfg.mutate === nth) {
        for (const k of keys) {
          const s = sx.sc(k);
          // v0.13.6: 新しい Result は戦闘記録の見出しの字に足す（行の集まりは描いた字と照らして作る）
          const t = k === 'Result' && window.__hl.resultFinish() ? window.__hl.flat(k).map((x) => x.o).find((o) => o.type === 'Text' && o.text === s.view.doc.headLine) : s.children.list.find((o) => o.type === 'Text' && o.visible);
          if (t) t.setText(`${t.text}X`);
        }
      }
      // v0.13.6: Result は置き方を作り直したので、物でなく行の集まりを比べる（result-page.mjs の resultLines。古い画面は出ている字・新しい画面は描いた切れ端をつないだ元の行）
      const parts = keys.map((k) => JSON.stringify(k === 'Result' ? window.__hl.resultLines().map((text) => ({ type: 'Text', text, v: true })) : window.__hl.objects(k, { paused: true, shapes: true })));
      sx.last = { point, keys, parts };
      return { point, keys, h: parts.map((p) => window.__hl.fnv(p)), cover: sx.cover(keys) };
    },
    /**
     * 網の印（node が A の写しから集め、見出しの理由の文と夜の終わりの題を全部写したかを見る）: Result は scenes/result-scene の見出しの枝と同じ見分け
     * （救助 r.rescue・退避 r.evac・止まった艦 r.anchor か r.recon）と理由と目的、殴り込みは夜の終わりの板がある時の決着と弾薬庫の誘爆。どちらでもなければ ''
     */
    cover(keys) {
      if (keys.includes('Result')) {
        const r = sx.sc('Result').result;
        const fl = r.rescue ? 'rescue' : r.evac !== undefined ? 'evac' : r.anchor !== undefined || r.recon !== undefined ? 'anchor' : 'plain';
        return `result:${fl}:${r.reason}:${r.objectiveDone ? 1 : 0}`;
      }
      const h = keys.includes('RaidHud') ? sx.sc('RaidHud') : null;
      const b = window.__hl.battle();
      if (h && h.endPanel && b) return `raid:${b.w.end}:${b.w.magazineBoom ? 1 : 0}`;
      return '';
    },
    /** ボタンを押す（MenuButton の四角に pointerdown・pointerup）。spec.field はシーンの MenuButton への道（例 'diff'・'tabs.1'・'doctrine.buttons.0'）、spec.text は題の字（prefix で頭だけ） */
    tap(key, spec) {
      const g = window.__game;
      const s = sx.sc(key);
      if (!s || !g.scene.isActive(key)) return 'no-scene';
      let rect = null;
      if (spec.field !== undefined) {
        const b = sx.path(s, spec.field);
        rect = b && b.rect ? b.rect : null;
      } else {
        const yMin = spec.yMin ?? -1e9;
        const yMax = spec.yMax ?? 1e9;
        const t = s.children.list.find((o) => o.type === 'Text' && o.visible && (spec.prefix ? o.text.startsWith(spec.text) : o.text === spec.text) && o.y >= yMin && o.y <= yMax);
        if (t) rect = s.children.list.find((o) => o.type === 'Rectangle' && o.input && o.input.enabled && Math.abs(o.x - t.x) <= o.width / 2 + 1 && Math.abs(o.y - t.y) <= o.height / 2 + 1) ?? null;
      }
      if (!rect) return 'no-button';
      const ptr = { id: 91, wasCanceled: false };
      rect.emit('pointerdown', ptr);
      rect.emit('pointerup', ptr);
      return 'ok';
    },
    /** 画面を替える: 今の画面のシーンの ScenePlugin.start（呼んだシーンを止めて key を始める＝本当の遷移と同じ。同じ鍵なら作り直し） */
    goto(key, data) {
      const g = window.__game;
      const from = PAGE_SCENES.find((k) => g.scene.isActive(k));
      if (from) sx.sc(from).scene.start(key, data);
      else g.scene.start(key, data);
      return from ?? '(none)';
    },
    /** シーンの関数を呼ぶ（例 'choose'・'pause.open'・'select'）。戻りは型の名だけ（物を持ち出さない） */
    call(key, fnPath, args) {
      const s = sx.sc(key);
      if (!s || !window.__game.scene.isActive(key)) return 'no-scene';
      const parts = fnPath.split('.');
      const name = parts.pop();
      const obj = sx.path(s, parts.join('.'));
      if (!obj || typeof obj[name] !== 'function') return 'no-fn';
      const r = obj[name](...args);
      return r === undefined ? 'ok' : typeof r;
    },
    /** 条件まで回す（少なくとも 1 フレーム。dt0 は delta 0＝固定ステップを回さない）。戻りは回したフレームの数（届かなければ -n） */
    until(cond, max, dt0) {
      const hl = window.__hl;
      const ok = () => {
        if (cond === 'world') return hl.world() !== null && hl.active('Mission') && hl.active('Hud');
        if (cond === 'result') return hl.active('Result');
        if (cond === 'raidEnd') { const h = sx.sc('RaidHud'); return !!(h && h.endPanel); }
        return false;
      };
      let i = 0;
      do {
        hl.frame(dt0 ? 0 : F);
        i++;
      } while (!ok() && i < max);
      return ok() ? i : -i;
    },
    /** 台本（ab-replay の abRun の寄り方と撃ち方）で secs 秒（任務が終われば止める）。戻りは任務の秒と任務が動いているか */
    policy(secs) {
      const hl = window.__hl;
      const w = hl.world();
      if (!w || !hl.active('Mission')) return { t: -1, active: false };
      const d2 = (a, b) => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
      let lastTorp = -1;
      const end = Math.round(secs * 60);
      for (let k = 0; k < end && hl.active('Mission'); k++) {
        const t = w.stepTimeS;
        const b = w.boat.state;
        const f = w.enemy.focus(b.x, b.y);
        const dist = f ? Math.sqrt(d2(f, b)) : Infinity;
        if (t < 2) hl.steer(NaN, 0);
        else if (f && dist < 600) hl.steer(hl.bearing(f.x, f.y, b.x, b.y), 0.8);
        else if (f) hl.steer(hl.bearing(b.x, b.y, f.x, f.y), dist > 1800 ? 0.6 : 0.4);
        else hl.steer((90 + t * 2) % 360, 0.5);
        const main = w.setup.mainWeapon;
        const slot = Math.floor(t / 12);
        if (main === 'torpedo' && t > 8 && slot !== lastTorp && dist < 2500) { w.input.fireTap = true; lastTorp = slot; }
        w.input.gunHeld = main === 'guns' && t % 8 < 3 && dist < 1500;
        hl.frame(F);
      }
      return { t: Math.round(w.stepTimeS * 1000) / 1000, active: hl.active('Mission') };
    },
    /** 任務を終える（MissionScene の endMission＝本当の終わりの道。動いていて終わっていない時だけ） */
    end(reason) {
      const m = sx.sc('Mission');
      if (!window.__hl.active('Mission') || m.ended) return 'not-running';
      m.endMission(reason);
      return 'ended';
    },
    /** 両方のページで同じに状態を触る（名前で決めた物だけ） */
    poke(name, arg) {
      const g = window.__game;
      if (name === 'harbor') {
        // jp_06 の v0_1_prototype.hazards に出撃前の港内空襲を足す（registry の data の写し。保存はしない。Briefing と Mission の getRaidParams が読む）
        const m = g.registry.get('gameData').missionsSeed.missions.find((x) => x.id === 'jp_06');
        const hz = m.v0_1_prototype.hazards;
        if (!hz.includes('harbor_fire_explosion')) hz.push('harbor_fire_explosion');
        return hz.join(',');
      }
      if (name === 'hp') {
        const w = window.__hl.world();
        if (!w || !window.__hl.active('Mission')) return 'not-running';
        w.damage.hp = Math.min(w.damage.hp, arg);
        return 'ok';
      }
      if (name === 'raidDawn') {
        // 殴り込みの夜を夜明けで終える（次の固定ステップで nowS が面の秒を越える＝core/raid-world の RAID_END_DAWN）
        const b = window.__hl.battle();
        if (!b || b.w.end !== 0) return 'not-running';
        b.w.nowS = b.w.setup.stage.durationS - 1e-6;
        return 'ok';
      }
      if (name === 'raidWin') {
        // 旗艦を沈み始めにする（次の固定ステップで core/raid-world の RAID_END_WIN。arg が真なら弾薬庫の誘爆の題）
        const b = window.__hl.battle();
        if (!b || b.w.end !== 0) return 'not-running';
        b.w.ships[0].sinking = true;
        if (arg) b.w.magazineBoom = true;
        return 'ok';
      }
      if (name === 'raidSpent' || name === 'raidWiped') {
        // 撃てる魚雷を無くす（艇と味方の駆逐艦の残りを 0）＝走る魚雷が無くなった固定ステップで RAID_END_SPENT。raidWiped は艇の船体も 0 にする
        // （次の固定ステップの tickBoat が本当の道 raidSinkBoat で沈め、raidRefreshLeader が隊をみな RAID_PH_LOST にする＝RAID_END_WIPED）
        const b = window.__hl.battle();
        if (!b || b.w.end !== 0) return 'not-running';
        for (const x of b.w.boats) {
          x.torpedoesLeft = 0;
          if (name === 'raidWiped') x.damage.hp = 0;
        }
        for (const a of b.w.allies) a.torpedoesLeft = 0;
        return `boats ${b.w.boats.length} allies ${b.w.allies.length}`;
      }
      if (name === 'resultMod') {
        // 今の Result の材料を写して書き換え、作り直す（brief-result の worstResult と同じ作法）
        const s = sx.sc('Result');
        if (!window.__hl.active('Result')) return 'no-result';
        const r = structuredClone(s.result);
        Object.assign(r, arg);
        s.scene.restart(r);
        return 'ok';
      }
      if (name === 'buyId') {
        // ストアの今のタブで id の品を選び、主ボタンを 2 回押す（交換）
        const s = sx.sc('Store');
        if (!window.__hl.active('Store')) return 'no-store';
        const i = s.entries.findIndex((e) => e.id === arg);
        if (i < 0) return 'no-entry';
        s.select(i);
        sx.run(2);
        s.onAction();
        sx.run(2);
        s.onAction();
        return `buy ${i}`;
      }
      return 'no-poke';
    },
    /** Result の材料の符号化（NaN・±Infinity・-0・undefined・型付き配列・Map・Set を残す JSON） */
    enc(v) {
      const walk = (x) => {
        if (typeof x === 'number') {
          if (Number.isNaN(x)) return { $: 'NaN' };
          if (x === Infinity) return { $: 'Inf' };
          if (x === -Infinity) return { $: '-Inf' };
          if (Object.is(x, -0)) return { $: '-0' };
          return x;
        }
        if (x === undefined) return { $: 'undef' };
        if (x === null || typeof x !== 'object') return x;
        if (Array.isArray(x)) return x.map(walk);
        if (ArrayBuffer.isView(x)) return { $: 'ta', t: x.constructor.name, v: Array.from(x, walk) };
        if (x instanceof Map) return { $: 'map', v: Array.from(x, ([k, y]) => [walk(k), walk(y)]) };
        if (x instanceof Set) return { $: 'set', v: Array.from(x, walk) };
        const o = {};
        for (const k of Object.keys(x)) o[k] = walk(x[k]);
        return o;
      };
      return JSON.stringify(walk(v));
    },
    dec(s) {
      const SP = { NaN: NaN, Inf: Infinity, '-Inf': -Infinity, '-0': -0, undef: undefined };
      const walk = (x) => {
        if (x === null || typeof x !== 'object') return x;
        if (Array.isArray(x)) return x.map(walk);
        if (typeof x.$ === 'string') {
          if (x.$ in SP) return SP[x.$];
          if (x.$ === 'ta') return new globalThis[x.t](x.v.map(walk));
          if (x.$ === 'map') return new Map(x.v.map(([k, y]) => [walk(k), walk(y)]));
          if (x.$ === 'set') return new Set(x.v.map(walk));
        }
        const o = {};
        for (const k of Object.keys(x)) o[k] = walk(x[k]);
        return o;
      };
      return walk(JSON.parse(s));
    },
    payload() {
      if (!window.__hl.active('Result')) return { len: -1 };
      sx.payloadStr = sx.enc(sx.sc('Result').result);
      return { len: sx.payloadStr.length, h: window.__hl.fnv(sx.payloadStr) };
    },
    /** RESULT_FEED: 渡された材料（A の符号）で Result を作り直す */
    feed(str) {
      if (!window.__hl.active('Result')) return 'no-result';
      sx.sc('Result').scene.restart(sx.dec(str));
      return 'ok';
    },
    /** 1 歩（node から）: [op, ...args] */
    step(s) {
      const [op, a, b, c] = s;
      if (op === 'run') return sx.run(a);
      if (op === 'cap') return sx.cap(a);
      if (op === 'tap') return sx.tap(a, b);
      if (op === 'goto') return sx.goto(a, b);
      if (op === 'call') return sx.call(a, b, c ?? []);
      if (op === 'until') return sx.until(a, b, c === true);
      if (op === 'policy') return sx.policy(a);
      if (op === 'end') return sx.end(a);
      if (op === 'poke') return sx.poke(a, b);
      if (op === 'payload') return sx.payload();
      if (op === 'feed') return sx.feed(a);
      throw new Error(`知らない歩 ${op}`);
    },
  };
  window.__sx = sx;
}

const initFor = (cfg) => `(${sxInit.toString()})(${JSON.stringify(cfg)});`;

// ---------- 台本の部品 ----------

const run = (n) => ['run', n];
const cap = (p) => ['cap', p];
const tap = (key, spec) => ['tap', key, spec];
const goto = (key, data) => ['goto', key, data];
const call = (key, fn, args = []) => ['call', key, fn, args];
const until = (cond, max, dt0 = false) => ['until', cond, max, dt0];
/** ボタンの遅れ（MENU_INPUT_DELAY_MS 300・RESULT_INPUT_DELAY_MS 700＝v0.13.6）より長く回す */
const SETTLE = 30;
const sortie = (missionId, seed, hard, historical) => ({ missionId, seed, raid: false, choice: 0, stayHit: false, hard, historical });

/** 各任務の沈んだ側の理由（本当に endMission で終える）と帰投の側の理由 */
const LOST = { us_01: 'grounded', us_02: 'rammed', us_03: 'barge_fire', us_04: 'friendly_fire', us_05: 'destroyed', us_06: 'bombed', us_07: 'mine', jp_01: 'pt_fire', jp_02: 'storm', jp_03: 'air_strike', jp_04: 'adrift', jp_05: 'shore_battery', jp_06: 'destroyed' };
/**
 * 沈んだ側の写しの後に、同じ材料の理由だけを替えて作り直す（poke resultMod）見出しの言い換え: us_06（止まった艦）の rammed＝「敵艦と衝突した」・jp_03（退避）の destroyed＝「火災で沈没」・
 * jp_06 の air_strike＝ふつうの「夜明けの空襲で沈没」（jp_03 は退避の言い換え）・us_07（救助）の pt_fire＝S ボートの掃射。LOST と合わせて下の網（COVER_*）を満たす
 */
const EXTRA = { us_06: ['rammed'], jp_03: ['destroyed'], jp_06: ['air_strike'], us_07: ['pt_fire'] };
const RETURNED = { us_02: 'cleared' };
const RESULT_STORE = new Set(['us_01', 'us_05', 'jp_01', 'jp_04']);
/** 台本の秒（帰投の側・沈んだ側）。jp_02 は荒波・空襲で 24 秒ほどで自分から沈む（seed 1）ので短く＝狙った帰投と荒波の理由で終える */
const POLICY_S = { jp_02: [10, 10] };

// ---------- 網（見出しの理由の文と夜の終わりの題を全部写したか） ----------

/** 終わりの理由（core/mission-flow の MissionEndReason。文でなく鍵＝英語版で文が動いても読める） */
const REASONS = (() => {
  const m = readFileSync(join(HERE, '../../src/core/mission-flow.ts'), 'utf8').match(/export type MissionEndReason\s*=\s*([^;]+);/);
  if (!m) throw new Error('core/mission-flow の MissionEndReason が読めない（網の鍵）');
  return [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]);
})();
/** 言い換えの鍵: 源（ui/result-heading の EVAC_REASON_LABEL・ui/anchor-result の ANCHOR_REASON_LABEL）から読めればそれ、読めなければ（文が別の所へ動いた）下の既定 */
function srcKeys(file, name, fallback) {
  try {
    const m = readFileSync(join(HERE, '../../src', file), 'utf8').match(new RegExp(`${name}[^=]*=\\s*\\{([^}]*)\\}`));
    const keys = m ? [...m[1].matchAll(/(?:^|[\s,{])(\w+):/g)].map((x) => x[1]) : [];
    return keys.length > 0 ? keys : fallback;
  } catch {
    return fallback;
  }
}
const EVAC_KEYS = srcKeys('ui/result-heading.ts', 'EVAC_REASON_LABEL', ['returned', 'air_strike', 'destroyed']);
const ANCHOR_KEYS = srcKeys('ui/anchor-result.ts', 'ANCHOR_REASON_LABEL', ['rammed']);
/** Result の網の印（sx.cover の 'result:<枝>:<理由>:<目的>'）→ どの文を出したか（ui/result-heading の resultHeadingJa・ui/rescue-result の rescueReasonJa と同じ選び） */
function resultLabelOf(c) {
  const [, fl, reason, done] = c.split(':');
  if (fl === 'rescue') {
    if (reason === 'returned' || reason === 'cleared') return done === '1' ? 'rescue:success' : 'rescue:short';
    if (reason === 'pt_fire') return 'rescue:pt_fire';
  }
  if (fl === 'evac' && EVAC_KEYS.includes(reason)) return `evac:${reason}`;
  if (fl === 'anchor' && ANCHOR_KEYS.includes(reason)) return `anchor:${reason}`;
  return `plain:${reason}`;
}
const COVER_RESULT = [...REASONS.map((r) => `plain:${r}`), ...EVAC_KEYS.map((r) => `evac:${r}`), ...ANCHOR_KEYS.map((r) => `anchor:${r}`), 'rescue:success', 'rescue:short', 'rescue:pt_fire'];
/** 殴り込みの夜の終わりの題（ui/raid-lines の raidEndTitleJa: 勝利・弾薬庫の誘爆の勝利・夜明け・撃ち尽くし・全滅＝core/raid-types の RAID_END_*） */
const raidLabelOf = (c) => {
  const [, end, mag] = c.split(':');
  return end === '1' && mag === '1' ? 'raid:win-magazine' : `raid:${end}`;
};
const COVER_RAID = ['raid:1', 'raid:win-magazine', 'raid:2', 'raid:3', 'raid:4'];
/** 夜の終わりを作る件（raid/<tag>）: 夜明けは 60 秒の件（s1・s10・s18）、ほかは決着の歩（poke）で */
const RAID_END_CASES = [
  ['win', 'raid=1&seed=1', 'raidWin', false],
  ['winmag', 'raid=18&raidforce=8,3&seed=1', 'raidWin', true],
  ['spent', 'raid=10&raidforce=8,3&seed=1', 'raidSpent', null],
  ['wiped', 'raid=1&seed=1', 'raidWiped', null],
];

function buildCases() {
  const cases = [];
  const add = (name, w, query, wait, steps, storage = {}) => cases.push({ name: `${name}/w${w}`, w, query, wait, steps, storage });
  for (const w of WIDTHS) {
    // 1. Title
    add('title/plain', w, 'title&seed=1', 'title', [run(SETTLE), cap('us'), tap('Title', { field: 'tabs.1' }), run(SETTLE), cap('jp-locked')]);
    add('title/unlock', w, 'title&unlock&seed=1', 'title', [run(SETTLE), cap('us'), tap('Title', { field: 'tabs.1' }), run(SETTLE), cap('jp'), tap('Title', { field: 'tabs.0' }), run(SETTLE), cap('us-again')]);
    add('title/shop', w, 'title&unlock&store=1&points=12345&raidopen&seed=1', 'title', [run(SETTLE), cap('us'), tap('Title', { field: 'tabs.1' }), run(SETTLE), cap('jp')], raidReached(5));
    add('title/ach', w, 'title&unlock&achieved=all:hardhist&seed=1', 'title', [run(SETTLE), cap('us'), tap('Title', { field: 'tabs.1' }), run(SETTLE), cap('jp')]);
    const toggles = (tag) => ['diff', 'hist', 'marker', 'soundBtn', 'musicBtn'].flatMap((f) => [tap('Title', { field: f }), run(2), cap(`${tag}-${f}`)]);
    add('title/toggles', w, 'title&unlock&sorties=6&seed=1', 'title', [run(SETTLE), cap('us'), ...toggles('us'), tap('Title', { field: 'tabs.1' }), run(SETTLE), cap('jp'), ...toggles('jp')]);
    // 本当の進み（?debug の上書きなし。localStorage の写し）: 途中の端末（米 3 任務を帰投・終えた任務 2 回＝日本のタブが開き、マーカーはあと 1 回）と、
    // 13 任務を達成した端末（ストアと殴り込みが本当に開く・支度金・届いた面 3）
    add('title/progress', w, 'title&seed=1', 'title', [run(SETTLE), cap('us'), tap('Title', { field: 'tabs.1' }), run(SETTLE), cap('jp')], { 'night-hunters.cleared': JSON.stringify(['us_01', 'us_02', 'us_03']), 'night-hunters.sorties': '2' });
    add('title/veteran', w, 'title&seed=1', 'title', [
      run(SETTLE),
      cap('us'),
      tap('Title', { field: 'tabs.1' }),
      run(SETTLE),
      cap('jp'),
      tap('Title', { text: 'ストア' }),
      run(SETTLE),
      cap('store'),
      tap('Store', { field: 'back' }),
      run(SETTLE),
      cap('back'),
    ], { 'night-hunters.cleared': JSON.stringify(MISSIONS.map((m) => m.id)), 'night-hunters.sorties': '20', 'night-hunters.achieved': JSON.stringify(MISSIONS.map((m) => m.id)), ...raidReached(3) });

    // 2. Briefing
    for (const m of MISSIONS) {
      const steps = [run(SETTLE)];
      for (const [seed, hard, hist] of [[1, false, false], [1, true, false], [1, false, true], [1, true, true], [2, false, false]]) {
        steps.push(goto('Briefing', { missionId: m.id, seed, hard, historical: hist }), run(BRIEF_FRAMES), cap(`s${seed}${hard ? '-hard' : ''}${hist ? '-hist' : ''}`));
      }
      add(`brief/${m.id}`, w, 'title&seed=1', 'title', steps);
    }
    add('brief-ach', w, 'title&unlock&achieved=all:hardhist&seed=1', 'title', [
      run(SETTLE),
      ...MISSIONS.flatMap((m) => [goto('Briefing', { missionId: m.id, seed: 1, hard: false, historical: false }), run(BRIEF_FRAMES), cap(`${m.id}`), goto('Briefing', { missionId: m.id, seed: 1, hard: true, historical: true }), run(BRIEF_FRAMES), cap(`${m.id}-hard-hist`)]),
    ]);
    const buyAllGear = Array.from({ length: 9 }, (_, i) => [call('Store', 'select', [i]), call('Store', 'onAction'), run(2), call('Store', 'onAction'), run(SETTLE)]).flat();
    add('brief-gear', w, 'title&unlock&store=1&points=100000&seed=1', 'title', [
      run(SETTLE),
      tap('Title', { text: 'ストア' }),
      run(SETTLE),
      cap('store'),
      ...buyAllGear,
      cap('store-bought'),
      tap('Store', { field: 'back' }),
      run(SETTLE),
      cap('title'),
      ...MISSIONS.flatMap((m) => [
        goto('Briefing', { missionId: m.id, seed: 1, hard: false, historical: false }),
        run(BRIEF_FRAMES),
        cap(`${m.id}-loadout0`),
        tap('Briefing', { field: 'loadoutBtn', optional: true }), // 「装備」の段は効く品のある任務（米の艇）だけ
        run(SETTLE),
        cap(`${m.id}-loadout1`),
        tap('Briefing', { field: 'loadoutBtn', optional: true }),
        run(SETTLE),
        cap(`${m.id}-loadout2`),
      ]),
    ]);
    for (const [tag, q] of [['hit', '&raid=hit'], ['stay', '&raid=stay'], ['calm', '&noraid'], ['force', '&raid']]) {
      add(`brief-harbor/${tag}`, w, `title&seed=1${q}`, 'title', [
        run(SETTLE),
        ['poke', 'harbor'],
        goto('Briefing', { missionId: 'jp_06', seed: 1, hard: false, historical: false }),
        run(BRIEF_FRAMES),
        cap('choice'),
        call('Briefing', 'choose', [2]),
        run(2),
        cap('stay'),
        tap('Briefing', { field: 'go' }),
        until('world', 60, true),
        run(120),
        cap('mission'),
        ['end', 'returned'],
        until('result', 120, true),
        run(SETTLE),
        cap('result'),
        goto('Briefing', { missionId: 'jp_06', seed: 1, hard: false, historical: false }),
        run(BRIEF_FRAMES),
        call('Briefing', 'choose', [1]),
        run(2),
        cap('disperse'),
      ]);
    }

    // 3. 一時停止
    const pauseTail = [tap('Pause', { field: 'soundBtn' }), run(2), cap('sound'), tap('Pause', { field: 'musicBtn' }), run(2), cap('music'), call('Pause', 'leave', [false]), run(SETTLE), cap('resumed')];
    for (const id of ['us_01', 'jp_03', 'us_07']) {
      add(`pause/${id}`, w, `mission=${id}&seed=1`, 'mission', [run(120), cap('running'), call('Hud', 'pause.open'), run(SETTLE), cap('paused'), ...pauseTail]);
    }
    add('pause/raid1', w, 'raid=1&seed=1', 'raid', [
      run(120),
      cap('running'),
      call('RaidHud', 'pause.open'),
      run(SETTLE),
      cap('paused'),
      ...[0, 1, 2, 3, 4].flatMap((d) => [tap('Pause', { field: `doctrine.buttons.${d}` }), run(2), cap(`doctrine${d}`)]),
      ...pauseTail,
      run(60),
      cap('resumed-later'),
    ]);

    // 4. ストア
    add('store/gear', w, 'title&unlock&store=1&points=60000&seed=1', 'title', [
      run(SETTLE),
      tap('Title', { text: 'ストア' }),
      run(SETTLE),
      cap('open'),
      ...Array.from({ length: 9 }, (_, i) => [call('Store', 'select', [i]), run(1), cap(`select${i}`)]).flat(),
      call('Store', 'select', [0]),
      call('Store', 'onAction'),
      run(2),
      cap('confirm'),
      call('Store', 'onAction'),
      run(SETTLE),
      cap('bought'),
      call('Store', 'onAction'),
      run(SETTLE),
      cap('unequipped'),
      call('Store', 'onAction'),
      run(SETTLE),
      cap('equipped'),
      call('Store', 'select', [1]),
      call('Store', 'onAction'),
      run(2),
      cap('confirm2'),
      run(200),
      cap('confirm2-expired'),
      tap('Store', { field: 'back' }),
      run(SETTLE),
      cap('title'),
    ]);
    add('store/ally', w, 'title&unlock&store=1&raidopen&points=200000&seed=1', 'title', [
      run(SETTLE),
      tap('Title', { text: 'ストア' }),
      run(SETTLE),
      cap('gear-tabbed'),
      tap('Store', { field: 'tabs.1' }),
      run(SETTLE),
      cap('ally'),
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => [call('Store', 'select', [i]), run(1), cap(`select${i}`)]), // 隊と、v0.13.9 から駆逐艦の強化の札 5 枚（前は 4 つ目から軽巡）
      ['poke', 'buyId', 'raid_squad_2'],
      run(SETTLE),
      cap('squad2'),
      ['poke', 'buyId', 'raid_destroyer_1'],
      run(SETTLE),
      cap('destroyer1'),
      ['poke', 'buyId', 'raid_dd_far'],
      run(SETTLE),
      cap('far'),
      ['poke', 'buyId', 'raid_dd_sonar'], // v0.13.9 の追加装備
      run(SETTLE),
      cap('sonar'),
      ['poke', 'buyId', 'raid_squad_3'],
      run(SETTLE),
      cap('squad3'),
      tap('Store', { field: 'tabs.0' }),
      run(SETTLE),
      cap('gear'),
      tap('Store', { field: 'back' }),
      run(SETTLE),
      cap('title'),
    ]);
    add('store/poor', w, 'title&unlock&store=1&raidopen&points=0&seed=1', 'title', [
      run(SETTLE),
      tap('Title', { text: 'ストア' }),
      run(SETTLE),
      cap('gear'),
      call('Store', 'select', [3]),
      run(1),
      cap('select3'),
      tap('Store', { field: 'tabs.1' }),
      run(SETTLE),
      cap('ally'),
      call('Store', 'select', [2]),
      run(1),
      cap('ally-select2'),
    ]);

    // 5. 編成の画面（届いた面 18）
    const doctrines = [0, 1, 2, 3, 4].flatMap((d) => [tap('RaidMenu', { field: `doctrineBtns.${d}` }), run(2), cap(`doctrine${d}`)]);
    const stageTo10 = Array.from({ length: 9 }, () => [tap('RaidMenu', { field: 'stageNext' }), run(1)]).flat();
    const stageTo18 = Array.from({ length: 8 }, () => [tap('RaidMenu', { field: 'stageNext' }), run(1)]).flat();
    const menuStages = [...stageTo10, cap('stage10'), ...stageTo18, cap('stage18'), tap('RaidMenu', { field: 'stageNext' }), run(1), cap('stage18-max'), tap('RaidMenu', { field: 'stagePrev' }), run(1), cap('stage17')];
    add('raidmenu/own1', w, 'title&raidopen&raidown=1,0&seed=1', 'title', [
      run(SETTLE),
      cap('title'),
      tap('Title', { text: '殴り込み' }),
      run(SETTLE),
      cap('menu'),
      ...doctrines,
      ...menuStages,
      tap('RaidMenu', { field: 'squadNext' }),
      run(1),
      cap('squad-next-locked'),
      tap('RaidMenu', { field: 'dockBtns.0' }), // v0.13.1 S1 から駆逐艦の矢印の代わりにドックの入り切り（手持ちの無いドックは押せない）
      run(1),
      cap('dock-locked'),
      tap('RaidMenu', { text: '← タイトルへ' }),
      run(SETTLE),
      cap('back-title'),
    ], raidReached(18));
    add('raidmenu/own83', w, 'title&raidopen&raidown=8,3&store=1&points=50000&seed=1', 'title', [
      run(SETTLE),
      cap('title'),
      tap('Title', { text: '殴り込み' }),
      run(SETTLE),
      cap('menu'),
      ...doctrines,
      ...menuStages,
      tap('RaidMenu', { field: 'squadPrev' }),
      run(1),
      tap('RaidMenu', { field: 'squadPrev' }),
      run(1),
      cap('squads6'),
      tap('RaidMenu', { field: 'dockBtns.2' }),
      run(1),
      cap('dock3-off'),
      tap('RaidMenu', { field: 'squadNext' }),
      run(1),
      cap('squads7'),
      tap('RaidMenu', { text: '味方を足す' }),
      run(SETTLE),
      cap('store-ally'),
      tap('Store', { field: 'tabs.0' }),
      run(SETTLE),
      ['poke', 'buyId', 'engine_tuned'],
      run(SETTLE),
      cap('store-engine'),
      tap('Store', { field: 'back' }),
      run(SETTLE),
      cap('menu-gear'),
      tap('RaidMenu', { field: 'loadoutBtn' }),
      run(2),
      cap('menu-gear-default'),
      tap('RaidMenu', { field: 'loadoutBtn' }),
      run(2),
      cap('menu-gear-custom'),
      tap('RaidMenu', { text: '← タイトルへ' }),
      run(SETTLE),
      cap('back-title'),
    ], raidReached(18));

    // 6. 殴り込みの戦闘（1 秒ごとに 60 秒 → 夜明けで終える → 夜の終わりの板）
    for (const [tag, q] of [['s1', 'raid=1&seed=1'], ['s10', 'raid=10&raidforce=8,3&seed=1'], ['s18', 'raid=18&raidforce=8,3&custom=all&seed=1']]) {
      const steps = [cap('t0')];
      for (let k = 1; k <= 60; k++) steps.push(run(60), cap(`t${k}`));
      steps.push(['poke', 'raidDawn'], until('raidEnd', 600), run(10), cap('end-panel'));
      add(`raid/${tag}`, w, q, 'raid', steps);
    }
    // 夜明けのほかの決着（勝利・弾薬庫の誘爆の勝利＝次の面が開いた行とストアの行・撃ち尽くし・全滅）: 2 秒の後に決着の歩 → 板（走る魚雷が終わるまで待つ）
    for (const [tag, q, poke, arg] of RAID_END_CASES) {
      add(`raid/${tag}`, w, q, 'raid', [run(120), cap('t2'), ['poke', poke, arg], until('raidEnd', 3600), run(10), cap('end-panel')]);
    }

    // 7. Result（帰投・沈んだ側・達成の形）
    for (const m of MISSIONS) {
      const fed = (tag) => (FEED ? [['feed'], run(SETTLE), cap(`${tag}-fed`)] : []);
      const [polRet, polLost] = POLICY_S[m.id] ?? [30, 40];
      add(`result/${m.id}`, w, `mission=${m.id}&seed=1&dawn=25${RESULT_STORE.has(m.id) ? '&store=1&points=1000' : ''}`, 'mission', [
        ['policy', polRet],
        ['end', RETURNED[m.id] ?? 'returned'],
        until('result', 600),
        run(SETTLE),
        cap('returned'),
        ['payload'],
        ...fed('returned'),
        goto('Mission', sortie(m.id, 1, m.hard, true)),
        until('world', 60, true),
        ['policy', polLost],
        ['poke', 'hp', 1],
        ['end', LOST[m.id] ?? 'destroyed'],
        until('result', 600),
        run(SETTLE),
        cap('lost'),
        ['payload'],
        ...fed('lost'),
        ...(EXTRA[m.id] ?? []).flatMap((r) => [['poke', 'resultMod', { reason: r }], run(SETTLE), cap(`lost-${r}`)]),
        ['poke', 'resultMod', { reason: 'returned', returned: true, objectiveDone: true, ringDistM: 0 }],
        run(SETTLE),
        cap('achieved'),
      ]);
    }

    // 8. 任務の始まりの世界の札
    for (const m of MISSIONS) {
      add(`world/${m.id}`, w, `mission=${m.id}&seed=1`, 'mission', [
        run(120),
        cap('normal'),
        goto('Mission', sortie(m.id, 1, m.hard, !m.hard)),
        until('world', 60, true),
        run(120),
        cap(m.hard ? 'hard' : 'hist'),
      ]);
    }
    add('world/custom', w, 'mission=us_01&seed=1&custom=all', 'mission', [
      run(120),
      cap('us_01-custom'),
      goto('Mission', sortie('us_05', 1, false, true)),
      until('world', 60, true),
      run(120),
      cap('us_05-hist-custom'),
      goto('Mission', sortie('us_07', 1, true, false)),
      until('world', 60, true),
      run(120),
      cap('us_07-hard-custom'),
    ]);
  }
  return ONLY.length === 0 ? cases : cases.filter((c) => ONLY.some((s) => c.name.includes(s)));
}

// ---------- 比べる ----------

/** 2 つの写し（objects の配列の JSON）の最初の違い: 物の番号・欄・両方の値 */
function firstObjDiff(sa, sb) {
  const a = JSON.parse(sa);
  const b = JSON.parse(sb);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i];
    const y = b[i];
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    if (x === undefined || y === undefined) return { index: i, field: '(物の数)', a: a.length, b: b.length, objA: x ?? null, objB: y ?? null };
    // 文が違えば文を先に出す（見出しは幅に合わせて縮めるので、文が延びると倍率 sx も違う＝sx だけでは何が違うか読めない）
    for (const k of new Set(['text', ...Object.keys(x), ...Object.keys(y)])) {
      if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) return { index: i, field: k, a: x[k], b: y[k], objA: x, objB: y };
    }
  }
  return null;
}

/** 材料（符号化した JSON）の最初に違う道 */
function firstPathDiff(sa, sb) {
  const walk = (x, y, p) => {
    if (typeof x !== 'object' || x === null || typeof y !== 'object' || y === null) return JSON.stringify(x) === JSON.stringify(y) ? null : { path: p, a: x, b: y };
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const r = walk(x[k], y[k], `${p}.${k}`);
      if (r) return r;
    }
    return null;
  };
  return walk(JSON.parse(sa), JSON.parse(sb), '');
}

const clip = (v) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s === undefined ? 'undefined' : s.length > 160 ? `${s.slice(0, 157)}...` : s;
};

const stepFn = (s) => window.__sx.step(s);

/**
 * 歩が狙いに届かなかったか（until の負・押せるボタンが無い（optional を除く）・シーンや関数が無い・poke の no-* と not-running・台本の秒の途中で任務が自分から終わった・
 * endMission が呼べなかった＝任務が先に終わっていた）。どれも狙った画面に居ないまま写しが同じに見える（v0.11.0 S0 の見直し: jp_02 が 24 秒で沈み、帰投と荒波の Result を作らずに same だった）
 */
function unreached(st, v) {
  if (st[0] === 'until') return typeof v !== 'number' || v < 0;
  if (st[0] === 'tap') return v !== 'ok' && st[2].optional !== true;
  if (st[0] === 'call') return v === 'no-scene' || v === 'no-fn';
  if (st[0] === 'poke') return typeof v === 'string' && (v.startsWith('no-') || v === 'not-running');
  if (st[0] === 'policy') return !(v && v.active === true);
  if (st[0] === 'end') return v !== 'ended';
  return false;
}

async function runCase(browser, baseA, baseB, c) {
  const t0 = Date.now();
  const out = { name: c.name, same: false, caps: 0, ms: 0, detail: '', errors: [], covers: [] };
  const lastCap = c.steps.filter((x) => x[0] === 'cap').length - 1;
  const mutate = (side) => (side !== 'B' || MUTATE === '' ? -2 : MUTATE === '1' ? -1 : lastCap);
  const opts = (side) => ({ width: c.w, title: c.wait === 'title', raid: c.wait === 'raid', init: initFor({ mutate: mutate(side), nameDrop: NAME_DROP, skipScenes: SKIP_SCENES, storage: c.storage }) });
  let pa = null;
  let pb = null;
  try {
    const opened = await Promise.allSettled([openGame(browser, baseA, c.query, opts('A')), openGame(browser, baseB, c.query, opts('B'))]);
    pa = opened[0].status === 'fulfilled' ? opened[0].value : null;
    pb = opened[1].status === 'fulfilled' ? opened[1].value : null;
    const bad = opened.map((o, k) => (o.status === 'rejected' ? `${k === 0 ? 'A' : 'B'}: ${String(o.reason && o.reason.message ? o.reason.message : o.reason).split('\n')[0]}` : '')).filter((x) => x !== '');
    if (bad.length > 0) throw new Error(bad.join(' | '));
    let payloadA = '';
    const dump = [];
    for (let i = 0; i < c.steps.length; i++) {
      const st = c.steps[i];
      if (st[0] === 'feed') {
        // RESULT_FEED: 両方の Result を A の材料で作り直す（A は同じ物）
        const r = await Promise.all([pa, pb].map((p) => p.page.evaluate(stepFn, ['feed', payloadA])));
        if (r[0] !== 'ok' || r[1] !== 'ok') { out.detail = `歩 ${i} feed A ${r[0]} B ${r[1]}`; return out; }
        continue;
      }
      const [ra, rb] = await Promise.all([pa, pb].map((p) => p.page.evaluate(stepFn, st).then((v) => ({ v }), (e) => ({ err: String(e && e.message ? e.message : e).split('\n')[0] }))));
      if (ra.err || rb.err) {
        out.detail = `歩 ${i} ${JSON.stringify(st).slice(0, 80)} の例外 A: ${ra.err ?? '-'} | B: ${rb.err ?? '-'}`;
        out.stepError = true;
        return out;
      }
      if (st[0] === 'cap') {
        out.caps++;
        const a = ra.v;
        const b = rb.v;
        if (a.cover) out.covers.push(a.cover); // 網の印は A（基準・MUTATE しない）から
        if (DUMP) {
          const la = await pa.page.evaluate(() => window.__sx.last);
          const sc = {};
          la.keys.forEach((k, j) => { sc[k] = JSON.parse(la.parts[j]).filter((o) => o.type === 'Text' && o.v && o.a > 0).map((o) => o.text); });
          dump.push({ point: st[1], scenes: sc });
        }
        if (JSON.stringify(a) === JSON.stringify(b)) continue;
        out.diffCap = out.caps - 1;
        const [la, lb] = await Promise.all([pa, pb].map((p) => p.page.evaluate(() => window.__sx.last)));
        if (JSON.stringify(la.keys) !== JSON.stringify(lb.keys)) {
          out.detail = `point ${st[1]}: シーンが違う A [${la.keys.join(',')}] B [${lb.keys.join(',')}]`;
          return out;
        }
        for (let k = 0; k < la.keys.length; k++) {
          if (la.parts[k] === lb.parts[k]) continue;
          const d = firstObjDiff(la.parts[k], lb.parts[k]);
          const ctx = d && d.objA && d.objA.type === 'Text' ? ` （A の文 ${clip(d.objA.text)}）` : '';
          out.detail = d ? `point ${st[1]} scene ${la.keys[k]} obj #${d.index} (${d.objA ? d.objA.type : '-'}) field ${d.field}: A ${clip(d.a)} | B ${clip(d.b)}${ctx}` : `point ${st[1]} scene ${la.keys[k]}: 文字列は違うが物は同じ`;
          return out;
        }
        out.detail = `point ${st[1]}: 指紋が違う（${clip(a)} | ${clip(b)}）`;
        return out;
      }
      if (st[0] === 'payload') {
        const [sa, sb] = await Promise.all([pa, pb].map((p) => p.page.evaluate(() => window.__sx.payloadStr)));
        payloadA = sa;
        if (!FEED && sa !== sb) {
          const d = firstPathDiff(sa, sb);
          out.detail = `Result の材料が違う（${c.steps.slice(0, i).filter((x) => x[0] === 'cap').pop()?.[1] ?? '-'} の後）${d ? ` ${d.path}: A ${clip(d.a)} | B ${clip(d.b)}` : ''}`;
          return out;
        }
        continue;
      }
      if (JSON.stringify(ra.v) !== JSON.stringify(rb.v)) {
        out.detail = `歩 ${i} ${JSON.stringify(st).slice(0, 80)} の戻りが違う: A ${clip(ra.v)} | B ${clip(rb.v)}`;
        return out;
      }
      if (unreached(st, ra.v)) {
        // 両方で同じに届かない歩（ボタンが無い・条件に届かない）は台本が狙った画面に居ない＝比べても意味が無いので失敗にする
        out.detail = `歩 ${i} ${JSON.stringify(st).slice(0, 80)} が届かない（両方 ${clip(ra.v)}）`;
        out.stepError = true;
        return out;
      }
    }
    out.same = true;
    if (NAME_DROP.length > 0) out.dropped = await Promise.all([pa, pb].map((p) => p.page.evaluate(() => window.__hl.nameDropped)));
    if (DUMP) {
      mkdirSync(DUMP, { recursive: true });
      writeFileSync(join(DUMP, `${c.name.replace(/\//g, '_')}.json`), JSON.stringify(dump, null, 1));
    }
    return out;
  } catch (e) {
    out.detail = `開けない・止まった: ${String(e && e.message ? e.message : e).split('\n')[0]}`;
    out.stepError = true;
    return out;
  } finally {
    out.errors = [...(pa ? pa.errors.map((x) => `A: ${x}`) : []), ...(pb ? pb.errors.map((x) => `B: ${x}`) : [])];
    if (out.errors.length > 0) out.same = false;
    out.ms = Date.now() - t0;
    if (pa) await pa.ctx.close();
    if (pb) await pb.ctx.close();
  }
}

/**
 * 網: Result の見出しの理由の文（REASON_LABEL の全部の鍵・退避と止まった艦の言い換え・救助の 3 つ）と殴り込みの夜の終わりの題（5 つ）を、どれかの件の写しが
 * 少なくとも 1 回写したか（A の写しの sx.cover から）。その組の件が全部走った時だけ見る（ONLY で絞れば省く）。戻りは [{ what, n, miss }]
 */
function coverage(cases, res) {
  const names = new Set(cases.map((c) => c.name.replace(/\/w\d+$/, '')));
  const got = res.flatMap((r) => r.covers);
  const out = [];
  if (MISSIONS.every((m) => names.has(`result/${m.id}`))) {
    const seen = new Set(got.filter((c) => c.startsWith('result:')).map(resultLabelOf));
    out.push({ what: 'Result の見出しの理由', n: COVER_RESULT.length, miss: COVER_RESULT.filter((k) => !seen.has(k)) });
  }
  if (RAID_END_CASES.every(([t]) => names.has(`raid/${t}`)) && ['s1', 's10', 's18'].some((t) => names.has(`raid/${t}`))) {
    const seen = new Set(got.filter((c) => c.startsWith('raid:')).map(raidLabelOf));
    out.push({ what: '殴り込みの夜の終わりの題', n: COVER_RAID.length, miss: COVER_RAID.filter((k) => !seen.has(k)) });
  }
  return out;
}

async function main() {
  if (!process.env.A || !process.env.B) throw new Error('A=<基準の site> B=<今の site> が要る');
  const cases = buildCases();
  if (cases.length === 0) throw new Error(`ONLY=${process.env.ONLY} に合う件が無い`);
  const t0 = Date.now();
  const sa = await serve(process.env.A);
  const sb = await serve(process.env.B);
  const browser = await chromium.launch();
  let done = 0;
  const res = await pool(cases, envNum('JOBS', 3), async (c) => {
    const r = await runCase(browser, sa.base, sb.base, c);
    r.lastCap = c.steps.filter((x) => x[0] === 'cap').length - 1;
    done++;
    const tag = r.same ? 'same' : r.stepError ? 'ERROR' : 'DIFF';
    console.log(`[${String(done).padStart(3)}/${cases.length}] ${tag.padEnd(5)} ${r.name} caps ${r.caps} ${(r.ms / 1000).toFixed(1)} s${r.dropped ? ` dropped A ${r.dropped[0]} B ${r.dropped[1]}` : ''}${r.detail ? ` | ${r.detail}` : ''}${r.errors.length ? ` | page errors ${r.errors.length}: ${clip(r.errors[0])}` : ''}`);
    return r;
  });
  await browser.close();
  await sa.close();
  await sb.close();
  const diff = res.filter((r) => !r.same).length;
  const errs = res.reduce((n, r) => n + r.errors.length, 0);
  const caps = res.reduce((n, r) => n + r.caps, 0);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`cases ${res.length} same ${res.length - diff} diff ${diff}（写し ${caps}・page errors ${errs}・歩の失敗 ${res.filter((r) => r.stepError).length}・${secs} 秒・JOBS ${envNum('JOBS', 3)}・W ${WIDTHS.join(',')}${NAME_DROP.length ? `・NAME_DROP ${NAME_DROP.join(',')}` : ''}${FEED ? '・RESULT_FEED' : ''}）`);
  // 網（MUTATE=1 は件が最初の写しで止まるので見ない）
  const cov = MUTATE === '1' ? [] : coverage(cases, res);
  for (const c of cov) console.log(c.miss.length === 0 ? `網: ${c.what} ${c.n}/${c.n} を写した ✓` : `網: ${c.what} ✗ 写していない ${c.miss.length}/${c.n}: ${c.miss.join(' ')}`);
  const covBad = cov.some((c) => c.miss.length > 0);
  if (MUTATE) {
    // 自己試験: どの件も違いを出し（写しが文を見ている）、歩の失敗とページのエラーが無いこと
    const missed = res.filter((r) => r.same || r.stepError || r.diffCap !== (MUTATE === '1' ? 0 : r.lastCap)).map((r) => r.name);
    console.log(missed.length === 0 && errs === 0 ? `MUTATE=${MUTATE}: ${res.length} 件すべてが${MUTATE === '1' ? '最初' : '最後'}の写しで違いを出した ✓` : `MUTATE=${MUTATE}: ✗ そこで違いを出さない・失敗した件 ${missed.length}: ${missed.slice(0, 10).join(' ')}`);
    process.exitCode = missed.length === 0 && errs === 0 && !covBad ? 0 : 1;
  } else process.exitCode = diff === 0 && !covBad ? 0 : 1;
}

await main();
