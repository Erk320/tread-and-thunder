// ============================================================
//  Menus, settings, progression (DOM overlay)
// ============================================================
const Settings = { sfx: 0.8, music: 0.5, vibration: true, aimAssist: true, quality: 'auto', autoStep: -1, showFps: false, aiDebug: false, leftHanded: false, muted: false };
const Setup = { family: 'survival', frontRule: 'zones', frontSize: 12, tickets: 500, frontKills: 150, mode: 'ffa', mapId: 'monsoon', bots: 7, difficulty: 'normal', scoreFFA: 15, scoreTDM: 30, timeLimit: 300, playerName: 'You', playerClass: 'striker', frontClass: 'striker', playerColor: FFA_COLORS[0], playerSkin: 'standard' };
const Profile = { xp: 0, matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, shots: 0, hits: 0, damage: 0, bestStreak: 0, playTime: 0, cores: 0, armory: {}, bestWave: 0, survRuns: 0, evacs: 0, machines: 0, bosses: 0, frontMatches: 0, frontWins: 0, captures: 0, classUse: { scout: 0, striker: 0, titan: 0 } };
const PROFILE_DEFAULT = JSON.parse(JSON.stringify(Profile));

const RANKS = ['Private', 'Private First Class', 'Corporal', 'Sergeant', 'Staff Sergeant', 'Sergeant Major', 'Lieutenant', 'Captain', 'Major', 'Lieutenant Colonel', 'Colonel', 'Brigadier', 'General', 'Marshal'];
const DIFF_CHOICES = ['easy', 'normal', 'hard', 'insane', 'adaptive'];
const DIFF_LABEL = { easy: 'Recruit', normal: 'Veteran', hard: 'Elite', insane: 'Legend', adaptive: 'Adaptive' };
const SCORE_FFA = [10, 15, 20, 25, 30];
const SCORE_TDM = [20, 30, 40, 50, 75];
const TIME_CHOICES = [180, 300, 420, 600];
const MODE_INFO = {
  ffa: { name: 'Free-for-all', desc: 'Every tank for itself. First to the kill limit wins.' },
  tdm: { name: 'Team deathmatch', desc: 'Blue against Red. Team kills add up; friendly fire is off.' },
  survival: { name: 'Survival', desc: 'Hold out against waves of machines.' },
  front: { name: 'Frontline', desc: 'Two armies, one large battlefield.' },
};
const FAMILY = {
  survival: { name: 'Survival', art: 'survival', line: 'Waves of machines, upgrades, one dark valley', brief: 'Scout Blackout Valley, switch its landmarks back on and hold out against the machines. Every wave you clear lets you fit a module for the rest of the run. Cores you bring home buy permanent armory upgrades.' },
  front: { name: 'Frontline', art: 'front', line: 'Up to 12 against 12 over five sectors', brief: 'Two armies meet at Kestrel Crossing. Fight for its five sectors with your squad, deploy where you are needed and drain the other side of tickets.' },
  multi: { name: 'Multiplayer', art: 'multi', line: 'Free-for-all and team deathmatch on four maps', brief: '' },
};
const FRONT_RULES = { zones: { name: 'Control sectors', desc: 'Hold more sectors than the enemy and their tickets drain. Every tank lost costs one too.' }, tdm: { name: 'Team deathmatch', desc: 'No sectors, only kills. First side to the limit wins.' } };
const TICKETS = [250, 500, 800], FRONT_KILLS = [100, 150, 250], FRONT_SIZES = [8, 12];
const teamPaint = () => Setup.family === 'front' || (Setup.family === 'multi' && Setup.mode === 'tdm');

function levelInfo(xp) {
  let level = 1, need = 120, acc = 0;
  while (xp >= acc + need) { acc += need; level++; need += 40; }
  return { level, into: xp - acc, need };
}
function rankName(level) { return RANKS[Math.min(RANKS.length - 1, level - 1)]; }
function effQuality() {
  if (Settings.quality !== 'auto') return Settings.quality;
  return (typeof App !== 'undefined' && App.autoQ) || 'high';
}

function loadAll(hot) {
  const saved = Store.load() || {};
  const pickKnown = (dst, src) => { if (!src || typeof src !== 'object') return; for (const k of Object.keys(dst)) if (k in src && typeof src[k] === typeof dst[k]) dst[k] = src[k]; };
  pickKnown(Settings, saved.settings); pickKnown(Setup, saved.setup); pickKnown(Profile, saved.profile);
  if (hot) { pickKnown(Settings, hot.settings); pickKnown(Setup, hot.setup); }
  for (const c of FRONT_IDS) if (typeof Profile.classUse[c] !== 'number') Profile.classUse[c] = 0;
  if (!MAPS.some((m) => m.id === Setup.mapId)) Setup.mapId = MAPS[0].id;
  if (!CLASS_IDS.includes(Setup.playerClass)) Setup.playerClass = 'striker'; if (!FRONT_IDS.includes(Setup.frontClass)) Setup.frontClass = 'striker';
  if (Setup.mode !== 'ffa' && Setup.mode !== 'tdm') Setup.mode = 'ffa';
  if (!FAMILY[Setup.family]) Setup.family = 'survival'; if (!FRONT_RULES[Setup.frontRule]) Setup.frontRule = 'zones'; if (!TICKETS.includes(Setup.tickets)) Setup.tickets = 500; if (!FRONT_KILLS.includes(Setup.frontKills)) Setup.frontKills = 150; if (!FRONT_SIZES.includes(Setup.frontSize)) Setup.frontSize = 12;
  const arm = {}; for (const k in ARMORY) { const v = Math.floor(+(Profile.armory || {})[k]) || 0; if (v > 0) arm[k] = Math.min(ARMORY[k].max, v); } Profile.armory = arm;
  if (!FFA_COLORS.includes(Setup.playerColor)) Setup.playerColor = FFA_COLORS[0];
  if (!DIFF_CHOICES.includes(Setup.difficulty)) Setup.difficulty = 'normal';
  if (!SCORE_FFA.includes(Setup.scoreFFA)) Setup.scoreFFA = 15;
  if (!SCORE_TDM.includes(Setup.scoreTDM)) Setup.scoreTDM = 30;
  if (!TIME_CHOICES.includes(Setup.timeLimit)) Setup.timeLimit = 300;
  Setup.bots = clamp(Math.round(Setup.bots) || 7, 1, 11);
  const lvl = levelInfo(Profile.xp).level;
  const sk = SKINS.find((s) => s.id === Setup.playerSkin);
  if (!sk || sk.level > lvl) Setup.playerSkin = 'standard';
  if (!['auto', 'low', 'medium', 'high'].includes(Settings.quality)) Settings.quality = 'auto'; Settings.autoStep = clamp(Math.round(Settings.autoStep), -1, 5);
  Setup.playerName = String(Setup.playerName || 'You').slice(0, 12);
}
function saveAll() { Store.save({ settings: Settings, setup: Setup, profile: Profile }); }

const ICONS = {
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.2 8.6a4.8 4.8 0 0 1 0 6.8M18.8 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  fs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2.4" fill="none"/></svg>',
};

function drawInsignia(c, level) {
  const g = c.getContext('2d'), W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  g.save();
  g.scale(W / 40, H / 40);
  g.fillStyle = '#2a271f';
  rrect(g, 1, 1, 38, 38, 6); g.fill();
  g.strokeStyle = '#e8c35a'; g.fillStyle = '#e8c35a'; g.lineWidth = 3.4; g.lineJoin = 'miter'; g.lineCap = 'butt';
  const chev = (y) => { g.beginPath(); g.moveTo(9, y + 6); g.lineTo(20, y); g.lineTo(31, y + 6); g.stroke(); };
  const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  if (level <= 3) { for (let i = 0; i < level; i++) chev(10 + i * 7); }
  else if (level <= 6) { for (let i = 0; i < 3; i++) chev(7 + i * 6); for (let i = 0; i < level - 3; i++) { g.beginPath(); g.moveTo(9, 26 + i * 4); g.quadraticCurveTo(20, 32 + i * 4, 31, 26 + i * 4); g.stroke(); } }
  else if (level <= 8) { for (let i = 0; i < level - 6; i++) g.fillRect(13, 11 + i * 10, 14, 6); }
  else if (level <= 11) { g.beginPath(); g.moveTo(20, 8); g.lineTo(30, 20); g.lineTo(20, 32); g.lineTo(10, 20); g.closePath(); g.fill(); g.fillStyle = '#2a271f'; g.beginPath(); g.arc(20, 20, 3 + (level - 9), 0, TAU); g.fill(); }
  else { const n = Math.min(4, level - 10); for (let i = 0; i < n; i++) star(20 + (i - (n - 1) / 2) * (n > 2 ? 8 : 11), 20, n > 2 ? 5 : 7); }
  g.restore();
}

const svgIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CORE_SVG = '<svg class="core" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.700 5v10L12 22l-8.700-5V7z" fill="#d98a1e"/><circle cx="12" cy="12" r="4" fill="#fff0c8"/></svg>';
const GEAR_SVG = '<svg class="core" viewBox="0 0 24 24" aria-hidden="true"><path fill="#8a7440" fill-rule="evenodd" d="M10 2h4l.6 3 2.200 1 2.700-1.700 2.700 2.800L20.500 9.700l.9 2.200L24 12.500v3l-2.700.6-.9 2 1.700 2.700-2.300 2.200-2.800-1.500-2.200.9L14 24h-4l-.6-2.700-2.200-.9L4.500 22 2 19.500l1.600-2.600-1-2.200L0 14v-4l2.800-.6 1-2.100L2.200 4.700 4.700 2.200l2.600 1.600 2.100-.9zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z"/></svg>';

const UI = {
  root: null, cur: null, backTo: 'main', settingsBack: 'main',
  dlg: null, depOn: false, depTick: 0,

  init() {
    this.root = document.getElementById('ui');
    this.root.innerHTML = this.templates();
    this.toastEl = document.getElementById('toast');
    this.root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      App.userGesture();
      Sound.play('click', null, null, 0.6);
      this.act(b.dataset.act, b);
    });
    this.root.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.range) { Settings[el.dataset.range] = el.value / 100; App.applyAudio(); this.syncRangeLabels(); }
    });
    this.root.addEventListener('change', (e) => {
      const el = e.target;
      if (el.dataset.range) saveAll();
      if (el.id === 'callsign') { Setup.playerName = this.cleanName(el.value); el.value = Setup.playerName; saveAll(); }
    });
    window.addEventListener('keydown', (e) => {
      if (this.cur === 'dialog' && this.dlg) { if (this.dlg.type === 'draft' && /^Digit[1-3]$/.test(e.code)) { const id = this.dlg.choices[+e.code[5] - 1]; if (id) { e.preventDefault(); this.act('module', { dataset: { v: id } }); } } else if (this.dlg.type === 'shop' && (e.code === 'Escape' || e.code === 'KeyB')) { e.preventDefault(); this.act('dlg-close'); } return; }
      if (this.cur === 'deploy' && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); this.act('dep-go'); return; }
      if (e.code === 'Escape' && ['setup', 'help', 'settings', 'stats'].includes(this.cur)) { e.preventDefault(); this.act('back'); }
    });
    const fsOk = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
    this.root.querySelectorAll('[data-act="fullscreen"]').forEach((b) => { b.hidden = !fsOk; });
    this.refreshMain();
  },

  cleanName(v) { return (String(v || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 12)) || 'You'; },

  templates() {
    const backBtn = `<button class="back" data-act="back" aria-label="Back">${ICONS.back}<span>Back</span></button>`;
    return `
<div class="screen" id="scr-main">
  <div class="main-shade"></div>
  <div class="main-grid">
    <div class="brand">
      <h1 class="logo"><span>Tread</span><em>&amp;</em><span>Thunder</span></h1>
      <p class="sub">Top-down tank battles against bots that see, hear, plan and adapt.</p>
      <div class="rank-chip" id="rank-chip"></div>
    </div>
    <div class="actions">
      <div class="posters" id="posters"></div>
      <div class="row">
        <button class="btn primary" data-act="quick"><span>Play</span><small id="quick-desc"></small></button>
        <button class="btn" data-act="help">How to play</button>
        <button class="btn" data-act="settings">Settings</button>
        <button class="btn" data-act="stats">Record</button>
      </div>
      <p class="rotate-hint">Turn your phone sideways for the best view.</p>
    </div>
  </div>
  <div class="tools">
    <button class="icon-btn" data-act="mute" id="btn-mute" aria-label="Sound on or off"></button>
    <button class="icon-btn" data-act="fullscreen" aria-label="Fullscreen">${ICONS.fs}</button>
  </div>
</div>

<div class="screen" id="scr-setup">
  <div class="sheet tall">
    <header class="sheet-head">${backBtn}<h2 id="setup-title"></h2><button class="btn primary deploy-top" data-act="deploy">Deploy</button></header>
    <div class="sheet-body scroll">
      <section id="sec-brief"><div class="brief" id="brief"></div></section>
      <section id="sec-front"><h3>Rules of engagement</h3><div class="cards two" id="front-cards"></div></section>
      <section id="sec-mode"><h3>Mode</h3><div class="cards two" id="mode-cards"></div></section>
      <section id="sec-map"><h3>Battlefield</h3><div class="cards four" id="map-cards"></div></section>
      <section id="sec-armory"><h3>Armory <span class="cores" id="cores"></span></h3><p class="lead">Permanent upgrades for every Survival run. Earn cores by clearing waves, beating bosses and evacuating in time.</p><div class="arms" id="arms"></div></section>
      <section><h3>Tank</h3><div class="cards three" id="tank-cards"></div>
        <div class="paint">
          <div class="paint-col"><h4>Paint</h4><div class="swatches" id="swatches"></div><p class="note" id="paint-note"></p></div>
          <div class="paint-col"><h4>Finish</h4><div class="skins" id="skins"></div></div>
        </div>
      </section>
      <section><h3>Settings</h3>
        <div class="opts" id="opts"></div>
        <label class="name-row"><span>Callsign</span><input id="callsign" maxlength="12" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
      </section>
      <div class="deploy-bottom"><button class="btn primary big" data-act="deploy"><span>Deploy</span><small id="deploy-desc"></small></button></div>
    </div>
  </div>
</div>

<div class="screen dim" id="scr-dialog"><div class="sheet dlg"><div class="scroll" id="dlg-body"></div></div></div>
<div class="screen depl" id="scr-deploy"><div class="sheet dlg" id="dep-body"></div></div>

<div class="screen" id="scr-help">
  <div class="sheet tall">
    <header class="sheet-head">${backBtn}<h2>How to play</h2></header>
    <div class="sheet-body scroll" id="help-body"></div>
  </div>
</div>

<div class="screen" id="scr-settings">
  <div class="sheet">
    <header class="sheet-head">${backBtn}<h2>Settings</h2></header>
    <div class="sheet-body scroll" id="settings-body"></div>
  </div>
</div>

<div class="screen" id="scr-stats">
  <div class="sheet">
    <header class="sheet-head">${backBtn}<h2>Service record</h2></header>
    <div class="sheet-body scroll" id="stats-body"></div>
  </div>
</div>

<div class="screen dim" id="scr-pause">
  <div class="sheet small">
    <header class="sheet-head"><h2>Paused</h2></header>
    <div class="sheet-body">
      <p class="pause-info" id="pause-info"></p>
      <div class="stack">
        <button class="btn primary big" data-act="resume">Resume</button>
        <button class="btn" data-act="restart">Restart</button>
        <button class="btn" data-act="pause-settings">Settings</button>
        <button class="btn" data-act="quit">Leave battle</button>
      </div>
    </div>
  </div>
</div>

<div class="screen dim" id="scr-results">
  <div class="sheet tall">
    <div class="sheet-body scroll" id="results-body"></div>
    <footer class="sheet-foot">
      <button class="btn" data-act="res-menu">Main menu</button>
      <button class="btn" data-act="res-setup">Change setup</button>
      <button class="btn primary" data-act="rematch">Play again</button>
    </footer>
  </div>
</div>`;
  },

  show(id) {
    this.cur = id;
    this.root.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === 'scr-' + id));
    if (id === 'main') this.refreshMain();
    if (id === 'setup') this.renderSetup();
    if (id === 'help') this.renderHelp();
    if (id === 'settings') this.renderSettings();
    if (id === 'stats') this.renderStats();
    const body = this.root.querySelector('#scr-' + id + ' .scroll');
    if (body && id !== 'setup') body.scrollTop = 0;
  },
  hide() { this.cur = null; this.root.querySelectorAll('.screen').forEach((s) => s.classList.remove('on')); },

  toast(text, dur = 2.6) {
    const t = this.toastEl;
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => t.classList.remove('on'), dur * 1000);
  },

  act(a, el) {
    const v = el && el.dataset ? el.dataset.v : undefined;
    switch (a) {
      case 'quick': App.startMatch(this.cfgFromSetup()); break;
      case 'setup': this.show('setup'); break;
      case 'help': this.show('help'); break;
      case 'settings': this.settingsBack = 'main'; this.show('settings'); break;
      case 'stats': this.show('stats'); break;
      case 'back':
        if (this.cur === 'settings') { saveAll(); this.show(this.settingsBack); }
        else if (this.cur === 'setup') { this.readName(); saveAll(); this.show('main'); }
        else this.show('main');
        break;
      case 'deploy': this.readName(); saveAll(); App.startMatch(this.cfgFromSetup()); break;
      case 'family': Setup.family = v; saveAll(); this.show('setup'); this.root.querySelector('#scr-setup .scroll').scrollTop = 0; break;
      case 'frule': Setup.frontRule = v; this.renderSetup(); break;
      case 'arm': { const A = ARMORY[v], l = Profile.armory[v] || 0, c = A.cost[l]; if (l < A.max && Profile.cores >= c) { Profile.cores -= c; Profile.armory[v] = l + 1; saveAll(); Sound.play('upgrade', null, null, 0.8); this.renderArmory(); } else if (l < A.max) this.toast(`${A.n} costs ${c} cores. You have ${Profile.cores}.`); break; }
      case 'module': { const g = App.game; if (g.dialog && g.dialog.choices.includes(v)) { const back = g.dialog.back; g.chooseModule(v); if (back === 'shop') g.dialog = { type: 'shop' }; } break; }
      case 'reroll': if (App.game.reroll()) this.renderDialog(App.game); break;
      case 'skip': App.game.skipDraft(); break;
      case 'buy': { const g = App.game; if (g.buy(v)) { if (g.dialog) this.renderDialog(g); } else { Sound.play('denied'); this.toast(g.slots && !g.slots.some((q) => !q || (q.type === v && q.n < g.stack)) ? 'Your gear slots are full' : 'Not enough scrap'); } break; }
      case 'dlg-close': App.game.dialog = null; break;
      case 'evac': App.game.evacuate(); break;
      case 'dep-spot': if (App.game.dep) { App.game.dep.sel = +v; this.updateDeploy(App.game, true); } break;
      case 'dep-cls': if (App.game.dep) { App.game.dep.cls = v; Setup.frontClass = v; this.renderDeploy(App.game); } break;
      case 'dep-go': if (App.game.dep) { App.game.dep.go = true; this.updateDeploy(App.game, true); } break;
      case 'res-armory': App.quitToMenu('setup'); { const a = document.getElementById('sec-armory'); if (a) a.scrollIntoView(); } break;
      case 'mode': Setup.mode = v; this.renderSetup(); break;
      case 'map': Setup.mapId = v; this.renderSetup(); break;
      case 'tank': Setup[Setup.family === 'front' ? 'frontClass' : 'playerClass'] = v; this.renderSetup(); break;
      case 'color': Setup.playerColor = v; this.renderSetup(); break;
      case 'skin': {
        const sk = SKINS.find((s) => s.id === v);
        if (sk && sk.level <= levelInfo(Profile.xp).level) { Setup.playerSkin = v; this.renderSetup(); }
        else if (sk) this.toast(`${sk.name} finish unlocks at level ${sk.level}`);
        break;
      }
      case 'step': this.step(el.dataset.k, +el.dataset.d); break;
      case 'toggle': Settings[el.dataset.k] = !Settings[el.dataset.k]; saveAll(); App.applySettings(); this.renderSettings(); break;
      case 'quality': Settings.quality = v; saveAll(); App.applySettings(); this.renderSettings(); break;
      case 'mute': Settings.muted = !Settings.muted; saveAll(); App.applyAudio(); this.refreshMain(); break;
      case 'fullscreen': App.toggleFullscreen(); break;
      case 'resume': App.resume(); break;
      case 'restart': App.restart(); break;
      case 'quit': App.quitToMenu('main'); break;
      case 'pause-settings': this.settingsBack = 'pause'; this.show('settings'); break;
      case 'rematch': App.restart(); break;
      case 'res-setup': App.quitToMenu('setup'); break;
      case 'res-menu': App.quitToMenu('main'); break;
      case 'reset-stats': this.root.querySelector('#reset-confirm').hidden = false; break;
      case 'reset-no': this.root.querySelector('#reset-confirm').hidden = true; break;
      case 'reset-yes':
        Object.assign(Profile, JSON.parse(JSON.stringify(PROFILE_DEFAULT)));
        Setup.playerSkin = 'standard';
        saveAll(); this.renderStats(); this.toast('Service record erased');
        break;
      default: break;
    }
  },

  readName() { const el = document.getElementById('callsign'); if (el) Setup.playerName = this.cleanName(el.value); },

  cfgFromSetup() {
    const c = { difficulty: Setup.difficulty, playerName: Setup.playerName, playerClass: Setup.playerClass, playerColor: Setup.playerColor, playerSkin: Setup.playerSkin, quality: effQuality() };
    if (Setup.family === 'survival') return Object.assign(c, { mode: 'survival', mapId: SURVIVAL_MAP.id, bots: 0, scoreLimit: 0, timeLimit: Infinity, armory: Object.assign({}, Profile.armory) });
    if (Setup.family === 'front') return Object.assign(c, { playerClass: Setup.frontClass, mode: 'front', mapId: FRONT_MAP.id, size: Setup.frontSize, bots: Setup.frontSize * 2 - 1, rule: Setup.frontRule, tickets: Setup.tickets, scoreLimit: Setup.frontKills, timeLimit: 1800 });
    return Object.assign(c, { mode: Setup.mode, mapId: Setup.mapId, bots: Setup.bots, scoreLimit: Setup.mode === 'ffa' ? Setup.scoreFFA : Setup.scoreTDM, timeLimit: Setup.timeLimit });
  },

  setupSummary() {
    if (Setup.family === 'survival') return `Survival · ${DIFF_LABEL[Setup.difficulty]}`;
    if (Setup.family === 'front') return `Frontline · ${Setup.frontSize} v ${Setup.frontSize} · ${Setup.frontRule === 'zones' ? `${Setup.tickets} tickets` : `${Setup.frontKills} kills`} · ${DIFF_LABEL[Setup.difficulty]}`;
    return `${MODE_INFO[Setup.mode].name} · ${mapById(Setup.mapId).name} · ${Setup.bots} bot${Setup.bots > 1 ? 's' : ''} · ${DIFF_LABEL[Setup.difficulty]}`;
  },

  refreshMain() {
    const q = document.getElementById('quick-desc');
    if (q) q.textContent = this.setupSummary().split(' · ').slice(0, 2).join(' · ');
    const po = document.getElementById('posters');
    if (po) { const st = { survival: Profile.bestWave ? `Best: wave ${Profile.bestWave}` : 'New mode', front: Profile.frontMatches ? `${Profile.frontWins} of ${Profile.frontMatches} won` : 'New mode', multi: 'New map: Monsoon Ruins' }; po.innerHTML = Object.keys(FAMILY).map((k) => `<button class="poster" data-act="family" data-v="${k}"><img src="${ART[FAMILY[k].art] || ''}" alt="" draggable="false"><span class="pt"><b>${FAMILY[k].name}</b><span>${FAMILY[k].line}</span><i>${st[k]}</i></span></button>`).join(''); }
    const mb = document.getElementById('btn-mute');
    if (mb) mb.innerHTML = Settings.muted ? ICONS.mute : ICONS.sound;
    const chip = document.getElementById('rank-chip');
    if (chip) {
      const L = levelInfo(Profile.xp);
      chip.innerHTML = `<canvas width="80" height="80" class="insignia"></canvas><div class="rank-txt"><b>${escapeHtml(rankName(L.level))}</b><span>Level ${L.level} · ${L.into} / ${L.need} XP</span><div class="xpbar"><i style="width:${(100 * L.into / L.need).toFixed(1)}%"></i></div></div>`;
      drawInsignia(chip.querySelector('canvas'), L.level);
    }
  },

  step(k, d) {
    if (k === 'bots') Setup.bots = clamp(Setup.bots + d, 1, 11);
    else if (k === 'difficulty') Setup.difficulty = DIFF_CHOICES[(DIFF_CHOICES.indexOf(Setup.difficulty) + d + DIFF_CHOICES.length) % DIFF_CHOICES.length];
    else if (k === 'size') Setup.frontSize = Setup.frontSize === 8 ? 12 : 8;
    else if (k === 'tickets') Setup.tickets = TICKETS[clamp(TICKETS.indexOf(Setup.tickets) + d, 0, 2)];
    else if (k === 'fkills') Setup.frontKills = FRONT_KILLS[clamp(FRONT_KILLS.indexOf(Setup.frontKills) + d, 0, 2)];
    else if (k === 'score') {
      const arr = Setup.mode === 'ffa' ? SCORE_FFA : SCORE_TDM, key = Setup.mode === 'ffa' ? 'scoreFFA' : 'scoreTDM';
      Setup[key] = arr[clamp(arr.indexOf(Setup[key]) + d, 0, arr.length - 1)];
    } else if (k === 'time') Setup.timeLimit = TIME_CHOICES[clamp(TIME_CHOICES.indexOf(Setup.timeLimit) + d, 0, TIME_CHOICES.length - 1)];
    this.renderOpts();
    this.updateDeployDesc();
  },

  updateDeployDesc() { const el = document.getElementById('deploy-desc'); if (el) el.textContent = this.setupSummary(); },

  dpr() { return Math.min(2, window.devicePixelRatio || 1); },

  renderSetup() {
    const $ = (id) => document.getElementById(id), fam = Setup.family, F = FAMILY[fam];
    $('setup-title').textContent = F.name;
    for (const [id, on] of [['sec-brief', fam !== 'multi'], ['sec-front', fam === 'front'], ['sec-mode', fam === 'multi'], ['sec-map', fam === 'multi'], ['sec-armory', fam === 'survival']]) $(id).hidden = !on;
    if (fam !== 'multi') { const m = fam === 'survival' ? SURVIVAL_MAP : FRONT_MAP; $('brief').innerHTML = `<img src="${ART['map_' + m.id] || ''}" alt="Map of ${m.name}"><div><h4>${m.name}</h4><p>${F.brief}</p><div class="tags">${m.tags.map((t) => `<span>${t}</span>`).join('')}${fam === 'survival' && Profile.bestWave ? `<span class="hot">Best: wave ${Profile.bestWave}</span>` : ''}</div></div>`; }
    if (fam === 'front') $('front-cards').innerHTML = Object.keys(FRONT_RULES).map((k) => `<button class="card ${Setup.frontRule === k ? 'sel' : ''}" data-act="frule" data-v="${k}"><h4 class="t0">${FRONT_RULES[k].name}</h4><p>${FRONT_RULES[k].desc}</p></button>`).join('');
    if (fam === 'survival') this.renderArmory();
    $('mode-cards').innerHTML = ['ffa', 'tdm'].map((m) => `
      <button class="card mode-card ${Setup.mode === m ? 'sel' : ''}" data-act="mode" data-v="${m}">
        <canvas class="mode-ico" width="96" height="64" data-mode="${m}"></canvas>
        <div><h4>${MODE_INFO[m].name}</h4><p>${MODE_INFO[m].desc}</p></div>
      </button>`).join('');
    this.root.querySelectorAll('canvas[data-mode]').forEach((c) => this.drawModeIcon(c, c.dataset.mode));
    $('map-cards').innerHTML = MAPS.map((m) => `
      <button class="card map-card ${Setup.mapId === m.id ? 'sel' : ''}" data-act="map" data-v="${m.id}">
        <img src="${ART['map_' + m.id] || ''}" alt="">
        <h4>${m.name}</h4><p>${m.blurb}</p>
        <div class="tags">${m.tags.map((t) => `<span>${t}</span>`).join('')}</div>
      </button>`).join('');
    const color = teamPaint() ? TEAM_COLORS[0] : Setup.playerColor;
    const front = fam === 'front', curTank = front ? Setup.frontClass : Setup.playerClass; $('tank-cards').className = 'cards ' + (front ? 'roles' : 'three');
    $('tank-cards').innerHTML = (front ? FRONT_IDS : CLASS_IDS).map((id) => {
      const c = CLASSES[id], R = ROLES[id];
      const bars = ['Armor', 'Speed', 'Firepower'].map((n, i) => `<span>${n}</span><div class="bar"><i style="width:${c.stats[i] * 20}%"></i></div>`).join('');
      return `<button class="card tank-card ${curTank === id ? 'sel' : ''}" data-act="tank" data-v="${id}">
        <canvas data-tank="${id}"></canvas>
        ${front ? '<div class="tb">' : ''}<h4>${c.name}${front ? `<span class="role">${R.role}</span>` : ''}</h4><p>${front ? R.line : c.desc}</p>
        <div class="bars">${bars}</div>
        <p class="abil"><b>${c.abilityName}</b> · ${front ? ABIL_TEXT[c.ability] : `${c.abilityCd}s cooldown`}</p>${front ? `<p class="vs">${R.best}</p></div>` : ''}
      </button>`;
    }).join('');
    const dpr = this.dpr();
    this.root.querySelectorAll('canvas[data-tank]').forEach((c) => {
      c.width = 220 * dpr; c.height = 120 * dpr;
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      this.drawBlueprint(g, 220, 120);
      drawTankPreview(g, c.dataset.tank, color, Setup.playerSkin, 110, 62, 1.55, -0.35, -0.75);
    });
    $('swatches').innerHTML = FFA_COLORS.map((col) => `<button class="sw ${Setup.playerColor === col ? 'sel' : ''}" style="--c:${col}" data-act="color" data-v="${col}" aria-label="Paint ${col}" ${teamPaint() ? 'disabled' : ''}></button>`).join('');
    $('paint-note').textContent = teamPaint() ? 'Team battles use team colors: you fight for Blue.' : '';
    const lvl = levelInfo(Profile.xp).level;
    $('skins').innerHTML = SKINS.map((s) => {
      const locked = s.level > lvl;
      return `<button class="skin ${Setup.playerSkin === s.id ? 'sel' : ''} ${locked ? 'locked' : ''}" data-act="skin" data-v="${s.id}">
        <canvas data-skin="${s.id}"></canvas><span>${locked ? ICONS.lock + 'Lv ' + s.level : s.name}</span></button>`;
    }).join('');
    this.root.querySelectorAll('canvas[data-skin]').forEach((c) => {
      c.width = 72 * dpr; c.height = 52 * dpr;
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      drawTankPreview(g, curTank, color, c.dataset.skin, 36, 27, 0.78, -0.35, -0.35);
    });
    this.renderOpts();
    const cs = $('callsign');
    if (cs && document.activeElement !== cs) cs.value = Setup.playerName;
    this.updateDeployDesc();
  },

  renderOpts() {
    const sc = Setup.mode === 'ffa' ? Setup.scoreFFA : Setup.scoreTDM;
    const teamNote = Setup.mode === 'tdm' ? ` · ${Math.ceil((Setup.bots + 1) / 2)} v ${Math.floor((Setup.bots + 1) / 2)}` : '';
    const row = (label, k, val, hint) => `
      <div class="opt"><div><label>${label}</label>${hint ? `<small>${hint}</small>` : ''}</div>
        <div class="stepper"><button data-act="step" data-k="${k}" data-d="-1" aria-label="Less">&minus;</button><output>${val}</output><button data-act="step" data-k="${k}" data-d="1" aria-label="More">+</button></div>
      </div>`;
    const skill = row(Setup.family === 'survival' ? 'Difficulty' : 'Bot skill', 'difficulty', DIFF_LABEL[Setup.difficulty], Setup.difficulty === 'adaptive' ? (Setup.family === 'survival' ? 'Close to Veteran' : 'Matches your form as you play') : Setup.family === 'survival' ? { easy: 'Weaker machines, 25% fewer cores', normal: 'The intended challenge', hard: 'Tougher machines, 30% more cores', insane: 'No mercy, 60% more cores' }[Setup.difficulty] : '');
    if (Setup.family === 'survival') { document.getElementById('opts').innerHTML = skill; return; }
    if (Setup.family === 'front') { document.getElementById('opts').innerHTML = row('Army size', 'size', `${Setup.frontSize} v ${Setup.frontSize}`, 'Squads of four') + skill + (Setup.frontRule === 'zones' ? row('Tickets', 'tickets', Setup.tickets, { 150: 'About 4 minutes', 300: 'About 8 minutes', 500: 'About 13 minutes' }[Setup.tickets]) : row('Kill limit', 'fkills', Setup.frontKills, '')); return; }
    document.getElementById('opts').innerHTML =
      row('Bots', 'bots', `${Setup.bots}${teamNote}`, '') +
      row('Bot skill', 'difficulty', DIFF_LABEL[Setup.difficulty], Setup.difficulty === 'adaptive' ? 'Matches your form as you play' : '') +
      row(Setup.mode === 'ffa' ? 'Kill limit' : 'Team kill limit', 'score', sc, '') +
      row('Time limit', 'time', `${Setup.timeLimit / 60} min`, '');
  },

  renderArmory() {
    document.getElementById('cores').innerHTML = `${CORE_SVG}${Profile.cores} cores`;
    document.getElementById('arms').innerHTML = Object.keys(ARMORY).map((k) => { const A = ARMORY[k], l = Profile.armory[k] || 0, done = l >= A.max, c = A.cost[l], pips = Array.from({ length: A.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join(''); return `<div class="arm"><div><b>${A.n}</b><p>${A.lv ? `Start each run with ${A.lv[Math.min(l, A.max - 1)]}` : A.d}</p><div class="pips">${pips}</div></div><button class="btn ${!done && Profile.cores >= c ? 'primary' : ''}" data-act="arm" data-v="${k}" ${done ? 'disabled' : ''} aria-label="${done ? 'Fully upgraded' : `Upgrade ${A.n} for ${c} cores`}">${done ? 'Max' : CORE_SVG + c}</button></div>`; }).join('');
  },

  // ---------- survival dialogs and frontline deployment ----------
  sync(g) {
    const d = g.dialog || null;
    if (d !== this.dlg) { this.dlg = d; App.input.releaseAll(); if (d) { App.input.enabled = false; this.renderDialog(g); this.show('dialog'); } else { this.hide(); App.input.enabled = true; App.last = 0; } }
    const dep = !!g.dep && g.state === 'playing' && g.player.respawnT < 2.9;
    if (dep !== this.depOn) { this.depOn = dep; App.input.releaseAll(); if (dep) { this.renderDeploy(g); this.show('deploy'); } else if (this.cur === 'deploy') { this.hide(); saveAll(); } }
    if (dep && performance.now() - this.depTick > 90) { this.depTick = performance.now(); this.updateDeploy(g); }
  },
  renderDialog(g) {
    const d = g.dialog, el = document.getElementById('dlg-body'), own = Object.keys(g.levels).filter((k) => g.levels[k] > 0);
    if (d.type === 'draft') {
      const cards = d.choices.map((id, i) => { const m = MODULES[id], l = g.lv(id), syn = SYNERGIES.find((s) => s.need.includes(id) && s.need.some((q) => q !== id && g.lv(q))), other = syn && !l ? syn : null; return `<button class="mod r-${m.r}" data-act="module" data-v="${id}"><span class="rar">${RARITY[m.r].n}</span><span class="ic">${svgIcon(m.i)}</span><b>${m.n}</b><span class="lvl">${l ? `Level ${l} to ${l + 1}` : 'New'}</span><p>${m.d(l + 1)}</p>${other ? `<span class="syn">${other.n}: ${other.d}</span>` : ''}<kbd>${i + 1}</kbd></button>`; }).join(''), rc = g.rerollCost();
      el.innerHTML = `<div class="dlg-head"><h2>${d.title}</h2><p>${d.sub || ''}</p></div><div class="mods">${cards}</div><div class="dlg-foot"><span class="have">${own.map((k) => `<i title="${MODULES[k].n}" class="chip-mod r-${MODULES[k].r}">${svgIcon(MODULES[k].i)}<u>${g.levels[k]}</u></i>`).join('') || 'No modules fitted yet'}</span><button class="btn" data-act="reroll" ${rc > g.scrap ? 'disabled' : ''}>Reroll${rc ? ` · ${rc} scrap` : ` · ${g.rerolls} free`}</button><button class="btn" data-act="skip">Skip for 25 scrap</button></div>`;
    } else if (d.type === 'shop') {
      const p = g.player, fix = g.fixPrice(), have = (id) => g.slots.reduce((n, q) => n + (q && q.type === id ? q.n : 0), 0), dp = g.draftPrice();
      el.innerHTML = `<div class="dlg-head row"><div><h2>Workshop</h2><p>${g.phase === 'rest' ? 'The wave timer is paused while you shop.' : 'The battle is paused while you shop.'}</p></div><span class="cash">${GEAR_SVG}${g.scrap} scrap</span></div><div class="shop"><button class="ware wide ${fix > g.scrap || fix <= 0 ? 'off' : ''}" data-act="buy" data-v="fix"><span class="ic">${svgIcon(MODULES.mech.i)}</span><span><b>Repair hull</b><small>${Math.ceil(p.hp)} of ${p.maxHp} armor</small></span><em>${fix > 0 ? fix : 'Full'}</em></button><button class="ware wide ${dp > g.scrap ? 'off' : ''}" data-act="buy" data-v="module"><span class="ic">${svgIcon(MODULES.auto.i)}</span><span><b>Extra module</b><small>Pick one of three. The price rises each time.</small></span><em>${dp}</em></button>${SHOP.map(([id, c]) => `<button class="ware ${c > g.scrap ? 'off' : ''}" data-act="buy" data-v="${id}"><canvas data-pu="${id}"></canvas><span><b>${POWERUPS[id].name}</b><small>${have(id) ? `You have ${have(id)}` : POWERUPS[id].desc}</small></span><em>${c}</em></button>`).join('')}</div><div class="dlg-foot"><span class="have"></span><button class="btn primary" data-act="dlg-close">Back to the valley</button></div>`;
      el.querySelectorAll('canvas[data-pu]').forEach((c) => { c.width = c.height = 80; c.getContext('2d').drawImage(getItemSprite(c.dataset.pu), 0, 0, 80, 80); });
    } else {
      const mult = { easy: 0.75, normal: 1, hard: 1.3, insane: 1.6, adaptive: 1.1 }[g.cfg.difficulty] || 1, base = Math.round((g.cores + Math.floor(g.wave * 0.8)) * mult), ev = Math.round((g.cores + Math.floor(g.wave * 0.8)) * mult * 1.5);
      el.innerHTML = `<div class="dlg-head"><h2>Evacuation is ready</h2><p>A transport can lift you out now, or you can stay for bigger waves and more cores.</p></div><div class="evac"><button class="btn big" data-act="evac"><span>Evacuate with ${ev} cores</span><small>Ends the run with a 50% bonus</small></button><button class="btn primary big" data-act="dlg-close"><span>Stay and fight</span><small>If you are destroyed you still keep your cores (${base} so far)</small></button></div>`;
    }
    el.scrollTop = 0;
  },
  renderDeploy(g) {
    const zones = g.rule === 'zones', W = g.world, pct = (v, m) => ((100 * v) / m).toFixed(2) + '%', base = g.teamSpawns(0)[0], spot = (i, x, y, t) => `<button class="spot" data-act="dep-spot" data-v="${i}" style="left:${pct(x, W.pxW)};top:${pct(y, W.pxH)}">${t}</button>`;
    document.getElementById('dep-body').innerHTML = `<div class="dep"><div class="dep-map" style="aspect-ratio:${W.w}/${W.h}"><canvas id="dep-map"></canvas>${spot(-1, base.x + 40, W.pxH / 2, 'Base')}${zones ? g.zones.map((z) => spot(z.i, z.x, z.y, z.id)).join('') : ''}</div><div class="dep-side"><h2>Deploy</h2><p id="dep-note"></p><div class="dep-cls">${FRONT_IDS.map((id) => `<button class="card ${g.dep.cls === id ? 'sel' : ''}" data-act="dep-cls" data-v="${id}"><canvas data-tank="${id}"></canvas><b>${ROLES[id].role}</b></button>`).join('')}</div><p class="dep-role"><b>${CLASSES[g.dep.cls].name}.</b> ${ROLES[g.dep.cls].line} <em>${g.squadNeeds(g.dep.cls)}</em></p><button class="btn primary big" data-act="dep-go" id="dep-go"></button></div></div>`;
    this.root.querySelectorAll('#dep-body canvas[data-tank]').forEach((c) => { c.width = 160; c.height = 110; const x = c.getContext('2d'); x.scale(2, 2); drawTankPreview(x, c.dataset.tank, TEAM_COLORS[0], Setup.playerSkin, 40, 28, 0.78, -0.35, -0.6); }); this.updateDeploy(g, true);
  },
  updateDeploy(g) {
    const d = g.dep, c = document.getElementById('dep-map'); if (!d || !c) return; const r = c.getBoundingClientRect(), dpr = this.dpr(); if (r.width && c.width !== Math.round(r.width * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); } const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); if (r.width) App.renderer.paintMap(x, g, 0, 0, r.width, r.height, false);
    if (d.sel >= 0 && !g.canDeploy(g.zones[d.sel], 0)) d.sel = -1; this.root.querySelectorAll('.spot').forEach((b) => { const i = +b.dataset.v, z = g.zones[i], ok = i < 0 || g.canDeploy(z, 0); b.disabled = !ok; b.classList.toggle('sel', d.sel === i); b.classList.toggle('foe', i >= 0 && z.owner === 1); });
    const z = g.zones[d.sel], wait = Math.max(0, g.player.respawnT), go = document.getElementById('dep-go'); document.getElementById('dep-note').textContent = z ? `${z.id}, ${z.name}. ${z.n[0] ? z.n[0] + ' friendly ' + (z.n[0] === 1 ? 'tank' : 'tanks') : 'No friendly tanks'} there.` : g.rule === 'zones' ? 'From the base. Blue sectors that are not under attack also work.' : 'From the base.'; const t = d.go ? (wait > 0.05 ? `Deploying in ${Math.ceil(wait)}` : 'Deploying') : wait > 0.05 ? `Deploy in ${Math.ceil(wait)}` : 'Deploy'; if (go.textContent !== t) go.textContent = t;
  },

  drawBlueprint(g, w, h) {
    g.fillStyle = '#cdbb8b';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(42,39,31,0.12)';
    g.lineWidth = 1;
    for (let x = 0.5; x < w; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0.5; y < h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  },

  drawModeIcon(c, mode) {
    const dpr = this.dpr();
    c.width = 96 * dpr; c.height = 64 * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    this.drawBlueprint(g, 96, 64);
    if (mode === 'ffa') {
      const cols = [FFA_COLORS[0], FFA_COLORS[1], FFA_COLORS[2], FFA_COLORS[3]];
      const pos = [[24, 18, 0.6], [72, 18, 2.5], [24, 46, -0.6], [72, 46, -2.4]];
      pos.forEach(([x, y, a], i) => drawTankPreview(g, 'scout', cols[i], 'standard', x, y, 0.42, a, a));
    } else {
      [[22, 18], [22, 46]].forEach(([x, y]) => drawTankPreview(g, 'striker', TEAM_COLORS[0], 'standard', x, y, 0.42, 0, 0));
      [[74, 18], [74, 46]].forEach(([x, y]) => drawTankPreview(g, 'striker', TEAM_COLORS[1], 'standard', x, y, 0.42, Math.PI, Math.PI));
    }
  },

  renderHelp() {
    const body = document.getElementById('help-body');
    if (body.dataset.done) return;
    body.dataset.done = '1';
    const items = Object.keys(POWERUPS).filter((k) => !POWERUPS[k].gear).map((k) => `<div class="pu"><canvas data-pu="${k}" width="56" height="56"></canvas><div><b>${POWERUPS[k].name}</b><p>${POWERUPS[k].desc}</p></div></div>`).join('');
    const tanks = CLASS_IDS.map((id) => { const c = CLASSES[id]; return `<div class="hcard"><b>${c.name}</b><p>${c.desc}</p><p><i>Ability:</i> ${c.abilityName}, ${c.abilityCd}s cooldown.</p></div>`; }).join('');
    body.innerHTML = `
      <section><h3>Controls</h3>
        <div class="hgrid">
          <div class="hcard"><b>Touch</b><p>Drag on the left half of the screen to drive. Drag on the right half to aim, and push past the ring to fire. Tap the right half for a quick shot at the nearest enemy. The red button fires your tank's ability. Tap the score at the top to see the scoreboard, and tap gear, sector letters or the small map to use them.</p></div>
          <div class="hcard"><b>Keyboard and mouse</b><p>WASD or arrow keys drive. The mouse aims and left click fires. Space, Shift, E or right click uses your ability. Hold Tab for the scoreboard. Keys 1 to 5 use gear in Survival and send your squad to a sector on the Frontline. B opens the workshop, N starts the next wave. Esc or P pauses, M mutes.</p></div>
          <div class="hcard"><b>Gamepad</b><p>Left stick drives. Right stick aims, and pushing it all the way fires (or hold the right trigger). A, LB or RB uses your ability. The d-pad uses gear or gives squad orders, Y opens the workshop. Start pauses, Back shows the scoreboard.</p></div>
        </div>
      </section>
      <section><h3>Modes</h3>
        <div class="hgrid two">
          <div class="hcard"><b>Free-for-all</b><p>Every tank for itself. First to the kill limit wins, or whoever leads when time runs out. Destroying yourself costs a point.</p></div>
          <div class="hcard"><b>Team deathmatch</b><p>Blue against Red. Every kill counts for your team, and the first team to the limit wins. Friendly fire is off, so shoot freely.</p></div>
          <div class="hcard"><b>Survival</b><p>Waves of machines, with a boss every fifth wave. Clear a wave to fit one module for the rest of the run. Collect scrap to buy gear and repairs at the depot workshop. After each boss you can evacuate with a core bonus or stay. Cores buy permanent upgrades in the armory.</p></div>
          <div class="hcard"><b>Frontline</b><p>8 v 8 or 12 v 12. Stand in a sector to capture it. The side holding fewer sectors loses tickets over time, and every tank lost costs one more. Tap a sector letter to send your squad there, and choose where to deploy each time you return.</p></div>
        </div>
      </section>
      <section><h3>Survival: the valley</h3>
        <ul class="facts">
          <li>Six <b>landmarks</b> can be switched on by parking beside them for a moment: the radio mast, windmill, howitzer, repair bay, bomber wreck and a sealed vault.</li>
          <li>The <b>vault</b> needs three power cells. They glow blue and lie in different places each run.</li>
          <li><b>Supply caches</b> glow gold and refill after a few waves.</li>
          <li><b>Gear</b> goes into the slots above your armor. Tap one, or press 1 to 5, to use it.</li>
          <li>Tap the small map to open the big one. Starting a wave early pays extra scrap.</li>
          <li>You can fit eight different modules. Some pairs unlock a combined effect.</li>
        </ul>
      </section>
      <section><h3>Survival: the machines</h3><div class="pus">${['skitter', 'raider', 'lancer', 'brute', 'mortar', 'mender', 'carrier', 'jugg', 'overseer', 'goliath'].map((k) => `<div class="pu mob"><canvas data-mob="${k}"></canvas><div><b>${CLASSES[k].name}</b><p>${CLASSES[k].tip}</p></div></div>`).join('')}</div></section>
      <section><h3>Tanks</h3><div class="hgrid">${tanks}</div></section>
      <section><h3>Frontline: seven roles</h3><p class="lead">Frontline adds four specialist tanks, and gives every tank a trait of its own. You can change tank each time you deploy. Bots bring one Guardian per squad and switch to whatever their side is short of.</p><div class="hgrid two">${FRONT_IDS.map((id) => { const c = CLASSES[id], R = ROLES[id]; return `<div class="hcard rl"><canvas data-role="${id}"></canvas><div><b>${c.name}, ${R.role}</b><p>${R.line}</p><p><i>${c.abilityName}:</i> ${ABIL_TEXT[c.ability]} ${c.abilityCd}s cooldown.</p><p>${R.best}</p></div></div>`; }).join('')}</div><ul class="facts"><li>A tank that kills with a Guardian on it earns that Guardian points. So do repairs, shields that absorb damage, and marks.</li><li>Two repair beams on one tank don't stack, and repairs run at half speed under fire. Focus one target to beat them.</li></ul></section>
      <section><h3>Power-ups</h3><p class="lead">Power-ups appear on marked pads and sometimes drop from broken crates. Weapon power-ups replace each other; the rest stack.</p><div class="pus">${items}</div></section>
      <section><h3>Battlefield</h3>
        <ul class="facts">
          <li><b>Brick walls</b> crumble under fire. Stone walls don't.</li>
          <li><b>Red barrels</b> explode when shot and set off barrels nearby.</li>
          <li><b>Crates</b> break apart and can hide a power-up.</li>
          <li><b>Bushes</b> hide you from far away. Firing reveals you for a moment.</li>
          <li><b>Water</b> stops tanks but not shells. <b>Ice</b> is slippery. <b>Lava</b> burns.</li>
          <li><b>Boost pads</b> launch you along their arrows. <b>Teleporters</b> come in linked pairs.</li>
          <li><b>Ember Foundry</b> is fought at night: headlights and lamps light the way, and tanks in the dark can't be seen from far off.</li>
        </ul>
      </section>
      <section><h3>The bots</h3>
        <p class="lead">Every bot sees only what's in its line of sight, hears gunfire, and remembers where it last spotted you. It weighs its options several times a second: attack, chase a power-up, grab scrap to repair, fall back to cover, or hunt down a lost target. Bots lead their shots, dodge incoming shells, flank, shoot barrels next to you, and on higher skill levels bounce shots off walls. In team deathmatch they share sightings over the radio and regroup.</p>
        <p class="lead">Each bot has a personality: Aggressive, Tactician, Sniper or Scavenger. Adaptive skill reads how you're doing and tunes the opposition as the match goes. Turn on the bot thinking overlay in Settings to watch their plans live.</p>
      </section>
      <section><h3>Tips</h3>
        <ul class="facts">
          <li>Armor slowly repairs after five seconds without taking damage.</li>
          <li>Destroyed tanks drop scrap. Drive over it to repair 22 armor.</li>
          <li>Kill streaks, revenge and first blood earn bonus score and XP.</li>
          <li>Ricochet shells bounce off walls: bank them around corners.</li>
          <li>Level up to unlock new tank finishes.</li>
        </ul>
      </section>`;
    body.querySelectorAll('canvas[data-role]').forEach((c) => { c.width = 184; c.height = 132; const x = c.getContext('2d'); x.scale(2, 2); drawTankPreview(x, c.dataset.role, TEAM_COLORS[0], 'standard', 42, 34, 0.95, -0.35, -0.35); });
    body.querySelectorAll('canvas[data-mob]').forEach((c) => { const k = c.dataset.mob; c.width = c.height = 120; const x = c.getContext('2d'); x.scale(2, 2); drawTankPreview(x, k, MOB_EYE[k], 'standard', 29, 29, Math.min(1.1, 25 / (CLASSES[k].radius + 4)), -0.6, -0.6); });
    body.querySelectorAll('canvas[data-pu]').forEach((c) => {
      const dpr = this.dpr();
      c.width = 56 * dpr; c.height = 56 * dpr;
      c.getContext('2d').drawImage(getItemSprite(c.dataset.pu), 0, 0, c.width, c.height);
    });
  },

  renderSettings() {
    const tog = (k, label, hint) => `
      <div class="set-row"><div><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</div>
        <button class="switch ${Settings[k] ? 'on' : ''}" data-act="toggle" data-k="${k}" role="switch" aria-checked="${Settings[k]}" aria-label="${label}"><i></i></button></div>`;
    const rng = (k, label) => `
      <div class="set-row"><div><b>${label}</b></div>
        <div class="range"><input type="range" min="0" max="100" step="1" value="${Math.round(Settings[k] * 100)}" data-range="${k}" aria-label="${label}"><output data-out="${k}">${Math.round(Settings[k] * 100)}</output></div></div>`;
    const q = ['auto', 'low', 'medium', 'high'].map((v) => `<button class="seg ${Settings.quality === v ? 'on' : ''}" data-act="quality" data-v="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('');
    const vib = !!navigator.vibrate;
    document.getElementById('settings-body').innerHTML = `
      ${rng('sfx', 'Sound effects')}
      ${rng('music', 'Music')}
      ${tog('muted', 'Mute everything', '')}
      ${vib ? tog('vibration', 'Vibration', 'Buzz on hits and explosions') : ''}
      ${tog('aimAssist', 'Aim assist', 'Nudges touch and gamepad aim toward enemies')}
      ${tog('leftHanded', 'Left-handed controls', 'Swap the drive and aim sticks')}
      <div class="set-row"><div><b>Graphics</b><small>Auto adjusts resolution and effects to keep the game smooth</small></div><div class="segs">${q}</div></div>
      ${tog('aiDebug', 'Bot thinking overlay', 'Shows each bot\u2019s plan, path and target')}
      ${tog('showFps', 'Show frame rate', '')}
      <p class="fine">Tread &amp; Thunder runs entirely in your browser. Progress is saved on this device.</p>`;
  },

  syncRangeLabels() {
    this.root.querySelectorAll('[data-out]').forEach((o) => { o.textContent = Math.round(Settings[o.dataset.out] * 100); });
  },

  renderStats() {
    const P = Profile, L = levelInfo(P.xp);
    const kd = P.deaths ? (P.kills / P.deaths).toFixed(2) : P.kills ? P.kills.toFixed(2) : '0.00';
    const acc = P.shots ? Math.round((100 * P.hits) / P.shots) + '%' : '–';
    const wr = P.matches ? Math.round((100 * P.wins) / P.matches) + '%' : '–';
    const fav = Object.entries(P.classUse).sort((a, b) => b[1] - a[1])[0];
    const favName = fav && fav[1] > 0 ? CLASSES[fav[0]].name : '–';
    const mins = Math.round(P.playTime / 60);
    const tiles = [
      ['Matches', P.matches], ['Wins', P.wins], ['Win rate', wr], ['Kills', P.kills], ['Deaths', P.deaths], ['K/D', kd],
      ['Best wave', P.bestWave || '–'], ['Survival runs', P.survRuns], ['Machines destroyed', P.machines], ['Bosses beaten', P.bosses], ['Frontline wins', P.frontWins], ['Sectors captured', P.captures],
      ['Assists', P.assists], ['Accuracy', acc], ['Best streak', P.bestStreak], ['Damage dealt', Math.round(P.damage)], ['Time in battle', mins + ' min'], ['Favorite tank', favName],
    ].map(([k, v]) => `<div class="tile"><span>${k}</span><b>${v}</b></div>`).join('');
    const next = SKINS.find((s) => s.level > L.level);
    document.getElementById('stats-body').innerHTML = `
      <div class="rank-big"><canvas width="96" height="96" class="insignia"></canvas>
        <div><h3>${escapeHtml(rankName(L.level))}</h3><p>Level ${L.level} · ${P.xp} XP total</p>
        <div class="xpbar big"><i style="width:${(100 * L.into / L.need).toFixed(1)}%"></i></div>
        <p class="note">${L.need - L.into} XP to level ${L.level + 1}${next ? ` · next unlock: ${next.name} finish at level ${next.level}` : ''}</p></div></div>
      <div class="tiles">${tiles}</div>
      <div class="reset"><button class="btn ghost" data-act="reset-stats">Erase service record</button>
        <div class="confirm" id="reset-confirm" hidden><p>Erase all stats, XP, cores, armory upgrades and unlocks on this device? This can't be undone.</p>
        <button class="btn danger" data-act="reset-yes">Erase</button><button class="btn" data-act="reset-no">Keep</button></div></div>`;
    drawInsignia(document.querySelector('#stats-body canvas'), L.level);
  },

  showPause(game) {
    const p = game.player;
    const parts = [MODE_INFO[game.mode].name, game.def.name]; if (game.mode !== 'survival') parts.push(`${App.renderer.fmtTime(game.timeLeft)} left`);
    if (game.mode === 'survival') parts.push(game.wave ? `Wave ${game.wave}` : 'Before the first wave', `${game.kills} machines destroyed`, `${game.scrap} scrap`);
    else if (game.mode === 'front') parts.push(game.rule === 'zones' ? `Tickets: Blue ${Math.ceil(game.tickets[0])}, Red ${Math.ceil(game.tickets[1])}` : `Kills: Blue ${game.teamScore[0]}, Red ${game.teamScore[1]}`);
    else if (game.mode === 'tdm') parts.push(`Blue ${game.teamScore[0]} · Red ${game.teamScore[1]}`);
    else if (p) parts.push(`Your kills ${game.frags(p)} / ${game.cfg.scoreLimit}`);
    document.getElementById('pause-info').textContent = parts.join(' · ');
    this.show('pause');
  },

  showResults(game, xp) {
    const r = game.result, p = game.player;
    const sv = r.mode === 'survival'; this.root.querySelector('[data-act="res-setup"]').hidden = sv && r.cores > 0;
    const color = r.win ? 'win' : r.draw ? 'draw' : 'loss';
    const st = r.standings;
    const place = st.indexOf(p) + 1;
    const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
    let sub = '';
    if (sv) sub = ''; else if (r.mode !== 'ffa') sub = `<div class="teamscore"><span class="blue">Blue ${r.teamScore[0]}</span><i>–</i><span class="red">${r.teamScore[1]} Red</span></div>`;
    else sub = `<div class="placeline">You finished ${ord(place)} of ${st.length}</div>`;
    const rows = (r.mode !== 'ffa' ? st.slice().sort((a, b) => a.team - b.team || (r.mode === 'front' ? b.stats.score - a.stats.score : game.frags(b) - game.frags(a))) : st);
    const tr = rows.map((t, i) => {
      const dot = r.mode !== 'ffa' ? TEAM_COLORS[t.team] : t.color;
      return `<tr class="${t.isPlayer ? 'me' : ''}"><td>${r.mode === 'ffa' ? i + 1 : ''}</td><td><i class="dot" style="background:${dot}"></i>${escapeHtml(t.name)}${t.isPlayer && t.name !== 'You' ? ' <em>(you)</em>' : ''}${t === r.mvp ? ' <span class="mvp">MVP</span>' : ''}</td><td>${t.stats.kills}</td><td>${t.stats.deaths}</td><td>${t.stats.assists}</td><td>${Math.max(0, Math.round(t.stats.score))}</td></tr>`;
    }).join('');
    const s = p.stats;
    const acc = s.shots ? Math.round((100 * s.hits) / s.shots) : 0;
    const L0 = levelInfo(xp.before), L1 = levelInfo(xp.after);
    const reason = r.reason === 'time' ? "Time's up" : r.reason === 'tickets' ? (r.win ? 'Red ran out of tickets' : 'Blue ran out of tickets') : r.reason === 'evac' ? 'Lifted out in time' : r.reason === 'destroyed' ? `Destroyed${r.killer ? ` by ${/^[aeiou]/i.test(r.killer) ? 'an' : 'a'} ${escapeHtml(r.killer)}` : ''}` : 'Kill limit reached';
    document.getElementById('results-body').innerHTML = `
      <div class="res-head">
        <div class="stamp ${color}">${escapeHtml(r.title)}</div>
        <p class="reason">${reason} · ${escapeHtml(r.map)} · ${MODE_INFO[r.mode].name}</p>
        ${sv ? `<div class="placeline">Wave ${r.wave}${xp.record ? ' <span class="mvp">New best</span>' : ''}</div>` : sub}
      </div>
      <div class="res-grid">
        ${sv ? `<div><div class="corebox">${CORE_SVG}<div><b>+${r.cores} cores</b><span>${Profile.cores} in the bank</span></div><button class="btn primary" data-act="res-armory">Open armory</button></div><div class="tiles mini">${[['Waves cleared', r.cleared], ['Machines destroyed', r.kills], ['Bosses beaten', r.bosses], ['Landmarks', `${r.found} of 6`], ['Scrap collected', r.scrap], ['Time', App.renderer.fmtTime(r.duration)]].map(([k, v]) => `<div class="tile"><span>${k}</span><b>${v}</b></div>`).join('')}</div><div class="kit">${Object.keys(r.levels).map((k) => `<i class="chip-mod r-${MODULES[k].r}" title="${MODULES[k].n}">${svgIcon(MODULES[k].i)}<u>${r.levels[k]}</u></i>`).join('')}</div></div>` : ''}<div class="res-table" ${sv ? 'hidden' : ''}><table><thead><tr><th>#</th><th>Tank</th><th>K</th><th>D</th><th>A</th><th>Score</th></tr></thead><tbody>${tr}</tbody></table></div>
        <div class="res-side">
          <div class="tiles mini">
            <div class="tile"><span>Kills</span><b>${s.kills}</b></div>
            <div class="tile"><span>Deaths</span><b>${s.deaths}</b></div>
            <div class="tile"><span>Accuracy</span><b>${acc}%</b></div>
            <div class="tile"><span>Damage</span><b>${Math.round(s.damage)}</b></div>
            <div class="tile"><span>Best streak</span><b>${s.best}</b></div>
            <div class="tile"><span>Assists</span><b>${s.assists}</b></div>${r.mode === 'front' ? [['Repaired', s.heal], ['Shielded', s.shielded], ['Spotting kills', s.spots]].filter((q) => q[1] >= 1).map((q) => `<div class="tile"><span>${q[0]}</span><b>${Math.round(q[1])}</b></div>`).join('') : ''}
          </div>
          <div class="xpbox">
            <div class="xprow"><b>+${xp.gained} XP</b><span>${xp.lines.join(' · ')}</span></div>
            <div class="xpbar big"><i id="res-xp" style="width:${(100 * L0.into / L0.need).toFixed(1)}%"></i></div>
            <p class="note" id="res-lvl">Level ${L0.level} · ${escapeHtml(rankName(L0.level))}</p>
          </div>
        </div>
      </div>`;
    this.show('results');
    const bar = document.getElementById('res-xp'), lvl = document.getElementById('res-lvl');
    setTimeout(() => {
      if (!bar) return;
      if (L1.level > L0.level) {
        bar.style.width = '100%';
        setTimeout(() => {
          bar.style.transition = 'none'; bar.style.width = '0%';
          void bar.offsetWidth;
          bar.style.transition = '';
          bar.style.width = (100 * L1.into / L1.need).toFixed(1) + '%';
          lvl.innerHTML = `<b class="up">Promoted!</b> Level ${L1.level} · ${escapeHtml(rankName(L1.level))}`;
          Sound.play('announce');
          const un = SKINS.filter((sk) => sk.level > L0.level && sk.level <= L1.level);
          if (un.length) lvl.innerHTML += ` · <b class="up">Unlocked: ${un.map((u) => u.name).join(', ')} finish</b>`;
        }, 750);
      } else {
        bar.style.width = (100 * L1.into / L1.need).toFixed(1) + '%';
      }
    }, 450);
  },
};
