// 頭目血量：跟著「扣掉停火時間後的火力」走，火力很強之後長得比火力慢。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const STAGES = [{ id: 'meadow' }, { id: 'ruins' }, { id: 'temple' }];
const sandbox = {
  PGS: {},
  localStorage: { getItem() { return null; }, setItem() {} },
  addEventListener() {},
  console,
};
sandbox.window = sandbox;
for (const file of ['weapons.js', 'gear.js', 'game.js']) {
  vm.runInNewContext(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'), sandbox, { filename: `src/${file}` });
}
const { SurvivorGame, Weapons } = sandbox.PGS;
const DT = 1 / 60;

function makeGame(ids = ['pistol'], stageId = 'meadow') {
  const game = Object.create(SurvivorGame.prototype);
  Object.assign(game, {
    selectedStageId: stageId,
    save: { weaponCards: {} },
    player: { x: 0, z: 0, moving: false, globalDamageMult: 1, globalRateMult: 1, critChance: 0, flatAtk: 0 },
    enemies: [],
    projectiles: [],
    mathBuffTimer: 0,
    audio: { playShot() {}, playReload() {} },
    renderer: { addShake() {} },
    spawnFx() { return null; },
    spawnShard() {},
    triggerShockwave() {},
  });
  game.weapons = ids.map((id) => game._makeWeaponInstance(id));
  return game;
}

// 單發傷害 × 彈丸（雷射是滿格倍率），火力除以它就是每秒發數
function perShot(weapon) {
  const def = weapon.def;
  return weapon.eff.damage * Math.max(1, def.pellets || 1) * (def.stationaryCharge ? weapon.eff.chargeDamageMult ?? def.chargeDamageMult : 1);
}

test('火力扣掉換彈時間，射速加成不會縮短換彈', () => {
  const game = makeGame();
  const def = game.weapons[0].def;
  const frames = (s) => Math.ceil(s / DT - 1e-6);
  const expected = (rate) => (perShot(game.weapons[0]) * def.magSize) / ((def.magSize * frames(def.cooldown / rate) + frames(def.reloadTime)) * DT);

  const slow = game.getBossFirepower();
  assert.ok(Math.abs(slow - expected(1)) < 1e-9);
  assert.ok(slow < perShot(game.weapons[0]) / def.cooldown);

  game.weapons[0].rateMult = 2;
  const fast = game.getBossFirepower();
  assert.ok(Math.abs(fast - expected(2)) < 1e-9);
  assert.ok(fast > slow && fast < slow * 2);
});

test('公式算的每秒發數和實際開火一致（換彈、過熱、連發、蓄力）', () => {
  for (const id of ['pistol', 'minigun', 'pulse_rifle', 'solar_laser']) {
    for (const rateMult of [1, 4]) {
      const game = makeGame([id]);
      const w = game.weapons[0];
      w.rateMult = rateMult;
      let shots = 0;
      const fire = game.fireWeapon;
      game.fireWeapon = (...args) => { shots++; fire.apply(game, args); };
      game.fireSolarLaser = () => { shots++; };
      game.enemies = [{ id: 1, x: 4, z: 0, hp: 1e12, maxHp: 1e12, radius: 0.5 }];
      const seconds = 120;
      for (let i = 0; i < seconds / DT; i++) game.updateWeapons(DT);
      const real = shots / seconds;
      const formula = game.getBossFirepower() / perShot(w);
      assert.ok(Math.abs(formula / real - 1) < 0.03, `${id} 射速 ${rateMult} 倍：公式 ${formula.toFixed(3)}，實際 ${real.toFixed(3)}`);
    }
  }
});

test('血量隨火力增加；起點火力以上長得比火力慢', () => {
  const hpAt = (damageMult) => {
    const game = makeGame();
    game.weapons[0].damageMult = damageMult;
    return { fire: game.getBossFirepower(), hp: game.getBossMaxHp() };
  };
  // 起點以下：等比例
  const a = hpAt(1.5);
  const b = hpAt(3);
  assert.ok(Math.abs(b.hp / a.hp - 2) < 0.01);
  // 起點以上：還是變多，但比火力慢
  const c = hpAt(10);
  const d = hpAt(40);
  assert.ok(d.hp > c.hp && c.hp > b.hp);
  assert.ok(d.hp / c.hp < d.fire / c.fire - 0.5);
  // 折點前後不會跳一下
  let last = 0;
  for (let m = 3; m < 10; m += 0.05) {
    const hp = hpAt(m).hp;
    assert.ok(hp >= last && (last === 0 || hp - last < 200));
    last = hp;
  }
});

test('裝備普通時血量不變；固定攻擊和爆擊很高時血量才加多，水槍和雷射不算爆擊', () => {
  const hpWith = (flatAtk, critChance, id = 'pistol') => {
    const game = makeGame([id]);
    Object.assign(game.weapons[0], { damageMult: 5 });
    Object.assign(game.player, { flatAtk, critChance });
    return game.getBossMaxHp();
  };
  const bare = hpWith(0, 0);
  assert.equal(hpWith(2, 2), bare, '剛開始玩的裝備');
  assert.equal(hpWith(9, 24), bare, '玩一陣子的裝備');
  const damage = makeGame().weapons[0].eff.damage;
  const gear = ((damage + 21) / damage) * (1 + 0.57 * 0.75);
  assert.ok(Math.abs(hpWith(21, 57) / bare - gear / 2) < 0.01, '全滿的裝備');
  for (const id of ['canal_water_cannon', 'solar_laser']) assert.equal(hpWith(21, 57, id), hpWith(21, 0, id), id);
});

test('同樣的裝備，第 1、2、3 關血量遞增', () => {
  for (const damageMult of [1.5, 20]) {
    const [first, second, third] = STAGES.map(({ id }) => {
      const game = makeGame(['pistol', 'shotgun'], id);
      game.weapons[0].damageMult = damageMult;
      return game.getBossMaxHp();
    });
    assert.ok(first < second && second < third);
  }
});

test('火力再低也有最低血量 1200', () => {
  assert.equal(makeGame([]).getBossMaxHp(), 1200);
  const weak = makeGame();
  weak.weapons[0].damageMult = 0.01;
  assert.equal(weak.getBossMaxHp(), 1200);
});

test('每一把武器都算得出大於 0 的火力', () => {
  for (const id of Object.keys(Weapons.DEFS)) {
    const fire = makeGame([id]).getBossFirepower();
    assert.ok(Number.isFinite(fire) && fire > 0, id);
  }
});
