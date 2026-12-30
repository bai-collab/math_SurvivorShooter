(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const CAM_HEIGHT = 18;
  const CAM_OFFSET_Z = 24;
  const TILT_X = -Math.atan2(CAM_HEIGHT, CAM_OFFSET_Z);
  // 正交攝影機的垂直半視野（世界單位）；水平半視野 = VIEW_SIZE × 視窗寬高比
  const VIEW_SIZE = 13.5;

  function createPool(scene, texture, maxCount, w, h, useColor = false) {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    mesh.count = 0;
    mesh.frustumCulled = false;
    if (useColor) {
      const white = new THREE.Color(0xffffff);
      for (let i = 0; i < maxCount; i++) {
        mesh.setColorAt(i, white);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    scene.add(mesh);
    return mesh;
  }

  function createTerrainCircleTexture(fillColor, ringColor, dotColor) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const dx = x - 15.5;
        const dy = y - 15.5;
        const r = Math.hypot(dx, dy);
        if (r > 15) continue;
        if (r > 13.3) {
          ctx.fillStyle = ringColor;
          ctx.fillRect(x, y, 1, 1);
        } else if ((x * 7 + y * 13) % 19 === 0) {
          ctx.fillStyle = dotColor;
          ctx.fillRect(x, y, 1, 1);
        } else {
          ctx.fillStyle = fillColor;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  function pixelTexture(size, paint, height = size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = height;
    const ctx = c.getContext('2d');
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < size; x++) {
        const fill = paint(x, y);
        if (!fill) continue;
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  // 答錯兩次的爆炸圖（程式畫的像素圖，一個圖素 = 1/14 單位，和場景同一套像素大小）。
  // 由小到大兩格、完整一格、散開兩格；減少動態時只用完整那一格。
  const BLAST_PX = 92; // 爆炸圖邊長（圖素）
  const BLAST_UNITS = BLAST_PX / 14;

  function blastFrameName(t, duration, reduced) {
    if (reduced) return 'full';
    if (t < 0.08) return 'grow1';
    if (t < 0.16) return 'grow2';
    if (t < duration - 0.24) return 'full';
    return t < duration - 0.12 ? 'burst1' : 'burst2';
  }

  // 不規則尖角的外形：回傳某個角度的半徑
  function spikeRadius(angle, radius, count, phase, depth) {
    const s = ((angle + Math.PI) / (Math.PI * 2)) * count + phase;
    const k = Math.floor(s) % count;
    const tip = 1 - Math.abs(2 * (s - Math.floor(s)) - 1);
    return radius * (1 - depth + depth * tip * (0.55 + 0.45 * hashUnit(k, count)));
  }

  // radius 是火團半徑（圖素），hole 是中間散掉的半徑
  function createBlastTexture(radius, hole, smoke) {
    const mid = BLAST_PX / 2;
    const k = radius / 40;
    // 一朵煙 = 三個疊在一起的圓
    const puffs = [[-2.5, 33, 7], [-0.62, 34, 6.5], [-1.75, 36, 5.5], [2.7, 33, 5], [0.45, 34, 4.5]]
      .flatMap(([a, d, size]) => {
        const cx = Math.cos(a) * d * k, cy = Math.sin(a) * d * k, big = size * k * smoke;
        return [[cx, cy - big * 0.35, big], [cx - big * 0.85, cy + big * 0.25, big * 0.72], [cx + big * 0.85, cy + big * 0.3, big * 0.66]];
      });
    const chunks = [[-2.15, 42], [-1.05, 43], [0.05, 42], [2.95, 42], [1.25, 41]];
    return pixelTexture(BLAST_PX, (x, y) => {
      const dx = x + 0.5 - mid, dy = y + 0.5 - mid;
      for (const [a, d] of chunks) {
        const cx = Math.abs(dx - Math.cos(a) * d * k), cy = Math.abs(dy - Math.sin(a) * d * k);
        if (cx + cy <= 3.5) return cx + cy <= 1.8 ? '#8a5a34' : '#1c0f10';
      }
      let cloud = null; // 這個圖素離哪一團煙最近（負的表示在裡面）
      for (const [cx, cy, big] of puffs) {
        const edge = Math.hypot(dx - cx, dy - cy) - big;
        if (edge <= 0 && (!cloud || edge < cloud.edge)) cloud = { edge, low: (dy - cy) / big };
      }
      if (cloud) return cloud.edge > -1.3 ? '#51475c' : cloud.low > 0.35 ? '#8f869c' : cloud.low < -0.35 ? '#e4dfea' : '#bcb5c6';
      const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (hole && r < spikeRadius(a, hole, 9, 0.5, 0.3)) return null;
      const edge = spikeRadius(a, radius, 13, 0, 0.3);
      if (r > edge) return null;
      if (r > edge - 2.2) return '#3a0d10';
      if (r <= spikeRadius(a, radius * 0.25, 7, 0.3, 0.15)) return '#ffffff';
      if (r <= spikeRadius(a, radius * 0.46, 8, 0.7, 0.2)) return '#fff6c0';
      if (r <= spikeRadius(a, radius * 0.66, 9, 0.2, 0.25)) return '#ffd22e';
      if (r <= spikeRadius(a, radius * 0.86, 11, 0.4, 0.28)) return '#ff8a1c';
      return '#e2361a';
    });
  }

  // 裂成兩半的踏板（灰階，畫的時候乘上踏板顏色）：兩半往左右掀開、焦黑的鋸齒裂口、飛出的碎片
  const BROKEN_PAD_W = 84, BROKEN_PAD_H = 46;
  function createBrokenPadTexture() {
    const chunks = [[7, 8], [78, 7], [3, 33], [81, 34], [42, 40]];
    return pixelTexture(BROKEN_PAD_W, (x, y) => {
      for (const [cx, cy] of chunks) {
        const d = Math.abs(x - cx) + Math.abs(y - cy) * 1.2;
        if (d <= 4.5) return d <= 2.4 ? '#ffffff' : '#141022';
      }
      // side -1 是左半、1 是右半；u 是離那一半圓心的橫向距離，往裂口（中間）的方向超過鋸齒線就切掉
      for (const side of [-1, 1]) {
        const u = x + 0.5 - (42 + side * 18), v = y + 0.5 - 26 - u * side * -0.32;
        const r = Math.hypot(u / 17, v / 11);
        const zig = Math.abs(((y + 64) % 8) - 4) - 2;
        const gap = u * side + 3 + zig; // 離裂口的距離
        if (r > 1 || gap < 0) continue;
        if (r > 0.84) return '#141022';
        if (gap < 3.5) return gap < 1.2 ? '#ffffff' : '#1d1418'; // 裂口：亮邊加焦黑
        if (hashUnit(x >> 2, y >> 2) < 0.16) return '#3a2c30'; // 焦痕
        return r > 0.56 ? '#ffffff' : r > 0.44 ? '#141022' : '#8c8c8c';
      }
      return null;
    }, BROKEN_PAD_H);
  }

  function createBlastArt(scene) {
    const frames = {
      grow1: createBlastTexture(20, 0, 0.6),
      grow2: createBlastTexture(31, 0, 0.8),
      full: createBlastTexture(41, 0, 1),
      burst1: createBlastTexture(42, 15, 1.15),
      burst2: createBlastTexture(43, 27, 1.3),
    };
    const sprite = (map, width, height, order, layer) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
      s.renderOrder = order;
      s.scale.set(width, height, 1);
      if (layer && s.layers) s.layers.set(layer);
      s.visible = false;
      scene.add(s);
      return s;
    };
    // 扣血大字：比一般傷害數字大約兩倍半
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 96;
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    return {
      frames,
      fire: sprite(frames.full, BLAST_UNITS, BLAST_UNITS, 0.5),
      pieces: sprite(createBrokenPadTexture(), BROKEN_PAD_W / 14, BROKEN_PAD_H / 14, 0.6),
      number: sprite(texture, 3.6, 1.8, 97, TEXT_LAYER),
      ctx: canvas.getContext('2d'),
      texture,
    };
  }

  function paintBlastNumber(art, value) {
    const ctx = art.ctx;
    ctx.clearRect(0, 0, 192, 96);
    ctx.font = 'bold 72px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(`−${value}`, 96, 50, 172);
    ctx.fillStyle = '#ff2d2d';
    ctx.fillText(`−${value}`, 96, 50, 172);
    art.texture.needsUpdate = true;
  }

  // 答案踏板（灰階，畫的時候乘上踏板顏色）：深色外緣、亮色粗圈、淡色面、中間兩個往下的箭頭表示「踩這裡」
  function createAnswerPadTexture() {
    return pixelTexture(32, (x, y) => {
      const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy);
      if (r > 15.5) return null;
      if (r > 14) return '#141022';
      if (r > 10.5) return '#ffffff';
      if (r > 9.5) return '#141022';
      const chevron = Math.abs(dx) <= 6 && [-4, 2].some((top) => {
        const t = dy - (top + 4 - Math.abs(dx) * 0.7);
        return t > -2.4 && t <= 0.6;
      });
      return chevron ? '#ffffff' : '#8c8c8c';
    });
  }

  // 地面光環（虛線圈），只在立體畫法用
  function createRingTexture(color) {
    return pixelTexture(32, (x, y) => {
      const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy);
      if (r > 15.5 || r < 11) return null;
      const dash = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 16) % 2 === 0;
      if (r > 14.4 || r < 12) return dash ? '#1a1030' : null;
      return dash ? color : null;
    });
  }

  // 主角記號：頭上向下的箭頭加腳下一圈，亮綠色深色邊（怪物、寶石、預警圈都沒用這個顏色），
  // 畫在怪群之上、固定不閃
  // 站在毒霧裡扣血時掛在主角右上角的骷髏牌（固定不閃，減少動態也一樣）
  function createPoisonBadge() {
    const skull = PGS.POISON_SKULL;
    const on = (x, y) => !!skull[y - 1]?.[x - 1] && skull[y - 1][x - 1] !== '.';
    const map = pixelTexture(15, (x, y) => {
      if (on(x, y)) return skull[y - 1][x - 1] === 'X' ? '#e8ffd0' : '#142814';
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) return '#142814';
      // 右邊兩顆往上冒的泡
      for (const [bx, by, r] of [[12.5, 7.5, 1.5], [13, 2.5, 1.2]]) {
        const d = Math.hypot(x - bx, y - by);
        if (d <= r) return '#aaff64';
        if (d <= r + 0.9) return '#142814';
      }
      return null;
    }, 12);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    sprite.renderOrder = 97;
    sprite.scale.set(15 / 11, 12 / 11, 1);
    if (sprite.layers) sprite.layers.set(TEXT_LAYER);
    sprite.visible = false;
    return sprite;
  }

  function createPlayerMarker() {
    const lime = '#b4ff39', dark = '#140f24';
    const arrow = pixelTexture(17, (x, y) => {
      const d = Math.abs(x - 8), half = 8 - y; // 第 y 列的半寬
      if (d > half) return null;
      return y === 0 || d > half - 2.4 || y >= 8 ? dark : lime;
    }, 10);
    const ring = pixelTexture(32, (x, y) => {
      const r = Math.hypot((x - 15.5) / 15.5, (y - 9) / 9);
      if (r > 1 || r < 0.66) return null;
      return r > 0.92 || r < 0.76 ? dark : lime;
    }, 19);
    const group = new THREE.Group();
    for (const [map, w, h, y, order] of [[ring, 32 / 14, 19 / 14, 0.05, 95], [arrow, 17 / 13, 10 / 13, 3.2, 96]]) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
      sprite.renderOrder = order;
      sprite.scale.set(w, h, 1);
      sprite.position.set(0, y, 0);
      if (sprite.layers) sprite.layers.set(TEXT_LAYER);
      group.add(sprite);
    }
    group.visible = false;
    return group;
  }

  // 踏板到牌子的連接線：深色底線上疊踏板顏色的細線，踏板中心一個菱形點
  function createAnswerLink(scene, color) {
    const group = new THREE.Group();
    const part = (tone, order) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: tone, depthTest: false, depthWrite: false, transparent: true }));
      mesh.renderOrder = order;
      if (mesh.layers) mesh.layers.set(TEXT_LAYER);
      group.add(mesh);
      return mesh;
    };
    const edge = part(0x140f24, 97);
    const core = part(color, 98);
    for (const [tone, order, size] of [[0x140f24, 97, 0.46], [color, 99, 0.28]]) {
      const dot = part(tone, order);
      dot.scale.set(size, size, 1);
      dot.rotation.z = Math.PI / 4;
    }
    group.visible = false;
    scene.add(group);
    return { group, edge, core };
  }

  function createTelegraphTexture(isRing) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const r = Math.hypot(x - 15.5, y - 15.5);
        if (r > 15) continue;
        if (isRing) {
          if (r >= 13.0) {
            ctx.fillStyle = '#ff384c';
            ctx.fillRect(x, y, 1, 1);
          } else if (r >= 11.6 && (x + y) % 2 === 0) {
            ctx.fillStyle = '#ff8a96';
            ctx.fillRect(x, y, 1, 1);
          }
        } else {
          ctx.fillStyle = r > 13.8 ? '#ff4455' : 'rgba(255, 56, 76, 0.55)';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  function createTerrainPool(scene, texture, maxCount) {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  // 毒霧爆開：有像素圖的平貼方片，兩張圖各一池
  function createMistPool(scene, map, maxCount) {
    const mat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.9, alphaTest: 0.5, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, maxCount);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  // 攻擊特效的像素圖（fx-art.js）：一張圖集，每個實例自己帶哪一格和顏色
  function createArtPool(scene, texture, maxCount, depthWrite) {
    const geo = new THREE.PlaneGeometry(1, 1);
    const tile = new THREE.InstancedBufferAttribute(new Float32Array(maxCount), 1);
    const color = new THREE.InstancedBufferAttribute(new Float32Array(maxCount * 3), 3);
    geo.setAttribute('aTile', tile);
    geo.setAttribute('aColor', color);
    const cols = PGS.FxArt.KINDS.length.toFixed(1), rows = PGS.FxArt.ROWS.toFixed(1);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture } },
      vertexShader: `attribute float aTile; attribute vec3 aColor; varying vec2 vUv; varying vec3 vColor;
        void main() {
          vec2 cell = vec2(mod(aTile, ${cols}), floor((aTile + 0.5) / ${cols}));
          vUv = vec2((cell.x + uv.x) / ${cols}, 1.0 - (cell.y + 1.0 - uv.y) / ${rows});
          vColor = aColor;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vColor;
        void main() {
          vec4 c = texture2D(map, vUv);
          if (c.a < 0.5) discard;
          gl_FragColor = vec4(mix(vColor * c.r, vec3(1.0), c.g), 0.95);
        }`,
      transparent: true,
      depthWrite,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, tile, color };
  }

  function createFxPool(scene, maxCount) {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    mesh.count = 0;
    mesh.frustumCulled = false;
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < maxCount; i++) {
      mesh.setColorAt(i, white);
    }
    scene.add(mesh);
    return mesh;
  }

  // 文字標籤（答案踏板題字、數字稻穀數字）：一律畫在所有世界物件之上（depthTest 關閉＋高 renderOrder），
  // 不會被寶石、怪物、子彈、障礙物蓋住。答案標籤最高，數字稻穀略低但仍高於一般世界物件與特效。
  const TEXT_LAYER = 1;
  const ANSWER_LABEL_RENDER_ORDER = 100;
  const GRAIN_LABEL_RENDER_ORDER = 55;
  // 數字稻穀牌的世界高度：畫面每世界單位像素＝畫面高 ÷ (2 × VIEW_SIZE)，1366×768 時字約 42px（數字筆畫高至少 25px）
  const GRAIN_LABEL_HEIGHT = 1.8;
  const LABEL_STYLES = {
    pad: { w: 512, h: 96, base: '#211a36', edge: '#ffd058', edgeWidth: 5, font: 56, minFont: 30, fitPlate: true },
    grain: { w: 144, h: 96, base: '#14241a', edge: '#e4ff9a', edgeWidth: 7, font: 80, minFont: 40, fitPlate: false },
  };

  // 重畫標籤：字太長時先縮字（不橫向壓扁），底板寬度依文字量測決定並置中；畫布大小固定（避免 GPU 貼圖重配）
  function paintTextLabel(label, text) {
    const { ctx, kind, canvas } = label;
    const st = LABEL_STYLES[kind] || LABEL_STYLES.pad;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    const avail = w - 36;
    let font = st.font;
    ctx.font = `bold ${font}px monospace`;
    let textW = ctx.measureText(text).width;
    if (textW > avail) {
      font = Math.max(st.minFont, Math.floor((font * avail) / textW));
      ctx.font = `bold ${font}px monospace`;
      textW = ctx.measureText(text).width;
    }
    const plateW = st.fitPlate ? Math.min(w, Math.max(110, Math.ceil(textW + 44))) : w;
    const x0 = Math.round((w - plateW) / 2);
    const edge = label.edge ? 10 : st.edgeWidth; // 踏板牌用自己踏板的顏色、框粗一點
    ctx.fillStyle = label.edge || st.edge;
    ctx.fillRect(x0, 0, plateW, h);
    ctx.fillStyle = st.base;
    ctx.fillRect(x0 + edge, edge, plateW - edge * 2, h - edge * 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#100d1b';
    ctx.fillStyle = '#fff4d0';
    ctx.strokeText(text, w / 2, h / 2 + 2, avail);
    ctx.fillText(text, w / 2, h / 2 + 2, avail);
    label.plateW = plateW;
    label.fontPx = font;
    label.texture.needsUpdate = true;
  }

  function createTextLabel(text, kind, edge) {
    const st = LABEL_STYLES[kind] || LABEL_STYLES.pad;
    const canvas = document.createElement('canvas');
    canvas.width = st.w;
    canvas.height = st.h;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }));
    sprite.renderOrder = kind === 'grain' ? GRAIN_LABEL_RENDER_ORDER : ANSWER_LABEL_RENDER_ORDER;
    if (sprite.layers) sprite.layers.set(TEXT_LAYER);
    const label = { sprite, canvas, ctx, texture, text: String(text), kind, plateW: st.w, edge };
    if (kind === 'grain') sprite.scale.set((GRAIN_LABEL_HEIGHT * st.w) / st.h, GRAIN_LABEL_HEIGHT, 1);
    paintTextLabel(label, label.text);
    return label;
  }

  function setTextLabel(label, text) {
    text = String(text);
    if (label.text === text) return;
    label.text = text;
    paintTextLabel(label, text);
  }

  // 貼圖與 SpriteMaterial 都要釋放（只釋放貼圖會讓材質留在 GPU 端）
  function disposeTextLabel(label) {
    if (label.sprite.parent) label.sprite.parent.remove(label.sprite);
    label.texture.dispose();
    label.sprite.material.dispose();
  }

  const COS_T = Math.cos(TILT_X);
  const SIN_T = Math.sin(TILT_X);

  // 數字稻穀牌蓋到主角時只把牌子移開（稻穀位置、撿取範圍、數字都不動）。
  // 座標是畫面方向、以主角腳下為原點（u 向右、v 向上，單位同世界單位）。主角框含頭上的箭頭。
  const HERO_BOX = { u: 0, v: 1.25, w: 1.5, h: 3.4 };
  const platesOverlap = (a, b) => Math.abs(a.u - b.u) < (a.w + b.w) / 2 && Math.abs(a.v - b.v) < (a.h + b.h) / 2;
  // 回傳 { du, dv, side }。side 傳上一次的結果：另一邊沒有明顯比較近就不換邊，牌子不會來回跳
  function placeGrainPlate(plate, others, side) {
    if (!platesOverlap(plate, HERO_BOX)) return { du: 0, dv: 0, side: null };
    const x = (HERO_BOX.w + plate.w) / 2 + 0.01;
    const y = (HERO_BOX.h + plate.h) / 2 + 0.01;
    const moves = [
      ['right', x - plate.u, 0], ['left', -x - plate.u, 0],
      ['up', 0, HERO_BOX.v + y - plate.v], ['down', 0, HERO_BOX.v - y - plate.v],
    ];
    let best = null;
    for (const [name, du, dv] of moves) {
      const moved = { u: plate.u + du, v: plate.v + dv, w: plate.w, h: plate.h };
      const cost = Math.hypot(du, dv) + (others.some((o) => platesOverlap(moved, o)) ? 10 : 0) - (name === side ? 0.6 : 0);
      if (!best || cost < best.cost) best = { du, dv, side: name, cost };
    }
    return { du: best.du, dv: best.dv, side: best.side };
  }
  const ANSWER_LABEL_BASE_Y = 3.25;
  const ANSWER_LABEL_MIN_HEIGHT = 1.1;
  // 垂直安全區縮到標籤高度的這個比例以下就不再縮，視為放不下
  const ANSWER_LABEL_MIN_SCALE = 0.6;

  // 答案標籤的世界尺寸：高度約為舊版的 1.5 倍（800×600 畫面中文字高約 16～20 像素），寬度依底板量測
  function answerLabelSize(label, labelSize) {
    const h = Math.max(ANSWER_LABEL_MIN_HEIGHT, (labelSize || 2.2) * 0.37 * 1.5);
    const canvasW = label.canvas.width;
    const canvasH = label.canvas.height;
    return { h, spriteW: (h * canvasW) / canvasH, plateW: (h * label.plateW) / canvasH };
  }

  // 排列答案標籤高度：標籤固定在踏板正上方（x 與踏板圓心相同）；螢幕上與前面已放好的標籤矩形重疊時整個往上錯開。
  // items: [{ x, z, h, plateW }]；回傳每個標籤的世界 y。螢幕垂直座標 v = y × cosθ + z × SIN_T（SIN_T 為負，z 越大越靠下）。
  function layoutAnswerLabelHeights(items) {
    const placed = [];
    return items.map((it) => {
      let y = ANSWER_LABEL_BASE_Y;
      for (let attempt = 0; attempt < 8; attempt++) {
        const v = y * COS_T + it.z * SIN_T;
        const hit = placed.find((r) => Math.abs(r.x - it.x) < (r.w + it.plateW) / 2 + 0.05 && Math.abs(r.v - v) < (r.h + it.h) / 2 + 0.05);
        if (!hit) break;
        y += (it.h * 1.1) / COS_T;
      }
      placed.push({ x: it.x, v: y * COS_T + it.z * SIN_T, w: it.plateW, h: it.h });
      return y;
    });
  }
  // 答案標籤可以出現的螢幕範圍（像素）。要避開的 DOM 物件：
  //   題目橫幅 .math-quiz-banner（style.css：寬螢幕 top 18%、寬 min(78vw, 760px)；手機 ≤600px top 20%、寬 92vw），
  //   HUD 頂部列（在橫幅上方），以及底部的右下虛擬搖桿與左下武器欄。
  // 橫幅高度隨題目與提示變動，這裡預留 bannerReservePx；底部預留 bottomReservePx。數值要和 style.css 一起改。
  const ANSWER_LABEL_SAFE = {
    narrowMaxWidth: 600,
    bannerTopFrac: { wide: 0.18, narrow: 0.2 },
    bannerWidth: { wideVw: 0.78, wideMaxPx: 760, narrowVw: 0.92 },
    bannerReservePx: 176,
    bottomReservePx: 150,
    marginPx: 6,
  };

  function answerLabelSafeRect(pxW, pxH) {
    const S = ANSWER_LABEL_SAFE;
    const narrow = pxW <= S.narrowMaxWidth;
    const bannerTop = pxH * (narrow ? S.bannerTopFrac.narrow : S.bannerTopFrac.wide);
    const bannerW = narrow ? pxW * S.bannerWidth.narrowVw : Math.min(pxW * S.bannerWidth.wideVw, S.bannerWidth.wideMaxPx);
    return {
      left: S.marginPx,
      right: pxW - S.marginPx,
      top: bannerTop + S.bannerReservePx + S.marginPx,
      bottom: pxH - S.bottomReservePx - S.marginPx,
      banner: { left: (pxW - bannerW) / 2, right: (pxW + bannerW) / 2, top: bannerTop, bottom: bannerTop + S.bannerReservePx },
    };
  }

  // 依實際相機投影排列答案標籤，保證每個標籤整塊落在安全範圍內、彼此不重疊。
  // items: [{ x, z, h, plateW }]（世界座標；h 為標籤高、plateW 為底板寬）。
  // view: { cx, cz, halfW, halfH, pxW, pxH }：相機對準的地面點、正交半視野（世界單位）與畫面像素。
  // 螢幕垂直座標 v = y × cosθ + (z − cz) × SIN_T（θ 為相機俯角；SIN_T 為負，z 越大越靠下）。
  // 回傳每個標籤的 { x, y, scale }：x 會往內夾進視野；底板比視野還寬時整體縮小；
  // 優先放在踏板上方 ANSWER_LABEL_BASE_Y，過近就往上錯開，超出安全範圍或放不下時改往下找空位。
  // 縮放同時考慮水平寬度與垂直安全高度；回傳陣列的 fits 為 false 表示這個視窗放不下
  //（垂直安全區小於標籤高度的 ANSWER_LABEL_MIN_SCALE 倍，或標籤堆疊後找不到不重疊的位置），呼叫端應改走暫停作答。
  function layoutAnswerLabels(items, view) {
    const unit = (2 * view.halfH) / view.pxH;
    const safe = answerLabelSafeRect(view.pxW, view.pxH);
    const xL = -view.halfW + safe.left * unit;
    const xR = view.halfW - (view.pxW - safe.right) * unit;
    const vMax = view.halfH - safe.top * unit;
    const vMin = view.halfH - safe.bottom * unit;
    const placed = [];
    let fits = true;
    const result = items.map((it) => {
      const vScale = (vMax - vMin) / it.h;
      if (vScale < ANSWER_LABEL_MIN_SCALE) fits = false;
      const scale = Math.min(1, (xR - xL) / it.plateW, Math.max(vScale, ANSWER_LABEL_MIN_SCALE));
      const w = it.plateW * scale;
      const h = it.h * scale;
      const dx = Math.min(xR - w / 2, Math.max(xL + w / 2, it.x - view.cx));
      const groundV = (it.z - view.cz) * SIN_T;
      const lo = vMin + h / 2;
      const hi = Math.max(lo, vMax - h / 2);
      const clampV = (v) => Math.min(hi, Math.max(lo, v));
      const v0 = clampV(ANSWER_LABEL_BASE_Y * COS_T + groundV);
      const free = (v) => !placed.some((r) => Math.abs(r.x - dx) < (r.w + w) / 2 + 0.05 && Math.abs(r.v - v) < (r.h + h) / 2 + 0.05);
      const step = h * 1.1;
      let v = v0;
      let found = free(v0);
      for (let k = 1; !found && k <= 8; k++) {
        for (const cand of [v0 + k * step, v0 - k * step]) {
          if (cand < lo - 1e-9 || cand > hi + 1e-9) continue;
          if (free(cand)) { v = cand; found = true; break; }
        }
      }
      if (!found) fits = false;
      placed.push({ x: dx, v, w, h });
      return { x: view.cx + dx, y: (v - groundV) / COS_T, scale };
    });
    result.fits = fits;
    return result;
  }

  // 四個踏板各一個顏色：踏板、牌子外框、連接線同色（避開沼澤的黃黑、預警圈的紅）
  const ANSWER_COLORS = [0x3fd9ff, 0xff6ec7, 0xffffff, 0xff9a2e];

  // 牌子可以放的位置：相對踏板的方向（度，90 是正上方）與離踏板邊緣的距離（世界單位）
  const PLATE_SPOTS = [];
  for (const gap of [0.15, 0.7, 1.2, 1.8, 2.6, 3.6, 5]) {
    for (const deg of [90, 270, 180, 0, 135, 45, 225, 315, 112.5, 67.5, 247.5, 292.5, 157.5, 22.5, 202.5, 337.5]) {
      PLATE_SPOTS.push({ cos: Math.cos((deg * Math.PI) / 180), sin: Math.sin((deg * Math.PI) / 180), gap, bias: deg === 270 ? 0 : deg === 225 || deg === 315 ? 0.2 : 0.4 });
    }
  }
  const PLATE_ORDERS = [1, 2, 3, 4].map((n) => {
    const all = [];
    const walk = (done) => {
      if (done.length === n) { all.push(done); return; }
      for (let i = 0; i < n; i++) if (!done.includes(i)) walk([...done, i]);
    };
    walk([]);
    return all;
  });

  // 畫面平面座標（u 向右、v 向上，世界單位）。牌子 c = {u, v}、寬高 w/h；踏板 p = {u, v, a, b}（橢圓半徑）
  const plateGap = (c, w, h, p) => Math.hypot(Math.max(0, Math.abs(p.u - c.u) - w / 2), Math.max(0, Math.abs(p.v - c.v) - h / 2));
  const plateCovers = (c, w, h, p) => {
    const du = Math.max(0, Math.abs(p.u - c.u) - w / 2) / p.a;
    const dv = Math.max(0, Math.abs(p.v - c.v) - h / 2) / p.b;
    return du * du + dv * dv < 1;
  };
  const segmentsCross = (a, b, c, d) => {
    const side = (p, q, r) => (q.u - p.u) * (r.v - p.v) - (q.v - p.v) * (r.u - p.u);
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  };

  function plateAt(k, item, pad, bounds) {
    const spot = PLATE_SPOTS[k];
    const clamp = (v, lo, hi) => Math.min(Math.max(lo, hi), Math.max(lo, v));
    return {
      u: clamp(pad.u + spot.cos * (pad.a + item.w / 2 + spot.gap), bounds.xL + item.w / 2, bounds.xR - item.w / 2),
      v: clamp(pad.v + spot.sin * (pad.b + item.h / 2 + spot.gap), bounds.vMin + item.h / 2, bounds.vMax - item.h / 2),
    };
  }

  // 一塊牌子自己的扣分：蓋到任何踏板最重，其次是離別的踏板比自己的近，再來是越遠越差
  function plateCost(c, i, items, pads) {
    const { w, h } = items[i];
    const own = plateGap(c, w, h, pads[i]);
    const centre = Math.hypot(c.u - pads[i].u, c.v - pads[i].v);
    let cost = own + centre * 0.2;
    let clean = true;
    for (let j = 0; j < pads.length; j++) {
      if (plateCovers(c, w, h, pads[j])) { cost += 1000; clean = false; }
      if (j === i) continue;
      if (plateGap(c, w, h, pads[j]) <= own + 0.15) { cost += 200; clean = false; }
      if (Math.hypot(c.u - pads[j].u, c.v - pads[j].v) <= centre) cost += 8;
    }
    return { cost, clean, own };
  }

  // 兩塊牌子之間的扣分：重疊絕對不行；連接線交叉盡量避免
  function platePairCost(i, ci, j, cj, items, pads) {
    if (Math.abs(ci.u - cj.u) < (items[i].w + items[j].w) / 2 + 0.08 && Math.abs(ci.v - cj.v) < (items[i].h + items[j].h) / 2 + 0.08) return 5000;
    return segmentsCross(pads[i], ci, pads[j], cj) ? 30 : 0;
  }

  // items: [{ w, h }]、pads: [{ u, v, a, b }]、bounds: { xL, xR, vMin, vMax }、prev: 上一幀各牌子用的位置編號。
  // 上一幀的位置還合格就沿用（牌子不跳來跳去），否則重新挑。回傳 [{ u, v, k }]
  function placeAnswerPlates(items, pads, bounds, prev) {
    const n = items.length;
    const evaluate = (ks) => {
      const spots = ks.map((k, i) => ({ ...plateAt(k, items[i], pads[i], bounds), k }));
      let total = 0;
      let good = true;
      spots.forEach((c, i) => {
        const solo = plateCost(c, i, items, pads);
        total += solo.cost + PLATE_SPOTS[c.k].bias;
        if (!solo.clean || solo.own > 4) good = false;
        for (let j = 0; j < i; j++) {
          const pair = platePairCost(i, c, j, spots[j], items, pads);
          total += pair;
          if (pair >= 5000) good = false;
        }
      });
      return { spots, total, good };
    };
    const kept = prev && prev.length === n && prev.every((k) => k != null) ? evaluate(prev) : null;
    if (kept && kept.good) return kept.spots;
    const options = items.map((item, i) => PLATE_SPOTS
      .map((spot, k) => {
        const c = plateAt(k, item, pads[i], bounds);
        // 重新挑的時候盡量少搬：離上一幀的位置越遠扣越多，只有被擋住的那塊需要換位置
        const was = prev && prev[i] != null ? plateAt(prev[i], item, pads[i], bounds) : null;
        const moved = was ? Math.hypot(was.u - c.u, was.v - c.v) * 1.5 : 0;
        return { k, u: c.u, v: c.v, cost: plateCost(c, i, items, pads).cost + spot.bias + moved };
      })
      .sort((a, b) => a.cost - b.cost));
    let best = null;
    for (const order of PLATE_ORDERS[n - 1] || []) {
      const chosen = [];
      let total = 0;
      for (const i of order) {
        let pick = null;
        let pickCost = Infinity;
        for (const option of options[i]) {
          if (option.cost >= pickCost) break;
          let cost = option.cost;
          for (const j of order) if (chosen[j]) cost += platePairCost(i, option, j, chosen[j], items, pads);
          if (cost < pickCost) { pickCost = cost; pick = option; }
        }
        chosen[i] = pick;
        total += pickCost;
      }
      if (!best || total < best.total) best = { total, spots: chosen };
    }
    // 沒有明顯比較好就不換，免得在兩個差不多的位置間閃
    if (kept && best && kept.total <= best.total + 1) return kept.spots;
    return best ? best.spots : [];
  }

  // 地面上的點投影到畫面像素（相機對準 (cx, cz)，垂直座標同 layoutAnswerLabels）
  function projectGroundPoint(x, z, view) {
    const v = (z - view.cz) * SIN_T;
    return {
      x: (((x - view.cx) / view.halfW + 1) / 2) * view.pxW,
      y: ((1 - v / view.halfH) / 2) * view.pxH,
    };
  }

  // 踏板圓台（以正方形粗估）是否碰到題目橫幅保留區
  function padOverlapsBanner(pad, view) {
    const banner = answerLabelSafeRect(view.pxW, view.pxH).banner;
    const c = projectGroundPoint(pad.x, pad.z, view);
    const half = ((pad.visualSize || 2.35) / 2 / (2 * view.halfW)) * view.pxW;
    return c.x - half < banner.right && banner.left < c.x + half && c.y - half < banner.bottom && banner.top < c.y + half;
  }
  const ANIM_STEP = 0.45; // 地面與環境 2 幀動畫的換幀間隔（秒）
  const DECOR_CELL = 5; // 地面裝飾的網格邊長（世界單位）
  const DECOR_CAP = 140;
  // 地面裝飾保留機率（每格）：第 1 關稻香田野降到約 1/4，避免背景太花；其餘兩關維持原密度
  const DECOR_KEEP = { meadow: 0.12, ruins: 0.55, temple: 0.55 };
  const DAMAGE_POOL = 36;

  // 各關背景色、光點（螢火蟲／餘燼／花粉）設定與是否有白鷺鷥
  const THEMES = {
    meadow: { bg: 0x2a3a24, sparks: 10, sparkColor: [1.0, 0.97, 0.72], rise: false, egret: [1, 1, 1] },
    ruins: { bg: 0x2a1a1c, sparks: 26, sparkColor: [1.0, 0.62, 0.28], rise: true, egret: null },
    temple: { bg: 0x0e1430, sparks: 38, sparkColor: [0.8, 1.0, 0.52], rise: false, egret: [0.74, 0.86, 1.15] },
  };

  // 子彈拖尾：len 為拖尾長度、w 為寬度（世界單位）
  const TRAIL_DEFS = {
    bullet: { len: 1.1, w: 0.26 },
    pellet: { len: 0.7, w: 0.22 },
    rail: { len: 2.4, w: 0.34 },
    ricochet: { len: 1.0, w: 0.28 },
    missile: { len: 1.5, w: 0.34 },
    fire: { len: 1.0, w: 0.46 },
    cryo: { len: 1.1, w: 0.3 },
    venom: { len: 0.9, w: 0.28 },
    egret: { len: 1.3, w: 0.24 },
  };

  const OBSTACLE_VISUAL_SCALE = 0.7;

  const DAMAGE_STYLES = {
    // 畫面上的字高約等於 font × w：爆擊 38×2.5 為基準，一般數字約 70%、擊倒數字約 80%，小畫面也看得清楚。
    normal: { fill: '#fff4d0', font: 34, life: 0.7, w: 1.96 },
    crit: { fill: '#ffd058', font: 38, life: 0.95, w: 2.5 },
    kill: { fill: '#ff9a6a', font: 36, life: 0.85, w: 2.1 },
    player: { fill: '#ff5a5a', font: 30, life: 0.9, w: 1.9 },
    heal: { fill: '#7dff9a', font: 28, life: 0.8, w: 1.7 },
    shield: { fill: '#7de9ff', font: 26, life: 0.7, w: 1.8 },
  };

  function createDamageSprite() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }));
    sprite.renderOrder = 60;
    if (sprite.layers) sprite.layers.set(TEXT_LAYER);
    sprite.visible = false;
    return { sprite, ctx, texture, age: 0, life: 0, x: 0, z: 0, jitter: 0, style: DAMAGE_STYLES.normal, active: false };
  }

  function paintDamageSprite(item, text, style) {
    const ctx = item.ctx;
    ctx.clearRect(0, 0, 128, 48);
    ctx.font = `bold ${style.font}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(7, Math.round(style.font * 0.22));
    ctx.strokeStyle = '#100d1b';
    ctx.strokeText(text, 64, 26, 120);
    ctx.fillStyle = style.fill;
    ctx.fillText(text, 64, 26, 120);
    item.texture.needsUpdate = true;
  }

  // 由既有精靈圖的透明度取出白色剪影，作為菁英怪外框光暈
  function createSilhouetteTexture(sourceTexture) {
    const src = sourceTexture && sourceTexture.image;
    const c = document.createElement('canvas');
    c.width = (src && src.width) || 26;
    c.height = (src && src.height) || 26;
    const ctx = c.getContext('2d');
    if (src) ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  function makeAdditive(mesh, opacity) {
    mesh.material.blending = THREE.AdditiveBlending;
    mesh.material.depthWrite = false;
    mesh.material.alphaTest = 0;
    if (opacity != null) mesh.material.opacity = opacity;
    mesh.material.needsUpdate = true;
  }

  function hashUnit(a, b) {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  // 精靈圖某一個面向有畫到的點（各走路幀合起來），每張圖每個面向只讀一次
  const solidCache = new WeakMap();
  function solidPixels(sheet, row) {
    let rows = solidCache.get(sheet);
    if (!rows) solidCache.set(sheet, (rows = []));
    if (!rows[row]) {
      const width = sheet.cellW * sheet.frames;
      const { data } = sheet.canvas.getContext('2d').getImageData(0, row * sheet.cellH, width, sheet.cellH);
      const solid = new Uint8Array(sheet.cellW * sheet.cellH);
      for (let y = 0; y < sheet.cellH; y++) {
        for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3]) solid[y * sheet.cellW + (x % sheet.cellW)] = 1;
      }
      rows[row] = solid;
    }
    return rows[row];
  }

  class PixelRenderer {
    constructor(container, textures) {
      this.textures = textures;
      const st = textures.stage;
      if (!st) throw new Error('缺少 stage-art.js：無法建立三關主題場景');
      this.stageArt = st;
      this.theme = 'meadow';
      this.animClock = 0;
      this.animFrame = 0;
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(THEMES.meadow.bg);

      this.viewSize = VIEW_SIZE;
      const aspect = container.clientWidth / Math.max(1, container.clientHeight);
      this.camera = new THREE.OrthographicCamera(
        -this.viewSize * aspect,
        this.viewSize * aspect,
        this.viewSize,
        -this.viewSize,
        0.1,
        120
      );
      if (this.camera.layers) this.camera.layers.enable(TEXT_LAYER);

      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
      this.renderer.setSize(container.clientWidth, container.clientHeight);
      this.viewPx = { w: container.clientWidth, h: Math.max(1, container.clientHeight) };
      this.renderer.domElement.style.imageRendering = 'pixelated';
      container.appendChild(this.renderer.domElement);

      // 地面（Bayer 4x4 抖動像素地磚）
      const groundGeo = new THREE.PlaneGeometry(240, 240);
      this.groundMat = new THREE.MeshBasicMaterial({ map: st.ground.meadow[0] });
      const ground = new THREE.Mesh(groundGeo, this.groundMat);
      this.groundMesh = ground;
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = 0;
      this.scene.add(ground);

      // 動態局部環境池與障礙物池（貼圖隨關卡主題與 2 幀動畫替換）
      this.terrainPools = {
        swamp: createTerrainPool(this.scene, st.terrain.meadow.swamp[0], 12),
        poison: createTerrainPool(this.scene, st.terrain.meadow.poison[0], 12),
        thunder: createTerrainPool(this.scene, st.terrain.meadow.thunder[0], 12),
        ice: createTerrainPool(this.scene, st.terrain.meadow.ice[0], 12),
        water: createTerrainPool(this.scene, createTerrainCircleTexture('#174b70', '#55d9ff', '#a9f2ff'), 24),
      };
      for (const kind of ['swamp', 'poison', 'thunder', 'ice']) this.terrainPools[kind].material.opacity = 0.86;
      // 障礙物：每關 3 種站立精靈（稻草堆／竹叢／稻草人 等），碰撞尺寸仍由 zone.radius 決定
      this.obstaclePools = st.obstacles.meadow.map((tex) => createPool(this.scene, tex, 16, 1, 1, false));

      // 地面裝飾（不參與碰撞）：花草、小石、蘆葦等，只在玩家所在網格改變時重排
      this.decorPools = st.decor.meadow.map((tex) => createPool(this.scene, tex, DECOR_CAP, 1, 1, false));
      this.decorKey = '';

      // 白鷺鷥（2 幀拍翅，各 3 隻上限）
      this.egretPools = st.egret.map((tex) => createPool(this.scene, tex, 3, 2.1, 1.54, true));
      this.egrets = Array.from({ length: 3 }, () => ({ x: 0, z: 0, dir: 1, speed: 3, h: 3.6, phase: 0, ready: false }));

      // 光點（螢火蟲／餘燼／花粉），加亮混合
      this.sparkPool = createPool(this.scene, st.glow, 40, 0.5, 0.5, true);
      makeAdditive(this.sparkPool, 0.95);
      this.sparks = Array.from({ length: 40 }, (_, i) => ({ x: 0, z: 0, y: 0.8, phase: i * 1.7, vx: 0, vz: 0, ready: false }));

      // 子彈拖尾與菁英怪光環（皆為上限固定的實例池）
      const trailMat = new THREE.MeshBasicMaterial({
        map: st.trail,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      this.trailPool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), trailMat, 420);
      this.trailPool.count = 0;
      this.trailPool.frustumCulled = false;
      const whiteTrail = new THREE.Color(0xffffff);
      for (let i = 0; i < 420; i++) this.trailPool.setColorAt(i, whiteTrail);
      this.scene.add(this.trailPool);

      this.eliteRingPool = createTerrainPool(this.scene, st.eliteRing, 40);
      makeAdditive(this.eliteRingPool, 0.85);
      this.eliteHaloPool = createPool(this.scene, createSilhouetteTexture(textures.elite), 40, 2.35, 2.35, true);
      this.eliteHaloPool.material.opacity = 0.9;
      this.bossRingPool = createTerrainPool(this.scene, st.eliteRing, 3);
      makeAdditive(this.bossRingPool, 0.95);

      // 傷害數字：固定 36 個精靈，反覆使用；只在生成時重繪文字
      this.damageItems = Array.from({ length: DAMAGE_POOL }, () => {
        const item = createDamageSprite();
        this.scene.add(item.sprite);
        return item;
      });
      this.damageCursor = 0;
      this.damageBudget = 0;

      // 怪物攻擊紅色預警圈（外框範圍 + 擴張進度內圈）
      this.telegraphRingPool = createTerrainPool(this.scene, createTelegraphTexture(true), 40);
      this.telegraphRingPool.material.opacity = 0.92;
      this.telegraphFillPool = createTerrainPool(this.scene, createTelegraphTexture(false), 40);
      this.telegraphFillPool.material.opacity = 0.5;

      // 玩家 2.5D 貼片
      const pGeo = new THREE.PlaneGeometry(1.45, 1.75);
      const pMat = new THREE.MeshBasicMaterial({
        map: textures.player,
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
      });
      this.playerMesh = new THREE.Mesh(pGeo, pMat);
      this.playerMesh.rotation.x = TILT_X;
      this.scene.add(this.playerMesh);

      // 陰影池（向右下方投射，呼應 pixel-plays 硬陰影）
      this.shadowPool = createPool(this.scene, textures.shadow, 700, 1.3, 0.85, false);
      this.shadowPool.rotation.x = 0;

      // 怪物實例池
      this.enemyPools = {
        crawler: createPool(this.scene, textures.crawler, 220, 1.25, 1.25, true),
        runner: createPool(this.scene, textures.runner, 160, 1.35, 1.5, true),
        tank: createPool(this.scene, textures.tank, 100, 1.95, 1.95, true),
        elite: createPool(this.scene, textures.elite, 40, 2.35, 2.35, true),
        boss_meadow: createPool(this.scene, textures.boss_meadow, 1, 4.8, 4.8, true),
        boss_ruins: createPool(this.scene, textures.boss_ruins, 1, 4.8, 4.8, true),
        boss_temple: createPool(this.scene, textures.boss_temple, 1, 5.8, 4.8, true),
        dagger: createPool(this.scene, textures.dagger, 260, 1.35, 1.5, true),
        blade: createPool(this.scene, textures.blade, 180, 1.65, 1.65, true),
        spear: createPool(this.scene, textures.spear, 220, 1.5, 1.5, true),
        archer: createPool(this.scene, textures.archer, 40, 1.5, 1.65, true),
        slinger: createPool(this.scene, textures.slinger, 40, 1.5, 1.65, true),
        mage_fire: createPool(this.scene, textures.mage_fire, 24, 1.7, 1.85, true),
        mage_ice: createPool(this.scene, textures.mage_ice, 24, 1.7, 1.85, true),
        mage_thunder: createPool(this.scene, textures.mage_thunder, 24, 1.7, 1.85, true),
      };

      // 敵方遠程投射物池
      this.enemyProjPools = {
        e_arrow: createPool(this.scene, textures.e_arrow, 80, 0.8, 0.65, false),
        e_stone: createPool(this.scene, textures.e_stone, 80, 0.65, 0.65, false),
        e_fire: createPool(this.scene, textures.e_fire, 80, 0.78, 0.78, false),
        e_ice: createPool(this.scene, textures.e_ice, 80, 0.78, 0.78, false),
        e_thunder: createPool(this.scene, textures.e_thunder, 80, 0.78, 0.78, false),
      };

      // 子彈實例池
      this.projPools = {
        bullet: createPool(this.scene, textures.bullet, 260, 0.55, 0.55, false),
        pellet: createPool(this.scene, textures.pellet, 260, 0.45, 0.45, false),
        rail: createPool(this.scene, textures.rail, 140, 1.3, 0.55, false),
        ricochet: createPool(this.scene, textures.ricochet, 180, 0.6, 0.6, false),
        grenade: createPool(this.scene, textures.grenade, 120, 0.8, 0.8, false),
        missile: createPool(this.scene, textures.missile, 160, 0.9, 0.6, false),
        saw: createPool(this.scene, textures.saw, 100, 1.15, 1.15, false),
        cryo: createPool(this.scene, textures.cryo, 180, 0.75, 0.6, false),
        venom: createPool(this.scene, textures.venom, 180, 0.6, 0.6, false),
        vortex: createPool(this.scene, textures.vortex, 40, 1.8, 1.8, false),
        fire: createPool(this.scene, textures.fire, 200, 0.7, 0.7, false),
        sonic: createPool(this.scene, textures.sonic, 100, 1.0, 1.15, false),
        fraction: createPool(this.scene, textures.fraction, 160, 0.62, 0.62, false),
        fraction_half: createPool(this.scene, textures.fraction_half, 180, 1.2, 0.7, false),
        fraction_quarter: createPool(this.scene, textures.fraction_quarter, 240, 1.2, 0.7, false),
        water: createPool(this.scene, textures.water, 80, 1.6, 0.5, false),
        egret: createPool(this.scene, textures.egret, 100, 0.9, 0.62, false),
        firecracker: createPool(this.scene, textures.firecracker, 140, 0.7, 0.7, false),
      };

      // 掉落物實例池
      this.gemPool = createPool(this.scene, textures.gem, 400, 0.65, 0.78, false);
      this.coinPool = createPool(this.scene, textures.coin, 150, 0.65, 0.65, false);
      this.ricePool = createPool(this.scene, textures.rice_pickup, 160, 0.72, 0.78, false);
      this.runePools = {
        fire: createPool(this.scene, textures.rune_fire, 40, 0.9, 0.9, false),
        thunder: createPool(this.scene, textures.rune_thunder, 40, 0.9, 0.9, false),
        ice: createPool(this.scene, textures.rune_ice, 40, 0.9, 0.9, false),
        light: createPool(this.scene, textures.rune_light, 40, 0.9, 0.9, false),
        vampire: createPool(this.scene, textures.rune_vampire, 40, 0.9, 0.9, false),
        quake: createPool(this.scene, textures.rune_quake, 40, 0.9, 0.9, false),
        water: createPool(this.scene, textures.rune_water, 40, 0.9, 0.9, false),
        rice: createPool(this.scene, textures.rune_rice, 40, 0.9, 0.9, false),
        solar: createPool(this.scene, textures.rune_solar, 40, 0.9, 0.9, false),
      };
      this.gearPools = {
        weapon: createPool(this.scene, textures.gear_weapon, 30, 0.95, 0.95, false),
        shield: createPool(this.scene, textures.gear_shield, 30, 0.95, 0.95, false),
        glove: createPool(this.scene, textures.gear_glove, 30, 0.95, 0.95, false),
        boot: createPool(this.scene, textures.gear_boot, 30, 0.95, 0.95, false),
      };
      this.cardPool = createPool(this.scene, textures.card_drop, 60, 0.78, 0.9, false);
      this.answerPadPool = createTerrainPool(this.scene, createAnswerPadTexture(), 4);
      this.answerPadPool.material.opacity = 0.95; // 踏板要一眼看得到，三關都不太透明
      const tint = new THREE.Color();
      for (let i = 0; i < 4; i++) this.answerPadPool.setColorAt(i, tint.setHex(ANSWER_COLORS[i]));
      this.answerPadLabels = Array.from({ length: 4 }, (_, i) => {
        const label = createTextLabel(String(i + 1), 'pad', `#${ANSWER_COLORS[i].toString(16).padStart(6, '0')}`);
        this.scene.add(label.sprite);
        label.sprite.visible = false;
        return label;
      });
      this.answerLinks = ANSWER_COLORS.map((color) => createAnswerLink(this.scene, color));
      this.plateSpots = new WeakMap();
      // 題目框的下緣（CSS px，藏起來時是 0）：只在它大小改變時量一次
      this.bannerBottom = 0;
      const banner = global.document?.getElementById?.('math-quiz-banner');
      if (banner && global.ResizeObserver) new global.ResizeObserver(() => { this.bannerBottom = banner.getBoundingClientRect().bottom; }).observe(banner);
      this.blast = createBlastArt(this.scene);
      // 主角頭上的箭頭（只有立體畫法用），畫在怪群之上
      this.playerMarker = createPlayerMarker();
      this.scene.add(this.playerMarker);
      this.poisonBadge = createPoisonBadge();
      this.scene.add(this.poisonBadge);
      // 亮草地上的菁英與頭目光環：不用疊加發亮，菁英改紫色
      this.groundRings = { elite: createRingTexture('#b45cff'), boss: createRingTexture('#d98a2b') };
      this.grainLabels = new Map();
      this.harvestWavePool = createTerrainPool(this.scene, createTerrainCircleTexture('rgba(255, 208, 88, 0.04)', '#ffd058', '#fff4b0'), 1);
      this.harvestWavePool.material.opacity = 0.9;

      // 像素方塊特效池（爆炸、震波、槍口火光）
      this.fxPool = createFxPool(this.scene, 350);
      this.mistPools = textures.venom_mist ? textures.venom_mist.map((map) => createMistPool(this.scene, map, 40)) : null;
      this.fxArt = null;
      if (PGS.FxArt) {
        const atlas = new THREE.CanvasTexture(PGS.FxArt.atlasCanvas());
        atlas.magFilter = THREE.NearestFilter;
        atlas.minFilter = THREE.NearestFilter;
        atlas.generateMipmaps = false;
        // 貼地的不寫深度（角色要蓋在上面）；直立的照原本的小方塊寫深度
        this.fxArt = { flat: createArtPool(this.scene, atlas, 330, false), upright: createArtPool(this.scene, atlas, 330, true) };
      }

      this.dummy = new THREE.Object3D();
      this.tempColor = new THREE.Color();
      this.shakeTime = 0;
      this.shakeMag = 0;

      this._onResize = () => this.resize(container);
      global.addEventListener('resize', this._onResize);

      // 第 1 關的立體地面與 8 方向角色（sprite-view.js）。載入時先在背景分批準備
      this.hd = false;
      this.meadow = null;
      if (PGS.SpriteView && this.renderer.capabilities && this.renderer.capabilities.isWebGL2) {
        this.meadow = new PGS.SpriteView.MeadowView(this);
        this.meadow.done.then(() => this.applyView());
      }
    }

    stageReady(stageId) {
      if (!this.meadow) return true;
      const s = this.meadow.stage(stageId);
      return s.ready || s.failed;
    }

    prepareStage(stageId) {
      if (this.stageReady(stageId)) return Promise.resolve();
      return this.meadow.prepare(stageId).then(() => this.applyView());
    }

    // 選單一選到某關就先在背景烤，按開始時少等一點。已經有人在等某一關時不插隊，不然那一關永遠烤不完
    warmStage(stageId) {
      if (!this.meadow?.baking?.waiting) this.meadow?.aim(stageId);
    }

    // 依目前關卡決定用立體畫法或原本畫法，並算出看得到的範圍（camera.right / top 是半個畫面的世界寬高）
    applyView() {
      const m = this.meadow;
      if (!m) return;
      const stage = m.stage ? m.stage(this.theme) : m;
      const on = stage.ready && !stage.failed;
      try {
        if (on) m.use?.(this.theme);
        this.useView(on);
      } catch (error) {
        if (!on) throw error;
        // 立體場景套用失敗：標記失敗、改回原本的平面畫法，遊戲照常進行
        console.error('立體場景無法顯示，改用平面畫面', error);
        stage.failed = true;
        this.useView(false);
      }
    }

    useView(on) {
      const { w, h } = this.viewPx;
      const dpr = global.devicePixelRatio || 1;
      let halfW = this.viewSize * (w / h);
      let halfH = this.viewSize;
      let ratio = Math.min(dpr, 2);
      if (on) {
        const view = this.meadow.resize(w, h, dpr);
        halfW = view.halfX;
        halfH = view.halfY;
        ratio = view.ratio;
      }
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h);
      this.camera.left = -halfW;
      this.camera.right = halfW;
      this.camera.top = halfH;
      this.camera.bottom = -halfH;
      this.camera.updateProjectionMatrix();
      if (on !== this.hd) this.setPixelStage(on);
    }

    setPixelStage(on) {
      this.hd = on;
      this.groundMesh.visible = !on;
      this.playerMesh.visible = !on;
      this.meadow.setActive(on);
      for (const pool of this.decorPools) pool.count = 0;
      this.decorKey = '';
      // 地面上的圓圈、踏板要墊在站著的精靈下面
      const flat = [...Object.values(this.terrainPools), this.telegraphFillPool, this.telegraphRingPool,
        this.eliteRingPool, this.bossRingPool, this.answerPadPool, this.harvestWavePool];
      flat.forEach((pool, i) => { pool.renderOrder = on ? (i < 5 ? -5 : -4) : 0; });
      if (this.fxArt) this.fxArt.flat.mesh.renderOrder = on ? -4.5 : 0;
      this.alignPixels(on);
      for (const [pool, ring, opacity, flatOpacity] of [
        [this.eliteRingPool, this.groundRings.elite, 0.95, 0.85],
        [this.bossRingPool, this.groundRings.boss, 0.7, 0.95],
      ]) {
        if (on) pool.userData.flatMap = pool.userData.flatMap || pool.material.map;
        if (!on && !pool.userData.flatMap) continue;
        pool.material.map = on ? ring : pool.userData.flatMap;
        pool.material.blending = on ? THREE.NormalBlending : THREE.AdditiveBlending;
        pool.material.opacity = on ? opacity : flatOpacity;
        pool.material.needsUpdate = true;
      }
      this.playerMarker.visible = on;
      this.instancedPools = this.scene.children.filter((o) => o.isInstancedMesh);
      if (!on) for (const pool of this.instancedPools) pool.visible = true;
      this.applyAnimFrame();
    }

    // 子彈、寶石等平面圖放到至少一點對一個像素，縮小時才不會漏掉像素
    alignPixels(on) {
      const pools = [...Object.values(this.projPools), ...Object.values(this.enemyProjPools), ...Object.values(this.runePools),
        ...Object.values(this.gearPools), this.gemPool, this.coinPool, this.ricePool, this.cardPool];
      for (const pool of pools) {
        const data = pool.userData;
        if (!data.baseGeometry) {
          const base = pool.geometry;
          const image = pool.material.map && pool.material.map.image;
          const { width, height } = base.parameters;
          const k = image ? Math.max(1, image.width / (width * PGS.SpriteView.TPU), image.height / (height * PGS.SpriteView.TPU)) : 1;
          data.baseGeometry = base;
          data.pixelGeometry = k > 1.001 ? new THREE.PlaneGeometry(width * k, height * k) : base;
        }
        pool.geometry = on ? data.pixelGeometry : data.baseGeometry;
      }
    }

    // 立體畫法：戰場放大貼上後，再用螢幕原本的清晰度畫答案牌、稻穀數字與傷害數字
    drawPixelFrame() {
      const gl = this.renderer;
      // 沒有東西的池子整個不送繪圖（多出來的精靈池由這裡省回來）
      for (const pool of this.instancedPools) pool.visible = pool.count > 0;
      this.meadow.draw(gl, this.scene);
      const background = this.scene.background;
      this.scene.background = null;
      this.camera.layers.set(TEXT_LAYER);
      gl.autoClear = false;
      gl.clearDepth();
      this.scene.matrixWorldAutoUpdate = false; // 剛剛那一次已經算過位置
      gl.render(this.scene, this.camera);
      this.scene.matrixWorldAutoUpdate = true;
      gl.autoClear = true;
      this.camera.layers.enable(0);
      this.scene.background = background;
    }

    resize(container) {
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      const aspect = w / h;
      this.camera.left = -this.viewSize * aspect;
      this.camera.right = this.viewSize * aspect;
      this.camera.top = this.viewSize;
      this.camera.bottom = -this.viewSize;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.viewPx = { w, h };
      if (this.meadow) this.applyView();
    }

    // 依關卡 id 切換整套主題（地面、障礙物、局部環境、裝飾、光點）；主題貼圖已含配色，不再疊乘色調
    setStageTint(hex, stageId) {
      const st = this.stageArt;
      this.theme = st.ground[stageId] ? stageId : 'meadow';
      const theme = THEMES[this.theme];
      this.groundMat.color.setHex(0xffffff);
      this.scene.background.setHex(theme.bg);
      this.obstaclePools.forEach((pool, i) => { pool.material.map = st.obstacles[this.theme][i]; });
      this.decorPools.forEach((pool, i) => { pool.material.map = st.decor[this.theme][i]; });
      this.decorKey = '';
      this.applyAnimFrame();

      const c = new THREE.Color();
      for (let i = 0; i < this.sparks.length; i++) {
        this.sparks[i].ready = false;
        c.setRGB(theme.sparkColor[0], theme.sparkColor[1], theme.sparkColor[2]);
        this.sparkPool.setColorAt(i, c);
      }
      if (this.sparkPool.instanceColor) this.sparkPool.instanceColor.needsUpdate = true;
      for (const e of this.egrets) e.ready = false;
      c.setRGB(1, 1, 1);
      if (theme.egret) c.setRGB(theme.egret[0], theme.egret[1], theme.egret[2]);
      for (const pool of this.egretPools) {
        for (let i = 0; i < 3; i++) pool.setColorAt(i, c);
        if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
      }
      if (this.meadow) {
        this.meadow.aim?.(this.theme);
        this.applyView();
        this.applyAnimFrame(); // 換關後沼澤貼圖跟著換
      }
    }

    applyAnimFrame() {
      const st = this.stageArt;
      this.groundMat.map = st.ground[this.theme][this.animFrame];
      for (const kind of ['swamp', 'poison', 'thunder', 'ice']) {
        this.terrainPools[kind].material.map = st.terrain[this.theme][kind][this.animFrame];
      }
      // 立體畫法的沼澤另外畫：和裝飾水窪一眼分得開
      if (this.hd && this.meadow.swamp) this.terrainPools.swamp.material.map = this.meadow.swamp[this.animFrame];
    }

    // 重新開局時清掉殘留的傷害數字與光點
    clearTransient() {
      for (const item of this.damageItems) {
        item.active = false;
        item.sprite.visible = false;
      }
      this.decorKey = '';
    }

    // 傷害數字：kind = normal | crit | kill | player | heal；每個畫面最多接受 7 筆新數字
    spawnDamageNumber(x, z, value, kind = 'normal') {
      if (this.damageBudget <= 0) return;
      this.damageBudget--;
      const style = DAMAGE_STYLES[kind] || DAMAGE_STYLES.normal;
      const item = this.damageItems[this.damageCursor];
      this.damageCursor = (this.damageCursor + 1) % this.damageItems.length;
      const n = Math.max(0, Math.round(Number(value) || 0));
      let text = kind === 'shield'
        ? String(value)
        : n >= 10000 ? `${(n / 1000).toFixed(0)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
      if (kind === 'crit') text += '!';
      paintDamageSprite(item, text, style);
      item.style = style;
      item.age = 0;
      item.life = style.life;
      item.x = x;
      item.z = z;
      item.jitter = (Math.random() - 0.5) * 0.7;
      item.active = true;
      item.sprite.visible = true;
    }

    updateDamageNumbers(dt) {
      for (const item of this.damageItems) {
        if (!item.active) continue;
        item.age += dt;
        if (item.age >= item.life) {
          item.active = false;
          item.sprite.visible = false;
          continue;
        }
        const t = item.age / item.life;
        const style = item.style;
        const pop = 1 + 0.45 * Math.max(0, 1 - item.age / 0.1);
        const lift = this.hd ? this.meadow.lift(item.x, item.z) : 0;
        item.sprite.position.set(item.x + item.jitter, lift + 1.45 + 1.3 * (1 - (1 - t) * (1 - t)), item.z);
        item.sprite.scale.set(style.w * pop, style.w * pop * 0.375, 1);
        item.sprite.material.opacity = Math.min(1, (item.life - item.age) / 0.25);
      }
    }

    // 2 幀環境動畫（稻穗微擺、水圳流光、光暈閃爍）、裝飾排列、白鷺鷥與光點
    updateAmbient(dt, player) {
      this.animClock += dt;
      const frame = Math.floor(this.animClock / ANIM_STEP) & 1;
      if (frame !== this.animFrame) {
        this.animFrame = frame;
        this.applyAnimFrame();
      }
      if (!this.hd) this.updateDecor(player);
      this.updateEgrets(dt, player);
      this.updateSparks(dt, player);
    }

    updateDecor(player) {
      const cx = Math.floor(player.x / DECOR_CELL);
      const cz = Math.floor(player.z / DECOR_CELL);
      const spanX = Math.ceil(this.camera.right / DECOR_CELL) + 2;
      const spanZ = 5;
      const key = `${this.theme}|${cx}|${cz}|${spanX}`;
      if (key === this.decorKey) return;
      this.decorKey = key;
      const dummy = this.dummy;
      const salt = this.theme === 'meadow' ? 1 : this.theme === 'ruins' ? 2 : 3;
      const counts = [0, 0, 0];
      const tex = this.stageArt.decor[this.theme];
      const keep = DECOR_KEEP[this.theme] ?? 0.55;
      for (let gz = cz - spanZ - 2; gz <= cz + spanZ + 2; gz++) {
        for (let gx = cx - spanX; gx <= cx + spanX; gx++) {
          if (hashUnit(gx * salt + 0.31, gz + 0.77) > keep) continue;
          const kind = Math.floor(hashUnit(gx + 7.3, gz * salt + 3.1) * 3) % 3;
          if (counts[kind] >= DECOR_CAP) continue;
          const px = (gx + 0.1 + hashUnit(gx + 1.1, gz + 9.2) * 0.8) * DECOR_CELL;
          const pz = (gz + 0.1 + hashUnit(gx + 4.4, gz + 2.5) * 0.8) * DECOR_CELL;
          const img = tex[kind].image;
          const k = 0.85 + hashUnit(gx + 5.5, gz + 6.6) * 0.35;
          const w = (img.width / 11) * k;
          const h = (img.height / 11) * k;
          dummy.position.set(px, h * 0.45, pz);
          dummy.rotation.set(TILT_X, 0, 0);
          dummy.scale.set(hashUnit(gx, gz + 0.5) > 0.5 ? -w : w, h, 1);
          dummy.updateMatrix();
          this.decorPools[kind].setMatrixAt(counts[kind]++, dummy.matrix);
        }
      }
      this.decorPools.forEach((pool, i) => {
        pool.count = counts[i];
        pool.instanceMatrix.needsUpdate = true;
      });
    }

    updateEgrets(dt, player) {
      const theme = THEMES[this.theme];
      const dummy = this.dummy;
      const reach = this.camera.right + 5;
      const counts = [0, 0];
      if (theme.egret) {
        for (const e of this.egrets) {
          if (!e.ready) {
            e.dir = Math.random() < 0.5 ? -1 : 1;
            e.speed = 2.6 + Math.random() * 1.8;
            e.h = 3.2 + Math.random() * 1.4;
            e.x = player.x + (Math.random() * 2 - 1) * reach;
            e.z = player.z + (Math.random() * 2 - 1) * 14;
            e.phase = Math.random() * 6;
            e.ready = true;
          }
          e.x += e.dir * e.speed * dt;
          e.phase += dt * 7;
          if (Math.abs(e.x - player.x) > reach + 3) {
            e.dir = e.x > player.x ? -1 : 1;
            e.z = player.z + (Math.random() * 2 - 1) * 14;
            e.x = player.x - e.dir * (reach + 2);
            e.speed = 2.6 + Math.random() * 1.8;
          }
          const f = Math.floor(e.phase) & 1;
          dummy.position.set(e.x, e.h + Math.sin(e.phase * 0.5) * 0.2, e.z);
          dummy.rotation.set(TILT_X, 0, 0);
          dummy.scale.set(e.dir, 1, 1);
          dummy.updateMatrix();
          this.egretPools[f].setMatrixAt(counts[f]++, dummy.matrix);
        }
      }
      this.egretPools.forEach((pool, i) => {
        pool.count = counts[i];
        pool.instanceMatrix.needsUpdate = true;
      });
    }

    updateSparks(dt, player) {
      const theme = THEMES[this.theme];
      const dummy = this.dummy;
      const reachX = this.camera.right + 3;
      const reachZ = 22;
      const t = this.animClock;
      let n = 0;
      for (let i = 0; i < theme.sparks; i++) {
        const s = this.sparks[i];
        if (!s.ready) {
          s.x = player.x + (Math.random() * 2 - 1) * reachX;
          s.z = player.z + (Math.random() * 2 - 1) * reachZ;
          s.y = 0.4 + Math.random() * 1.8;
          s.vx = (Math.random() - 0.5) * 0.8;
          s.vz = (Math.random() - 0.5) * 0.8;
          s.ready = true;
        }
        s.x += (s.vx + Math.sin(t * 0.9 + s.phase) * 0.35) * dt;
        s.z += (s.vz + Math.cos(t * 0.7 + s.phase) * 0.35) * dt;
        if (theme.rise) {
          s.y += (0.7 + (i % 3) * 0.25) * dt;
          if (s.y > 3.6) s.y = 0.2;
        } else {
          s.y = 0.7 + Math.sin(t * 1.3 + s.phase) * 0.5;
        }
        if (s.x - player.x > reachX) s.x -= reachX * 2;
        else if (s.x - player.x < -reachX) s.x += reachX * 2;
        if (s.z - player.z > reachZ) s.z -= reachZ * 2;
        else if (s.z - player.z < -reachZ) s.z += reachZ * 2;
        const blink = 0.55 + 0.45 * Math.sin(t * 2.4 + s.phase * 3);
        const size = Math.max(0.2, blink);
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(TILT_X, 0, 0);
        dummy.scale.set(size, size, 1);
        dummy.updateMatrix();
        this.sparkPool.setMatrixAt(n++, dummy.matrix);
      }
      this.sparkPool.count = n;
      this.sparkPool.instanceMatrix.needsUpdate = true;
    }

    addShake(mag, duration = 0.1) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }

    // 目前相機與畫面像素組成的版面資訊（相機對準的地面點、正交半視野、畫面像素）
    answerLayoutView() {
      const cam = this.camera;
      return {
        cx: cam.position.x, cz: cam.position.z - CAM_OFFSET_Z, halfW: cam.right, halfH: cam.top,
        pxW: this.viewPx.w, pxH: this.viewPx.h,
      };
    }

    // 每個要顯示的踏板對應的標籤排版資料（同時把標籤文字畫好）
    answerLabelItems(pads) {
      const shown = [];
      for (const pad of pads) {
        const label = this.answerPadLabels[pad.index];
        if (!label || pad.broken) continue;
        setTextLabel(label, pad.label);
        const size = answerLabelSize(label, pad.labelSize);
        shown.push({ label, x: pad.x, z: pad.z, h: size.h, spriteW: size.spriteW, plateW: size.plateW });
      }
      return shown;
    }

    // 這組踏板在目前視窗是否放得下：標籤能整塊排進安全範圍（橫向矮視窗可能放不下），
    // 且踏板圓台不被題目橫幅蓋住；回傳 false 時 game 會改走暫停作答
    answerPadsFitView(pads) {
      const view = this.answerLayoutView();
      if (!layoutAnswerLabels(this.answerLabelItems(pads), view).fits) return false;
      return !pads.some((pad) => {
        if (pad.broken) return false;
        const lift = this.hd ? this.meadow.lift(pad.x, pad.z) : 0;
        return padOverlapsBanner(lift ? { ...pad, z: pad.z + (lift * COS_T) / SIN_T } : pad, view);
      });
    }

    // 答案踏板與其標籤：踏板貼在地上，牌子放在自己踏板旁邊（不蓋踏板、彼此不重疊），再用同色線連起來
    updateAnswerPads(pads) {
      const dummy = this.dummy;
      const color = this.tempColor;
      let count = 0;
      for (const pad of pads) {
        const label = this.answerPadLabels[pad.index];
        if (!label || pad.broken) continue;
        dummy.position.set(pad.x, 0.035 + (this.hd ? this.meadow.lift(pad.x, pad.z) : 0), pad.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        const visualSize = pad.visualSize || 2.35;
        dummy.scale.set(visualSize, visualSize, 1);
        dummy.updateMatrix();
        this.answerPadPool.setColorAt(count, color.setHex(ANSWER_COLORS[pad.index]));
        this.answerPadPool.setMatrixAt(count++, dummy.matrix);
      }
      // 依實際相機位置與畫面像素排版：牌子夾在安全範圍內（避開題目橫幅、HUD、搖桿與武器欄）
      const view = this.answerLayoutView();
      const shown = this.answerLabelItems(pads);
      const sizes = layoutAnswerLabels(shown, view);
      const unit = (2 * view.halfH) / view.pxH;
      const safe = answerLabelSafeRect(view.pxW, view.pxH);
      const bounds = {
        xL: -view.halfW + safe.left * unit, xR: view.halfW - (view.pxW - safe.right) * unit,
        vMin: view.halfH - safe.bottom * unit, vMax: view.halfH - safe.top * unit,
      };
      const open = pads.filter((pad) => !pad.broken && this.answerPadLabels[pad.index]);
      const onScreen = open.map((pad) => {
        const lift = 0.035 + (this.hd ? this.meadow.lift(pad.x, pad.z) : 0);
        const a = (pad.visualSize || 2.35) / 2;
        return { u: pad.x - view.cx, v: lift * COS_T + (pad.z - view.cz) * SIN_T, a, b: a * Math.abs(SIN_T) };
      });
      const items = shown.map((it, i) => ({ w: it.plateW * sizes[i].scale, h: it.h * sizes[i].scale }));
      const spots = placeAnswerPlates(items, onScreen, bounds, open.map((pad) => this.plateSpots.get(pad)));
      for (let i = 0; i < this.answerPadLabels.length; i++) this.answerPadLabels[i].sprite.visible = false;
      for (const link of this.answerLinks || []) link.group.visible = false;
      shown.forEach((it, i) => {
        const p = spots[i];
        const groundV = (it.z - view.cz) * SIN_T;
        this.plateSpots.set(open[i], p.k);
        it.label.sprite.scale.set(it.spriteW * sizes[i].scale, it.h * sizes[i].scale, 1);
        it.label.sprite.position.set(view.cx + p.u, (p.v - groundV) / COS_T, it.z);
        it.label.sprite.visible = true;
        this.drawAnswerLink(open[i].index, onScreen[i], p, items[i], view, it.z);
      });
      this.answerPadPool.count = count;
      this.answerPadPool.instanceMatrix.needsUpdate = true;
      if (this.answerPadPool.instanceColor) this.answerPadPool.instanceColor.needsUpdate = true;
    }

    // 從踏板中心畫到牌子最近的邊
    drawAnswerLink(index, pad, plate, size, view, z) {
      const link = this.answerLinks && this.answerLinks[index];
      if (!link) return;
      const toU = Math.min(plate.u + size.w / 2, Math.max(plate.u - size.w / 2, pad.u));
      const toV = Math.min(plate.v + size.h / 2, Math.max(plate.v - size.h / 2, pad.v));
      const du = toU - pad.u, dv = toV - pad.v;
      const length = Math.hypot(du, dv);
      const groundV = (z - view.cz) * SIN_T;
      link.group.position.set(view.cx + pad.u, (pad.v - groundV) / COS_T, z);
      link.group.quaternion.copy(this.camera.quaternion);
      link.group.rotateZ(Math.atan2(dv, du));
      for (const [part, width] of [[link.edge, 0.26], [link.core, 0.11]]) {
        part.position.set(length / 2, 0, 0);
        part.scale.set(length, width, 1);
      }
      link.group.visible = true;
    }

    // 題目框（含下緣約 6px 的陰影）一碰到頭上的箭頭，就改到腳下朝上指
    updateGrainPlates(pickups, active, player, lift) {
      if (!active.size || !player) return;
      const w = (GRAIN_LABEL_HEIGHT * LABEL_STYLES.grain.w) / LABEL_STYLES.grain.h;
      const base = lift(player.x, player.z) * COS_T;
      // 用不含上下浮動的位置決定往哪邊移，再套到浮動中的牌子上
      const plates = [];
      for (const pk of pickups) {
        if (pk.kind !== 'math-grain' || !active.has(pk.id)) continue;
        const v = (1.45 + lift(pk.x, pk.z)) * COS_T + (pk.z - player.z) * SIN_T - base;
        plates.push({ pk, u: pk.x - player.x, v, w, h: GRAIN_LABEL_HEIGHT });
      }
      for (const plate of plates) {
        const label = this.grainLabels.get(plate.pk.id);
        const move = placeGrainPlate(plate, plates.filter((o) => o !== plate), label.side);
        label.side = move.side;
        plate.u += move.du;
        plate.v += move.dv;
        label.sprite.position.x += move.du;
        label.sprite.position.y += move.dv / COS_T;
      }
    }

    placeMarkerArrow(lift) {
      const arrow = this.playerMarker.children[1];
      const unit = this.viewPx.h / (2 * this.camera.top);
      const arrowTop = this.viewPx.h / 2 - ((3.2 + lift) * 0.8 + 5 / 13) * unit;
      const covered = this.bannerBottom > 0 && this.bannerBottom + 6 > arrowTop;
      arrow.position.y = covered ? -1.9 : 3.2;
      arrow.material.rotation = covered ? Math.PI : 0;
    }

    // 障礙物的圖從腳下往畫面上方長，站在踏板下方時會蓋住踏板。回傳假如它站在 (x, z) 時踏板圓盤被蓋住的比例
    // （用圖的外框算，偏保守）。0.6、0.8 是鏡頭俯角下地面縱深與高度在畫面上的縮放。
    obstacleCoverRatio(zone, x, z, pad) {
      const radius = zone.radius;
      let left, right, up, down;
      if (this.hd && this.meadow.has('obstacle-2-2')) {
        const { TPU, obstacleSize } = PGS.SpriteView;
        const { sheet } = this.meadow.sheets[`obstacle-${(zone.variant || 0) % 3}-${obstacleSize(radius)}`];
        left = sheet.anchorX / TPU;
        right = (sheet.cellW - sheet.anchorX) / TPU;
        up = sheet.anchorY / (TPU * 0.6);
        down = (sheet.cellH - sheet.anchorY) / (TPU * 0.6);
      } else {
        const w = radius * 2.1 * OBSTACLE_VISUAL_SCALE;
        const h = w * (28 / 24);
        left = right = w / 2;
        up = (h * 0.868) / 0.6;
        down = (h * 0.132) / 0.6;
      }
      const rise = this.hd ? ((this.meadow.lift(x, z) - this.meadow.lift(pad.x, pad.z)) * 0.8) / 0.6 : 0;
      const half = (pad.visualSize || 2.35) / 2;
      const x0 = (x - left - pad.x) / half, x1 = (x + right - pad.x) / half;
      const z0 = (z - rise - up - pad.z) / half, z1 = (z - rise + down - pad.z) / half;
      if (x0 >= 1 || x1 <= -1 || z0 >= 1 || z1 <= -1) return 0;
      let inside = 0, total = 0;
      for (let i = -0.875; i < 1; i += 0.25) {
        for (let j = -0.875; j < 1; j += 0.25) {
          if (i * i + j * j > 1) continue;
          total++;
          if (i >= x0 && i <= x1 && j >= z0 && j <= z1) inside++;
        }
      }
      return inside / total;
    }

    // 回傳假如停著的頭目站在 (x, z) 時踏板圓盤被蓋住的比例。照它目前面向那一列實際有畫到的點算
    // （整格外框比身體大很多，巨龍尤其）；精靈圖還沒烤好時用平面圖的外框。
    bossCoverRatio(boss, x, z, pad, player) {
      let covered;
      if (this.hd && this.meadow.has(boss.type)) {
        const { TPU } = PGS.SpriteView;
        const { sheet } = this.meadow.sheets[boss.type];
        // 頭目剛進場就出題時一次都還沒畫過，面向要和等一下畫的一樣
        const solid = solidPixels(sheet, sheet.dirs.length === 1 ? 0 : this.meadow.dirs.get(boss) ?? this.meadow.facing(boss, player));
        const rise = (this.meadow.lift(x, z) - this.meadow.lift(pad.x, pad.z)) * 0.8;
        covered = (dx, dz) => {
          const u = Math.floor(sheet.anchorX + dx * TPU), v = Math.floor(sheet.anchorY + (dz * 0.6 + rise) * TPU);
          return u >= 0 && v >= 0 && u < sheet.cellW && v < sheet.cellH && solid[v * sheet.cellW + u] === 1;
        };
      } else {
        const side = (boss.type === 'boss_temple' ? 5.8 : 4.8) / 2;
        const up = (boss.halfH * 0.8 + 2.4) / 0.6, down = (2.4 - boss.halfH * 0.8) / 0.6;
        covered = (dx, dz) => Math.abs(dx) <= side && dz >= -up && dz <= down;
      }
      const half = (pad.visualSize || 2.35) / 2;
      let inside = 0, total = 0;
      for (let i = -0.9375; i < 1; i += 0.125) {
        for (let j = -0.9375; j < 1; j += 0.125) {
          if (i * i + j * j > 1) continue;
          total++;
          if (covered(pad.x + i * half - x, pad.z + j * half - z)) inside++;
        }
      }
      return inside / total;
    }

    // 爆炸圖畫在怪群和障礙物之上、主角之下（主角的頭和腳下的記號要看得到）
    updateBlast(state) {
      const art = this.blast;
      const blast = state.mathMode === 'blast' ? state.mathBlast : null;
      const hero = this.hd ? this.meadow.sheets?.player?.body.mesh : this.playerMesh;
      if (hero) hero.renderOrder = blast ? 1 : this.hd ? -1 : 0;
      art.fire.visible = false;
      art.pieces.visible = false;
      art.number.visible = false;
      if (!blast) return;
      const lift = (x, z) => (this.hd ? this.meadow.lift(x, z) : 0);
      art.fire.material.map = art.frames[blastFrameName(blast.duration - blast.timer, blast.duration, blast.reduced)];
      art.fire.position.set(blast.x, lift(blast.x, blast.z) + 0.5, blast.z);
      art.fire.visible = true;
      if (blast.padIndex != null) {
        art.pieces.material.color.setHex(ANSWER_COLORS[blast.padIndex]);
        art.pieces.position.set(blast.x, lift(blast.x, blast.z), blast.z);
        art.pieces.visible = true;
      }
      if (blast.damage > 0) {
        if (this.blastPainted !== blast) {
          paintBlastNumber(art, blast.damage);
          this.blastPainted = blast;
        }
        const { x, z } = state.player;
        art.number.position.set(x, lift(x, z) + 4.8, z); // 在頭上箭頭的上面
        art.number.visible = true;
      }
    }

    renderFrame(state, dt) {
      const { player, enemies, projectiles, pickups, effects, terrainZones, waterPuddles, shakeEnabled } = state;

      // 鏡頭跟隨 + 微幅震動
      let sx = 0;
      let sz = 0;
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (shakeEnabled) {
          sx = (Math.random() - 0.5) * this.shakeMag;
          sz = (Math.random() - 0.5) * this.shakeMag;
        }
        if (this.shakeTime <= 0) this.shakeMag = 0;
      }

      const hd = this.hd;
      let camX = player.x + sx;
      let camZ = player.z + sz;
      if (hd) {
        const cam = this.meadow.snap(camX, camZ);
        camX = cam.x;
        camZ = cam.z;
      }
      this.camera.position.set(camX, CAM_HEIGHT, camZ + CAM_OFFSET_Z);
      this.camera.lookAt(camX, 0, camZ);
      // 立體地面的高低只影響畫面：所有貼地的東西一起抬高
      const lift = hd ? (x, z) => this.meadow.lift(x, z) : () => 0;

      this.damageBudget = 7;
      this.updateAmbient(dt, player);

      // 玩家貼片與走路上下彈跳
      const bob = player.moving ? Math.abs(Math.sin(player.walkTimer * 12)) * 0.16 : 0;
      this.playerMesh.position.set(player.x, 0.85 + bob, player.z);
      this.playerMesh.scale.x = player.facing < 0 ? -1 : 1;

      const dummy = this.dummy;
      let shadowIdx = 0;
      if (hd) {
        this.meadow.begin();
        this.meadow.player(player);
        this.meadow.addDecor(this.animClock);
      }

      // 動態環境區域與障礙物
      const tCounts = { swamp: 0, poison: 0, thunder: 0, ice: 0, water: 0 };
      const obsCounts = [0, 0, 0];
      const zones = terrainZones || [];
      for (let i = 0; i < zones.length; i++) {
        const z = zones[i];
        const fade = z.life < 1.0 ? Math.max(0.25, z.life) : 1;
        if (z.kind === 'obstacle') {
          if (hd && this.meadow.has('obstacle-2-2')) {
            this.meadow.obstacle(z, fade);
            continue;
          }
          const v = (z.variant || 0) % this.obstaclePools.length;
          const pool = this.obstaclePools[v];
          if (obsCounts[v] < pool.instanceMatrix.count) {
            // 站立精靈（稻草人、香爐等）原本約為玩家身高的 3 倍，壓迫畫面：視覺縮小，碰撞半徑與陰影底圈不變，底部仍貼在碰撞圓上。
            const footW = z.radius * 2.1 * fade;
            const w = footW * OBSTACLE_VISUAL_SCALE;
            const h = w * (28 / 24);
            dummy.position.set(z.x, h * 0.46 + lift(z.x, z.z), z.z);
            dummy.rotation.set(TILT_X, 0, 0);
            dummy.scale.set(w, h, 1);
            dummy.updateMatrix();
            pool.setMatrixAt(obsCounts[v]++, dummy.matrix);
            if (shadowIdx < this.shadowPool.instanceMatrix.count) {
              dummy.position.set(z.x + 0.3, 0.02, z.z + 0.25);
              dummy.rotation.set(-Math.PI / 2, 0, 0);
              dummy.scale.set(footW * 0.8, footW * 0.8, 1);
              dummy.updateMatrix();
              this.shadowPool.setMatrixAt(shadowIdx++, dummy.matrix);
            }
          }
        } else {
          const pool = this.terrainPools[z.kind];
          const idx = tCounts[z.kind];
          if (pool && idx < pool.instanceMatrix.count) {
            let pulse = 1;
            if (z.kind === 'thunder' && z.strikeTimer < 0.65) {
              pulse = 1 + Math.sin(z.strikeTimer * 35) * 0.08;
            }
            const dia = z.radius * 2 * fade * pulse;
            dummy.position.set(z.x, 0.015 + lift(z.x, z.z), z.z);
            dummy.rotation.set(-Math.PI / 2, 0, 0);
            dummy.scale.set(dia, dia, 1);
            dummy.updateMatrix();
            pool.setMatrixAt(idx, dummy.matrix);
            tCounts[z.kind]++;
          }
        }
      }
      for (const z of waterPuddles || []) {
        const pool = this.terrainPools.water;
        const idx = tCounts.water;
        if (idx >= pool.instanceMatrix.count) break;
        const fade = Math.max(0.25, Math.min(1, z.life / Math.min(1, z.maxLife || 1)));
        const dia = z.radius * 2 * fade;
        dummy.position.set(z.x, 0.018 + lift(z.x, z.z), z.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(dia, dia, 1);
        dummy.updateMatrix();
        pool.setMatrixAt(idx, dummy.matrix);
        tCounts.water++;
      }
      this.obstaclePools.forEach((pool, i) => {
        pool.count = obsCounts[i];
        pool.instanceMatrix.needsUpdate = true;
      });
      for (const [k, pool] of Object.entries(this.terrainPools)) {
        pool.count = tCounts[k];
        pool.instanceMatrix.needsUpdate = true;
      }

      // 怪物攻擊紅色預警圈
      const telegraphs = state.telegraphs || [];
      let tgIdx = 0;
      for (let i = 0; i < telegraphs.length && tgIdx < 40; i++) {
        const tg = telegraphs[i];
        const dia = tg.radius * 2;
        const progress = Math.max(0.08, Math.min(1, 1 - tg.timer / tg.maxTimer));
        const blink = tg.timer < 0.65 && Math.floor(tg.timer * 18) % 2 === 0 ? 1.05 : 1;

        dummy.position.set(tg.x, 0.025 + lift(tg.x, tg.z), tg.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(dia * blink, dia * blink, 1);
        dummy.updateMatrix();
        this.telegraphRingPool.setMatrixAt(tgIdx, dummy.matrix);

        dummy.position.set(tg.x, 0.022 + lift(tg.x, tg.z), tg.z);
        dummy.scale.set(dia * progress, dia * progress, 1);
        dummy.updateMatrix();
        this.telegraphFillPool.setMatrixAt(tgIdx, dummy.matrix);
        tgIdx++;
      }
      this.telegraphRingPool.count = tgIdx;
      this.telegraphRingPool.instanceMatrix.needsUpdate = true;
      this.telegraphFillPool.count = tgIdx;
      this.telegraphFillPool.instanceMatrix.needsUpdate = true;

      // 玩家陰影（向右偏移）
      if (!hd) {
        dummy.position.set(player.x + 0.25, 0.02, player.z + 0.18);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(1.05, 1.05, 1);
        dummy.updateMatrix();
        this.shadowPool.setMatrixAt(shadowIdx++, dummy.matrix);
      }

      // 怪物按類型分批寫入 InstancedMesh
      const enemyCounts = {};
      for (const k of Object.keys(this.enemyPools)) enemyCounts[k] = 0;
      const normalColor = this._normalColor || (this._normalColor = new THREE.Color(0xffffff));
      // 受擊閃白：顏色倍率超過 1，使貼圖亮部飽和成白色、暗部明顯提亮
      const flashColor = this._flashColor || (this._flashColor = new THREE.Color().setRGB(2.6, 2.4, 2.3));
      // 系統開了「減少動態」：不閃白，改成停久一點的暖亮色；倍率要大於 1，否則深色怪物只會變暗、看不出被打中
      const softHitColor = this._softHitColor || (this._softHitColor = new THREE.Color().setRGB(1.9, 1.35, 0.8));
      const hitColor = state.reducedMotion ? softHitColor : flashColor;
      let eliteIdx = 0;
      let bossIdx = 0;
      const eliteTime = this.animClock;

      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        const pool = this.enemyPools[e.type];
        const idx = enemyCounts[e.type];
        const sprite = hd && this.meadow.has(e.type);
        if (!sprite && (!pool || idx >= pool.instanceMatrix.count)) continue;

        const ebob = Math.abs(Math.sin(e.walkPhase)) * 0.1;
        const flip = e.vx < -0.05 ? -1 : 1;
        const base = lift(e.x, e.z);
        if (sprite) {
          let halo = null;
          if (e.type === 'elite') {
            const pulse = 0.5 + 0.5 * Math.sin(eliteTime * 5 + e.id);
            halo = this.tempColor.setRGB(1.15 + pulse * 0.3, 0.85 + pulse * 0.25, 0.15);
          }
          this.meadow.enemy(e, player, e.hitFlash > 0 ? hitColor : normalColor, halo);
        } else {
          dummy.position.set(e.x, base + e.halfH + ebob, e.z);
          dummy.rotation.set(TILT_X, 0, 0);
          dummy.scale.set(flip, 1, 1);
          dummy.updateMatrix();
          pool.setMatrixAt(idx, dummy.matrix);
          pool.setColorAt(idx, e.hitFlash > 0 ? hitColor : normalColor);
          enemyCounts[e.type]++;
        }

        // 菁英怪：腳下金色光環與沿視線方向略向後的金色剪影外框
        if (e.type === 'elite' && eliteIdx < 40) {
          const pulse = 0.5 + 0.5 * Math.sin(eliteTime * 5 + e.id);
          dummy.position.set(e.x, 0.03 + base, e.z);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          const dia = 3.3 + pulse * 0.4;
          dummy.scale.set(dia, dia, 1);
          dummy.updateMatrix();
          this.eliteRingPool.setMatrixAt(eliteIdx, dummy.matrix);

          // 精靈圖版本的金色外框在 meadow.enemy 裡畫；這裡是平面圖的外框
          dummy.position.set(e.x, base + e.halfH + ebob - 0.042, e.z - 0.056);
          dummy.rotation.set(TILT_X, 0, 0);
          dummy.scale.set(sprite ? 0 : flip * 1.16, sprite ? 0 : 1.16, 1);
          dummy.updateMatrix();
          this.eliteHaloPool.setMatrixAt(eliteIdx, dummy.matrix);
          this.tempColor.setRGB(1.5 + pulse * 0.6, 1.1 + pulse * 0.4, 0.25);
          this.eliteHaloPool.setColorAt(eliteIdx, this.tempColor);
          eliteIdx++;
        }

        if (e.isBoss && bossIdx < this.bossRingPool.instanceMatrix.count) {
          const pulse = 0.5 + 0.5 * Math.sin(eliteTime * 4 + e.id);
          dummy.position.set(e.x, 0.032 + base, e.z);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          const dia = 5.8 + pulse * 0.6;
          dummy.scale.set(dia, dia, 1);
          dummy.updateMatrix();
          this.bossRingPool.setMatrixAt(bossIdx++, dummy.matrix);
        }

        if (!sprite && shadowIdx < this.shadowPool.instanceMatrix.count) {
          dummy.position.set(e.x + 0.22, 0.02 + base, e.z + 0.15);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(e.shadowScale, e.shadowScale, 1);
          dummy.updateMatrix();
          this.shadowPool.setMatrixAt(shadowIdx++, dummy.matrix);
        }
      }

      for (const [type, pool] of Object.entries(this.enemyPools)) {
        pool.count = enemyCounts[type];
        pool.instanceMatrix.needsUpdate = true;
        if (pool.instanceColor) pool.instanceColor.needsUpdate = true;
      }
      this.eliteRingPool.count = eliteIdx;
      this.eliteRingPool.instanceMatrix.needsUpdate = true;
      this.eliteHaloPool.count = eliteIdx;
      this.eliteHaloPool.instanceMatrix.needsUpdate = true;
      if (this.eliteHaloPool.instanceColor) this.eliteHaloPool.instanceColor.needsUpdate = true;
      this.bossRingPool.count = bossIdx;
      this.bossRingPool.instanceMatrix.needsUpdate = true;

      // 子彈分批寫入
      const projCounts = {
        bullet: 0, pellet: 0, rail: 0, ricochet: 0, grenade: 0,
        missile: 0, saw: 0, cryo: 0, venom: 0, vortex: 0, fire: 0, sonic: 0,
        fraction: 0, fraction_half: 0, fraction_quarter: 0, water: 0, egret: 0, firecracker: 0,
      };
      let trailIdx = 0;
      for (let i = 0; i < projectiles.length; i++) {
        const p = projectiles[i];
        const pool = this.projPools[p.sprite];
        const idx = projCounts[p.sprite];
        if (!pool || idx >= pool.instanceMatrix.count) continue;

        const yPos = (p.height != null ? p.height : 0.65) + lift(p.x, p.z);
        const ang = p.angle || 0;
        dummy.position.set(p.x, yPos, p.z);
        dummy.rotation.set(TILT_X, 0, ang);
        const s = p.scale || 1;
        dummy.scale.set(p.scaleX || s, p.scaleY || s, 1);
        dummy.updateMatrix();
        pool.setMatrixAt(idx, dummy.matrix);
        projCounts[p.sprite]++;

        // 拖尾：沿精靈自身的 x 軸（行進方向）往後拉，顏色取自武器色
        const trail = TRAIL_DEFS[p.sprite];
        if (trail && trailIdx < 420) {
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const half = trail.len * 0.5 * s;
          dummy.position.set(p.x - ca * half, yPos - sa * COS_T * half, p.z - sa * SIN_T * half);
          dummy.rotation.set(TILT_X, 0, ang);
          dummy.scale.set(trail.len * s, trail.w * s, 1);
          dummy.updateMatrix();
          this.trailPool.setMatrixAt(trailIdx, dummy.matrix);
          this.tempColor.setHex(p.color != null ? p.color : 0xffffff);
          this.trailPool.setColorAt(trailIdx, this.tempColor);
          trailIdx++;
        }
      }
      this.trailPool.count = trailIdx;
      this.trailPool.instanceMatrix.needsUpdate = true;
      if (this.trailPool.instanceColor) this.trailPool.instanceColor.needsUpdate = true;

      for (const [type, pool] of Object.entries(this.projPools)) {
        pool.count = projCounts[type];
        pool.instanceMatrix.needsUpdate = true;
      }

      // 敵方遠程投射物分批寫入
      const eProjCounts = { e_arrow: 0, e_stone: 0, e_fire: 0, e_ice: 0, e_thunder: 0 };
      const eProjs = state.enemyProjectiles || [];
      for (let i = 0; i < eProjs.length; i++) {
        const ep = eProjs[i];
        const pool = this.enemyProjPools[ep.sprite];
        const idx = eProjCounts[ep.sprite];
        if (!pool || idx >= pool.instanceMatrix.count) continue;
        dummy.position.set(ep.x, 0.65 + lift(ep.x, ep.z), ep.z);
        dummy.rotation.set(TILT_X, 0, ep.angle || 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pool.setMatrixAt(idx, dummy.matrix);
        eProjCounts[ep.sprite]++;
      }
      for (const [type, pool] of Object.entries(this.enemyProjPools)) {
        pool.count = eProjCounts[type];
        pool.instanceMatrix.needsUpdate = true;
      }

      // 掉落物（經驗寶石、金幣、符文石、裝備、數字運算牌）
      let gemIdx = 0;
      let coinIdx = 0;
      let riceIdx = 0;
      let cardIdx = 0;
      const runeCounts = { fire: 0, thunder: 0, ice: 0, light: 0, vampire: 0, quake: 0, water: 0, rice: 0, solar: 0 };
      const gearCounts = { weapon: 0, shield: 0, glove: 0, boot: 0 };
      const activeGrainLabels = new Set();
      for (let i = 0; i < pickups.length; i++) {
        const pk = pickups[i];
        if (pk.kind === 'math-grain') {
          let label = this.grainLabels.get(pk.id);
          if (!label) {
            label = createTextLabel(pk.value, 'grain');
            this.grainLabels.set(pk.id, label);
            this.scene.add(label.sprite);
          }
          setTextLabel(label, pk.value);
          label.sprite.position.set(pk.x, 1.45 + Math.sin(pk.bobPhase) * 0.12 + lift(pk.x, pk.z), pk.z);
          label.sprite.visible = true;
          activeGrainLabels.add(pk.id);
          continue;
        }
        const floatY = (pk.kind === 'rune' || pk.kind === 'gear' ? 0.52 : 0.42) + Math.sin(pk.bobPhase) * 0.12;
        dummy.position.set(pk.x, floatY + lift(pk.x, pk.z), pk.z);
        dummy.rotation.set(TILT_X, 0, 0);
        const pickupScale = pk.bag ? 1.5 : 1;
        dummy.scale.set(pickupScale, pickupScale, 1);
        dummy.updateMatrix();

        if (pk.kind === 'gem' && gemIdx < this.gemPool.instanceMatrix.count) {
          this.gemPool.setMatrixAt(gemIdx++, dummy.matrix);
        } else if (pk.kind === 'coin' && coinIdx < this.coinPool.instanceMatrix.count) {
          this.coinPool.setMatrixAt(coinIdx++, dummy.matrix);
        } else if (pk.kind === 'rice' && riceIdx < this.ricePool.instanceMatrix.count) {
          this.ricePool.setMatrixAt(riceIdx++, dummy.matrix);
        } else if (pk.kind === 'card' && cardIdx < this.cardPool.instanceMatrix.count) {
          this.cardPool.setMatrixAt(cardIdx++, dummy.matrix);
        } else if (pk.kind === 'rune') {
          const rPool = this.runePools[pk.runeId];
          const rIdx = runeCounts[pk.runeId];
          if (rPool && rIdx < rPool.instanceMatrix.count) {
            rPool.setMatrixAt(rIdx, dummy.matrix);
            runeCounts[pk.runeId]++;
          }
        } else if (pk.kind === 'gear') {
          const gPool = this.gearPools[pk.gearType];
          const gIdx = gearCounts[pk.gearType];
          if (gPool && gIdx < gPool.instanceMatrix.count) {
            gPool.setMatrixAt(gIdx, dummy.matrix);
            gearCounts[pk.gearType]++;
          }
        }
      }
      this.gemPool.count = gemIdx;
      this.gemPool.instanceMatrix.needsUpdate = true;
      this.coinPool.count = coinIdx;
      this.coinPool.instanceMatrix.needsUpdate = true;
      this.ricePool.count = riceIdx;
      this.ricePool.instanceMatrix.needsUpdate = true;
      this.cardPool.count = cardIdx;
      this.cardPool.instanceMatrix.needsUpdate = true;
      for (const [rId, rPool] of Object.entries(this.runePools)) {
        rPool.count = runeCounts[rId];
        rPool.instanceMatrix.needsUpdate = true;
      }
      for (const [gType, gPool] of Object.entries(this.gearPools)) {
        gPool.count = gearCounts[gType];
        gPool.instanceMatrix.needsUpdate = true;
      }

      this.updateGrainPlates(pickups, activeGrainLabels, player, lift);
      this.updateAnswerPads(state.answerPads || []);
      if (this.poisonBadge && player) {
        this.poisonBadge.visible = !!player.inPoison;
        this.poisonBadge.position.set(player.x + 1.25, (this.hd ? this.meadow.lift(player.x, player.z) : 0) + 1.9, player.z);
      }
      if (this.hd && player) {
        const lift = this.meadow.lift(player.x, player.z);
        this.playerMarker.position.set(player.x, lift, player.z);
        this.placeMarkerArrow(lift);
      }

      for (const [id, label] of this.grainLabels) {
        if (!activeGrainLabels.has(id)) {
          disposeTextLabel(label);
          this.grainLabels.delete(id);
        }
      }

      // 像素特效（爆炸方塊、換彈震波）
      let fxIdx = 0;
      const mistCounts = [0, 0];
      const artCounts = { flat: 0, upright: 0 };
      for (let i = 0; i < effects.length; i++) {
        const fx = effects[i];
        dummy.position.set(fx.x, (fx.y || 0.55) + lift(fx.x, fx.z), fx.z);
        if (this.fxArt && fx.kind && PGS.FxArt.has(fx.kind)) {
          const { size, tile } = PGS.FxArt.pose(fx, state.reducedMotion);
          const where = fx.flat ? 'flat' : 'upright';
          const pool = this.fxArt[where];
          const n = artCounts[where];
          if (n >= pool.mesh.instanceMatrix.count) continue;
          dummy.rotation.set(fx.flat ? -Math.PI / 2 : TILT_X, 0, 0);
          dummy.scale.set(size, size, 1);
          dummy.updateMatrix();
          pool.mesh.setMatrixAt(n, dummy.matrix);
          this.tempColor.setHex(fx.color);
          pool.color.setXYZ(n, this.tempColor.r, this.tempColor.g, this.tempColor.b);
          pool.tile.setX(n, tile);
          artCounts[where] = n + 1;
          continue;
        }
        if (fx.kind === 'venom' && this.mistPools) {
          // 由小爆到原本的大小；後半段換成散開的那張。減少動態：固定大小、固定一張
          const age = 1 - fx.life / fx.maxLife;
          const n = !fx.still && age > 0.5 ? 1 : 0;
          const size = fx.maxSize * (fx.still ? 1 : Math.min(1, 0.7 + age * 0.6));
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(size, size, 1);
          dummy.updateMatrix();
          if (mistCounts[n] < this.mistPools[n].instanceMatrix.count) this.mistPools[n].setMatrixAt(mistCounts[n]++, dummy.matrix);
          continue;
        }
        if (fxIdx >= this.fxPool.instanceMatrix.count) continue;
        dummy.rotation.set(fx.flat ? -Math.PI / 2 : TILT_X, 0, fx.angle || 0);
        dummy.scale.set(fx.scaleX || fx.size, fx.scaleY || fx.size, 1);
        dummy.updateMatrix();
        this.fxPool.setMatrixAt(fxIdx, dummy.matrix);
        this.tempColor.setHex(fx.color);
        this.fxPool.setColorAt(fxIdx, this.tempColor);
        fxIdx++;
      }
      this.fxPool.count = fxIdx;
      for (const where of this.fxArt ? ['flat', 'upright'] : []) {
        const pool = this.fxArt[where];
        pool.mesh.count = artCounts[where];
        pool.mesh.instanceMatrix.needsUpdate = true;
        pool.tile.needsUpdate = true;
        pool.color.needsUpdate = true;
      }
      for (let n = 0; this.mistPools && n < 2; n++) {
        this.mistPools[n].count = mistCounts[n];
        this.mistPools[n].instanceMatrix.needsUpdate = true;
      }
      this.fxPool.instanceMatrix.needsUpdate = true;
      if (this.fxPool.instanceColor) this.fxPool.instanceColor.needsUpdate = true;

      const wave = state.mathHarvestWave;
      if (wave && wave.timer > 0) {
        const progress = 1 - wave.timer / wave.duration;
        dummy.position.set(wave.x, 0.045 + lift(wave.x, wave.z), wave.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        const diameter = Math.max(1, wave.radius * 2 * progress);
        dummy.scale.set(diameter, diameter, 1);
        dummy.updateMatrix();
        this.harvestWavePool.setMatrixAt(0, dummy.matrix);
        this.harvestWavePool.count = 1;
        this.harvestWavePool.material.opacity = Math.min(0.9, wave.timer / wave.duration + 0.15);
      } else {
        this.harvestWavePool.count = 0;
      }
      this.harvestWavePool.instanceMatrix.needsUpdate = true;

      this.shadowPool.count = shadowIdx;
      this.shadowPool.instanceMatrix.needsUpdate = true;

      this.updateDamageNumbers(dt);
      this.updateBlast(state);
      if (hd) {
        this.meadow.end(this.animFrame);
        this.drawPixelFrame();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    }
  }

  PGS.PixelRenderer = PixelRenderer;
  PGS.RendererBlast = { blastFrameName, BLAST_UNITS };
  // 標籤輔助函式（供回歸測試使用）
  PGS.RendererLabels = {
    createTextLabel, setTextLabel, disposeTextLabel, layoutAnswerLabelHeights, answerLabelSize, placeAnswerPlates,
    layoutAnswerLabels, answerLabelSafeRect, ANSWER_LABEL_SAFE, VIEW_SIZE, CAM_HEIGHT, CAM_OFFSET_Z,
    placeGrainPlate, HERO_BOX,
    ANSWER_LABEL_RENDER_ORDER, GRAIN_LABEL_RENDER_ORDER,
  };
})(window);
