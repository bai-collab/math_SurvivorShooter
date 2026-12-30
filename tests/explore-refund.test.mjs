// 探索券退回、按鈕放大以主角為中心、首頁探索入口（2026-12-30）。
// 14 種小遊戲的實際操作在瀏覽器裡驗過；這裡守住規則本身。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

function loadExplore({ free = 1, gold = 200 } = {}) {
  const context2d = () => new Proxy({}, {
    get: (t, key) => (key === 'measureText' ? (s) => ({ width: String(s).length * 9 })
      : key === 'getImageData' || key === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-1) * a.at(-2) * 4) })
        : key in t ? t[key] : () => {}),
    set: (t, key, value) => { t[key] = value; return true; },
  });
  const element = (id, hidden = false) => {
    const classes = new Set(hidden ? ['hidden'] : []);
    const el = {
      children: [], handlers: {}, dataset: {}, style: {}, textContent: '', width: 0, height: 0, clientWidth: 0,
      classList: {
        add: (n) => classes.add(n), remove: (n) => classes.delete(n), contains: (n) => classes.has(n),
        toggle: (n, f) => { const on = f === undefined ? !classes.has(n) : !!f; if (on) classes.add(n); else classes.delete(n); return on; },
      },
      appendChild(c) { el.children.push(c); return c; }, prepend(c) { el.children.unshift(c); },
      addEventListener(type, fn) { el.handlers[type] = fn; }, querySelector: () => null, querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 350 }), setPointerCapture() {},
      getContext: () => el.ctx || (el.ctx = context2d(id)),
      toDataURL: () => 'data:image/png;base64,',
      set innerHTML(v) { el.children = []; }, get innerHTML() { return ''; },
    };
    return el;
  };
  const elements = {};
  const document = {
    getElementById: (id) => elements[id] || (elements[id] = element(id, /modal|overlay|layer-btn/.test(id))),
    createElement: () => element('new'),
  };
  const stored = [];
  const context = vm.createContext({
    console: { warn() {}, log() {} }, document, setTimeout: () => 0, performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    localStorage: { getItem: () => null, setItem: (k, v) => stored.push(v) },
  });
  context.window = context;
  context.addEventListener = () => {};
  context.removeEventListener = () => {};
  context.matchMedia = () => ({ matches: false });
  for (const file of ['beishewei-map-data.js', 'explore-quest.js', 'sprite-view.js', 'explore.js', 'game.js', 'weapons.js', 'runes.js']) {
    vm.runInContext(read(`src/${file}`), context, { filename: file });
  }
  const { PGS } = context;
  // 存檔和退款用遊戲本體的真方法
  const game = Object.create(PGS.SurvivorGame.prototype);
  Object.assign(game, {
    save: { gold, freeExplores: free, unlockedWeapons: [], unlockedRunes: [], communityAtlas: { collected: [], rewardsClaimed: [], title: '' } },
    audio: { playLevelUp() {}, playGem() {} }, isWeaponUnlocked: () => false, isRuneUnlocked: () => false,
  });
  const explore = new PGS.CommunityExplore(game, { renderMenu() {} });
  let win = null;
  const fakeGame = (container, onWin) => { win = onWin; return () => {}; };
  for (const name of Object.getOwnPropertyNames(PGS.CommunityExplore.prototype)) if (/^run\w+Game$/.test(name)) explore[name] = fakeGame;
  explore.open();
  const loc = explore.getInteractables().find((l) => !l.portal);
  const hint = () => elements['explore-mg-refund'].textContent;
  const wallet = () => [game.save.freeExplores, game.save.gold];
  return { PGS, explore, game, loc, elements, stored, hint, wallet, win: () => win() };
}

test('沒開始玩就離開：扣券退券、扣金幣退金幣，只退一次並寫進存檔', () => {
  for (const [free, gold, after, text] of [
    [1, 200, [0, 200], '還沒開始玩，離開會退回探索券。'],
    [0, 200, [0, 150], '還沒開始玩，離開會退回 50 金幣。'],
  ]) {
    const { explore, loc, hint, wallet, stored, elements } = loadExplore({ free, gold });
    explore.tryStartMiniGame(loc);
    assert.deepEqual(wallet(), after);
    assert.equal(hint(), text);
    explore.closeMiniGame();
    explore.closeMiniGame();
    assert.deepEqual(wallet(), [free, gold]);
    const saved = JSON.parse(stored.at(-1));
    assert.deepEqual([saved.freeExplores, saved.gold], [free, gold]);
    assert.ok(elements['explore-tickets'].textContent.includes(`${free} 次`));
    assert.ok(elements['explore-gold'].textContent.includes(`金幣：${gold}`));
  }
});

test('開始玩了或過關了就不退', () => {
  const played = loadExplore();
  played.explore.tryStartMiniGame(played.loc);
  played.explore._played();
  assert.equal(played.hint(), '已經開始玩，離開不會退回。');
  played.explore.closeMiniGame();
  assert.deepEqual(played.wallet(), [0, 200]);

  const won = loadExplore();
  won.explore.grantLocationReward = () => {};
  won.explore.tryStartMiniGame(won.loc);
  won.win();
  assert.equal(won.hint(), '');
  won.explore.closeMiniGame();
  assert.deepEqual(won.wallet(), [0, 200]);
});

test('開另一場、直接關探索畫面：沒玩過的都退', () => {
  const { explore, loc, wallet } = loadExplore();
  explore.tryStartMiniGame(loc);
  explore.tryStartMiniGame(loc);
  assert.deepEqual(wallet(), [0, 200], '只扣著一張');
  explore.close();
  assert.deepEqual(wallet(), [1, 200]);
});

test('小遊戲還開著又觸發一次開始（焦點還在按鈕上按 Enter）：不重開、不再扣，過關畫面也一樣', () => {
  for (const [free, gold] of [[1, 0], [3, 200]]) {
    const { explore, loc, wallet, elements, win } = loadExplore({ free, gold });
    explore.tryStartMiniGame(loc);
    explore._played();
    let opened = 0;
    explore.openMiniGame = () => { opened += 1; };
    explore.tryStartMiniGame(loc);
    explore.grantLocationReward = () => {};
    win();
    explore.tryStartMiniGame(loc);
    assert.equal(opened, 0);
    assert.equal(elements['explore-mg-modal'].classList.contains('hidden'), false);
    assert.deepEqual(wallet(), [free - 1, gold]);
  }
});

test('每一種小遊戲都有記「開始玩了」', () => {
  const { PGS } = loadExplore();
  const proto = PGS.CommunityExplore.prototype;
  const names = Object.getOwnPropertyNames(proto).filter((n) => /^run\w+Game$/.test(n));
  assert.equal(names.length, 14);
  for (const name of names) assert.match(proto[name].toString(), /_played\(\)|runQuestionSeries/, name);
  assert.match(proto.runQuestionSeries.toString(), /_played\(\)/);
});

test('聚光鏡：標靶剛好在太陽下面，沒碰滑桿就不算；碰了才開始算對準', () => {
  const { PGS } = loadExplore();
  const src = PGS.CommunityExplore.prototype.runPrismGame.toString();
  const el = () => ({ style: {}, handlers: {}, addEventListener(t, f) { this.handlers[t] = f; } });
  const parts = { '#pr-status': el(), '#pr-target': el(), '#pr-beam': el(), '#pr-slider': Object.assign(el(), { value: '50' }), '#pr-msg': el() };
  let tick;
  let played = 0;
  const math = { floor: Math.floor, abs: Math.abs, random: () => 0.45 }; // 第一個標靶落在 50
  const run = new Function('setInterval', 'clearInterval', 'Math', 'return function ' + src)((f) => { tick = f; return 1; }, () => {}, math);
  run.call({ _played: () => { played += 1; }, game: { audio: { playGem() {} } } }, { querySelector: (s) => parts[s] }, () => {});
  for (let i = 0; i < 40; i++) tick();
  assert.equal(played, 0);
  assert.equal(parts['#pr-status'].textContent, undefined);
  parts['#pr-slider'].handlers.input();
  for (let i = 0; i < 6; i++) tick();
  assert.equal(played, 1);
  assert.match(parts['#pr-status'].textContent, /1 [/] 3/);
});

test('按＋－以主角為中心，主角不會跑出畫面；滾輪仍以指到的位置為準', () => {
  const { explore, elements } = loadExplore();
  const visible = () => Math.abs(explore.player.x - explore.cam.x) <= 240 / explore.cam.zoom && Math.abs(explore.player.y - explore.cam.y) <= 175 / explore.cam.zoom;
  for (const [x, y] of [[20, 20], [460, 20], [20, 330], [460, 330], [240, 175], [100, 300]]) {
    explore.resetView();
    Object.assign(explore.player, { x, y });
    for (const id of ['explore-zoom-in', 'explore-zoom-in', 'explore-zoom-in', 'explore-zoom-in', 'explore-zoom-out', 'explore-zoom-out']) {
      // 先把鏡頭拖走，按鈕仍要找回主角
      Object.assign(explore.cam, { x: 480 - x, y: 350 - y, followPlayer: false });
      explore.clampCamera();
      elements[id].handlers.click();
      assert.ok(visible(), `${id} 後主角 (${x},${y}) 在畫面裡`);
      assert.equal(explore.cam.followPlayer, true);
    }
  }
  explore.resetView();
  elements['explore-canvas'].handlers.wheel({ clientX: 400, clientY: 60, deltaY: -1, preventDefault() {} });
  assert.ok(explore.cam.x > 240 && explore.cam.y < 175, '滾輪朝指到的地方放大');
});

test('首頁的探索入口在固定列、開始鈕上面', () => {
  const html = read('index.html');
  const footer = html.indexOf('class="menu-footer"');
  const open = html.indexOf('id="open-explore-btn"');
  assert.ok(footer > 0 && open > footer && html.indexOf('id="start-btn"') > open);
});
