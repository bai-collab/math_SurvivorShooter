import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 介面優化切片一（2026-12-23）：主選單、字體、遮擋。版面的實際像素要在瀏覽器看，這裡鎖住結構、樣式數值與行為。
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../index.html');
const css = read('../style.css');

// ── 小工具：樣式表與 HTML 的最小解析 ──
function parseCss(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [];
  const splitSelectors = (list) => {
    const out = [''];
    let depth = 0;
    for (const ch of list) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) out.push('');
      else out[out.length - 1] += ch;
    }
    return out.map((s) => s.trim()).filter(Boolean);
  };
  const walk = (body, media) => {
    let i = 0;
    while (i < body.length) {
      const open = body.indexOf('{', i);
      if (open < 0) break;
      let depth = 1;
      let j = open + 1;
      for (; j < body.length && depth; j++) depth += body[j] === '{' ? 1 : body[j] === '}' ? -1 : 0;
      const head = body.slice(i, open).trim();
      const inner = body.slice(open + 1, j - 1);
      if (head.startsWith('@media')) walk(inner, head);
      else if (!head.startsWith('@')) {
        const decls = {};
        for (const part of inner.split(';')) {
          const at = part.indexOf(':');
          if (at > 0) decls[part.slice(0, at).trim()] = part.slice(at + 1).trim();
        }
        rules.push({ selectors: splitSelectors(head), decls, media, order: rules.length });
      }
      i = j;
    }
  };
  walk(text, null);
  return rules;
}

const rules = parseCss(css);
const rulesFor = (selector, media = null) => rules.filter((r) => r.media === media && r.selectors.includes(selector));
const styleOf = (selector, media = null) => Object.assign({}, ...rulesFor(selector, media).map((r) => r.decls));

// 每個 id 的祖先（id 與 class），用來檢查元件放在哪一層
function ancestorsById(source) {
  const voids = new Set(['meta', 'link', 'input', 'br', 'img']);
  const stack = [];
  const result = {};
  for (const m of source.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"]|"[^"]*")*?)(\/?)>/g)) {
    const [, closing, tag, attrs, selfClosing] = m;
    if (closing) {
      stack.pop();
      continue;
    }
    const id = /\bid="([^"]+)"/.exec(attrs)?.[1];
    const classes = (/\bclass="([^"]+)"/.exec(attrs)?.[1] || '').split(/\s+/);
    if (id) result[id] = stack.flatMap((n) => [n.id && `#${n.id}`, ...n.classes.map((c) => c && `.${c}`)]).filter(Boolean);
    if (!selfClosing && !voids.has(tag.toLowerCase())) stack.push({ id, classes });
  }
  return result;
}
const ancestors = ancestorsById(html);

// ── 小工具：給 GameUI 用的假 DOM ──
class FakeEl {
  constructor(tag = 'div') {
    this.tagName = tag;
    this.children = [];
    this.style = {};
    this.attrs = {};
    this.listeners = {};
    this.className = '';
    this.textContent = '';
    this.title = '';
    this.scrollTop = 0;
    this.disabled = false;
    this._html = '';
    this.onHtml = null;
    const list = () => new Set(this.className.split(/\s+/).filter(Boolean));
    const save = (set) => { this.className = [...set].join(' '); };
    this.classList = {
      add: (name) => save(list().add(name)),
      remove: (name) => { const s = list(); s.delete(name); save(s); },
      contains: (name) => list().has(name),
      toggle: (name, force) => {
        const s = list();
        const on = force === undefined ? !s.has(name) : force;
        if (on) s.add(name);
        else s.delete(name);
        save(s);
      },
    };
  }
  get innerHTML() { return this._html; }
  set innerHTML(value) {
    this._html = value;
    this.children = [];
    this.onHtml?.();
  }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  querySelector() { return new FakeEl(); }
  querySelectorAll() { return []; }
}

function loadGame({ coarse = false } = {}) {
  const windowListeners = {};
  const elements = {};
  const sandbox = {
    console,
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: (query) => ({ matches: query === '(pointer: coarse)' && coarse }),
    addEventListener: (name, fn) => { windowListeners[name] = fn; },
    removeEventListener: (name, fn) => { if (windowListeners[name] === fn) delete windowListeners[name]; },
    setTimeout: () => 0,
    clearTimeout() {},
    document: {
      getElementById: (id) => {
        if (!elements[id]) {
          elements[id] = new FakeEl();
          const tag = new RegExp(`<[a-z0-9]+[^>]*id="${id}"[^>]*>`).exec(html)?.[0] || '';
          elements[id].className = /class="([^"]+)"/.exec(tag)?.[1] || '';
        }
        return elements[id];
      },
      createElement: (tag) => new FakeEl(tag),
    },
  };
  sandbox.window = sandbox;
  sandbox.PGS = {};
  vm.createContext(sandbox);
  for (const file of ['math-quest.js', 'gear.js', 'weapons.js', 'runes.js', 'game.js', 'ui.js']) {
    vm.runInContext(read(`../src/${file}`), sandbox, { filename: `src/${file}` });
  }
  return { sandbox, PGS: sandbox.PGS, elements, windowListeners };
}

function makeMenuGame(PGS, extra = {}) {
  const unlockedWeapons = ['pistol', 'revolver', 'dual_smg', 'venom_pistol'];
  const unlockedRunes = ['fire', 'thunder'];
  return {
    save: {
      gold: 0,
      bestTime: 0,
      bestKills: 0,
      upgrades: {},
      mathSettings: { band: 'middle', frequency: 'standard', pauseOnAnswer: false },
      mathStats: { questions: 0, firstTryCorrect: 0, byTopic: {} },
      unlockedWeapons,
      unlockedRunes,
      stageClears: [],
      freeExplores: 1,
      communityAtlas: { title: '' },
    },
    selectedStageId: PGS.Gear.STAGES[1].id,
    selectedStarter: 'revolver',
    selectedStarterRune: null,
    joyVec: { x: 0, z: 0 },
    audio: { muted: false, toggleMute() { this.muted = !this.muted; return this.muted; } },
    isWeaponUnlocked: (id) => unlockedWeapons.includes(id),
    isRuneUnlocked: (id) => unlockedRunes.includes(id),
    ...extra,
  };
}

function makeUi(options) {
  const env = loadGame(options);
  const ui = new env.PGS.GameUI({}, {}, {});
  const game = makeMenuGame(env.PGS);
  return { ...env, ui, game };
}

// ── 1. 主選單 ──
test('A2-1 開始鈕放在捲動區外的固定列，旁邊有目前選的關卡與武器', () => {
  assert.ok(ancestors['start-btn'].includes('.menu-footer'));
  assert.ok(!ancestors['start-btn'].includes('#menu-scroll'));
  assert.ok(ancestors['menu-pick'].includes('.menu-footer'));
  for (const id of ['menu-logo', 'stage-grid', 'starter-grid', 'upgrade-list', 'math-band-setting', 'open-gear-btn']) {
    assert.ok(ancestors[id].includes('#menu-scroll'), `${id} 要在捲動區裡`);
  }
  const panel = styleOf('.panel.menu-panel');
  assert.equal(panel.overflow, 'hidden');
  assert.equal(panel['flex-direction'], 'column');
  assert.equal(panel['max-height'], '100%');
  const scroll = styleOf('.menu-scroll');
  assert.equal(scroll['overflow-y'], 'auto');
  assert.equal(scroll['overscroll-behavior'], 'contain');
  assert.equal(scroll['min-height'], '0');
  assert.equal(styleOf('.menu-footer').flex, 'none');
  const grid = styleOf('.starter-grid');
  assert.equal(grid['max-height'], undefined, '內容區是唯一的捲動區');
  assert.equal(grid['overflow-y'], undefined);
});

test('A2-1 重畫選單後捲動位置不跑掉，固定列寫出關卡與武器', () => {
  const { ui, game, PGS } = makeUi();
  // 模擬瀏覽器：清單清空時內容變短，捲動位置被壓回頂端
  ui.els.starterGrid.onHtml = () => { ui.els.menuScroll.scrollTop = 0; };
  ui.renderMenu(game);
  ui.els.menuScroll.scrollTop = 420;
  ui.renderMenu(game);
  assert.equal(ui.els.menuScroll.scrollTop, 420);
  assert.ok(ui.els.menuPick.textContent.includes(PGS.Gear.STAGES[1].name));
  assert.ok(ui.els.menuPick.textContent.includes(PGS.Weapons.DEFS.revolver.name));
});

// ── 2. 可點範圍 ──
const EIGHT_SCREENS = ['#menu-overlay', '#levelup-overlay', '#rune-overlay', '#pause-overlay', '#gameover-overlay', '#stage-clear-overlay', '#math-action-overlay'];

test('A2-2 八個畫面的按鈕、下拉選單與展開列至少 44×44，沒有規則把它們改小', () => {
  const base = rules.find((r) => r.selectors.some((s) => s.includes('#math-action-overlay') && s.includes('button, select, summary')));
  assert.ok(base, '找不到八個畫面共用的最小尺寸規則');
  for (const id of EIGHT_SCREENS) assert.ok(base.selectors[0].includes(id), id);
  assert.equal(base.decls['min-width'], '44px');
  assert.equal(base.decls['min-height'], '44px');
  const clickable = /(\.cat-tab|\.rune-btn|\.upgrade-btn|\.mute-btn|\.primary-btn|\.secondary-btn|\.starter-card|\.choice-card|\.math-answer-option|select|summary|\.math-pause-setting)(\.[a-z-]+|:[a-z-]+(\([^)]*\))?|\[[^\]]*\])*$/;
  let checked = 0;
  for (const rule of rules) {
    if (!rule.selectors.some((s) => clickable.test(s))) continue;
    for (const prop of ['height', 'min-height', 'width', 'min-width']) {
      const px = /^([\d.]+)px$/.exec(rule.decls[prop] || '');
      if (!px) continue;
      checked++;
      assert.ok(Number(px[1]) >= 44, `${rule.selectors.join(', ')} 的 ${prop} 是 ${px[1]}px`);
    }
  }
  assert.ok(checked >= 5);
  assert.equal(styleOf('.mute-btn').width, '44px');
  assert.equal(styleOf('.mute-btn').height, '44px');
  assert.equal(styleOf('.math-settings-card .math-pause-setting')['min-height'], '44px');
});

// ── 3. 字型與字級 ──
test('A2-3 按鈕、下拉選單、輸入框的字型跟著 body', () => {
  for (const tag of ['button', 'select', 'input']) assert.equal(styleOf(tag)['font-family'], 'inherit', tag);
});

test('A2-3 八個畫面的內文至少 14px，角落小標與戰鬥資訊列至少 12px', () => {
  const outOfScope = /explore|atlas|\.gear-|\.bag-|\.math-card|\.math-slot|\.mg-|\.cr-|\.pr-|\.st-|\.ct-|\.ma-|\.bb-|\.dr-|\.bird-|\.solar-|\.chart-|\.array-/;
  const corner = ['.level-badge', '.hp-text', '.hud-stats', '.hud-sub > *', '.math-combo-hud', '.math-buff-hud', '.w-name', '.w-sub', '.rune-pill', '.resonance-pill'];
  let checked = 0;
  for (const rule of rules) {
    const size = rule.decls['font-size'];
    if (!size || rule.selectors.every((s) => outOfScope.test(s))) continue;
    const name = rule.selectors.join(', ');
    // 精簡版武器欄把符文文字收掉、只留色塊（名稱在 aria-label）
    if (size === '0' && name === '.weapon-bar .rune-pill') continue;
    const px = /^(?:clamp\()?([\d.]+)px/.exec(size);
    if (!px) continue;
    checked++;
    const min = rule.selectors.every((s) => corner.includes(s)) ? 12 : 14;
    assert.ok(Number(px[1]) >= min, `${name}（${rule.media || '一般'}）字級 ${size} 小於 ${min}px`);
  }
  assert.ok(checked > 30);
});

// ── 4. 不能選的東西不整塊調暗 ──
function luminance(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(n.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('A2-4 未解鎖、買不起、停用的項目不調透明度，文字與底色對比至少 4.5', () => {
  const targets = ['.starter-card.locked', '.rune-btn.locked', '.upgrade-btn:disabled', '.choice-card:disabled', '.math-answer-option:disabled'];
  for (const selector of targets) {
    const style = styleOf(selector);
    assert.equal(style.opacity, undefined, selector);
    assert.match(style.border, /dashed/, selector);
    const extra = [
      styleOf('.starter-desc').color, styleOf('.unlock-hint').color, styleOf('.upgrade-btn .cost').color,
      styleOf('.choice-tag').color, styleOf('.choice-desc').color, styleOf('.math-answer-option .math-choice-key').color,
      styleOf('.math-answer-option:disabled::before').color,
    ];
    for (const color of [style.color, ...extra]) {
      assert.ok(contrast(color, style.background) >= 4.5, `${selector}：${color} 對 ${style.background} = ${contrast(color, style.background).toFixed(2)}`);
    }
  }
  assert.equal(styleOf('.math-answer-option:disabled span:last-child')['text-decoration'], 'line-through');
  assert.match(styleOf('.math-answer-option:disabled::before').content, /✗/);
  assert.ok(!/style\.opacity/.test(read('../src/ui.js')));
});

test('A2-4 未解鎖的武器卡與符文鈕顯示鎖頭圖示和解鎖方法', () => {
  const { ui, game, PGS } = makeUi();
  ui.renderMenu(game);
  const lockedCards = ui.els.starterGrid.children.filter((c) => c.disabled);
  assert.ok(lockedCards.length > 0);
  for (const card of lockedCards) {
    assert.ok(card.className.split(' ').includes('locked'));
    assert.equal(card.style.opacity, undefined);
    assert.match(card.innerHTML, /class="lock-icon"/);
    assert.match(card.innerHTML, /未解鎖｜\S+/);
  }
  const lockedRunes = ui.els.starterRuneBar.children.filter((b) => b.disabled);
  assert.equal(lockedRunes.length, PGS.Runes.ALL_IDS.length - 2);
  for (const btn of lockedRunes) {
    assert.ok(btn.className.split(' ').includes('locked'));
    assert.match(btn.innerHTML, /class="lock-icon"/);
    assert.match(btn.innerHTML, /class="unlock-hint">[^<]+解鎖/);
  }
  const open = ui.els.starterGrid.children.find((c) => !c.disabled);
  assert.ok(!open.innerHTML.includes('lock-icon'));
});

// ── 5. 分頁標題 ──
test('A2-5 分頁標題和畫面標題一致，版本參數換成 20261230m', () => {
  assert.match(html, /<title>數學倖存者・稻香北園<\/title>/);
  assert.match(html, /style\.css\?v=20261230m/);
  assert.match(html, /src\/ui\.js\?v=20261230m/);
});

// ── 6. 戰鬥資訊列 ──
test('A2-6 資訊列結構：圖示鈕獨立一區，連擊／頭目／加速同一列', () => {
  for (const id of ['mute-btn', 'pause-btn']) {
    assert.ok(ancestors[id].includes('.hud-btns'), id);
    assert.ok(!ancestors[id].includes('.hud-stats'), id);
  }
  for (const id of ['hp-text', 'time-text', 'kills-text', 'gold-text']) assert.ok(ancestors[id].includes('.hud-main'), id);
  for (const id of ['math-combo-hud', 'boss-hud', 'math-buff-hud']) assert.ok(ancestors[id].includes('.hud-sub'), id);
  assert.ok(ancestors['boss-hp-fill'].includes('#boss-hud'));
  assert.ok(!html.includes('boss-hud-heading') && !css.includes('boss-hud-heading'));
  assert.match(html, /id="pause-btn"[^>]*aria-label="暫停"/);
  assert.equal((html.match(/<svg class="hud-icon/g) || []).length, 3);
});

test('A2-6 資訊列樣式：同列高 30px 且蓋得過個別規則；精簡版只縮武器欄的符文', () => {
  const sub = rulesFor('.hud-sub > *')[0];
  assert.equal(sub.decls.height, '30px');
  for (const selector of ['.math-combo-hud', '.math-buff-hud', '.boss-hud']) {
    assert.ok(rulesFor(selector)[0].order < sub.order, `${selector} 要寫在 .hud-sub > * 之前`);
  }
  const compact = '@media (max-width: 1023px), (max-height: 480px)';
  assert.equal(styleOf('.weapon-bar .rune-pill', compact)['font-size'], '0');
  assert.equal(styleOf('.weapon-bar .rune-pill', compact).width, '9px');
  assert.equal(styleOf('.weapon-bar .resonance-pill', compact).display, 'none');
  assert.equal(styleOf('.weapon-bar .w-wide', compact).display, 'none');
  assert.ok(!rules.some((r) => r.selectors.includes('.rune-pill') && r.decls['font-size'] === '0'), '暫停與鑲嵌畫面的符文文字要保留');
  assert.equal(styleOf('.hud-sub', '@media (max-height: 480px)').position, 'fixed');
  assert.equal(styleOf('#boss-name', '@media (max-height: 480px) and (max-width: 760px)').display, 'none');
  assert.equal(styleOf('#math-combo-bonus', '@media (max-width: 600px)').display, 'none');
});

test('A2-6 靜音鈕按下後，aria-pressed、名稱與圖示一起換', () => {
  const { ui, game } = makeUi();
  ui.bindGame(game);
  const btn = ui.els.muteBtn;
  btn.listeners.click();
  assert.equal(btn.attrs['aria-pressed'], 'true');
  const mutedName = btn.attrs['aria-label'];
  assert.match(mutedName, /關/);
  btn.listeners.click();
  assert.equal(btn.attrs['aria-pressed'], 'false');
  assert.notEqual(btn.attrs['aria-label'], mutedName);
  assert.equal(styleOf('.mute-btn[aria-pressed="true"] .icon-sound-on').display, 'none');
  assert.equal(styleOf('.mute-btn[aria-pressed="false"] .icon-sound-off').display, 'none');
});

test('A2-6 頭目護盾用短字，完整說法放 title', () => {
  const { ui } = makeUi();
  const boss = { hp: 100, maxHp: 100, shielded: true, shieldTimer: 0, bossName: '稻草人大王' };
  const game = { bossEnemy: boss, bossEncounterActive: true };
  ui.updateBossHud(game);
  assert.equal(ui.els.bossShieldStatus.textContent, '護盾中');
  assert.match(ui.els.bossShieldStatus.title, /算式護盾/);
  boss.shielded = false;
  boss.shieldTimer = 11.2;
  ui.updateBossHud(game);
  assert.equal(ui.els.bossShieldStatus.textContent, '破盾 12 秒');
  assert.match(ui.els.bossShieldStatus.title, /還有 12 秒/);
});

test('A2-6 武器欄：質數步槍前半段可單獨收起，符文色塊保留名稱', () => {
  const { ui, PGS } = makeUi();
  ui.updateBossHud = () => {};
  const weapon = { id: 'prime_rifle', def: PGS.Weapons.DEFS.prime_rifle, level: 1, shotCount: 5, runes: ['fire'] };
  ui.updateHud({ player: { hp: 10, maxHp: 10, xp: 0, nextXp: 10, level: 1 }, elapsed: 0, kills: 0, runGold: 0, stateName: 'playing', weapons: [weapon], mathBuffTimer: 0 });
  const bar = ui.els.weaponBar.innerHTML;
  assert.ok(bar.includes('<span class="w-wide">序 5｜</span>下個質數 7'));
  const name = PGS.Runes.DEFS.fire.name;
  assert.ok(bar.includes(`aria-label="${name}"`) && bar.includes(`title="${name}"`));
});

// ── 7. 虛擬搖桿 ──
test('A2-7 滑鼠裝置不顯示搖桿，第一次觸控才出現', () => {
  const { ui, game, windowListeners } = makeUi();
  assert.ok(ui.els.joyZone.classList.contains('hidden'), 'HTML 預設就是藏起來的');
  ui.bindGame(game);
  assert.ok(ui.els.joyZone.classList.contains('hidden'));
  windowListeners.pointerdown({ pointerType: 'mouse' });
  assert.ok(ui.els.joyZone.classList.contains('hidden'));
  windowListeners.pointerdown({ pointerType: 'touch' });
  assert.ok(!ui.els.joyZone.classList.contains('hidden'));
});

test('A2-7 以手指為主的裝置一開始就顯示搖桿', () => {
  const { ui, game } = makeUi({ coarse: true });
  ui.bindGame(game);
  assert.ok(!ui.els.joyZone.classList.contains('hidden'));
});

// ── 8. 稻穀豐收 ──
function loadRendererLabels() {
  const makeCtx = () => {
    const ctx = {
      font: '',
      clearRect() {}, fillRect() {}, strokeText() {}, fillText() {},
      measureText(text) {
        return { width: Number(/(\d+)px/.exec(ctx.font)[1]) * 0.6 * String(text).length };
      },
    };
    return ctx;
  };
  class Sprite {
    constructor(material) {
      this.material = material;
      this.scale = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } };
    }
  }
  const sandbox = {
    console,
    THREE: { NearestFilter: 1, CanvasTexture: class {}, SpriteMaterial: class {}, Sprite },
    document: { createElement: () => ({ width: 0, height: 0, getContext: makeCtx }) },
  };
  sandbox.window = sandbox;
  sandbox.PGS = {};
  vm.createContext(sandbox);
  vm.runInContext(read('../src/renderer.js'), sandbox, { filename: 'src/renderer.js' });
  return sandbox.PGS.RendererLabels;
}

test('A2-8 數字稻穀的字在 1366×768 與 375×812 都至少 24 像素高', () => {
  const labels = loadRendererLabels();
  for (const value of ['7', '99']) {
    const grain = labels.createTextLabel(value, 'grain');
    for (const [w, h] of [[1366, 768], [375, 812]]) {
      // 正交攝影機：畫面高度對應 2 × VIEW_SIZE 個世界單位
      const pxPerUnit = h / (2 * labels.VIEW_SIZE);
      const fontPx = (grain.fontPx / grain.canvas.height) * grain.sprite.scale.y * pxPerUnit;
      const digitPx = fontPx * 0.6; // 數字筆畫高依字型約佔字級的 0.6～0.7，取最小值
      assert.ok(digitPx >= 24, `${w}×${h} 數字 ${value} 只有 ${digitPx.toFixed(1)}px`);
      assert.ok(grain.sprite.scale.x * pxPerUnit < w / 4, '底板不能大到擋住戰場');
    }
    // 底板比例和畫布一致，字才不會被壓扁
    assert.ok(Math.abs(grain.sprite.scale.x / grain.sprite.scale.y - grain.canvas.width / grain.canvas.height) < 1e-9);
  }
});

function makeHarvestGame() {
  const { PGS } = loadGame();
  const log = { numbers: [], toasts: [] };
  const game = Object.create(PGS.SurvivorGame.prototype);
  Object.assign(game, {
    save: { mathSettings: { band: 'middle' } },
    showDamageNumbers: true,
    elapsed: 10,
    mathHarvest: { active: false, rule: null, timer: 0, collected: 0 },
    player: { x: 0, z: 0, hp: 100, maxHp: 100, dr: 0, def: 0 },
    pickups: [],
    effects: [],
    renderer: { spawnDamageNumber: (x, z, value, kind) => log.numbers.push(kind), addShake() {} },
    audio: { playGem() {}, playHurt() {} },
    ui: { showHarvestTask() {}, updateHarvestTask() {}, hideHarvestTask() {}, showMathToast: (m) => log.toasts.push(m) },
  });
  return { game, log };
}

test('A2-8 豐收進行中不跳傷害數字，結束後恢復', () => {
  const { game, log } = makeHarvestGame();
  const hitAll = () => {
    game.spawnDamageNumber({ x: 0, z: 0 }, 5, false, false);
    game.damageEnemy({ isBoss: true, shielded: true, x: 0, z: 0 }, 5, 0, 0);
    game.applyDamageToPlayer(3, null);
    game.elapsed += 2;
  };
  game.startHarvestTask();
  hitAll();
  assert.deepEqual(log.numbers, []);
  game.finishHarvestTask();
  hitAll();
  assert.deepEqual(log.numbers, ['normal', 'shield', 'player']);
});

test('A2-8 後期怪物多時數字牌不疊在一起，而且還是掉得夠多', () => {
  const { game } = makeHarvestGame();
  Object.assign(game, { enemies: [], kills: 0, nextMathPickupId: 1, vampireRuneRate: 0, runNormalRuneRate: 0, gearDropRate: 0, cardDropRate: 0, spawnFx() {}, spawnShard() {}, isRuneUnlocked: () => false });
  game.startHarvestTask();
  // 在 16×12 的範圍裡打倒 300 隻怪，等於第 3 分鐘之後的密度
  for (let i = 0; i < 300; i++) {
    const enemy = { type: 'slime', x: (i * 7.3) % 16, z: (i * 4.7) % 12, hp: 1, kx: 0, kz: 0, xp: 1, goldChance: 0, poisonTimer: 0 };
    game.enemies.push(enemy);
    game.damageEnemy(enemy, 5, 0, 0);
  }
  const grains = game.pickups.filter((pk) => pk.kind === 'math-grain');
  // 牌寬 2.7、高 1.8（世界單位）；斜俯視把前後距離壓成約 0.63 倍
  for (let i = 0; i < grains.length; i++) {
    for (let j = i + 1; j < grains.length; j++) {
      const apartX = Math.abs(grains[i].x - grains[j].x) >= 2.7;
      const apartY = Math.abs(grains[i].z - grains[j].z) * 0.63 >= 1.8;
      assert.ok(apartX || apartY, `${grains[i].value} 和 ${grains[j].value} 疊在一起`);
    }
  }
  assert.ok(grains.length >= 8, `只掉了 ${grains.length} 張，學生會撿不滿 5 個`);
});

test('A2-8 豐收的重複提示拿掉，保留不符合規則的原因與結束提示', () => {
  const { game, log } = makeHarvestGame();
  game.startHarvestTask();
  const { rule } = game.mathHarvest;
  game.collectMathGrain({ value: rule.sampleNumbers.find((n) => rule.test(n)) });
  assert.equal(game.mathHarvest.collected, 1);
  assert.deepEqual(log.toasts, [], '開始與收集進度已經寫在豐收資訊框');
  game.collectMathGrain({ value: rule.sampleNumbers.find((n) => !rule.test(n)) });
  assert.equal(log.toasts.length, 1);
  assert.match(log.toasts[0], /豐收進度 −1/);
  game.finishHarvestTask();
  assert.match(log.toasts[1], /稻穀豐收結束/);
});

// ── 9. 捲軸 ──
test('A2-9 面板捲軸用深色', () => {
  const panel = styleOf('.panel');
  assert.equal(panel['color-scheme'], 'dark');
  const [thumb, track] = panel['scrollbar-color'].split(' ');
  assert.ok(luminance(track) < 0.05 && luminance(thumb) < 0.3);
});

// ══ 節點 A3 與 A2 補修 ══════════════════════════════════════

const QUESTION = { prompt: '7 × 8 = ？', choices: ['54', '56', '58', '64'], answerIndex: 1, explanation: '7 個 8 是 56。' };
const shown = (el) => !el.classList.contains('hidden');

test('A3-1 暫停作答：視窗內看得到秒數、最後 5 秒加粗換色、題目框收起來', () => {
  const { ui, game } = makeUi();
  ui.bindGame(game);
  ui.showMathQuestion(QUESTION, true, 15, 'normal');
  assert.ok(shown(ui.els.mathActionTimer));
  assert.ok(!shown(ui.els.mathQuizBanner));
  assert.equal(ui.els.mathActionTimer.textContent, '剩餘 15 秒');
  assert.ok(!ui.els.mathActionTimer.classList.contains('is-urgent'));
  ui.updateMathTimer(5.5);
  assert.ok(!ui.els.mathActionTimer.classList.contains('is-urgent'), '6 秒還不算');
  ui.updateMathTimer(4);
  assert.equal(ui.els.mathActionTimer.textContent, '剩餘 4 秒');
  assert.ok(ui.els.mathActionTimer.classList.contains('is-urgent'));
  const urgent = styleOf('.math-action-timer.is-urgent');
  assert.equal(urgent['font-weight'], '700');
  assert.notEqual(urgent.color, styleOf('.math-action-timer').color);
  assert.ok(styleOf('.math-action-timer.is-urgent::before').content, '不只靠顏色');

  ui.showMathQuestion(QUESTION, false, 15, 'normal');
  assert.ok(shown(ui.els.mathQuizBanner), '沒暫停的作答維持題目框');
  assert.ok(!shown(ui.els.mathActionOverlay));
  assert.ok(!shown(ui.els.mathActionTimer));
});

test('A3-3 題目框的「走到正確答案的踏板上」：走踏板時看得到，暫停作答時沒有', () => {
  const banner = /<div id="math-quiz-banner"[\s\S]*?id="math-quiz-prompt"/.exec(html)[0];
  assert.equal((html.match(/走到正確答案的踏板上/g) || []).length, 1, '只寫在題目框裡');
  assert.match(banner, /class="math-banner-walk">走到正確答案的踏板上</);
  const { ui, game } = makeUi();
  ui.bindGame(game);
  ui.showMathQuestion(QUESTION, false, 15, 'normal');
  assert.ok(shown(ui.els.mathQuizBanner), '走踏板：題目框（連同這行）顯示');
  ui.showMathHint('再想想看', false, 0);
  assert.ok(shown(ui.els.mathQuizBanner), '答錯一次還在走踏板');
  ui.showMathQuestion(QUESTION, true, 15, 'normal');
  assert.ok(!shown(ui.els.mathQuizBanner), '暫停作答：整個題目框收起');
  assert.ok(!ui.els.mathActionPrompt.textContent.includes('踏板'));
  assert.ok(!ui.els.mathActionMessage.textContent.includes('踏板'));
});

test('A3-2 解說一定開視窗並顯示「繼續」，按鈕接到遊戲', () => {
  const { ui, game } = makeUi();
  let continued = 0;
  game.continueAfterExplanation = () => { continued++; };
  ui.bindGame(game);
  ui.showMathQuestion(QUESTION, false, 3, 'normal');
  ui.showMathExplanation(QUESTION, 'time');
  assert.ok(shown(ui.els.mathActionOverlay));
  assert.ok(shown(ui.els.mathContinueBtn));
  assert.ok(!shown(ui.els.mathActionTimer));
  assert.ok(!shown(ui.els.mathQuizBanner));
  assert.match(ui.els.mathActionMessage.textContent, /56/);
  ui.els.mathContinueBtn.listeners.click();
  assert.equal(continued, 1);
  ui.hideMathAction();
  assert.ok(!shown(ui.els.mathContinueBtn));
  assert.match(html, /id="math-continue-btn"[^>]*>繼續</);
  ui.showMathExplanation(QUESTION, 'wrong');
  ui.showMathQuestion(QUESTION, true, 20, 'boss');
  assert.ok(!shown(ui.els.mathContinueBtn), '新題目不留著上一次的繼續鈕');
});

function fakeAudioContext() {
  const log = { gains: [], tones: [] };
  const param = () => {
    const p = { value: 1, events: [] };
    p.setValueAtTime = (v, t) => p.events.push(['set', v, t]);
    p.exponentialRampToValueAtTime = (v, t) => p.events.push(['ramp', v, t]);
    return p;
  };
  class Ctx {
    constructor() { this.currentTime = 1; this.state = 'running'; this.destination = { name: 'destination' }; log.ctx = this; }
    createGain() {
      const node = { gain: param(), to: [], connect(target) { node.to.push(target); } };
      log.gains.push(node);
      return node;
    }
    createOscillator() {
      const osc = { frequency: param(), connect() {}, start(t) { osc.startAt = t; }, stop() {} };
      log.tones.push(osc);
      return osc;
    }
  }
  return { Ctx, log };
}

function loadAudio() {
  const { Ctx, log } = fakeAudioContext();
  const sandbox = { console, AudioContext: Ctx, performance: { now: () => 1000 } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('../src/audio.js'), sandbox, { filename: 'src/audio.js' });
  return { audio: new sandbox.PGS.RetroAudio(), log };
}

test('A3-4 所有聲音都經過同一個總音量節點', () => {
  const { audio, log } = loadAudio();
  audio.setVolume(0.3);
  audio.unlock();
  for (const name of ['playShot', 'playReload', 'playExplosion', 'playGem', 'playHurt', 'playLevelUp', 'playCorrect', 'playWrong']) audio[name]('pistol');
  const toDestination = log.gains.filter((g) => g.to.includes(log.ctx.destination));
  assert.equal(toDestination.length, 1);
  const master = toDestination[0];
  assert.equal(master.gain.value, 0.3, '開聲音系統前設的音量要套上去');
  assert.ok(log.gains.length > 8);
  for (const g of log.gains) if (g !== master) assert.equal(g.to[0], master);
  audio.setVolume(0);
  assert.equal(master.gain.value, 0);
});

test('A3-3 答對是兩個往上的音，答錯是一個較輕的往下滑音', () => {
  const play = (name) => {
    const { audio, log } = loadAudio();
    audio.unlock();
    audio[name]();
    const peaks = log.gains.flatMap((g) => g.gain.events.filter((e) => e[0] === 'set').map((e) => e[1]));
    return { tones: log.tones, peak: Math.max(...peaks) };
  };
  const right = play('playCorrect');
  const wrong = play('playWrong');
  assert.equal(right.tones.length, 2);
  assert.ok(right.tones[1].frequency.events[0][1] > right.tones[0].frequency.events[0][1]);
  assert.ok(right.tones[1].startAt > right.tones[0].startAt, '兩個音分開聽得出來');
  assert.equal(wrong.tones.length, 1);
  const [[, from], [, to]] = wrong.tones[0].frequency.events;
  assert.ok(to < from && from < right.tones[0].frequency.events[0][1]);
  assert.equal(wrong.tones[0].type, 'sine');
  assert.ok(wrong.peak < right.peak);
});

function loadSaveWith(stored, { reduced = false } = {}) {
  const { PGS, sandbox } = loadGame();
  const motion = { matches: reduced };
  sandbox.matchMedia = (query) => (query === '(prefers-reduced-motion: reduce)' ? motion : { matches: false });
  sandbox.localStorage.getItem = () => (stored === undefined ? null : JSON.stringify(stored));
  PGS.GamepadController = class { update() {} };
  const volumes = [];
  const audio = { setVolume: (v) => volumes.push(v) };
  const renderer = new Proxy({}, { get: () => () => {} });
  const game = new PGS.SurvivorGame(renderer, audio, new Proxy({}, { get: () => () => {} }));
  return { game, motion, volumes };
}

test('A3-4／A3-6 舊存檔沒有新欄位時：音量 1、震動沒改過，其他資料保留', () => {
  for (const stored of [undefined, { gold: 33, showDamageNumbers: false }]) {
    const { game, volumes } = loadSaveWith(stored);
    assert.equal(game.save.audioVolume, 1);
    assert.equal(game.save.screenShake, null);
    assert.deepEqual(volumes, [1]);
    if (stored) assert.deepEqual([game.save.gold, game.save.showDamageNumbers], [33, false]);
  }
});

test('A3-4／A3-6 值壞掉就退回預設，正常的值照存', () => {
  for (const bad of ['0.5', -0.1, 1.5, null, {}, true]) assert.equal(loadSaveWith({ audioVolume: bad }).game.save.audioVolume, 1, JSON.stringify(bad));
  for (const bad of ['false', 0, 1, {}, []]) assert.equal(loadSaveWith({ screenShake: bad }).game.save.screenShake, null, JSON.stringify(bad));
  for (const good of [0, 0.4, 1]) assert.equal(loadSaveWith({ audioVolume: good }).game.save.audioVolume, good);
  for (const good of [true, false]) assert.equal(loadSaveWith({ screenShake: good }).game.save.screenShake, good);
});

test('A3-6 震動沒改過就跟著系統（中途改也生效），改過就照學生的', () => {
  const { game, motion } = loadSaveWith(undefined);
  assert.equal(game.getRenderState().shakeEnabled, true);
  motion.matches = true;
  assert.equal(game.getRenderState().shakeEnabled, false);
  assert.equal(game.getRenderState().reducedMotion, true);
  game.save.screenShake = true;
  assert.equal(game.getRenderState().shakeEnabled, true);
  motion.matches = false;
  game.save.screenShake = false;
  assert.equal(game.getRenderState().shakeEnabled, false);
});

test('A3-7 減少動態時敵人受擊停久一點，並改用溫和換色', () => {
  const { game, motion } = loadSaveWith(undefined);
  game.spawnDamageNumber = () => {};
  const flash = (shielded) => {
    const enemy = shielded ? { isBoss: true, shielded: true, x: 0, z: 0 } : { hp: 999, maxHp: 999, x: 0, z: 0, kx: 0, kz: 0 };
    game.damageEnemy(enemy, 1, 0, 0);
    return enemy.hitFlash;
  };
  assert.deepEqual([flash(false), flash(true)], [0.06, 0.04]);
  motion.matches = true;
  assert.deepEqual([flash(false), flash(true)], [0.2, 0.2]);
  const renderer = read('../src/renderer.js');
  assert.match(renderer, /state\.reducedMotion \? softHitColor : flashColor/);
  assert.match(renderer, /e\.hitFlash > 0 \? hitColor : normalColor/);
});

test('A3-7 減少動態的樣式停掉所有動畫與轉場，但不把元素藏起來', () => {
  const reduce = '@media (prefers-reduced-motion: reduce)';
  const all = styleOf('*', reduce);
  assert.equal(all.animation, 'none !important');
  assert.equal(all.transition, 'none !important');
  for (const rule of rules.filter((r) => r.media === reduce)) {
    for (const prop of ['display', 'visibility', 'opacity']) assert.equal(rule.decls[prop], undefined);
  }
});

test('A3-5 暫停畫面順序與三項設定', () => {
  const pause = html.slice(html.indexOf('id="pause-overlay"'), html.indexOf('id="gameover-overlay"'));
  const order = ['<h2>遊戲暫停', 'id="resume-btn"', 'id="pause-volume"', 'id="pause-shake"', 'id="pause-damage-numbers"', 'id="pause-weapons"', '<details', 'id="pause-stats"', '</details>', 'id="pause-home-btn"'];
  const at = order.map((token) => pause.indexOf(token));
  assert.ok(at.every((v) => v >= 0), at.join());
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.match(pause, /id="pause-volume" type="range" min="0" max="100" step="10"/);
  assert.match(pause, /<summary>詳細數據<\/summary>/);
  assert.equal(styleOf('.pause-weapons').display, 'grid');
  assert.equal(styleOf('.pause-setting')['min-height'], '44px');
  assert.equal(styleOf('.pause-volume input')['min-height'], '44px');
});

test('A3-5 暫停設定：打開時帶入目前值，改了會存檔並套用；傷害數字兩邊同步', () => {
  const { ui, game } = makeUi();
  const volumes = [];
  game.audio.setVolume = (v) => volumes.push(v);
  game.isScreenShakeOn = () => false;
  game.save.audioVolume = 0.7;
  game.showDamageNumbers = false;
  ui.bindGame(game);
  Object.assign(game, { getStage: () => ({ name: '稻香田野', terrains: [] }), elapsed: 0, kills: 0, runGold: 0, weapons: [], player: { level: 1, hp: 1, maxHp: 1, globalDamageMult: 1, globalRateMult: 1, speed: 1 } });
  ui.showPause(game);
  assert.equal(ui.els.pauseVolume.value, '70');
  assert.equal(ui.els.pauseShake.checked, false);
  assert.equal(ui.els.pauseDamageNumbers.checked, false);

  ui.els.pauseVolume.value = '30';
  ui.els.pauseVolume.listeners.input();
  assert.equal(game.save.audioVolume, 0.3);
  assert.deepEqual(volumes, [0.3]);
  assert.equal(ui.els.pauseVolumeValue.textContent, '30');
  ui.els.pauseShake.checked = true;
  ui.els.pauseShake.listeners.change();
  assert.equal(game.save.screenShake, true);

  ui.els.pauseDamageNumbers.checked = true;
  ui.els.pauseDamageNumbers.listeners.change();
  assert.deepEqual([game.showDamageNumbers, game.save.showDamageNumbers, ui.els.damageNumbersSetting.checked], [true, true, true]);
  ui.els.damageNumbersSetting.checked = false;
  ui.els.damageNumbersSetting.listeners.change();
  assert.deepEqual([game.showDamageNumbers, ui.els.pauseDamageNumbers.checked], [false, false]);
});

// ── 手把 ──
class PadEl extends FakeEl {
  constructor(tag, props = {}) {
    super(tag);
    this.offsetParent = {};
    this.clicks = 0;
    this.events = [];
    this.items = [];
    this.scrolls = 0;
    Object.assign(this, props);
  }
  click() { this.clicks++; this.onClick?.(); }
  scrollIntoView() { this.scrolls++; }
  dispatchEvent(event) { this.events.push(event.type); }
  querySelectorAll() { return this.items; }
  closest() { return null; }
}

function makePad() {
  const els = {};
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
  const pad = { connected: true, axes: [0, 0], buttons };
  const sandbox = {
    console,
    navigator: { getGamepads: () => [pad] },
    addEventListener() {},
    Event: class { constructor(type) { this.type = type; } },
    document: { getElementById: (id) => els[id] || null, querySelectorAll: () => [] },
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('../src/gamepad.js'), sandbox, { filename: 'src/gamepad.js' });
  const controller = new sandbox.PGS.GamepadController();
  const overlay = (id, items = [], visible = true) => {
    els[id] = new PadEl('DIV', { items, className: visible ? 'overlay' : 'overlay hidden' });
    return els[id];
  };
  const step = (state = 'menu') => controller.update(0.3, state);
  const press = (index, state = 'menu') => {
    step(state);
    buttons[index].pressed = true;
    step(state);
    buttons[index].pressed = false;
    step(state);
  };
  return { controller, els, overlay, press, step, pad, buttons };
}

const A = 0;
const B = 1;
const START = 9;
const UP = 12;
const DOWN = 13;
const LEFT = 14;
const RIGHT = 15;

test('A3-8 手把只操作最上層的視窗，不會按到後面的主選單', () => {
  const p = makePad();
  const menuBtn = new PadEl('BUTTON');
  const exploreBtn = new PadEl('BUTTON');
  const atlasBtn = new PadEl('BUTTON', { id: 'explore-atlas-close-btn' });
  p.overlay('menu-overlay', [menuBtn]);
  p.overlay('explore-overlay', [exploreBtn]);
  p.press(A);
  assert.deepEqual([exploreBtn.clicks, menuBtn.clicks], [1, 0]);
  p.overlay('explore-atlas-modal', [atlasBtn]);
  p.els['explore-atlas-close-btn'] = atlasBtn;
  p.press(B);
  assert.deepEqual([atlasBtn.clicks, exploreBtn.clicks, menuBtn.clicks], [1, 1, 0]);
});

test('A3-8 從結算畫面開探索時，B 鍵不會按到後面的返回選單', () => {
  const p = makePad();
  p.els['back-menu-btn'] = new PadEl('BUTTON');
  p.els['close-explore-btn'] = new PadEl('BUTTON');
  p.overlay('gameover-overlay', [p.els['back-menu-btn']]);
  p.overlay('explore-overlay', [p.els['close-explore-btn']]);
  p.press(B, 'gameover');
  assert.deepEqual([p.els['close-explore-btn'].clicks, p.els['back-menu-btn'].clicks], [1, 0]);
});

test('A3-8 通關畫面與解說畫面可以用手把操作', () => {
  for (const [id, state] of [['stage-clear-overlay', 'stageclear'], ['math-action-overlay', 'math-feedback']]) {
    const p = makePad();
    const button = new PadEl('BUTTON');
    p.overlay(id, [button]);
    p.press(A, state);
    assert.equal(button.clicks, 1, id);
    assert.ok(button.classList.contains('gp-focus'), id);
  }
});

test('A3-8 沒有任何視窗時，搖桿照樣移動角色', () => {
  const p = makePad();
  p.overlay('menu-overlay', [], false);
  p.pad.axes = [1, 0];
  p.step('playing');
  assert.equal(p.controller.moveX, 1);
});

test('A3-8 下拉選單與滑桿用左右改值並送出事件，上下換項目；勾選框與展開列用 A', () => {
  const p = makePad();
  const select = new PadEl('SELECT', { options: [1, 2, 3], selectedIndex: 0 });
  const range = new PadEl('INPUT', { type: 'range', min: '0', max: '100', step: '10', value: '100' });
  const box = new PadEl('INPUT', { type: 'checkbox' });
  const summary = new PadEl('SUMMARY');
  p.overlay('pause-overlay', [select, range, box, summary]);
  p.press(RIGHT, 'paused');
  assert.equal(select.selectedIndex, 1);
  assert.deepEqual(select.events, ['change']);
  p.press(A, 'paused');
  assert.equal(select.selectedIndex, 2);
  p.press(DOWN, 'paused');
  p.press(RIGHT, 'paused');
  assert.equal(range.value, '100', '到頂不再加');
  p.press(LEFT, 'paused');
  assert.equal(range.value, '90');
  assert.deepEqual(range.events, ['input', 'change']);
  p.press(DOWN, 'paused');
  p.press(A, 'paused');
  p.press(DOWN, 'paused');
  p.press(A, 'paused');
  assert.deepEqual([box.clicks, summary.clicks], [1, 1]);
  p.press(UP, 'paused');
  assert.ok(box.classList.contains('gp-focus'));
});

test('A3-8 可選清單包含選單類元件，收合的 details 內容選不到', () => {
  const p = makePad();
  const details = {};
  const summary = new PadEl('SUMMARY', { parentElement: details, closest: () => details });
  const inside = new PadEl('BUTTON', { closest: () => details });
  const off = new PadEl('BUTTON', { disabled: true });
  const hidden = new PadEl('BUTTON', { offsetParent: null });
  const range = new PadEl('INPUT', { type: 'range' });
  p.overlay('pause-overlay', [summary, inside, off, hidden, range]);
  const items = p.controller.getNavigableElements('pause-overlay');
  assert.deepEqual([...items].map((el) => [summary, inside, off, hidden, range].indexOf(el)), [0, 4]);
  assert.match(read('../src/gamepad.js'), /querySelectorAll\('button, select, input, summary'\)/);
});

test('A3-8 暫停畫面的 Start 只繼續戰鬥，不會順便按掉目前選到的項目', () => {
  const p = makePad();
  const box = new PadEl('INPUT', { type: 'checkbox' });
  p.els['resume-btn'] = new PadEl('BUTTON');
  p.overlay('pause-overlay', [box, p.els['resume-btn']]);
  p.press(START, 'paused');
  assert.deepEqual([box.clicks, p.els['resume-btn'].clicks], [0, 1]);
});

test('A3 補修 6 選單重畫後焦點回到同一項，從別的視窗回來也一樣', () => {
  const p = makePad();
  const make = () => ['稻香田野', '廟埕夜市', '標準手槍', '開始'].map((text) => new PadEl('BUTTON', { textContent: text }));
  let items = make();
  const menu = p.overlay('menu-overlay', items);
  p.press(DOWN);
  p.press(DOWN);
  assert.ok(items[2].classList.contains('gp-focus'));
  // 重畫：換了新元件，清單前面多了一項
  items = [new PadEl('BUTTON', { textContent: '新出現的' }), ...make()];
  menu.items = items;
  p.step();
  assert.ok(items[3].classList.contains('gp-focus'), '找回同名的那一項');
  assert.ok(!items[0].classList.contains('gp-focus'));

  const gear = p.overlay('gear-overlay', [new PadEl('BUTTON')]);
  p.step('gear');
  gear.className = 'overlay hidden';
  items = make();
  menu.items = items;
  p.step();
  assert.ok(items[2].classList.contains('gp-focus'), '關掉工坊回到原本那一項');
});

test('A3 補修 6 暫停畫面每次打開都從第一項開始', () => {
  const p = makePad();
  const items = [new PadEl('BUTTON', { textContent: '繼續戰鬥' }), new PadEl('BUTTON', { textContent: '回到局外首頁' })];
  const pause = p.overlay('pause-overlay', items);
  p.press(DOWN, 'paused');
  pause.className = 'overlay hidden';
  p.step('playing');
  pause.className = 'overlay';
  p.step('paused');
  assert.ok(items[0].classList.contains('gp-focus'));
});

// ── A2 補修 ──
test('A3 補修 1 只剩加成時，手機與矮畫面也看得到', () => {
  assert.equal(styleOf('.math-combo-hud.bonus-only #math-combo-count').display, 'none');
  assert.equal(styleOf('.math-combo-hud.bonus-only #math-combo-bonus').display, 'inline');
});

test('A3 補修 2 窄螢幕的加速條收起「加速中」', () => {
  assert.match(html, /⚡ <span class="buff-word">加速中<\/span> <span id="math-buff-time">/);
  assert.equal(styleOf('.math-buff-hud .buff-word', '@media (max-width: 600px)').display, 'none');
});

test('A3 補修 3 窄螢幕的豐收框固定在上方資訊列下面', () => {
  const top = styleOf('.math-harvest-hud', '@media (max-width: 600px)').top;
  assert.ok(/px$/.test(top) && parseFloat(top) >= 100 && parseFloat(top) <= 140, top);
});

test('A3 補修 4、5 卡片文字靠上對齊；矮畫面的標誌寬 240 以內', () => {
  const card = styleOf('.starter-card');
  assert.deepEqual([card.display, card['flex-direction'], card['justify-content']], ['flex', 'column', 'flex-start']);
  assert.ok(parseFloat(styleOf('.menu-logo', '@media (max-height: 480px)')['max-width']) <= 240);
});

test('A3-8 獎勵視窗和升級視窗同時開著時，手把操作畫面上蓋在最前面的升級視窗', () => {
  // 兩個視窗的 z-index 相同（.math-action-overlay 這條樣式沒有套到元素上），後寫的蓋在上面
  assert.ok(html.indexOf('id="math-action-overlay"') < html.indexOf('id="levelup-overlay"'));
  assert.ok(!/id="math-action-overlay" class="[^"]*math-action-overlay/.test(html));
  const p = makePad();
  const reward = new PadEl('BUTTON');
  const upgrade = new PadEl('BUTTON');
  p.overlay('math-action-overlay', [reward]);
  const levelup = p.overlay('levelup-overlay', [upgrade]);
  p.press(A, 'math-reward');
  assert.deepEqual([upgrade.clicks, reward.clicks], [1, 0]);
  levelup.className = 'overlay hidden';
  p.press(A, 'math-reward');
  assert.equal(reward.clicks, 1);
});

test('通關與結束畫面：錯題紀錄再長，按鈕也固定在面板底部', () => {
  for (const [overlay, ids] of [['gameover-overlay', ['go-explore-btn', 'retry-btn', 'back-menu-btn']], ['stage-clear-overlay', ['continue-endless-btn', 'stage-clear-menu-btn']]]) {
    const block = html.slice(html.indexOf(`id="${overlay}"`));
    const actions = /<div class="end-actions">([\s\S]*?)<\/div>/.exec(block)?.[1] || '';
    for (const id of ids) assert.ok(actions.includes(`id="${id}"`), `${id} 要在固定列裡`);
  }
  assert.match(css, /\.end-actions \{[^}]*position: sticky;[^}]*bottom: calc\(-1 \* var\(--panel-pad\)\)/);
});
