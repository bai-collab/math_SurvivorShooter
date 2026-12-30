import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 2026-12-29 攻擊特效：單色方塊改成像素圖（只改畫面）
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const html = read('../index.html');
const gameSource = read('../src/game.js');

function load(names, extra = {}) {
  const context = vm.createContext({ console, localStorage: { getItem: () => null, setItem() {} }, ...extra });
  context.window = context;
  context.PGS = {};
  for (const name of names) vm.runInContext(read(`../src/${name}`), context, { filename: name });
  return { PGS: context.PGS, context };
}
const { FxArt } = load(['fx-art.js']).PGS;

// 所有 spawnFx 呼叫（不含定義）的引數
function spawnFxCalls() {
  const calls = [];
  for (const match of gameSource.matchAll(/this\.spawnFx\(/g)) {
    let depth = 1, i = match.index + match[0].length, last = i;
    const args = [];
    for (; depth > 0; i++) {
      const ch = gameSource[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if ((ch === ',' && depth === 1) || depth === 0) { args.push(gameSource.slice(last, i).trim()); last = i + 1; }
    }
    calls.push(args);
  }
  return calls;
}

// 毒液擊倒的毒霧是呼叫後才指定種類（自己的圖，見 fixes-a.test.mjs）
const isVenomMist = (args) => args[2] === '0x82eb58';

test('每個貼地的特效都指定畫面種類，種類都有圖', () => {
  const calls = spawnFxCalls();
  assert.ok(calls.length >= 35, `只找到 ${calls.length} 處`);
  assert.equal(calls.filter(isVenomMist).length, 1);
  assert.ok(gameSource.includes("Object.assign(mist, { kind: 'venom'"));
  for (const args of calls.filter((a) => !isVenomMist(a))) {
    if (args[6] === 'true') assert.ok(args[7], `貼地特效沒有種類：${args.join(', ')}`);
    const literal = args[7]?.match(/^'(\w+)'$/);
    if (literal) assert.ok(FxArt.has(literal[1]), `沒有這一類的圖：${literal[1]}`);
  }
  assert.ok(html.indexOf('src/fx-art.js') < html.indexOf('src/renderer.js'), '圖要先載入');
});

test('沒指定種類的只剩槍口火花和雷鳴彈水花；光束不變', () => {
  const plain = spawnFxCalls().filter((args) => !args[7] && !isVenomMist(args));
  for (const args of plain) {
    const size = Number(args[3]);
    assert.ok(args[3] === 'length' || size <= 0.6, `超過 0.6 單位還是方塊：${args.join(', ')}`);
  }
});

test('每一類兩張、粗細兩版都有內容，而且不是一整塊', () => {
  for (const kind of FxArt.KINDS) {
    for (const frame of [0, 1]) {
      for (const res of [32, 16]) {
        const cells = FxArt.shapeCells(kind, frame, res);
        const filled = cells.filter((v) => v === 1 || v === 2).length / cells.length;
        assert.ok(filled > 0.05 && filled < 0.5, `${kind}/${frame}/${res} 佔 ${filled.toFixed(2)}`);
        // 中間挖空（受傷叉除外），才不會蓋住主角和怪
        const mid = res / 2;
        if (kind !== 'hurt') assert.ok(![1, 2].includes(cells[mid * res + mid]), `${kind} 中間是實心`);
      }
    }
  }
});

test('減少動態固定原本大小、固定第一張；一般模式由小長大再散開', () => {
  const at = (life, reduced, maxSize = 2) => FxArt.pose({ kind: 'ring', life, maxLife: 0.2, maxSize }, reduced);
  for (const life of [0.2, 0.1, 0.01]) {
    const still = at(life, true);
    assert.equal(still.size, 2);
    assert.equal(still.frame, 0);
    assert.equal(still.tile, at(0.2, true).tile);
  }
  assert.ok(at(0.2, false).size < at(0.1, false).size);
  assert.ok(at(0.01, false).size <= 2, '不超過原本大小');
  assert.equal(at(0.19, false).frame, 0);
  assert.equal(at(0.05, false).frame, 1);
  assert.notEqual(at(0.2, false, 0.9).tile, at(0.2, false).tile, '小特效用粗格子版');
});

test('加上種類不改大小、時間、上限和亂數用量', () => {
  const { PGS, context } = load(['math-quest.js', 'weapons.js', 'runes.js', 'game.js']);
  context.randomCalls = 0;
  vm.runInContext('Math.random = () => { randomCalls++; return 0.5; };', context);
  const game = Object.assign(Object.create(PGS.SurvivorGame.prototype), { effects: [] });
  const fx = game.spawnFx(1, 2, 0xffe86e, 5, 0.22, 0.08, true, 'ring');
  assert.equal(fx.kind, 'ring');
  assert.deepEqual([fx.size, fx.maxSize, fx.life, fx.maxLife, fx.y, fx.flat], [5, 5, 0.22, 0.22, 0.08, true]);
  assert.ok(!('kind' in game.spawnFx(1, 2, 0xffffff, 0.5, 0.1)));
  game.effects.length = 321;
  assert.equal(game.spawnFx(1, 2, 0xffffff, 1, 0.1, 0.5, false, 'spark'), null);
  assert.equal(context.randomCalls, 0);
});
