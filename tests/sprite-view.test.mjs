import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 第 1 關 2.5D 畫法（2026-12-28）：方向判斷、精靈圖格數、地面高度、看得到的範圍。
const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

// 烤圖只用到 createImageData / putImageData
const fakeDocument = {
  createElement() {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (image) => { canvas.pixels = image.data; },
      }),
    };
    return canvas;
  },
};

function load(...files) {
  const context = vm.createContext({ console, document: fakeDocument });
  context.window = context;
  for (const file of files) vm.runInContext(read(file), context, { filename: file });
  return context.PGS;
}

const PGS = load('sprite-bake.js', 'sprite-models.js', 'field-ground.js', 'sprite-view.js');
const { dir8, walkFrame, obstacleSize, viewFor, snapView, ESSENTIAL, LATER, POOL_MAX, TPU } = PGS.SpriteView;

const STAGE_ONE_CHARACTERS = ['player', 'dagger', 'blade', 'spear', 'archer', 'slinger', 'mage_fire', 'mage_ice', 'mage_thunder', 'elite', 'boss_meadow'];

test('8 方向：往哪走就朝哪一格（0 右、2 正面、4 左、6 背面）', () => {
  const expected = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  expected.forEach(([x, z], dir) => assert.equal(dir8(x * 3, z * 3, undefined), dir, `(${x}, ${z})`));
});

test('8 方向：站住維持最後方向；交界附近不來回跳', () => {
  assert.equal(dir8(0, 0, 5), 5);
  assert.equal(dir8(0.01, 0.01, 3), 3);
  assert.equal(dir8(NaN, 0, 2), 2);
  const at = (deg, prev) => dir8(Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), prev);
  assert.equal(at(24, 0), 0, '超過中線一點點還是維持原方向');
  assert.equal(at(21, 1), 1);
  assert.equal(at(35, 0), 1, '明顯轉向就換');
  assert.equal(at(-170, 4), 4);
  assert.equal(at(178, 4), 4, '跨過正左方不跳掉');
});

test('走路格：站著是第 0 格，走路在 1～4 循環', () => {
  assert.equal(walkFrame(false, 3.2), 0);
  assert.deepEqual([0, 1, 2, 3, 4].map((p) => walkFrame(true, p + 0.5)), [1, 2, 3, 4, 1]);
});

test('第 1 關出場的角色都有立體模型、5 格動作，而且精靈池容量不小於原本的上限', () => {
  const renderer = read('renderer.js');
  for (const type of STAGE_ONE_CHARACTERS) {
    const model = PGS.SpriteModels[type];
    assert.ok(model, type);
    assert.equal(model.frames, 5, type);
    assert.ok([...ESSENTIAL, ...LATER].includes(type), type);
    for (let f = 0; f < 5; f++) assert.ok(model.build(f).length > 5, `${type} 第 ${f} 格`);
    if (type === 'player') continue;
    const old = new RegExp(`${type}: createPool\\(this\\.scene, textures\\.${type}, (\\d+)`).exec(renderer);
    assert.ok(old, `renderer.js 找不到 ${type}`);
    assert.ok(POOL_MAX[type] >= Number(old[1]), `${type} 容量 ${POOL_MAX[type]} < ${old[1]}`);
  }
});

test('精靈圖格數：欄＝動作格、列＝8 方向；影子圖同樣排法', () => {
  for (const type of ['player', 'dagger']) {
    const model = PGS.SpriteModels[type];
    const sheet = PGS.SpriteBake.bake(model, { k: model.size });
    assert.equal(sheet.canvas.width, sheet.cellW * 5);
    assert.equal(sheet.canvas.height, sheet.cellH * 8);
    assert.equal(sheet.shadow.canvas.width, sheet.shadow.cellW * 5);
    assert.equal(sheet.shadow.canvas.height, sheet.shadow.cellH * 8);
    // 每一格都真的畫了東西
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 5; col++) {
        let painted = 0;
        for (let y = row * sheet.cellH; y < (row + 1) * sheet.cellH; y++) {
          for (let x = col * sheet.cellW; x < (col + 1) * sheet.cellW; x++) painted += sheet.canvas.pixels[(y * sheet.canvas.width + x) * 4 + 3] ? 1 : 0;
        }
        assert.ok(painted > 60, `${type} 第 ${row} 列第 ${col} 格只有 ${painted} 點`);
      }
    }
  }
});

test('障礙物畫面大小分三級，跟著碰撞半徑（1.55～2.2）', () => {
  assert.deepEqual([1.55, 1.7, 1.8, 1.95, 2.0, 2.2].map(obstacleSize), [0, 0, 1, 1, 2, 2]);
});

test('地面高度：40 單位重複、田埂凸起、水田與水窪凹下、開局站在平地', () => {
  const field = PGS.FieldGround.makeField(null);
  assert.ok(field.height(3.2, 7) > 0.5, '橫向田埂在 z=7');
  assert.ok(field.height(-5, 8) > 0.5, '直向田埂');
  assert.equal(field.info(0, 0).kind, 'grass');
  assert.ok(Math.abs(field.height(0, 0)) < 0.16);
  for (const [x, z] of [[1.3, 2.7], [-12.4, 19.9], [17, -33]]) {
    assert.ok(Math.abs(field.height(x, z) - field.height(x + 40, z - 80)) < 1e-9, `(${x}, ${z}) 沒有重複`);
  }
  const pond = PGS.FieldGround.makeField();
  const { x, z } = PGS.FieldGround.POND;
  assert.equal(pond.info(x, z).kind, 'water');
  assert.ok(pond.height(x, z) < -0.3);
});

test('抬高只影響畫面：最低不沉超過 0.12，和實際地形差在一格查表以內', () => {
  const field = PGS.FieldGround.makeField();
  let paddies = 0;
  for (let i = 0; i < 4000; i++) {
    const x = ((i * 37) % 800) / 10 - 40 + 0.0625, z = ((i * 91) % 1600) / 10 - 80 + 0.0625;
    const lift = field.lift(x, z);
    assert.ok(lift >= -0.12 - 1e-6 && lift <= 0.66, `lift ${lift}`);
    assert.equal(field.lift(x, z), lift);
    const centre = field.height((Math.floor(x * 8) + 0.5) / 8, (Math.floor(z * 8) + 0.5) / 8);
    assert.ok(Math.abs(lift - Math.max(-0.12, centre)) < 1e-6);
    if (field.info(x, z).kind === 'paddy') paddies++;
  }
  assert.ok(paddies > 400, '水田分布');
});

test('花草只長在該長的地方：稻株在水田裡、其他避開水田和田埂', () => {
  const field = PGS.FieldGround.makeField();
  const list = PGS.FieldGround.decorList(field);
  assert.ok(list.filter((d) => d.type === 'rice').length > 40);
  for (const d of list) {
    if (d.type === 'rice') assert.ok(field.ridgeDist(d.x, d.z) > 0.7);
    else assert.ok(!field.paddy(d.x, d.z) && field.ridgeDist(d.x, d.z) >= 0.9);
  }
});

test('看得到的範圍：放大整數倍，電腦 1366×768 和原本（48×27 單位）幾乎相同', () => {
  const pc = viewFor(1366, 768, 1);
  assert.equal(pc.scale, 2);
  assert.ok(Math.abs(pc.halfY * 2 - 27) < 1 && Math.abs(pc.halfX * 2 - 48) < 1);
  for (const [w, h, dpr] of [[1366, 768, 1.25], [1024, 768, 1], [375, 812, 3], [812, 375, 3], [412, 915, 2.625]]) {
    const v = viewFor(w, h, dpr);
    assert.ok(Number.isInteger(v.scale) && v.scale >= 1);
    assert.ok(Math.abs(v.halfX / v.halfY - w / h) < 0.01, `${w}x${h} 比例`);
    assert.ok(v.lowW * v.scale >= v.canvasW && v.lowH * v.scale >= v.canvasH, '小畫面蓋滿螢幕');
    assert.ok(v.halfY * 2 > 27 * 0.8 && v.halfY * 2 < 27 * 1.2, `${w}x${h}@${dpr} 高 ${v.halfY * 2}`);
    // 畫布倍率約最多 2（高密度手機不會多畫），而且一個像素方塊是整數個裝置像素
    assert.ok(v.ratio <= Math.min(dpr, 2.25) + 1e-9, `${w}x${h}@${dpr} 畫布倍率 ${v.ratio}`);
    const devicePixels = (v.scale * dpr) / v.ratio;
    assert.ok(Math.abs(devicePixels - Math.round(devicePixels)) < 1e-9, `${w}x${h} 方塊 ${devicePixels}`);
  }
});

test('鏡頭對齊整數像素，和角色位置差不到一點', () => {
  const view = viewFor(1366, 768, 1);
  for (const [px, pz] of [[0, 0], [12.3456, -7.891], [-108, 108]]) {
    const cam = snapView(px, pz, view);
    assert.ok(Number.isInteger(cam.offX) && Number.isInteger(cam.offY));
    assert.ok(Math.abs(cam.x - px) * TPU <= 0.5 + 1e-9);
    assert.ok(Math.abs(cam.z - pz) * TPU * 0.6 <= 0.5 + 1e-9);
  }
});

// 2026-12-29：第 2、3 關也改成立體畫法，原本「第 2、3 關不用等」不再成立，改成每一關各看自己的圖好了沒
test('每一關各自判斷要不要等：那一關的圖沒好才要等，烤壞了就不等', () => {
  const R = load('renderer.js').PixelRenderer.prototype;
  const records = { meadow: { ready: true, failed: false }, ruins: { ready: false, failed: false }, temple: { ready: false, failed: true } };
  const view = { meadow: { stage: (id) => records[id] } };
  assert.equal(R.stageReady.call(view, 'meadow'), true);
  assert.equal(R.stageReady.call(view, 'ruins'), false);
  assert.equal(R.stageReady.call(view, 'temple'), true, '準備失敗就照原本畫面開局');
  assert.equal(R.stageReady.call({ meadow: null }, 'ruins'), true);
});

/* ---------- 答案牌排版（2026-12-28 修正） ---------- */
function loadScript(name, extra = {}) {
  const context = vm.createContext({ console: { error() {}, log() {}, warn() {} }, ...extra });
  context.window = context;
  context.PGS = {};
  vm.runInContext(read(name), context, { filename: name });
  return context.PGS;
}

test('答案牌：不蓋任何踏板、彼此不重疊、離自己的踏板最近；踏板擠在一起也分得開', () => {
  const { placeAnswerPlates } = loadScript('renderer.js').RendererLabels;
  const bounds = { xL: -24, xR: 24, vMin: -10, vMax: 3 };
  const pad = (u, v) => ({ u, v, a: 1.175, b: 0.705 });
  const item = { w: 4.2, h: 1.22 };
  const scenes = [
    [pad(-4.5, -3), pad(-1.5, -4.2), pad(1.5, -4.4), pad(4.6, -3.2)],
    [pad(-4, -4), pad(-2.9, -4.3), pad(2, -4), pad(5, -3)],
    [pad(-4.25, -3.4), pad(4.25, -3.4), pad(-1.2, -5), pad(1.2, -5)],
    [pad(0, -9.5), pad(3, -9.5), pad(6, -9.5)],
  ];
  for (const pads of scenes) {
    const spots = placeAnswerPlates(pads.map(() => item), pads, bounds, []);
    spots.forEach((c, i) => {
      const gap = (p) => Math.hypot(Math.max(0, Math.abs(p.u - c.u) - item.w / 2), Math.max(0, Math.abs(p.v - c.v) - item.h / 2));
      pads.forEach((p, j) => {
        const du = Math.max(0, Math.abs(p.u - c.u) - item.w / 2) / p.a;
        const dv = Math.max(0, Math.abs(p.v - c.v) - item.h / 2) / p.b;
        assert.ok(du * du + dv * dv >= 1, `牌 ${i} 蓋到踏板 ${j} ${JSON.stringify(pads)}`);
        if (j !== i) assert.ok(gap(pads[i]) < gap(p), `牌 ${i} 離踏板 ${j} 比自己的近 ${JSON.stringify(pads)}`);
      });
      assert.ok(c.u - item.w / 2 >= bounds.xL - 1e-9 && c.u + item.w / 2 <= bounds.xR + 1e-9);
      assert.ok(c.v - item.h / 2 >= bounds.vMin - 1e-9 && c.v + item.h / 2 <= bounds.vMax + 1e-9);
      spots.slice(0, i).forEach((o, j) => assert.ok(Math.abs(o.u - c.u) >= item.w || Math.abs(o.v - c.v) >= item.h, `牌 ${i}、${j} 重疊`));
    });
  }
});

test('答案牌：上一幀的位置還合格就沿用，鏡頭移動時不跳來跳去', () => {
  const { placeAnswerPlates } = loadScript('renderer.js').RendererLabels;
  const bounds = { xL: -24, xR: 24, vMin: -10, vMax: 3 };
  const item = { w: 4.2, h: 1.22 };
  let prev = [];
  const seen = new Set();
  for (let step = 0; step < 40; step++) {
    const shift = step * 0.05;
    const pads = [[-4.5, -3], [-1.5, -4.2], [1.5, -4.4], [4.6, -3.2]].map(([u, v]) => ({ u: u - shift, v, a: 1.175, b: 0.705 }));
    prev = placeAnswerPlates(pads.map(() => item), pads, bounds, prev).map((s) => s.k);
    seen.add(prev.join(','));
  }
  assert.equal(seen.size, 1);
});

/* ---------- 場景準備失敗不卡住 ---------- */
function uiWithOverlay() {
  const hidden = { overlay: true, hud: true };
  const classes = (key) => ({ add: () => { hidden[key] = true; }, remove: () => { hidden[key] = false; } });
  const document = { getElementById: (id) => (id === 'preparing-overlay' ? { classList: classes('overlay') } : null) };
  const { GameUI } = loadScript('ui.js', { document });
  const ui = Object.assign(Object.create(GameUI.prototype), { els: { hud: { classList: classes('hud') } } });
  return { ui, hidden };
}

for (const [name, prepareStage] of [
  ['回報失敗', () => Promise.reject(new Error('烤圖失敗'))],
  ['直接丟錯', () => { throw new Error('烤圖失敗'); }],
]) {
  test(`場景準備${name}時：收起「準備中」、照樣開局一次，之後還能再按開始`, async () => {
    const { ui, hidden } = uiWithOverlay();
    let runs = 0;
    const game = { selectedStageId: 'meadow', selectedStarter: 'revolver', startRun: () => { runs++; }, renderer: { stageReady: () => false, prepareStage } };
    const first = ui.startWhenReady(game);
    assert.equal(hidden.overlay, false, '先顯示準備中');
    ui.startWhenReady(game);
    await first;
    assert.equal(hidden.overlay, true);
    assert.equal(hidden.hud, false);
    assert.equal(runs, 1);
    await ui.startWhenReady(game);
    assert.equal(runs, 2);
  });
}

test('立體場景套用到一半出錯：標記失敗，回到原本的平面畫法', () => {
  const { PixelRenderer } = loadScript('renderer.js');
  const calls = [];
  const fake = {
    meadow: { ready: true, failed: false }, theme: 'meadow',
    useView(on) { calls.push(on); if (on) throw new Error('GPU 資源不足'); },
  };
  PixelRenderer.prototype.applyView.call(fake);
  assert.deepEqual(calls, [true, false]);
  assert.equal(fake.meadow.failed, true);
});

test('烤圖丟錯時準備流程仍會結束（不會停在「準備中」）', () => {
  let resolved = false;
  const view = {
    queue: [{ essential: true, run: function* () { throw new Error('canvas 失敗'); } }],
    ready: false, failed: false, waiting: true, resolveDone: () => { resolved = true; },
  };
  const { SpriteView } = loadScript('sprite-view.js', { performance: { now: () => 0 } });
  SpriteView.MeadowView.prototype.pump.call(view, 100);
  assert.equal(view.failed, true);
  assert.equal(resolved, true);
});

test('答案牌：用遊戲實際擺出的踏板（含貼場邊）排版，牌子在安全範圍內、不重疊、不蓋踏板、離自己的踏板最近', () => {
  const storage = { getItem: () => null, setItem() {} };
  const context = vm.createContext({ console, localStorage: storage });
  context.window = context;
  context.PGS = {};
  for (const name of ['math-quest.js', 'weapons.js', 'runes.js', 'game.js', 'renderer.js']) {
    vm.runInContext(read(name), context, { filename: name });
  }
  const { SurvivorGame, RendererLabels: labels } = context.PGS;
  // [畫面寬, 高, 半個視野寬, 半個視野高]
  const views = [[1366, 768, 24.39, 13.71], [1093, 614, 20.3, 11.45], [1024, 768, 18.29, 13.71], [375, 812, 6.7, 14.5]];
  let checked = 0;
  for (const [pxW, pxH, halfW, halfH] of views) {
    const unit = (2 * halfH) / pxH;
    const safe = labels.answerLabelSafeRect(pxW, pxH);
    const bounds = { xL: -halfW + safe.left * unit, xR: halfW - (pxW - safe.right) * unit, vMin: halfH - safe.bottom * unit, vMax: halfH - safe.top * unit };
    for (const [px, pz] of [[0, 0], [40, -40], [99, 0], [-99, -99], [0, 99]]) {
      const game = Object.assign(Object.create(SurvivorGame.prototype), {
        player: { x: px, z: pz }, terrainZones: [], renderer: { camera: { right: halfW } },
      });
      if (halfW < 8 && !game.narrowPadsFit()) continue;
      const pads = game.createAnswerPads(['38 公分', '40 平方公分', '26 公分', '13 公分']);
      const onScreen = pads.map((pad) => ({ u: pad.x - px, v: -(pad.z - pz) * 0.6 + 0.028, a: pad.visualSize / 2, b: pad.visualSize * 0.3 }));
      if (onScreen.some((p) => p.v > bounds.vMax || p.v < bounds.vMin - 1)) continue; // 遊戲會改走暫停作答的情況
      const items = pads.map(() => ({ w: halfW < 8 ? 3.6 : 4.2, h: halfW < 8 ? 1.1 : 1.22 }));
      const spots = labels.placeAnswerPlates(items, onScreen, bounds, []);
      const where = `${pxW}x${pxH} 玩家 (${px},${pz})`;
      spots.forEach((c, i) => {
        const { w, h } = items[i];
        const gap = (p) => Math.hypot(Math.max(0, Math.abs(p.u - c.u) - w / 2), Math.max(0, Math.abs(p.v - c.v) - h / 2));
        assert.ok(c.u - w / 2 >= bounds.xL - 1e-9 && c.u + w / 2 <= bounds.xR + 1e-9 && c.v - h / 2 >= bounds.vMin - 1e-9 && c.v + h / 2 <= bounds.vMax + 1e-9, `${where}：牌 ${i} 出安全範圍`);
        onScreen.forEach((p, j) => {
          const du = Math.max(0, Math.abs(p.u - c.u) - w / 2) / p.a;
          const dv = Math.max(0, Math.abs(p.v - c.v) - h / 2) / p.b;
          assert.ok(du * du + dv * dv >= 1, `${where}：牌 ${i} 蓋到踏板 ${j}`);
          if (j !== i) assert.ok(gap(onScreen[i]) < gap(p), `${where}：牌 ${i} 離踏板 ${j} 比較近`);
        });
        spots.slice(0, i).forEach((o, j) => assert.ok(Math.abs(o.u - c.u) >= w || Math.abs(o.v - c.v) >= h, `${where}：牌 ${i}、${j} 重疊`));
        checked++;
      });
    }
  }
  assert.ok(checked >= 48, `實際檢查的牌子太少：${checked}`);
});
