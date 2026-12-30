// 校園圖的 2.5D 畫法（2026-12-30）：房子底面對齊碰撞框、影子方向和戰鬥畫面一致、整張校園烤得出來、
// 探索畫面的接法（主角疊在標記之上、朝向、畫布大小、失敗時退回舊畫法）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

class ImageData {
  constructor(a, w, h) {
    if (typeof a === 'number') { this.width = a; this.height = w; this.data = new Uint8ClampedArray(a * w * 4); }
    else { this.data = a; this.width = w; this.height = h; }
  }
}

function load(files, { log = [], dpr = 1 } = {}) {
  const context2d = (name) => {
    const state = {};
    return new Proxy(state, {
      get(t, key) {
        if (key === 'createImageData' || key === 'getImageData') return (a, b, w, h) => new ImageData(w ?? a, h ?? b);
        if (key === 'measureText') return (s) => ({ width: String(s).length * 9 });
        if (key in t) return t[key];
        return (...args) => log.push([name, String(key), args]);
      },
      set(t, key, value) { t[key] = value; return true; },
    });
  };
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
      getBoundingClientRect: () => ({ left: 0, top: 0, width: el.clientWidth || 480, height: 350 }), setPointerCapture() {},
      getContext() { return el.ctx || (el.ctx = context2d(id)); },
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
  const context = vm.createContext({ console: { warn() {}, log() {} }, document, ImageData, setTimeout, performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {} });
  context.window = context;
  context.devicePixelRatio = dpr;
  context.addEventListener = () => {};
  context.matchMedia = () => ({ matches: false });
  for (const file of files) vm.runInContext(read(file), context, { filename: file });
  return { PGS: context.PGS, elements, log };
}

const ART_FILES = ['sprite-bake.js', 'sprite-models.js', 'sprite-view.js', 'explore-art.js', 'explore-campus.js'];
const GAME_FILES = ['beishewei-map-data.js', 'explore-quest.js', 'sprite-view.js', 'explore.js', 'weapons.js', 'runes.js'];

function openExplore(options) {
  const world = load(GAME_FILES, options);
  const game = {
    save: { gold: 0, freeExplores: 1, unlockedWeapons: [], unlockedRunes: [], communityAtlas: { collected: [], rewardsClaimed: [], title: '' } },
    audio: { playLevelUp() {}, playGem() {} }, isWeaponUnlocked: () => false, isRuneUnlocked: () => false,
    getExploreCost: () => 50, canStartExploreMiniGame: () => true, consumeExploreCost: () => 'free', persistSave() {},
  };
  const explore = new world.PGS.CommunityExplore(game, { renderMenu() {} });
  return { ...world, explore };
}

test('斜投影的盒子：地面腳印等於碰撞框，屋頂往上、右側牆往左露出', () => {
  const { PGS } = load(['sprite-bake.js', 'explore-art.js']);
  const { Surf, block, ART, LEAN } = PGS.ExploreArt;
  const s = new Surf(60, 60);
  const flat = (c) => () => c;
  block(s, 20, 30, 40, 50, 0, 12, { front: flat([1, 0, 0]), side: flat([2, 0, 0]), top: flat([3, 0, 0]) });
  const at = (i, j) => (s.data[(j * s.w + i) * 4 + 3] ? s.data[(j * s.w + i) * 4] : 0);
  assert.equal(s.y1, 50 * ART, '最下緣就是碰撞框下緣');
  assert.equal(s.x1, 40 * ART, '最右緣不超出碰撞框');
  assert.equal(at(20 * ART, 50 * ART - 1), 1, '正面牆左下角');
  assert.equal(s.y0, (30 - 12) * ART, '屋頂往上移一個高度');
  assert.ok(s.x0 >= Math.floor((20 - 12 * LEAN) * ART) && s.x0 < 20 * ART);
  assert.equal(at(40 * ART - 2, 40 * ART), 2, '右側牆看得到');
});

test('影子方向和戰鬥畫面同一個太陽', () => {
  const { PGS } = load(['sprite-bake.js', 'explore-art.js']);
  const [x, up, z] = PGS.SpriteBake.SUN;
  assert.ok(Math.abs(PGS.ExploreArt.SHADOW_X - -x / up) < 0.01);
  assert.ok(Math.abs(PGS.ExploreArt.SHADOW_Y - -z / up) < 0.01);
});

test('整張校園烤得出來：每棟房子、主角八方向、三位同學', async () => {
  const world = load([...GAME_FILES.slice(0, 4), ...ART_FILES.filter((f) => f !== 'sprite-view.js')]);
  const C = world.PGS.CommunityExplore;
  const explore = Object.create(C.prototype);
  explore.ctx = {};
  const state = explore._campusArt.call(explore) ?? world.PGS.ExploreCampus.load();
  for (let i = 0; i < 600 && !state.ready && !state.failed; i++) await new Promise((done) => setTimeout(done, 25));
  assert.equal(state.failed, false);
  assert.equal(state.ready, true);
  const { map, hero, kids } = state.scene;
  assert.equal(map.w, 960);
  assert.equal(map.h, 700);
  assert.equal(hero.dirs.length, 8);
  assert.equal(kids.length, 3);
  const bases = map.sprites.map((s) => s.base(s.x / 2 + s.w / 4));
  const missing = Object.entries(C.CAMPUS_BUILDINGS).filter(([name, b]) => !/southEast/.test(name) && !bases.includes(b.maxY)).map(([name]) => name);
  assert.deepEqual(missing, [], '房子的遮擋基準線就是碰撞框下緣');
});

test('立體畫面準備好：主角疊在標記文字之後，朝向跟著移動、停下維持', () => {
  const { explore, PGS, log, elements } = openExplore({ dpr: 2 });
  const order = [];
  let actors;
  PGS.ExploreArt = {};
  PGS.SpriteBake = {};
  PGS.ExploreCampus = {
    load: () => ({ ready: true, failed: false }),
    draw: (ctx, w, h, cam, a) => { actors = a; order.push(['map', w, h]); return { x: cam.x, y: cam.y, hero: () => order.push(['hero', log.filter((l) => l[1] === 'fillText').length]) }; },
  };
  const canvas = elements['explore-canvas'];
  canvas.clientWidth = 566;
  explore.open();
  explore.enterCampus();
  log.length = 0;
  order.length = 0;
  explore.renderMap();
  assert.deepEqual(order[0], ['map', 1132, Math.round((1132 * 350) / 480)], '畫布照螢幕實際點數');
  assert.equal(order[1][0], 'hero');
  assert.ok(order[1][1] > 0, '主角畫在名稱牌之後');
  explore.player.x -= 2;
  explore.renderMap();
  assert.equal(actors.hero.dir, 4);
  explore.renderMap();
  assert.equal(actors.hero.dir, 4);
  explore.player.y -= 2;
  explore.renderMap();
  assert.equal(actors.hero.dir, 6);
  explore.leaveCampus();
  explore.renderMap();
  assert.equal(canvas.width, 480, '回社區後畫布回到原本大小');
  assert.equal(canvas.height, 350);
});

test('立體畫面還沒好或畫失敗：用舊畫法', () => {
  const { explore, PGS, log, elements } = openExplore();
  const canvas = elements['explore-canvas'];
  canvas.clientWidth = 566;
  const state = { ready: false, failed: false };
  let drew = 0;
  PGS.ExploreArt = {};
  PGS.SpriteBake = {};
  PGS.ExploreCampus = { load: () => state, draw: () => { drew++; throw new Error('boom'); } };
  explore.open();
  explore.enterCampus();
  explore.renderMap();
  assert.equal(drew, 0);
  assert.equal(canvas.width, 480);
  state.ready = true;
  log.length = 0;
  explore.renderMap();
  assert.equal(drew, 1);
  assert.equal(state.failed, true);
  assert.equal(canvas.width, 480);
  assert.ok(log.some((l) => l[0] === 'explore-canvas' && l[1] === 'drawImage'), '同一格改畫舊地圖');
  explore.renderMap();
  assert.equal(drew, 1, '失敗後不再嘗試');
});

const TOWN_ART = ['sprite-bake.js', 'sprite-models.js', 'explore-art.js', 'explore-town.js', 'explore-campus.js'];

test('社區圖烤得出來：每棟房子都在，屋前的人不會被自己那棟擋住', async () => {
  const world = load([...GAME_FILES.slice(0, 4), ...TOWN_ART]);
  const C = world.PGS.CommunityExplore;
  const explore = Object.create(C.prototype);
  const real = openExplore().explore;
  Object.assign(explore, { ctx: {}, treeSpots: real.treeSpots, buildingColliders: real.buildingColliders });
  explore._townArt();
  const state = world.PGS.ExploreTown.load();
  for (let i = 0; i < 800 && !state.done && !state.failed; i++) await new Promise((done) => setTimeout(done, 25));
  assert.equal(state.failed, false);
  assert.equal(state.done, true);
  const { map, hero, kids, egret, flyer } = state.scene;
  assert.equal(map.w, 960);
  assert.equal(map.h, 700);
  assert.equal(hero.dirs.length, 8);
  assert.equal(kids.length, 3);
  assert.ok(egret && flyer);
  // 腳印在某個 x 的最下緣
  const lower = (poly, x) => Math.max(...poly.slice(1).map((b, i) => {
    const a = poly[i];
    if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0])) return -Infinity;
    return a[0] === b[0] ? Math.max(a[1], b[1]) : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  }));
  for (const house of explore.buildingColliders) {
    const xs = [0.3, 0.5, 0.7].map((t) => house.minX + (house.maxX - house.minX) * t);
    const own = map.sprites.find((s) => xs.every((x) => Math.abs(s.base(x) - lower(house.p, x)) < 0.01));
    assert.ok(own, `房子 ${house.minX},${house.minY} 的遮擋基準線就是腳印下緣`);
    for (const x of xs) assert.ok(!(own.base(x) > lower(house.p, x) + 0.5), '屋前的人畫在房子前面');
  }
});

test('社區立體畫面：路牌畫在角色之下、主角疊在標記之後、打開先準備社區', () => {
  const { explore, PGS, log, elements } = openExplore({ dpr: 2 });
  const order = [];
  const loaded = [];
  let actors;
  const town = { ready: false, failed: false };
  PGS.ExploreArt = {};
  PGS.SpriteBake = {};
  PGS.ExploreCampus = { load: () => { loaded.push('campus'); return { ready: false, failed: false }; } };
  PGS.ExploreTown = {
    load: () => { loaded.push('town'); return town; },
    draw: (ctx, w, h, cam, a, under) => {
      actors = a;
      const before = log.length;
      under(ctx, 2, 0, 0);
      order.push(['under', log.slice(before).filter((l) => l[1] === 'fillText').length, w, h]);
      return { x: cam.x, y: cam.y, hero: () => order.push(['hero', log.filter((l) => l[1] === 'fillText').length]) };
    },
  };
  elements['explore-canvas'].clientWidth = 566;
  explore.open();
  assert.deepEqual(loaded, ['town'], '打開時只開始準備社區');
  assert.equal(elements['explore-canvas'].width, 480, '還沒好用舊畫法');
  town.ready = true;
  order.length = 0;
  log.length = 0;
  explore.renderMap();
  assert.deepEqual(order[0].slice(2), [1132, Math.round((1132 * 350) / 480)]);
  assert.equal(order[0][1], PGS.BeisheweiMapData.roadLabels.length, '七塊路牌都在角色之下畫');
  assert.ok(log.some((l) => l[1] === 'setLineDash'), '校園範圍虛線框也畫了');
  assert.equal(order[1][0], 'hero');
  assert.ok(order[1][1] > order[0][1], '主角在據點名稱牌之後');
  assert.equal(actors.people.length, 3);
  assert.equal(actors.egrets.length, 3);
  assert.ok(!loaded.includes('campus'), '社區還沒整批好，不開始校園');
  town.done = true;
  explore.renderMap();
  assert.ok(loaded.includes('campus'));
});

test('社區立體畫面畫失敗：同一格改用舊畫法', () => {
  const { explore, PGS, log, elements } = openExplore();
  const canvas = elements['explore-canvas'];
  canvas.clientWidth = 566;
  const state = { ready: false, failed: false };
  let drew = 0;
  PGS.ExploreArt = {};
  PGS.SpriteBake = {};
  PGS.ExploreTown = { load: () => state, draw: () => { drew++; throw new Error('boom'); } };
  explore.open();
  state.ready = true;
  log.length = 0;
  explore.renderMap();
  assert.equal(drew, 1);
  assert.equal(state.failed, true);
  assert.equal(canvas.width, 480);
  assert.ok(log.some((l) => l[0] === 'explore-canvas' && l[1] === 'drawImage'), '同一格改畫舊地圖');
  explore.renderMap();
  assert.equal(drew, 1);
});

// 一格 cellW×cellH 的假精靈圖：solid(x,y) 決定哪些點是身體
const sheetOf = (cellW, cellH, solid) => {
  const image = new ImageData(cellW, cellH);
  for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) if (solid(x, y)) image.data[(y * cellW + x) * 4 + 3] = 255;
  return { canvas: { width: cellW, height: cellH, getContext: () => ({ getImageData: () => image }) }, cellW, cellH };
};

test('輪廓線沿整個人形一圈，貼著格子邊的地方也不會被切掉', () => {
  const { PGS, log } = load(['sprite-bake.js', 'explore-art.js']);
  const sheet = sheetOf(8, 10, () => true);
  const edge = PGS.ExploreArt.edgeOf(sheet);
  assert.equal(edge.cellW, sheet.cellW + edge.pad * 2);
  const out = log.filter((l) => l[1] === 'putImageData').pop()[2][0];
  const at = (x, y) => Array.from(out.data.slice((y * out.width + x) * 4, (y * out.width + x) * 4 + 4));
  for (let y = edge.pad; y < edge.pad + sheet.cellH; y++) {
    assert.equal(at(edge.pad - 1, y)[3], 255, '左邊外圈');
    assert.equal(at(edge.pad + sheet.cellW, y)[3], 255, '右邊外圈');
  }
  assert.ok(at(edge.pad, edge.pad)[0] > at(edge.pad - 1, edge.pad)[0], '內圈亮、外圈深');
  assert.equal(sheet.mask.length, 80);
});

test('描邊開關：擋得夠多才開，幾乎沒擋住要持續一段時間才關', () => {
  const { PGS } = load(['sprite-bake.js', 'explore-art.js']);
  const { rimFor, RIM, covered } = PGS.ExploreArt;
  const memory = {};
  assert.equal(rimFor(memory, RIM.on - 0.01, 0), false, '只擋到一點點不描');
  assert.equal(rimFor(memory, RIM.on, 100), true);
  assert.equal(rimFor(memory, RIM.off + 0.01, 100 + RIM.hold * 3), true, '還有擋住就留著');
  assert.equal(rimFor(memory, 0, 100 + RIM.hold * 3 + 10), true, '剛走出來先不關');
  assert.equal(rimFor(memory, 0, 100 + RIM.hold * 4 + 20), false);
  const sheet = sheetOf(4, 4, () => true);
  PGS.ExploreArt.edgeOf(sheet);
  const front = [{ s: { x: 0, y: 2, w: 4, h: 2, mask: new Uint8Array(8).fill(1) } }];
  assert.equal(covered({ sheet, front, x: 0, y: 0, sx: 0, sy: 0 }), 0.5, '下半身被擋');
});

test('被擋住時整張輪廓蓋上去，不照擋住的範圍切', () => {
  const { PGS, log } = load(['sprite-bake.js', 'explore-art.js']);
  const sheet = { ...sheetOf(8, 10, () => true), anchorX: 4, anchorY: 9, dirs: [2], ghost: { id: 'ghost' } };
  sheet.edge = PGS.ExploreArt.edgeOf(sheet);
  sheet.edge.canvas.id = 'edge';
  const wall = { x: 0, y: 36, w: 40, h: 8, mask: new Uint8Array(320).fill(1), canvas: { id: 'wall' }, base: () => 999 };
  const scene = { w: 100, h: 100, canvas: { width: 100, height: 100 }, sprites: [wall] };
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const hero = { x: 10, y: 20, sheet, dir: 2, frame: 0, lift: 0 };
  log.length = 0;
  PGS.ExploreArt.draw(ctx, 100, 100, scene, { x: 25, y: 25, zoom: 1 }, [], hero).hero();
  const outline = log.filter((l) => l[1] === 'drawImage' && l[2][0].id === 'edge');
  assert.equal(outline.length, 1);
  assert.deepEqual(outline[0][2].slice(3, 5), [sheet.edge.cellW, sheet.edge.cellH], '整格輪廓一次畫完');
});

test('分批準備：叫它停就一步也不做，可以做時 wake 立刻接著做', async () => {
  const { PGS } = load(['sprite-bake.js', 'explore-art.js']);
  let allowed = false, steps = 0, settled = 0;
  const state = PGS.ExploreArt.createLoader(function* () { steps++; yield; steps++; return 'scene'; },
    () => (allowed ? { budget: 5, gap: 0 } : null), () => settled++);
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(steps, 0);
  allowed = true;
  state.wake();
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(state.done, true);
  assert.equal(state.scene, 'scene');
  assert.equal(settled, 1);
});

test('首頁閒置才準備；戰鬥中、佈置中停；探索開著時先做正在看的那張', () => {
  const { explore } = openExplore();
  const game = explore.game;
  let stage = true;
  game.renderer = { stageReady: () => stage };
  game.stateName = 'menu';
  assert.ok(explore._artPace('community').budget <= 12, '停在首頁每批要小');
  for (const name of ['playing', 'paused', 'levelup', 'rune_pick', 'stageclear']) {
    game.stateName = name;
    assert.equal(explore._artPace('community'), null, name);
  }
  game.stateName = 'menu';
  explore.ui.preparing = true;
  assert.equal(explore._artPace('community'), null, '按了開始、正在佈置');
  explore.ui.preparing = false;
  stage = false;
  assert.equal(explore._artPace('community'), null, '戰鬥畫面還沒好');
  stage = true;
  explore.isOpen = true;
  explore.layer = 'campus';
  explore._campusState = {};
  assert.ok(explore._artPace('campus').budget >= 20);
  assert.equal(explore._artPace('community'), null);
});

test('立體圖還沒好：舊平面圖畫藍色角色；換成立體圖時淡入，減少動態時直接換', () => {
  for (const still of [false, true]) {
    const { explore, PGS, log, elements } = openExplore({ dpr: 2 });
    const state = { ready: false, failed: false };
    PGS.ExploreArt = { ART: 2, heroNow: (k, dir) => ({ canvas: { id: 'blue' }, cellW: 20, cellH: 30, anchorX: 10, anchorY: 28, dirs: [dir] }) };
    PGS.SpriteBake = {};
    PGS.ExploreCampus = { load: () => state, draw: (ctx, w, h, cam) => ({ x: cam.x, y: cam.y, hero: () => {} }) };
    elements['explore-canvas'].clientWidth = 566;
    explore._stillQuery = { matches: still };
    explore.open();
    explore.enterCampus();
    log.length = 0;
    explore.renderMap();
    assert.ok(log.some((l) => l[1] === 'drawImage' && l[2][0]?.id === 'blue'), '藍色角色');
    assert.equal(elements['explore-canvas'].width, 1132, '畫布大小和立體圖一樣');
    state.ready = true;
    log.length = 0;
    explore.renderMap();
    assert.equal(log.some((l) => l[0] === 'new' && l[1] === 'drawImage'), !still, '留舊畫面做淡入');
  }
});
