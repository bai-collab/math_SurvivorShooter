/*
 * 把立體像素模型「烤」成 8 方向精靈圖，外加一張照太陽方向落在地面的影子圖。只用 canvas，不靠 three.js。
 * 模型：{ name, frames, build(frame) } ，build 回傳一串幾何零件（見 sprite-models.js 的 Parts）。
 * 零件座標：x 角色面向鏡頭時的畫面右邊、y 角色正前方、z 往上；腳下中心是原點。
 * 烤圖倍率 k：一個零件座標單位 = k 個立體像素 = 精靈圖上 k 點。
 *
 * 方向（畫面上的方向）：0 右、1 右下、2 下（正面）、3 左下、4 左、5 左上、6 上（背面）、7 右上。
 * 投影和遊戲鏡頭一樣（正交，仰角 atan(18/24)）：地面深度縮成 0.6、高度縮成 0.8。
 * bakeSteps 是分批版本：每畫完一個方向的一格就交出控制權，畫面不會卡住。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const DIRS = ['右', '右下', '下', '左下', '左', '左上', '上', '右上'];
  const OUTLINE = [24, 18, 42];
  const COOL = [46, 38, 84];
  const WARM = [255, 232, 180];
  const VIEW = [0, -0.6, -0.8];
  const UP = [0, 0.8, -0.6];

  // 太陽在畫面左上方、稍微偏向鏡頭（世界座標 X 右、Y 上、Z 朝鏡頭）。影子落向右邊、略往後。
  const SUN = (() => { const s = [-0.62, 0.7, 0.34]; const l = Math.hypot(...s); return s.map((v) => v / l); })();

  const STEPS = [[0.42, COOL, 0.36], [0.64, COOL, 0.18], [0.85, COOL, 0.05], [1.0, WARM, 0.0], [1.14, WARM, 0.26]];
  function rampOf(rgb) {
    return STEPS.map(([m, tint, k]) => rgb.map((v, i) => Math.max(0, Math.min(255, Math.round(v * m + (tint[i] - v * m) * k)))));
  }

  const palette = [null];
  /** 註冊一個顏色。glow：不打光（眼睛、面罩、燈）；pri：縮小時優先保留（小五官）。 */
  function color(r, g, b, opt = {}) {
    const c = { id: palette.length, rgb: [r, g, b], ramp: rampOf([r, g, b]), glow: !!opt.glow, pri: !!opt.pri };
    palette.push(c);
    return c;
  }

  /* ---------- 零件 → 立體像素格 ---------- */
  function voxelize(parts, k) {
    let mx = 1, my = 1, mz = 1;
    for (const p of parts) {
      if (p.erase) continue;
      const b = p.box;
      mx = Math.max(mx, Math.abs(b[0]), Math.abs(b[1]));
      my = Math.max(my, Math.abs(b[2]), Math.abs(b[3]));
      mz = Math.max(mz, b[5]);
    }
    const W = Math.ceil(mx * k) * 2 + 4, D = Math.ceil(my * k) * 2 + 4, H = Math.ceil(mz * k) + 2;
    const grid = new Uint16Array(W * D * H);
    const lo = [W, D, H], hi = [0, 0, 0];
    const thin = 0.56 / k; // 比一個立體像素還薄的零件補到看得見
    for (const p of parts) {
      let [x0, x1, y0, y1, z0, z1] = p.box;
      const grow = (a, b) => { const c = (a + b) / 2, h = Math.max((b - a) / 2, thin); return [c - h, c + h]; };
      [x0, x1] = grow(x0, x1); [y0, y1] = grow(y0, y1); [z0, z1] = grow(z0, z1);
      const ix0 = Math.max(0, Math.floor(x0 * k + W / 2 - 0.5)), ix1 = Math.min(W - 1, Math.ceil(x1 * k + W / 2));
      const iy0 = Math.max(0, Math.floor(y0 * k + D / 2 - 0.5)), iy1 = Math.min(D - 1, Math.ceil(y1 * k + D / 2));
      const iz0 = Math.max(0, Math.floor(z0 * k - 0.5)), iz1 = Math.min(H - 1, Math.ceil(z1 * k));
      for (let iz = iz0; iz <= iz1; iz++) {
        const z = (iz + 0.5) / k;
        for (let iy = iy0; iy <= iy1; iy++) {
          const y = (iy + 0.5 - D / 2) / k;
          for (let ix = ix0; ix <= ix1; ix++) {
            const x = (ix + 0.5 - W / 2) / k;
            const c = p.test(x, y, z, thin);
            if (!c) continue;
            grid[(iz * D + iy) * W + ix] = p.erase ? 0 : c.id;
          }
        }
      }
    }
    const surf = [];
    for (let z = 0, i = 0; z < H; z++) {
      for (let y = 0; y < D; y++) {
        for (let x = 0; x < W; x++, i++) {
          if (!grid[i]) continue;
          if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z;
          if (x + 1 > hi[0]) hi[0] = x + 1; if (y + 1 > hi[1]) hi[1] = y + 1; if (z + 1 > hi[2]) hi[2] = z + 1;
          if (!x || !y || x === W - 1 || y === D - 1 || z === H - 1 || !grid[i - 1] || !grid[i + 1] || !grid[i - W] || !grid[i + W] || !grid[i + W * D] || (z && !grid[i - W * D])) surf.push(x, y, z);
        }
      }
    }
    return { grid, lo, hi, W, D, H, surf, normals: new Map() };
  }

  const filled = (v, x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < v.W && y < v.D && z < v.H && v.grid[(z * v.D + y) * v.W + x] !== 0;

  function surface(v, x, y, z) {
    const key = (z * v.D + y) * v.W + x;
    let s = v.normals.get(key);
    if (s) return s;
    let nx = 0, ny = 0, nz = 0;
    for (let c = -2; c <= 2; c++) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (!filled(v, x + a, y + b, z + c)) { nx += a; ny += b; nz += c; }
    const l = Math.hypot(nx, ny, nz);
    if (l > 0.001) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 0; nz = 1; }
    let open = 0, all = 0;
    for (let c = -2; c <= 2; c++) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      if (a * nx + b * ny + c * nz > 0.6) { all++; if (!filled(v, x + a, y + b, z + c)) open++; }
    }
    s = [nx, ny, nz, all ? open / all : 1];
    v.normals.set(key, s);
    return s;
  }

  // 沿射線走格子（DDA）
  function cast(v, ox, oy, oz, dx, dy, dz, out) {
    const { lo, hi } = v;
    let t0 = 0, t1 = 1e9, p, q;
    if (dx > 1e-9 || dx < -1e-9) {
      p = (lo[0] - ox) / dx; q = (hi[0] - ox) / dx;
      if (p > q) { if (q > t0) t0 = q; if (p < t1) t1 = p; } else { if (p > t0) t0 = p; if (q < t1) t1 = q; }
    } else if (ox < lo[0] || ox >= hi[0]) return false;
    if (dy > 1e-9 || dy < -1e-9) {
      p = (lo[1] - oy) / dy; q = (hi[1] - oy) / dy;
      if (p > q) { if (q > t0) t0 = q; if (p < t1) t1 = p; } else { if (p > t0) t0 = p; if (q < t1) t1 = q; }
    } else if (oy < lo[1] || oy >= hi[1]) return false;
    if (dz > 1e-9 || dz < -1e-9) {
      p = (lo[2] - oz) / dz; q = (hi[2] - oz) / dz;
      if (p > q) { if (q > t0) t0 = q; if (p < t1) t1 = p; } else { if (p > t0) t0 = p; if (q < t1) t1 = q; }
    } else if (oz < lo[2] || oz >= hi[2]) return false;
    if (t0 >= t1) return false;
    const t = t0 + 1e-6;
    let x = Math.floor(ox + dx * t), y = Math.floor(oy + dy * t), z = Math.floor(oz + dz * t);
    x = Math.max(lo[0], Math.min(hi[0] - 1, x));
    y = Math.max(lo[1], Math.min(hi[1] - 1, y));
    z = Math.max(lo[2], Math.min(hi[2] - 1, z));
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const kx = Math.abs(dx) < 1e-9 ? 1e9 : Math.abs(1 / dx);
    const ky = Math.abs(dy) < 1e-9 ? 1e9 : Math.abs(1 / dy);
    const kz = Math.abs(dz) < 1e-9 ? 1e9 : Math.abs(1 / dz);
    let mx = kx === 1e9 ? 1e9 : (x + (dx > 0 ? 1 : 0) - ox) / dx;
    let my = ky === 1e9 ? 1e9 : (y + (dy > 0 ? 1 : 0) - oy) / dy;
    let mz = kz === 1e9 ? 1e9 : (z + (dz > 0 ? 1 : 0) - oz) / dz;
    let at = t0;
    const { grid, W, D } = v;
    for (;;) {
      if (grid[(z * D + y) * W + x]) { out[0] = x; out[1] = y; out[2] = z; out[3] = at; return true; }
      if (mx <= my && mx <= mz) { x += sx; at = mx; mx += kx; if (x < lo[0] || x >= hi[0]) return false; }
      else if (my <= mz) { y += sy; at = my; my += ky; if (y < lo[1] || y >= hi[1]) return false; }
      else { z += sz; at = mz; mz += kz; if (z < lo[2] || z >= hi[2]) return false; }
    }
  }

  const OFFSETS = [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]];

  function renderCell(v, dir, box, edge) {
    const th = dir * Math.PI / 4;
    const s = Math.sin(th), c = Math.cos(th);
    const toModel = (X, Y, Z) => [X * s - Z * c, X * c + Z * s, Y];
    const sun = toModel(...SUN), view = toModel(...VIEW), up = toModel(...UP), right = toModel(1, 0, 0);
    const { w, h, ax, ay } = box;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const depth = new Float32Array(w * h).fill(1e9);
    const keep = new Uint8Array(w * h);
    const FAR = 600;
    const shadowCache = new Map();
    const hit = [0, 0, 0, 0], sh = [0, 0, 0, 0];
    const keys = [0, 0, 0, 0], weights = [0, 0, 0, 0], depths = [0, 0, 0, 0];
    // 只掃模型投影到的範圍
    let px0 = w, px1 = 0, py0 = h, py1 = 0;
    for (const X of [v.lo[0], v.hi[0]]) for (const Y of [v.lo[1], v.hi[1]]) for (const Z of [v.lo[2], v.hi[2]]) {
      const x = X - v.W / 2, y = Y - v.D / 2;
      const u = x * right[0] + y * right[1] + Z * right[2], q = x * up[0] + y * up[1] + Z * up[2];
      px0 = Math.min(px0, Math.floor(ax + u)); px1 = Math.max(px1, Math.ceil(ax + u));
      py0 = Math.min(py0, Math.floor(ay - q)); py1 = Math.max(py1, Math.ceil(ay - q));
    }
    for (let py = Math.max(0, py0); py < Math.min(h, py1); py++) {
      for (let px = Math.max(0, px0); px < Math.min(w, px1); px++) {
        let n = 0, hits = 0;
        for (let k = 0; k < 4; k++) {
          const u = px + OFFSETS[k][0] - ax, q = ay - (py + OFFSETS[k][1]);
          const ox = right[0] * u + up[0] * q - view[0] * FAR + v.W / 2;
          const oy = right[1] * u + up[1] * q - view[1] * FAR + v.D / 2;
          const oz = right[2] * u + up[2] * q - view[2] * FAR;
          if (!cast(v, ox, oy, oz, view[0], view[1], view[2], hit)) continue;
          hits++;
          const [x, y, z, t] = hit;
          const col = palette[v.grid[(z * v.D + y) * v.W + x]];
          let level = 3;
          if (!col.glow) {
            const sf = surface(v, x, y, z);
            const nl = sf[0] * sun[0] + sf[1] * sun[1] + sf[2] * sun[2];
            level = nl > 0.74 ? 4 : nl > 0.16 ? 3 : nl > -0.3 ? 2 : 1;
            if (level >= 3) {
              const id = (z * v.D + y) * v.W + x;
              let dark = shadowCache.get(id);
              if (dark === undefined) {
                dark = cast(v, x + 0.5 + sf[0] * 1.4 + sun[0], y + 0.5 + sf[1] * 1.4 + sun[1], z + 0.5 + sf[2] * 1.4 + sun[2], sun[0], sun[1], sun[2], sh);
                shadowCache.set(id, dark);
              }
              if (dark) level -= 1;
            }
            if (sf[3] < 0.42) level -= 1;
            if (level < 0) level = 0;
          }
          const key = col.id * 8 + level;
          let j = 0;
          while (j < n && keys[j] !== key) j++;
          if (j === n) { keys[n] = key; weights[n] = 0; depths[n] = t; n++; }
          weights[j] += col.pri ? 1.9 : 1;
          if (t < depths[j]) depths[j] = t;
        }
        if (hits < 2) continue;
        let best = 0;
        for (let j = 1; j < n; j++) if (weights[j] > weights[best]) best = j;
        const col = palette[keys[best] >> 3];
        const rgb = col.ramp[keys[best] & 7];
        const i = py * w + px;
        rgba[i * 4] = rgb[0]; rgba[i * 4 + 1] = rgb[1]; rgba[i * 4 + 2] = rgb[2]; rgba[i * 4 + 3] = 255;
        depth[i] = depths[best];
        keep[i] = col.glow || col.pri ? 1 : 0;
      }
    }
    tidy(rgba, keep, w, h);
    dropSpecks(rgba, w, h);
    if (edge) outline(rgba, depth, keep, w, h);
    return rgba;
  }

  function tidy(rgba, keep, w, h) {
    const src = new Uint32Array(rgba.buffer.slice(0));
    const out = new Uint32Array(rgba.buffer);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!src[i] || keep[i]) continue;
        const a = src[i - 1], b = src[i + 1], c = src[i - w], d = src[i + w];
        if (a === src[i] || b === src[i] || c === src[i] || d === src[i]) continue;
        const best = a && (a === b || a === c || a === d) ? a : b && (b === c || b === d) ? b : c && c === d ? c : 0;
        if (best) out[i] = best;
      }
    }
  }

  // 拿掉和主體分開的小碎塊（3 點以下）
  function dropSpecks(rgba, w, h) {
    const seen = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      if (seen[i] || !rgba[i * 4 + 3]) continue;
      const part = [i];
      seen[i] = 1;
      for (let n = 0; n < part.length; n++) {
        const j = part[n], x = j % w, y = (j / w) | 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const X = x + a, Y = y + b, q = Y * w + X;
          if (X >= 0 && Y >= 0 && X < w && Y < h && !seen[q] && rgba[q * 4 + 3]) { seen[q] = 1; part.push(q); }
        }
      }
      if (part.length <= 3) for (const j of part) rgba[j * 4 + 3] = 0;
    }
  }

  function outline(rgba, depth, keep, w, h) {
    const solid = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) solid[i] = rgba[i * 4 + 3] ? 1 : 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const l = x > 0 ? i - 1 : -1, r = x < w - 1 ? i + 1 : -1, u = y > 0 ? i - w : -1, d = y < h - 1 ? i + w : -1;
        if (!solid[i]) {
          if ((l >= 0 && solid[l]) || (r >= 0 && solid[r]) || (u >= 0 && solid[u]) || (d >= 0 && solid[d])) {
            rgba[i * 4] = OUTLINE[0]; rgba[i * 4 + 1] = OUTLINE[1]; rgba[i * 4 + 2] = OUTLINE[2]; rgba[i * 4 + 3] = 255;
          }
        } else if (!keep[i] && [l, r, u, d].some((j) => j >= 0 && solid[j] && depth[i] - depth[j] > 3.4)) {
          rgba[i * 4] *= 0.6; rgba[i * 4 + 1] *= 0.58; rgba[i * 4 + 2] *= 0.68;
        }
      }
    }
  }

  // 影子：每個表面立體像素沿太陽方向投到地面，記下「蓋住這一點的最高高度」。回傳以腳下為原點的稀疏點
  function castGround(v, dir) {
    const th = dir * Math.PI / 4, s = Math.sin(th), c = Math.cos(th);
    const sun = [SUN[0] * s - SUN[2] * c, SUN[0] * c + SUN[2] * s, SUN[1]];
    const kx = sun[0] / sun[2], ky = sun[1] / sun[2];
    const R = 260, map = new Uint8Array(R * R * 4), size = R * 2;
    let x0 = R, x1 = -R, y0 = R, y1 = -R;
    const { surf, W, D } = v;
    for (let i = 0; i < surf.length; i += 3) {
      for (let n = 0; n < 4; n++) {
        const h = surf[i + 2] + 0.6;
        const mx = surf[i] + (n & 1 ? 0.75 : 0.25) - W / 2 - kx * h;
        const my = surf[i + 1] + (n & 2 ? 0.75 : 0.25) - D / 2 - ky * h;
        const X = Math.floor(mx * s + my * c), Y = Math.floor((-mx * c + my * s) * 0.6);
        if (X < -R || X >= R || Y < -R || Y >= R) continue;
        const k = (Y + R) * size + X + R;
        const val = Math.max(1, Math.min(255, Math.round(h)));
        if (val > map[k]) map[k] = val;
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
    }
    // 補單點破洞
    const add = [];
    for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) {
      const k = (y + R) * size + x + R;
      if (map[k]) continue;
      const near = [map[k - 1], map[k + 1], map[k - size], map[k + size]].filter(Boolean);
      if (near.length >= 3) add.push(k, Math.max(...near));
    }
    for (let i = 0; i < add.length; i += 2) map[add[i]] = add[i + 1];
    return { map, R, size, x0, x1, y0, y1 };
  }

  function sheetCanvas(cells, cellW, cellH, frames, rows) {
    const canvas = document.createElement('canvas');
    canvas.width = cellW * frames;
    canvas.height = cellH * rows;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const sheet = ctx.createImageData(canvas.width, canvas.height);
    cells.forEach((cell, n) => {
      const row = Math.floor(n / frames), f = n % frames;
      for (let y = 0; y < cellH; y++) sheet.data.set(cell.subarray(y * cellW * 4, (y + 1) * cellW * 4), ((row * cellH + y) * canvas.width + f * cellW) * 4);
    });
    ctx.putImageData(sheet, 0, 0);
    return canvas;
  }

  /**
   * 回傳 { canvas, cellW, cellH, anchorX, anchorY, shadow:{canvas, cellW, cellH, anchorX, anchorY}, frames, dirs, ms }
   * 橫排是走路格、直排是方向；anchor 是腳下中心在格子裡的像素位置。
   */
  function* bakeSteps(model, opt = {}) {
    const k = opt.k || 1;
    const frames = model.frames || 1;
    const dirs = opt.dirs || [0, 1, 2, 3, 4, 5, 6, 7];
    // 格子四周留的空白（外框光暈需要比較寬）
    const margin = opt.margin || 1;
    const cells = [], grounds = [];
    let box = null;
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    let sx0 = 1e9, sx1 = -1e9, sy0 = 1e9, sy1 = -1e9;
    for (let f = 0; f < frames; f++) {
      const v = voxelize(model.build(f), k); // 切成小方塊本身就要一段時間（大頭目最久），切完先讓出一次
      yield;
      const r = Math.ceil(Math.hypot(v.W, v.D) / 2) + 2;
      const top = Math.ceil(v.H * 0.8 + r * 0.6) + 3, bottom = Math.ceil(r * 0.6) + 3;
      const b = { w: r * 2 + 4, h: top + bottom, ax: r + 2, ay: top };
      for (let row = 0; row < dirs.length; row++) {
        const rgba = renderCell(v, dirs[row], b, opt.outline !== false);
        cells[row * frames + f] = { rgba, b };
        for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
          if (!rgba[(y * b.w + x) * 4 + 3]) continue;
          const X = x - b.ax, Y = y - b.ay;
          if (X < minX) minX = X; if (X > maxX) maxX = X; if (Y < minY) minY = Y; if (Y > maxY) maxY = Y;
        }
        const g = castGround(v, dirs[row]);
        grounds[row * frames + f] = g;
        sx0 = Math.min(sx0, g.x0); sx1 = Math.max(sx1, g.x1); sy0 = Math.min(sy0, g.y0); sy1 = Math.max(sy1, g.y1);
        yield;
      }
      box = b;
    }
    const cellW = maxX - minX + 1 + margin * 2, cellH = maxY - minY + 1 + margin * 2, anchorX = margin - minX, anchorY = margin - minY;
    const cropped = cells.map(({ rgba, b }) => {
      const out = new Uint8ClampedArray(cellW * cellH * 4);
      for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
        const X = x - anchorX + b.ax, Y = y - anchorY + b.ay;
        if (X < 0 || Y < 0 || X >= b.w || Y >= b.h) continue;
        const from = (Y * b.w + X) * 4;
        out.set(rgba.subarray(from, from + 4), (y * cellW + x) * 4);
      }
      return out;
    });
    const sW = sx1 - sx0 + 1, sH = sy1 - sy0 + 1;
    const shadowCells = grounds.map((g) => {
      const out = new Uint8ClampedArray(sW * sH * 4);
      for (let y = 0; y < sH; y++) for (let x = 0; x < sW; x++) {
        const val = g.map[(y + sy0 + g.R) * g.size + x + sx0 + g.R];
        if (val) { const i = (y * sW + x) * 4; out[i] = val; out[i + 3] = 255; }
      }
      return out;
    });
    return {
      canvas: sheetCanvas(cropped, cellW, cellH, frames, dirs.length), cellW, cellH, anchorX, anchorY,
      shadow: { canvas: sheetCanvas(shadowCells, sW, sH, frames, dirs.length), cellW: sW, cellH: sH, anchorX: -sx0, anchorY: -sy0 },
      frames, dirs, name: model.name,
    };
  }

  function bake(model, opt) {
    const it = bakeSteps(model, opt);
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  }

  // 菁英怪外框光暈：整張精靈圖的剪影往外擴 2 點，塗成白色（顏色由畫面上的色調決定）
  function silhouette(sheet) {
    const c = document.createElement('canvas');
    c.width = sheet.canvas.width;
    c.height = sheet.canvas.height;
    const ctx = c.getContext('2d');
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.drawImage(sheet.canvas, dx, dy);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  PGS.SpriteBake = { DIRS, SUN, color, rampOf, bake, bakeSteps, silhouette };
})(window);
