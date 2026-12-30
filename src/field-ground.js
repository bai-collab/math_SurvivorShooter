/*
 * 第 1 關的立體地面：一塊 40×40 世界單位、可以無限重複拼接的地面磚。
 * 高低（田埂凸起、水窪凹下、田土有厚薄）只是外觀，不影響走路、碰撞和任何數值。
 * 上半部是純計算（地形高低、花草稻株的位置），畫面抬高角色和測試都用它；下半部把地面畫成圖。
 * 改自 workspace 的 v2 小樣（ground.js、stage.js），田埂改疏、磚加大一倍。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const PERIOD = 40;
  const TPU = 14; // 一個世界單位橫向幾個像素（和精靈圖同一種像素大小）
  const SIN = 0.6; // 鏡頭俯角：地面縱深在畫面上縮成 0.6
  const COS = 0.8; // 高度在畫面上縮成 0.8
  const mod = (a, n) => a - Math.floor(a / n) * n; // 比 % 快很多，烤地面要用上百萬次
  const hash = (a, b, c = 0) => {
    let n = (Math.imul(a + 101, 374761393) + Math.imul(b + 57, 668265263) + Math.imul(c + 13, 1440662683)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  // 會重複的平滑雜訊（一個週期分 cells 格）
  function noise(x, z, cells, seed) {
    const fx = (mod(x, PERIOD) / PERIOD) * cells, fz = (mod(z, PERIOD) / PERIOD) * cells;
    const ix = Math.floor(fx), iz = Math.floor(fz), a = fx - ix, b = fz - iz;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    const h = (i, j) => hash(mod(i, cells), mod(j, cells), seed);
    return (h(ix, iz) * (1 - u) + h(ix + 1, iz) * u) * (1 - v) + (h(ix, iz + 1) * (1 - u) + h(ix + 1, iz + 1) * u) * v;
  }
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const wrapDist = (a, b) => { const d = mod(a - b, PERIOD); return Math.min(d, PERIOD - d); };

  // 橫向田埂在 z＝7＋k×(40/3)，分成三排；每一排兩道直向田埂的位置不同（像砌磚一樣錯開）。
  // 玩家開局（原點）在第三排中央的寬草地上。
  const RIDGE_AT = 7;
  const BAND_H = PERIOD / 3;
  const BANDS = [
    { from: -5, to: 13, wet: true },
    { from: 4, to: 23, wet: true },
    { from: -13, to: 11, wet: false },
  ];
  // 裝飾水窪（走得過去，不減速）：世界座標中心與半徑，每 40×80 單位一個
  const POND = { x: -7.5, z: -1.2, rx: 2.9, rz: 2.3, px: PERIOD, pz: PERIOD * 2 };
  const LOWEST_FEET = -0.12;

  function makeField(pond = POND) {
    const bandIndex = (z) => Math.floor(mod(z - RIDGE_AT, PERIOD) / BAND_H) % BANDS.length;
    const paddy = (x, z) => {
      const b = BANDS[bandIndex(z)];
      return (mod(x - b.from, PERIOD) < b.to - b.from) === b.wet;
    };
    const ridgeDist = (x, z) => {
      const b = BANDS[bandIndex(z)];
      const along = mod(z - RIDGE_AT, PERIOD) % BAND_H;
      return Math.min(along, BAND_H - along, wrapDist(x, b.from), wrapDist(x, b.to));
    };
    const pondAt = (x, z) => {
      if (!pond) return 9;
      const dx = mod(x - pond.x + pond.px / 2, pond.px) - pond.px / 2;
      const dz = mod(z - pond.z + pond.pz / 2, pond.pz) - pond.pz / 2;
      if (Math.abs(dx) > pond.rx * 2 || Math.abs(dz) > pond.rz * 2) return 9;
      const a = Math.atan2(dz, dx);
      return Math.hypot(dx / pond.rx, dz / pond.rz) * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5));
    };
    function info(x, z) {
      const p = pondAt(x, z);
      if (p < 1) return { h: -0.34, kind: 'water', p };
      const d = ridgeDist(x, z);
      const rim = 1 - smooth(0.62, 0.86, d);
      let h = 0, kind = 'grass';
      if (rim > 0) { h = 0.62 * rim + (noise(x, z, 80, 3) - 0.5) * 0.07; kind = d < 0.5 ? 'ridge' : 'fringe'; }
      else if (paddy(x, z)) { kind = 'paddy'; h = -0.13 + (mod(x, 1.25) < 0.55 ? 0.08 : 0) + (noise(x, z, 96, 5) - 0.5) * 0.05; }
      else h = (noise(x, z, 32, 1) - 0.5) * 0.22 + (noise(x, z, 100, 2) - 0.5) * 0.08;
      if (p < 1.4) { h = Math.min(h, -0.34 + (p - 1) * 0.95); if (p < 1.18) kind = 'bank'; }
      return { h, kind, p };
    }
    const height = (x, z) => info(x, z).h;
    const lift = makeLift(info, pond ? pond.pz : PERIOD);
    return { info, height, lift, paddy, pondAt, ridgeDist };
  }

  // 角色、子彈、掉落物等抬高多少（世界單位）。水窪和水田只略沉一點，免得看起來陷進地裡。
  // 每格畫面要查上千次，所以每 1/8 單位記一次（第一次用到才算）；depth 是地形在前後方向多久重複一次
  function makeLift(info, depth = PERIOD) {
    const RES = 8;
    const cols = PERIOD * RES, rows = depth * RES;
    const table = new Float32Array(cols * rows).fill(NaN);
    return (x, z) => {
      const i = mod(Math.floor(x * RES), cols), j = mod(Math.floor(z * RES), rows);
      const k = j * cols + i;
      if (Number.isNaN(table[k])) table[k] = Math.max(LOWEST_FEET, info((i + 0.5) / RES, (j + 0.5) / RES).h);
      return table[k];
    };
  }

  /* ---------- 地面上的花草石頭稻株（一個 40×40 週期的清單，世界座標） ---------- */
  function decorList(field) {
    const list = [];
    const N = 18;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const cell = PERIOD / N;
        const x = (gx + 0.15 + hash(gx, gz) * 0.7) * cell, z = (gz + 0.15 + hash(gz + 31, gx + 7) * 0.7) * cell;
        if (hash(gx + 3, gz + 91) > 0.3 || field.paddy(x, z) || field.pondAt(x, z) < 1.35 || field.ridgeDist(x, z) < 0.9) continue;
        const r = hash(gx + 17, gz + 5);
        list.push({ type: r < 0.46 ? 'grass' : r < 0.74 ? 'flowers' : 'stone', x, z });
      }
    }
    for (let z = 0.9; z < PERIOD; z += 2.5) {
      for (let x = 0.65; x < PERIOD; x += 2.5) {
        if (!field.paddy(x, z) || field.ridgeDist(x, z) < 1.3 || field.pondAt(x, z) < 1.3) continue;
        const i = Math.round(x * 10), k = Math.round(z * 10);
        if (hash(i + 5, k) < 0.2) continue;
        list.push({ type: 'rice', x: x + (hash(i, k) - 0.5) * 0.9, z: z + (hash(k, i + 9) - 0.5) * 0.9 });
      }
    }
    return list;
  }

  // 在指定範圍裡把週期清單鋪滿；每一塊磚各挑掉一部分，看起來才不像壁紙
  function visibleDecor(field, list, cx, cz, hw, hz, out = []) {
    for (let j = Math.floor((cz - hz) / PERIOD); j <= Math.floor((cz + hz) / PERIOD); j++) {
      for (let i = Math.floor((cx - hw) / PERIOD); i <= Math.floor((cx + hw) / PERIOD); i++) {
        for (const d of list) {
          const x = d.x + i * PERIOD, z = d.z + j * PERIOD;
          if (Math.abs(x - cx) >= hw || Math.abs(z - cz) >= hz) continue;
          if (d.type !== 'rice' && hash(i * 31 + j, Math.round(d.x * 13 + d.z * 7)) < 0.4) continue;
          if (field.pondAt(x, z) < 1.3) continue;
          out.push({ type: d.type, x, z });
        }
      }
    }
    return out;
  }

  /* ---------- 把地面畫成圖 ---------- */
  const R = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  // 草地、泥土、水的顏色取自像素小島
  const COL = {
    grass: ['#4c8a41', '#5a9c49', '#64a851'].map(R), grassLight: R('#7dbc5c'), grassDark: R('#3f7a3a'),
    path: ['#d2b57a', '#ccac70', '#d9bd84'].map(R), soil: ['#6e4a32', '#7b5438', '#82593b'].map(R), stone: R('#91919b'),
    mud: ['#5f7a45', '#66824a', '#6e8a4e'].map(R), furrow: ['#6f9049', '#78994d'].map(R), paddyWater: ['#5b9386', '#649e8e'].map(R),
    water: ['#3f8fbd', '#4a9fca', '#63b4d8'].map(R), rim: R('#8fd0dc'), glint: R('#d8f4fa'), bank: R('#b09a66'),
    petal: ['#f4d35e', '#f28482', '#ffffff', '#c9a2e8'].map(R),
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const KINDS = ['grass', 'ridge', 'fringe', 'paddy', 'water', 'bank'];

  // 第 1 關的上色。畫法只要回答：這一點是什麼顏色（col）、第 2 幀換成什麼（alt）、亮度（light）、要不要算坡度明暗（flat＝不算）。
  const MEADOW_STYLE = {
    kinds: KINDS,
    paint(out, inf, wall, x, z, y, top, i, j) {
      const kind = KINDS.indexOf(inf.kind);
      const n2 = hash(i >> 1, j >> 1, 1), n1 = hash(i, j, 2);
      let col, alt = null, light = 1;
      if (wall) {
        col = COL.soil[n2 > 0.66 ? 2 : n2 > 0.33 ? 1 : 0];
        if (n1 > 0.93) col = COL.stone;
        if (top - y < 0.1 && inf.kind !== 'water') col = COL.grass[2];
        light = 0.82;
      } else if (kind === 4) {
        const base = inf.p > 0.82 ? COL.rim : COL.water[n2 > 0.7 ? 2 : n2 > 0.25 ? 1 : 0];
        col = inf.p < 0.8 && hash(i >> 2, j, 9) > 0.975 ? COL.glint : base;
        alt = inf.p < 0.8 && hash((i + 3) >> 2, j, 9) > 0.975 ? COL.glint : base;
      } else if (kind === 1) {
        col = COL.path[n2 > 0.66 ? 2 : n2 > 0.33 ? 1 : 0];
        if (n1 > 0.95) col = COL.soil[2];
        if (n1 < 0.04) col = COL.grass[1];
      } else if (kind === 2) {
        col = inf.h > 0.44 || inf.h < 0.07 ? COL.grass[n2 > 0.55 ? 2 : 1] : COL.soil[n2 > 0.6 ? 2 : n2 > 0.25 ? 1 : 0];
        if (inf.h >= 0.07 && inf.h <= 0.44 && n1 > 0.94) col = COL.stone;
      } else if (kind === 3) {
        if (inf.h > -0.085) col = COL.furrow[n2 > 0.5 ? 1 : 0];
        else if (noise(x, z, 48, 8) > 0.52) {
          const base = COL.paddyWater[n2 > 0.7 ? 1 : 0];
          col = hash(i >> 2, j, 6) > 0.97 ? COL.rim : base;
          alt = hash((i + 2) >> 2, j, 6) > 0.97 ? COL.rim : base;
        } else col = COL.mud[n2 > 0.6 ? 2 : n2 > 0.3 ? 1 : 0];
      } else if (kind === 5) {
        col = n1 > 0.85 ? COL.stone : n2 > 0.5 ? COL.bank : COL.soil[2];
      } else {
        const tone = noise(x, z, 18, 4) * 0.75 + noise(x, z, 48, 11) * 0.25 + (n2 - 0.5) * 0.08;
        col = COL.grass[tone > 0.62 ? 2 : tone > 0.38 ? 1 : 0];
        const blade = hash(i, j >> 1, 7);
        if (blade > 0.987) col = COL.grassLight;
        else if (blade < 0.018) col = COL.grassDark;
        if (hash(i >> 1, j >> 1, 31) > 0.9975) col = COL.petal[Math.floor(n1 * 4)];
      }
      out.col = col;
      out.alt = alt;
      out.light = light;
      out.flat = wall || kind === 4;
    },
  };

  // 分批畫一塊長方形地面（兩格水面動畫）。pixel(i, j) 給出像素的地面座標；only 只留水窪那一圈，其餘透明
  function* renderSteps(field, sun, w, h, pixel, only, style = MEADOW_STYLE) {
    const kinds_ = style.kinds;
    const out = {};
    // 大塊地面先把地形記成表（每單位 10 格），逐像素查表；水窪那一小塊直接算
    const N = only ? 0 : PERIOD * 10;
    const table = new Float32Array(N * N), kinds = new Uint8Array(N * N);
    const topOf = (inf) => (inf.kind === 'water' ? -0.14 : inf.h); // 水面比水底高
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const inf = field.info(((i + 0.5) / N) * PERIOD, ((j + 0.5) / N) * PERIOD);
        table[j * N + i] = inf.h;
        kinds[j * N + i] = kinds_.indexOf(inf.kind);
      }
      if (j % 24 === 23) yield;
    }
    // 查表座標一律先加一個週期變成正數，整數取餘數最快
    const at = (x, z) => ((((z + PERIOD) * 10) | 0) % N) * N + ((((x + PERIOD) * 10) | 0) % N);
    const heightAt = only ? field.height : (x, z) => table[at(x, z)];
    const topAt = only ? (x, z) => topOf(field.info(x, z)) : heightAt; // 大塊地面沒有水面
    const sunLen = Math.hypot(sun[0], sun[2]), sunSlope = sun[1] / sunLen;

    const images = [new ImageData(w, h), new ImageData(w, h)];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const [sx, sy] = pixel(i, j);
        if (only && field.pondAt(sx, sy / SIN) > 2) continue;
        // 沿著視線往下找地面：先大步、碰到了退回一步再小步
        let x = sx, z = 0, y = 0.72, top = 0;
        while (y > -0.47 && topAt(x, (sy + y * COS) / SIN) < y) y -= 0.112;
        y = Math.min(0.72, y + 0.112);
        for (; ; y -= 0.028) {
          z = (sy + y * COS) / SIN;
          top = topAt(x, z);
          if (top >= y || y <= -0.47) break;
        }
        let inf;
        if (only) {
          inf = field.info(x, z);
          if (inf.p >= 1.2) continue;
        } else {
          const n = at(x, z);
          inf = { h: table[n], kind: kinds_[kinds[n]], p: 9 };
        }
        const wall = top - y > 0.075; // 打到的是直立的側面
        style.paint(out, inf, wall, x, z, y, top, i, j);
        const { col, alt } = out;
        let { light } = out;
        if (!out.flat) {
          // 坡度明暗
          const e = 0.08;
          const nx = (heightAt(x - e, z) - heightAt(x + e, z)) / (2 * e), nz = (heightAt(x, z - e) - heightAt(x, z + e)) / (2 * e);
          const dot = (nx * sun[0] + sun[1] + nz * sun[2]) / Math.hypot(nx, 1, nz);
          const k = (dot - sun[1]) * 1.1;
          light = 1 + (k > 0.12 ? 0.13 : k < -0.3 ? -0.28 : k < -0.1 ? -0.14 : k + (BAYER[(j & 3) * 4 + (i & 3)] - 0.5) * 0.08 > 0.05 ? 0.06 : 0);
        }
        // 地面自己的影子：往太陽走，有沒有比較高的東西擋住
        let shade = false;
        for (let t = 0.12; t < 1.3; t += 0.12) {
          if (heightAt(x + (sun[0] / sunLen) * t, z + (sun[2] / sunLen) * t) > y + t * sunSlope + 0.02) { shade = true; break; }
        }
        const o = (j * w + i) * 4;
        for (let frame = 0; frame < 2; frame++) {
          const d = images[frame].data, c = frame && alt ? alt : col;
          d[o] = c[0] * light * (shade ? 0.62 : 1);
          d[o + 1] = c[1] * light * (shade ? 0.68 : 1);
          d[o + 2] = c[2] * light * (shade ? 0.86 : 1);
          d[o + 3] = 255;
        }
      }
      if (j % 12 === 11) yield;
    }
    return images.map((image) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').putImageData(image, 0, 0);
      return canvas;
    });
  }

  /** 磚的 (0,0) 對到世界座標 (0,0)。patch 是水窪那一小塊（x, y 是它左上角的像素位置，每 everyX×everyY 重複）。 */
  function* bakeSteps(sun) {
    const w = Math.round(PERIOD * TPU), h = Math.round(PERIOD * TPU * SIN);
    const canvases = yield* renderSteps(makeField(null), sun, w, h, (i, j) => [((i + 0.5) / w) * PERIOD, ((j + 0.5) / h) * PERIOD * SIN], false);
    const x0 = Math.floor((POND.x - POND.rx * 1.5) * TPU), y0 = Math.floor((POND.z - POND.rz * 1.5) * TPU * SIN) - 8;
    const pw = Math.ceil(POND.rx * 3 * TPU), ph = Math.ceil(POND.rz * 3 * TPU * SIN) + 16;
    const patch = yield* renderSteps(makeField(POND), sun, pw, ph, (i, j) => [(x0 + i + 0.5) / TPU, (y0 + j + 0.5) / TPU], true);
    return { canvases, w, h, patch: { canvases: patch, x: x0, y: y0, w: pw, h: ph, everyX: Math.round(POND.px * TPU), everyY: Math.round(POND.pz * TPU * SIN) } };
  }

  PGS.FieldGround = { PERIOD, TPU, SIN, COS, POND, LOWEST_FEET, BAYER, hash, noise, mod, makeField, makeLift, decorList, visibleDecor, renderSteps, bakeSteps };
  // 每一關的地面：makeField / decorList / bakeSteps。第 2、3 關在 field-night.js 加進來
  PGS.FieldGround.STAGES = { meadow: { makeField, decorList, bakeSteps } };
})(window);
