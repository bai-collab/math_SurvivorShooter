/*
 * 探索地圖的 2.5D 畫法：斜投影的房子（看得到屋頂、正面牆、右側牆）、立體的樹、照戰鬥畫面同一個太陽方向的影子。
 * 只管外觀：座標、碰撞、點擊、走路都在 explore.js，這裡只讀。
 *
 * 做法：整張地圖用「底圖像素」畫一次（地圖一個單位＝2 個像素），每個高的東西另存一張小圖和它的腳底線；
 * 每一格畫面只貼鏡頭看得到的那一塊，再疊主角、同學；主角走到高的東西後面時，把那一小塊重貼回去並畫淡淡的輪廓。
 * 放大縮小時先整數倍放大再平滑縮到螢幕，像素才不會有粗有細。
 * 圖還沒準備好或畫失敗時，explore.js 照舊畫法畫。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const ART = 2; // 地圖一個單位畫成幾個像素
  const LEAN = 0.22; // 越高的地方往左偏多少，右側牆才看得到
  // 太陽和戰鬥畫面相同（左上、偏向鏡頭）：高度 1 的東西，影子落在右邊 0.89、往後（畫面往上）0.49
  const SHADOW_X = 0.89;
  const SHADOW_Y = -0.49;
  const SHADE = [0.62, 0.68, 0.86]; // 影子裡的顏色倍率（和戰鬥畫面相同）
  const OUTLINE = [24, 18, 42];

  /* ---------- 顏色 ---------- */
  const rgbOf = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const ramps = new Map();
  // 同戰鬥畫面的五階明暗：0 最暗、3 原色、4 受光
  function R(hex) {
    let r = ramps.get(hex);
    if (!r) { r = PGS.SpriteBake.rampOf(rgbOf(hex)); ramps.set(hex, r); }
    return r;
  }
  const hash = (a, b, c = 0) => {
    let n = (Math.imul(Math.floor(a) + 101, 374761393) + Math.imul(Math.floor(b) + 57, 668265263) + Math.imul(Math.floor(c) + 13, 1440662683)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  function noise(x, y, cell, seed) {
    const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), a = fx - ix, b = fy - iy;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    return (hash(ix, iy, seed) * (1 - u) + hash(ix + 1, iy, seed) * u) * (1 - v) + (hash(ix, iy + 1, seed) * (1 - u) + hash(ix + 1, iy + 1, seed) * u) * v;
  }
  const mod = (a, n) => a - Math.floor(a / n) * n;

  // 草地（校園和社區共用）：三階綠色加草葉和小花。回傳 (x, y, i, j) => 顏色
  let grassColors = null;
  function grassAt(x, y, i, j) {
    if (!grassColors) {
      grassColors = {
        base: ['#4c8a41', '#5a9c49', '#64a851'].map(rgbOf), light: rgbOf('#7dbc5c'), dark: rgbOf('#3f7a3a'),
        petals: ['#f4d35e', '#f28482', '#ffffff', '#c9a2e8'].map(rgbOf),
      };
    }
    const g = grassColors;
    const t = noise(x, y, 23, 4) * 0.7 + noise(x, y, 7, 11) * 0.3 + (hash(i >> 1, j >> 1, 1) - 0.5) * 0.1;
    let c = g.base[t > 0.6 ? 2 : t > 0.38 ? 1 : 0];
    const blade = hash(i, j >> 2, 7);
    if (blade > 0.982) c = g.light;
    else if (blade < 0.024) c = g.dark;
    if (hash(i >> 1, j >> 1, 31) > 0.997) c = g.petals[Math.floor(hash(i, j, 2) * 4)];
    return c;
  }

  /* ---------- 像素畫布（自己掃描填色，邊緣才不會糊） ---------- */
  class Surf {
    constructor(mapW, mapH) {
      this.w = mapW * ART;
      this.h = mapH * ART;
      this.data = new Uint8ClampedArray(this.w * this.h * 4);
      this.reset();
    }

    reset() { this.x0 = this.w; this.y0 = this.h; this.x1 = 0; this.y1 = 0; }

    set(i, j, c) {
      if (i < 0 || j < 0 || i >= this.w || j >= this.h) return;
      const o = (j * this.w + i) * 4, d = this.data;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
      if (i < this.x0) this.x0 = i; if (i >= this.x1) this.x1 = i + 1;
      if (j < this.y0) this.y0 = j; if (j >= this.y1) this.y1 = j + 1;
    }

    // 多邊形（地圖座標）。paint 是顏色，或 (mx, my, i, j) => 顏色／null
    poly(pts, paint) {
      const fn = typeof paint === 'function' ? paint : null;
      let top = 1e9, bottom = -1e9;
      for (const p of pts) { if (p[1] < top) top = p[1]; if (p[1] > bottom) bottom = p[1]; }
      const j0 = Math.max(0, Math.ceil(top * ART - 0.5)), j1 = Math.min(this.h - 1, Math.floor(bottom * ART - 0.5));
      for (let j = j0; j <= j1; j++) {
        const y = (j + 0.5) / ART;
        const xs = [];
        for (let n = 0, m = pts.length - 1; n < pts.length; m = n++) {
          const a = pts[m], b = pts[n];
          if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const i1 = Math.ceil(xs[k + 1] * ART - 0.5);
          for (let i = Math.ceil(xs[k] * ART - 0.5); i < i1; i++) {
            const c = fn ? fn((i + 0.5) / ART, y, i, j) : paint;
            if (c) this.set(i, j, c);
          }
        }
      }
    }

    rect(x0, y0, x1, y1, paint) { this.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], paint); }

    ellipse(cx, cy, rx, ry, paint) {
      const fn = typeof paint === 'function' ? paint : null;
      this.rect(cx - rx, cy - ry, cx + rx, cy + ry, (x, y, i, j) => (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 ? (fn ? fn(x, y, i, j) : paint) : null));
    }

    line(x0, y0, x1, y1, width, paint) {
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * (width / 2), ny = (dx / l) * (width / 2);
      this.poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], paint);
    }

    // 把一張小圖（ImageData）的左上角貼在 (i, j)
    stamp(img, i0, j0) {
      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) {
          const o = (y * img.width + x) * 4;
          if (img.data[o + 3] > 127) this.set(i0 + x, j0 + y, [img.data[o], img.data[o + 1], img.data[o + 2]]);
        }
      }
    }

    // 外圍描一圈深色，和戰鬥畫面的精靈圖一樣
    outline() {
      if (this.x1 <= this.x0) return;
      const add = [];
      const solid = (i, j) => i >= 0 && j >= 0 && i < this.w && j < this.h && this.data[(j * this.w + i) * 4 + 3] === 255;
      for (let j = this.y0 - 1; j <= this.y1; j++) {
        for (let i = this.x0 - 1; i <= this.x1; i++) {
          if (!solid(i, j) && (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1))) add.push(i, j);
        }
      }
      for (let n = 0; n < add.length; n += 2) this.set(add[n], add[n + 1], OUTLINE);
    }

    // 把畫過的範圍切成一張畫布，並疊到 base 上
    cut(base) {
      if (this.x1 <= this.x0) return null;
      const w = this.x1 - this.x0, h = this.y1 - this.y0;
      const image = new ImageData(w, h);
      const mask = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const from = ((y + this.y0) * this.w + x + this.x0) * 4;
          if (this.data[from + 3] !== 255) continue;
          const to = (y * w + x) * 4;
          mask[y * w + x] = 1;
          for (let c = 0; c < 4; c++) {
            image.data[to + c] = this.data[from + c];
            base.data[from + c] = this.data[from + c];
          }
          this.data[from + 3] = 0;
        }
      }
      const sprite = { x: this.x0, y: this.y0, w, h, mask, canvas: canvasOf(image) };
      this.reset();
      return sprite;
    }
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  function canvasOf(image) {
    const c = makeCanvas(image.width, image.height);
    c.getContext('2d').putImageData(image, 0, 0);
    return c;
  }

  /* ---------- 影子 ---------- */
  // 凸包（單調鏈），把腳印和沿太陽方向推出去的腳印包起來
  function hull(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
      const out = [];
      for (const q of list) {
        while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
        out.push(q);
      }
      out.pop();
      return out;
    };
    return half(p).concat(half(p.reverse()));
  }
  // 腳印是多邊形、高 h 的東西在地上的影子
  const castPoly = (foot, h) => hull(foot.concat(foot.map(([x, y]) => [x + h * SHADOW_X, y + h * SHADOW_Y])));
  const castRect = (x0, y0, x1, y1, h) => castPoly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], h);

  /* ---------- 斜投影的立體盒子 ---------- */
  // 地面腳印 (x0,y0)-(x1,y1)、高度 z0～z1。front(u, z)、side(v, z)、top(u, v) 回傳顏色
  function block(s, x0, y0, x1, y1, z0, z1, { front, side, top }) {
    const p = (x, y, z) => [x - LEAN * z, y - z];
    if (side) {
      s.poly([p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1)], (sx, sy) => {
        const z = (x1 - sx) / LEAN;
        return side(sy + z - y0, z);
      });
    }
    if (front) {
      s.poly([p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)], (sx, sy) => {
        const z = y1 - sy;
        return front(sx + LEAN * z - x0, z);
      });
    }
    if (top) s.poly([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)], (sx, sy) => top(sx + LEAN * z1 - x0, sy + z1 - y0));
  }
  const flat = (c) => () => c;

  // 平屋頂＋女兒牆：邊緣受光，左邊和前面的矮牆在屋頂上投出影子
  function roofTop(hex, w, d, rim = 2) {
    const r = R(hex);
    return (u, v) => {
      const edge = Math.min(u, w - u, v, d - v);
      if (edge < rim) return r[edge < 0.5 ? 2 : 4];
      if (u < rim + 2.5 || v > d - rim - 2) return r[1];
      return r[mod(u, 9) < 0.5 || mod(v, 9) < 0.5 ? 2 : hash(u * 2, v * 2, 5) > 0.9 ? 2 : 3];
    };
  }

  // 一扇窗：深框、上緣內影、斜斜一道反光
  function windowAt(du, dz, w, h) {
    if (du < 0 || dz < 0 || du >= w || dz >= h) return null;
    if (du < 0.5 || du >= w - 0.5 || dz < 0.5 || dz >= h - 0.5) return rgbOf('#f8f4e6');
    if (dz >= h - 1.5) return rgbOf('#1f3350');
    if (Math.abs(du - w / 2) < 0.4) return rgbOf('#d8d4c4');
    const glint = mod(du + dz, 11);
    return rgbOf(glint < 1.2 ? '#cfeaf8' : glint < 2.2 ? '#8fc0e0' : '#4f7fb0');
  }

  // 教室棟正面：一樓走廊（柱子＋內凹的牆和門）、樓板、二樓窗、屋簷
  function classroomFront(w, h, { wall, trim, column, floors = 2 }) {
    const W = R(wall), T = R(trim), C = R(column || wall);
    const bays = Math.max(1, Math.round(w / 15)), bay = w / bays;
    const storey = (h - 2.5) / floors;
    return (u, z) => {
      if (z >= h - 2.5) return z >= h - 0.8 ? W[4] : T[z < h - 2 ? 1 : 3];
      if (z < 1) return W[1];
      const floor = Math.floor(z / storey), fz = z - floor * storey;
      const n = Math.min(bays - 1, Math.floor(u / bay)), bu = u - n * bay;
      if (floor === 0) {
        // 走廊：柱子凸在前面，裡面是暗的
        if (bu < 2.4 || u > w - 2.4) return C[bu < 0.8 ? 4 : bu < 1.7 || u > w - 1 ? 3 : 2];
        if (fz > storey - 1.6) return W[0];
        const door = windowAt(bu - bay * 0.34, fz - 1, bay * 0.42, storey - 3.4);
        if (door) return door[2] > 120 && door[0] < 180 ? rgbOf('#35506e') : rgbOf('#7a5a44');
        return rgbOf(fz < 2 ? '#8b7a66' : fz > storey - 3 ? '#4e3f4c' : '#6b5a5e');
      }
      if (fz < 1.6) return fz > 0.8 ? W[4] : W[1]; // 樓板外緣
      if (bu < 1.8) return C[bu < 0.7 ? 4 : 3];
      if (bu < 2.6) return W[2];
      const win = windowAt(bu - 3.6, fz - 3, bay - 5.2, storey - 3.8);
      if (win) return win;
      if (fz >= 2.2 && fz < 3 && bu >= 3 && bu < bay - 1) return W[1];
      return W[3];
    };
  }

  function classroomSide(d, h, { wall, trim }) {
    const W = R(wall), T = R(trim);
    return (v, z) => {
      if (z >= h - 2.5) return T[0];
      const storey = (h - 2.5) / 2, floor = Math.floor(z / storey), fz = z - floor * storey;
      if (fz < 1.2 && floor) return W[2];
      if (mod(v, 9) >= 3 && mod(v, 9) < 6.5 && fz >= 3 && fz < storey - 1.6 && v < d - 2) return rgbOf('#2c4a6e');
      return W[1];
    };
  }

  // 屋頂上一片朝南傾斜的太陽能板（底座高 z），附在屋頂上的影子
  function solarPanel(s, x, y, w, d, z) {
    const p = (px, py, pz) => [px - LEAN * pz, py - pz];
    s.poly([p(x + 1.5, y, z), p(x + w + 1.5, y, z), p(x + w + 1.5, y + d - 0.5, z), p(x + 1.5, y + d - 0.5, z)], rgbOf('#4f5560'));
    s.poly([p(x, y + d, z + 0.8), p(x + w, y + d, z + 0.8), p(x + w, y, z + 3.4), p(x, y, z + 3.4)], (sx, sy, i, j) => {
      const back = p(x, y, z + 3.4), frontY = y + d - z - 0.8;
      const t = (sy - back[1]) / (frontY - back[1]);
      const u = sx - (back[0] + (p(x, y + d, z + 0.8)[0] - back[0]) * t);
      if (t < 0.14) return rgbOf('#d6ecff');
      if (u < 0.5 || u >= w - 0.5 || t > 0.9) return rgbOf('#9fb6d2');
      if (mod(u, w / 3) < 0.5 || Math.abs(t - 0.53) < 0.06) return rgbOf('#6f9ad2');
      return rgbOf(mod(i + j * 2, 26) < 5 ? '#4a7fc4' : '#2c5a9e');
    });
    s.poly([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + 0.8), p(x, y + d, z + 0.8)], rgbOf('#2a2f3a'));
  }

  /* ---------- 其他立體形狀 ---------- */
  const pt = (x, y, z) => [x - LEAN * z, y - z];
  const SUN_LEN = Math.hypot(0.62, 0.7, 0.34);
  // 面的法線（往右、往上、朝鏡頭）受光多少 → 五階明暗
  function lit(nx, ny, nz) {
    const l = (nx * -0.62 + ny * 0.7 + nz * 0.34) / (Math.hypot(nx, ny, nz) * SUN_LEN);
    return l > 0.82 ? 4 : l > 0.45 ? 3 : l > 0.05 ? 2 : 1;
  }

  // 腳印是任意多邊形、高 h 的房子。wall(沿著牆的距離, 高度, 明暗階, 牆長)；top(x, y) 用腳印座標
  function prism(s, foot, h, { wall, top, z0 = 0 }) {
    const area = foot.reduce((sum, a, i) => { const b = foot[(i + 1) % foot.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0);
    const edges = foot.map((a, i) => {
      const b = foot[(i + 1) % foot.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const sign = area > 0 ? 1 : -1;
      return { a, b, len, nx: (sign * (b[1] - a[1])) / len, ny: (-sign * (b[0] - a[0])) / len };
    }).filter((e) => e.ny + LEAN * e.nx > 0.02).sort((e, f) => (e.a[1] + e.b[1]) - (f.a[1] + f.b[1]));
    for (const e of edges) {
      const level = e.ny > 0.45 ? 3 : e.nx > 0 ? 1 : 3;
      const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1];
      // 螢幕上的點反推：沿牆走了多少（t）、多高（z）
      const det = -dx + LEAN * dy;
      s.poly([pt(e.a[0], e.a[1], z0), pt(e.b[0], e.b[1], z0), pt(e.b[0], e.b[1], h), pt(e.a[0], e.a[1], h)], (sx, sy) => {
        const rx = sx - e.a[0], ry = sy - e.a[1];
        const t = Math.max(0, Math.min(1, (-rx + LEAN * ry) / det));
        return wall(t * e.len, e.a[1] + dy * t - sy, level, e.len);
      });
    }
    if (top) s.poly(foot.map(([x, y]) => pt(x, y, h)), (sx, sy) => top(sx + LEAN * h, sy + h));
  }

  // 前後走向的拱頂（體育館、禮堂）：牆高 h，中央再拱起 rise。front(u, z)、side(v, z)、roof(u, v, 明暗階)
  function vault(s, x0, y0, x1, y1, h, rise, { front, side, roof }) {
    const w = x1 - x0;
    const zAt = (u) => h + rise * Math.sin(Math.PI * Math.max(0, Math.min(1, u / w)));
    block(s, x0, y0, x1, y1, 0, h, { side });
    const arch = [];
    for (let n = 16; n >= 0; n--) arch.push(pt(x0 + (w * n) / 16, y1, zAt((w * n) / 16)));
    s.poly([pt(x0, y1, 0), pt(x1, y1, 0)].concat(arch), (sx, sy) => {
      const z = y1 - sy;
      return front(sx + LEAN * z - x0, z, zAt);
    });
    for (let n = 0; n < 24; n++) {
      const ua = (w * n) / 24, ub = (w * (n + 1)) / 24, za = zAt(ua), zb = zAt(ub);
      const level = lit(-(zb - za) / (ub - ua), 1, 0);
      s.poly([pt(x0 + ua, y0, za), pt(x0 + ub, y0, zb), pt(x0 + ub, y1, zb), pt(x0 + ua, y1, za)],
        (sx, sy) => roof((ua + ub) / 2, sy + (za + zb) / 2 - y0, level));
    }
    for (let n = 0; n < 24; n++) {
      const ua = (w * n) / 24, ub = (w * (n + 1)) / 24;
      s.poly([pt(x0 + ua, y1, zAt(ua)), pt(x0 + ub, y1, zAt(ub)), pt(x0 + ub, y1, zAt(ub) - 1.5), pt(x0 + ua, y1, zAt(ua) - 1.5)], R('#f1ead8')[ua < w / 2 ? 4 : 2]);
    }
  }

  // 四角錐屋頂：牆頂高 h，尖端再高 rise，屋簷外推 eave
  function pyramid(s, x0, y0, x1, y1, h, rise, hex, eave = 1.5) {
    const r = R(hex);
    const a = pt(x0 - eave, y0 - eave, h), b = pt(x1 + eave, y0 - eave, h), c = pt(x1 + eave, y1 + eave, h), d = pt(x0 - eave, y1 + eave, h);
    const tip = pt((x0 + x1) / 2, (y0 + y1) / 2, h + rise);
    const tile = (color, dark) => (x, y, i, j) => (mod(j, 4) === 0 ? dark : color);
    s.poly([a, b, tip], tile(r[2], r[1]));
    s.poly([d, a, tip], tile(r[4], r[3]));
    s.poly([b, c, tip], tile(r[1], r[0]));
    s.poly([c, d, tip], tile(r[3], r[2]));
    s.line(d[0], d[1], c[0], c[1], 1, r[4]);
  }

  // 半球圓頂，底在高 h
  function dome(s, cx, cy, radius, h, hex) {
    const r = R(hex);
    const [px, py] = pt(cx, cy, h);
    s.rect(px - radius, py - radius, px + radius, py + radius * 0.4, (x, y) => {
      const u = (x - px) / radius, v = (py - y) / radius;
      const q = u * u + v * v;
      if (v < 0 ? u * u + (v / 0.4) ** 2 > 1 : q > 1) return null;
      const depth = Math.sqrt(Math.max(0, 1 - q));
      if (v < 0.08) return r[1];
      return r[lit(u, v, depth)];
    });
  }

  // 直立的桿子（高 h），左邊受光右邊暗
  function post(s, x, y, h, hex, width = 2) {
    const r = R(hex);
    s.line(x + width / 4, y, x + width / 4 - LEAN * h, y - h, width / 2, r[1]);
    s.line(x - width / 4, y, x - width / 4 - LEAN * h, y - h, width / 2, r[3]);
  }

  /* ---------- 樹（立體模型烤成圖，和戰鬥畫面同一套光影） ---------- */
  const TREE_KINDS = {
    green: ['#2f7a3c', '#47984a', '#6cb955'],
    olive: ['#5a7c2c', '#7c9c36', '#a8bc48'],
    deep: ['#24664a', '#358058', '#54a066'],
    pink: ['#b8507a', '#e07c9c', '#f8aac2'],
  };
  function treeModel(kind, seed) {
    const Kit = PGS.SpriteKit;
    const cols = TREE_KINDS[kind].map((h) => Kit.C(rgbOf(h)));
    const trunk = [Kit.C(rgbOf('#6e4a32')), Kit.C(rgbOf('#543624'))];
    return {
      name: `tree-${kind}`,
      frames: 1,
      build() {
        const m = Kit.Parts();
        m.cap([0, 0, 0], [0, 0, 24], 3.2, trunk[0]);
        m.cap([0, 0, 1], [-5, 1, 0], 1.6, trunk[1]);
        m.cap([0, 0, 1], [5, 2, 0], 1.6, trunk[1]);
        // 樹冠：幾團球，葉色按位置交錯，才有一叢一叢的感覺
        const leaf = (c, r, base) => m.fn([c[0] - r, c[0] + r, c[1] - r, c[1] + r, c[2] - r, c[2] + r], (x, y, z) => {
          const d = Math.hypot(x - c[0], y - c[1], (z - c[2]) * 1.1);
          if (d > r - (Kit.hash(x / 3, y / 3, z / 3 + seed) > 0.55 ? 0 : 1.8)) return null;
          const n = Kit.hash(x / 4 + seed, y / 4, z / 4);
          return cols[n > 0.82 ? Math.min(2, base + 1) : n < 0.12 ? Math.max(0, base - 1) : base];
        });
        leaf([0, 0, 36], 15, 1);
        leaf([-9, 2, 30], 9, 0);
        leaf([10, 1, 31], 9.5, 1);
        leaf([-4 + (seed % 3) * 2, 3, 46], 10, 2);
        leaf([7, -2, 43], 8, 1);
        return m.list;
      },
    };
  }

  /* ---------- 操場上的同學 ---------- */
  function kidModel(shirt) {
    const Kit = PGS.SpriteKit;
    const c = (h, opt) => Kit.C(rgbOf(h), opt);
    const col = { shirt: c(shirt), leg: c('#2b3a58'), skin: c('#ffd5a8'), hair: c('#3a2a24'), shoe: c('#f2f2f2'), eye: c('#18122a', { glow: true, pri: true }) };
    return {
      name: `kid-${shirt}`,
      frames: 5,
      build(f) {
        const m = Kit.Parts();
        const s = Kit.SWING[f], lf = Kit.LIFT[f];
        for (const side of [-1, 1]) {
          const fy = s * side * 6, up = lf * side > 0 ? 3 : 0;
          m.cap([4 * side, 0, 14], [4 * side, fy, 4 + up], 3, col.leg);
          m.ball([4.2 * side, fy + 1.5, 2.6 + up], [3, 4.4, 2.6], col.shoe, 4);
          m.cap([9 * side, 0, 25], [10.5 * side, -s * side * 6, 17], 2.4, col.skin);
        }
        m.ball([0, 0, 21], [8, 6, 8.5], col.shirt, 4);
        m.ball([0, 0, 37], [9, 8.4, 8.6], col.skin, 2.4);
        m.ball([0, -1.4, 40.6], [10, 9, 7], col.hair, 2.4);
        m.erase(-6.5, 6.5, 3.4, 12, 33, 41.5);
        m.ball([0, 1.4, 36.4], [7.4, 6.4, 6], col.skin, 2.6);
        for (const side of [-1, 1]) m.box(3 * side - 1.1, 3 * side + 1.1, 6.6, 8.4, 35.6, 38.4, col.eye);
        return m.list;
      },
    };
  }

  // 主角精靈圖（含被擋住時用的淡色版和輪廓線）。k 是大小，同一個大小整頁只做一次
  const heroes = {};
  function* heroSheet(k) {
    if (heroes[k]) return heroes[k];
    const hero = yield* PGS.SpriteBake.bakeSteps(PGS.SpriteModels.player, { k });
    yield;
    hero.ghost = ghostOf(hero);
    yield;
    hero.edge = yield* edgeSteps(hero);
    heroes[k] = hero;
    return hero;
  }
  // 立體圖還沒準備好、舊平面圖就要畫主角時：整套還沒好，就當場只做需要的那個方向（快很多）
  const singles = {};
  function heroNow(k, dir) {
    if (heroes[k]) return heroes[k];
    const key = `${k}:${dir}`;
    if (!singles[key]) {
      const it = PGS.SpriteBake.bakeSteps(PGS.SpriteModels.player, { k, dirs: [dir] });
      let step;
      do { step = it.next(); } while (!step.done);
      singles[key] = step.value;
    }
    return singles[key];
  }
  // 三個顏色的小朋友：校園的同學和社區的居民共用，整頁只烤一次
  let sharedKids = null;
  function* kidSheets() {
    if (sharedKids) return sharedKids;
    const kids = [];
    for (const shirt of ['#e05a4a', '#4a8ae0', '#e0b84a']) {
      const sheet = yield* PGS.SpriteBake.bakeSteps(kidModel(shirt), { k: 0.66 });
      sheet.ghost = ghostOf(sheet);
      kids.push(sheet);
    }
    sharedKids = sharedKids || kids;
    return sharedKids;
  }

  const imageOf = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);

  // 把烤好的樹放到 (x, y)：影子寫進影子遮罩，樹本身畫進 surf
  function treeObject(sheet, x, y) {
    const i = Math.round(x * ART) - sheet.anchorX, j = Math.round(y * ART) - sheet.anchorY;
    return {
      base: () => y,
      shadow(mask, w, h) {
        const sh = sheet.shadow;
        const img = sheet.shadowImage || (sheet.shadowImage = imageOf(sh.canvas));
        const si = Math.round(x * ART) - sh.anchorX, sj = Math.round(y * ART) - sh.anchorY;
        for (let v = 0; v < img.height; v++) {
          for (let u = 0; u < img.width; u++) {
            const X = si + u, Y = sj + v;
            if (X >= 0 && Y >= 0 && X < w && Y < h && img.data[(v * img.width + u) * 4 + 3]) mask[Y * w + X] = 1;
          }
        }
      },
      draw(s) { s.stamp(sheet.image || (sheet.image = imageOf(sheet.canvas)), i, j); },
      plain: true, // 烤圖本身已經描過外框
    };
  }

  /* ---------- 組一張地圖 ---------- */
  // ground(surf) 畫地面；objects 是高的東西 { base(x), draw(surf), shadows, shadow(mask,w,h), label(ctx) }
  // 整片草地分條鋪，中間讓畫面喘口氣
  function* grassSteps(s, mapW, mapH) {
    for (let y = 0; y < mapH; y += 25) {
      s.rect(0, y, mapW, Math.min(mapH, y + 25), grassAt);
      yield;
    }
  }

  function* composeSteps(mapW, mapH, ground, objects, groundLabel) {
    const base = new Surf(mapW, mapH);
    const steps = ground(base);
    if (steps && steps.next) yield* steps;
    yield;
    const mask = new Uint8Array(base.w * base.h);
    const shadeSurf = new Surf(mapW, mapH);
    for (const o of objects) {
      for (const pts of o.shadows || []) shadeSurf.poly(pts, OUTLINE);
      if (o.shadow) o.shadow(mask, base.w, base.h);
      yield;
    }
    for (let n = 0; n < mask.length; n++) {
      if (n % (base.w * 80) === 0) yield;
      if (!mask[n] && !shadeSurf.data[n * 4 + 3]) continue;
      for (let c = 0; c < 3; c++) base.data[n * 4 + c] *= SHADE[c];
    }
    yield;
    shadeSurf.data.fill(0);
    shadeSurf.reset();
    const scratch = shadeSurf;
    const sorted = objects.slice().sort((a, b) => a.base((a.x0 + a.x1) / 2 || 0) - b.base((b.x0 + b.x1) / 2 || 0));
    const sprites = [];
    for (const o of sorted) {
      o.draw(scratch);
      if (!o.plain) scratch.outline();
      const sprite = scratch.cut(base);
      if (sprite) {
        sprite.base = o.base;
        sprite.label = o.label;
        sprites.push(sprite);
      }
      yield; // 一件交一次，停在首頁背景準備時選單才不會頓
    }
    const canvas = canvasOf(new ImageData(base.data, base.w, base.h));
    const ctx = canvas.getContext('2d');
    if (groundLabel) {
      ctx.setTransform(ART, 0, 0, ART, 0, 0);
      groundLabel(ctx);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    for (const sprite of sprites) {
      if (!sprite.label) continue;
      // 招牌文字畫在底圖和那件東西的小圖上，重貼時才不會不見
      const own = sprite.canvas.getContext('2d');
      own.setTransform(ART, 0, 0, ART, -sprite.x, -sprite.y);
      sprite.label(own);
      own.setTransform(1, 0, 0, 1, 0, 0);
    }
    for (const sprite of sprites) {
      if (!sprite.label) continue;
      ctx.setTransform(ART, 0, 0, ART, 0, 0);
      sprite.label(ctx);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    return { canvas, ctx, w: base.w, h: base.h, sprites };
  }

  function ghostOf(sheet) {
    const c = makeCanvas(sheet.canvas.width, sheet.canvas.height);
    const ctx = c.getContext('2d');
    ctx.drawImage(sheet.canvas, 0, 0);
    // 刷淡但保留深色邊線和臉，亮色屋頂上才認得出來
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#bff4ff';
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }


  // 每一格精靈圖的雙層輪廓線（外圈深色、內圈亮色），沿整個人形一圈。
  // 輪廓格子比原格子四周各大 EDGE 點，外圈才不會被切掉；順便記下身體佔哪些點（算被擋住多少用）
  const EDGE = 2;
  function edgeOf(sheet) {
    const it = edgeSteps(sheet);
    let step;
    do { step = it.next(); } while (!step.done);
    return step.value;
  }
  // 分批版本：每做完一格交出一次控制權
  function* edgeSteps(sheet) {
    const w = sheet.canvas.width, h = sheet.canvas.height;
    const from = sheet.canvas.getContext('2d').getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let n = 0; n < mask.length; n++) mask[n] = from[n * 4 + 3] > 127 ? 1 : 0;
    sheet.mask = mask;
    const cellW = sheet.cellW + EDGE * 2, cellH = sheet.cellH + EDGE * 2;
    const cols = Math.round(w / sheet.cellW), rows = Math.round(h / sheet.cellH);
    const out = new ImageData(cellW * cols, cellH * rows);
    const DARK = [16, 10, 36], LIGHT = [255, 244, 150];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const solid = (x, y) => x >= 0 && y >= 0 && x < sheet.cellW && y < sheet.cellH && mask[(row * sheet.cellH + y) * w + col * sheet.cellW + x] === 1;
        for (let y = -EDGE; y < sheet.cellH + EDGE; y++) {
          for (let x = -EDGE; x < sheet.cellW + EDGE; x++) {
            const me = solid(x, y);
            let edge = false;
            for (let dy = -2; dy <= 2 && !edge; dy++) {
              for (let dx = -2; dx <= 2; dx++) {
                if (Math.abs(dx) + Math.abs(dy) > 3) continue;
                if (solid(x + dx, y + dy) !== me) { edge = true; break; }
              }
            }
            if (!edge) continue;
            const o = ((row * cellH + y + EDGE) * out.width + col * cellW + x + EDGE) * 4, c = me ? LIGHT : DARK;
            out.data[o] = c[0]; out.data[o + 1] = c[1]; out.data[o + 2] = c[2]; out.data[o + 3] = 255;
          }
        }
        yield;
      }
    }
    return { canvas: canvasOf(out), cellW, cellH, pad: EDGE };
  }

  // 身體有多少比例被前面的東西擋住（0～1）
  function covered(p) {
    const { sheet, front } = p;
    if (!front.length || !sheet.mask) return 0;
    const width = sheet.canvas.width;
    let body = 0, hit = 0;
    for (let j = 0; j < sheet.cellH; j++) {
      for (let i = 0; i < sheet.cellW; i++) {
        if (!sheet.mask[(p.sy + j) * width + p.sx + i]) continue;
        body++;
        for (const f of front) {
          const u = p.x + i - f.s.x, v = p.y + j - f.s.y;
          if (u >= 0 && v >= 0 && u < f.s.w && v < f.s.h && f.s.mask[v * f.s.w + u]) { hit++; break; }
        }
      }
    }
    return body ? hit / body : 0;
  }

  // 要不要描邊：擋住夠多才開；開了以後，幾乎沒擋住並持續一小段時間才關。
  // 走路時身形一格一格在變，開和關用不同門檻才不會閃
  const RIM = { on: 0.12, off: 0.03, hold: 450 };
  function rimFor(memory, cover, now) {
    if (cover >= RIM.on) { memory.on = true; memory.seen = now; }
    else if (memory.on) {
      if (cover > RIM.off) memory.seen = now;
      else if (now - memory.seen > RIM.hold) memory.on = false;
    }
    return !!memory.on;
  }

  /* ---------- 每一格畫面 ---------- */
  // 每一格只抄一次地圖：照目前的放大倍率先算好一張「螢幕大小」的地圖，之後只搬鏡頭看得到的那塊。
  // 放大倍率不是整數時先整數倍放大再平滑縮回，像素寬度才一致。
  const DISPLAY_LIMIT = 2800000; // 超過這個點數就不另存整張，改從兩倍底圖直接抄（最多約 11 MB）
  let display = null; // { canvas, key }
  let patch = null; // 主角被擋住時用的小畫布
  let patchBig = null;
   // 被擋部分的輪廓線
  const doubled = new WeakMap();
  const marks = new Map(); // 影子、黃圈、箭頭

  // 整數倍放大兩倍的版本（第一次用到才做）
  function twice(canvas) {
    let big = doubled.get(canvas);
    if (!big) {
      big = makeCanvas(canvas.width * 2, canvas.height * 2);
      const c = big.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(canvas, 0, 0, big.width, big.height);
      doubled.set(canvas, big);
    }
    return big;
  }

  // 把「底圖像素」的一塊 (sx, sy, w, h) 貼到螢幕的 (dx, dy)，放大 ratio 倍
  function paste(ctx, canvas, sx, sy, w, h, dx, dy, ratio) {
    const sharp = ratio > 1.2 && Math.abs(ratio - Math.round(ratio)) > 0.02;
    const k = sharp ? 2 : 1;
    ctx.imageSmoothingEnabled = sharp || ratio <= 1.2;
    ctx.drawImage(sharp ? twice(canvas) : canvas, sx * k, sy * k, w * k, h * k, dx, dy, w * ratio, h * ratio);
  }

  function displayMap(scene, w, h, ratio) {
    const key = `${w}x${h}`;
    if (display && display.scene === scene && display.key === key) return display.canvas;
    const canvas = display ? display.canvas : makeCanvas(1, 1);
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    // 兩倍底圖重複使用（不為每個倍率另開大畫布）
    const sharp = ratio > 1.2 && Math.abs(ratio - Math.round(ratio)) > 0.02;
    c.imageSmoothingEnabled = sharp || ratio <= 1.2;
    c.imageSmoothingQuality = 'high';
    c.drawImage(sharp ? twice(scene.canvas) : scene.canvas, 0, 0, w, h);
    display = { scene, key, canvas };
    return canvas;
  }

  // 腳下影子、主角黃圈、頭上箭頭：各畫一張小圖重複貼
  function mark(kind, width) {
    const key = `${kind}${width}`;
    let m = marks.get(key);
    if (m) return m;
    const rx = Math.round(width * 0.64);
    const w = kind === 'shadow' ? width + 8 : kind === 'ring' ? rx * 2 + 8 : 24;
    const h = kind === 'shadow' ? 9 : kind === 'ring' ? rx + 8 : 14;
    const canvas = makeCanvas(w, h);
    const v = canvas.getContext('2d');
    const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    if (kind === 'shadow') {
      v.fillStyle = 'rgba(20,16,44,0.34)';
      for (let k = -3; k <= 3; k++) {
        const half = Math.round(width * 0.3 * Math.sqrt(1 - (k / 3.6) ** 2));
        v.fillRect(cx - half + 2, cy + k - 1, half * 2, 1);
      }
    } else if (kind === 'ring') {
      const ry = Math.round(rx * 0.5);
      const dots = [];
      for (let k = 0; k < 56; k++) {
        const a = (k / 56) * Math.PI * 2;
        dots.push([Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry)]);
      }
      v.fillStyle = '#18122a';
      for (const [x, y] of dots) v.fillRect(x - 3, y - 2, 6, 5);
      v.fillStyle = '#ffe45e';
      for (const [x, y] of dots) v.fillRect(x - 2, y - 2, 4, 3);
    } else {
      const rows = [9, 9, 8, 7, 6, 5, 4, 3, 2, 1];
      v.fillStyle = '#18122a';
      rows.forEach((half, k) => v.fillRect(cx - half - 2, 1 + k, half * 2 + 4, 3));
      v.fillStyle = '#ffe45e';
      rows.forEach((half, k) => v.fillRect(cx - half, 2 + k, half * 2, 1));
      v.fillStyle = '#fff6b0';
      v.fillRect(cx - 9, 2, 18, 2);
    }
    m = { canvas, w, h, cx, cy };
    marks.set(key, m);
    return m;
  }

  // 一個角色站在哪、哪些高的東西擋在前面（底圖像素）
  function placeActor(scene, a) {
    const sheet = a.sheet;
    const feetX = Math.round(a.x * ART), feetY = Math.round(a.y * ART);
    const x = feetX - sheet.anchorX, y = feetY - sheet.anchorY;
    const row = sheet.dirs.indexOf(a.dir);
    const front = [];
    for (const s of scene.sprites) {
      if (!(s.base(a.x) > a.y)) continue;
      const x0 = Math.max(x, s.x), y0 = Math.max(y, s.y), x1 = Math.min(x + sheet.cellW, s.x + s.w), y1 = Math.min(y + sheet.cellH, s.y + s.h);
      if (x1 > x0 && y1 > y0) front.push({ s, x0, y0, w: x1 - x0, h: y1 - y0 });
    }
    return { sheet, feetX, feetY, x, y, sx: a.frame * sheet.cellW, sy: row * sheet.cellH, front };
  }

  /*
   * 畫地圖和同學；回傳 { x, y, hero() }：x、y 是鏡頭實際用的中心（對齊到螢幕整數點），
   * hero() 在標記文字畫完之後呼叫，把主角疊在最上面（和舊畫法的順序相同）。
   * extra(put) 畫其他會動的小東西，put(canvas, 左上 x, 左上 y) 用底圖像素。
   * layers.under(ctx, k, ox, oy) 在地圖之上、角色之下用地圖座標畫（螢幕＝座標 × k − (ox, oy)）；
   * layers.over(put) 在角色之上畫（飛在空中的東西）。
   */
  function draw(ctx, outW, outH, scene, cam, actors, hero, extra, layers = {}) {
    const ratio = (outW * cam.zoom) / scene.w;
    const fullW = Math.round(scene.w * ratio), fullH = Math.round(scene.h * ratio);
    const ox = Math.max(0, Math.min(fullW - outW, Math.round(cam.x * ART * ratio - outW / 2)));
    const oy = Math.max(0, Math.min(fullH - outH, Math.round(cam.y * ART * ratio - outH / 2)));
    const at = (v, o) => v * ratio - o;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (fullW * fullH <= DISPLAY_LIMIT) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(displayMap(scene, fullW, fullH, ratio), ox, oy, outW, outH, 0, 0, outW, outH);
    } else {
      paste(ctx, scene.canvas, ox / ratio, oy / ratio, outW / ratio, outH / ratio, 0, 0, ratio);
    }
    const put = (canvas, x, y) => paste(ctx, canvas, 0, 0, canvas.width, canvas.height, at(x, ox), at(y, oy), ratio);
    const cell = (canvas, p) => paste(ctx, canvas, p.sx, p.sy, p.sheet.cellW, p.sheet.cellH, at(p.x, ox), at(p.y, oy), ratio);
    const underfoot = (kind, p) => { const m = mark(kind, p.sheet.cellW); put(m.canvas, p.feetX - m.cx, p.feetY - m.cy); };
    if (layers.under) {
      ctx.imageSmoothingEnabled = false;
      layers.under(ctx, ART * ratio, ox, oy);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (extra) extra(put);
    for (const a of actors.slice().sort((p, q) => p.y - q.y)) {
      const p = placeActor(scene, a);
      underfoot('shadow', p);
      if (!p.front.length) cell(p.sheet.canvas, p);
      else drawHidden(ctx, p, ox, oy, ratio, null, 0.35);
    }
    if (layers.over) layers.over(put);
    const me = placeActor(scene, hero);
    // 主角頭上的箭頭畫在標記文字之下，站在據點旁才不會蓋住名稱
    const arrow = mark('arrow', 0);
    put(arrow.canvas, me.feetX - arrow.cx, me.y - 16 - hero.lift);
    ctx.imageSmoothingEnabled = false;
    return {
      x: (ox + outW / 2) / (ART * ratio),
      y: (oy + outH / 2) / (ART * ratio),
      hero() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        underfoot('shadow', me);
        const cover = covered(me);
        const rim = rimFor(me.sheet.rim || (me.sheet.rim = {}), cover, performance.now());
        if (!me.front.length && !rim) {
          underfoot('ring', me);
          cell(me.sheet.canvas, me);
        } else {
          drawHidden(ctx, me, ox, oy, ratio, mark('ring', me.sheet.cellW), 0.7, rim);
        }
        ctx.imageSmoothingEnabled = false;
      },
    };
  }

  // 角色被擋住：先在小畫布上挖掉被擋的部分，只在挖掉的地方補一層淡淡的輪廓（沒被擋的部分維持原色）
  // 小畫布只放大不縮小，避免每格重新配置
  function room(canvas, w, h) {
    if (canvas.width < w) canvas.width = w;
    if (canvas.height < h) canvas.height = h;
    const c = canvas.getContext('2d');
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, canvas.width, canvas.height);
    return c;
  }

  function drawHidden(ctx, p, ox, oy, ratio, ring, ghostAlpha, rim) {
    const { sheet } = p;
    const edge = rim ? sheet.edge : null;
    const pad = edge ? edge.pad : 0;
    const left = Math.min(p.x - pad, ring ? p.feetX - ring.cx : p.x);
    const up = Math.min(p.y - pad, ring ? p.feetY - ring.cy : p.y);
    const w = Math.max(p.x + sheet.cellW + pad, ring ? p.feetX - ring.cx + ring.w : 0) - left;
    const h = Math.max(p.y + sheet.cellH + pad, ring ? p.feetY - ring.cy + ring.h : 0) - up;
    if (!patch) patch = makeCanvas(1, 1);
    const v = room(patch, w, h);
    if (ring) v.drawImage(ring.canvas, p.feetX - ring.cx - left, p.feetY - ring.cy - up);
    v.drawImage(sheet.canvas, p.sx, p.sy, sheet.cellW, sheet.cellH, p.x - left, p.y - up, sheet.cellW, sheet.cellH);
    v.globalCompositeOperation = 'destination-out';
    for (const f of p.front) v.drawImage(f.s.canvas, f.x0 - f.s.x, f.y0 - f.s.y, f.w, f.h, f.x0 - left, f.y0 - up, f.w, f.h);
    v.globalCompositeOperation = 'destination-over';
    v.globalAlpha = ghostAlpha;
    v.drawImage(sheet.ghost, p.sx, p.sy, sheet.cellW, sheet.cellH, p.x - left, p.y - up, sheet.cellW, sheet.cellH);
    if (edge) {
      // 沿整個人形描一圈（不照擋住的範圍切）
      v.globalCompositeOperation = 'source-over';
      v.globalAlpha = 1;
      v.drawImage(edge.canvas, (p.sx / sheet.cellW) * edge.cellW, (p.sy / sheet.cellH) * edge.cellH, edge.cellW, edge.cellH,
        p.x - left - pad, p.y - up - pad, edge.cellW, edge.cellH);
    }
    const dx = left * ratio - ox, dy = up * ratio - oy;
    if (ratio <= 1.2 || Math.abs(ratio - Math.round(ratio)) <= 0.02) {
      ctx.imageSmoothingEnabled = ratio <= 1.2;
      ctx.drawImage(patch, 0, 0, w, h, dx, dy, w * ratio, h * ratio);
      return;
    }
    // 小畫布每格都會變，兩倍版本不能用快取
    if (!patchBig) patchBig = makeCanvas(1, 1);
    const u = room(patchBig, w * 2, h * 2);
    u.drawImage(patch, 0, 0, w, h, 0, 0, w * 2, h * 2);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(patchBig, 0, 0, w * 2, h * 2, dx, dy, w * ratio, h * ratio);
  }

  /* ---------- 準備工作：分批做，畫面不卡住 ---------- */

  const FAST = { budget: 24, gap: 0 };
  /**
   * 分批做 steps()。pace() 回傳 { budget, gap }（這一批做幾毫秒、隔多久做下一批），回傳 null 就先停、晚點再問。
   * 單一步驟不能中斷，所以每一步本身要小
   */
  function createLoader(steps, pace, settled) {
    const state = { ready: false, failed: false, scene: null, ms: 0 };
    let it = null, turn = 0;
    const started = Date.now();
    // 只認最後排的那一次，wake() 插隊時舊的自動作廢
    const later = (ms) => {
      const mine = ++turn;
      setTimeout(() => { if (mine === turn) tick(); }, ms);
    };
    const tick = () => {
      try {
        const p = pace ? pace() : FAST;
        if (!p) return later(200);
        if (!it) it = steps();
        const until = Date.now() + p.budget;
        do {
          const r = it.next();
          // 主要畫面先好了就先用（yield { early }），其餘接著做
          if (!r.done && r.value && r.value.early) {
            state.scene = r.value.early;
            state.ready = true;
            state.ms = Date.now() - started;
          }
          if (r.done) {
            state.scene = r.value;
            if (!state.ready) state.ms = Date.now() - started;
            state.ready = true;
            state.allMs = Date.now() - started;
            state.done = true;
            if (settled) settled();
            return undefined;
          }
        } while (Date.now() < until);
        later(p.gap);
      } catch (error) {
        state.failed = true;
        if (global.console) global.console.warn('探索地圖的立體畫面沒有準備好，改用舊畫法', error);
        if (settled) settled();
      }
      return undefined;
    };
    state.wake = () => { if (!state.done && !state.failed) later(0); };
    later(0);
    return state;
  }

  PGS.ExploreArt = {
    ART, LEAN, SHADOW_X, SHADOW_Y,
    R, rgbOf, hash, noise, mod, Surf, block, pt, lit, prism, vault, pyramid, dome, post, flat, roofTop, windowAt, classroomFront, classroomSide, solarPanel,
    castPoly, castRect, hull, heroSheet, heroNow, kidSheets, treeModel, kidModel, treeObject, composeSteps, ghostOf, edgeOf, covered, rimFor, RIM, grassAt, grassSteps, canvasOf, draw, createLoader, makeCanvas, DISPLAY_LIMIT,
  };
})(window);
