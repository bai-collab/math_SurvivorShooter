/*
 * 三關共用的 2.5D 畫法：立體地面、照太陽方向的影子、8 方向轉身的像素精靈圖。
 * 只管畫面：碰撞、速度、數值都在 game.js，這裡只讀。
 *
 * 畫法：整個戰場先畫在比較小的畫面，再放大整數倍貼到螢幕，像素才整齊；
 * 答案數字、傷害數字等文字由 renderer.js 在放大後的畫面上用原本的清晰度另外畫。
 * 精靈圖分批「烤」好（不讀圖片檔，雙擊 index.html 就能用），整頁只烤一次，重開局、換回來都不用重烤。
 * 角色和小怪三關共用；地面、障礙物、花草、頭目各關一份，選到那一關才烤（MeadowView 名稱沿用第 1 關時取的）。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const TPU = 14; // 一個世界單位橫向幾個像素
  const SIN = 0.6;
  const COS = 0.8;
  const NEAR = 0.1;
  const FAR = 120;
  const DIR_FRONT = 2;
  // 障礙物照碰撞半徑分三種大小（半徑 1.55～2.2），畫面大小和碰撞範圍成比例
  const OBSTACLE_REFS = [1.66, 1.875, 2.09];
  const OBSTACLE_BASE = 1.7;

  /* ---------- 純計算（測試直接呼叫） ---------- */
  // 移動方向 → 8 個方向（0 右、2 正面、4 左、6 背面）。幾乎沒在動就維持上一次；
  // 在兩個方向交界附近不來回跳（要超過中線約 29 度才換）。
  function dir8(vx, vz, prev) {
    if (!(Math.hypot(vx, vz) >= 0.05)) return prev;
    const a = Math.atan2(vz, vx) / (Math.PI / 4);
    if (prev != null) {
      let d = a - prev;
      d -= Math.round(d / 8) * 8;
      if (Math.abs(d) <= 0.65) return prev;
    }
    return (Math.round(a) + 8) % 8;
  }

  // 第 0 格站著，1～4 是一個走路循環
  const walkFrame = (moving, phase) => (moving ? 1 + (Math.floor(phase) % 4) : 0);

  const obstacleSize = (radius) => (radius < 1.77 ? 0 : radius < 1.98 ? 1 : 2);

  // 一個像素方塊在螢幕上佔整數個裝置像素。halfX / halfY 是看得到的半個畫面有多少世界單位（halfY 是畫面高度方向）。
  // 畫布解析度和原本一樣大約最多 2 倍（手機才不會多畫一倍多的點）：scale 是小畫面貼到畫布的整數倍，ratio 是畫布倍率
  function viewFor(cssW, cssH, dpr) {
    const block = Math.max(1, Math.round(((cssH / 27) * dpr) / TPU));
    const scale = Math.max(1, Math.min(block, Math.ceil((Math.min(dpr, 2) * block) / dpr - 1e-9)));
    const ratio = (dpr * scale) / block;
    const canvasW = Math.floor(cssW * ratio);
    const canvasH = Math.floor(cssH * ratio);
    return {
      scale, ratio, canvasW, canvasH,
      lowW: Math.ceil(canvasW / scale), lowH: Math.ceil(canvasH / scale),
      halfX: canvasW / scale / 2 / TPU, halfY: canvasH / scale / 2 / TPU,
    };
  }

  // 鏡頭對齊到整數像素，走路時地面和角色才不會閃爍
  function snapView(px, pz, view) {
    const visW = view.canvasW / view.scale;
    const visH = view.canvasH / view.scale;
    const offX = Math.round(px * TPU - visW / 2);
    const offY = Math.round(pz * TPU * SIN - visH / 2);
    return { offX, offY, x: (offX + visW / 2) / TPU, z: (offY + visH / 2) / (TPU * SIN) };
  }

  /* ---------- 著色器 ---------- */
  const HEAD = 'precision highp float; precision highp int;\n';
  const QUAD_VERT = HEAD + `
in vec3 position; in vec4 aPos; in vec4 aCell; in vec3 aTint;
uniform vec2 res, size, anchor; uniform vec3 sun;
out vec2 vLocal; flat out vec2 vCell; flat out float vId; flat out vec3 vTint; out vec2 vShadow; out float vHeight;
void main() {
  vec2 local = position.xy * size;
  vec2 scr = aPos.xy + anchor + (local - anchor) * aPos.w;
  float u = (local.x - anchor.x) * aPos.w, v = (anchor.y - local.y) * aPos.w;
  vec2 feet = aPos.xy + anchor + vec2(0.0, aCell.w);
  vHeight = 0.8 * v;
  vShadow = feet + vec2(u - sun.x / sun.y * vHeight, 0.6 * (-0.6 * v - sun.z / sun.y * vHeight));
  vLocal = local; vCell = aCell.xy; vId = aCell.z; vTint = aTint;
  gl_Position = vec4(scr.x / res.x * 2.0 - 1.0, 1.0 - scr.y / res.y * 2.0, aPos.z, 1.0);
}`;
  const SPRITE_FRAG = HEAD + `
uniform sampler2D map, shadowMap; uniform vec2 res;
in vec2 vLocal; flat in vec2 vCell; flat in float vId; flat in vec3 vTint; in vec2 vShadow; in float vHeight;
out vec4 outColor;
void main() {
  vec4 c = texelFetch(map, ivec2(vCell + floor(vLocal)), 0);
  if (c.a < 0.5) discard;
  c.rgb = min(c.rgb * vTint, vec3(1.0));
  vec4 s = texture(shadowMap, vec2(vShadow.x / res.x, 1.0 - vShadow.y / res.y));
  if (s.a > 0.5 && s.r * 255.0 > vHeight + 3.0 && abs(s.g * 255.0 - vId) > 0.5) c.rgb *= vec3(0.62, 0.68, 0.86);
  outColor = vec4(c.rgb, 1.0);
}`;
  const HALO_FRAG = HEAD + `
uniform sampler2D map;
in vec2 vLocal; flat in vec2 vCell; flat in vec3 vTint;
out vec4 outColor;
void main() {
  if (texelFetch(map, ivec2(vCell + floor(vLocal)), 0).a < 0.5) discard;
  outColor = vec4(min(vTint, vec3(1.0)), 1.0);
}`;
  const CAST_FRAG = HEAD + `
uniform sampler2D map;
in vec2 vLocal; flat in vec2 vCell; flat in float vId;
out vec4 outColor;
void main() {
  vec4 c = texelFetch(map, ivec2(vCell + floor(vLocal)), 0);
  if (c.a < 0.5) discard;
  outColor = vec4(c.r, vId / 255.0, 0.0, 1.0);
  gl_FragDepth = 0.95 - c.r * 0.9;
}`;
  const FULL_VERT = HEAD + 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const GROUND_FRAG = HEAD + `
uniform sampler2D map, shadowMap; uniform vec2 res, offset, tile;
out vec4 outColor;
void main() {
  vec2 p = floor(vec2(gl_FragCoord.x, res.y - gl_FragCoord.y)) + offset;
  vec3 c = texelFetch(map, ivec2(mod(p + 0.5, tile)), 0).rgb;
  if (texelFetch(shadowMap, ivec2(gl_FragCoord.xy), 0).a > 0.5) c *= vec3(0.58, 0.66, 0.84);
  outColor = vec4(c, 1.0);
}`;
  const POND_FRAG = HEAD + `
uniform sampler2D map, shadowMap; in vec2 vLocal; out vec4 outColor;
void main() {
  vec4 c = texelFetch(map, ivec2(floor(vLocal)), 0);
  if (c.a < 0.5) discard;
  if (texelFetch(shadowMap, ivec2(gl_FragCoord.xy), 0).a > 0.5) c.rgb *= vec3(0.58, 0.66, 0.84);
  outColor = vec4(c.rgb, 1.0);
}`;
  // 把小畫面放大整數倍貼到螢幕（每個像素點一樣大）
  const BLIT_FRAG = HEAD + `
uniform sampler2D map; uniform float scale, canvasH, lowH;
out vec4 outColor;
void main() {
  ivec2 p = ivec2(floor(vec2(gl_FragCoord.x, canvasH - gl_FragCoord.y) / scale));
  outColor = vec4(texelFetch(map, ivec2(p.x, int(lowH) - 1 - p.y), 0).rgb, 1.0);
}`;

  function canvasTexture(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.flipY = false;
    return t;
  }

  const material = (vertexShader, fragmentShader, uniforms, extra) =>
    new THREE.RawShaderMaterial(Object.assign({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms }, extra));

  // 一張精靈圖一個實例池（一次畫很多隻），每隻帶位置、用哪一格和顏色倍率
  function createSpritePool(scene, max, frag, uniforms, extra, renderOrder) {
    const plane = new THREE.PlaneGeometry(1, 1);
    plane.translate(0.5, 0.5, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setIndex(plane.index);
    geo.setAttribute('position', plane.attributes.position);
    const attr = (name, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    };
    const pool = { max, n: 0, pos: attr('aPos', 4), cell: attr('aCell', 4), tint: attr('aTint', 3) };
    // 畫面座標往下為正，四邊形繞向和平常相反，所以畫背面
    pool.mesh = new THREE.Mesh(geo, material(QUAD_VERT, frag, uniforms, Object.assign({ side: THREE.BackSide }, extra)));
    pool.mesh.frustumCulled = false;
    pool.mesh.renderOrder = renderOrder;
    pool.mesh.visible = false;
    scene.add(pool.mesh);
    return pool;
  }

  function push(pool, x, y, depth, scale, cellX, cellY, id, lift, tint) {
    const i = pool.n;
    if (i >= pool.max) return;
    const p = pool.pos.array, c = pool.cell.array, t = pool.tint.array;
    p[i * 4] = x; p[i * 4 + 1] = y; p[i * 4 + 2] = depth; p[i * 4 + 3] = scale;
    c[i * 4] = cellX; c[i * 4 + 1] = cellY; c[i * 4 + 2] = id; c[i * 4 + 3] = lift;
    t[i * 3] = tint ? tint.r : 1; t[i * 3 + 1] = tint ? tint.g : 1; t[i * 3 + 2] = tint ? tint.b : 1;
    pool.n = i + 1;
  }

  function flush(pool) {
    pool.mesh.geometry.instanceCount = pool.n;
    pool.mesh.visible = pool.n > 0;
    if (!pool.n) return;
    for (const a of [pool.pos, pool.cell, pool.tint]) {
      a.updateRange.offset = 0;
      a.updateRange.count = pool.n * a.itemSize;
      a.needsUpdate = true;
    }
  }

  const POOL_MAX = {
    player: 1, dagger: 260, blade: 180, spear: 220, archer: 40, slinger: 40,
    mage_fire: 24, mage_ice: 24, mage_thunder: 24, elite: 40, boss_meadow: 1, boss_ruins: 1, boss_temple: 1,
    grass: 500, flowers: 400, stone: 400, rice: 700,
    firecracker: 400, brick_rubble: 400, joss_sticks: 400, reeds: 500, glint_rock: 400, lily_pad: 400,
  };
  // 各關自己的東西。obstacles 的順序就是 game.js 給的 variant 0、1、2
  const STAGE_SETS = {
    meadow: { obstacles: ['haystack', 'bamboo', 'scarecrow'], decor: ['grass', 'flowers', 'stone', 'rice'], boss: 'boss_meadow' },
    ruins: { obstacles: ['stone_lion', 'incense_burner', 'lantern_post'], decor: ['firecracker', 'brick_rubble', 'joss_sticks'], boss: 'boss_ruins' },
    temple: { obstacles: ['stone_lamp', 'frost_rock', 'ice_pillar'], decor: ['reeds', 'glint_rock', 'lily_pad'], boss: 'boss_temple' },
  };
  // 三關共用：開局就會用到的先烤；菁英、遠程、法師排在後面，烤好之前先用原本的平面圖（頭目也是）
  const SHARED_FIRST = ['player', 'dagger', 'blade', 'spear'];
  const SHARED_LATER = ['elite', 'archer', 'slinger', 'mage_fire', 'mage_ice', 'mage_thunder'];
  // 第 1 關開局要等的、和後面才烤的完整清單
  const ESSENTIAL = [...SHARED_FIRST, ...STAGE_SETS.meadow.obstacles, ...STAGE_SETS.meadow.decor];
  const LATER = [...SHARED_LATER, STAGE_SETS.meadow.boss];
  // 這一關會不會出現某種地形（讀不到關卡資料時當作會）
  const stageHas = (id, terrain) => PGS.Gear?.STAGES?.find((st) => st.id === id)?.terrains?.includes(terrain) ?? true;

  /* ---------- 沼澤（減速）貼圖：暗紫泥、氣泡、泥水色的邊，和藍色裝飾水窪一眼分得開 ---------- */
  function swampCanvas(frame) {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const put = (x, y, color, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    const mid = (size - 1) / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const r = Math.hypot(x - mid, y - mid);
        if (r > 31.5) continue;
        if (r > 28.5) put(x, y, ((x * 7 + y * 3 + ((x * y) % 5)) % 11) < 4 ? '#7a5b36' : '#96743f');
        else if (r > 26) put(x, y, '#4e3522');
        else put(x, y, ((x * 5 + y * 11 + ((x * y) % 7)) % 13) < 3 ? '#4a2f3e' : '#5b3b45');
      }
    }
    const bubbles = [[18, 20, 4], [40, 16, 3], [46, 38, 5], [22, 42, 3], [33, 30, 2], [32, 50, 3]];
    bubbles.forEach(([x, y, r], i) => {
      const k = (i + frame) % 2 ? r : r - 1;
      for (let dy = -k; dy <= k; dy++) {
        for (let dx = -k; dx <= k; dx++) {
          const d = Math.hypot(dx, dy);
          if (d <= k + 0.3 && d > k - 1.1) put(x + dx, y + dy, '#c79a7a');
        }
      }
      put(x - Math.max(1, k - 2), y - Math.max(1, k - 2), '#f4e2c8');
    });
    return c;
  }

  class MeadowView {
    constructor(host) {
      this.host = host;
      this.active = false;
      this.visible = [];
      this.decorKey = '';
      this.dirs = new WeakMap();
      this.view = viewFor(1, 1, 1);
      this.cam = snapView(0, 0, this.view);
      this.id = 0;

      this.res = { value: new THREE.Vector2(2, 2) };
      this.shadowUniform = { value: null };
      const targetOptions = { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter };
      this.shadowTarget = new THREE.WebGLRenderTarget(2, 2, targetOptions);
      this.lowTarget = new THREE.WebGLRenderTarget(2, 2, targetOptions);
      this.pixelCamera = host.camera.clone();
      this.pixelCamera.layers.set(0); // 文字牌不畫進低解析畫面
      this.casters = new THREE.Scene();

      this.blitMat = material(FULL_VERT, BLIT_FRAG, {
        map: { value: this.lowTarget.texture }, scale: { value: 1 }, canvasH: { value: 2 }, lowH: { value: 2 },
      }, { depthTest: false, depthWrite: false });
      this.blitScene = new THREE.Scene();
      const blit = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blitMat);
      blit.frustumCulled = false;
      this.blitScene.add(blit);

      // shared 放三關共用的精靈；records 每關一份。record 是現在畫的那一關，baking 是正在烤的那一關
      this.shared = { failed: false, sheets: {}, pending: [] };
      this.shared.pending = this.modelTasks(this.shared, SHARED_FIRST, true).concat(this.modelTasks(this.shared, SHARED_LATER, false));
      this.records = {};
      this.entries = [];
      this.sheets = {};
      this.record = this.stage('meadow');
      this.queue = [];
      this.aim('meadow');
    }

    // 現在畫的那一關準備好沒有（換關就跟著換）
    get ready() { return this.record.ready; }
    set ready(v) { this.record.ready = v; }
    get failed() { return this.record.failed; }
    set failed(v) { this.record.failed = v; }
    get done() { return this.record.done; }
    get swamp() { return this.record.swamp; }
    get field() { return this.record.field; }

    // 取得某一關的資料（第一次問才建立；這裡只排工作，不開始烤）
    stage(id) {
      const key = STAGE_SETS[id] ? id : 'meadow';
      if (this.records[key]) return this.records[key];
      const ground = PGS.FieldGround.STAGES[key];
      const field = ground.makeField();
      const record = { id: key, ready: false, failed: this.shared.failed, waiting: false, sheets: {}, pending: [], field, decor: ground.decorList(field) };
      record.done = new Promise((resolve) => { record.resolveDone = resolve; });
      if (record.failed) record.resolveDone();
      else record.pending = this.stageTasks(record);
      return (this.records[key] = record);
    }

    /* ---------- 分批烤圖 ---------- */
    modelTasks(owner, types, essential) {
      const view = this;
      const tasks = [];
      for (const type of types) {
        const model = PGS.SpriteModels?.[type];
        if (!model) continue;
        if (model.obstacle !== undefined) {
          OBSTACLE_REFS.forEach((radius, size) => tasks.push({
            owner,
            essential,
            run: function* () {
              const sheet = yield* PGS.SpriteBake.bakeSteps(model, { k: (model.size * radius) / OBSTACLE_BASE, dirs: [DIR_FRONT] });
              view.addSheet(`obstacle-${model.obstacle}-${size}`, sheet, 16, radius, owner);
            },
          }));
          continue;
        }
        tasks.push({
          owner,
          essential,
          run: function* () {
            const sheet = yield* PGS.SpriteBake.bakeSteps(model, {
              k: model.size, margin: model.margin, outline: !model.decor || !!model.outline, dirs: model.decor ? [DIR_FRONT] : undefined,
            });
            view.addSheet(type, sheet, POOL_MAX[type], undefined, owner);
            if (type === 'elite') view.addHalo(type, sheet, POOL_MAX[type]);
          },
        });
      }
      return tasks;
    }

    // 某一關自己的工作：地面、這一關會出現的障礙物、花草、頭目
    stageTasks(record) {
      const set = STAGE_SETS[record.id];
      const view = this;
      const ground = {
        owner: record,
        essential: true,
        ground: true,
        run: function* () {
          view.addGround(yield* PGS.FieldGround.STAGES[record.id].bakeSteps(PGS.SpriteBake.SUN), record);
          if (!stageHas(record.id, 'swamp')) return;
          record.swamp = [canvasTexture(swampCanvas(0)), canvasTexture(swampCanvas(1))];
          for (const t of record.swamp) t.flipY = true;
        },
      };
      const obstacles = stageHas(record.id, 'obstacle') ? set.obstacles : [];
      return [ground, ...this.modelTasks(record, [...obstacles, ...set.decor], true), ...this.modelTasks(record, [set.boss], false)];
    }

    // 把某一關排到最前面烤（選到那一關、開局時呼叫）。其他關沒烤完的先放著
    aim(id) {
      const record = this.stage(id);
      this.baking = record;
      // 順序：地面、共用角色、這一關的東西；先建立的精靈池在同樣深度時先畫，順序固定畫面才固定
      const ground = record.pending.filter((t) => t.ground);
      const all = record.failed ? [] : ground.concat(this.shared.pending, record.pending.filter((t) => !t.ground));
      this.queue = all.filter((t) => t.essential).concat(all.filter((t) => !t.essential));
      // 這一關的東西和共用角色先前就分別烤好了：直接算準備好
      if (!record.failed && !record.ready && !this.queue.some((t) => t.essential)) {
        record.ready = true;
        record.waiting = false;
        record.resolveDone();
      }
      this.schedule();
      return record;
    }

    // 換成畫這一關（只換畫面用的資料）
    use(id) {
      const record = this.stage(id);
      if (record === this.record) return;
      this.record = record;
      this.sheets = Object.assign({}, this.shared.sheets, record.sheets);
      this.decorKey = '';
      this.visible.length = 0;
      this.showFloor();
    }

    showFloor() {
      for (const r of Object.values(this.records)) if (r.floor) r.floor.visible = this.active && r === this.record;
    }

    schedule() {
      const target = this.baking || this;
      if (this.timer || target.failed || !this.queue.length) return;
      this.timer = global.setTimeout(() => {
        this.timer = 0;
        // 有人在等就多做一點；選單期間適量；戰鬥中只用很少時間，畫面不卡
        const now = this.baking || this;
        this.pump(now.waiting ? 45 : now.ready ? 4 : 10);
        this.schedule();
      }, 0);
    }

    pump(budget) {
      const t0 = performance.now();
      const target = this.baking || this;
      try {
        while (this.queue.length) {
          const task = this.queue[0];
          if (!task.it) task.it = task.run();
          if (task.it.next().done) {
            this.queue.shift();
            if (task.owner) task.owner.pending.splice(task.owner.pending.indexOf(task), 1);
            if (!target.ready && !this.queue.some((t) => t.essential)) {
              target.ready = true;
              target.waiting = false;
              target.resolveDone();
              return;
            }
          }
          if (performance.now() - t0 >= budget) return;
        }
      } catch (error) {
        // 烤圖失敗時照原本的平面畫法玩，不讓遊戲卡在「準備中」。共用角色壞掉才算三關都壞
        console.error('立體場景準備失敗，改用平面畫面', error);
        const owner = this.queue[0]?.owner;
        const broken = owner && owner === this.shared ? [this.shared, ...Object.values(this.records)] : [target];
        this.queue.length = 0;
        for (const r of broken) {
          r.failed = true;
          r.waiting = false;
          r.resolveDone?.();
        }
      }
    }

    prepare(id = this.record.id) {
      const record = this.aim(id);
      if (!record.ready && !record.failed) record.waiting = true;
      return record.done;
    }

    /* ---------- 建立物件 ---------- */
    addGround(ground, record) {
      record.ground = ground;
      record.groundTex = ground.canvases.map(canvasTexture);
      record.groundMat = material(FULL_VERT, GROUND_FRAG, {
        map: { value: record.groundTex[0] }, shadowMap: this.shadowUniform, res: this.res,
        offset: { value: new THREE.Vector2() }, tile: { value: new THREE.Vector2(ground.w, ground.h) },
      }, { depthTest: false, depthWrite: false });
      record.floor = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), record.groundMat);
      record.floor.frustumCulled = false;
      record.floor.renderOrder = -10;
      record.floor.visible = this.active && record === this.record;
      this.host.scene.add(record.floor);
      const patch = ground.patch; // 只有第 1 關有另外一小塊水窪
      if (!patch) return;
      record.pondTex = patch.canvases.map(canvasTexture);
      record.pond = createSpritePool(this.host.scene, 24, POND_FRAG, {
        res: this.res, size: { value: new THREE.Vector2(patch.w, patch.h) }, anchor: { value: new THREE.Vector2() },
        sun: { value: new THREE.Vector3(...PGS.SpriteBake.SUN) }, map: { value: record.pondTex[0] }, shadowMap: this.shadowUniform,
      }, { depthTest: false, depthWrite: false }, -8);
    }

    uniformsFor(sheetLike) {
      return {
        res: this.res, size: { value: new THREE.Vector2(sheetLike.cellW, sheetLike.cellH) },
        anchor: { value: new THREE.Vector2(sheetLike.anchorX, sheetLike.anchorY) },
        sun: { value: new THREE.Vector3(...PGS.SpriteBake.SUN) }, map: { value: null }, shadowMap: this.shadowUniform,
      };
    }

    addSheet(key, sheet, max, radius, owner) {
      const bodyUniforms = this.uniformsFor(sheet);
      bodyUniforms.map.value = canvasTexture(sheet.canvas);
      // 標成透明只是為了排序：地面上的圓圈、踏板（renderOrder -5）先畫，站著的東西蓋在上面
      const body = createSpritePool(this.host.scene, max, SPRITE_FRAG, bodyUniforms, { transparent: true }, -1);
      const castUniforms = this.uniformsFor(sheet.shadow);
      castUniforms.map.value = canvasTexture(sheet.shadow.canvas);
      const cast = createSpritePool(this.casters, max, CAST_FRAG, castUniforms, {}, 0);
      const entry = { sheet, body, cast, radius };
      owner.sheets[key] = entry;
      this.entries.push(entry);
      if (owner === this.shared || owner === this.record) this.sheets[key] = entry;
    }

    addHalo(key, sheet, max) {
      const uniforms = this.uniformsFor(sheet);
      uniforms.map.value = canvasTexture(PGS.SpriteBake.silhouette(sheet));
      this.shared.sheets[key].halo = createSpritePool(this.host.scene, max, HALO_FRAG, uniforms, { transparent: true }, -2);
    }

    // 所有建立過的實例池（沒在畫的關也要清空，才不會留在畫面上）
    pools() {
      const list = [];
      for (const r of Object.values(this.records)) if (r.pond) list.push(r.pond);
      for (const s of this.entries) {
        list.push(s.body, s.cast);
        if (s.halo) list.push(s.halo);
      }
      return list;
    }

    has(type) {
      return !!this.sheets[type];
    }

    /* ---------- 版面 ---------- */
    resize(cssW, cssH, dpr) {
      const v = (this.view = viewFor(cssW, cssH, dpr));
      this.res.value.set(v.lowW, v.lowH);
      this.shadowTarget.setSize(v.lowW, v.lowH);
      this.lowTarget.setSize(v.lowW, v.lowH);
      this.blitMat.uniforms.scale.value = v.scale;
      this.blitMat.uniforms.canvasH.value = v.canvasH;
      this.blitMat.uniforms.lowH.value = v.lowH;
      const c = this.pixelCamera;
      c.left = -v.halfX;
      c.right = -v.halfX + v.lowW / TPU;
      c.top = v.halfY;
      c.bottom = v.halfY - v.lowH / TPU;
      c.updateProjectionMatrix();
      this.decorKey = '';
      return v;
    }

    setActive(on) {
      this.active = on;
      this.showFloor();
      if (!on) for (const pool of this.pools()) { pool.n = 0; flush(pool); }
    }

    snap(px, pz) {
      this.cam = snapView(px, pz, this.view);
      return this.cam;
    }

    lift(x, z) {
      return this.record.field.lift(x, z);
    }

    /* ---------- 每一格 ---------- */
    begin() {
      for (const pool of this.pools()) pool.n = 0;
      this.id = 0;
    }

    // 把一個站在地上的東西放進畫面。x, z 是腳下位置；bob 是離地幾個像素
    place(key, x, z, dir, frame, opt = {}) {
      const entry = this.sheets[key];
      const { sheet } = entry;
      const cam = this.cam;
      const fx = Math.round(x * TPU) - cam.offX;
      const fy = Math.round(z * TPU * SIN) - cam.offY;
      if (fx < -sheet.cellW * 2 || fy < -sheet.cellH || fx > this.view.lowW + sheet.cellW * 2 || fy > this.view.lowH + sheet.cellH * 2) return;
      const lift = this.lift(x, z);
      const liftPx = Math.round(lift * TPU * COS);
      // 深度用身體中段的高度算，子彈、寶石等平面物件才能正確地在前面或後面
      const height = lift + (sheet.anchorY * 0.4) / (TPU * COS);
      const distance = 30 - 0.6 * height - 0.8 * (z - cam.z);
      const depth = (2 * (distance - NEAR)) / (FAR - NEAR) - 1;
      const row = sheet.dirs.length === 1 ? 0 : dir;
      const f = frame % sheet.frames;
      const scale = opt.scale || 1;
      const bob = opt.bob || 0;
      this.id = (this.id % 250) + 1;
      const top = fy - liftPx - bob;
      push(entry.body, fx - sheet.anchorX, top - sheet.anchorY, depth, scale, f * sheet.cellW, row * sheet.cellH, this.id, bob, opt.tint);
      const sh = sheet.shadow;
      push(entry.cast, fx - sh.anchorX, fy - liftPx - sh.anchorY, 0.5, scale, f * sh.cellW, row * sh.cellH, this.id, 0, null);
      if (opt.halo && entry.halo) {
        push(entry.halo, fx - sheet.anchorX, top - sheet.anchorY, depth + 0.0004, scale, f * sheet.cellW, row * sheet.cellH, 0, bob, opt.halo);
      }
    }

    player(player) {
      const prev = this.dirs.get(player);
      const dir = dir8(player.faceX || 0, player.faceZ || 0, prev ?? DIR_FRONT);
      this.dirs.set(player, dir);
      const bob = player.moving ? Math.round(Math.abs(Math.sin(player.walkTimer * 12)) * 0.16 * TPU * COS) : 0;
      this.place('player', player.x, player.z, dir, walkFrame(player.moving, player.walkTimer * 8), { bob });
    }

    // 怪物朝「自己走的方向」（vx, vz），被擊退（kx, kz）不會讓牠亂轉；沒走過就面向主角。
    // 回傳並記住這一次要畫的面向（畫之前要先知道身形時也用它，和畫出來的一致）
    facing(e, player) {
      let dir = dir8(e.vx || 0, e.vz || 0, this.dirs.get(e));
      if (dir === undefined) dir = dir8(player.x - e.x, player.z - e.z, undefined) ?? DIR_FRONT;
      this.dirs.set(e, dir);
      return dir;
    }

    enemy(e, player, tint, halo) {
      const vx = e.vx || 0, vz = e.vz || 0;
      const dir = this.facing(e, player);
      const moving = Math.hypot(vx, vz) >= 0.05 && !(e.freezeTimer > 0);
      const bob = Math.round(Math.abs(Math.sin(e.walkPhase)) * 0.1 * TPU * COS);
      this.place(e.type, e.x, e.z, dir, walkFrame(moving, e.walkPhase * 0.8), { bob, tint, halo });
    }

    obstacle(zone, fade) {
      const variant = (zone.variant || 0) % 3;
      const size = obstacleSize(zone.radius);
      const key = `obstacle-${variant}-${size}`;
      if (!this.sheets[key]) return;
      this.place(key, zone.x, zone.z, 0, 0, { scale: fade });
    }

    // 花草石頭等地面小物：鏡頭移動超過一小格才重新挑一次清單
    addDecor(animClock) {
      const v = this.view;
      const hx = v.halfX + 5, hz = v.halfY / SIN + 8;
      const gx = Math.floor(this.cam.x / 4), gz = Math.floor(this.cam.z / 4);
      const key = `${gx}|${gz}|${v.halfX}|${v.halfY}`;
      if (key !== this.decorKey) {
        this.decorKey = key;
        this.visible.length = 0;
        PGS.FieldGround.visibleDecor(this.record.field, this.record.decor, (gx + 0.5) * 4, (gz + 0.5) * 4, hx, hz, this.visible);
      }
      for (const d of this.visible) {
        if (!this.sheets[d.type]) continue;
        this.place(d.type, d.x, d.z, 0, d.type === 'rice' ? Math.floor(animClock / 0.45 + d.x) & 1 : 0);
      }
    }

    end(animFrame) {
      const { offX, offY } = this.cam;
      const r = this.record;
      const g = r.ground;
      r.groundMat.uniforms.offset.value.set(((offX % g.w) + g.w) % g.w, ((offY % g.h) + g.h) % g.h);
      r.groundMat.uniforms.map.value = r.groundTex[animFrame];
      const p = g.patch;
      if (p) {
        r.pond.mesh.material.uniforms.map.value = r.pondTex[animFrame];
        for (let j = Math.floor((offY - p.y - p.h) / p.everyY); j * p.everyY + p.y - offY < this.view.lowH; j++) {
          for (let i = Math.floor((offX - p.x - p.w) / p.everyX); i * p.everyX + p.x - offX < this.view.lowW; i++) {
            push(r.pond, p.x + i * p.everyX - offX, p.y + j * p.everyY - offY, 0, 1, 0, 0, 0, 0, null);
          }
        }
      }
      for (const pool of this.pools()) flush(pool);
    }

    // 影子圖 → 小畫面 → 放大貼到螢幕
    draw(renderer, scene) {
      this.shadowUniform.value = null;
      renderer.setRenderTarget(this.shadowTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(this.casters, this.pixelCamera);
      renderer.setClearColor(0x000000, 1);
      this.shadowUniform.value = this.shadowTarget.texture;
      this.pixelCamera.position.copy(this.host.camera.position);
      this.pixelCamera.quaternion.copy(this.host.camera.quaternion);
      renderer.setRenderTarget(this.lowTarget);
      renderer.render(scene, this.pixelCamera);
      renderer.setRenderTarget(null);
      renderer.render(this.blitScene, this.pixelCamera);
    }
  }

  PGS.SpriteView = { dir8, walkFrame, obstacleSize, viewFor, snapView, MeadowView, TPU, OBSTACLE_REFS, ESSENTIAL, LATER, POOL_MAX, STAGE_SETS, SHARED_FIRST, SHARED_LATER };
})(window);
