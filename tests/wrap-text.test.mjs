import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 2026-12-30 四個斷行問題：算式不從中間斷、破盾提示、升級卡說明、通關紀錄的「題」
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// 只有 setWrappedText 會用到的那一點點 DOM
const textNode = (value) => ({ textContent: value, className: '', children: [] });
const makeNode = () => {
  const node = {
    own: '', children: [], className: '', innerHTML: '',
    set textContent(value) { this.own = value; this.children = []; },
    get textContent() { return this.own + this.children.map((c) => c.textContent).join(''); },
    appendChild(child) { this.children.push(child); return child; },
    addEventListener() {},
  };
  node.ownerDocument = doc;
  return node;
};
const doc = { createElement: () => makeNode(), createTextNode: textNode };

function load() {
  const context = vm.createContext({ console, document: doc });
  context.window = context;
  context.PGS = {};
  vm.runInContext(read('../src/ui.js'), context, { filename: 'ui.js' });
  return context.PGS;
}
const PGS = load();

function wrap(text) {
  const element = makeNode();
  PGS.setWrappedText(element, text);
  assert.equal(element.textContent, text, '文字內容要一字不差');
  return element;
}
// 每個算式列出它可以分段的各塊；塊和塊之間只有空白
const formulas = (element) => element.children
  .filter((c) => c.className === 'formula')
  .map((f) => f.children.filter((c) => c.className === 'nowrap').map((c) => c.textContent));

test('算式整串包成一塊，裡面只能在運算符號前換行，後面的標點跟著走', () => {
  assert.deepEqual(formulas(wrap('十位剩 1 − 1 = 0，所以 27 − 18 = 9。')), [['1', '− 1', '= 0，'], ['27', '− 18', '= 9。']]);
  assert.deepEqual(formulas(wrap('面積用長 × 寬：8 × 12 = 96 平方公分。')), [['8', '× 12', '= 96 平方公分。']]);
  assert.deepEqual(formulas(wrap('正確答案是「5/6 > 3/6」。分母相同，就比較分子。')), [['「5/6', '> 3/6」。']]);
  assert.deepEqual(formulas(wrap('把 2 公斤 100 公克 ＋ 2 公斤 900 公克 的稻穀合起來，共有幾公克？')), [['2 公斤 100 公克', '＋ 2 公斤 900 公克']]);
  assert.deepEqual(formulas(wrap('請算：7 × 8 = ？')), [['7', '× 8', '= ？']]);
  assert.deepEqual(formulas(wrap('哪個符號能放進 92 □ 13？')), [['92', '□ 13？']]);
  assert.deepEqual(formulas(wrap('周長把四邊相加：(10 + 5) × 2 = 30 公分。')), [['(10', '+ 5)', '× 2', '= 30 公分。']]);
});

test('算式後面只剩一兩個字時黏在算式上；還有很多字就照原本的結尾處理', () => {
  assert.deepEqual(formulas(wrap('每袋合起來是 3 ＋ 4 公斤喔。')), [['3', '＋ 4 公斤喔。']]);
  const long = wrap('先算 8 × 7 = 56，再看還剩幾枝筆？');
  assert.deepEqual(formulas(long), [['8', '× 7', '= 56，']]);
  assert.equal(long.children.at(-1).className, 'nowrap');
  assert.equal(long.children.at(-1).textContent, '幾枝筆？');
});

test('不是算式的數字照舊，不多包東西', () => {
  for (const text of ['按 1–4 或手把方向鍵作答。', '第 2、3、5、7 發必定暴擊。', '傷害 +22%、射速 +12%，並提升貫穿能力。', '下午 3:30 到學校集合。']) {
    assert.deepEqual(formulas(wrap(text)), [], text);
  }
  assert.match(read('../style.css'), /\.formula\s*\{[^}]*display:\s*inline-block;[^}]*max-width:\s*100%;/);
});

test('大量題目、解說、提示和選項套用後文字一字不差；武器說明不會被當成算式', () => {
  const context = vm.createContext({ console, localStorage: { getItem: () => null, setItem() {} } });
  context.window = context;
  context.PGS = {};
  for (const name of ['math-quest.js', 'explore-quest.js', 'weapons.js', 'game.js']) {
    vm.runInContext(read(`../src/${name}`), context, { filename: name });
  }
  const { MathQuest, ExploreQuest, Weapons, SurvivorGame } = context.PGS;
  const texts = new Set();
  const add = (question) => [question.prompt, question.explanation, question.hint, ...question.choices]
    .forEach((text) => text != null && texts.add(String(text)));
  let seed = 1;
  const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  // 走遊戲真正的作答流程，拿到玩家答錯時會看到的那一句
  let hints = 0;
  const game = Object.create(SurvivorGame.prototype);
  Object.assign(game, { mathMode: 'paused-question', resetMathCombo() {}, audio: {}, save: { mathStats: { byTopic: {} } } });
  game.ui = { showMathHint: (hint) => { texts.add(`答錯了！${hint}`); hints++; } };
  for (const [band, def] of Object.entries(MathQuest.TOPICS_BY_BAND)) {
    for (const topic of def.topics) {
      for (let i = 0; i < 200; i++) {
        const question = MathQuest.makeQuestion(band, random, topic);
        add(question);
        question.choices.forEach((_, choice) => {
          if (choice === question.answerIndex) return;
          game.mathCurrent = { question, attempts: 0, wrongChoices: [] };
          game.mathRun = { topics: { [question.topic]: { attempts: 0 } } };
          game.answerMathChoice(choice);
        });
      }
    }
  }
  const generators = Object.keys(ExploreQuest).filter((name) => /^generate\w+(Question|Set)$/.test(name) && name !== 'generateQuestion');
  assert.equal(generators.length, 9);
  for (const name of generators) {
    for (const band of ExploreQuest.BANDS) {
      for (let i = 1; i <= 200; i++) {
        const made = ExploreQuest[name](band, i);
        for (const question of Array.isArray(made) ? made : made.questions || [made]) add(question);
      }
    }
  }
  assert.ok(hints > 1000 && texts.size > 1000, `提示 ${hints}、句子 ${texts.size}`);
  for (const text of texts) wrap(text);
  for (const def of Object.values(Weapons.DEFS)) assert.deepEqual(formulas(wrap(def.desc)), [], def.desc);
});

test('升級卡說明套用同一支斷行函式', () => {
  const ui = Object.create(PGS.GameUI.prototype);
  const list = makeNode();
  const descs = [];
  ui.els = { choiceList: list, levelupOverlay: { classList: { remove() {} } } };
  ui.iconDataUrls = {};
  ui.runeDataUrls = {};
  const originalCreate = doc.createElement;
  doc.createElement = (tag) => {
    const node = originalCreate(tag);
    node.querySelector = (selector) => {
      if (selector !== '.choice-desc') return null;
      descs.push(makeNode());
      return descs.at(-1);
    };
    return node;
  };
  try {
    ui.showLevelUp([{ title: '戰術補給箱', tag: '回復與生命', desc: '最大生命 +25 並立即回復 40 點生命值。' }], () => {});
  } finally {
    doc.createElement = originalCreate;
  }
  assert.equal(descs.length, 1);
  assert.equal(descs[0].textContent, '最大生命 +25 並立即回復 40 點生命值。');
  assert.equal(descs[0].children.at(-1).className, 'nowrap');
});

test('通關紀錄：「第一次答對 N 題」整段不拆，錯題清單的題目和解說也套用斷行', () => {
  const html = PGS.GameUI.prototype.renderMathRunSummary.call({}, {
    mathRun: {
      questions: 2, firstTryCorrect: 1, highestCombo: 1,
      topics: { m: { label: '九九乘法', attempts: 2, firstTryCorrect: 0 } },
      mistakes: [{ prompt: '請算：7 × 8 = ？', answer: '56', explanation: '7 組、每組 8 個，就是 7 × 8 = 56。' }],
    },
  });
  assert.ok(html.includes('<span class="nowrap">第一次答對 0 題</span>'));
  assert.equal((html.match(/data-wrap/g) || []).length, 3);
  const ui = read('../src/ui.js');
  assert.equal((ui.match(/this\.wrapMarked\(this\.els\.(goStats|stageClearStats)\)/g) || []).length, 2);
});

test('破盾提示縮短、框依句子寬度；探索答案按鈕不在詞中間斷、兩行平均分', () => {
  assert.ok(read('../src/game.js').includes("showMathToast('答對了！頭目護盾破裂 12 秒，快攻擊！')"));
  const css = read('../style.css');
  assert.match(css, /\.math-toast\s*\{[^}]*width:\s*max-content;/);
  assert.match(css, /\.mg-answer-btn span\s*\{[^}]*word-break:\s*keep-all;[^}]*text-wrap:\s*balance;/);
});
