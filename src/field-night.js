/*
 * 第 2 關「廟埕夜市」、第 3 關「星空水圳」的立體地面與地面小物清單。
 * 配色和花樣沿用 stage-art.js 原本的平面地面；抬高、影子、拼接方式和第 1 關同一套（field-ground.js）。
 * 高低只是外觀：石條、台階最多 0.1 個單位，水圳是淺水，都可以直接走過去。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});
  const F = PGS.FieldGround;
  const { PERIOD, TPU, SIN, BAYER, hash, mod } = F;
  const DEPTH_PX = TPU * SIN; // 地面前後方向一個單位是幾個像素
  const ramp = (r, g, b) => PGS.SpriteBake.rampOf([r, g, b]);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const wrap = (a, period) => mod(a + period / 2, period) - period / 2; // 離最近一條週期線多遠（有正負）
  const bayerAt = (i, j) => BAYER[(j & 3) * 4 + (i & 3)];
  const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));

  function* bakeWith(field, sun, style) {
    const w = Math.round(PERIOD * TPU), h = Math.round(PERIOD * TPU * SIN);
    const canvases = yield* F.renderSteps(field, sun, w, h, (i, j) => [((i + 0.5) / w) * PERIOD, ((j + 0.5) / h) * PERIOD * SIN], false, style);
    return { canvases, w, h };
  }

  const fieldOf = (info) => ({ info, height: (x, z) => info(x, z).h, lift: F.makeLift(info), pondAt: () => 9, paddy: () => false, ridgeDist: () => 9 });

  /* ================= 第 2 關：紅磚廟埕 ================= */
  const BRICK_W = 2.5, BRICK_D = 1.25;
  // 中央的台基（開局站的地方）和幾條石條
  const STAGE_HALF_X = 7.5, STAGE_HALF_Z = 5, EDGE = 0.62;
  function ruinsInfo(x, z) {
    const dx = Math.abs(wrap(x, PERIOD)), dz = Math.abs(wrap(z, PERIOD));
    if (dx < STAGE_HALF_X + EDGE && dz < STAGE_HALF_Z + EDGE) {
      const edge = dx >= STAGE_HALF_X || dz >= STAGE_HALF_Z;
      return { h: 0.11, kind: edge ? 'strip' : 'brick', p: 9 };
    }
    if (Math.abs(wrap(x - 20, PERIOD)) < EDGE / 2 || Math.abs(wrap(z - 17.5, PERIOD)) < EDGE / 2) return { h: 0.03, kind: 'strip', p: 9 };
    return { h: 0, kind: 'brick', p: 9 };
  }

  // 燈籠灑在地上的暖光：每 20×20 單位 4 盞，第 2 幀稍微大一點（閃爍）
  const LAMPS = [[3.75, 5], [15.6, 3.75], [9.4, 15.3], [18, 16.7]];
  const WARM = [255, 200, 120];
  function lampGlow(x, z, radius) {
    let g = 0;
    for (const [lx, lz] of LAMPS) {
      const d = Math.hypot(wrap(x - lx, 20), wrap(z - lz, 20));
      if (d < radius) g = Math.max(g, 1 - d / radius);
    }
    return g;
  }

  const brick = ramp(102, 56, 54), stone = ramp(116, 110, 108), mortar = [50, 32, 40];
  const RUINS_STYLE = {
    kinds: ['brick', 'strip'],
    paint(out, inf, wall, x, z, y, top, i, j) {
      const bay = bayerAt(i, j);
      let col;
      if (wall) {
        col = mod(x, 1.25) < 0.09 ? mortar : brick[1];
      } else if (inf.kind === 'strip') {
        // 鑲邊地磚：深淺相間的小方磚、顏色貼近紅磚，看起來是鋪面花紋，不是擋路的框
        const cell = (Math.floor(mod(x, PERIOD) / EDGE) + Math.floor(mod(z, PERIOD) / EDGE)) & 1;
        col = cell ? mix(brick[2], stone[3], 0.45) : brick[1];
        if (bay > 0.8) col = brick[2];
        if (mod(x, EDGE) * TPU < 1 || mod(z, EDGE) * DEPTH_PX < 1) col = mortar;
      } else {
        const row = Math.floor(mod(z, PERIOD) / BRICK_D);
        const xx = mod(x + (row & 1) * (BRICK_W / 2), PERIOD);
        const colIndex = Math.floor(xx / BRICK_W);
        const id = hash(colIndex + 3, row + 5);
        const tones = id < 0.14 ? stone : brick;
        const bx = mod(xx, BRICK_W) * TPU, by = mod(z, BRICK_D) * DEPTH_PX;
        col = tones[clampInt(1.6 + id * 0.8 + (bay - 0.5) * 0.55, 1, 3)];
        if (by < 1 || bx < 1) col = mortar;
        else if (by < 2) col = bay > 0.45 ? tones[3] : col;
        else if (by > BRICK_D * DEPTH_PX - 1) col = tones[1];
        else if (id > 0.88 && hash(i, j, 12) > 0.93) col = tones[0];
      }
      let alt = col;
      for (let frame = 0; frame < 2; frame++) {
        const g = lampGlow(x, z, frame ? 3.8 : 3.4);
        const k = g > 0 ? Math.max(0, Math.min(3, Math.floor(g * 3 + (bay - 0.5) * 0.9 + 0.1))) : 0;
        const lit = k ? mix(col, WARM, 0.11 * k) : col;
        if (frame) alt = lit;
        else out.col = lit;
      }
      out.alt = alt;
      out.light = wall ? 0.82 : 1;
      out.flat = true; // 磚面是平的，磚縫用顏色畫就好
    },
  };

  function ruinsDecor() {
    const list = [];
    const N = 16, cell = PERIOD / N;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        if (hash(gx + 3, gz + 91, 2) > 0.22) continue;
        const x = (gx + 0.15 + hash(gx, gz, 2) * 0.7) * cell, z = (gz + 0.15 + hash(gz + 31, gx + 7, 2) * 0.7) * cell;
        const r = hash(gx + 17, gz + 5, 2);
        list.push({ type: r < 0.45 ? 'firecracker' : r < 0.75 ? 'brick_rubble' : 'joss_sticks', x, z });
      }
    }
    return list;
  }

  /* ================= 第 3 關：星空水圳 ================= */
  const CANAL_Z = 8.75, CANAL_EVERY = 20, CANAL_HALF = 1.25, BANK = 0.62;
  const canalDist = (z) => wrap(z - CANAL_Z, CANAL_EVERY);
  function templeInfo(x, z) {
    const d = Math.abs(canalDist(z));
    if (d < CANAL_HALF) return { h: -0.34, kind: 'water', p: 0 };
    if (d < CANAL_HALF + BANK) return { h: 0.08, kind: 'bank', p: 9 };
    return { h: 0, kind: 'slab', p: 9 };
  }

  const night = ramp(34, 46, 96), bank = ramp(128, 150, 186), water = ramp(36, 92, 160);
  const STAR = [205, 226, 255], SPARK = [222, 246, 255], PEBBLE = [150, 184, 206], SHALLOW = [78, 150, 184];
  const TEMPLE_STYLE = {
    kinds: ['slab', 'bank', 'water'],
    paint(out, inf, wall, x, z, y, top, i, j) {
      const bay = bayerAt(i, j);
      let col, alt = null;
      if (wall) {
        col = mix(SHALLOW, bank[2], 0.45);
      } else if (inf.kind === 'water') {
        // 淺水：隔著一層水看得到和岸上一樣接下去的地磚縫和圓石頭，一眼知道踩得過去
        const t = canalDist(z) / CANAL_HALF; // -1～1
        col = mix(night[3], SHALLOW, 0.6 + (bay > 0.5 ? 0.08 : 0));
        if (mod(x, 2.5) * TPU < 1 || mod(z, 1.25) * DEPTH_PX < 1) col = mix(night[1], SHALLOW, 0.4);
        const px = mod(x, PERIOD) * TPU, pz = mod(z, PERIOD) * DEPTH_PX;
        const cx = Math.floor(px / 7), cz = Math.floor(pz / 5);
        if (hash(cx, cz, 21) > 0.68 && ((px / 7 - cx - 0.5) ** 2 + (pz / 5 - cz - 0.5) ** 2) < 0.16) col = PEBBLE;
        alt = col;
        // 流光：三道，第 2 幀往右移
        const line = Math.floor((t + 1) * 4.2);
        if (line % 3 === 1 && mod(z, 1) * DEPTH_PX < 1.1) {
          for (let frame = 0; frame < 2; frame++) {
            const phase = mod(Math.floor(px) - frame * 6 - line * 23, 70);
            if (phase >= 15) continue;
            const c = phase < 2 || phase > 12 ? water[4] : SPARK;
            if (frame) alt = c;
            else col = c;
          }
        }
        if (hash(i >> 1, j, 33) > 0.9985) col = SPARK;
        if (hash(i >> 1, j, 34) > 0.9985) alt = SPARK;
      } else if (inf.kind === 'bank') {
        const n = hash(Math.floor(mod(x, PERIOD) / 1.25), Math.floor(mod(z, PERIOD) / 2), 51);
        // 岸石和地磚同色系、只亮一點，看起來是鋪面的一部分，不是高起來的框
        col = mix(bank[clampInt(1.6 + n * 0.9 + (bay - 0.5) * 0.5, 1, 3)], night[3], 0.55);
        const edge = Math.abs(canalDist(z)) - CANAL_HALF;
        if (edge * DEPTH_PX < 1.2) col = mix(bank[2], SHALLOW, 0.5);
        else if (mod(x, 1.25) * TPU < 1) col = night[1];
      } else {
        const row = Math.floor(mod(z, PERIOD) / 2.5);
        const xx = mod(x + (row & 1) * 1.25, PERIOD);
        const id = hash(Math.floor(xx / 2.5) + 9, row + 2);
        const sx = mod(xx, 2.5) * TPU, sy = mod(z, 2.5) * DEPTH_PX;
        col = night[clampInt(1.5 + id * 0.9 + (bay - 0.5) * 0.55, 1, 3)];
        if (sy < 1 || sx < 1) col = night[0];
        else if (sy < 2 && bay > 0.35) col = night[3];
        alt = col;
        // 地上反射的星點：一部分只在其中一幀亮
        const star = hash(i, j, 71);
        if (star > 0.99958) {
          if (star > 0.99972) col = alt = STAR;
          else if (hash(i, j, 72) > 0.5) col = STAR;
          else alt = STAR;
        }
      }
      out.col = col;
      out.alt = alt;
      out.light = wall ? 0.82 : 1;
      out.flat = true;
    },
  };

  function templeDecor() {
    const list = [];
    const N = 14, cell = PERIOD / N;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        if (hash(gx + 3, gz + 91, 3) > 0.13) continue;
        const x = (gx + 0.15 + hash(gx, gz, 3) * 0.7) * cell, z = (gz + 0.15 + hash(gz + 31, gx + 7, 3) * 0.7) * cell;
        if (Math.abs(canalDist(z)) < CANAL_HALF + BANK + 0.6) continue;
        list.push({ type: 'glint_rock', x, z });
      }
    }
    // 蘆葦長在兩岸、睡蓮浮在水面
    for (let c = CANAL_Z; c < PERIOD; c += CANAL_EVERY) {
      let k = 0;
      for (let x = 1.1; x < PERIOD; x += 1.9) {
        for (const side of [-1, 1]) {
          k++;
          if (hash(k, Math.round(c), 4) > 0.34) continue;
          list.push({ type: 'reeds', x: x + (hash(k, 3, 4) - 0.5), z: c + side * (CANAL_HALF + BANK + 0.15 + hash(k, 8, 4) * 0.4) });
        }
      }
      for (let x = 2.3; x < PERIOD; x += 4.3) {
        k++;
        if (hash(k, Math.round(c), 5) > 0.6) continue;
        list.push({ type: 'lily_pad', x: x + (hash(k, 5, 5) - 0.5), z: c + (hash(k, 6, 5) - 0.5) * 1.3 });
      }
    }
    return list;
  }

  const stageOf = (info, style, decorList) => {
    const field = () => fieldOf(info);
    return { makeField: field, decorList, bakeSteps: (sun) => bakeWith(field(), sun, style) };
  };
  F.STAGES.ruins = stageOf(ruinsInfo, RUINS_STYLE, ruinsDecor);
  F.STAGES.temple = stageOf(templeInfo, TEMPLE_STYLE, templeDecor);
})(window);
