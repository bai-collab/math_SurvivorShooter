/*
 * 社區地圖的立體畫法（2.5D）。位置全部由 explore.js 傳進來（房子腳印＝碰撞多邊形、樹的座標、道路、水圳、農田），
 * 這裡只決定長相。地面分出高低：路和水圳凹下去、田埂和公園墊高；只有房子、樹、校門會擋住人。
 * 共用的工具（斜投影、影子、樹、角色、貼圖）在 explore-art.js。
 */
(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});
  let state = null;

  const ROAD_ORDER = ['service', 'path', 'residential', 'tertiary', 'secondary', 'primary'];
  // 寬度和舊畫法相同：kerb＝整條路、fill＝路面
  const ROADS = {
    primary: { kerb: 11, fill: 7, top: '#d9d3c2', asphalt: '#565b68', lane: '#f4f0dc' },
    secondary: { kerb: 9, fill: 6, top: '#d9d3c2', asphalt: '#555a66', lane: '#f4f0dc' },
    tertiary: { kerb: 8, fill: 5, top: '#d3ccb9', asphalt: '#555a66', lane: '#f4f0dc' },
    residential: { kerb: 6, fill: 4, top: '#b7b0a0', asphalt: '#62666f' },
    service: { kerb: 4.4, fill: 2.6, top: '#a9a292', asphalt: '#6a6d74' },
    path: { kerb: 4, fill: 2.4, top: '#a88f62', asphalt: '#c9ae7e' },
  };
  const HOUSE_WALLS = ['#e6d3b0', '#d9c19a', '#efe2c6', '#cdb892'];
  const HOUSE_ROOFS = ['#c4533a', '#d67a3c', '#4f7fa8', '#a0603c'];

  /* ---------- 形狀小工具 ---------- */
  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / ((b[1] - a[1]) || 1e-9) + a[0]) inside = !inside;
    }
    return inside;
  }
  const open = (poly) => {
    const a = poly[0], b = poly[poly.length - 1];
    return poly.length > 1 && a[0] === b[0] && a[1] === b[1] ? poly.slice(0, -1) : poly;
  };
  // 房子的遮擋基準線：腳印在這個 x 的最下緣（房子是斜的，不能整棟用同一個 y）
  function baseline(foot, fallback) {
    const xs = foot.map((p) => p[0]), left = Math.min(...xs), right = Math.max(...xs);
    return (at) => {
      // 腳印左右外側（屋簷、側牆露出的部分）沿用最邊緣的值
      const x = Math.max(left, Math.min(right, at));
      let y = -Infinity;
      for (let i = 0, j = foot.length - 1; i < foot.length; j = i++) {
        const a = foot[j], b = foot[i];
        if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0])) continue;
        const t = a[0] === b[0] ? 1 : (x - a[0]) / (b[0] - a[0]);
        y = Math.max(y, a[0] === b[0] ? Math.max(a[1], b[1]) : a[1] + (b[1] - a[1]) * t);
      }
      return y === -Infinity ? fallback : y;
    };
  }
  // 線段交點（橋用）
  function cross(p, p2, q, q2) {
    const rx = p2[0] - p[0], ry = p2[1] - p[1], sx = q2[0] - q[0], sy = q2[1] - q[1];
    const d = rx * sy - ry * sx;
    if (Math.abs(d) < 1e-6) return null;
    const t = ((q[0] - p[0]) * sy - (q[1] - p[1]) * sx) / d, u = ((q[0] - p[0]) * ry - (q[1] - p[1]) * rx) / d;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [p[0] + rx * t, p[1] + ry * t] : null;
  }
  function walkLine(points, spacing, offset, fn) {
    let d0 = 0, next = offset;
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i], [x1, y1] = points[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (!len) continue;
      while (next < d0 + len) {
        const t = (next - d0) / len;
        fn(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, (x1 - x0) / len, (y1 - y0) / len);
        next += spacing;
      }
      d0 += len;
    }
  }

  function scene(P) {
    const A = PGS.ExploreArt;
    const { R, rgbOf, hash, mod, Surf, block, flat, castPoly, castRect, pt, lit, pyramid, post, ART, LEAN } = A;
    const D = P.data;
    const onMap = (pts, pad = 14) => pts.some((p, i) => {
      const q = pts[i + 1] || p;
      return Math.max(p[0], q[0]) > -pad && Math.min(p[0], q[0]) < P.mapW + pad && Math.max(p[1], q[1]) > -pad && Math.min(p[1], q[1]) < P.mapH + pad;
    });
    const roads = (D.roads || []).filter((r) => ROADS[r.k] && onMap(r.p));
    const waters = (D.waterways || []).filter((w) => onMap(w));
    const areas = (D.areas || []).filter((a) => a.p && a.p.length >= 3 && onMap(a.p));

    const thick = (s, points, width, color) => {
      for (let i = 0; i < points.length - 1; i++) {
        s.line(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], width, color);
      }
      for (const [x, y] of points) s.ellipse(x, y, width / 2, width / 2, color);
    };

    /* ---------- 地面（分批做） ---------- */
    function* ground(s) {
      const W = s.w, H = s.h, out = s.data;
      yield* A.grassSteps(s, P.mapW, P.mapH);
      // 每一種地貌先畫在自己的遮罩上，再依鄰近像素決定哪裡是露出來的側面
      const mask = (paint) => {
        const m = new Surf(P.mapW, P.mapH);
        paint(m);
        return m.data;
      };
      const farmMask = mask((m) => { for (const a of areas) if (a.k === 'farm') m.poly(a.p, [1, 0, 0]); });
      const lawnMask = mask((m) => { for (const a of areas) if (a.k !== 'farm') m.poly(a.p, [a.k === 'park' ? 2 : 1, 0, 0]); });
      yield;
      const waterMask = mask((m) => {
        for (const w of waters) thick(m, w, 6.6, [1, 0, 0]);
        for (const w of waters) thick(m, w, 4.6, [2, 0, 0]);
      });
      yield;
      // 道路遮罩一類一類畫，中間讓畫面喘口氣
      function* roadSteps(key) {
        const m = new Surf(P.mapW, P.mapH);
        for (const kind of ROAD_ORDER) {
          for (const r of roads) if (r.k === kind) thick(m, r.p, ROADS[kind][key], [ROAD_ORDER.indexOf(kind) + 1, 0, 0]);
          yield;
        }
        return m.data;
      }
      const roadMask = yield* roadSteps('kerb');
      const fillMask = yield* roadSteps('fill');

      const at = (m, i, j) => (i < 0 || j < 0 || i >= W || j >= H ? -1 : m[(j * W + i) * 4 + 3] ? m[(j * W + i) * 4] : 0);
      const put = (i, j, c) => { const o = (j * W + i) * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; };
      const C = (hex) => rgbOf(hex);
      const col = {
        paddy: [C('#5d9c86'), C('#6fae92'), C('#86c2a4')], mud: C('#7c9a3c'), mud2: C('#93b046'),
        bundTop: C('#d8bc80'), bundLight: C('#f2dfa6'), bundFace: C('#8a6438'), bundShade: C('#5d4228'),
        lawn: C('#7fc05c'), lawn2: C('#72b453'), park: C('#8ccb64'), lawnFace: C('#6b5236'), lawnLip: C('#c9e8a0'),
        wall: C('#9a9284'), wallDark: C('#5f584e'), wallLight: C('#d8d2c0'),
        water: C('#3f8fd2'), deep: C('#2b649e'), glint: C('#9fdcf8'),
        flower: C('#fff3c8'), mud3: C('#c4a468'), bank: C('#b9b29e'), bank2: C('#a8a18e'),
        kerbFace: C('#6f6a60'), kerbEdge: C('#3a3d46'), lip: C('#d6cfbb'), foot: C('#4a5238'), footFar: C('#47803a'),
      };
      // 每種路的顏色先算好（逐像素迴圈裡不重算）
      const paint = ROAD_ORDER.map((kind) => {
        const a = rgbOf(ROADS[kind].asphalt), top = rgbOf(ROADS[kind].top);
        return { asphalt: a, hi: a.map((v) => v + 14), lo: a.map((v) => v - 10), top, seam: top.map((v) => v - 18) };
      });
      for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
          // 公園、綠地：墊高一階，下緣露出土坡
          const lawn = at(lawnMask, i, j);
          if (lawn > 0) {
            const c = mod((i + j * 0.0) / 2, 16) < 8 ? col.lawn : col.lawn2;
            put(i, j, at(lawnMask, i, j - 2) === 0 ? col.lawnLip : hash(i >> 1, j >> 1, 44) > 0.985 ? col.flower : lawn === 2 && mod(i >> 1, 16) < 8 ? col.park : c);
          } else if (at(lawnMask, i, j - 4) > 0) put(i, j, at(lawnMask, i, j - 2) > 0 ? col.lawnFace : col.bundShade);

          // 水田：比田埂低，北邊露出土壁；裡面一排排水溝
          const farm = at(farmMask, i, j);
          if (farm > 0) {
            if (at(farmMask, i, j - 5) === 0) put(i, j, at(farmMask, i, j - 2) === 0 ? col.bundShade : col.bundFace);
            else if (at(farmMask, i - 2, j) === 0) put(i, j, col.bundShade);
            else {
              const row = mod(j, 11);
              put(i, j, row < 4 ? col.paddy[hash(i >> 2, j >> 1, 6) > 0.9 ? 2 : row < 1 ? 0 : 1] : hash(i >> 1, j, 8) > 0.7 ? col.mud2 : col.mud);
            }
          } else {
            // 田埂：包在水田外圍
            let near = false;
            for (let k = 2; k <= 6 && !near; k += 2) near = at(farmMask, i - k, j) > 0 || at(farmMask, i + k, j) > 0 || at(farmMask, i, j - k) > 0 || at(farmMask, i, j + k) > 0;
            if (near) put(i, j, at(farmMask, i, j + 2) > 0 || at(farmMask, i, j + 4) > 0 ? col.bundLight : hash(i >> 1, j >> 1, 4) > 0.75 ? col.mud3 : col.bundTop);
          }

          // 道路：路面比路邊低，北側露出路緣石的側面，南側路緣受光
          const road = at(roadMask, i, j);
          if (road > 0) {
            const fill = at(fillMask, i, j);
            if (fill > 0) {
              const style = paint[fill - 1];
              if (fill !== 2 && at(fillMask, i, j - 2) === 0) put(i, j, col.kerbEdge);
              else {
                const grain = hash(i, j, 8);
                put(i, j, grain > 0.93 ? style.hi : grain < 0.07 ? style.lo : style.asphalt);
              }
            } else {
              const style = paint[road - 1];
              if (at(roadMask, i, j - 1) === 0) put(i, j, col.kerbFace);
              else if (at(roadMask, i, j + 1) === 0) put(i, j, col.lip);
              else put(i, j, mod(i, 14) < 1 ? style.seam : style.top);
            }
          } else if (at(roadMask, i, j - 1) > 0 || at(roadMask, i, j - 3) > 0) put(i, j, at(roadMask, i, j - 1) > 0 ? col.foot : col.footFar);

          // 水圳：石岸中間的深溝，北邊看得到砌石護岸
          const water = at(waterMask, i, j);
          if (water === 2) {
            if (at(waterMask, i, j - 4) !== 2) {
              const k = at(waterMask, i, j - 1) !== 2 ? 0 : at(waterMask, i, j - 3) !== 2 ? 1 : 2;
              put(i, j, mod(i + (k & 1) * 4, 9) < 1 ? col.wallDark : k === 0 ? col.wallLight : k === 1 ? col.wall : col.wallDark);
            } else put(i, j, at(waterMask, i, j - 5) !== 2 || at(waterMask, i - 1, j) !== 2 ? col.deep : hash(i >> 2, j, 27) > 0.95 ? col.glint : col.water);
          } else if (water === 1) {
            // 石岸：旁邊有路就只留一道窄邊，讓沿岸的路露出來
            if (road <= 0) put(i, j, at(waterMask, i, j + 2) === 2 ? col.wallLight : hash(i >> 1, j >> 1, 12) > 0.6 ? col.bank : col.bank2);
            else if (at(waterMask, i, j + 1) === 2 || at(waterMask, i, j - 1) === 2 || at(waterMask, i - 1, j) === 2 || at(waterMask, i + 1, j) === 2) put(i, j, col.wallLight);
          } else if (road <= 0 && at(waterMask, i, j - 2) === 1) put(i, j, col.wallDark);
        }
        if (j % 16 === 15) yield;
      }

      // 稻株：一叢叢立在水田裡
      const inside = (x, y) => at(farmMask, Math.round(x * ART), Math.round(y * ART)) > 0;
      for (const a of areas) {
        if (a.k !== 'farm') continue;
        const xs = a.p.map((p) => p[0]), ys = a.p.map((p) => p[1]);
        const x0 = Math.max(2, Math.min(...xs)), x1 = Math.min(P.mapW - 2, Math.max(...xs));
        const y0 = Math.max(4, Math.min(...ys)), y1 = Math.min(P.mapH - 2, Math.max(...ys));
        const tuft = [C('#4f7a44'), C('#5f8f34'), C('#a9cc58'), C('#7aa83a')];
        for (let row = Math.ceil(y0 / 5.5); row * 5.5 < y1; row++) {
          const y = row * 5.5 + 3;
          for (let x = Math.ceil(x0 / 4) * 4 + (row & 1 ? 2 : 0); x < x1; x += 4) {
            if (!inside(x, y) || !inside(x - 3, y - 3) || !inside(x + 3, y + 1) || !pointInPoly(x, y, a.p)) continue;
            s.rect(x, y, x + 2, y + 0.5, tuft[0]);
            s.rect(x - 0.5, y - 1.5, x + 0.5, y, tuft[1]);
            s.rect(x + 0.5, y - 2.5, x + 1, y, tuft[hash(x, y, 3) > 0.5 ? 2 : 3]);
            s.rect(x + 1.5, y - 1.5, x + 2, y, tuft[3]);
          }
        }
      }
      yield;

      // 路面標線
      for (const r of roads) {
        const style = ROADS[r.k];
        if (!style.lane) continue;
        walkLine(r.p, 10, 0, (x, y, dx, dy) => {
          if (x < -6 || y < -6 || x > P.mapW + 6 || y > P.mapH + 6) return;
          s.line(x, y, x + dx * 5, y + dy * 5, 0.9, C(style.lane));
        });
      }

      // 橋：路跨過水圳的地方加矮欄杆
      for (const w of waters) {
        for (let n = 0; n < w.length - 1; n++) {
          for (const r of roads) {
            for (let m = 0; m < r.p.length - 1; m++) {
              const hit = cross(w[n], w[n + 1], r.p[m], r.p[m + 1]);
              if (!hit || hit[0] < 4 || hit[0] > P.mapW - 4 || hit[1] < 4 || hit[1] > P.mapH - 4) continue;
              // 沿著水圳走的路只是偶爾碰到中線，不算過橋
              const wl = Math.hypot(w[n + 1][0] - w[n][0], w[n + 1][1] - w[n][1]) || 1;
              const rl = Math.hypot(r.p[m + 1][0] - r.p[m][0], r.p[m + 1][1] - r.p[m][1]) || 1;
              const sine = Math.abs(((w[n + 1][0] - w[n][0]) * (r.p[m + 1][1] - r.p[m][1]) - (w[n + 1][1] - w[n][1]) * (r.p[m + 1][0] - r.p[m][0])) / (wl * rl));
              if (sine < 0.5) continue;
              const len = Math.hypot(r.p[m + 1][0] - r.p[m][0], r.p[m + 1][1] - r.p[m][1]) || 1;
              const dx = (r.p[m + 1][0] - r.p[m][0]) / len, dy = (r.p[m + 1][1] - r.p[m][1]) / len;
              const side = Math.max(4, ROADS[r.k].fill / 2 + 2), half = 6;
              s.line(hit[0] - dx * half + 1, hit[1] - dy * half + 2, hit[0] + dx * half + 1, hit[1] + dy * half + 2, side * 2, C('#1d2a3a'));
              s.line(hit[0] - dx * half, hit[1] - dy * half, hit[0] + dx * half, hit[1] + dy * half, side * 2, C(ROADS[r.k].asphalt));
              for (const sign of [-1, 1]) {
                const cx = hit[0] - dy * side * sign, cy = hit[1] + dx * side * sign;
                const a = [cx - dx * half, cy - dy * half], b = [cx + dx * half, cy + dy * half];
                s.line(a[0], a[1], b[0], b[1], 1.6, C('#b9b29e'));
                for (let t = 0; t <= 1.001; t += 0.34) {
                  const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
                  s.rect(px - 0.4, py - 2.4, px + 0.6, py, C('#d8d2c0'));
                }
                s.line(a[0], a[1] - 2.4, b[0], b[1] - 2.4, 0.9, C('#f4efdd'));
                for (const [px, py] of [a, b]) s.rect(px - 0.6, py - 3.4, px + 0.9, py + 0.4, C('#c4533a'));
              }
            }
          }
        }
      }
    }

    /* ---------- 高的東西 ---------- */
    const objects = [];

    // 斜屋頂：屋簷沿腳印外擴，屋脊沿最長邊的方向
    function hipRoof(s, foot, z, rise, hex) {
      const r = R(hex);
      const cx = foot.reduce((a, p) => a + p[0], 0) / foot.length, cy = foot.reduce((a, p) => a + p[1], 0) / foot.length;
      let ax = 1, ay = 0, longest = 0;
      for (let i = 0; i < foot.length; i++) {
        const a = foot[i], b = foot[(i + 1) % foot.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l > longest) { longest = l; ax = (b[0] - a[0]) / l; ay = (b[1] - a[1]) / l; }
      }
      let along = 0, across = 0;
      for (const p of foot) {
        along = Math.max(along, Math.abs((p[0] - cx) * ax + (p[1] - cy) * ay));
        across = Math.max(across, Math.abs(-(p[0] - cx) * ay + (p[1] - cy) * ax));
      }
      const ridge = Math.max(0, along - across * 0.75);
      const eave = foot.map((p) => {
        const d = Math.hypot(p[0] - cx, p[1] - cy) || 1;
        return [p[0] + ((p[0] - cx) / d) * 1.8, p[1] + ((p[1] - cy) / d) * 1.8];
      });
      const top = eave.map((p) => {
        const t = Math.max(-ridge, Math.min(ridge, (p[0] - cx) * ax + (p[1] - cy) * ay));
        return [cx + ax * t, cy + ay * t];
      });
      const faces = eave.map((a, i) => {
        const j = (i + 1) % eave.length, b = eave[j], c = top[j], d = top[i];
        // 面的法線（x 右、u 上、v 朝鏡頭）
        const e1 = [b[0] - a[0], 0, b[1] - a[1]];
        const mid = [(c[0] + d[0]) / 2 - (a[0] + b[0]) / 2, rise, (c[1] + d[1]) / 2 - (a[1] + b[1]) / 2];
        let n = [e1[1] * mid[2] - e1[2] * mid[1], e1[2] * mid[0] - e1[0] * mid[2], e1[0] * mid[1] - e1[1] * mid[0]];
        if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
        return { a, b, c, d, level: lit(n[0], n[1], n[2]), depth: (a[1] + b[1]) / 2 };
      }).sort((p, q) => p.depth - q.depth);
      for (const f of faces) {
        const level = Math.max(1, f.level);
        s.poly([pt(f.a[0], f.a[1], z), pt(f.b[0], f.b[1], z), pt(f.c[0], f.c[1], z + rise), pt(f.d[0], f.d[1], z + rise)],
          (x, y, i, j) => (mod(j, 5) === 0 ? r[level - 1] : r[level]));
        const e0 = pt(f.a[0], f.a[1], z), e1 = pt(f.b[0], f.b[1], z);
        s.line(e0[0], e0[1], e1[0], e1[1], 1.1, f.depth > cy ? r[0] : r[1]);
        const up = pt(f.d[0], f.d[1], z + rise);
        s.line(e0[0], e0[1], up[0], up[1], 0.8, r[Math.min(4, level + 1)]);
      }
      const p0 = pt(cx - ax * ridge, cy - ay * ridge, z + rise), p1 = pt(cx + ax * ridge, cy + ay * ridge, z + rise);
      s.line(p0[0], p0[1], p1[0], p1[1], 1.6, r[4]);
      return { cx, cy, ax, ay, ridge, eave };
    }

    // 房子的牆：腳印上每一面朝鏡頭的牆，帶窗、門、屋簷下的影子
    function walls(s, foot, h, wallHex, { window = '#7fb0d4', door = '#7a4a34', lintel = null, z0 = 0 } = {}) {
      const r = R(wallHex);
      A.prism(s, foot, h, {
        z0,
        wall: (dist, z, level, len) => {
          if (z > h - 1.6) return r[Math.max(0, level - 2)];
          if (z < 1.4) return r[Math.max(0, level - 2)];
          if (lintel && z > h - 3.2) return rgbOf(lintel);
          const bay = len / Math.max(1, Math.round(len / 6.5));
          const n = Math.floor(dist / bay), u = dist - n * bay;
          const middle = n === Math.floor(Math.max(1, Math.round(len / 6.5)) / 2);
          if (middle && level >= 3 && u > bay / 2 - 1.8 && u < bay / 2 + 1.8 && z < 7) return rgbOf(u < bay / 2 - 1.1 || u > bay / 2 + 1.1 || z > 6.3 ? '#f4e8c8' : door);
          if (u > bay / 2 - 1.8 && u < bay / 2 + 1.8 && z > 3.5 && z < 8) {
            if (z > 7.3) return rgbOf('#1f3350');
            if (u < bay / 2 - 1.2 || u > bay / 2 + 1.2 || z < 4.1) return rgbOf('#f8f4e6');
            return rgbOf(level >= 3 ? window : '#3d5f86');
          }
          return r[level];
        },
      });
    }

    const buildings = P.buildings.map((b) => {
      const foot = open(b.p);
      const seed = Math.abs(Math.round(b.p.reduce((sum, p) => sum + p[0], 0) + b.maxY));
      return { foot, seed, kind: b.kind, minX: b.minX, maxX: b.maxX, minY: b.minY, maxY: b.maxY };
    });

    for (const b of buildings) {
      const temple = b.kind === 'temple';
      const h = temple ? 9 : 10 + (b.seed % 3);
      const small = Math.min(b.maxX - b.minX, b.maxY - b.minY);
      const rise = temple ? 7 : Math.max(4.5, Math.min(7, small * 0.45));
      const object = {
        x0: b.minX, x1: b.maxX, footprint: b.foot,
        base: baseline(b.foot, b.maxY),
        shadows: [castPoly(b.foot, h + rise * 0.6)],
      };
      if (!temple) {
        const wall = HOUSE_WALLS[b.seed % HOUSE_WALLS.length], roof = HOUSE_ROOFS[(b.seed >> 1) % HOUSE_ROOFS.length];
        object.draw = (s) => {
          walls(s, b.foot, h, wall);
          const top = hipRoof(s, b.foot, h, rise, roof);
          // 屋頂上的水塔或氣窗，讓每棟房子不一樣
          if (b.seed % 3 === 0) {
            const [tx, ty] = pt(top.cx, top.cy, h + rise);
            s.rect(tx - 2, ty - 4, tx + 2, ty, rgbOf('#c9d2da'));
            s.rect(tx + 0.5, ty - 4, tx + 2, ty, rgbOf('#8f9aa6'));
            s.ellipse(tx, ty - 4, 2, 1, rgbOf('#eef4f8'));
          }
        };
      } else {
        // 廟的腳印很小：靠寬大的屋簷、石台、屋脊燕尾和燈籠認出來，不往上堆高
        const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
        const grow = (f) => b.foot.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]);
        object.shadows = [castPoly(grow(1.3), 16)];
        object.draw = (s) => {
          const stone = R('#d9d2bc');
          A.prism(s, grow(1.3), 1.8, { wall: (dist, z, level) => stone[Math.max(0, level - 1)], top: () => stone[4] });
          walls(s, b.foot, h, '#b8392a', { window: '#f0b04e', door: '#e8b84a', lintel: '#2f7a6a' });
          hipRoof(s, grow(1.3), h, 3.6, '#e0862a');
          walls(s, grow(0.55), h + 6, '#a82f24', { window: '#f0b04e', z0: h + 2 });
          const top = hipRoof(s, grow(0.95), h + 6, 3.6, '#d8572f');
          const gold = R('#f2b749');
          const ridgeZ = h + 9.6;
          const end = (sign) => pt(top.cx + top.ax * (top.ridge + 2.5) * sign, top.cy + top.ay * (top.ridge + 2.5) * sign, ridgeZ);
          const [lx, ly] = end(-1), [rx, ry] = end(1);
          s.line(lx, ly, rx, ry, 1.8, gold[3]);
          // 屋脊兩端翹起的燕尾、中間寶珠
          for (const [x, y, sign] of [[lx, ly, -1], [rx, ry, 1]]) s.line(x, y, x + sign * 1.8, y - 2.8, 1.3, gold[3]);
          const [gx, gy] = pt(top.cx, top.cy, ridgeZ);
          s.ellipse(gx, gy - 1.8, 1.6, 2, gold[4]);
          // 兩盞紅燈籠
          for (const x of [b.minX - 2, b.maxX + 2]) {
            const y = b.maxY + 0.5;
            s.rect(x - 0.5, y - 8, x + 0.5, y, rgbOf('#5a3a28'));
            s.ellipse(x, y - 6, 1.9, 2.3, rgbOf('#e0342a'));
            s.rect(x - 1.2, y - 8.6, x + 1.4, y - 7.8, gold[3]);
          }
        };
      }
      objects.push(object);
    }

    // 北園國小校門：兩根門柱、橫匾和升旗桿（位置照舊畫法）
    if (P.gate) {
      const gx = P.gate.x, gy = P.gate.y + 2;
      const stone = R('#d9c8a2');
      for (const x0 of [gx - 12, gx + 8]) {
        objects.push({
          base: () => gy + 2,
          shadows: [castRect(x0, gy - 2, x0 + 4, gy + 2, 17)],
          draw(s) {
            block(s, x0, gy - 2, x0 + 4, gy + 2, 0, 15, { front: (u, z) => stone[z < 2 ? 1 : mod(z, 4) < 0.6 ? 2 : 3], side: flat(stone[1]) });
            pyramid(s, x0, gy - 2, x0 + 4, gy + 2, 15, 4, '#c4533a', 1);
          },
        });
      }
      objects.push({
        base: () => gy + 2,
        draw(s) {
          block(s, gx - 8, gy - 1, gx + 8, gy + 1, 11, 16, {
            front: (u, z) => (u < 0.8 || u > 15 || z < 11.8 || z > 15.2 ? R('#e8b84a')[3] : mod(u, 4) > 1.2 && mod(u, 4) < 2.8 && z > 12.4 && z < 14.8 ? rgbOf('#fff1d0') : R('#8a3a30')[3]),
            top: flat(R('#8a3a30')[4]),
          });
        },
      });
      objects.push({
        base: () => gy + 2,
        shadows: [castRect(gx + 15, gy, gx + 17, gy + 2, 26)],
        draw(s) {
          post(s, gx + 16, gy + 1, 26, '#c9a878', 1.6);
          const [fx, fy] = pt(gx + 16, gy + 1, 26);
          s.rect(fx + 0.5, fy, fx + 8, fy + 5, rgbOf('#e8483c'));
          s.rect(fx + 1.5, fy + 0.5, fx + 4, fy + 3, rgbOf('#ffffff'));
          s.ellipse(fx, fy - 0.5, 1.4, 1.4, rgbOf('#ffd23c'));
        },
      });
    }

    // 水面流動的亮點（每格畫在最上層，只有幾個小方塊）
    const glints = [];
    for (const w of waters) {
      for (const frame of [0, 1]) {
        walkLine(w, 12, frame ? 6 : 0, (x, y, dx, dy) => {
          if (x > 2 && y > 2 && x < P.mapW - 2 && y < P.mapH - 2) glints.push({ frame, x: Math.round(x - dx * 1.5), y: Math.round(y - dy * 1.5) + 1 });
        });
      }
    }

    return { ground, objects, glints };
  }

  /* ---------- 路上和田裡的小動物 ---------- */
  // 白鷺鷥：0 站、1、2 走、3 低頭啄
  function egretModel() {
    const Kit = PGS.SpriteKit;
    const c = (h, opt) => Kit.C(PGS.ExploreArt.rgbOf(h), opt);
    const col = { white: c('#fbfbf4'), shade: c('#dfe4e8'), leg: c('#3a3448'), beak: c('#ffb447'), eye: c('#18122a', { glow: true, pri: true }) };
    return {
      name: 'egret',
      frames: 4,
      build(f) {
        const m = Kit.Parts();
        const step = f === 1 ? 4 : f === 2 ? -4 : 0;
        for (const side of [-1, 1]) m.cap([3 * side, 0, 16], [3 * side, side * step, 1], 1.4, col.leg);
        m.ball([0, -2, 21], [8, 13, 8], col.white, 2.4);
        m.ball([0, -13, 20], [4, 7, 3.6], col.shade, 2);
        const head = f === 3 ? [0, 20, 10] : [0, 11, 41];
        m.cap([0, 6, 24], head, 2.8, col.white);
        m.ball(head, [4.4, 4.6, 4], col.white, 2.4);
        m.cap([head[0], head[1] + 3, head[2] - 0.5], [head[0], head[1] + 12, head[2] - (f === 3 ? 6 : 2)], 1.3, col.beak);
        for (const side of [-1, 1]) m.ball([3.6 * side, head[1] + 1, head[2] + 1], [1.3, 1.4, 1.4], col.eye, 2);
        return m.list;
      },
    };
  }
  // 飛過的白鷺鷥：兩格翅膀上下
  function flyerModel() {
    const Kit = PGS.SpriteKit;
    const c = (h) => Kit.C(PGS.ExploreArt.rgbOf(h));
    const col = { white: c('#fbfbf4'), shade: c('#dfe4e8'), beak: c('#ffb447'), leg: c('#3a3448') };
    return {
      name: 'flyer',
      frames: 2,
      build(f) {
        const m = Kit.Parts();
        m.ball([0, 0, 24], [5, 13, 5], col.white, 2.4);
        m.cap([0, 10, 25], [0, 18, 30], 2.2, col.white);
        m.ball([0, 19, 31], [3.4, 4, 3], col.white, 2.4);
        m.cap([0, 21, 31], [0, 28, 30], 1.2, col.beak);
        m.cap([0, -12, 23], [0, -24, 21], 1.2, col.leg);
        const tip = f ? 40 : 10;
        for (const side of [-1, 1]) {
          m.cap([4 * side, 1, 25], [15 * side, 0, f ? 34 : 18], 3.4, col.white);
          m.cap([15 * side, 0, f ? 34 : 18], [26 * side, -3, tip], 2.4, col.shade);
        }
        return m.list;
      },
    };
  }

  // 每一幀用的圖（整頁只烤一次）
  function* bakeAll(P) {
    const A = PGS.ExploreArt;
    const hero = yield* A.heroSheet(0.74);
    const trees = [];
    for (const [kind, seed, k] of [['green', 1, 0.6], ['deep', 2, 0.55], ['olive', 3, 0.58], ['green', 4, 0.52], ['pink', 5, 0.58]]) {
      trees.push(yield* PGS.SpriteBake.bakeSteps(A.treeModel(kind, seed), { k, dirs: [2] }));
      yield;
    }
    const s = scene(P);
    // 樹的種類照舊畫法的規則：seed % 11 是 0 開粉紅花、3 是黃綠色
    for (const t of P.trees) {
      const variant = t.seed % 11;
      s.objects.push(A.treeObject(trees[variant === 0 ? 4 : variant === 3 ? 2 : t.seed % 2 ? 1 : t.seed % 4 ? 3 : 0], t.x, t.y));
    }
    const map = yield* A.composeSteps(P.mapW, P.mapH, s.ground, s.objects);
    const ready = { map, hero, kids: null, egret: null, flyer: null, glints: s.glints };
    yield { early: ready };
    // 地圖和主角先上場；居民、白鷺鷥接著烤
    ready.kids = yield* A.kidSheets();
    const egret = yield* PGS.SpriteBake.bakeSteps(egretModel(), { k: 0.5, dirs: [0, 4] });
    egret.ghost = A.ghostOf(egret);
    ready.egret = egret;
    ready.flyer = yield* PGS.SpriteBake.bakeSteps(flyerModel(), { k: 0.55, dirs: [0] });
    return ready;
  }

  /** 第一次呼叫時開始準備；之後回傳同一個狀態 { ready, failed, scene, ms } */
  function load(P, pace, settled) {
    if (!state) state = PGS.ExploreArt.createLoader(() => bakeAll(P), pace, settled);
    return state;
  }

  /**
   * 畫一格。actors：{ hero:{x,y,dir,frame,lift}, people:[{x,y,dir,frame}], egrets:[{x,y,dir,frame}], flyer:{x,y,frame}, water }。
   * under(ctx, k, ox, oy) 由呼叫端畫路牌和校園範圍。回傳 ExploreArt.draw 的結果
   */
  function draw(ctx, outW, outH, cam, actors, under) {
    const A = PGS.ExploreArt;
    const { map, hero, kids, egret, flyer, glints } = state.scene;
    const list = (kids ? actors.people.map((p, i) => ({ ...p, sheet: kids[i % kids.length] })) : [])
      .concat(egret ? actors.egrets.map((e) => ({ ...e, sheet: egret })) : []);
    const layers = {
      under(c, k, ox, oy) {
        c.setTransform(k / A.ART, 0, 0, k / A.ART, -ox, -oy);
        c.fillStyle = '#d4f2ff';
        for (const g of glints) if (g.frame === actors.water) c.fillRect(g.x * A.ART, g.y * A.ART, 6, 2);
        under(c, k, ox, oy);
      },
      over(put) {
        const f = actors.flyer;
        if (!f || !flyer) return;
        const x = Math.round(f.x * A.ART), y = Math.round(f.y * A.ART);
        const cell = flyerCell(flyer, f.frame);
        put(cell, x - flyer.anchorX, y - flyer.anchorY);
      },
    };
    return A.draw(ctx, outW, outH, map, cam, list, { ...actors.hero, sheet: hero }, null, layers);
  }

  // 飛鳥的每一格切成獨立小圖，才能用 put 貼
  const flyerCells = [];
  function flyerCell(sheet, frame) {
    if (!flyerCells[frame]) {
      const c = PGS.ExploreArt.makeCanvas(sheet.cellW, sheet.cellH);
      c.getContext('2d').drawImage(sheet.canvas, frame * sheet.cellW, 0, sheet.cellW, sheet.cellH, 0, 0, sheet.cellW, sheet.cellH);
      flyerCells[frame] = c;
    }
    return flyerCells[frame];
  }

  PGS.ExploreTown = { load, draw };
})(window);
