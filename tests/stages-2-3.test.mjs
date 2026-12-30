import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 第 2、3 關的 2.5D 畫法（2026-12-29）：模型齊不齊、地面高度與小物位置、各關分開烤與烤壞時的退路。
const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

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

function load() {
  const context = vm.createContext({ console: { log() {}, warn() {}, error() {} }, document: fakeDocument, performance: { now: () => 0 }, setTimeout: () => 1 });
  context.window = context;
  for (const file of ['sprite-bake.js', 'sprite-models.js', 'sprite-models-night.js', 'field-ground.js', 'field-night.js', 'gear.js', 'sprite-view.js', 'renderer.js']) {
    vm.runInContext(read(file), context, { filename: file });
  }
  return context.PGS;
}

const PGS = load();
const { STAGE_SETS, SHARED_FIRST, SHARED_LATER, POOL_MAX, MeadowView } = PGS.SpriteView;
const NIGHT = ['ruins', 'temple'];

test('第 2、3 關：出場的角色、障礙物、小物、頭目都有立體模型和精靈池容量', () => {
  for (const id of NIGHT) {
    const set = STAGE_SETS[id];
    for (const type of [...SHARED_FIRST, ...SHARED_LATER, set.boss]) {
      assert.equal(PGS.SpriteModels[type]?.frames, 5, `${id} ${type}`);
      assert.ok(POOL_MAX[type] >= 1, `${type} 沒有容量`);
    }
    // 障礙物順序就是 game.js 給的 variant 0、1、2
    set.obstacles.forEach((type, variant) => assert.equal(PGS.SpriteModels[type]?.obstacle, variant, `${id} ${type}`));
    for (const type of set.decor) {
      assert.ok(PGS.SpriteModels[type]?.decor, `${id} ${type}`);
      assert.ok(POOL_MAX[type] >= 100, `${type} 容量太小`);
    }
    for (const type of [...set.obstacles, ...set.decor, set.boss]) {
      for (let f = 0; f < PGS.SpriteModels[type].frames; f++) assert.ok(PGS.SpriteModels[type].build(f).length > 2, `${type} 第 ${f} 格`);
    }
  }
});

test('石獅王、水圳巨龍：8 方向 × 5 格每一格都有畫東西', () => {
  for (const type of ['boss_ruins', 'boss_temple']) {
    const model = PGS.SpriteModels[type];
    const sheet = PGS.SpriteBake.bake(model, { k: model.size, margin: model.margin });
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 5; col++) {
        let painted = 0;
        for (let y = row * sheet.cellH; y < (row + 1) * sheet.cellH; y++) {
          for (let x = col * sheet.cellW; x < (col + 1) * sheet.cellW; x++) painted += sheet.canvas.pixels[(y * sheet.canvas.width + x) * 4 + 3] ? 1 : 0;
        }
        assert.ok(painted > 200, `${type} 第 ${row} 列第 ${col} 格只有 ${painted} 點`);
      }
    }
  }
});

test('第 2、3 關地面：40 單位重複、抬高只影響畫面（最低 -0.12）、開局站得住', () => {
  for (const id of NIGHT) {
    const field = PGS.FieldGround.STAGES[id].makeField();
    for (const [x, z] of [[1.3, 2.7], [-12.4, 19.9], [17, -33], [0.2, 8.75]]) {
      assert.ok(Math.abs(field.height(x, z) - field.height(x + 40, z - 80)) < 1e-9, `${id} (${x}, ${z}) 沒有重複`);
    }
    for (let i = 0; i < 4000; i++) {
      const x = ((i * 37) % 800) / 10 - 40 + 0.0625, z = ((i * 91) % 1600) / 10 - 80 + 0.0625;
      const lift = field.lift(x, z);
      assert.ok(lift >= -0.12 - 1e-6 && lift <= 0.2, `${id} lift ${lift}`);
    }
    assert.ok(field.height(0, 0) >= 0 && field.height(0, 0) <= 0.2, id);
    assert.equal(field.pondAt(0, 0), 9, '這兩關沒有第 1 關那種水窪');
  }
  const temple = PGS.FieldGround.STAGES.temple.makeField();
  assert.equal(temple.info(0, 8.75).kind, 'water');
  assert.equal(temple.info(0, 0).kind, 'slab');
  assert.ok(temple.height(0, 8.75) < -0.3);
});

test('第 3 關小物：睡蓮在水面、蘆葦在岸邊、石頭離水圳遠；第 2 關小物三種都有', () => {
  const temple = PGS.FieldGround.STAGES.temple;
  const field = temple.makeField();
  const list = temple.decorList(field);
  const kinds = (type) => list.filter((d) => d.type === type);
  assert.ok(kinds('lily_pad').length && kinds('reeds').length && kinds('glint_rock').length);
  for (const d of kinds('lily_pad')) assert.equal(field.info(d.x, d.z).kind, 'water', `睡蓮 (${d.x}, ${d.z})`);
  for (const d of kinds('reeds')) assert.notEqual(field.info(d.x, d.z).kind, 'water', `蘆葦 (${d.x}, ${d.z})`);
  for (const d of kinds('glint_rock')) assert.equal(field.info(d.x, d.z).kind, 'slab', `石頭 (${d.x}, ${d.z})`);
  const ruins = PGS.FieldGround.STAGES.ruins;
  const types = new Set(ruins.decorList(ruins.makeField()).map((d) => d.type));
  assert.deepEqual([...types].sort(), [...STAGE_SETS.ruins.decor].sort());
});

/* ---------- 各關分開烤（不需要顯示卡：烤圖工作換成空的） ---------- */
function bareView() {
  const view = Object.create(MeadowView.prototype);
  const queued = [];
  const original = view.modelTasks;
  view.modelTasks = function (owner, types, essential) {
    queued.push({ owner: owner.id || 'shared', types: [...types] });
    return original.call(this, owner, types, essential);
  };
  view.shared = { failed: false, sheets: {}, pending: [] };
  view.shared.pending = view.modelTasks(view.shared, SHARED_FIRST, true).concat(view.modelTasks(view.shared, SHARED_LATER, false));
  Object.assign(view, { records: {}, entries: [], sheets: {}, queue: [], timer: 0 });
  view.record = view.stage('meadow');
  return { view, queued };
}
const empty = function* () {};
const drain = (view) => { for (const task of view.queue) task.run = empty; view.pump(1e9); view.pump(1e9); };

test('每一關只排用得到的東西：第 3 關不會有障礙物，所以不烤；第 2 關三種各三個大小', () => {
  const { view, queued } = bareView();
  view.stage('ruins');
  view.stage('temple');
  const of = (id) => queued.filter((q) => q.owner === id).flatMap((q) => q.types);
  assert.deepEqual(of('ruins'), [...STAGE_SETS.ruins.obstacles, ...STAGE_SETS.ruins.decor, STAGE_SETS.ruins.boss]);
  assert.deepEqual(of('temple'), [...STAGE_SETS.temple.decor, STAGE_SETS.temple.boss]);
  // 地面 1 + 障礙物 3 種 × 3 個大小 + 小物 3 + 頭目 1
  assert.equal(view.records.ruins.pending.length, 1 + 9 + 3 + 1);
  assert.equal(view.records.temple.pending.length, 1 + 3 + 1);
  assert.equal(view.stage('ruins'), view.records.ruins, '再問一次拿到同一份');
});

test('換關烤到一半：先烤新的那關，各關的工作不混在一起；共用角色只烤一次', () => {
  const { view } = bareView();
  view.aim('ruins');
  assert.equal(view.queue[0].ground, true);
  assert.equal(view.queue[0].owner, view.records.ruins);
  view.aim('temple');
  assert.equal(view.queue[0].owner, view.records.temple);
  assert.ok(view.queue.every((t) => t.owner === view.shared || t.owner === view.records.temple), '佇列裡沒有別關的工作');
  drain(view);
  assert.equal(view.records.temple.ready, true);
  assert.equal(view.records.ruins.ready, false);
  assert.equal(view.shared.pending.length, 0);
  view.aim('ruins');
  assert.ok(view.queue.every((t) => t.owner === view.records.ruins), '共用角色烤好就不再排');
  drain(view);
  assert.equal(view.records.ruins.ready, true);
});

test('正在等某一關時改選別關：不插隊，等的那一關照樣烤完（不會停在「準備中」）', () => {
  const { view } = bareView();
  view.prepare('ruins');
  PGS.PixelRenderer.prototype.warmStage.call({ meadow: view }, 'temple');
  assert.equal(view.baking, view.records.ruins);
  drain(view);
  assert.equal(view.records.ruins.ready, true);
  PGS.PixelRenderer.prototype.warmStage.call({ meadow: view }, 'temple');
  assert.equal(view.baking, view.records.temple, '沒人在等就照常先烤新選的關');
});

test('某一關烤壞只有那一關退回平面畫法；共用角色烤壞三關都退回', () => {
  const boom = function* () { throw new Error('canvas 失敗'); };
  const { view } = bareView();
  view.stage('temple');
  view.aim('ruins');
  view.queue[0].run = boom;
  view.pump(1e9);
  assert.equal(view.records.ruins.failed, true);
  assert.equal(view.records.meadow.failed, false);
  assert.equal(view.records.temple.failed, false);

  const other = bareView().view;
  other.stage('temple');
  other.aim('ruins');
  other.queue.find((t) => t.owner === other.shared).run = boom;
  for (const t of other.queue) if (t.owner !== other.shared) t.run = empty;
  other.pump(1e9);
  assert.deepEqual(Object.values(other.records).map((r) => r.failed), [true, true, true]);
  assert.equal(other.stage('ruins').failed, true);
});
