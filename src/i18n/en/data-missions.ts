// 任務とキャンペーンの英語（v0.11.0 S1。data/missions_seed.json は 1 バイトも変えない＝英語は id ごとにここ）。S1 は Title の行の名・場所・短い場所、
// S2 で Briefing の目的・成功・史実メモ（ハードの文・月の言い換え）を足した（日本語の事実と数を保つ・人物名なし。英語の行は 20 px・史実メモは 18 px で出撃のボタンの上に収まる長さ＝tests/i18n-briefing）。無い id は日本語のまま出る（英語の画面の台本が漢字・かなで落とす）。
// 場所の短い形は Title の格子の行（日付 · 短い場所。列 597 px に状態「Briefing →」と並べて 18〜20 px で収める。沖は Off X・北岸は North X）。値の import は ./format だけ（R8）。
import { SEP, dateEn } from './format';

/** ハードの文（missions_seed の v0_1_prototype.hard の objective_ja・success_ja・note_ja がある任務だけ） */
export interface MissionTextEn {
  objective: string;
  success: string;
  note: string;
}

export interface MissionEn {
  title: string;
  place: string;
  placeShort: string;
  /** Briefing の目的・成功・史実メモ（S2。missions_seed の objective・success・briefing_note_ja の英語。Result の「達成の条件」も success） */
  objective?: string;
  success?: string;
  note?: string;
  /** 月の行の頭の言い換え（missions_seed の moon_label_ja がある任務だけ） */
  moonLabel?: string;
  hard?: MissionTextEn;
}

export const MISSIONS_EN: Readonly<Record<string, MissionEn>> = {
  us_01: {
    title: 'Escape from Corregidor',
    place: 'Corregidor → Mindanao (Philippines)',
    placeShort: 'Corregidor',
    objective: 'Lead the companion boat carrying a VIP north to the home point, avoiding the blockade destroyers. The less you\'re spotted getting through, the higher the score.',
    success: 'Reach the home point with the companion boat alive',
    note: 'PT-41 escaped Corregidor carrying a VIP (March 11-13, 1942). PT-32 was abandoned on the way.',
  },
  us_02: {
    title: 'Stop the Tokyo Express',
    place: 'Off Guadalcanal (Ironbottom Sound)',
    placeShort: 'Off Guadalcanal',
    objective: 'Torpedo the destroyer making a night supply run and return alive.',
    success: 'Sink the destroyer (2 on Hard) and return. Enemy fleet gone: no return needed',
    note: 'PT-37 and PT-40 (accounts vary) hit the destroyer Teruzuki, which blew up and sank. PT-44 was lost. Teruzuki\'s wreck was found in July 2025.',
  },
  us_03: {
    title: 'Hunt the Barges',
    place: 'North coast of New Guinea (Huon Peninsula)',
    placeShort: 'North New Guinea',
    objective: 'Destroy the Daihatsu barges creeping east to west along the south shore by gunfire. Torpedoes won\'t hit (shallow draft). Mind the shore batteries\' fields of fire.',
    success: 'Destroy 3+ barges and return',
    note: 'From July to December 1943, PT boats destroyed 44-55 barges a month. Historically, this was their most effective mission.',
  },
  us_04: {
    title: 'Night in Blackett Strait',
    place: 'Blackett Strait (off Kolombangara)',
    placeShort: 'Blackett Strait',
    objective: 'Tokyo Express destroyers unload at Vila and run back through the same strait at full speed. As section lead boat, find them on radar, torpedo, keep clear, survive.',
    success: 'Return home. Sinking 1 ship clears the mission',
    note: 'On the night of August 1-2, 1943, 15 PT boats in 4 sections lay in wait in Blackett Strait, yet not one of about 30 torpedoes hit. Only each section\'s lead boat carried radar; once the lead boats had fired and pulled out, the boats left behind could see almost nothing. The destroyers landed troops and supplies at Vila and went back through the same strait.',
  },
  us_05: {
    title: 'Surigao: First Contact',
    place: 'Mindanao Sea (off Bohol)',
    placeShort: 'Mindanao Sea',
    objective: 'A Japanese fleet with 2 battleships and 1 heavy cruiser heads for Surigao Strait. Find it on radar, confirm a battleship by eye, report and return alive under fire.',
    success: 'Report and return (see a battleship, radar-track 20 s)',
    note: 'Around 22:30 on October 24, 1944, a PT section lying in wait off Bohol picked up the Japanese fleet on radar. The 3 boats that closed in were chased by the destroyer Shigure\'s searchlight and guns; one had its radio knocked out and had a boat of the neighboring section relay its report. That night, 39 PT boats could not land a single torpedo on the battleship group.',
    moonLabel: 'Half moon (low in the west)',
  },
  us_06: {
    title: 'Showdown at Ormoc Bay',
    place: 'Off Palompon (west coast of Leyte)',
    placeShort: 'Off Palompon',
    objective: 'Off Palompon: destroyer Uzuki stopped, transport Sorachi Maru unloading. Find them on radar, creep in, dark shore behind you, torpedo, flee home once they move.',
    success: 'Return home. Sinking Uzuki clears the mission',
    note: 'Around 01:00 on December 12, 1944, 2 US PT boats found the destroyer Uzuki stopped off Palompon on radar, crept in with the dark shore behind them, fired 6 torpedoes from about 900 m and sank her with at least 2 hits. The transport Sorachi Maru had been guided in by 2 subchasers and was unloading. The same night as "Operation TA: To Ormoc" on the Japan tab.',
    moonLabel: 'After moonset',
  },
  us_07: {
    title: 'D-Day: Survivor Rescue',
    place: 'Off Normandy (Utah Beach)',
    placeShort: 'Off Normandy',
    objective: '06:33 off Utah: destroyer Corry sinks. Under 210 mm shore-battery fire, ferry survivors out to destroyer Fitch. Mines beyond the swept channel. Repel S-boats from the west, then a 2nd wave (game scenario). Deliver 40: friendly boats get the rest.',
    success: 'Deliver 40+ survivors to Fitch and return',
    note: 'June 6, 1944, 06:33: a mine sank destroyer Corry off Utah Beach (210 mm shore-battery shells also hit her; records differ on which sank her). Her crew spent about 2 hours in the water under shellfire. Destroyers Fitch, Hobson, Butler and an early Higgins PT rescued them; the PT moved about 60 survivors to Fitch. No S-boats came off Utah that morning; the attack here is a game scenario.',
    moonLabel: 'Day (after sunrise)',
    hard: {
      objective: '06:33 off Utah: destroyer Corry sinks. 3 shore batteries fire 210 mm; ferry survivors out to destroyer Fitch. Many mines beyond the swept channel. Repel 3 S-boats from the west, then a 2nd wave (game scenario). At 40, friendly boats get the rest.',
      success: 'Deliver 40+ survivors to Fitch and return',
      note: 'June 6, 1944, 06:33: a mine sank destroyer Corry off Utah (210 mm shore-battery shells hit her too; records differ on the cause). Her crew spent about 2 hours in the sea under fire. Destroyers Fitch, Hobson, Butler and an early Higgins PT saved them; the PT took about 60 to Fitch. No S-boats came off Utah that morning. Game scenario: the attack, 3rd S-boat, 2 more batteries, more mines.',
    },
  },
  jp_01: {
    title: 'Night Convoy Escort',
    place: 'North coast of Guadalcanal (off Kamimbo)',
    placeShort: 'North Guadalcanal',
    objective: 'Escort 3 Daihatsu barges ashore. US PTs hunt the nearest, most visible: speed or firing marks you first. Barge hunted: move in, fire back. Red line: full-speed turn',
    success: 'Land 2+ barges, return. All 3: more landing points',
    note: 'In December 1942, moonlit Daihatsu barge runs on Guadalcanal\'s north coast, blocked by US PTs and night aircraft, delivered not even half the planned loads. On the night of December 9, PT-44 and PT-59 attacked barges off Kamimbo. No record shows Japanese torpedo boats escorting barges and fighting PTs; this night is a game scenario (your boat: a 1944 T-38 stand-in).',
    hard: {
      objective: 'Escort 3 Daihatsu barges ashore. A Hayabusa gunboat astern shoots PTs raiding it or barges, and chasers. Barge hunted: move in, fire back. Red line: full-speed turn',
      success: 'Land all 3 barges, return. Lose any: no clear points',
      note: 'In December 1942, moonlit barge runs on Guadalcanal\'s north coast, blocked by US PTs and night aircraft, delivered under half the plan. On the night of December 9, PT-44 and PT-59 attacked barges off Kamimbo. No known record shows torpedo boats or Hayabusa gunboats escorting barges against PTs; this night is a game scenario (stand-ins: your boat a 1944 T-38, the gunboat a 1943-44 H-38).',
    },
  },
  jp_02: {
    title: 'Lonely Island Patrol',
    place: 'Wake Island',
    placeShort: 'Wake Island',
    objective: 'After patrol, 2 US flying boats catch you on radar. 1st run: full speed, turn at the drop. They keep coming for wakes and moving hulls: stop, hide. Home: SW lagoon.',
    success: 'Survive. Unseen after radar, back by dawn: evasion points',
    note: 'On January 30, 1944, Torpedo Boats No. 5 and No. 6 of the No. 1 class were reportedly lost (place and cause unconfirmed, as is their presence at Wake). Around then, US PB2Y flying boats from Midway bombed Wake\'s airfield at night. No record shows flying boats hunting and sinking torpedo boats; this night is a game scenario (your boat: a T-14 standing in for the No. 1 class).',
    moonLabel: 'After moonset',
  },
  jp_03: {
    title: 'Air Raid at Unten',
    place: 'Unten Harbor, Okinawa',
    placeShort: 'Unten, Okinawa',
    objective: 'Air raid: hide 6 squads of 3 in caves or cover. Stick: lead boat · [Switch] squads',
    success: 'Save 6+ of 18 boats (historically 5)',
    note: 'On October 10, 1944, US carrier aircraft raided Okinawa 5 times, morning to evening (about 1,400 sorties). At Unten Harbor (caves to hide boats, rails from cave to sea), the 27th Torpedo Boat Squadron lost 13 of 18 boats. Invented (not in sources): Yagaji cover, squad split, cave count and slots, one-by-one hauling, wave and formation counts, raid cut to 4 minutes.',
    moonLabel: 'Day (07:00 raid alarm)',
    hard: {
      objective: 'Air raid: hide 6 squads of 3 in caves or cover. Stick: lead boat · [Switch] squads',
      success: 'Save 6+ of 18 boats (historically 5)',
      note: 'On October 10, 1944, US carrier aircraft raided Okinawa 5 times, morning to evening (about 1,400 sorties). At Unten Harbor (caves to hide boats, rails from cave to sea), the 27th Torpedo Boat Squadron lost 13 of 18 boats. Invented (not in sources): Yagaji cover, squad split, cave count and slots, one-by-one hauling, wave/formation counts (Hard: 3 at once), raid cut to 4 minutes.',
    },
  },
  jp_04: {
    title: 'Operation TA: To Ormoc',
    place: 'Off Palompon (west coast of Leyte)',
    placeShort: 'Off Palompon',
    objective: 'Guard the unloading transport. US PTs unaware of you torpedo it at 900 m. Speed or firing draws them to you (near ones fire hastily). Fight away from it. Survive.',
    success: 'See the transport finish unloading, then return',
    note: 'Around 01:00 on December 12, 1944, the destroyer Uzuki, escort of the transport Sorachi Maru, lay stopped off Palompon when 2 US PT boats crept in backed by the dark shore, fired 6 torpedoes from about 900 m and sank her with at least 2 hits. Uzuki\'s return fire is a game scenario (no record found). No record shows Japanese torpedo boats at Leyte; your boat: a T-38 stand-in.',
    moonLabel: 'After moonset',
    hard: {
      objective: '3 US PTs (N, E, NE) target the transport; unaware ones torpedo it at 900 m. Speed or firing draws them to you (near ones fire hastily). Fight away from it. Survive.',
      success: 'See the transport finish unloading, then return',
      note: 'Around 01:00 on December 12, 1944, the destroyer Uzuki lay stopped off Palompon when 2 US PT boats crept in backed by the dark shore, fired 6 torpedoes from about 900 m and sank her with at least 2 hits. Uzuki\'s return fire is a game scenario (no record found). No record shows Japanese torpedo boats at Leyte; your boat: a T-38 stand-in. The 3rd PT is also a game scenario.',
    },
  },
  jp_05: {
    title: 'Captured Boat Patrol',
    place: "Off Rabaul (St. George's Channel)",
    placeShort: 'Off Rabaul',
    objective: 'After patrol, 2 US PTs you can\'t shake: they pass, then chase and fire from astern. Pass: full-speed turn. Chase: hold course, drive them off with gunfire. Home: Rabaul.',
    success: 'Survive. Return never spotted by PTs: evasion points. Sink a PT: sinking points, but your muzzle flash gives you away',
    note: 'Around Rabaul, the Japanese Navy used ex-Dutch TM-type torpedo boats salvaged at Surabaya. In February 1944 US PTs moved to Green Island; Rabaul\'s naval aircraft withdrew on February 20. No night battle between torpedo boats is recorded; this night is a game scenario (your boat: a T-14 stand-in). T-14 boats had one 13mm gun (some had 25mm). Small rounds rarely sink a wooden PT.',
  },
  jp_06: {
    title: 'Kerama: Last Sortie',
    place: 'Off the Kerama Islands, Okinawa',
    placeShort: 'Off Kerama',
    objective: 'What if you could still fight? Close on the US ships at the anchorage, torpedo them, survive.',
    success: 'Sink 1 US destroyer, return. Hard: 1 of 2 is enough',
    note: 'After the US landings in the Kerama Islands, the 27th Torpedo Boat Squadron tried to attack US ships at the anchorage, but the bombing of Unten Harbor left it unable to fight.',
  },
};

/** Title の任務の行の 2 行目（短い日付 · 短い場所。core/briefing の menuEntries が英語の時に作る。表に無い id は渡した場所のまま） */
export function missionRowSubEn(id: string, isoDate: string, place: string): string {
  return `${dateEn(isoDate, 'short')}${SEP}${MISSIONS_EN[id]?.placeShort ?? place}`;
}

export interface CampaignEn {
  name: string;
  short: string;
}

export const CAMPAIGNS_EN: Readonly<Record<string, CampaignEn>> = {
  us_pt: { name: 'US PT Campaign', short: 'US PT' },
  jp_hard: { name: 'Japan · Hard Mode', short: 'Japan' },
};
