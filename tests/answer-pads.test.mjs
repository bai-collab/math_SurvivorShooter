import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 答案踏板擺放（2026-12-28）：走向任何一個踏板，都不會先踩到別的踏板；踏板之間留有空隙。
const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
const sandbox = { console, localStorage: { getItem: () => null, setItem() {} } };
sandbox.window = sandbox;
sandbox.PGS = {};
vm.createContext(sandbox);
for (const name of ['math-quest.js', 'weapons.js', 'runes.js', 'sprite-view.js', 'renderer.js', 'game.js']) vm.runInContext(read(name), sandbox, { filename: name });
const { SurvivorGame } = sandbox.PGS;

const LIMIT = 108;
const WALKS = ['直線', '偏右10度', '偏左10度', '先斜後直', '先直後斜', '先橫後直', '先直後橫'];
// 中央、四邊（含貼著邊界）、四角
const SPOTS = [[0, 0], [103, 0], [-108, 20], [0, -108], [0, 101], [0, 103.5], [108, -108], [-106, -104], [100, 97], [-100, 97]];
// 半個視野寬度：桌機、平板、窄一點的直向平板、手機（第 1 關與第 2、3 關略有不同）
const VIEWS = [24.4, 18, 10, 8.2, 6.7, 6.23, 5.4];

function makeGame(x, z, halfWidth) {
  const game = Object.create(SurvivorGame.prototype);
  Object.assign(game, {
    player: { x, z, speed: 6, walkTimer: 0 }, terrainZones: [], keys: {}, mathBuffTimer: 0,
    joyVec: { x: 0, z: 0 }, gamepad: { moveX: 0, moveZ: 0 }, renderer: { camera: { right: halfWidth } },
  });
  return game;
}

// 每個可以走踏板作答的情況跑一次
function forEachLayout(run) {
  let count = 0;
  for (const halfWidth of VIEWS) {
    for (const [x, z] of SPOTS) {
      for (const choices of [['1', '2', '3', '4'], ['1', '2', '3']]) {
        const game = makeGame(x, z, halfWidth);
        if (halfWidth < 8 && !game.narrowPadsFit(choices.length)) continue;
        const pads = game.createAnswerPads(choices);
        if (!game.answerPadsUsable(pads)) continue; // 遊戲會改走暫停作答
        run(game, pads, `半視野 ${halfWidth}、玩家 (${x},${z})、${choices.length} 選項`);
        count++;
      }
    }
  }
  assert.ok(count > 60, `實際檢查的情況太少：${count}`);
}

// 用遊戲的 updatePlayer 一步一步走向 target，回傳途中先踩到的其他踏板編號（沒有就 null）
function firstWrongPad(game, start, pads, target, walk) {
  const player = game.player;
  Object.assign(player, { x: start.x, z: start.z });
  const bearing = Math.atan2(target.z - start.z, target.x - start.x);
  let off = walk === '偏右10度' ? Math.PI / 18 : walk === '偏左10度' ? -Math.PI / 18 : 0;
  let previous = Infinity;
  for (let step = 0; step < 300; step++) {
    const dx = target.x - player.x, dz = target.z - player.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= target.radius) return null;
    if (distance > previous) off = 0; // 走偏的直線過了最近點，改朝踏板走
    previous = distance;
    game.keys = {};
    game.joyVec = { x: 0, z: 0 };
    if (walk === '直線' || walk.startsWith('偏')) {
      const angle = off ? bearing + off : Math.atan2(dz, dx);
      game.joyVec = { x: Math.cos(angle), z: Math.sin(angle) };
    } else {
      const ax = Math.abs(dx), az = Math.abs(dz);
      let useX = ax > 0.06, useZ = az > 0.06;
      if (walk === '先直後斜' && Math.abs(ax - az) > 0.06) { useX = ax > az; useZ = az > ax; }
      else if (walk === '先橫後直' && useX) useZ = false;
      else if (walk === '先直後橫' && useZ) useX = false;
      game.keys = { a: useX && dx < 0, d: useX && dx > 0, w: useZ && dz < 0, s: useZ && dz > 0 };
    }
    game.updatePlayer(1 / 60);
    const hit = pads.find((pad) => pad !== target && Math.hypot(player.x - pad.x, player.z - pad.z) <= pad.radius);
    if (hit) return hit.index;
  }
  assert.fail(`走不到踏板 ${target.index}`);
}

test('答案踏板：直走、走偏 10 度、八方向鍵走向任一個，都不會先踩到別的踏板', () => {
  forEachLayout((game, pads, where) => {
    const start = { x: game.player.x, z: game.player.z };
    for (const target of pads) {
      for (const walk of WALKS) {
        assert.equal(firstWrongPad(game, start, pads, target, walk), null, `${where}：${walk}走向踏板 ${target.index} 先踩到別的`);
      }
    }
  });
});

test('答案踏板：邊緣至少隔 1.5、整個在場地內、最遠不超過 10、依選項順序一一對應', () => {
  forEachLayout((game, pads, where) => {
    pads.forEach((pad, i) => {
      assert.equal(pad.index, i);
      assert.equal(pad.label, String(i + 1));
      assert.ok(Math.abs(pad.x) + pad.radius <= LIMIT && Math.abs(pad.z) + pad.radius <= LIMIT, `${where}：踏板 ${i} 出場地`);
      const distance = Math.hypot(pad.x - game.player.x, pad.z - game.player.z);
      assert.ok(distance >= 6.9 && distance <= 10, `${where}：踏板 ${i} 距離 ${distance.toFixed(2)}`);
      for (const other of pads.slice(i + 1)) {
        const gap = Math.hypot(pad.x - other.x, pad.z - other.z) - pad.radius - other.radius;
        assert.ok(gap >= 1.5 - 1e-9, `${where}：踏板 ${i}、${other.index} 只隔 ${gap.toFixed(2)}`);
      }
    });
  });
});

test('答案踏板：畫面太窄、踏板拉不開時改走暫停作答', () => {
  const game = makeGame(0, 0, 5);
  assert.equal(game.narrowPadsFit(4), false);
  assert.equal(game.narrowPadsFit(3), true);
  assert.equal(makeGame(0, 0, 4).narrowPadsFit(3), false);
  assert.equal(makeGame(0, 0, 6.23).narrowPadsFit(4), true);
});

// 答錯一次後的情境：玩家從原位走到踏板 wrong 踩下去，剩下的踏板重新排到他周圍
function wrongOnce(game, pads, wrong) {
  game.answerPads = pads.map((pad) => ({ ...pad }));
  game.enemies = [];
  game.mathMode = 'world-question';
  firstWrongPad(game, { x: game.player.x, z: game.player.z }, game.answerPads, game.answerPads[wrong], '直線');
  game.answerPads[wrong].broken = true;
  const moved = game.relayoutAnswerPads();
  for (let i = 0; i < 40 && game.padMove; i++) game.updateMathWorldInteractions(1 / 60);
  assert.ok(!game.padMove, '踏板移動動畫沒有結束');
  return moved;
}

test('答案踏板：答錯一次後，剩下的踏板排到玩家周圍，走向任一個都不會先踩到另一個', () => {
  let cases = 0, kept = 0;
  forEachLayout((game, pads, where) => {
    const origin = { x: game.player.x, z: game.player.z };
    for (const wrong of pads.keys()) {
      Object.assign(game.player, origin);
      const moved = wrongOnce(game, pads, wrong);
      cases++;
      if (!moved) { kept++; continue; }
      const start = { x: game.player.x, z: game.player.z };
      const left = game.answerPads.filter((pad) => !pad.broken);
      assert.equal(left.length, pads.length - 1);
      for (const target of left) {
        assert.equal(target.label, String(target.index + 1));
        assert.equal(game.answerPads[target.index], target);
        const distance = Math.hypot(target.x - start.x, target.z - start.z);
        assert.ok(distance >= 6.9 && distance <= 10, `${where}：重排後踏板 ${target.index} 距離 ${distance.toFixed(2)}`);
        for (const walk of WALKS) {
          assert.equal(firstWrongPad(game, start, left, target, walk), null, `${where}、先踩錯 ${wrong}：${walk}走向 ${target.index} 先踩到別的`);
        }
      }
    }
  });
  assert.equal(kept, 0, `放不下而留在原位：${kept}/${cases}`);
});

test('答案踏板：重排途中往場地邊緣走，踏板跟不上而跑出畫面時，再排一次或改暫停作答', () => {
  let held = 0, fixed = 0;
  for (const halfWidth of [10, 8.2, 6.23, 5.4]) {
    for (const side of [1, -1]) {
      for (const startX of [97, 99, 101, 102]) {
        for (const wrong of [0, 1, 2, 3]) {
          const game = makeGame(side * startX, 0, halfWidth);
          let paused = 0;
          // 畫面跟著主角：整個踏板圓台要在畫面左右範圍內
          const inView = (pads) => pads.every((pad) => pad.broken || Math.abs(pad.x - game.player.x) + pad.visualSize / 2 <= halfWidth);
          game.renderer.answerPadsFitView = inView;
          game.ui = { showMathQuestion() {}, showMathHint() {} };
          const pads = game.createAnswerPads(['1', '2', '3', '4']);
          if (!game.answerPadsUsable(pads)) continue;
          Object.assign(game, { answerPads: pads, enemies: [], mathMode: 'world-question', mathCurrent: { question: {}, wrongChoices: [] } });
          const relayout = game.relayoutAnswerPads;
          let relayouts = 0;
          game.relayoutAnswerPads = function (retried) { relayouts++; return relayout.call(this, retried); };
          pads[wrong].broken = true;
          if (!game.relayoutAnswerPads()) continue;
          for (let i = 0; i < 90 && game.padMove; i++) {
            game.player.x = Math.max(-LIMIT, Math.min(LIMIT, game.player.x + side * 0.18));
            game.updateMathWorldInteractions(1 / 60);
          }
          held++;
          if (game.mathMode === 'paused-question') paused++;
          if (paused || relayouts > 1) fixed++;
          assert.ok(paused || inView(game.answerPads), `半視野 ${halfWidth}、從 ${side * startX} 往外走：踏板跑出畫面`);
        }
      }
    }
  }
  assert.ok(held > 60 && fixed > 0, `情境沒擺對：${held} 種、觸發 ${fixed} 種`);
});

test('答案踏板：答錯後才重排，移動途中碰到不算作答，移完才算', () => {
  const game = makeGame(0, 0, 24.4);
  const answered = [];
  Object.assign(game, {
    enemies: [], mathMode: 'world-question', mathRun: { topics: { t: { attempts: 0 } } }, mathCombo: 0,
    save: { mathStats: { byTopic: {} } }, audio: {}, ui: { showMathHint() {}, updateMathGrowth() {} },
    mathCurrent: { question: { topic: 't', choices: ['1', '2', '3', '4'], answerIndex: 2 }, attempts: 0, wrongChoices: [] },
  });
  game.answerPads = game.createAnswerPads(['1', '2', '3', '4']);
  Object.assign(game.player, { x: game.answerPads[0].x, z: game.answerPads[0].z });
  const before = game.answerPads.map((pad) => [pad.x, pad.z]);
  game.answerMathChoice(0);
  assert.equal(game.answerPads[0].broken, true);
  assert.ok(game.padMove, '答錯後應該開始移動踏板');
  assert.deepEqual(game.answerPads.map((pad) => [pad.x, pad.z]), before, '動畫開始那一刻還在原位');
  const answerMathChoice = game.answerMathChoice;
  game.answerMathChoice = (index) => answered.push(index);
  const stood = { x: game.player.x, z: game.player.z };
  Object.assign(game.player, { x: game.answerPads[1].x, z: game.answerPads[1].z });
  game.updateMathWorldInteractions(0);
  assert.deepEqual(answered, [], '移動途中碰到不能算作答');
  Object.assign(game.player, stood);
  for (let i = 0; i < 40 && game.padMove; i++) game.updateMathWorldInteractions(1 / 60);
  Object.assign(game.player, { x: game.answerPads[1].x, z: game.answerPads[1].z });
  game.updateMathWorldInteractions(1 / 60);
  assert.deepEqual(answered, [1]);
  game.answerMathChoice = answerMathChoice;
});

test('答案踏板：障礙物挪到圖不蓋住踏板的位置，碰撞大小不變', () => {
  // 三種障礙物圖（最大尺寸）的格子大小與腳下位置，量自 sprite-bake 的烘圖結果
  const sheets = {};
  [[44, 49, 22, 37], [46, 56, 22, 47], [48, 54, 24, 47]].forEach(([cellW, cellH, anchorX, anchorY], variant) => {
    for (let size = 0; size < 3; size++) sheets[`obstacle-${variant}-${size}`] = { sheet: { cellW, cellH, anchorX, anchorY } };
  });
  const cover = sandbox.PGS.PixelRenderer.prototype.obstacleCoverRatio;
  for (const hd of [true, false]) {
    for (const halfWidth of [24.4, 6.23]) {
      for (let variant = 0; variant < 3; variant++) {
        const game = makeGame(0, 0, halfWidth);
        game.renderer = { camera: { right: halfWidth }, hd, meadow: { sheets, has: (key) => !!sheets[key], lift: () => 0 }, obstacleCoverRatio: cover };
        const pads = game.createAnswerPads(['1', '2', '3', '4']);
        // 每個踏板正下方各放一個：腳下不碰踏板，但圖往上長會蓋住
        game.terrainZones = pads.map((pad) => ({ kind: 'obstacle', variant, radius: 2.2, x: pad.x, z: pad.z + 2.2 + pad.clearance }));
        assert.ok(game.renderer.obstacleCoverRatio(game.terrainZones[0], game.terrainZones[0].x, game.terrainZones[0].z, pads[0]) > 0.3, '情境沒擺對：原本就沒蓋到');
        game.clearObstaclesAroundPads(pads);
        for (const zone of game.terrainZones) {
          assert.equal(zone.radius, 2.2);
          for (const pad of pads) {
            assert.ok(Math.hypot(zone.x - pad.x, zone.z - pad.z) >= zone.radius + pad.clearance - 1e-6, '障礙物還擋著踏板');
            assert.ok(game.renderer.obstacleCoverRatio(zone, zone.x, zone.z, pad) <= 0.2, `踏板 ${pad.index} 仍被圖蓋住（hd=${hd}、障礙物 ${variant}）`);
          }
        }
      }
    }
  }
});

// 答錯兩次引爆（2026-12-28）
function blastGame({ pause = false, hp = 100, maxHp = 115, kind = 'normal' } = {}) {
  const log = { numbers: [], explanations: [], explosions: 0 };
  const game = makeGame(0, 0, 24.4);
  Object.assign(game, {
    enemies: [{ x: 1, z: 1, hp: 30 }], effects: [], pickups: [], stateName: 'playing', mathMode: pause ? 'paused-question' : 'world-question',
    mathRun: { topics: { t: { attempts: 0 } }, mistakes: [], firstTryCorrect: 0 }, mathCombo: 0,
    save: { mathStats: { questions: 0, firstTryCorrect: 0, byTopic: {} } },
    renderer: { camera: { right: 24.4 }, spawnDamageNumber: (x, z, value, style) => log.numbers.push([value, style]) },
    audio: { playExplosion: () => log.explosions++ },
    ui: { showMathHint() {}, updateMathGrowth() {}, showMathExplanation: (q, reason, note) => log.explanations.push([reason, note]) },
    mathCurrent: { question: { topic: 't', choices: ['1', '2', '3', '4'], answerIndex: 2 }, kind, attempts: 0, wrongChoices: [], timeLeft: 15 },
  });
  Object.assign(game.player, { hp, maxHp, invuln: 5, def: 50, dr: -80 });
  game.answerPads = pause ? [] : game.createAnswerPads(['1', '2', '3', '4']);
  return { game, log };
}

test('答錯兩次引爆：第一次不扣，第二次扣最大血量 20%，無敵時間與護甲不影響，只扣一次', () => {
  for (const pause of [false, true]) {
    for (const kind of ['normal', 'boss']) {
      const { game, log } = blastGame({ pause, kind });
      game.answerMathChoice(0);
      assert.equal(game.player.hp, 100);
      assert.equal(game.mathMode, pause ? 'paused-question' : 'world-question');
      const second = pause ? null : { ...game.answerPads[1] };
      game.answerMathChoice(1);
      assert.equal(game.player.hp, 77); // 115 的 20% 是 23
      assert.equal(game.mathMode, 'blast');
      assert.equal(game.mathBlast.damage, 23); // 扣血大字照這個數字畫
      // 畫面拿到的資料要帶著爆炸，不然爆炸圖畫不出來
      const view = game.getRenderState();
      assert.equal(view.mathMode, 'blast');
      assert.equal(view.mathBlast, game.mathBlast);
      assert.deepEqual(log.numbers, []);
      assert.equal(log.explosions, 1);
      assert.equal(log.explanations.length, 0, '爆炸看完才出解說');
      assert.ok(game.effects.length > 0);
      // 爆在第二次踩錯的踏板；暫停作答爆在玩家腳下
      const at = second || game.player;
      assert.ok(game.effects.every((fx) => Math.hypot(fx.x - at.x, fx.z - at.z) < 2));
      // 爆炸期間不能再作答、不能再扣
      game.answerMathChoice(3);
      game.failMathQuestion('wrong');
      assert.equal(game.player.hp, 77);
      assert.equal(game.continueAfterExplanation(), false);
      const steps = Math.round(game.mathBlast.duration / 0.05);
      assert.ok(steps <= 18, '爆炸最多停 0.9 秒');
      for (let i = 0; i < steps - 1; i++) game.updateMathBlast(0.05);
      assert.equal(game.mathMode, 'blast');
      game.updateMathBlast(0.05);
      assert.equal(game.mathMode, 'feedback');
      assert.equal(game.mathFeedbackTimer, 0.6);
      assert.equal(log.explanations[0][1], pause ? '答錯兩次，引爆了，扣了 23 點血。' : '答錯兩次，踏板爆炸，扣了 23 點血。');
      assert.deepEqual(game.enemies, [{ x: 1, z: 1, hp: 30 }], '怪不受傷、不被推');
      assert.equal(game.pickups.length, 0, '不掉寶');
      assert.equal(game.save.mathStats.questions, 1);
      assert.equal(game.save.mathStats.byTopic.t.attempts, 2);
      assert.equal(game.save.mathStats.byTopic.t.questions, 1);
    }
  }
});

test('答錯兩次引爆：最少留 1 點血；時間到不扣血也不寫原因', () => {
  for (const [hp, left] of [[10, 1], [1, 1], [0.4, 0.4], [12.37, 1]]) {
    const { game, log } = blastGame({ hp });
    let framed = 0;
    game.ui.markHpHit = () => framed++;
    game.answerMathChoice(0);
    game.answerMathChoice(1);
    game.updateMathBlast(1);
    assert.equal(game.player.hp, left);
    assert.equal(game.stateName, 'playing');
    assert.equal(framed, hp > 1 ? 1 : 0, '沒扣到血就不框血條');
    if (hp <= 1) assert.ok(log.explanations[0][1].includes('沒有再扣'));
    // 有小數時，寫出來的數字等於血條前後差
    else assert.ok(log.explanations[0][1].includes(`扣了 ${Math.ceil(hp) - 1} 點血`));
  }
  const { game, log } = blastGame();
  game.answerMathChoice(0);
  game.failMathQuestion('time');
  assert.equal(game.mathMode, 'feedback');
  assert.equal(game.player.hp, 100);
  assert.equal(game.effects.length, 0);
  assert.deepEqual(log.explanations, [['time', undefined]]);
});

test('答錯兩次引爆：存檔與答題統計和「時間到」那種失敗一樣，引爆不多記任何東西', () => {
  const run = (second) => {
    const { game } = blastGame();
    game.answerMathChoice(0);
    second(game);
    if (game.mathMode === 'blast') game.updateMathBlast(1);
    assert.equal(game.mathMode, 'feedback');
    const save = JSON.parse(JSON.stringify(game.save));
    delete save.mathStats.byTopic.t.lastAnsweredAt;
    const mathRun = JSON.parse(JSON.stringify(game.mathRun));
    for (const m of mathRun.mistakes) delete m.reason;
    return { save, mathRun };
  };
  assert.deepEqual(run((g) => g.answerMathChoice(1)), run((g) => { g.mathCurrent.attempts++; g.mathRun.topics.t.attempts++; g.save.mathStats.byTopic.t.attempts++; g.failMathQuestion('time'); }));
});

test('答錯兩次引爆：減少動態也畫同一張、同樣大小的完整爆炸圖，停滿整段', () => {
  const { PixelRenderer, RendererBlast } = sandbox.PGS;
  const draw = (reduced, elapsed) => {
    const part = () => ({ visible: false, material: { map: null, color: { setHex() {} } }, position: { set() {} } });
    const fake = { hd: false, playerMesh: {}, blastPainted: null, blast: { frames: { grow1: 'grow1', grow2: 'grow2', full: 'full', burst1: 'burst1', burst2: 'burst2' }, fire: part(), pieces: part(), number: part() } };
    const blast = { duration: 0.9, timer: 0.9 - elapsed, reduced, x: 0, z: 0, padIndex: 1, damage: 0 };
    PixelRenderer.prototype.updateBlast.call(fake, { mathMode: 'blast', mathBlast: blast, player: { x: 0, z: 0 } });
    assert.ok(fake.blast.fire.visible && fake.blast.pieces.visible);
    assert.equal(fake.blast.fire.scale, undefined, '大小固定在建立時，不在播放時改');
    return fake.blast.fire.material.map;
  };
  for (let t = 0; t < 0.9; t += 0.02) assert.equal(draw(true, t), 'full');
  const normal = new Set();
  for (let t = 0; t < 0.9; t += 0.02) normal.add(draw(false, t));
  assert.deepEqual([...normal], ['grow1', 'grow2', 'full', 'burst1', 'burst2']);
  assert.ok(RendererBlast.BLAST_UNITS >= 5);
});

test('答錯兩次引爆只在戰鬥題：探索地圖的題目不呼叫戰鬥的答錯流程', () => {
  for (const name of ['explore.js', 'explore-quest.js']) assert.doesNotMatch(read(name), /failMathQuestion|startWrongBlast|player\.hp/);
});
