import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 作答畫面（2026-12-29）：頭目題作答中頭目停手、提示進題目框、排不下改暫停作答、觸控不顯示按鍵編號
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const sandbox = { console, localStorage: { getItem: () => null, setItem() {} }, setTimeout: () => 1, clearTimeout() {} };
sandbox.window = sandbox;
sandbox.PGS = {};
vm.createContext(sandbox);
for (const name of ['math-quest.js', 'weapons.js', 'runes.js', 'sprite-view.js', 'renderer.js', 'ui.js', 'game.js']) vm.runInContext(read(`src/${name}`), sandbox, { filename: name });
const { SurvivorGame, GameUI } = sandbox.PGS;

const noop = () => {};

// 用真正的 update() 推進；和頭目、題目無關的系統換成空函式
function makeGame() {
  const shown = [];
  const hits = [];
  const game = Object.create(SurvivorGame.prototype);
  Object.assign(game, {
    save: {
      mathSettings: { band: 'middle', frequency: 'standard', pauseOnAnswer: false, pauseTouched: false },
      mathStats: { questions: 0, firstTryCorrect: 0, byTopic: {} },
    },
    stateName: 'playing', mathMode: 'none', mathCurrent: null, answerPads: [], padMove: null,
    mathRun: { questions: 0, firstTryCorrect: 0, topics: {}, mistakes: [] },
    mathHarvest: { active: false }, mathHarvestWave: { timer: 0 }, mathBuffTimer: 0, mathFeedbackTimer: 0, mathCombo: 0,
    elapsed: 300, keys: {}, joyVec: { x: 0, z: 0 },
    player: { x: 0, z: 0, hp: 100, maxHp: 100, speed: 6, invuln: 0, walkTimer: 0 },
    enemies: [], telegraphs: [], effects: [], vortexes: [], terrainZones: [], pickups: [],
    bossEncounterActive: true, bossSpawned: true, bossWarningActive: false, bossDefeated: false,
    gamepad: { update: noop, moveX: 0, moveZ: 0 },
    renderer: { camera: { right: 24 }, renderFrame: noop, addShake: noop },
    audio: { playCorrect: noop, playWrong: noop, playExplosion: noop, playLevelUp: noop },
    ui: {
      showMathQuestion: (question, paused) => shown.push(paused), showMathHint: noop, showMathToast: noop, showMathExplanation: noop,
      showMathFailure: noop, hideMathAction: noop, hideMathBanner: noop, updateMathTimer: noop, updateHud: noop,
      updateBossHud: noop, updateMathGrowth: noop,
    },
  });
  for (const name of ['getMathInputState', 'getRenderState', 'updateTerrains', 'updatePlayerStatuses', 'updatePlayer',
    'updateSpawner', 'updateWeapons', 'updateProjectiles', 'updateWaterPuddles', 'updateEnemyProjectiles', 'updatePickups', 'updateEffects']) game[name] = noop;
  game.applyDamageToPlayer = (damage) => hits.push(damage);
  const boss = {
    type: 'boss_ruins', isBoss: true, x: 7, z: 0, vx: 0, vz: 0, kx: 0, kz: 0, speed: 2, radius: 1.75, damage: 32, atkCd: 5, atkTimer: 0,
    hp: 1000, shielded: true, shieldTimer: 0, walkPhase: 3, hitFlash: 0, slowTimer: 0, freezeTimer: 0, poisonTimer: 0, burnTimer: 0, blindTimer: 0,
  };
  game.enemies.push(boss);
  game.bossEnemy = boss;
  game.boss = { enemy: boss, shielded: true, shieldTimer: 0 };
  return { game, boss, hits, shown };
}

const run = (game, seconds) => { for (let i = 0; i < Math.round(seconds * 30); i++) game.update(1 / 30); };
const bossCircles = (game) => game.telegraphs.filter((tg) => tg.fromBoss).length;
const answer = (game, correct) => {
  const { answerIndex, choices } = game.mathCurrent.question;
  const index = correct ? answerIndex : choices.findIndex((_, i) => i !== answerIndex && !game.mathCurrent.wrongChoices.includes(i));
  game.answerMathChoice(index);
};

test('頭目題作答中：頭目不走、不出手、不碰傷；出題時收掉它已放出的紅圈', () => {
  const { game, boss, hits } = makeGame();
  game.telegraphs = [{ x: 0, z: 0, radius: 3, timer: 1, damage: 32, fromBoss: true }, { x: 30, z: 30, radius: 2, timer: 9, damage: 5 }];
  game.startMathQuiz('boss');
  assert.deepEqual(game.telegraphs.map((tg) => !!tg.fromBoss), [false]);
  Object.assign(boss, { x: 0.5, z: 0 }); // 貼在玩家身上
  run(game, 12);
  assert.equal(game.mathMode, 'world-question');
  assert.deepEqual(hits, []);
  assert.deepEqual([boss.x, boss.z, bossCircles(game)], [0.5, 0, 0]);
});

test('頭目題答完：至少再隔 1 秒，先出紅圈才打得到', () => {
  const { game, boss, hits } = makeGame();
  game.startMathQuiz('boss');
  run(game, 3);
  answer(game, true);
  assert.equal(game.mathMode, 'none');
  run(game, 0.9);
  assert.equal(bossCircles(game), 0);
  run(game, 0.3);
  assert.ok(bossCircles(game) > 0, '頭目沒有恢復攻擊');
  assert.deepEqual(hits, []);
  run(game, 2.2);
  assert.ok(hits.length > 0, '紅圈結束後應該打到站著不動的玩家');
  assert.ok(boss.x < 7, '頭目應該恢復移動');
});

test('頭目原本的出手倒數在作答中不走', () => {
  const { game, boss } = makeGame();
  boss.atkTimer = 4;
  game.startMathQuiz('boss');
  run(game, 6);
  assert.equal(boss.atkTimer, 4);
});

test('答錯兩次、時間到、護盾恢復再出題：每次都停手，答完都恢復', () => {
  const { game, boss, hits, shown } = makeGame();
  game.startMathQuiz('boss');
  // 答錯一次、再錯一次 -> 引爆 -> 看解說 -> 再出一題
  answer(game, false);
  assert.equal(game.isBossHeld(), true);
  run(game, 2);
  answer(game, false);
  assert.equal(game.mathMode, 'blast');
  run(game, 4);
  assert.equal(game.mathMode, 'feedback');
  assert.equal(game.continueAfterExplanation(), true);
  assert.equal(game.isBossHeld(), true);
  // 時間到
  run(game, 16);
  assert.equal(game.mathMode, 'feedback');
  run(game, 4);
  assert.equal(game.continueAfterExplanation(), true);
  assert.deepEqual(hits, [], '頭目在題目期間打到玩家');
  answer(game, true);
  assert.equal(game.isBossHeld(), false);
  run(game, 4);
  assert.ok(hits.length > 0, '答完後頭目沒有恢復攻擊');
  // 護盾 12 秒後恢復，再出題
  const before = shown.length;
  run(game, 9);
  assert.equal(shown.length, before + 1);
  assert.equal(boss.shielded, true);
  assert.equal(game.isBossHeld(), true);
  assert.equal(bossCircles(game), 0);
  const count = hits.length;
  run(game, 8);
  assert.equal(hits.length, count);
});

test('非頭目題、重開一局：頭目行為不受影響', () => {
  const { game } = makeGame();
  game.mathCurrent = { kind: 'normal' };
  game.mathMode = 'world-question';
  assert.equal(game.isBossHeld(), false);
  game.mathCurrent = { kind: 'boss' };
  game.mathMode = 'none';
  assert.equal(game.isBossHeld(), false);
});

test('踏板重排真的放不下：改暫停作答，提示照樣顯示、已答錯的選項不能再按', () => {
  const { game, shown } = makeGame();
  const hints = [];
  game.ui.showMathHint = (hint, paused, index) => hints.push([hint, paused, index]);
  game.startMathQuiz('boss');
  game.answerPadLayout = () => null;
  game.searchPadLayout = () => null;
  answer(game, false);
  assert.equal(game.mathMode, 'paused-question');
  assert.equal(game.answerPads.length, 0);
  assert.equal(shown.at(-1), true);
  const wrong = game.mathCurrent.wrongChoices[0];
  assert.deepEqual(hints.at(-1).slice(1), [true, wrong]);

  // 踏板移到一半才改暫停作答：走同一條路，提示不能不見
  hints.length = 0;
  game.mathMode = 'world-question';
  game.switchToPausedQuestion();
  assert.equal(hints.length, 1);
  assert.ok(hints[0][0]);
  assert.deepEqual(hints[0].slice(1), [true, wrong]);
});

function element() {
  const classes = new Set(['hidden']);
  return {
    textContent: '',
    classList: {
      add: (name) => classes.add(name), remove: (name) => classes.delete(name), contains: (name) => classes.has(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    },
  };
}

function makeUI(mathMode) {
  const ui = Object.create(GameUI.prototype);
  ui.game = { mathMode };
  ui.els = {};
  for (const name of ['mathToast', 'mathQuizFeedback', 'mathQuizPrompt', 'mathQuizBanner', 'mathActionOverlay']) ui.els[name] = element();
  ui.updateMathTimer = noop;
  ui.hideMathAction = noop;
  return ui;
}

test('走踏板作答時提示寫在題目框，不另外浮出提示框；出題前剛跳出的提示一起搬進去', () => {
  const walking = makeUI('world-question');
  walking.showMathToast('護盾恢復了');
  assert.equal(walking.els.mathToast.classList.contains('hidden'), true);
  assert.equal(walking.els.mathQuizFeedback.textContent, '護盾恢復了');

  const before = makeUI('none');
  before.showMathToast('頭目出現了');
  assert.equal(before.els.mathToast.classList.contains('hidden'), false);
  before.showMathQuestion({ prompt: '1 + 1 = ?' }, false, 15, 'boss');
  assert.equal(before.els.mathToast.classList.contains('hidden'), true);
  assert.equal(before.els.mathQuizFeedback.textContent, '頭目出現了');
});

test('觸控（沒接手把）時，作答與探索題的選項不顯示按鍵編號', () => {
  const css = read('style.css').replace(/\r\n/g, '\n');
  const rule = css.match(/body\.touch-ui:not\(\.pad-ui\) \.for-keys,[^{]*\{\s*display: none;/);
  assert.ok(rule, '找不到觸控隱藏規則');
  for (const selector of ['.choice-key', '.math-answer-option .math-choice-key', '.mg-choice-number']) {
    assert.ok(rule[0].includes(`body.touch-ui:not(.pad-ui) ${selector}`), selector);
  }
});

// 頭目停著時不蓋住答案踏板：用真的 bossCoverRatio，頭目圖是一塊寬 5、腳下往上 5 格高的實心圖
const CELL = { cellW: 70, cellH: 80, anchorX: 35, anchorY: 70, frames: 1, dirs: [0] };
function solidSheet() {
  const data = new Uint8ClampedArray(CELL.cellW * CELL.cellH * 4).fill(255);
  return { ...CELL, canvas: { getContext: () => ({ getImageData: () => ({ data }) }) } };
}
function bossGame(right = 24, extra = {}) {
  const made = makeGame();
  Object.assign(made.game.renderer, {
    camera: { right }, hd: true,
    meadow: { has: () => true, lift: () => 0, dirs: new Map(), sheets: { boss_ruins: { sheet: solidSheet() } } },
    bossCoverRatio: sandbox.PGS.PixelRenderer.prototype.bossCoverRatio,
  }, extra);
  return made;
}
// 這裡自己算踏板圓盤被上面那塊圖蓋住的比例
function coverOf(boss, pad) {
  const half = (pad.visualSize || 2.35) / 2;
  let inside = 0, total = 0;
  for (let u = -0.96875; u < 1; u += 0.0625) {
    for (let v = -0.96875; v < 1; v += 0.0625) {
      if (u * u + v * v > 1) continue;
      total++;
      const px = CELL.anchorX + (pad.x + u * half - boss.x) * 14, py = CELL.anchorY + (pad.z + v * half - boss.z) * 0.6 * 14;
      if (px >= 0 && px < CELL.cellW && py >= 0 && py < CELL.cellH) inside++;
    }
  }
  return inside / total;
}
const worstCover = (game, boss) => Math.max(...game.answerPads.filter((pad) => !pad.broken).map((pad) => coverOf(boss, pad)));
// 把頭目放到會蓋住某個踏板的地方（腳下在踏板下方 2.5，畫面上正好擋在前面）
const standInFront = (boss, pad) => { boss.x = pad.x; boss.z = pad.z + 3.5; };
function padsWithoutBoss(right) {
  const { game, boss } = bossGame(right);
  boss.x = 60; boss.z = 60;
  game.startMathQuiz('boss');
  return game.answerPads.map((pad) => ({ ...pad }));
}

for (const [name, right] of [['電腦', 24], ['手機', 6.7]]) {
  test(`${name}：出頭目題時頭目擋在踏板前面，踏板蓋住不到三成、不因此改暫停作答`, () => {
    for (const target of padsWithoutBoss(right)) {
      const { game, boss, shown } = bossGame(right);
      standInFront(boss, target);
      game.startMathQuiz('boss');
      assert.equal(shown.at(-1), false);
      assert.ok(worstCover(game, boss) <= 0.3, `蓋住 ${worstCover(game, boss)}`);
    }
  });

  test(`${name}：答錯一次重排後，頭目也不蓋住剩下的踏板`, () => {
    let checked = 0;
    for (let k = 0; k < 16; k++) {
      for (const dist of [2, 4, 6, 8]) {
        const { game, boss } = bossGame(right);
        boss.x = 60; boss.z = 60;
        game.startMathQuiz('boss');
        const { answerIndex } = game.mathCurrent.question;
        const pad = game.answerPads.find((p) => p.index !== answerIndex);
        game.player.x = pad.x; game.player.z = pad.z;
        const a = (k / 16) * Math.PI * 2;
        boss.x = pad.x + Math.cos(a) * dist; boss.z = pad.z + Math.sin(a) * dist;
        run(game, 1);
        if (game.mathMode !== 'world-question') continue;
        checked++;
        assert.ok(worstCover(game, boss) <= 0.3, `角度 ${k} 距離 ${dist} 蓋住 ${worstCover(game, boss)}`);
      }
    }
    assert.ok(checked > 40);
  });
}

test('踏板沒別的地方可擺時把頭目挪開一次：在場內、不在障礙物裡、不壓到主角，之後照樣站著不動', () => {
  const [target] = padsWithoutBoss(24);
  // 只有原本那組位置「放得進畫面」
  const home = padsWithoutBoss(24).map((pad) => `${pad.x},${pad.z}`);
  const { game, boss, shown } = bossGame(24, { answerPadsFitView: (pads) => pads.every((pad) => home.includes(`${pad.x},${pad.z}`)) });
  standInFront(boss, target);
  game.terrainZones = [{ kind: 'obstacle', x: target.x + 5, z: target.z + 4, radius: 1.5 }];
  const from = { x: boss.x, z: boss.z };
  game.startMathQuiz('boss');
  assert.equal(shown.at(-1), false);
  assert.deepEqual(game.answerPads.map((pad) => `${pad.x},${pad.z}`), home);
  assert.ok(Math.hypot(boss.x - from.x, boss.z - from.z) > 0.5);
  assert.ok(worstCover(game, boss) <= 0.3);
  assert.ok(Math.abs(boss.x) <= 108 && Math.abs(boss.z) <= 108);
  const zone = game.terrainZones[0];
  assert.ok(Math.hypot(boss.x - zone.x, boss.z - zone.z) >= zone.radius + boss.radius);
  assert.ok(Math.hypot(boss.x - game.player.x, boss.z - game.player.z) >= boss.radius + 0.55);
  assert.ok(coverOf(boss, { x: game.player.x, z: game.player.z, visualSize: 1.5 }) <= 0.3);
  const at = { x: boss.x, z: boss.z };
  run(game, 1);
  assert.deepEqual({ x: boss.x, z: boss.z }, at);
});

test('怎麼挪都避不開時維持原狀，仍走踏板作答', () => {
  const huge = { bossCoverRatio: () => 1 };
  const { game, boss, shown } = bossGame(24, huge);
  game.startMathQuiz('boss');
  assert.equal(shown.at(-1), false);
  assert.deepEqual({ x: boss.x, z: boss.z }, { x: 7, z: 0 });
});

test('非頭目題不理會頭目的遮擋', () => {
  const { game } = bossGame(24, { bossCoverRatio: () => { throw new Error('不該呼叫'); } });
  Object.assign(game, { bossEncounterActive: false });
  game.startMathQuiz();
  assert.equal(game.mathMode, 'world-question');
});

test('頭目精靈圖還沒烤好（畫平面圖）時，一樣照外框算遮擋', () => {
  const renderer = { hd: false };
  const boss = { type: 'boss_ruins', x: 0, z: 0, halfH: 2.4 };
  const ratio = (pad) => sandbox.PGS.PixelRenderer.prototype.bossCoverRatio.call(renderer, boss, boss.x, boss.z, pad);
  assert.equal(ratio({ x: 0, z: -4 }), 1);
  assert.equal(ratio({ x: 0, z: 4 }), 0);
  assert.equal(ratio({ x: 5, z: -4 }), 0);
});

// 實際進場：頭目在 16～22 格外生成，同一拍就出題，這時它一次都還沒畫過
test('頭目剛進場還沒畫過就出題：用畫面接下來要畫的面向判斷遮擋', () => {
  // 只有面向北邊（第 6 列，背面）那一列有圖，其他列是空的
  const sheet = {
    ...CELL, dirs: [0, 1, 2, 3, 4, 5, 6, 7],
    canvas: { getContext: () => ({ getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(y === 6 * CELL.cellH ? 255 : 0) }) }) },
  };
  for (const [name, right] of [['電腦', 24], ['手機', 6.7]]) {
    const low = padsWithoutBoss(right).reduce((a, b) => (b.z > a.z ? b : a));
    const { game, boss } = bossGame(right);
    game.renderer.meadow.sheets.boss_ruins = { sheet };
    game.renderer.meadow.facing = sandbox.PGS.SpriteView.MeadowView.prototype.facing;
    boss.x = low.x * 0.3; boss.z = 16;
    game.startMathQuiz('boss');
    const facing = game.renderer.meadow.dirs.get(boss);
    assert.equal(facing, 6, `${name} 面向 ${facing}`);
    assert.ok(worstCover(game, boss) <= 0.3, `${name} 蓋住 ${worstCover(game, boss)}`);
  }
});
