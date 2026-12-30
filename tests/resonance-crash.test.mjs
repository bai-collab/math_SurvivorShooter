import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

// 2026-12-30 火加雷的共鳴爆炸同一瞬間打倒好幾隻怪時，遊戲主迴圈不可中斷（以前整個畫面會停住）
function makeGame() {
  const context = vm.createContext({ console, localStorage: { getItem: () => null, setItem() {} } });
  context.window = context;
  context.PGS = {};
  for (const name of ['math-quest.js', 'weapons.js', 'runes.js', 'gear.js', 'game.js']) {
    vm.runInContext(readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8'), context, { filename: name });
  }
  const game = Object.create(context.PGS.SurvivorGame.prototype);
  const quiet = new Proxy({}, { get: () => () => {} });
  Object.assign(game, {
    save: { unlockedRunes: [], unlockedWeapons: [], runeStatCards: {}, mathSettings: {} },
    player: { x: 0, z: 0, hp: 100, maxHp: 100, globalDamageMult: 1 },
    ui: quiet, audio: quiet, renderer: quiet, stateName: 'playing', elapsed: 0, kills: 0,
    projectiles: [], pickups: [], effects: [], waterPuddles: [], vortexes: [], terrainZones: [],
    mathHarvest: { active: false }, vampireRuneRate: 0, runNormalRuneRate: 0, gearDropRate: 0, cardDropRate: 0,
  });
  game.getRuneEffectiveStats = () => ({});
  game.spawnFx = game.spawnShard = game.spawnDamageNumber = () => {};
  game.enemies = [0, 1, 2, 3].map((i) => ({
    id: i + 1, type: 'dagger', x: 1.2 - i * 0.4, z: 0, hp: 3, maxHp: 3, radius: 0.55, kx: 0, kz: 0, xp: 1,
    goldChance: 0, slowTimer: 0, slowFactor: 1, freezeTimer: 0, chillCount: 0, poisonTimer: 0, poisonDps: 0, burnTimer: 0, burnDps: 0,
  }));
  return game;
}

const shot = (extra) => ({
  x: 0, z: 0, vx: 0.01, vz: 0, damage: 50, knockback: 0, life: 1, maxLife: 1, pierce: 5, bounces: 0,
  splashRadius: 0, chainCount: 0, scale: 1, runes: ['fire', 'thunder'], weaponRef: { runes: ['fire', 'thunder'] }, hitIds: new Set(), ...extra,
});

test('貫穿子彈引發共鳴爆炸，一次倒下好幾隻也不會中斷', () => {
  const game = makeGame();
  game.projectiles.push(shot());
  assert.doesNotThrow(() => game.updateProjectiles(1 / 60));
  assert.equal(game.enemies.length, 0);
  assert.equal(game.kills, 4);
});

test('榴彈引發共鳴爆炸打倒旁邊的怪時，還活著的怪只被這顆榴彈打一次', () => {
  const game = makeGame();
  const tough = game.enemies[3]; // 排在名單最後、最先被打到
  Object.assign(tough, { hp: 1000, maxHp: 1000 });
  const direct = [];
  const damageEnemy = game.damageEnemy;
  game.damageEnemy = function (e, dmg, kx, kz, source) {
    if (source) direct.push(e.id);
    return damageEnemy.call(this, e, dmg, kx, kz, source);
  };
  game.explodeGrenade(shot({ splashRadius: 3 }));
  assert.deepEqual(game.enemies, [tough]);
  assert.equal(direct.filter((id) => id === tough.id).length, 1);
});

test('榴彈引發共鳴爆炸，一次倒下好幾隻也不會中斷', () => {
  const game = makeGame();
  assert.doesNotThrow(() => game.explodeGrenade(shot({ splashRadius: 3 })));
  assert.equal(game.enemies.length, 0);
  assert.equal(game.kills, 4);
});
