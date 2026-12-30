import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 2026-12-29 七個舊問題：答錯要先說、觸控說法、稻穀牌不蓋主角、毒霧爆開、0% 加成不顯示、斷行、解說接得順
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../index.html');

function load(names, extra = {}) {
  const context = vm.createContext({ console, localStorage: { getItem: () => null, setItem() {} }, ...extra });
  context.window = context;
  context.PGS = {};
  for (const name of names) vm.runInContext(read(`../src/${name}`), context, { filename: name });
  return { PGS: context.PGS, context };
}

const classList = (initial = []) => {
  const set = new Set(initial);
  return {
    add: (name) => set.add(name),
    remove: (name) => set.delete(name),
    contains: (name) => set.has(name),
    toggle: (name, force) => ((force ?? !set.has(name)) ? set.add(name) : set.delete(name)),
  };
};

const QUESTION = { prompt: '一盒有 8 枝筆，7 盒一共有幾枝筆？', choices: ['15 枝', '56 枝', '64 枝', '49 枝'], answerIndex: 1, explanation: '8 × 7 = 56。' };

function makeUi(bodyClasses = []) {
  const { PGS } = load(['ui.js'], { document: { body: { classList: classList(bodyClasses) } } });
  const element = () => ({ textContent: '', innerHTML: '', style: {}, classList: classList(), querySelectorAll: () => [], appendChild() {} });
  const ui = Object.create(PGS.GameUI.prototype);
  ui.els = new Proxy({}, { get: (target, key) => (target[key] ||= element()) });
  ui.renderMathChoices = () => {};
  ui.updateMathTimer = () => {};
  ui.hideMathAction = () => {};
  return { ui, PGS };
}

test('答錯第一次：題目框和暫停作答都先寫「答錯了」再接提示', () => {
  for (const paused of [false, true]) {
    const { ui } = makeUi();
    ui.showMathHint('提示：先比十位。', paused, 0);
    assert.equal(ui.els.mathQuizFeedback.textContent, '答錯了！提示：先比十位。');
    if (paused) assert.equal(ui.els.mathActionMessage.textContent, '答錯了！提示：先比十位。');
  }
});

test('手指操作時說明改成觸控說法；接手把或鍵盤滑鼠維持按鍵', () => {
  const messageFor = (classes) => {
    const { ui } = makeUi(classes);
    ui.showMathQuestion(QUESTION, true, 15);
    return ui.els.mathActionMessage.textContent;
  };
  assert.equal(messageFor([]), '按 1–4、手把方向鍵，或點擊選答案。');
  assert.equal(messageFor(['touch-ui']), '點一個答案。');
  assert.equal(messageFor(['touch-ui', 'pad-ui']), '按 1–4、手把方向鍵，或點擊選答案。');
  // HTML 裡三處按鍵說明都有觸控版
  for (const keys of ['鍵盤 WASD / 遊戲手把', '按鍵盤 1 / 2 / 3', '按 ESC 或手把']) {
    const line = html.split('\n').find((l) => l.includes(keys));
    assert.match(line, /class="for-keys">/);
    assert.match(line, /class="for-touch">/);
  }
});

test('數字稻穀牌：蓋到主角就移開，不蓋到的不動，也不在兩邊來回跳', () => {
  const { placeGrainPlate, HERO_BOX } = load(['renderer.js']).PGS.RendererLabels;
  const plate = (u, v) => ({ u, v, w: 2.7, h: 1.8 });
  const overlaps = (a) => Math.abs(a.u - HERO_BOX.u) < (a.w + HERO_BOX.w) / 2 && Math.abs(a.v - HERO_BOX.v) < (a.h + HERO_BOX.h) / 2;
  assert.deepEqual({ ...placeGrainPlate(plate(5, 1), []) }, { du: 0, dv: 0, side: null });
  for (let u = -2; u <= 2; u += 0.25) {
    for (let v = -1.2; v <= 3.6; v += 0.3) {
      const move = placeGrainPlate(plate(u, v), []);
      assert.ok(!overlaps(plate(u + move.du, v + move.dv)), `(${u}, ${v}) 還蓋著主角`);
      assert.ok(Math.hypot(move.du, move.dv) <= 2.7, `(${u}, ${v}) 移太遠`);
      // 稻穀只稍微晃動時沿用同一邊
      if (move.side) assert.equal(placeGrainPlate(plate(u + 0.05, v + 0.05), [], move.side).side, move.side);
    }
  }
});

test('毒液擊倒：畫成毒霧圖，大小和持續時間照舊；減少動態時固定不擴散', () => {
  for (const reduced of [false, true]) {
    const { PGS } = load(['math-quest.js', 'weapons.js', 'runes.js', 'game.js'], { matchMedia: () => ({ matches: reduced }) });
    const enemy = { type: 'dagger', x: 0, z: 0, hp: 1, kx: 0, kz: 0, poisonTimer: 1, poisonDps: 5, xp: 1 };
    const game = Object.assign(Object.create(PGS.SurvivorGame.prototype), {
      enemies: [enemy], effects: [], pickups: [], kills: 0, elapsed: 0, showDamageNumbers: false,
      mathHarvest: { active: false }, save: {}, renderer: {},
    });
    game.damageEnemy(enemy, 10, 0, 0);
    const mist = game.effects.find((fx) => fx.kind === 'venom');
    assert.ok(mist, '有毒霧');
    assert.equal(mist.maxSize, 2.8);
    assert.equal(mist.life, 0.25);
    assert.equal(mist.still, reduced);
  }
});

test('攻擊加成 0% 時不顯示這一段；有加成時寫「攻擊加成」', () => {
  const { ui } = makeUi();
  ui.updateBossHud = () => {};
  ui.iconDataUrls = {};
  const game = { player: { hp: 10, maxHp: 10, xp: 0, nextXp: 10, level: 1 }, elapsed: 0, kills: 0, runGold: 0, stateName: 'playing', mathCombo: 1, comboDamageBonus: 0, weapons: [], mathBuffTimer: 0 };
  ui.updateHud(game);
  assert.equal(ui.els.mathComboBonus.textContent, '');
  assert.ok(ui.els.mathComboBonus.classList.contains('hidden'));
  assert.doesNotMatch(ui.els.mathComboHud.title, /0%/);
  ui.updateHud({ ...game, comboDamageBonus: 0.05 });
  assert.equal(ui.els.mathComboBonus.textContent, '攻擊加成 +5%');
  assert.ok(!ui.els.mathComboBonus.classList.contains('hidden'));
});

test('題目結尾幾個字綁在一起，文字內容不變', () => {
  const { PGS } = load(['ui.js']);
  const makeNode = () => ({
    own: '', children: [], className: '',
    set textContent(value) { this.own = value; this.children = []; },
    get textContent() { return this.own + this.children.map((c) => c.textContent).join(''); },
    appendChild(child) { this.children.push(child); },
  });
  const element = Object.assign(makeNode(), { ownerDocument: { createElement: makeNode } });
  PGS.setWrappedText(element, QUESTION.prompt);
  assert.equal(element.textContent, QUESTION.prompt);
  assert.equal(element.children[0].className, 'nowrap');
  assert.equal(element.children[0].textContent, '幾枝筆？');
  PGS.setWrappedText(element, '幾個？');
  assert.equal(element.textContent, '幾個？');
  assert.equal(element.children.length, 0);
  assert.match(read('../style.css'), /\.nowrap\s*\{\s*white-space:\s*nowrap;/);
});

test('解說接得順：答錯兩次接在扣血說明後、時間到、沒有扣血說明各一種', () => {
  const messageFor = (reason, note) => {
    const { ui } = makeUi();
    ui.showMathExplanation(QUESTION, reason, note);
    return ui.els.mathActionMessage.textContent;
  };
  assert.equal(messageFor('wrong', '答錯兩次，踏板爆炸，扣了 20 點血。'), '答錯兩次，踏板爆炸，扣了 20 點血。正確答案是「56 枝」。8 × 7 = 56。');
  assert.equal(messageFor('wrong', '答錯兩次，引爆了；血量只剩一點點，沒有再扣。'), '答錯兩次，引爆了；血量只剩一點點，沒有再扣。正確答案是「56 枝」。8 × 7 = 56。');
  assert.equal(messageFor('time'), '時間到了。正確答案是「56 枝」。8 × 7 = 56。');
  assert.equal(messageFor('wrong'), '答錯兩次了。正確答案是「56 枝」。8 × 7 = 56。');
});
