(function (global) {
  'use strict';

  const PGS = (global.PGS = global.PGS || {});

  const MAP_W = 480;
  const MAP_H = 350;

  // 地圖像素美術用的 Bayer 抖動表與雜湊亂數（固定種子，每次開啟畫面一致）
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  function hash2(x, y) {
    const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return v - Math.floor(v);
  }

  const LOCATIONS = [
    {
      id: 'beiyuan_gate',
      name: '北園國小校門口',
      address: '北社尾路 168 號',
      npc: '警衛林伯伯 ＆ 導護阿姨',
      desc: '放學鐘聲響了，校門口排起長長的路隊。幫忙指揮交通，就能跟警衛室借到連射裝備！',
      x: 148,
      y: 143,
      color: '#4ce0c0',
      categoryLabel: '連射武器',
      rewards: [
        { type: 'weapon', id: 'nailgun' },
        { type: 'weapon', id: 'pulse_rifle' },
        { type: 'weapon', id: 'minigun' },
      ],
      minigame: 'crossing',
      minigameTitle: '放學路隊交通指揮',
      minigameHint: '綠燈亮起時點擊「放行路隊」，讓 5 位小朋友平安過馬路（紅燈時別按喔）！',
      atlasIcon: 'gate',
      atlasKnowledge: '北園國小位於北社尾路，學校於 1922 年創校。',
      mathConcept: '分類計數、規則判斷',
    },
    {
      id: 'beiyuan_slide',
      name: '北園國小旋轉溜滑梯',
      address: '北園國小校園沙坑區',
      npc: '自然科陳老師',
      desc: '兩層樓高的旋轉溜滑梯與白色大沙坑是北園國小的招牌！陳老師正在調整太陽光實驗器材。',
      x: 137,
      y: 119,
      color: '#76e8ff',
      categoryLabel: '狙擊武器',
      rewards: [
        { type: 'weapon', id: 'cryo_beam' },
        { type: 'weapon', id: 'railgun' },
        { type: 'weapon', id: 'gravity_gun' },
      ],
      minigame: 'prism',
      minigameTitle: '自然課沙坑聚光鏡',
      minigameHint: '左右移動稜鏡滑桿，讓陽光焦點對準沙坑標靶 3 次！',
      atlasIcon: 'playground',
      atlasKnowledge: '校園有兩層樓特色溜滑梯與沙坑，也有彩虹階梯。',
      mathConcept: '位置、距離與估測',
    },
    {
      id: 'wenju_shop',
      name: '北園國中旁文具店',
      address: '北園街東側巷口',
      npc: '文具店阿美姐',
      desc: '開學前文具店總是擠滿買鉛筆與美勞材料的學生，幫阿美姐把貨架整理整齊吧！',
      x: 196,
      y: 107,
      color: '#f28bff',
      categoryLabel: '特殊武器',
      rewards: [
        { type: 'weapon', id: 'sawblade_gun' },
        { type: 'weapon', id: 'plasma_arc' },
        { type: 'weapon', id: 'swarm_missile' },
      ],
      minigame: 'sort',
      minigameTitle: '文具店快速理貨',
      minigameHint: '依照上方提示的順序，點選貨架上對應的 5 樣文具！',
      atlasIcon: 'pencil',
      atlasKnowledge: '整理物品時可以按種類分類，再依提示順序完成任務。',
      mathConcept: '分類、排序',
    },
    {
      id: 'park',
      name: '北社尾公園涼亭',
      address: '北社尾路鄰里公園',
      npc: '早起運動的阿嬤',
      desc: '公園老樹下阿嬤正忙著收成剛摘下的嘉義椪柑，幫忙拿竹籃接住掉下來的橘子！',
      x: 118,
      y: 187,
      color: '#ff964f',
      categoryLabel: '散彈武器',
      rewards: [
        { type: 'weapon', id: 'shotgun' },
        { type: 'weapon', id: 'dragon_breath' },
        { type: 'weapon', id: 'sonic_blaster' },
      ],
      minigame: 'catch',
      minigameTitle: '公園接嘉義椪柑',
      minigameHint: '用左右按鈕（或鍵盤 A / D）移動竹籃，接住 8 顆椪柑，閃開枯樹枝！',
      minigameHintTouch: '用左右按鈕移動竹籃，接住 8 顆椪柑，閃開枯樹枝！',
      atlasIcon: 'park',
      atlasKnowledge: '學區有稻田，常見白鷺鷥；觀察生物時可以練習分類計數。',
      mathConcept: '分類計數、加減',
    },
    {
      id: 'wang_ancestral',
      name: '王姓宗祠旁老街五金行',
      address: '北社尾路 210 號一帶',
      npc: '五金行阿明師傅',
      desc: '紅磚合院宗祠旁的老五金行什麼工具都有！幫忙算對客人找零，師傅就送你強力爆破裝備。',
      x: 185,
      y: 179,
      color: '#ff6b6b',
      categoryLabel: '爆破武器',
      rewards: [
        { type: 'weapon', id: 'launcher' },
        { type: 'weapon', id: 'cluster_mortar' },
      ],
      minigame: 'math',
      minigameTitle: '五金行算找零',
      minigameHint: '算出正確的找零金額，連續答對 3 題就過關！',
      atlasIcon: 'tools',
      atlasKnowledge: '五金行與人物是遊戲情境；找零可用付款金額減去商品總價。',
      mathConcept: '加法、減法與金額',
    },
    {
      id: 'baoan_temple',
      name: '北社尾保安宮',
      address: '自由路 245 號（保生大帝）',
      npc: '保安宮廟公伯伯',
      desc: '香火鼎盛的保安宮是北社尾的信仰中心。誠心向保生大帝擲筊祈福，求得平安符文！',
      x: 454,
      y: 322,
      color: '#ffe45e',
      categoryLabel: '光／吸血符文',
      rewards: [
        { type: 'rune', id: 'light' },
        { type: 'rune', id: 'vampire' },
      ],
      minigame: 'bobe',
      minigameTitle: '廟埕擲筊祈福',
      minigameHint: '游標進入綠色誠心區時按下「擲筊」，累計擲出 3 次聖筊！',
      atlasIcon: 'temple',
      atlasKnowledge: '學區有宗祠與廟宇；本據點的角色和小遊戲都是虛構情境。',
      mathConcept: '位置判斷、次數統計',
    },
    {
      id: 'zhenbei_temple',
      name: '北社尾鎮北宮',
      address: '北社尾路 702 之 1 號（城隍廟）',
      npc: '陣頭鼓手大師兄',
      desc: '鎮北宮廟埕傳來陣陣大鼓聲，跟著節拍敲出氣勢，大師兄會把冰鎮冬瓜茶與震波符文交給你！',
      x: 52,
      y: 215,
      color: '#d29bff',
      categoryLabel: '冰／震符文',
      rewards: [
        { type: 'rune', id: 'ice' },
        { type: 'rune', id: 'quake' },
      ],
      minigame: 'drum',
      minigameTitle: '廟會大鼓節奏',
      minigameHint: '鼓點進入圓圈時按下「敲大鼓」（或空白鍵），成功敲中 6 下！',
      minigameHintTouch: '鼓點進入圓圈時按下「敲大鼓」，成功敲中 6 下！',
      atlasIcon: 'drum',
      atlasKnowledge: '學區有宗祠與廟宇；本據點的角色和小遊戲都是虛構情境。',
      mathConcept: '節奏規律、次數統計',
    },
    {
      id: 'rice_festival',
      name: '北園稻香藝田音樂祭',
      address: '北園國小北側田園',
      npc: '茶藝社小小司茶人 ＆ 管樂團',
      desc: '北園國小最具代表性的特色活動！在收割後的稻田中一邊泡茶、一邊吹奏管樂與敲響太鼓！',
      x: 310,
      y: 82,
      color: '#a8e05f',
      categoryLabel: '校本活動補給（運算牌）',
      rewards: [],
      supplyType: 'op_card',
      supplyLabel: '🎁 +35 金幣 ＋ 隨機運算牌',
      minigame: 'drum',
      minigameTitle: '稻田音樂祭合奏',
      minigameHint: '跟著節拍敲響太鼓 6 下，幫稻香藝田音樂祭暖場！',
      atlasIcon: 'festival',
      atlasKnowledge: '校訂課程名稱是「稻香北園」；音樂祭是遊戲設計的虛構活動。',
      mathConcept: '節奏規律、次數統計',
    },
    {
      id: 'beishewei_market',
      name: '北社尾傳統早市＆米糕攤',
      address: '北社尾路與北興街早市',
      npc: '早市米糕阿伯 ＆ 菜攤阿姨',
      desc: '在地人早晨必逛的傳統市集！招牌 Q 彈米糕淋上香噴噴肉滷汁，還能順便添購社區裝備。',
      x: 258,
      y: 175,
      color: '#ffaa5e',
      categoryLabel: '早市補給（隨機裝備）',
      rewards: [],
      supplyType: 'gear',
      supplyLabel: '🎁 +35 金幣 ＋ 隨機局外裝備',
      minigame: 'math',
      minigameTitle: '早市買菜算找零',
      minigameHint: '幫忙碌的米糕與菜攤算出正確找零金額，答對 3 題！',
      atlasIcon: 'market',
      atlasKnowledge: '購物時可以先加總商品價格，再用付款金額減掉總價。',
      mathConcept: '加法、減法與金額',
    },
    {
      id: 'shixian_library',
      name: '世賢圖書館',
      address: '世賢路一段（嘉義市立圖書館世賢分館）',
      npc: '圖書館志工姐姐',
      desc: '西區居民與北園學子最愛的閱讀基地！幫忙把新進的繪本與自然科學書歸位上架吧。',
      x: 262,
      y: 310,
      color: '#6ecbff',
      categoryLabel: '文教補給（數字／運算牌）',
      rewards: [],
      supplyType: 'mixed_card',
      supplyLabel: '🎁 +35 金幣 ＋ 隨機算式牌',
      minigame: 'sort',
      minigameTitle: '圖書館新書上架',
      minigameHint: '依照上方提示順序點選對應圖示，幫忙把 5 樣教材書本歸位！',
      atlasIcon: 'library',
      atlasKnowledge: '把書依主題分類並排好順序，可以練習分類和排序。',
      mathConcept: '分類、排序',
    },
    {
      id: 'shixian_bikeway',
      name: '世賢路自行車道・彩繪驛站',
      address: '世賢路一段林蔭自行車道',
      npc: '北園校友單車學長',
      desc: '沿著世賢路林蔭綠廊騎車，還能看見北園國小大型「彩色調色盤與彩虹階梯」的藝術牆面！',
      x: 298,
      y: 266,
      color: '#5ce6b8',
      categoryLabel: '生態補給（數字牌）',
      rewards: [],
      supplyType: 'num_card',
      supplyLabel: '🎁 +35 金幣 ＋ 隨機數字牌',
      minigame: 'catch',
      minigameTitle: '林蔭單車接補給',
      minigameHint: '移動竹籃接住 8 顆沿途掉落的嘉義椪柑補給，閃開枯樹枝！',
      atlasIcon: 'bike',
      atlasKnowledge: '移動路線可以用距離和方向描述；本據點的角色與活動都是虛構情境。',
      mathConcept: '位置、距離與方向',
    },
    {
      id: 'one_mu_field',
      name: '校內一畝田',
      address: '北園國小校園',
      npc: '一畝田種植小隊',
      desc: '用秧苗排出整齊的長方形陣列，看看排幾排、每排幾株能剛好排滿。',
      x: 145,
      y: 148,
      color: '#b9e96f',
      categoryLabel: '分數分裂槍／稻穗符文',
      rewards: [{ type: 'weapon', id: 'fraction_splitter' }, { type: 'rune', id: 'rice' }],
      minigame: 'array',
      minigameTitle: '插秧陣列',
      minigameHint: '看秧苗總數，選出剛好能排成長方形的排法。答對 3 題即可過關。',
      atlasIcon: 'rice',
      atlasKnowledge: '「一畝田」供 4～6 年級學生插秧，種植台南 11 號稻米。',
      mathConcept: '乘法陣列、面積',
    },
    {
      id: 'rice_drying_yard',
      name: '稻穀埕',
      address: '北園國小一畝田旁',
      npc: '稻穀秤重小幫手',
      desc: '把幾袋稻穀放上秤，算出總重量（中高年級要換算公斤和公克）。',
      x: 173,
      y: 158,
      color: '#eacb77',
      categoryLabel: '廟會鞭炮連發器',
      rewards: [{ type: 'weapon', id: 'firecracker_launcher' }],
      minigame: 'weight',
      minigameTitle: '曬穀秤重',
      minigameHint: '低年級直接加減公斤；中高年級先把公斤換成公克再相加。連續完成 3 題。',
      atlasIcon: 'scale',
      atlasKnowledge: '一畝田旁有半露天的「稻穀埕」。',
      mathConcept: '重量加減（中高年級含公斤與公克換算）',
    },
    {
      id: 'water_recycling_center',
      name: '水資源回收中心',
      address: '嘉義市水資源回收中心（遊戲據點）',
      npc: '水循環學習夥伴',
      desc: '先排對水循環步驟，再算出要倒的水量（低年級用杯數、中高年級用公升和毫升）。',
      x: 205,
      y: 145,
      color: '#65dfff',
      categoryLabel: '水圳高壓水槍／水之符文',
      rewards: [{ type: 'weapon', id: 'canal_water_cannon' }, { type: 'rune', id: 'water' }],
      minigame: 'water',
      minigameTitle: '水循環與容量',
      minigameHint: '先排出水循環順序，再算出水量；低年級算杯數，中高年級要換算公升與毫升。',
      atlasIcon: 'water',
      atlasKnowledge: '學校曾與嘉義市水資源回收中心合作「水循環及利用」課程。',
      mathConcept: '水循環順序、容量（中高年級含公升與毫升換算）',
    },
    {
      id: 'solar_roof',
      name: '屋頂太陽光電',
      address: '北園國小校舍屋頂（遊戲據點）',
      npc: '光電資料整理員',
      desc: '閱讀一週發電量長條圖，依序找出最多、最少、相差和總和。',
      x: 174,
      y: 112,
      color: '#ffe278',
      categoryLabel: '太陽光電雷射／光電符文',
      rewards: [{ type: 'weapon', id: 'solar_laser' }, { type: 'rune', id: 'solar' }],
      minigame: 'solar',
      minigameTitle: '一週發電量圖表',
      minigameHint: '讀長條圖，回答最多、最少、相差多少與總和；圖表數字是練習用資料。',
      atlasIcon: 'sun',
      atlasKnowledge: '學校屋頂設有太陽光電系統，並搭配能源教育；圖表數字是遊戲練習資料。',
      mathConcept: '長條圖判讀、比較與加法',
    },
    {
      id: 'rainbow_stairs',
      name: '彩虹階梯',
      address: '北園國小校園',
      npc: '階梯規律觀察員',
      desc: '沿著彩虹階梯找數字規律，推算下一階的數字。',
      x: 122,
      y: 98,
      color: '#f28bff',
      categoryLabel: '質數節拍步槍',
      rewards: [{ type: 'weapon', id: 'prime_rifle' }],
      minigame: 'sequence',
      minigameTitle: '階梯數列規律',
      minigameHint: '依年級段找數列規律：低中年級是加減規律，高年級有質數和每次乘同一個數，連續答對 3 題。',
      atlasIcon: 'stairs',
      atlasKnowledge: '校園有彩虹階梯；數字階梯的題目是遊戲設計。',
      mathConcept: '加減規律、質數與等比數列',
    },
    {
      id: 'egret_rice_field',
      name: '白鷺鷥稻田觀察',
      address: '北社尾學區稻田（遊戲據點）',
      npc: '田間觀察記錄員',
      desc: '短暫觀察白鷺鷥、候鳥和麻雀，再填出各種鳥的數量。',
      x: 222,
      y: 100,
      color: '#f4fff0',
      categoryLabel: '白鷺鷥追蹤弩',
      rewards: [{ type: 'weapon', id: 'egret_homing_bow' }],
      minigame: 'birds',
      minigameTitle: '稻田觀察與統計',
      minigameHint: '記住短暫出現的鳥群，完成數量統計並找出最多的一種。',
      atlasIcon: 'egret',
      atlasKnowledge: '學區稻田常見白鷺鷥，冬季有候鳥，夏天可以聽見蟬鳴。',
      mathConcept: '分類計數、統計與比較',
    },
    {
      id: 'school_history_wall',
      name: '百年校史牆',
      address: '北園國小校園（遊戲據點）',
      npc: '校史時間軸整理員',
      desc: '依年級段算年紀、經過的年數或週年，完成時間軸題目即可領取補給。',
      x: 108,
      y: 204,
      color: '#ffb76e',
      categoryLabel: '校史補給（運算牌）',
      rewards: [],
      supplyType: 'op_card',
      supplyLabel: '🎁 +35 金幣 ＋ 隨機運算牌',
      minigame: 'history',
      minigameTitle: '百年校史時間軸',
      minigameHint: '低年級算年紀的加減；中高年級用 1922 年創校算經過的年數或週年。',
      atlasIcon: 'timeline',
      atlasKnowledge: '北園國小於 1922 年創校；「校史牆」是遊戲設計的虛構據點。',
      mathConcept: '年紀加減、年代減法、週年加法',
    },
  ];

  // =========================================================
  // F9 探索地圖分區：北園國小校內的 7 個據點只在「校園層」出現。
  // 社區層只畫一個「北園國小」入口；進入後換成程式繪製的校園地圖（同樣 480×350 座標）。
  // loc.x / loc.y 仍是原本社區地圖的座標（舊測試與圖鑑沿用），校園層另用 loc.campus。
  // =========================================================
  // 校園配置照 2026-12-23 的 Google 地圖衛星圖排（上北下南）：
  // 操場在最北邊，中間是益昌樓和南棟，大門在南邊偏西的北社尾路上；一畝田在東側，夾在益昌樓、體育館和停車場之間。
  // 校史牆是遊戲虛構的據點；稻穀埕在一畝田西側（2026-12-23 使用者確認）。
  const CAMPUS_POS = {
    beiyuan_gate: { x: 125, y: 288 },
    rainbow_stairs: { x: 277, y: 263 },
    solar_roof: { x: 226, y: 190 },
    beiyuan_slide: { x: 220, y: 294 },
    one_mu_field: { x: 390, y: 186 },
    rice_drying_yard: { x: 341, y: 172 },
    school_history_wall: { x: 84, y: 195 },
  };
  for (const loc of LOCATIONS) {
    if (CAMPUS_POS[loc.id]) {
      loc.zone = 'campus';
      loc.campus = CAMPUS_POS[loc.id];
    }
  }

  const rectCollider = (minX, minY, maxX, maxY) => ({
    minX, maxX, minY, maxY,
    p: [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY], [minX, minY]],
  });

  const polyCollider = (points) => {
    const xs = points.map((pt) => pt[0]);
    const ys = points.map((pt) => pt[1]);
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys), p: points.concat([points[0]]) };
  };

  // 建築物（會擋路，繪圖也用同一組座標，改一處就好）
  const CAMPUS_BUILDINGS = {
    mainEast: rectCollider(124, 214, 276, 240), // 南棟東段（大門正對面）
    mainWest: rectCollider(42, 214, 108, 240), // 南棟西段；兩段中間是穿堂
    yichang: rectCollider(204, 150, 326, 172), // 益昌樓
    stage: rectCollider(181, 138, 199, 146), // 益昌樓西端的圓頂司令台
    northWest: rectCollider(50, 144, 142, 166), // 西北棟
    northWestWing: rectCollider(26, 170, 58, 192),
    hall: rectCollider(66, 258, 104, 288), // 大門旁的弧頂禮堂
    gym: rectCollider(368, 96, 440, 146), // 體育館
    southEast: polyCollider([[308, 258], [333, 267], [281, 305], [246, 297]]), // 東南斜棟
    slideTower: rectCollider(236, 266, 248, 276),
    historyWall: rectCollider(62, 176, 106, 182),
    carShed: rectCollider(406, 216, 416, 254),
    guard: rectCollider(76, 299, 94, 311), // 警衛室在大門西側
  };
  const GATE_GAP = { minX: 107, maxX: 143 };
  const CAMPUS_WALLS = [
    rectCollider(14, 18, 20, 322),
    rectCollider(460, 18, 466, 322),
    rectCollider(14, 18, 466, 24),
    rectCollider(14, 316, GATE_GAP.minX, 322),
    rectCollider(GATE_GAP.maxX, 316, 466, 322),
    rectCollider(GATE_GAP.minX - 10, 306, GATE_GAP.minX, 316),
    rectCollider(GATE_GAP.maxX, 306, GATE_GAP.maxX + 10, 316),
  ];
  const CAMPUS = {
    // 校園範圍（圍牆內側）；大門在南側偏西
    bounds: { minX: 20, minY: 24, maxX: 460, maxY: 318 },
    start: { x: 125, y: 308 },
    gateGap: GATE_GAP,
    colliders: Object.values(CAMPUS_BUILDINGS).concat(CAMPUS_WALLS),
  };
  // 操場跑道（兩端半圓、中間直線）：繪圖與跑步動畫共用；cap 是半圓的水平半徑
  const CAMPUS_TRACK = { cx: 182, cy: 84, rx: 130, ry: 38, cap: 50 };
  const CAMPUS_FLAG = { x: 160, y: 250 };
  // 校園裡的樹（樹根座標）；舊畫法和立體畫法共用
  const CAMPUS_TREES = [[34, 44], [62, 40], [96, 41], [130, 40], [170, 41], [206, 40], [244, 41], [282, 41], [312, 44], [344, 46],
    [372, 50], [398, 46], [424, 52], [446, 66], [452, 96], [28, 64], [28, 100], [30, 214], [30, 250], [48, 262],
    [178, 184], [194, 190], [246, 188], [330, 256], [356, 210], [446, 168], [450, 196], [440, 222], [452, 244],
    [432, 262], [446, 280], [418, 284], [398, 296], [430, 304], [374, 290], [352, 304], [326, 306], [302, 312], [340, 282],
    [214, 268], [198, 262], [256, 264], [270, 312], [34, 312], [54, 312]];

  // 兩個「入口」：社區層的北園國小校門、校園層的離開校園出口。走近後按行動鈕（或點它）就切換。
  const PORTALS = {
    campus: {
      id: 'portal_campus',
      portal: 'campus',
      name: '北園國小入口',
      x: 148,
      y: 143,
      color: '#ffe45e',
      atlasIcon: 'school',
      rewards: [],
    },
    community: {
      id: 'portal_community',
      portal: 'community',
      name: '離開校園，回社區',
      x: 125,
      y: 330,
      color: '#4ce0c0',
      atlasIcon: 'exit',
      rewards: [],
    },
  };
  // 社區地圖上校園的高亮範圍（只是視覺提示，不擋路也不會自動傳送）。
  // 由 Google 地圖衛星圖的圍牆位置換算：西到北園街、南到北社尾路、東到北社尾路 166 巷
  const CAMPUS_ZONE = { x: 136, y: 90, w: 52, h: 56 };

  const isCampusLoc = (loc) => loc.zone === 'campus';
  const posOf = (loc, layer) => (layer === 'campus' && loc.campus ? loc.campus : loc);
  const markerSize = (loc) => (loc.portal ? 24 : ['beiyuan_gate', 'baoan_temple', 'zhenbei_temple'].includes(loc.id) ? 20 : 16);
  // 據點圖示佔用的矩形（地圖座標）；繪圖與測試共用
  const markerRect = (x, y, size, invScale) => {
    const s = size * invScale;
    const gap = 3 * invScale;
    return { x: x - s / 2 - invScale, y: y - gap - s - invScale, w: s + 2 * invScale, h: s + 2 * invScale + gap };
  };

  const FADE_MS = 220; // 舊平面圖換成立體圖的淡入時間

  class CommunityExplore {
    constructor(game, ui) {
      this.game = game;
      this.ui = ui;

      this.els = {
        overlay: document.getElementById('explore-overlay'),
        canvas: document.getElementById('explore-canvas'),
        closeBtn: document.getElementById('close-explore-btn'),
        ticketBadge: document.getElementById('explore-tickets'),
        goldBadge: document.getElementById('explore-gold'),
        progressBadge: document.getElementById('explore-progress'),
        locTitle: document.getElementById('explore-loc-title'),
        locMeta: document.getElementById('explore-loc-meta'),
        locDesc: document.getElementById('explore-loc-desc'),
        locRewards: document.getElementById('explore-loc-rewards'),
        actionBtn: document.getElementById('explore-action-btn'),
        quickList: document.getElementById('explore-quick-list'),

        mgModal: document.getElementById('explore-mg-modal'),
        mgTitle: document.getElementById('explore-mg-title'),
        mgHint: document.getElementById('explore-mg-hint'),
        mgStage: document.getElementById('explore-mg-stage'),
        mgCancelBtn: document.getElementById('explore-mg-cancel-btn'),
        mgRefund: document.getElementById('explore-mg-refund'),
        zoomInBtn: document.getElementById('explore-zoom-in'),
        zoomOutBtn: document.getElementById('explore-zoom-out'),
        zoomResetBtn: document.getElementById('explore-zoom-reset'),
        atlasBtn: document.getElementById('explore-atlas-btn'),
        atlasModal: document.getElementById('explore-atlas-modal'),
        atlasCloseBtn: document.getElementById('explore-atlas-close-btn'),
        atlasGrid: document.getElementById('explore-atlas-grid'),
        atlasProgress: document.getElementById('explore-atlas-progress'),
        layerBtn: document.getElementById('explore-layer-btn'),
        layerTag: document.getElementById('explore-layer-tag'),
      };

      this.ctx = this.els.canvas ? this.els.canvas.getContext('2d') : null;
      if (this.ctx) {
        this.ctx.imageSmoothingEnabled = false;
      }

      this.isOpen = false;
      this.rafId = 0;
      this.lastTime = 0;
      this.animTime = 0;

      // 站在校門前面一點，不然一打開就被門牌擋成半透明
      this.player = { x: PORTALS.campus.x, y: PORTALS.campus.y + 8, vx: 0, vy: 0, dir: 'down', walkTimer: 0 };
      this.cam = { x: MAP_W / 2, y: MAP_H / 2, zoom: 1, minZoom: 1, maxZoom: 3.5, followPlayer: true };
      this.dragState = null;
      this.moveTarget = null;
      this.keys = {};
      this.nearbyLoc = null;
      this.activeMiniGameCleanup = null;
      this.mgCharge = null; // 這一場小遊戲扣了什麼：{ type: 'free' | 'gold', played }
      // F9：目前在哪一層（'community' 社區／'campus' 北園國小校園）。只存在記憶體，不寫入存檔。
      this.layer = 'community';
      this.communityPlayer = null;
      this.baseMapCanvas = this.buildBaseMap();
      this.campusCanvas = this.buildCampusMap();

      this.bindEvents();
      // 主角一開始面向下：這一個方向開網頁時先做好，立體圖還沒好就打開時不必當場做
      this._flatHero(false);
      // 趁停在首頁，先分批準備探索的立體地圖（社區做完接著做校園）
      this._townArt();
    }

    bindEvents() {
      if (!this.els.overlay) return;

      this.els.closeBtn.addEventListener('click', () => this.close());
      if (this.els.atlasBtn) this.els.atlasBtn.addEventListener('click', () => this.openAtlas());
      if (this.els.atlasCloseBtn) this.els.atlasCloseBtn.addEventListener('click', () => this.closeAtlas());
      this.els.actionBtn.addEventListener('click', () => {
        if (this.nearbyLoc) this.tryStartMiniGame(this.nearbyLoc);
      });
      this.els.mgCancelBtn.addEventListener('click', () => this.closeMiniGame());

      // 地圖拖曳平移可視範圍 / 短按點擊移動或直接點據點走過去
      this.els.canvas.addEventListener('pointerdown', (e) => {
        if (!this.isOpen || !this.els.mgModal.classList.contains('hidden')) return;
        this.els.canvas.setPointerCapture(e.pointerId);
        this.dragState = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          camX: this.cam.x,
          camY: this.cam.y,
          moved: false,
        };
      });

      this.els.canvas.addEventListener('pointermove', (e) => {
        if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
        const dxScreen = e.clientX - this.dragState.startX;
        const dyScreen = e.clientY - this.dragState.startY;
        if (!this.dragState.moved && Math.hypot(dxScreen, dyScreen) > 5) {
          this.dragState.moved = true;
          this.cam.followPlayer = false;
          this.els.canvas.classList.add('dragging');
        }
        if (this.dragState.moved) {
          const rect = this.els.canvas.getBoundingClientRect();
          const scaleX = MAP_W / rect.width;
          const scaleY = MAP_H / rect.height;
          this.cam.x = this.dragState.camX - (dxScreen * scaleX) / this.cam.zoom;
          this.cam.y = this.dragState.camY - (dyScreen * scaleY) / this.cam.zoom;
          this.clampCamera();
        }
      });

      const endPointer = (e) => {
        if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
        const wasMoved = this.dragState.moved;
        this.dragState = null;
        this.els.canvas.classList.remove('dragging');
        if (wasMoved || !this.isOpen || !this.els.mgModal.classList.contains('hidden')) return;

        const rect = this.els.canvas.getBoundingClientRect();
        const sx = (e.clientX - rect.left) * (MAP_W / rect.width);
        const sy = (e.clientY - rect.top) * (MAP_H / rect.height);
        const world = this.screenToWorld(sx, sy);

        let snapped = null;
        const snapDist = 24 / Math.sqrt(this.cam.zoom);
        const inCampusZone = this.layer === 'community'
          && world.x >= CAMPUS_ZONE.x && world.x <= CAMPUS_ZONE.x + CAMPUS_ZONE.w
          && world.y >= CAMPUS_ZONE.y && world.y <= CAMPUS_ZONE.y + CAMPUS_ZONE.h;
        for (const loc of this.getInteractables()) {
          const pos = posOf(loc, this.layer);
          // 點在北園國小範圍裡時校園優先，要點到隔壁據點的圖示本身才算點那個據點
          const reach = inCampusZone && !loc.portal ? Math.min(snapDist, 12) : snapDist;
          if (Math.hypot(world.x - pos.x, world.y - pos.y) <= reach) {
            snapped = { x: pos.x, y: pos.y };
            if (loc.portal) snapped.portal = loc.portal;
            break;
          }
        }
        // 社區層點到高亮的北園國小範圍，也當成點校園入口
        if (!snapped && inCampusZone) {
          snapped = { x: PORTALS.campus.x, y: PORTALS.campus.y, portal: 'campus' };
        }
        // 校園層的目的地夾在圍牆內側（CAMPUS.bounds），社區層沿用整張地圖範圍
        const lim = this.layer === 'campus'
          ? CAMPUS.bounds
          : { minX: 14, maxX: MAP_W - 14, minY: 16, maxY: MAP_H - 14 };
        const targetX = Math.max(lim.minX, Math.min(lim.maxX, world.x));
        // 校園層點在校門缺口的南側：放行 y，讓角色能走出缺口自動回社區；缺口以外照舊夾限
        const throughGate = this.layer === 'campus'
          && targetX >= CAMPUS.gateGap.minX && targetX <= CAMPUS.gateGap.maxX;
        const maxTargetY = throughGate ? MAP_H - 14 : lim.maxY;
        this.moveTarget = snapped || {
          x: targetX,
          y: Math.max(lim.minY, Math.min(maxTargetY, world.y)),
        };
        this.cam.followPlayer = true;
      };
      this.els.canvas.addEventListener('pointerup', endPointer);
      this.els.canvas.addEventListener('pointercancel', endPointer);

      // 滑鼠滾輪以游標為中心放大縮小
      this.els.canvas.addEventListener('wheel', (e) => {
        if (!this.isOpen || !this.els.mgModal.classList.contains('hidden')) return;
        e.preventDefault();
        const rect = this.els.canvas.getBoundingClientRect();
        const sx = (e.clientX - rect.left) * (MAP_W / rect.width);
        const sy = (e.clientY - rect.top) * (MAP_H / rect.height);
        const factor = e.deltaY < 0 ? 1.25 : 0.8;
        this.zoomAt(this.cam.zoom * factor, sx, sy);
      }, { passive: false });

      if (this.els.zoomInBtn) {
        this.els.zoomInBtn.addEventListener('click', () => {
          this.zoomOnHero(this.cam.zoom * 1.35);
        });
      }
      if (this.els.zoomOutBtn) {
        this.els.zoomOutBtn.addEventListener('click', () => {
          this.zoomOnHero(this.cam.zoom / 1.35);
        });
      }
      if (this.els.zoomResetBtn) {
        this.els.zoomResetBtn.addEventListener('click', () => this.resetView());
      }
      if (this.els.layerBtn) {
        this.els.layerBtn.addEventListener('click', () => this.leaveCampus());
      }

      window.addEventListener('keydown', (e) => {
        if (!this.isOpen) return;
        const code = e.code;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
          if (this.els.mgModal.classList.contains('hidden')) {
            e.preventDefault();
          }
        }
        this.keys[code] = true;

        if (code === 'Escape') {
          if (this.els.atlasModal && !this.els.atlasModal.classList.contains('hidden')) {
            this.closeAtlas();
          } else if (!this.els.mgModal.classList.contains('hidden')) {
            this.closeMiniGame();
          } else if (this.layer === 'campus') {
            this.leaveCampus();
          } else {
            this.close();
          }
          return;
        }

        if ((code === 'Space' || code === 'Enter' || code === 'KeyE') && this.els.mgModal.classList.contains('hidden')) {
          if (this.nearbyLoc && !this.els.actionBtn.disabled) {
            this.tryStartMiniGame(this.nearbyLoc);
          }
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });
    }

    open() {
      if (!this.els.overlay) return;
      this.isOpen = true;
      this.keys = {};
      this.moveTarget = null;
      this.els.overlay.classList.remove('hidden');
      this.els.mgModal.classList.add('hidden');
      this.closeAtlas();
      this.renderHeaderStats();
      this.syncLayerUi();
      this.renderQuickList();
      this.updateNearbyLocation(true);
      this._flatShown = null;
      this._fadeStart = 0;
      this._townArt();
      this._wakeArt();
      this.lastTime = performance.now();
      this.loop(this.lastTime);
    }

    close() {
      this.isOpen = false;
      this.closeMiniGame();
      // 下次打開一律從社區地圖開始（人還在校園裡就先送回校門外）
      if (this.layer === 'campus') this.setLayer('community');
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.els.overlay.classList.add('hidden');
      this.closeAtlas();
      this.ui.renderMenu(this.game);
    }

    isRewardUnlocked(r) {
      return r.type === 'weapon'
        ? this.game.isWeaponUnlocked(r.id)
        : this.game.isRuneUnlocked(r.id);
    }

    getRewardName(r) {
      if (r.type === 'weapon') return PGS.Weapons.DEFS[r.id]?.name || r.id;
      return PGS.Runes.DEFS[r.id]?.name || r.id;
    }

    getNextLockedReward(loc) {
      return loc.rewards.find((r) => !this.isRewardUnlocked(r)) || null;
    }

    getAtlasSave() {
      if (!this.game.save.communityAtlas || typeof this.game.save.communityAtlas !== 'object') {
        this.game.save.communityAtlas = { collected: [], rewardsClaimed: [], title: '' };
      }
      const atlas = this.game.save.communityAtlas;
      if (!Array.isArray(atlas.collected)) atlas.collected = [];
      if (!Array.isArray(atlas.rewardsClaimed)) atlas.rewardsClaimed = [];
      if (typeof atlas.title !== 'string') atlas.title = '';
      const validIds = new Set(LOCATIONS.map((location) => location.id));
      atlas.collected = [...new Set(atlas.collected.filter((id) => validIds.has(id)))];
      return atlas;
    }

    openAtlas() {
      if (!this.els.atlasModal) return;
      this.renderAtlas();
      this.els.atlasModal.classList.remove('hidden');
    }

    closeAtlas() {
      if (this.els.atlasModal) this.els.atlasModal.classList.add('hidden');
    }

    createAtlasIcon(kind, asCanvas = false) {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const pixel = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
      const green = '#8fcf62';
      const pale = '#ffe8b4';
      const blue = '#65dfff';
      const red = '#e96a57';
      if (!asCanvas) pixel(0, 0, 16, 16, '#231c3d');

      if (kind === 'school') {
        // F9：社區地圖上的「北園國小」入口圖示（紅屋頂校舍＋國旗）
        pixel(7, 0, 1, 6, '#8a6a48'); pixel(8, 0, 5, 3, '#e8483c');
        pixel(1, 6, 14, 2, red); pixel(2, 8, 12, 6, '#e8d8b0');
        pixel(3, 9, 2, 2, blue); pixel(11, 9, 2, 2, blue); pixel(3, 12, 2, 2, blue); pixel(11, 12, 2, 2, blue);
        pixel(7, 10, 2, 4, '#503d5e'); pixel(1, 14, 14, 1, '#7e5f3c');
      } else if (kind === 'exit') {
        // F9：校園地圖上的「離開校園」圖示（門＋往外箭頭）
        pixel(2, 2, 7, 12, '#d8bd91'); pixel(3, 4, 5, 10, '#503d5e'); pixel(7, 8, 1, 2, '#ffe45e');
        pixel(9, 7, 5, 2, green); pixel(12, 5, 1, 6, green); pixel(13, 6, 1, 4, green); pixel(14, 7, 1, 2, green);
      } else if (['gate', 'library', 'market', 'temple', 'festival'].includes(kind)) {
        pixel(2, 4, 12, 2, kind === 'temple' ? '#e88b2e' : red);
        pixel(3, 6, 10, 8, '#d8bd91');
        pixel(5, 8, 2, 2, blue);
        pixel(9, 8, 2, 2, blue);
        pixel(7, 10, 2, 4, '#503d5e');
        if (kind === 'temple' || kind === 'festival') pixel(6, 2, 4, 2, '#ffe45e');
        if (kind === 'library') { pixel(4, 7, 2, 5, blue); pixel(7, 7, 2, 5, green); pixel(10, 7, 2, 5, '#eab65e'); }
        if (kind === 'market') { pixel(3, 5, 3, 2, '#ffe45e'); pixel(6, 5, 3, 2, pale); pixel(9, 5, 3, 2, '#59cfad'); }
        if (kind === 'festival') pixel(7, 5, 2, 2, '#704b36');
      } else if (kind === 'rice' || kind === 'egret') {
        pixel(1, 13, 14, 2, '#7e5f3c');
        pixel(4, 7, 1, 6, green); pixel(7, 5, 1, 8, green); pixel(10, 8, 1, 5, green);
        pixel(2, 8, 3, 1, '#c0e47b'); pixel(5, 6, 3, 1, '#c0e47b'); pixel(8, 9, 3, 1, '#c0e47b');
        if (kind === 'egret') { pixel(10, 3, 4, 2, pale); pixel(12, 2, 2, 2, pale); pixel(14, 3, 1, 1, '#ffb447'); }
      } else if (kind === 'scale' || kind === 'tools') {
        pixel(7, 3, 2, 8, pale); pixel(3, 5, 10, 2, '#e5ba62');
        pixel(3, 7, 1, 3, blue); pixel(12, 7, 1, 3, blue); pixel(5, 11, 6, 2, red);
        if (kind === 'tools') { pixel(2, 2, 3, 2, red); pixel(3, 4, 2, 8, pale); }
      } else if (kind === 'water') {
        pixel(7, 2, 2, 3, blue); pixel(5, 5, 6, 4, blue); pixel(4, 8, 8, 3, blue);
        pixel(2, 12, 4, 2, '#408fc0'); pixel(9, 12, 5, 2, '#408fc0');
      } else if (kind === 'sun') {
        pixel(6, 5, 4, 6, '#ffe278'); pixel(4, 7, 8, 2, '#ffe278');
        pixel(7, 2, 2, 2, '#ffb447'); pixel(7, 12, 2, 2, '#ffb447');
        pixel(2, 7, 2, 2, '#ffb447'); pixel(12, 7, 2, 2, '#ffb447');
        pixel(4, 4, 2, 2, '#ffb447'); pixel(10, 4, 2, 2, '#ffb447');
      } else if (kind === 'stairs' || kind === 'playground') {
        const colors = ['#ed6a5a', '#f4a942', '#f4df5e', '#73c980', '#65bce8', '#b77bdb'];
        colors.forEach((color, i) => pixel(i * 2 + 2, 12 - i, 3, 3, color));
        if (kind === 'playground') { pixel(3, 4, 2, 7, pale); pixel(5, 9, 8, 2, '#f28bff'); pixel(11, 11, 2, 3, '#f28bff'); }
      } else if (kind === 'pencil') {
        pixel(3, 11, 3, 3, pale); pixel(5, 9, 3, 3, '#ffe45e'); pixel(7, 7, 3, 3, '#ffe45e');
        pixel(9, 5, 3, 3, red); pixel(11, 3, 2, 3, red);
      } else if (kind === 'park' || kind === 'bike') {
        pixel(7, 6, 2, 8, '#8c5e42'); pixel(4, 4, 8, 5, green); pixel(2, 7, 4, 3, green); pixel(10, 7, 4, 3, green);
        if (kind === 'bike') { pixel(1, 12, 4, 1, blue); pixel(11, 12, 4, 1, blue); pixel(4, 10, 1, 3, pale); pixel(11, 10, 1, 3, pale); pixel(5, 10, 6, 1, red); }
      } else if (kind === 'drum') {
        pixel(4, 5, 8, 2, '#e7bf73'); pixel(3, 7, 10, 5, red); pixel(4, 12, 8, 2, '#e7bf73');
        pixel(2, 3, 1, 8, pale); pixel(13, 3, 1, 8, pale);
      } else if (kind === 'timeline') {
        pixel(3, 2, 2, 12, pale); pixel(5, 3, 7, 2, blue); pixel(5, 7, 9, 2, green); pixel(5, 11, 6, 2, red);
      }
      return asCanvas ? canvas : canvas.toDataURL();
    }

    renderAtlas() {
      if (!this.els.atlasGrid) return;
      const atlas = this.getAtlasSave();
      const collected = new Set(atlas.collected);
      if (this.els.atlasProgress) {
        this.els.atlasProgress.textContent = `已收集 ${collected.size} / ${LOCATIONS.length} 張`;
      }
      this.els.atlasGrid.innerHTML = '';
      for (const loc of LOCATIONS) {
        const isCollected = collected.has(loc.id);
        const card = document.createElement('article');
        card.className = `atlas-card${isCollected ? ' collected' : ' uncollected'}`;
        const icon = document.createElement('img');
        icon.className = `atlas-icon${isCollected ? '' : ' silhouette'}`;
        icon.src = this.createAtlasIcon(loc.atlasIcon);
        icon.alt = isCollected ? `${loc.name}像素圖示` : '未收集圖鑑剪影';
        card.appendChild(icon);

        const title = document.createElement('h3');
        title.textContent = loc.name;
        card.appendChild(title);
        const status = document.createElement('span');
        status.className = 'atlas-status';
        status.textContent = isCollected ? '已收集' : '尚未收集';
        card.appendChild(status);

        const fact = document.createElement('p');
        fact.textContent = loc.atlasKnowledge;
        card.appendChild(fact);
        const concept = document.createElement('p');
        concept.className = 'atlas-concept';
        concept.textContent = `數學概念：${loc.mathConcept}`;
        card.appendChild(concept);
        const fiction = document.createElement('small');
        fiction.className = 'atlas-fiction';
        fiction.textContent = '遊戲情境為虛構';
        card.appendChild(fiction);
        if (!isCollected) {
          const hint = document.createElement('p');
          hint.className = 'atlas-hint';
          hint.textContent = isCampusLoc(loc)
            ? `提示：先走進北園國小校園，再走到「${loc.name}」附近完成小遊戲。`
            : `提示：走到「${loc.name}」附近完成小遊戲。`;
          card.appendChild(hint);
        }
        this.els.atlasGrid.appendChild(card);
      }
    }

    collectAtlasCard(loc) {
      const atlas = this.getAtlasSave();
      const isNew = !atlas.collected.includes(loc.id);
      const milestoneRewards = [];
      if (isNew) atlas.collected.push(loc.id);
      const count = new Set(atlas.collected).size;
      if (isNew) {
        for (const threshold of [6, 12, 18]) {
          const key = String(threshold);
          if (count < threshold || atlas.rewardsClaimed.includes(key)) continue;
          atlas.rewardsClaimed.push(key);
          if (threshold === 6) {
            this.game.save.gold += 50;
            milestoneRewards.push('圖鑑滿 6 張：金幣 +50');
          } else if (threshold === 12) {
            const supply = this.game.grantExploreSupply('gear');
            milestoneRewards.push(`圖鑑滿 12 張：隨機裝備「${supply.gear.name}」`);
          } else {
            this.game.save.gold += 100;
            atlas.title = '北社尾探索達人';
            milestoneRewards.push('圖鑑滿 18 張：金幣 +100，獲得稱號「北社尾探索達人」');
          }
        }
        if (typeof this.game.persistSave === 'function') this.game.persistSave();
        if (this.ui && typeof this.ui.renderMenu === 'function') this.ui.renderMenu(this.game);
      }
      return { isNew, count, loc, milestoneRewards };
    }

    createAtlasNotice(result) {
      if (!result.isNew) return null;
      const notice = document.createElement('div');
      notice.className = 'mg-atlas-notice';
      const title = document.createElement('strong');
      title.textContent = `圖鑑新增：${result.loc.name}（${result.count} / ${LOCATIONS.length}）`;
      notice.appendChild(title);
      if (result.milestoneRewards.length) {
        const rewards = document.createElement('p');
        rewards.textContent = result.milestoneRewards.join('；');
        notice.appendChild(rewards);
      }
      return notice;
    }

    renderHeaderStats() {
      const free = this.game.save.freeExplores || 0;
      const gold = this.game.save.gold || 0;
      const unlockedW = this.game.save.unlockedWeapons.length;
      const unlockedR = this.game.save.unlockedRunes.length;
      const totalUnlock = (unlockedW - 4) + (unlockedR - 2);
      const totalUnlockable = (PGS.Weapons.ALL_IDS.length - 4) + (PGS.Runes.ALL_IDS.length - 2);

      this.els.ticketBadge.textContent = `免費探索券：${free} 次`;
      this.els.goldBadge.textContent = `金幣：${gold}（加碼 ${this.game.getExploreCost()} 金幣/次）`;
      this.els.progressBadge.textContent = `社區解鎖進度：${Math.max(0, totalUnlock)} / ${totalUnlockable}`;
    }

    // ===== F9 探索地圖分區：社區層／校園層 =====
    getVisibleLocations(layer = this.layer) {
      return LOCATIONS.filter((loc) => (layer === 'campus') === isCampusLoc(loc));
    }

    // 目前這一層能互動的東西：據點＋一個進出入口
    getInteractables(layer = this.layer) {
      return this.getVisibleLocations(layer).concat([layer === 'campus' ? PORTALS.community : PORTALS.campus]);
    }

    resetView() {
      this.cam.zoom = 1;
      this.cam.x = MAP_W / 2;
      this.cam.y = MAP_H / 2;
      this.cam.followPlayer = true;
      this.clampCamera();
    }

    syncLayerUi() {
      const campus = this.layer === 'campus';
      if (this.els.layerBtn) this.els.layerBtn.classList.toggle('hidden', !campus);
      if (this.els.layerTag) this.els.layerTag.textContent = campus ? '📍 北園國小校園' : '📍 北社尾社區地圖';
      if (this.els.overlay && this.els.overlay.dataset) this.els.overlay.dataset.layer = this.layer;
    }

    enterCampus() { this.setLayer('campus'); }

    leaveCampus() { this.setLayer('community'); }

    // 換層：主角放到新那層的入口附近，視野重置，清單與資訊卡跟著更新
    setLayer(next) {
      if (next === this.layer || (next !== 'campus' && next !== 'community')) return;
      this.moveTarget = null;
      this.dragState = null;
      this.keys = {};
      this.nearbyLoc = null;
      if (next === 'campus') {
        this.communityPlayer = { x: this.player.x, y: this.player.y };
        this.layer = 'campus';
        Object.assign(this.player, { x: CAMPUS.start.x, y: CAMPUS.start.y, vx: 0, vy: 0, dir: 'up', walkTimer: 0 });
        this.roadLabelRects = [];
      } else {
        const back = this.communityPlayer || PORTALS.campus;
        this.layer = 'community';
        Object.assign(this.player, { x: back.x, y: back.y, vx: 0, vy: 0, dir: 'down', walkTimer: 0 });
        this.communityPlayer = null;
        this.roadLabelRects = this.communityRoadLabelRects || [];
      }
      this.resetView();
      this._fadeStart = 0;
      this._wakeArt();
      if (this.els.canvas && this.els.canvas.classList) this.els.canvas.classList.remove('dragging');
      if (this.isOpen) {
        this.syncLayerUi();
        this.updateNearbyLocation(true);
      }
    }

    _makeQuickBtn(label, small, active, onClick, extraClass = '') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `explore-quick-btn${extraClass ? ` ${extraClass}` : ''}${active ? ' active' : ''}`;
      const name = document.createElement('span');
      name.textContent = label;
      btn.appendChild(name);
      if (small) {
        const note = document.createElement('small');
        note.textContent = small;
        btn.appendChild(note);
      }
      btn.addEventListener('click', onClick);
      return btn;
    }

    renderQuickList() {
      this.els.quickList.innerHTML = '';
      const near = this.nearbyLoc;
      if (this.layer === 'campus') {
        this.els.quickList.appendChild(this._makeQuickBtn('← 離開校園，回社區', '', near?.portal === 'community', () => this.leaveCampus(), 'explore-quick-exit'));
      } else {
        // 校內 7 個據點收成一個群組：點了就進入校園，不再把它們攤在社區清單裡
        const campusLocs = this.getVisibleLocations('campus');
        const collected = new Set(this.getAtlasSave().collected);
        const have = campusLocs.filter((loc) => collected.has(loc.id)).length;
        this.els.quickList.appendChild(this._makeQuickBtn(`北園國小（${campusLocs.length}）`, `進入校園 ${have}/${campusLocs.length}`, near?.portal === 'campus', () => this.enterCampus(), 'explore-quick-school'));
      }
      for (const loc of this.getVisibleLocations()) {
        let small = '補給';
        if (loc.rewards.length > 0) {
          small = `${loc.rewards.filter((r) => this.isRewardUnlocked(r)).length}/${loc.rewards.length}`;
        }
        const pos = posOf(loc, this.layer);
        this.els.quickList.appendChild(this._makeQuickBtn(loc.name, small, near?.id === loc.id, () => {
          this.moveTarget = { x: pos.x, y: pos.y };
          this.cam.followPlayer = true;
        }));
      }
    }

    updateNearbyLocation(force = false) {
      let closest = null;
      let minDist = 30;
      for (const loc of this.getInteractables()) {
        const pos = posOf(loc, this.layer);
        const d = Math.hypot(this.player.x - pos.x, this.player.y - pos.y);
        if (d < minDist) {
          minDist = d;
          closest = loc;
        }
      }

      if (!force && closest?.id === this.nearbyLoc?.id) return;
      this.nearbyLoc = closest;
      this.renderQuickList();

      if (!closest) {
        const inCampus = this.layer === 'campus';
        this.els.locTitle.textContent = inCampus ? '走在北園國小校園裡' : '漫步在嘉義市西區・北社尾社區';
        this.els.locMeta.textContent = PGS.touchWording?.() ? '點地圖上的據點，就能走過去' : '使用 WASD / 方向鍵移動，或直接點擊地圖上的據點走過去';
        this.els.locDesc.textContent = inCampus
          ? '彩虹階梯、旋轉溜滑梯、一畝田、稻穀埕、校史牆、屋頂太陽光電和校門口都在校園裡，走近就能玩小遊戲！想回社區，走到校門外的出口，或按「離開校園」。'
          : '走近北園國小（可進入校園）、保安宮、鎮北宮、北社尾公園或老街五金行，即可觸發溫馨社區小遊戲解鎖武器與符文！';
        this.els.locRewards.innerHTML = '';
        this.els.actionBtn.disabled = true;
        this.els.actionBtn.textContent = inCampus ? '請先走到校園據點旁' : '請先走到社區據點旁';
        return;
      }

      if (closest.portal) {
        const toCampus = closest.portal === 'campus';
        this.els.locTitle.textContent = toCampus ? '北園國小（校園入口）' : '校門口・離開校園';
        this.els.locMeta.textContent = toCampus ? '北社尾路 168 號 ｜ 校園裡有 7 個據點' : '走出校門，回到北社尾社區地圖';
        this.els.locDesc.textContent = toCampus
          ? '彩虹階梯、旋轉溜滑梯、一畝田、稻穀埕、校史牆、屋頂太陽光電和校門口都藏在北園國小裡面。走進校園再慢慢逛，地圖就不會擠成一團！'
          : PGS.touchWording?.() ? '逛完校園了嗎？按下面的按鈕，就能回到社區地圖繼續探索。' : '逛完校園了嗎？按下面的按鈕，或按 Esc，就能回到社區地圖繼續探索。';
        this.els.locRewards.innerHTML = '';
        this.els.actionBtn.disabled = false;
        this.els.actionBtn.textContent = toCampus ? '進入北園國小校園（7 個據點）' : '離開校園，回到社區';
        return;
      }

      this.els.locTitle.textContent = `${closest.name}（${closest.categoryLabel}）`;
      this.els.locMeta.textContent = `${closest.address} ｜ 遇見虛構角色：${closest.npc}`;
      this.els.locDesc.textContent = closest.desc;

      this.els.locRewards.innerHTML = '';
      if (closest.rewards.length > 0) {
        for (const r of closest.rewards) {
          const unlocked = this.isRewardUnlocked(r);
          const tag = document.createElement('span');
          tag.className = 'explore-reward-tag ' + (unlocked ? 'unlocked' : 'locked');
          tag.textContent = `${unlocked ? '✓ ' : '🔒 '}${this.getRewardName(r)}`;
          this.els.locRewards.appendChild(tag);
        }
      } else if (closest.supplyLabel) {
        const tag = document.createElement('span');
        tag.className = 'explore-reward-tag unlocked';
        tag.textContent = closest.supplyLabel;
        this.els.locRewards.appendChild(tag);
      }

      const nextLocked = this.getNextLockedReward(closest);
      const free = this.game.save.freeExplores || 0;
      const cost = this.game.getExploreCost();
      const canPlay = this.game.canStartExploreMiniGame();

      this.els.actionBtn.disabled = !canPlay;
      if (!canPlay) {
        this.els.actionBtn.textContent = `探索券與金幣不足（需 ${cost} 金幣或完成 1 場戰鬥）`;
      } else if (closest.supplyType) {
        this.els.actionBtn.textContent = free > 0
          ? `開始幫忙：${closest.minigameTitle}（領取補給｜消耗 1 次免費探索）`
          : `開始幫忙：${closest.minigameTitle}（領取補給｜花費 ${cost} 金幣）`;
      } else if (nextLocked) {
        this.els.actionBtn.textContent = free > 0
          ? `開始幫忙：${closest.minigameTitle}（消耗 1 次免費探索）`
          : `開始幫忙：${closest.minigameTitle}（花費 ${cost} 金幣）`;
      } else {
        this.els.actionBtn.textContent = free > 0
          ? `再幫一次（已全解鎖，改領 30 金幣＋運算牌｜消耗 1 次免費）`
          : `再幫一次（已全解鎖，改領 30 金幣＋運算牌｜${cost} 金幣）`;
      }
    }

    tryStartMiniGame(loc) {
      // 進出校園的入口不是小遊戲：不扣探索券也不花金幣，直接換層
      if (loc.portal) {
        this.setLayer(loc.portal);
        return;
      }
      // 小遊戲（或過關畫面）還開著：不重開也不再扣。焦點留在「開始幫忙」時按 Enter 會走到這裡
      if (this.els.mgModal && !this.els.mgModal.classList.contains('hidden')) return;
      if (!this.game.canStartExploreMiniGame()) return;
      const paidType = this.game.consumeExploreCost();
      if (!paidType) return;

      this.game.audio.playLevelUp();
      this.renderHeaderStats();
      this.openMiniGame(loc, paidType);
    }

    openMiniGame(loc, paidType) {
      this.closeMiniGame();
      this.mgCharge = paidType ? { type: paidType, played: false } : null;
      this._refundHint();
      this.els.mgTitle.textContent = `${loc.name} — ${loc.minigameTitle}`;
      this.els.mgHint.textContent = (PGS.touchWording?.() && loc.minigameHintTouch) || loc.minigameHint;
      this.els.mgStage.innerHTML = '';
      this.els.mgModal.classList.remove('hidden');

      const onWin = () => {
        // 過關了：不退，也不用再提示
        this.mgCharge = null;
        this._refundHint();
        this.game.audio.playLevelUp();
        this.grantLocationReward(loc);
      };

      switch (loc.minigame) {
        case 'crossing':
          this.activeMiniGameCleanup = this.runCrossingGame(this.els.mgStage, onWin);
          break;
        case 'prism':
          this.activeMiniGameCleanup = this.runPrismGame(this.els.mgStage, onWin);
          break;
        case 'sort':
          this.activeMiniGameCleanup = this.runSortGame(this.els.mgStage, onWin);
          break;
        case 'catch':
          this.activeMiniGameCleanup = this.runCatchGame(this.els.mgStage, onWin);
          break;
        case 'math':
          this.activeMiniGameCleanup = this.runMathGame(this.els.mgStage, onWin, loc.id);
          break;
        case 'bobe':
          this.activeMiniGameCleanup = this.runBobeGame(this.els.mgStage, onWin);
          break;
        case 'drum':
          this.activeMiniGameCleanup = this.runDrumGame(this.els.mgStage, onWin);
          break;
        case 'array':
          this.activeMiniGameCleanup = this.runArrayGame(this.els.mgStage, onWin);
          break;
        case 'weight':
          this.activeMiniGameCleanup = this.runWeightGame(this.els.mgStage, onWin);
          break;
        case 'water':
          this.activeMiniGameCleanup = this.runWaterGame(this.els.mgStage, onWin);
          break;
        case 'solar':
          this.activeMiniGameCleanup = this.runSolarGame(this.els.mgStage, onWin);
          break;
        case 'sequence':
          this.activeMiniGameCleanup = this.runSequenceGame(this.els.mgStage, onWin);
          break;
        case 'birds':
          this.activeMiniGameCleanup = this.runBirdGame(this.els.mgStage, onWin);
          break;
        case 'history':
          this.activeMiniGameCleanup = this.runHistoryGame(this.els.mgStage, onWin);
          break;
      }
    }

    closeMiniGame() {
      const wasOpen = !!this.els.mgModal && !this.els.mgModal.classList.contains('hidden');
      if (this.activeMiniGameCleanup) {
        this.activeMiniGameCleanup();
        this.activeMiniGameCleanup = null;
      }
      // 先清掉再退，重複離開不會多退
      const charge = this.mgCharge;
      this.mgCharge = null;
      if (charge && !charge.played) this.game.refundExploreCost(charge.type);
      if (this.els.mgModal) {
        this.els.mgModal.classList.add('hidden');
      }
      // 券數、金幣、據點按鈕馬上更新
      if (wasOpen) {
        this.renderHeaderStats();
        this.updateNearbyLocation(true);
      }
    }

    // 在小遊戲裡做了第一個有效操作（或自己跑出輸贏結果）：之後離開不退
    _played() {
      if (!this.mgCharge || this.mgCharge.played) return;
      this.mgCharge.played = true;
      this._refundHint();
    }

    _refundHint() {
      const el = this.els.mgRefund;
      if (!el) return;
      const charge = this.mgCharge;
      el.textContent = !charge ? ''
        : charge.played ? '已經開始玩，離開不會退回。'
          : charge.type === 'free' ? '還沒開始玩，離開會退回探索券。'
            : `還沒開始玩，離開會退回 ${this.game.getExploreCost()} 金幣。`;
      el.classList.toggle('hidden', !charge);
    }

    grantLocationReward(loc) {
      if (this.activeMiniGameCleanup) {
        this.activeMiniGameCleanup();
        this.activeMiniGameCleanup = null;
      }

      const atlasResult = this.collectAtlasCard(loc);
      const nextLocked = this.getNextLockedReward(loc);
      const fictionalNpc = `${loc.npc}（虛構角色）`;
      let msgHtml = '';

      if (loc.supplyType) {
        const supply = this.game.grantExploreSupply(loc.supplyType);
        const rewardText = supply.gear
          ? `裝備【${supply.gear.name}】`
          : (supply.card.kind === 'num' ? `數字牌 [${supply.card.val}]` : `運算牌 [${supply.card.val}]`);
        msgHtml = `
          <div class="mg-result">
            <div class="mg-result-badge">🎁 社區補給達成！</div>
            <h3>獲得：+${supply.bonusGold} 金幣 ＆ ${rewardText}</h3>
            <p>${fictionalNpc} 感謝你的幫忙，記得回算式工坊把新拿到的戰利品裝上去喔！</p>
            <button id="mg-done-btn" class="primary-btn" type="button">收下補給！回到社區</button>
          </div>
        `;
      } else if (nextLocked) {
        if (nextLocked.type === 'weapon') {
          this.game.unlockWeapon(nextLocked.id);
        } else {
          this.game.unlockRune(nextLocked.id);
        }
        const name = this.getRewardName(nextLocked);
        const typeLabel = nextLocked.type === 'weapon' ? '新武器' : '新符文';
        msgHtml = `
          <div class="mg-result">
            <div class="mg-result-badge">🎉 解鎖成功！</div>
            <h3>獲得${typeLabel}：【${name}】</h3>
            <p>${fictionalNpc} 笑著向你道謝，並把這個好寶貝交到你手上！現在可以回主選單或工坊裝備囉。</p>
            <button id="mg-done-btn" class="primary-btn" type="button">太棒了！回到社區</button>
          </div>
        `;
      } else {
        const bonus = this.game.grantExploreBonus();
        const cardLabel = bonus.card.kind === 'num' ? `數字牌 [${bonus.card.val}]` : `運算牌 [${bonus.card.val}]`;
        msgHtml = `
          <div class="mg-result">
            <div class="mg-result-badge">🌟 社區好夥伴！</div>
            <h3>獲得謝禮：+${bonus.bonusGold} 金幣 ＆ ${cardLabel}</h3>
            <p>這個據點的裝備都已經解鎖完畢，${fictionalNpc} 特別準備了點心金幣與算式牌給你！</p>
            <button id="mg-done-btn" class="primary-btn" type="button">收下謝禮！回到社區</button>
          </div>
        `;
      }

      this.els.mgStage.innerHTML = msgHtml;
      const atlasNotice = this.createAtlasNotice(atlasResult);
      if (atlasNotice) this.els.mgStage.prepend(atlasNotice);
      this.els.mgStage.querySelector('#mg-done-btn').addEventListener('click', () => {
        this.closeMiniGame();
        this.renderHeaderStats();
        this.renderQuickList();
        this.updateNearbyLocation(true);
      });
    }

    // =========================================================
    // 7 個台灣國小社區日常小遊戲
    // =========================================================

    getGradeBand() {
      const band = this.game.save.mathSettings && this.game.save.mathSettings.band;
      return PGS.ExploreQuest.BANDS.includes(band) ? band : 'middle';
    }

    runQuestionSeries(container, questions, onWin, options = {}) {
      let index = 0;
      let finished = false;
      let keyHandler;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.removeEventListener('keydown', keyHandler);
        onWin();
      };
      const renderQuestion = () => {
        if (index >= questions.length) {
          finish();
          return;
        }
        const question = questions[index];
        let mistakes = 0;
        container.innerHTML = `
          <div class="mg-box">
            <div class="mg-status">${options.statusLabel || '挑戰進度'}：${index + 1} / ${questions.length}</div>
            <div class="mg-visual"></div>
            <p class="mg-question"></p>
            <div class="ma-opts"></div>
            <p class="mg-sub" role="status" aria-live="polite"><span class="for-keys">選出正確答案；也可用鍵盤 1–4 作答。</span><span class="for-touch">點一個正確答案。</span></p>
          </div>
        `;
        const visual = container.querySelector('.mg-visual');
        const prompt = container.querySelector('.mg-question');
        const choices = container.querySelector('.ma-opts');
        const feedback = container.querySelector('.mg-sub');
        const wrapped = PGS.setWrappedText || ((el, text) => { el.textContent = text; });
        wrapped(prompt, question.prompt);
        if (options.renderExtra) options.renderExtra(visual, question, index);
        else visual.remove();
        question.choices.forEach((choice, choiceIndex) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'secondary-btn mg-answer-btn';
          button.dataset.choiceIndex = String(choiceIndex);
          button.innerHTML = `<span class="mg-choice-number"></span><span></span>`;
          button.querySelector('.mg-choice-number').textContent = `${choiceIndex + 1}.`;
          button.querySelector('span:last-child').textContent = choice;
          button.addEventListener('click', () => {
            if (finished || button.disabled) return;
            this._played();
            if (choice === question.answer) {
              this.game.audio.playGem();
              index += 1;
              renderQuestion();
              return;
            }
            mistakes += 1;
            if (mistakes === 1) {
              wrapped(feedback, `再試一次。提示：${question.hint}`);
              return;
            }
            wrapped(feedback, `解法：正確答案是「${question.answer}」。${question.explanation}`);
            choices.querySelectorAll('button').forEach((item) => { item.disabled = true; });
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.className = 'primary-btn mg-retry-btn';
            retry.textContent = '看懂了，再試一次';
            retry.addEventListener('click', () => {
              mistakes = 0;
              choices.querySelectorAll('button').forEach((item) => { item.disabled = false; });
              retry.remove();
              feedback.textContent = '再選一次；答對後繼續下一題。';
              choices.querySelector('button')?.focus();
            });
            choices.appendChild(retry);
            retry.focus();
          });
          choices.appendChild(button);
        });
      };
      keyHandler = (event) => {
        if (finished || !/^Digit[1-4]$/.test(event.code)) return;
        if (!container.isConnected) return;
        const button = container.querySelector(`[data-choice-index="${Number(event.code.slice(-1)) - 1}"]`);
        if (button && !button.disabled) {
          event.preventDefault();
          button.click();
        }
      };
      window.addEventListener('keydown', keyHandler);
      renderQuestion();
      return () => {
        finished = true;
        window.removeEventListener('keydown', keyHandler);
      };
    }

    renderArrayPreview(container, question) {
      const label = document.createElement('p');
      label.className = 'mg-sub';
      label.textContent = `秧苗總數：${question.count} 株`;
      const grid = document.createElement('div');
      grid.className = 'array-seedling-grid';
      grid.setAttribute('aria-label', `秧苗排成 ${question.rows} 排，每排 ${question.columns} 株`);
      grid.style.gridTemplateColumns = `repeat(${question.columns}, 16px)`;
      for (let i = 0; i < question.count; i++) {
        const seedling = document.createElement('span');
        seedling.textContent = '🌱';
        seedling.setAttribute('aria-hidden', 'true');
        grid.appendChild(seedling);
      }
      container.append(label, grid);
    }

    runArrayGame(container, onWin) {
      const band = this.getGradeBand();
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const questions = Array.from({ length: 3 }, (_, i) => PGS.ExploreQuest.generateArrayQuestion(band, seed + i));
      return this.runQuestionSeries(container, questions, onWin, {
        statusLabel: '插秧陣列',
        renderExtra: (visual, question) => this.renderArrayPreview(visual, question),
      });
    }

    runWeightGame(container, onWin) {
      const band = this.getGradeBand();
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const questions = Array.from({ length: 3 }, (_, i) => PGS.ExploreQuest.generateWeightQuestion(band, seed + i));
      return this.runQuestionSeries(container, questions, onWin, { statusLabel: '秤重換算' });
    }

    runWaterGame(container, onWin) {
      const band = this.getGradeBand();
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const questions = [
        PGS.ExploreQuest.generateWaterCycleQuestion(band, seed),
        PGS.ExploreQuest.generateVolumeQuestion(band, seed + 1),
        PGS.ExploreQuest.generateVolumeQuestion(band, seed + 2),
      ];
      return this.runQuestionSeries(container, questions, onWin, { statusLabel: '水循環與容量' });
    }

    drawSolarChart(container, canvas, values) {
      canvas.width = 360;
      canvas.height = 170;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', '一週太陽光電發電量長條圖；下方也列有每日數值。');
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#141025';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const max = Math.max(...values.map((item) => item.value));
      const chartTop = 16;
      const chartBottom = 136;
      const chartHeight = chartBottom - chartTop;
      const slot = 330 / values.length;
      const barWidth = Math.max(12, Math.floor(slot * 0.58));
      ctx.strokeStyle = '#776b9c';
      ctx.beginPath();
      ctx.moveTo(20, chartBottom);
      ctx.lineTo(350, chartBottom);
      ctx.stroke();
      values.forEach((item, index) => {
        const x = 24 + index * slot + (slot - barWidth) / 2;
        const h = Math.max(4, (item.value / max) * chartHeight);
        ctx.fillStyle = '#f6cc58';
        ctx.fillRect(x, chartBottom - h, barWidth, h);
        ctx.fillStyle = '#ffe8b4';
        ctx.font = '10px sans-serif';
        ctx.fillText(String(item.value), x, Math.max(11, chartBottom - h - 4));
        ctx.fillText(item.day, x - 2, 153);
      });
      const data = document.createElement('p');
      data.className = 'chart-data-list';
      data.textContent = values.map((item) => `${item.day} ${item.value} 度`).join('　');
      container.append(canvas, data);
    }

    runSolarGame(container, onWin) {
      const band = this.getGradeBand();
      const chart = PGS.ExploreQuest.generateSolarSet(band, Math.floor(Math.random() * 0x7fffffff));
      return this.runQuestionSeries(container, chart.questions, onWin, {
        statusLabel: '圖表判讀',
        renderExtra: (visual) => {
          const canvas = document.createElement('canvas');
          canvas.className = 'solar-chart';
          this.drawSolarChart(visual, canvas, chart.values);
        },
      });
    }

    runSequenceGame(container, onWin) {
      const band = this.getGradeBand();
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const questions = Array.from({ length: 3 }, (_, i) => PGS.ExploreQuest.generateSequenceQuestion(band, seed + i));
      return this.runQuestionSeries(container, questions, onWin, { statusLabel: '階梯找規律' });
    }

    runBirdGame(container, onWin) {
      const band = this.getGradeBand();
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const flock = PGS.ExploreQuest.generateBirdSet(band, seed);
      let countdown = null;
      let timeout = null;
      let quizCleanup = null;
      container.innerHTML = `
        <div class="mg-box bird-observation-box">
          <div class="mg-status">稻田觀察</div>
          <p class="mg-question">準備好後按「開始觀察」。鳥群會出現 4 秒，請記住種類和數量。</p>
          <div class="bird-flock hidden" aria-label="短暫出現的鳥群"></div>
          <p class="mg-sub" role="status" aria-live="polite">觀察期間會顯示鳥群；接著依記憶填寫統計題。</p>
          <button class="primary-btn bird-start-btn" type="button">開始觀察</button>
        </div>
      `;
      const flockEl = container.querySelector('.bird-flock');
      const statusEl = container.querySelector('.mg-sub');
      const startBtn = container.querySelector('.bird-start-btn');
      startBtn.addEventListener('click', () => {
        if (timeout) return;
        this._played();
        startBtn.disabled = true;
        flockEl.classList.remove('hidden');
        flock.sightings.forEach((sighting) => {
          const bird = document.createElement('span');
          bird.textContent = sighting.icon;
          bird.setAttribute('aria-hidden', 'true');
          flockEl.appendChild(bird);
        });
        let seconds = 4;
        statusEl.textContent = `請觀察鳥群：還有 ${seconds} 秒`;
        countdown = window.setInterval(() => {
          seconds -= 1;
          if (seconds > 0) statusEl.textContent = `請觀察鳥群：還有 ${seconds} 秒`;
        }, 1000);
        timeout = window.setTimeout(() => {
          if (countdown) window.clearInterval(countdown);
          countdown = null;
          const questions = flock.questions;
          quizCleanup = this.runQuestionSeries(container, questions, onWin, { statusLabel: '觀察統計' });
        }, 4000);
      });
      return () => {
        if (countdown) window.clearInterval(countdown);
        if (timeout) window.clearTimeout(timeout);
        if (quizCleanup) quizCleanup();
      };
    }

    runHistoryGame(container, onWin) {
      const band = this.getGradeBand();
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const questions = Array.from({ length: 3 }, (_, i) => PGS.ExploreQuest.generateHistoryQuestion(band, seed + i));
      return this.runQuestionSeries(container, questions, onWin, { statusLabel: '校史時間軸' });
    }

    // 1. 北園國小校門：放學路隊交通指揮
    runCrossingGame(container, onWin) {
      let crossed = 0;
      let isGreen = true;
      let msg = '綠燈亮了！快讓小朋友過馬路！';

      container.innerHTML = `
        <div class="mg-box">
          <div class="mg-status" id="cr-status">已安全護送：0 / 5 位</div>
          <div class="cr-road">
            <div id="cr-light" class="cr-light green">綠燈通行</div>
            <div id="cr-kids" class="cr-kids">🧒 👧 🧒</div>
          </div>
          <p id="cr-msg" class="mg-sub">${msg}</p>
          <button id="cr-go-btn" class="primary-btn" type="button">🚩 揮旗放行路隊</button>
        </div>
      `;

      const statusEl = container.querySelector('#cr-status');
      const lightEl = container.querySelector('#cr-light');
      const msgEl = container.querySelector('#cr-msg');
      const btn = container.querySelector('#cr-go-btn');

      const timer = setInterval(() => {
        isGreen = Math.random() < 0.58;
        lightEl.className = 'cr-light ' + (isGreen ? 'green' : 'red');
        lightEl.textContent = isGreen ? '🟢 綠燈通行' : '🔴 紅燈停下';
        msgEl.textContent = isGreen ? '就是現在，舉旗放行！' : '有車經過！先等一下別按！';
      }, 950);

      btn.addEventListener('click', () => {
        this._played();
        if (isGreen) {
          crossed += 1;
          this.game.audio.playGem();
          statusEl.textContent = `已安全護送：${crossed} / 5 位`;
          msgEl.textContent = '太好了！小朋友開心地揮手說謝謝～';
          if (crossed >= 5) {
            clearInterval(timer);
            onWin();
          }
        } else {
          msgEl.textContent = '嗶嗶！紅燈要停下喔，再等下一個綠燈！';
        }
      });

      return () => clearInterval(timer);
    }

    // 2. 北園國小旋轉溜滑梯沙坑：自然課聚光鏡
    runPrismGame(container, onWin) {
      let hits = 0;
      let target = 30 + Math.floor(Math.random() * 45);
      let hold = 0;

      container.innerHTML = `
        <div class="mg-box">
          <div class="mg-status" id="pr-status">聚光完成：0 / 3 次</div>
          <div class="pr-track">
            <div id="pr-target" class="pr-target" style="left:${target}%"></div>
            <div id="pr-beam" class="pr-beam" style="left:50%">☀️</div>
          </div>
          <input id="pr-slider" type="range" min="5" max="95" value="50" class="pr-slider" />
          <p id="pr-msg" class="mg-sub">拖曳滑桿把太陽焦點對準金色標靶！</p>
        </div>
      `;

      const statusEl = container.querySelector('#pr-status');
      const targetEl = container.querySelector('#pr-target');
      const beamEl = container.querySelector('#pr-beam');
      const slider = container.querySelector('#pr-slider');
      const msgEl = container.querySelector('#pr-msg');
      // 第一次碰滑桿才開始算；不然標靶剛好在太陽下面會自己對準，學生還沒動手就不能退券
      let started = false;
      const begin = () => { started = true; this._played(); };
      slider.addEventListener('pointerdown', begin);
      slider.addEventListener('input', begin);

      const tick = setInterval(() => {
        const val = Number(slider.value);
        beamEl.style.left = `${val}%`;
        if (!started) return;
        if (Math.abs(val - target) <= 6) {
          hold += 1;
          msgEl.textContent = `對準了！穩住稜鏡… (${hold}/6)`;
          if (hold >= 6) {
            hits += 1;
            hold = 0;
            this.game.audio.playGem();
            statusEl.textContent = `聚光完成：${hits} / 3 次`;
            if (hits >= 3) {
              clearInterval(tick);
              onWin();
              return;
            }
            target = 15 + Math.floor(Math.random() * 70);
            targetEl.style.left = `${target}%`;
            msgEl.textContent = '漂亮！請對準下一個沙坑標靶！';
          }
        } else {
          hold = 0;
          msgEl.textContent = '拖曳滑桿把太陽焦點對準金色標靶！';
        }
      }, 150);

      return () => clearInterval(tick);
    }

    // 3. 北園國中旁文具店：快速理貨
    runSortGame(container, onWin) {
      const items = [
        { id: 'pencil', icon: '✏️', name: '鉛筆' },
        { id: 'ruler', icon: '📏', name: '直尺' },
        { id: 'scissors', icon: '✂️', name: '剪刀' },
        { id: 'book', icon: '📓', name: '筆記本' },
        { id: 'glue', icon: '🧴', name: '膠水' },
        { id: 'paint', icon: '🎨', name: '水彩' },
      ];
      const order = [...items].sort(() => Math.random() - 0.5).slice(0, 5);
      const gridItems = [...items].sort(() => Math.random() - 0.5);
      let step = 0;

      container.innerHTML = `
        <div class="mg-box">
          <div class="mg-status" id="st-status">請依序點選：${order.map((x, i) => `<span class="st-q" data-i="${i}">${x.icon}${x.name}</span>`).join(' → ')}</div>
          <div id="st-grid" class="st-grid"></div>
          <p id="st-msg" class="mg-sub">目前要找的是：${order[0].icon} ${order[0].name}</p>
        </div>
      `;

      const statusEl = container.querySelector('#st-status');
      const gridEl = container.querySelector('#st-grid');
      const msgEl = container.querySelector('#st-msg');

      const refreshQueue = () => {
        statusEl.querySelectorAll('.st-q').forEach((el, i) => {
          el.style.opacity = i < step ? '0.35' : i === step ? '1' : '0.7';
          el.style.textDecoration = i < step ? 'line-through' : 'none';
        });
      };
      refreshQueue();

      for (const item of gridItems) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'st-btn';
        b.innerHTML = `<span style="font-size:22px">${item.icon}</span><span>${item.name}</span>`;
        b.addEventListener('click', () => {
          this._played();
          if (item.id === order[step].id) {
            this.game.audio.playGem();
            step += 1;
            refreshQueue();
            if (step >= order.length) {
              onWin();
            } else {
              msgEl.textContent = `下一個要找：${order[step].icon} ${order[step].name}`;
            }
          } else {
            msgEl.textContent = `拿錯囉！阿美姐需要的是 ${order[step].icon} ${order[step].name}`;
          }
        });
        gridEl.appendChild(b);
      }

      return () => {};
    }

    // 4. 北社尾公園：接嘉義椪柑
    runCatchGame(container, onWin) {
      let basketX = 50;
      let score = 0;
      const drops = [];
      let spawnCd = 0;

      container.innerHTML = `
        <div class="mg-box">
          <div class="mg-status" id="ct-status">按「往左」或「往右」移動竹籃，就開始接椪柑！</div>
          <div id="ct-area" class="ct-area">
            <div id="ct-basket" class="ct-basket" style="left:50%">🧺</div>
          </div>
          <div class="ct-controls">
            <button id="ct-left" class="secondary-btn" type="button">◀ 往左</button>
            <button id="ct-right" class="secondary-btn" type="button">往右 ▶</button>
          </div>
        </div>
      `;

      const statusEl = container.querySelector('#ct-status');
      const areaEl = container.querySelector('#ct-area');
      const basketEl = container.querySelector('#ct-basket');
      let moveDir = 0;
      // 第一次按左右才開始掉東西；不然籃子會自己接到，學生還沒動手就不能退券
      let started = false;
      const begin = () => {
        if (started) return;
        started = true;
        this._played();
        statusEl.textContent = '已接住椪柑：0 / 8 顆';
      };
      // 手把 A 和鍵盤 Enter 按按鈕只有 click、沒有 pointerdown：每按一下移動一格
      const nudge = (e, dx) => {
        if (e.detail) return;
        begin();
        basketX = Math.max(10, Math.min(90, basketX + dx));
      };

      const leftBtn = container.querySelector('#ct-left');
      const rightBtn = container.querySelector('#ct-right');
      leftBtn.addEventListener('click', (e) => nudge(e, -10));
      leftBtn.addEventListener('pointerdown', () => { begin(); moveDir = -1; });
      leftBtn.addEventListener('pointerup', () => { moveDir = 0; });
      leftBtn.addEventListener('pointerleave', () => { moveDir = 0; });
      rightBtn.addEventListener('click', (e) => nudge(e, 10));
      rightBtn.addEventListener('pointerdown', () => { begin(); moveDir = 1; });
      rightBtn.addEventListener('pointerup', () => { moveDir = 0; });
      rightBtn.addEventListener('pointerleave', () => { moveDir = 0; });

      const onKey = (e) => {
        if (!started && e.repeat) return; // 走路時按著的方向鍵不算開始玩
        if (['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(e.code)) begin();
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') basketX = Math.max(10, basketX - 10);
        if (e.code === 'ArrowRight' || e.code === 'KeyD') basketX = Math.min(90, basketX + 10);
      };
      window.addEventListener('keydown', onKey);

      const tick = setInterval(() => {
        if (moveDir !== 0) {
          basketX = Math.max(10, Math.min(90, basketX + moveDir * 4.5));
        }
        basketEl.style.left = `${basketX}%`;
        if (!started) return;

        spawnCd -= 1;
        if (spawnCd <= 0) {
          spawnCd = 11;
          const isBad = Math.random() < 0.25;
          const el = document.createElement('div');
          el.className = 'ct-drop';
          el.textContent = isBad ? '🪵' : '🍊';
          const x = 10 + Math.random() * 80;
          el.style.left = `${x}%`;
          el.style.top = '0%';
          areaEl.appendChild(el);
          drops.push({ el, x, y: 0, bad: isBad, speed: 3.2 + Math.random() * 1.4 });
        }

        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.y += d.speed;
          d.el.style.top = `${d.y}%`;
          if (d.y >= 80 && d.y <= 94 && Math.abs(d.x - basketX) <= 12) {
            d.el.remove();
            drops.splice(i, 1);
            if (d.bad) {
              score = Math.max(0, score - 1);
            } else {
              score += 1;
              this.game.audio.playGem();
            }
            statusEl.textContent = `已接住椪柑：${score} / 8 顆`;
            if (score >= 8) {
              clearInterval(tick);
              window.removeEventListener('keydown', onKey);
              onWin();
              return;
            }
          } else if (d.y > 100) {
            d.el.remove();
            drops.splice(i, 1);
          }
        }
      }, 50);

      return () => {
        clearInterval(tick);
        window.removeEventListener('keydown', onKey);
      };
    }

    // 5. 王姓宗祠旁老街五金行：算找零
    runMathGame(container, onWin, locationId) {
      const band = this.getGradeBand();
      const seed = Math.floor(Math.random() * 0x7fffffff);
      const itemNames = locationId === 'wang_ancestral' ? ['螺絲', '膠帶'] : ['青菜', '米糕'];
      const questions = Array.from({ length: 3 }, (_, i) => {
        const q = PGS.ExploreQuest.generateChangeQuestion(band, seed + i);
        q.prompt = `買了 ${q.prices[0]} 元的${itemNames[0]}與 ${q.prices[1]} 元的${itemNames[1]}，付 ${q.paid} 元，應找回多少元？`;
        return q;
      });
      return this.runQuestionSeries(container, questions, onWin, { statusLabel: '找零練習' });
    }

    // 6. 北社尾保安宮：廟埕擲筊祈福
    runBobeGame(container, onWin) {
      let holy = 0;
      let cursor = 10;
      let dir = 1;

      container.innerHTML = `
        <div class="mg-box">
          <div class="mg-status" id="bb-status">已獲得聖筊：0 / 3 次</div>
          <div class="bb-result" id="bb-icon">🌙 🌙</div>
          <div class="bb-bar">
            <div class="bb-zone"></div>
            <div id="bb-cursor" class="bb-cursor"></div>
          </div>
          <p id="bb-msg" class="mg-sub">游標進到中間綠色誠心區時按下「擲筊」！</p>
          <button id="bb-throw-btn" class="primary-btn" type="button">🙏 誠心擲筊</button>
        </div>
      `;

      const statusEl = container.querySelector('#bb-status');
      const iconEl = container.querySelector('#bb-icon');
      const cursorEl = container.querySelector('#bb-cursor');
      const msgEl = container.querySelector('#bb-msg');
      const btn = container.querySelector('#bb-throw-btn');

      const tick = setInterval(() => {
        cursor += dir * 3.6;
        if (cursor >= 95) { cursor = 95; dir = -1; }
        if (cursor <= 5) { cursor = 5; dir = 1; }
        cursorEl.style.left = `${cursor}%`;
      }, 30);

      btn.addEventListener('click', () => {
        this._played();
        if (cursor >= 36 && cursor <= 64) {
          holy += 1;
          this.game.audio.playGem();
          iconEl.textContent = '🌙 ☀️（聖筊！）';
          statusEl.textContent = `已獲得聖筊：${holy} / 3 次`;
          msgEl.textContent = '保生大帝允筊！太靈驗了！';
          if (holy >= 3) {
            clearInterval(tick);
            onWin();
          }
        } else {
          iconEl.textContent = Math.random() < 0.5 ? '🌙 🌙（笑筊）' : '☀️ ☀️（陰筊）';
          msgEl.textContent = '心再定一點，抓準中間綠色區再擲一次！';
        }
      });

      return () => clearInterval(tick);
    }

    // 7. 北社尾鎮北宮：廟會大鼓節奏
    runDrumGame(container, onWin) {
      let hits = 0;
      let noteX = 92;

      container.innerHTML = `
        <div class="mg-box">
          <div class="mg-status" id="dr-status">大鼓合奏：0 / 6 拍</div>
          <div class="dr-lane">
            <div class="dr-target">🥁</div>
            <div id="dr-note" class="dr-note" style="left:92%">●</div>
          </div>
          <p id="dr-msg" class="mg-sub">紅點滑進左邊大鼓區時點擊「敲大鼓」<span class="for-keys">（或按空白鍵）</span>！</p>
          <button id="dr-hit-btn" class="primary-btn" type="button">🥁 咚！敲大鼓</button>
        </div>
      `;

      const statusEl = container.querySelector('#dr-status');
      const noteEl = container.querySelector('#dr-note');
      const msgEl = container.querySelector('#dr-msg');
      const btn = container.querySelector('#dr-hit-btn');

      const tick = setInterval(() => {
        noteX -= 2.4;
        if (noteX < 4) noteX = 94;
        noteEl.style.left = `${noteX}%`;
      }, 35);

      const tryHit = () => {
        this._played();
        if (noteX >= 8 && noteX <= 26) {
          hits += 1;
          noteX = 94;
          this.game.audio.playGem();
          statusEl.textContent = `大鼓合奏：${hits} / 6 拍`;
          msgEl.textContent = '咚！！節奏超穩！';
          if (hits >= 6) {
            clearInterval(tick);
            window.removeEventListener('keydown', onKey);
            onWin();
          }
        } else {
          msgEl.textContent = '差一點點！等紅點進入左邊圓圈再敲～';
        }
      };

      const onKey = (e) => {
        if (e.code === 'Space') {
          e.preventDefault();
          if (!e.repeat) tryHit(); // 按著不放不算一直敲，也不會一打開就算玩過
        }
      };

      btn.addEventListener('click', tryHit);
      window.addEventListener('keydown', onKey);

      return () => {
        clearInterval(tick);
        window.removeEventListener('keydown', onKey);
      };
    }

    // =========================================================
    // 社區地圖更新與像素繪圖
    // =========================================================

    loop(now) {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.animTime += dt;

      if (this.els.mgModal.classList.contains('hidden')) {
        this.updatePlayer(dt);
      }
      this.updateAmbient(dt);
      this.renderMap();
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }

    updatePlayer(dt) {
      // 電腦慢、一格走很多時，貼著牆角會被卡住：照路線走要拆成小步
      if (this.moveTarget && dt > 0.02) {
        const parts = Math.ceil(dt * 60);
        for (let i = 0; i < parts; i++) this.updatePlayer(dt / parts);
        return;
      }
      let dx = 0;
      let dy = 0;
      let stride = 105 * dt; // 每秒走 105 像素
      if (this.keys.KeyW || this.keys.ArrowUp) dy -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) dy += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) dx -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) dx += 1;

      if (dx !== 0 || dy !== 0) {
        this.moveTarget = null;
        this.cam.followPlayer = true;
        const len = Math.hypot(dx, dy);
        dx /= len;
        dy /= len;
      } else if (this.moveTarget) {
        const way = this._nextWaypoint();
        const tx = way.x - this.player.x;
        const ty = way.y - this.player.y;
        const dist = Math.hypot(tx, ty);
        if (dist <= 3 && way === this.moveTarget) {
          const portal = this.moveTarget.portal;
          this.moveTarget = null;
          // 點校園入口／出口走到了就直接換層
          if (portal) {
            this.setLayer(portal);
            return;
          }
        } else {
          dx = tx / dist;
          dy = ty / dist;
          // 轉折點要剛好踩到，超過了會切進牆角卡住
          if (way !== this.moveTarget) stride = Math.min(stride, dist);
        }
      }

      if (dx !== 0 || dy !== 0) {
        const oldX = this.player.x;
        const oldY = this.player.y;
        const campus = this.layer === 'campus';
        // 校園層：左右北三面夾在圍牆內側；南側只有校門缺口可以跨出去（跨出就回社區）
        const gate = CAMPUS.gateGap;
        const maxXLimit = campus ? CAMPUS.bounds.maxX : MAP_W - 14;
        const minXLimit = campus ? CAMPUS.bounds.minX : 14;
        const minYLimit = campus ? CAMPUS.bounds.minY : 16;
        const nx = Math.max(minXLimit, Math.min(maxXLimit, oldX + dx * stride));
        // 先處理 X 軸（含碰撞），再用「實際的 player.x」判斷是否在缺口內，決定 Y 的上限
        if (!this.hitsObstacle(nx, this.player.y)) this.player.x = nx;
        const inGate = campus && this.player.x >= gate.minX && this.player.x <= gate.maxX;
        const maxYLimit = campus && !inGate ? CAMPUS.bounds.maxY : MAP_H - 14;
        const ny = Math.max(minYLimit, Math.min(maxYLimit, oldY + dy * stride));
        if (!this.hitsObstacle(this.player.x, ny)) this.player.y = ny;

        // 從校門缺口走出校園南界：自動回社區
        if (campus && this.player.x >= gate.minX && this.player.x <= gate.maxX && this.player.y > CAMPUS.bounds.maxY) {
          this.setLayer('community');
          return;
        }

        if (this.moveTarget && Math.abs(this.player.x - oldX) < 0.05 && Math.abs(this.player.y - oldY) < 0.05) {
          this.moveTarget = null;
        }

        if (Math.abs(dx) > Math.abs(dy)) {
          this.player.dir = dx > 0 ? 'right' : 'left';
        } else {
          this.player.dir = dy > 0 ? 'down' : 'up';
        }
        this.player.walkTimer += dt * 10;
      } else {
        this.player.walkTimer = 0;
      }

      this.updateNearbyLocation(false);
    }

    // 直線常被房子擋住：算一條繞過建築的路，依序走過轉折點，最後一點就是目的地（社區、校園都用）
    _nextWaypoint() {
      if (this._routeFor !== this.moveTarget) {
        this._routeFor = this.moveTarget;
        this._route = this._planRoute(this.player, this.moveTarget);
      }
      const route = this._route;
      while (route.length > 1 && Math.hypot(route[0].x - this.player.x, route[0].y - this.player.y) <= 0.5) route.shift();
      return route[0];
    }

    _planRoute(from, target) {
      const campus = this.layer === 'campus';
      const b = CAMPUS.bounds;
      const gate = CAMPUS.gateGap;
      const free = (x, y, radius) => {
        if (!campus) {
          return x >= 14 && x <= MAP_W - 14 && y >= 16 && y <= MAP_H - 14
            && !PGS.ExploreQuest.isBlocked(x, y, this.buildingColliders, radius);
        }
        const inside = x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
        const inGate = x >= gate.minX && x <= gate.maxX && y > b.maxY && y <= MAP_H - 14;
        return (inside || inGate) && !PGS.ExploreQuest.isBlocked(x, y, CAMPUS.colliders, radius);
      };
      const clear = (a, c) => {
        const steps = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 2));
        for (let i = 1; i <= steps; i++) {
          const x = a.x + ((c.x - a.x) * i) / steps;
          const y = a.y + ((c.y - a.y) * i) / steps;
          // 路上和牆多留一點距離；起點、終點本來就在牆邊時放寬
          const byEnd = Math.min(Math.hypot(x - from.x, y - from.y), Math.hypot(x - target.x, y - target.y)) < 10;
          if (!free(x, y, byEnd ? 3 : 5)) return false;
        }
        return true;
      };
      if (clear(from, target)) return [target];

      // 4 像素一格的廣度優先搜尋；走不到的目的地就走到離它最近的格子
      const step = 4;
      const cols = Math.ceil(MAP_W / step);
      const rows = Math.ceil(MAP_H / step);
      const at = (i) => ({ x: (i % cols) * step, y: Math.floor(i / cols) * step });
      const prev = new Int32Array(cols * rows).fill(-2);
      const near = (p) => {
        let best = -1;
        let bestD = Infinity;
        const cx = Math.round(p.x / step);
        const cy = Math.round(p.y / step);
        for (let y = cy - 2; y <= cy + 2; y++) {
          for (let x = cx - 2; x <= cx + 2; x++) {
            if (x < 0 || y < 0 || x >= cols || y >= rows || !free(x * step, y * step, 3)) continue;
            const d = Math.hypot(x * step - p.x, y * step - p.y);
            if (d < bestD) { bestD = d; best = y * cols + x; }
          }
        }
        return best;
      };
      const start = near(from);
      if (start < 0) return [target];
      const queue = [start];
      prev[start] = -1;
      let goal = start;
      let goalD = Infinity;
      for (let head = 0; head < queue.length; head++) {
        const i = queue[head];
        const c = at(i);
        const d = Math.hypot(c.x - target.x, c.y - target.y);
        if (d < goalD) { goalD = d; goal = i; }
        if (d <= step) break;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const nx = (i % cols) + ox;
          const ny = Math.floor(i / cols) + oy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const next = ny * cols + nx;
          if (prev[next] !== -2 || !free(nx * step, ny * step, Math.min(d, Math.hypot(c.x - from.x, c.y - from.y)) < 10 ? 3 : 5)) continue;
          prev[next] = i;
          queue.push(next);
        }
      }
      const cells = [];
      for (let i = goal; i !== -1; i = prev[i]) cells.unshift(at(i));
      cells.push(target);
      // 拉直：看得到更遠的轉折點就跳過中間的格子
      const route = [];
      let here = from;
      for (let i = 0; i < cells.length;) {
        let far = i;
        for (let j = cells.length - 1; j > i; j--) if (clear(here, cells[j])) { far = j; break; }
        route.push(cells[far]);
        here = cells[far];
        i = far + 1;
      }
      return route;
    }

    _pointInPoly(x, y, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1];
        const xj = poly[j][0], yj = poly[j][1];
        const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

    hitsObstacle(x, y) {
      // 校園層：擋路的是校舍、溜滑梯塔、校史牆與圍牆
      if (this.layer === 'campus') return PGS.ExploreQuest.isBlocked(x, y, CAMPUS.colliders, 3);
      if (!this.buildingColliders) return false;
      if (PGS.ExploreQuest && typeof PGS.ExploreQuest.isBlocked === 'function') {
        return PGS.ExploreQuest.isBlocked(x, y, this.buildingColliders, 3);
      }
      const r = 3;
      const probes = [[x, y], [x - r, y], [x + r, y], [x, y - r], [x, y + r]];
      for (const c of this.buildingColliders) {
        if (x + r < c.minX || x - r > c.maxX || y + r < c.minY || y - r > c.maxY) continue;
        for (const [px, py] of probes) {
          if (this._pointInPoly(px, py, c.p)) return true;
        }
      }
      return false;
    }

    _pxLine(ctx, x0, y0, x1, y1, size, color) {
      ctx.fillStyle = color;
      let dx = Math.abs(x1 - x0);
      let dy = Math.abs(y1 - y0);
      let sx = x0 < x1 ? 1 : -1;
      let sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;
      const half = Math.floor(size / 2);
      while (true) {
        ctx.fillRect(x0 - half, y0 - half, size, size);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
      }
    }

    // ===== 地圖美術：地面兩幀（稻浪／水流）＋上層（道路、建築、樹木）預先畫在離屏畫布 =====

    // 沿折線每隔 spacing 取樣；offset 為第一個取樣點的距離
    _walkPath(points, spacing, offset, fn) {
      let d0 = 0;
      let next = offset;
      for (let i = 0; i < points.length - 1; i++) {
        const x0 = points[i][0];
        const y0 = points[i][1];
        const x1 = points[i + 1][0];
        const y1 = points[i + 1][1];
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len === 0) continue;
        while (next < d0 + len) {
          const t = (next - d0) / len;
          fn(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, (x1 - x0) / len, (y1 - y0) / len);
          next += spacing;
        }
        d0 += len;
      }
    }

    _fillDisc(ctx, cx, cy, r, color) {
      ctx.fillStyle = color;
      for (let dy = -r; dy <= r; dy++) {
        const half = Math.round(Math.sqrt(r * r - dy * dy));
        ctx.fillRect(cx - half, cy + dy, half * 2, 1);
      }
    }

    // 暖色草地底圖（Bayer 抖動三階）＋草叢與小野花，只畫一次
    _paintGrassBase() {
      const c = document.createElement('canvas');
      c.width = MAP_W;
      c.height = MAP_H;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(MAP_W, MAP_H);
      const d = img.data;
      const G = [[88, 140, 66], [103, 158, 74], [121, 175, 86]];
      for (let y = 0; y < MAP_H; y++) {
        for (let x = 0; x < MAP_W; x++) {
          const bay = BAYER4[(y & 3) * 4 + (x & 3)];
          const n = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.sin(y * 0.03) * 2) * Math.cos(y * 0.05);
          const v = n * 0.6 + hash2(x >> 3, y >> 3) * 0.4;
          const level = Math.max(0, Math.min(2, Math.floor(v * 2.4 + (bay - 0.5) * 0.9)));
          const i = (y * MAP_W + x) * 4;
          d[i] = G[level][0];
          d[i + 1] = G[level][1];
          d[i + 2] = G[level][2];
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      for (let k = 0; k < 420; k++) {
        const x = Math.floor(hash2(k, 3) * MAP_W);
        const y = Math.floor(hash2(k, 17) * MAP_H);
        ctx.fillStyle = '#4d7f3c';
        ctx.fillRect(x, y + 1, 3, 1);
        ctx.fillStyle = '#8fc468';
        ctx.fillRect(x + 1, y, 1, 2);
      }
      const petals = ['#fff3c8', '#ffc4d4', '#ffe066'];
      for (let k = 0; k < 90; k++) {
        ctx.fillStyle = petals[k % 3];
        ctx.fillRect(Math.floor(hash2(k, 41) * MAP_W), Math.floor(hash2(k, 59) * MAP_H), 2, 2);
      }
      return c;
    }

    _polyPath(ctx, pts) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    }

    // 公園／綠地／稻田（稻株行列，第 2 幀整體左右偏 1px 與稻畦位移，形成微風搖曳）
    _paintAreas(ctx, mapData, frame) {
      const areaColors = { park: '#7fbf5e', school: '#78b85a', green: '#6dab50', pitch: '#c47255' };
      for (const a of mapData.areas || []) {
        if (!a.p || a.p.length < 3) continue;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const pt of a.p) {
          if (pt[0] < minX) minX = pt[0];
          if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] < minY) minY = pt[1];
          if (pt[1] > maxY) maxY = pt[1];
        }
        const x0 = Math.max(0, Math.floor(minX));
        const x1 = Math.min(MAP_W, Math.ceil(maxX));
        const y0 = Math.max(0, Math.floor(minY));
        const y1 = Math.min(MAP_H, Math.ceil(maxY));
        if (x1 <= x0 || y1 <= y0) continue;

        ctx.save();
        this._polyPath(ctx, a.p);
        ctx.clip();
        if (a.k === 'farm') {
          ctx.fillStyle = '#a9c04c';
          ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          for (let y = y0 - (y0 % 6); y < y1; y += 6) {
            const row = (y / 6) | 0;
            ctx.fillStyle = row & 1 ? '#98b340' : '#b6cc5a';
            ctx.fillRect(x0, y, x1 - x0, 3);
            const start = x0 - (x0 % 5) + (row & 1 ? 2 : 0) + frame;
            ctx.fillStyle = '#6f9a2e';
            for (let x = start; x < x1; x += 5) ctx.fillRect(x, y + 1, 2, 2);
            ctx.fillStyle = '#e0ee8a';
            for (let x = start; x < x1; x += 5) ctx.fillRect(x + (frame ? 1 : 0), y, 1, 1);
          }
        } else {
          ctx.fillStyle = areaColors[a.k] || '#6dab50';
          ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          for (let y = y0 - (y0 % 8); y < y1; y += 8) ctx.fillRect(x0, y, x1 - x0, 4);
        }
        ctx.restore();

        if (a.k === 'farm') {
          // 田埂：土色邊線與淺色高光
          ctx.save();
          this._polyPath(ctx, a.p);
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#c4a468';
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.strokeStyle = '#e6cf94';
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 水圳：草岸、深藍水道、淺藍水心與流動亮點（亮點位置隨幀移動）
    _paintWater(ctx, mapData, frame) {
      for (const w of mapData.waterways || []) {
        for (let i = 0; i < w.length - 1; i++) {
          this._pxLine(ctx, w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 9, '#8cae5c');
        }
        for (let i = 0; i < w.length - 1; i++) {
          this._pxLine(ctx, w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 7, '#2b5a8e');
        }
        for (let i = 0; i < w.length - 1; i++) {
          this._pxLine(ctx, w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 5, '#3f8fd2');
        }
        this._walkPath(w, 12, frame ? 6 : 0, (x, y, dx, dy) => {
          if (x < 0 || y < 0 || x > MAP_W || y > MAP_H) return;
          ctx.fillStyle = '#d4f2ff';
          ctx.fillRect(Math.round(x - dx * 1.5), Math.round(y - dy * 1.5), 3, 1);
          ctx.fillStyle = '#7fcdf5';
          ctx.fillRect(Math.round(x + dx * 4), Math.round(y + dy * 4 + 1), 2, 1);
        });
      }
    }

    buildGroundFrames(mapData) {
      const grass = this._paintGrassBase();
      const frames = [];
      for (let f = 0; f < 2; f++) {
        const c = document.createElement('canvas');
        c.width = MAP_W;
        c.height = MAP_H;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(grass, 0, 0);
        if (mapData) {
          this._paintAreas(ctx, mapData, f);
          this._paintWater(ctx, mapData, f);
        }
        frames.push(c);
      }
      return frames;
    }

    _drawTree(ctx, tx, ty, seed) {
      const variant = seed % 11;
      const pal = variant === 0
        ? ['#8a3f5a', '#c8607e', '#e88aa4', '#ffc8d6']
        : variant === 3
          ? ['#3a5e2e', '#58802f', '#86a63c', '#b8cf62']
          : ['#2a6636', '#3f8f48', '#68b95a', '#a6dc7a'];
      ctx.fillStyle = 'rgba(18,14,28,0.32)';
      ctx.fillRect(tx - 5, ty + 1, 11, 3);
      ctx.fillStyle = '#4a2f20';
      ctx.fillRect(tx - 2, ty - 5, 4, 7);
      ctx.fillStyle = '#6e4a32';
      ctx.fillRect(tx - 1, ty - 5, 2, 7);
      this._fillDisc(ctx, tx, ty - 10, 6, '#1e2d2a');
      this._fillDisc(ctx, tx, ty - 10, 5, pal[0]);
      this._fillDisc(ctx, tx - 1, ty - 11, 4, pal[1]);
      this._fillDisc(ctx, tx - 2, ty - 12, 2, pal[2]);
      ctx.fillStyle = pal[3];
      ctx.fillRect(tx - 3, ty - 13, 2, 1);
    }

    // 找出可種樹的草地點：避開稻田、水圳、道路、建築與據點
    _collectTreeSpots(mapData) {
      const segs = [];
      for (const r of mapData.roads || []) {
        for (let i = 0; i < r.p.length - 1; i++) {
          const a = r.p[i];
          const b = r.p[i + 1];
          if (Math.max(a[0], b[0]) < -10 || Math.min(a[0], b[0]) > MAP_W + 10) continue;
          if (Math.max(a[1], b[1]) < -10 || Math.min(a[1], b[1]) > MAP_H + 10) continue;
          segs.push([a[0], a[1], b[0], b[1], r.k === 'tertiary' ? 9 : 6.5]);
        }
      }
      const waterSegs = [];
      for (const w of mapData.waterways || []) {
        for (let i = 0; i < w.length - 1; i++) waterSegs.push([w[i][0], w[i][1], w[i + 1][0], w[i + 1][1], 8]);
      }
      const nearSeg = (x, y, list) => {
        for (const s of list) {
          const dx = s[2] - s[0];
          const dy = s[3] - s[1];
          const l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / l2));
          if (Math.hypot(x - (s[0] + dx * t), y - (s[1] + dy * t)) < s[4]) return true;
        }
        return false;
      };
      const farms = (mapData.areas || []).filter((a) => a.k === 'farm' && a.p && a.p.length >= 3);
      const spots = [];
      for (let gy = 14; gy < MAP_H - 6; gy += 15) {
        for (let gx = 8; gx < MAP_W - 8; gx += 16) {
          const k = gx * 31 + gy;
          if (hash2(gx, gy) > 0.5) continue;
          const x = Math.round(gx + (hash2(k, 1) - 0.5) * 9);
          const y = Math.round(gy + (hash2(k, 2) - 0.5) * 7);
          if (LOCATIONS.some((loc) => Math.hypot(loc.x - x, loc.y - y) < 17)) continue;
          if (this.buildingColliders.some((c) => x > c.minX - 5 && x < c.maxX + 5 && y > c.minY - 3 && y < c.maxY + 9)) continue;
          if (nearSeg(x, y, segs) || nearSeg(x, y - 4, segs) || nearSeg(x, y, waterSegs)) continue;
          if (farms.some((f) => this._pointInPoly(x, y, f.p))) continue;
          spots.push({ x, y, seed: Math.floor(hash2(k, 9) * 1000) });
        }
      }
      // 稻田裡可供白鷺鷥散步的點
      const farmSpots = [];
      for (let gy = 12; gy < MAP_H - 10; gy += 7) {
        for (let gx = 12; gx < MAP_W - 10; gx += 7) {
          if (nearSeg(gx, gy, segs) || nearSeg(gx, gy, waterSegs)) continue;
          if (farms.some((f) => this._pointInPoly(gx, gy, f.p))) farmSpots.push({ x: gx, y: gy });
        }
      }
      return { spots, farmSpots };
    }

    buildBaseMap() {
      const mapData = PGS.BeisheweiMapData;
      this.groundFrames = this.buildGroundFrames(mapData);

      const off = document.createElement('canvas');
      off.width = MAP_W;
      off.height = MAP_H;
      const ctx = off.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      if (!mapData) return off;

      // 1. 真實 OSM 街道：路緣深色 → 柏油深灰 → 主要道路白色虛線標線；小徑為土色
      const roadOrder = ['service', 'path', 'residential', 'tertiary', 'secondary', 'primary'];
      const roadStyles = {
        primary: { curb: 11, fill: 7, color: '#4c505c', lane: '#f4f0dc' },
        secondary: { curb: 9, fill: 6, color: '#4a4e5a', lane: '#f4f0dc' },
        tertiary: { curb: 8, fill: 5, color: '#4a4e5a', lane: '#f4f0dc' },
        residential: { curb: 6, fill: 4, color: '#444854', lane: null },
        service: { curb: 4, fill: 2, color: '#3f434e', lane: null },
        path: { curb: 4, fill: 2, color: '#b89f76', lane: null, curbColor: '#8a7452' },
      };

      for (const kind of roadOrder) {
        const st = roadStyles[kind];
        for (const r of mapData.roads || []) {
          if (r.k !== kind) continue;
          for (let i = 0; i < r.p.length - 1; i++) {
            this._pxLine(ctx, r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], st.curb, st.curbColor || '#262a33');
          }
        }
      }
      for (const kind of roadOrder) {
        const st = roadStyles[kind];
        for (const r of mapData.roads || []) {
          if (r.k !== kind) continue;
          for (let i = 0; i < r.p.length - 1; i++) {
            this._pxLine(ctx, r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], st.fill, st.color);
          }
          if (st.lane) {
            this._walkPath(r.p, 10, 0, (x, y, dx, dy) => {
              if (x < -6 || y < -6 || x > MAP_W + 6 || y > MAP_H + 6) return;
              this._pxLine(ctx, Math.round(x), Math.round(y), Math.round(x + dx * 5), Math.round(y + dy * 5), 1, st.lane);
            });
          }
        }
      }

      // 2. 真實 OSM 建築輪廓（2.5D 像素逐層疊高）：屋頂顏色依類型區分
      const fillPoly = (pts, ox, oy, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + ox, pts[0][1] + oy);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + ox, pts[i][1] + oy);
        ctx.closePath();
        ctx.fill();
      };

      const sortedBuildings = (mapData.buildings || [])
        .filter((b) => b.p && b.p.length >= 3)
        .map((b) => {
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          let sumX = 0;
          for (const pt of b.p) {
            if (pt[0] < minX) minX = pt[0];
            if (pt[0] > maxX) maxX = pt[0];
            if (pt[1] < minY) minY = pt[1];
            if (pt[1] > maxY) maxY = pt[1];
            sumX += pt[0];
          }
          return { b, minX, maxX, minY, maxY, seed: Math.abs(Math.round(sumX + maxY)) };
        })
        .sort((a, c) => a.maxY - c.maxY);

      this.buildingColliders = sortedBuildings.map((item) => ({
        minX: item.minX,
        maxX: item.maxX,
        minY: item.minY,
        maxY: item.maxY,
        p: item.b.p,
      }));

      const houseWalls = ['#e6d3b0', '#d9c19a', '#efe2c6', '#cdb892'];
      const houseRoofs = ['#c4533a', '#d67a3c', '#6f8da8', '#a07052'];
      for (const item of sortedBuildings) {
        const { b, seed } = item;
        const isTemple = b.k === 'temple';
        const isSchool = b.k === 'school';
        const height = isTemple ? 11 : isSchool ? 9 : 5 + (seed % 4);
        const wallColor = isTemple ? '#b8392a' : isSchool ? '#e8d8b0' : houseWalls[seed % houseWalls.length];
        const windowColor = isTemple ? '#f0b04e' : '#7fb0d4';
        const roofColor = isTemple ? '#d8572f' : isSchool ? '#cf5f45' : houseRoofs[(seed >> 1) % houseRoofs.length];
        const roofEdge = isTemple ? '#ffd870' : '#3f2f2a';

        // 地面斜長影子
        fillPoly(b.p, Math.round(height * 0.45), Math.round(height * 0.35), 'rgba(18,14,28,0.4)');

        // 牆腳暗邊（先畫在最底層），再逐層向上疊出牆面高度
        fillPoly(b.p, 0, 0, '#5b4a40');
        for (let z = 1; z < height; z++) {
          const isWinBand = z === 3 || z === 6;
          fillPoly(b.p, 0, -z, isWinBand ? windowColor : wallColor);
        }
        // 頂層屋頂＋瓦片橫紋
        fillPoly(b.p, 0, -height, roofColor);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(b.p[0][0], b.p[0][1] - height);
        for (let i = 1; i < b.p.length; i++) ctx.lineTo(b.p[i][0], b.p[i][1] - height);
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = 'rgba(40,16,12,0.2)';
        for (let y = Math.floor(item.minY - height); y < item.maxY - height; y += 3) {
          ctx.fillRect(item.minX, y, item.maxX - item.minX, 1);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(item.minX, Math.floor(item.minY - height), item.maxX - item.minX, 1);
        ctx.restore();
        ctx.strokeStyle = roofEdge;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(b.p[0][0], b.p[0][1] - height);
        for (let i = 1; i < b.p.length; i++) ctx.lineTo(b.p[i][0], b.p[i][1] - height);
        ctx.closePath();
        ctx.stroke();

        // 廟宇：疊第二層飛簷屋脊、金色寶頂與兩盞紅燈籠
        if (isTemple) {
          let cx = 0, cy = 0;
          for (const pt of b.p) { cx += pt[0]; cy += pt[1]; }
          cx /= b.p.length; cy /= b.p.length;
          const inner = b.p.map((pt) => [Math.round(cx + (pt[0] - cx) * 0.58), Math.round(cy + (pt[1] - cy) * 0.58)]);
          for (let z = height + 1; z <= height + 3; z++) {
            fillPoly(inner, 0, -z, '#a82f24');
          }
          fillPoly(inner, 0, -(height + 4), '#f2b749');
          ctx.fillStyle = '#ffd25a';
          ctx.fillRect(Math.round(cx) - 1, Math.round(cy) - height - 9, 2, 5);
          ctx.fillStyle = '#d6302a';
          ctx.fillRect(Math.round(item.minX) - 2, Math.round(item.maxY) - 6, 3, 4);
          ctx.fillRect(Math.round(item.maxX) - 1, Math.round(item.maxY) - 6, 3, 4);
          ctx.fillStyle = '#ffd25a';
          ctx.fillRect(Math.round(item.minX) - 2, Math.round(item.maxY) - 7, 3, 1);
          ctx.fillRect(Math.round(item.maxX) - 1, Math.round(item.maxY) - 7, 3, 1);
        }
      }

      // 3. 北園國小校門：兩根門柱、橫樑與升旗桿（純裝飾，不影響碰撞）
      const gate = LOCATIONS.find((loc) => loc.id === 'beiyuan_gate');
      if (gate) {
        const gx = gate.x;
        const gy = gate.y + 2;
        ctx.fillStyle = 'rgba(18,14,28,0.35)';
        ctx.fillRect(gx - 12, gy + 1, 26, 3);
        ctx.fillStyle = '#d9c8a2';
        ctx.fillRect(gx - 12, gy - 12, 4, 14);
        ctx.fillRect(gx + 8, gy - 12, 4, 14);
        ctx.fillStyle = '#c4533a';
        ctx.fillRect(gx - 13, gy - 15, 6, 3);
        ctx.fillRect(gx + 7, gy - 15, 6, 3);
        ctx.fillStyle = '#4a4e5a';
        ctx.fillRect(gx - 8, gy - 6, 16, 1);
        ctx.fillStyle = '#8a6a48';
        ctx.fillRect(gx + 15, gy - 22, 1, 24);
        ctx.fillStyle = '#e8483c';
        ctx.fillRect(gx + 16, gy - 22, 6, 4);
      }

      // 4. 像素行道樹（樹冠＋陰影），依 y 由後往前畫；順便取得稻田散步點
      const { spots, farmSpots } = this._collectTreeSpots(mapData);
      spots.sort((a, c) => a.y - c.y);
      for (const s of spots) this._drawTree(ctx, s.x, s.y, s.seed);
      this.farmSpots = farmSpots;
      this.treeSpots = spots;

      // 5. 真實 OSM 路名標籤（綠底路牌）
      // 記下路牌佔用的矩形（地圖座標），據點名稱牌會避開它們，免得「路名」和「據點名」疊在一起。
      this.roadLabelRects = this._paintRoadLabels(ctx);
      this.communityRoadLabelRects = this.roadLabelRects;

      this.setupAmbient(mapData);
      return off;
    }

    // 路名牌；回傳每塊佔用的矩形
    _paintRoadLabels(ctx) {
      ctx.font = 'bold 9px sans-serif';
      const rects = [];
      for (const lb of PGS.BeisheweiMapData?.roadLabels || []) {
        const tw = ctx.measureText(lb.n).width;
        rects.push({ x: lb.x - tw / 2 - 3, y: lb.y - 7, w: tw + 6, h: 12 });
        ctx.fillStyle = '#16382f';
        ctx.fillRect(lb.x - tw / 2 - 3, lb.y - 7, tw + 6, 12);
        ctx.fillStyle = '#e6d9a8';
        ctx.fillRect(lb.x - tw / 2 - 3, lb.y - 7, tw + 6, 1);
        ctx.fillRect(lb.x - tw / 2 - 3, lb.y + 4, tw + 6, 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(lb.n, lb.x - tw / 2, lb.y + 3);
      }
      return rects;
    }

    // ===== 裝飾性小生物：白鷺鷥在稻田散步、居民沿道路來回走、一隻白鷺鷥飛過 =====
    setupAmbient(mapData) {
      const spots = this.farmSpots || [];
      this.egrets = [];
      for (let i = 0; i < 3 && spots.length > 3; i++) {
        const s = spots[Math.floor((spots.length * (i + 0.5)) / 3)];
        this.egrets.push({ x: s.x, y: s.y, tx: s.x, ty: s.y, wait: i * 0.7, dir: 1, sy: s.y });
      }

      // 居民：挑畫面內較長的次要道路片段
      const shirts = ['#e05a4a', '#4a8ae0', '#e0b84a', '#7a5ac8'];
      const candidates = [];
      for (const r of mapData.roads || []) {
        if (r.k !== 'tertiary' && r.k !== 'residential') continue;
        let run = [];
        const flush = () => {
          if (run.length >= 4) candidates.push(run);
          run = [];
        };
        for (const pt of r.p) {
          if (pt[0] > 16 && pt[0] < MAP_W - 16 && pt[1] > 20 && pt[1] < MAP_H - 16) run.push(pt);
          else flush();
        }
        flush();
      }
      const pathLen = (p) => p.reduce((sum, pt, i) => (i ? sum + Math.hypot(pt[0] - p[i - 1][0], pt[1] - p[i - 1][1]) : 0), 0);
      candidates.sort((a, c) => pathLen(c) - pathLen(a));
      this.npcs = candidates.slice(0, 3).map((path, i) => {
        const len = pathLen(path);
        return { path, len, s: len * (0.2 + i * 0.25), dir: i % 2 ? -1 : 1, speed: 11 + i * 3, shirt: shirts[i], x: path[0][0], y: path[0][1] };
      });

      this.flyer = { x: -30, y: 70, speed: 30, phase: 0 };
    }

    updateAmbient(dt) {
      for (const e of this.egrets || []) {
        if (e.wait > 0) {
          e.wait -= dt;
          continue;
        }
        const dx = e.tx - e.x;
        const dy = e.ty - e.y;
        const d = Math.hypot(dx, dy);
        if (d < 1.5) {
          const near = (this.farmSpots || []).filter((s) => Math.hypot(s.x - e.x, s.y - e.y) < 60);
          const pick = near.length ? near[Math.floor(Math.random() * near.length)] : { x: e.x, y: e.y };
          e.tx = pick.x;
          e.ty = pick.y;
          e.wait = 1 + Math.random() * 2.5;
        } else {
          e.x += (dx / d) * 9 * dt;
          e.y += (dy / d) * 9 * dt;
          e.dir = dx >= 0 ? 1 : -1;
        }
      }
      for (const n of this.npcs || []) {
        n.s += n.dir * n.speed * dt;
        if (n.s <= 0) { n.s = 0; n.dir = 1; }
        if (n.s >= n.len) { n.s = n.len; n.dir = -1; }
        let rest = n.s;
        for (let i = 0; i < n.path.length - 1; i++) {
          const a = n.path[i];
          const b = n.path[i + 1];
          const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (rest <= seg || i === n.path.length - 2) {
            const t = seg ? Math.min(1, rest / seg) : 0;
            n.x = a[0] + (b[0] - a[0]) * t;
            n.y = a[1] + (b[1] - a[1]) * t;
            break;
          }
          rest -= seg;
        }
      }
      const f = this.flyer;
      if (f) {
        f.x += f.speed * dt;
        f.phase += dt * 6;
        if (f.x > MAP_W + 30) {
          f.x = -30;
          f.y = 40 + Math.random() * 220;
        }
      }
    }

    drawAmbient(ctx) {
      const dark = '#2b2438';
      for (const e of this.egrets || []) {
        const x = Math.round(e.x);
        const y = Math.round(e.y);
        const s = e.dir;
        const peck = e.wait > 0 && Math.sin(this.animTime * 7 + x) > 0.2;
        ctx.fillStyle = 'rgba(18,14,28,0.35)';
        ctx.fillRect(x - 3, y + 1, 7, 2);
        ctx.fillStyle = dark;
        ctx.fillRect(x - 1, y - 2, 1, 3);
        ctx.fillRect(x + 1, y - 2, 1, 3);
        ctx.fillRect(x - 4, y - 7, 8, 5);
        ctx.fillStyle = '#fbfbf4';
        ctx.fillRect(x - 3, y - 6, 6, 3);
        ctx.fillStyle = '#dfe4e8';
        ctx.fillRect(x - 3, y - 4, 4, 1);
        const hx = x + s * 3;
        if (peck) {
          ctx.fillStyle = dark;
          ctx.fillRect(hx - 1, y - 6, 3, 5);
          ctx.fillStyle = '#fbfbf4';
          ctx.fillRect(hx, y - 5, 1, 3);
          ctx.fillStyle = '#ffb447';
          ctx.fillRect(hx + s, y - 2, 2, 1);
        } else {
          ctx.fillStyle = dark;
          ctx.fillRect(hx - 1, y - 11, 3, 6);
          ctx.fillStyle = '#fbfbf4';
          ctx.fillRect(hx, y - 10, 1, 4);
          ctx.fillRect(hx, y - 11, 2, 2);
          ctx.fillStyle = '#ffb447';
          ctx.fillRect(hx + s, y - 10, 2, 1);
        }
      }
      for (const n of this.npcs || []) {
        const x = Math.round(n.x);
        const y = Math.round(n.y);
        const step = Math.floor(this.animTime * 6 + n.speed) & 1;
        ctx.fillStyle = 'rgba(18,14,28,0.35)';
        ctx.fillRect(x - 3, y + 1, 7, 2);
        ctx.fillStyle = '#2b3a58';
        ctx.fillRect(x - 2, y - 2, 2, 3 + step);
        ctx.fillRect(x + 1, y - 2, 2, 4 - step);
        ctx.fillStyle = n.shirt;
        ctx.fillRect(x - 2, y - 7, 5, 5);
        ctx.fillStyle = '#ffd5a8';
        ctx.fillRect(x - 2, y - 10, 5, 3);
        ctx.fillStyle = '#3a2a24';
        ctx.fillRect(x - 2, y - 11, 5, 2);
      }
      const f = this.flyer;
      if (f) {
        const x = Math.round(f.x);
        const y = Math.round(f.y + Math.sin(f.phase * 0.5) * 2);
        ctx.fillStyle = 'rgba(18,14,28,0.28)';
        ctx.fillRect(x - 3, y + 14, 8, 2);
        ctx.fillStyle = dark;
        ctx.fillRect(x - 6, y - 1, 13, 5);
        ctx.fillStyle = '#fbfbf4';
        ctx.fillRect(x - 5, y, 11, 3);
        ctx.fillRect(x + 5, y - 2, 2, 2);
        ctx.fillStyle = '#ffb447';
        ctx.fillRect(x + 7, y - 2, 2, 1);
        const up = Math.floor(f.phase) & 1;
        ctx.fillStyle = dark;
        ctx.fillRect(x - 5, up ? y - 6 : y + 3, 7, 4);
        ctx.fillStyle = '#fbfbf4';
        ctx.fillRect(x - 4, up ? y - 5 : y + 3, 5, 3);
      }
    }

    // ===== F9 校園層：程式繪製的北園國小校園地圖（不用圖片檔）=====
    _fillEllipse(ctx, cx, cy, rx, ry, color) {
      ctx.fillStyle = color;
      for (let dy = -ry; dy <= ry; dy++) {
        const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
        ctx.fillRect(cx - half, cy + dy, half * 2, 1);
      }
    }

    // 跑道形（中間直線、兩端半圓）
    _fillStadium(ctx, T, inset, color) {
      const s = T.rx - T.cap;
      this._fillEllipse(ctx, T.cx - s, T.cy, T.cap - inset, T.ry - inset, color);
      this._fillEllipse(ctx, T.cx + s, T.cy, T.cap - inset, T.ry - inset, color);
      ctx.fillStyle = color;
      ctx.fillRect(T.cx - s, T.cy - T.ry + inset, s * 2, (T.ry - inset) * 2 + 1);
    }

    // 2.5D 斜向建築：多邊形逐層往上疊
    _drawPolyBlock(ctx, points, h, o) {
      const fill = (dx, dy, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
        ctx.closePath();
        ctx.fill();
      };
      fill(Math.round(h * 0.4), Math.round(h * 0.35), 'rgba(18,14,28,0.38)');
      for (let z = 0; z < h; z++) fill(0, -z, z === 3 || z === 7 ? '#7fb0d4' : o.wall);
      fill(0, -h, o.roof);
      ctx.strokeStyle = o.edge || '#3f2f2a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y - h) : ctx.moveTo(x, y - h)));
      ctx.closePath();
      ctx.stroke();
    }

    // 屋頂太陽光電板
    _drawSolar(ctx, x0, y0, x1, y1) {
      for (let y = y0; y + 5 <= y1; y += 6) {
        for (let x = x0; x + 8 <= x1; x += 9) {
          ctx.fillStyle = '#2a5fa8';
          ctx.fillRect(x, y, 8, 5);
          ctx.fillStyle = '#8fc4f0';
          ctx.fillRect(x, y, 8, 1);
          ctx.fillStyle = '#3f7fcb';
          ctx.fillRect(x + 3, y, 1, 5);
        }
      }
    }

    // 2.5D 方塊：地面影子、正面牆（可帶窗戶）、屋頂與屋簷線；footprint 為 (x0,y0)-(x1,y1)，高度 h
    _drawBlock(ctx, x0, y0, x1, y1, h, o) {
      const w = x1 - x0;
      ctx.fillStyle = 'rgba(18,14,28,0.38)';
      ctx.fillRect(x0 + Math.round(h * 0.4), y0 + Math.round(h * 0.35), w, y1 - y0);
      ctx.fillStyle = o.wall;
      ctx.fillRect(x0, y1 - h, w, h);
      if (o.windows) {
        ctx.fillStyle = o.windowColor || '#7fb0d4';
        for (let x = x0 + 5; x + 6 <= x1 - 3; x += 12) ctx.fillRect(x, y1 - h + 3, 6, 4);
      }
      ctx.fillStyle = 'rgba(40,24,20,0.28)';
      ctx.fillRect(x0, y1 - 1, w, 1);
      ctx.fillStyle = o.roof;
      ctx.fillRect(x0, y0 - h, w, y1 - y0);
      ctx.fillStyle = 'rgba(40,16,12,0.2)';
      for (let y = y0 - h + 2; y < y1 - h; y += 3) ctx.fillRect(x0, y, w, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x0, y0 - h, w, 1);
      ctx.strokeStyle = o.edge || '#3f2f2a';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 0.5, y0 - h + 0.5, w - 1, y1 - y0 - 1);
    }

    buildCampusMap() {
      const c = document.createElement('canvas');
      c.width = MAP_W;
      c.height = MAP_H;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
      const paved = (x0, y0, x1, y1) => {
        rect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2, '#a9997a');
        rect(x0, y0, x1 - x0, y1 - y0, '#d8cdb0');
        for (let y = y0; y < y1; y += 6) {
          for (let x = x0 + ((y - y0) / 6 & 1) * 6; x < x1; x += 12) rect(x, y, 1, 1, '#c4b794');
        }
      };

      // 1. 草地底圖＋校外馬路（南側人行道與柏油路）
      ctx.drawImage(this._paintGrassBase(), 0, 0);
      rect(0, 322, MAP_W, 12, '#cbc2a8');
      rect(0, 334, MAP_W, 16, '#4a4e5a');
      rect(0, 334, MAP_W, 1, '#262a33');
      for (let x = 6; x < MAP_W; x += 22) rect(x, 342, 10, 1, '#f4f0dc');

      const B = CAMPUS_BUILDINGS;
      // 2. 鋪面：大門內的紅磚廣場、穿堂、校舍之間的走道
      const brick = (x0, y0, x1, y1) => {
        rect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2, '#8f6355');
        rect(x0, y0, x1 - x0, y1 - y0, '#bd8b78');
        for (let y = y0; y < y1; y += 4) {
          for (let x = x0 + ((y - y0) / 4 & 1) * 4; x < x1; x += 8) rect(x, y, 3, 1, '#a97765');
        }
      };
      brick(108, 242, 164, 314);
      brick(CAMPUS.gateGap.minX, 314, CAMPUS.gateGap.maxX, 324);
      brick(30, 290, 108, 298);
      paved(110, 196, 122, 242);
      paved(60, 196, 276, 210);
      paved(146, 130, 164, 196);
      paved(280, 176, 298, 238);
      paved(328, 128, 366, 162);
      paved(420, 152, 430, 214);
      paved(330, 202, 430, 212);
      paved(298, 238, 350, 248);
      paved(164, 246, 282, 254);

      // 3. 操場（校園最北邊）：紅色跑道＋草地＋白線，南側一條直線跑道
      const T = CAMPUS_TRACK;
      const trackRed = '#b4563f';
      const line = '#f1e8d2';
      rect(22, 106, 330, 20, trackRed);
      this._fillStadium(ctx, T, 0, trackRed);
      for (let k = 1; k < 4; k++) rect(22, 106 + k * 5, 330, 1, 'rgba(241,232,210,0.7)');
      this._fillStadium(ctx, T, 5, line);
      this._fillStadium(ctx, T, 6, trackRed);
      this._fillStadium(ctx, T, 11, line);
      this._fillStadium(ctx, T, 12, '#63a84c');
      rect(T.cx, T.cy - T.ry + 12, 1, (T.ry - 12) * 2, 'rgba(255,255,255,0.55)');
      ctx.font = 'bold 9px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText('操場', T.cx - 9, T.cy + 3);

      // 4. 籃球場（跑道東側，綠底紅磚色禁區）
      rect(318, 58, 40, 62, '#5fae9b');
      ctx.strokeStyle = line;
      ctx.lineWidth = 1;
      ctx.strokeRect(320.5, 60.5, 35, 57);
      rect(330, 61, 16, 13, '#c4694e');
      rect(330, 104, 16, 13, '#c4694e');
      rect(321, 89, 35, 1, line);
      this._fillEllipse(ctx, 338, 89, 6, 6, line);
      this._fillEllipse(ctx, 338, 89, 5, 5, '#c4694e');
      rect(333, 58, 10, 2, '#503d5e');
      rect(333, 118, 10, 2, '#503d5e');

      // 5. 益昌樓東側的小球場與白色遮棚
      rect(292, 206, 40, 22, '#4f9a72');
      rect(296, 210, 12, 14, '#d99a72');
      rect(316, 210, 12, 14, '#d99a72');
      ctx.strokeStyle = line;
      ctx.strokeRect(293.5, 207.5, 37, 19);
      ctx.fillStyle = 'rgba(18,14,28,0.25)';
      ctx.beginPath();
      ctx.moveTo(290, 202); ctx.lineTo(346, 188); ctx.lineTo(346, 234); ctx.lineTo(334, 230); ctx.lineTo(334, 205); ctx.lineTo(290, 206);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e9e2d3';
      ctx.beginPath();
      ctx.moveTo(288, 198); ctx.lineTo(344, 182); ctx.lineTo(344, 230); ctx.lineTo(332, 226); ctx.lineTo(332, 204); ctx.lineTo(288, 204);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#a9997a';
      ctx.stroke();

      // 6. 一畝田（益昌樓東邊、體育館南邊）：灌水的秧田＋田埂
      rect(362, 160, 56, 38, '#c4a468');
      rect(364, 162, 52, 34, '#7fa7a0');
      for (let y = 163; y < 195; y += 5) {
        const row = ((y - 163) / 5) | 0;
        rect(364, y + 3, 52, 1, '#a5c9c0');
        for (let x = 366 + (row & 1 ? 2 : 0); x < 415; x += 5) {
          rect(x, y, 1, 3, '#5f9a2e');
          rect(x + 1, y - 1, 1, 3, '#a9d85a');
          rect(x + 2, y, 1, 3, '#5f9a2e');
        }
      }

      // 7. 稻穀埕：田邊的半露天棚架與曬穀蓆
      rect(328, 158, 28, 22, '#e3c88a');
      for (let y = 158; y < 180; y += 6) for (let x = 328 + ((y / 6) & 1) * 6; x < 356; x += 12) rect(x, y, Math.min(6, 356 - x), Math.min(6, 180 - y), '#d9bb78');
      rect(330, 170, 9, 7, '#eacb77');
      rect(345, 170, 9, 7, '#eacb77');
      rect(330, 170, 9, 1, '#fff0a8');
      rect(345, 170, 9, 1, '#fff0a8');

      // 8. 停車場（田的南邊）
      rect(352, 216, 54, 40, '#8b8d92');
      ['#f2f2f2', '#d8d8dc', '#f2f2f2', '#5a6474', '#f2f2f2'].forEach((car, i) => {
        rect(384, 219 + i * 7, 16, 5, car);
        rect(388, 220 + i * 7, 7, 3, '#4a5668');
        rect(382, 225 + i * 7, 20, 1, 'rgba(255,255,255,0.5)');
      });

      // 9. 大門右手邊的草地：調色盤與彩色鉛筆
      this._fillEllipse(ctx, 184, 284, 13, 6, '#c9c2b4');
      this._fillEllipse(ctx, 184, 283, 13, 6, '#f6f2e6');
      [['#e8483c', -8, 0], ['#f4c23c', -4, 3], ['#5ab85c', 5, 3], ['#4a8ae0', 8, -1]].forEach(([color, ox, oy]) => rect(183 + ox, 282 + oy, 3, 2, color));
      [['#2fa79a', 178, 266], ['#f4c23c', 182, 263], ['#e0566f', 186, 261], ['#3b3b4a', 190, 265]].forEach(([color, px, py]) => {
        rect(px, py + 3, 2, 283 - py - 3, color);
        rect(px, py, 2, 3, '#f0d8a8');
      });

      // 10. 白沙坑（東南斜棟南端）
      rect(204, 279, 34, 25, '#a9997a');
      rect(206, 281, 30, 21, '#f3ead0');
      for (let k = 0; k < 26; k++) rect(207 + Math.floor(hash2(k, 5) * 28), 282 + Math.floor(hash2(k, 7) * 19), 1, 1, '#d8c690');

      // 11. 彩虹階梯（南棟和東南斜棟之間）：6 階彩色梯級，兩側有扶手
      const rainbow = ['#ed6a5a', '#f4a942', '#f4df5e', '#73c980', '#65bce8', '#b77bdb'];
      rect(280, 233, 30, 19, 'rgba(18,14,28,0.3)');
      rainbow.forEach((color, i) => {
        rect(280, 231 + i * 3, 27, 3, color);
        rect(280, 231 + i * 3, 27, 1, 'rgba(255,255,255,0.35)');
      });
      rect(278, 229, 2, 21, '#8d929c');
      rect(307, 229, 2, 21, '#8d929c');

      // 12. 2.5D 建築（由後往前畫）；座標都取自 CAMPUS_BUILDINGS
      const block = (b, h, o) => this._drawBlock(ctx, b.minX, b.minY, b.maxX, b.maxY, h, o);
      const grey = { wall: '#d9d6cc', roof: '#a9aeb2', edge: '#3f4248', windows: true };
      block(B.gym, 14, { wall: '#b9c0b4', roof: '#8f9c8e', edge: '#3f4a44' });
      this._drawSolar(ctx, 406, 85, 438, 130);
      block(B.stage, 10, { wall: '#c9c4b8', roof: '#8d8a86', edge: '#4a4744' });
      this._fillEllipse(ctx, 190, 131, 12, 6, '#5f5b58');
      this._fillEllipse(ctx, 190, 130, 12, 6, '#8d8a86');
      block(B.northWest, 12, grey);
      this._drawSolar(ctx, 52, 134, 141, 153);
      block(B.northWestWing, 10, grey);
      this._drawSolar(ctx, 28, 162, 57, 181);
      block(B.yichang, 14, { wall: '#e8743a', roof: '#a9aeb2', edge: '#4a3a34', windows: true });
      this._drawSolar(ctx, 206, 138, 296, 157);
      rect(298, 137, 27, 20, '#e6dfd0');
      rect(298, 158, 28, 14, '#c9c6bd');
      rect(304, 162, 14, 10, '#d9622c');
      // 益昌樓通往南棟的天橋（二樓高，地面仍可通行）
      rect(266, 176, 12, 26, 'rgba(18,14,28,0.3)');
      rect(262, 172, 12, 28, '#8b7f74');
      rect(262, 172, 1, 28, '#4a3f3a');
      rect(273, 172, 1, 28, '#4a3f3a');
      for (let y = 175; y < 200; y += 4) rect(263, y, 10, 1, '#a2968a');
      block(B.historyWall, 9, { wall: '#efe2c6', roof: '#a8584a', edge: '#3f2f2a' });
      const timeline = ['#ed6a5a', '#f4a942', '#f4df5e', '#73c980', '#65bce8', '#b77bdb'];
      timeline.forEach((color, i) => {
        rect(64 + i * 7, 175, 5, 5, color);
        rect(64 + i * 7, 175, 5, 1, 'rgba(255,255,255,0.45)');
      });
      const main = { wall: '#f1ead8', roof: '#b7bab8', edge: '#3f2f2a', windows: true };
      for (const b of [B.mainWest, B.mainEast]) {
        block(b, 16, main);
        this._drawSolar(ctx, b.minX + 2, b.minY - 15, b.maxX - 1, b.maxY - 25);
        this._drawSolar(ctx, b.minX + 2, b.minY - 2, b.maxX - 1, b.maxY - 16);
        rect(b.minX + 1, b.maxY - 9, b.maxX - b.minX - 2, 2, '#c4683c');
      }
      block(B.carShed, 6, { wall: '#c9b0a0', roof: '#b5483e', edge: '#5a2a26' });
      this._drawPolyBlock(ctx, B.southEast.p.slice(0, -1), 12, { wall: '#d3d3cc', roof: '#a9aeb2', edge: '#3f4248' });
      for (let k = 0; k < 7; k++) {
        const sx = 302 - k * 8;
        const sy = 249 + k * 5;
        this._pxLine(ctx, sx, sy, sx + 16, sy + 6, 4, '#2a5fa8');
        this._pxLine(ctx, sx, sy - 1, sx + 16, sy + 5, 1, '#8fc4f0');
      }
      block(B.hall, 13, { wall: '#efe0c4', roof: '#9aa0a4', edge: '#4a3f3a', windows: true });
      this._drawSolar(ctx, 68, 247, 103, 272);

      // 13. 溜滑梯：兩層樓高的藍綠旋轉滑道，旁邊是磨石滑梯
      block(B.slideTower, 20, { wall: '#c9c2b4', roof: '#d8574a', edge: '#4a3f3a' });
      const tube = [[238, 252], [229, 257], [226, 265], [231, 272], [226, 280], [218, 286]];
      for (let i = 0; i + 1 < tube.length; i++) {
        this._pxLine(ctx, tube[i][0], tube[i][1], tube[i + 1][0], tube[i + 1][1], 5, i & 1 ? '#2f9c8f' : '#4a55d8');
        this._pxLine(ctx, tube[i][0], tube[i][1] - 1, tube[i + 1][0], tube[i + 1][1] - 1, 2, i & 1 ? '#7fdccb' : '#98a0ff');
      }
      this._pxLine(ctx, 243, 276, 233, 292, 4, '#b8b0a2');
      this._pxLine(ctx, 243, 275, 233, 291, 1, '#e6dfd0');

      // 14. 稻穀埕棚架的屋頂與紅柱
      for (const px of [328, 341, 354]) rect(px, 152, 2, 12, '#7a3a2e');
      rect(326, 146, 32, 8, '#6b6f70');
      rect(326, 146, 32, 1, '#9ba0a0');
      rect(326, 153, 32, 1, '#3f4248');

      // 15. 警衛室、圍牆（南側留大門缺口）、門柱與校名牌
      block(B.guard, 9, { wall: '#e0c48c', roof: '#6fae8c', edge: '#3f4a3a', windows: true });
      const wall = { wall: '#b9b4a8', roof: '#d6d0c2', edge: '#5f5a50' };
      for (const col of CAMPUS_WALLS) this._drawBlock(ctx, col.minX, col.minY, col.maxX, col.maxY, 4, wall);
      const pillar = { wall: '#4a9ad0', roof: '#8fd0c0', edge: '#2f4a5a' };
      const gate = CAMPUS.gateGap;
      this._drawBlock(ctx, gate.minX - 10, 306, gate.minX, 322, 16, { wall: '#b9b4a8', roof: '#d6d0c2', edge: '#5f5a50' });
      this._drawBlock(ctx, gate.maxX, 306, gate.maxX + 10, 322, 16, pillar);
      rect(160, 306, 2, 10, '#8a6a48');
      rect(196, 306, 2, 10, '#8a6a48');
      rect(157, 297, 44, 13, '#16382f');
      rect(157, 297, 44, 1, '#e6d9a8');
      rect(157, 309, 44, 1, '#e6d9a8');
      ctx.font = 'bold 9px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('北園國小', 161, 307);

      // 16. 旗桿（旗面在動畫層）與樹（由上往下畫）
      rect(CAMPUS_FLAG.x, CAMPUS_FLAG.y, 2, 24, '#8a6a48');
      rect(CAMPUS_FLAG.x - 4, CAMPUS_FLAG.y + 23, 10, 3, '#d6d0c2');
      const trees = CAMPUS_TREES.slice();
      trees.sort((a, b) => a[1] - b[1]);
      trees.forEach(([tx, ty], i) => this._drawTree(ctx, tx, ty, i * 7 + 3));

      this.campusColliders = CAMPUS.colliders;
      return c;
    }

    // 操場上第 i 位同學在時間 t 的位置
    _campusKid(i, t) {
      const T = CAMPUS_TRACK;
      const a = t * (0.5 + i * 0.07) + i * 2.1;
      const lane = 4 + i * 4;
      const straight = Math.max(-1, Math.min(1, Math.cos(a) * 2)) * (T.rx - T.cap);
      return { x: T.cx + straight + Math.cos(a) * (T.cap - lane), y: T.cy + Math.sin(a) * (T.ry - lane) };
    }

    // 立體畫面（explore-art.js、explore-campus.js）：第一次打開探索畫面時分批準備，整頁只做一次。
    // 還沒好或失敗回傳 null，照舊畫法畫
    _still() {
      if (this._stillQuery === undefined) this._stillQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      return !!this._stillQuery?.matches;
    }
    // 舊平面圖上用的藍色角色（跟立體圖同一套精靈圖）；拿不到回 null
    _flatHero(inCampus) {
      const art = PGS.ExploreArt;
      if (!art?.heroNow || !PGS.SpriteBake || !PGS.SpriteView || this._heroBroken) return null;
      try {
        const me = this._heroActor();
        const size = inCampus ? 1 : 0.74;
        return { me, size, sheet: art.heroNow(size, me.dir) };
      } catch (error) {
        this._heroBroken = true;
        console.warn('探索地圖的角色圖做不出來，改用簡單小人', error);
        return null;
      }
    }
    _drawFlatHero({ me, size, sheet }) {
      const ctx = this.ctx;
      const k = 1 / PGS.ExploreArt.ART;
      const x = Math.round(me.x / k) * k, y = Math.round(me.y / k) * k;
      ctx.fillStyle = 'rgba(16, 10, 36, 0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y, 4.5 * size, 2 * size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(sheet.canvas, me.frame * sheet.cellW, sheet.dirs.indexOf(me.dir) * sheet.cellH, sheet.cellW, sheet.cellH,
        x - sheet.anchorX * k, y - sheet.anchorY * k, sheet.cellW * k, sheet.cellH * k);
    }
    _keepFrame() {
      const canvas = this.els.canvas;
      if (!this._fadeCanvas) this._fadeCanvas = document.createElement('canvas');
      this._fadeCanvas.width = canvas.width;
      this._fadeCanvas.height = canvas.height;
      this._fadeCanvas.getContext('2d').drawImage(canvas, 0, 0);
      this._fadeStart = performance.now();
    }
    _drawFade() {
      if (!this._fadeStart) return;
      const left = 1 - (performance.now() - this._fadeStart) / FADE_MS;
      if (left <= 0) {
        this._fadeStart = 0;
        this._fadeCanvas = null;
        return;
      }
      const ctx = this.ctx, canvas = this.els.canvas;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = left;
      ctx.drawImage(this._fadeCanvas, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    // 什麼時候準備立體地圖、一批做多少。回 null = 先停。
    // 探索開著：正在看的那張全速；另一張等它好了才慢慢做。
    // 探索沒開：只在首頁和裝備頁閒置時小批做；戰鬥中、按了開始、戰鬥畫面還在佈置時都停
    _artPace(layer) {
      if (this.isOpen) {
        if (this.layer === layer) return { budget: 24, gap: 0 };
        const viewed = this.layer === 'campus' ? this._campusState : this._townState;
        return viewed && (viewed.done || viewed.failed) ? { budget: 10, gap: 20 } : null;
      }
      const game = this.game;
      if (!game) return { budget: 24, gap: 0 }; // 沒有遊戲主體就沒有要讓的對象
      const state = game.stateName;
      if ((state && state !== 'menu' && state !== 'gear') || this.ui?.preparing) return null;
      if (game.renderer?.stageReady?.(game.selectedStageId) === false) return null;
      return { budget: 10, gap: 6 };
    }
    _wakeArt() {
      this._townState?.wake?.();
      this._campusState?.wake?.();
    }
    _campusArt() {
      const campus = PGS.ExploreCampus;
      if (!campus || !PGS.ExploreArt || !PGS.SpriteBake || !this.ctx) return null;
      const state = campus.load({
        mapW: MAP_W, mapH: MAP_H, buildings: CAMPUS_BUILDINGS, walls: CAMPUS_WALLS, gate: GATE_GAP,
        track: CAMPUS_TRACK, flag: CAMPUS_FLAG, trees: CAMPUS_TREES,
      }, () => this._artPace('campus'));
      this._campusState = state;
      return state.ready && !state.failed ? state : null;
    }

    // 社區地圖的立體畫面（explore-town.js），規則同校園
    _townArt() {
      const town = PGS.ExploreTown;
      if (!town || !PGS.ExploreArt || !PGS.SpriteBake || !this.ctx) return null;
      if (!this._townState) {
        const data = PGS.BeisheweiMapData;
        if (!data || !this.treeSpots || !this.buildingColliders) return null;
        const kindOf = new Map((data.buildings || []).map((b) => [b.p, b.k]));
        const gate = LOCATIONS.find((loc) => loc.id === 'beiyuan_gate');
        this._townState = town.load({
          mapW: MAP_W, mapH: MAP_H, data, trees: this.treeSpots, gate: gate && { x: gate.x, y: gate.y },
          buildings: this.buildingColliders.map((c) => ({ ...c, kind: kindOf.get(c.p) })),
        }, () => this._artPace('community'), () => this._campusArt());
      }
      return this._townState.ready && !this._townState.failed ? this._townState : null;
    }

    _townActors() {
      const view = PGS.SpriteView;
      const t = this.animTime;
      this._npcFacing = this._npcFacing || new Map();
      return {
        hero: this._heroActor(),
        people: (this.npcs || []).map((n, i) => {
          const last = this._npcFacing.get(n) || { x: n.x, y: n.y, dir: 2 };
          const dx = n.x - last.x, dy = n.y - last.y;
          if (Math.hypot(dx, dy) > 0.01) last.dir = view.dir8(dx * 1000, dy * 1000, last.dir);
          last.x = n.x;
          last.y = n.y;
          this._npcFacing.set(n, last);
          return { x: n.x, y: n.y, dir: last.dir, frame: view.walkFrame(true, t * 6 + i * 2) };
        }),
        egrets: (this.egrets || []).map((e) => ({
          x: e.x, y: e.y, dir: e.dir >= 0 ? 0 : 4,
          frame: e.wait > 0 ? (Math.sin(t * 7 + Math.round(e.x)) > 0.2 ? 3 : 0) : 1 + (Math.floor(t * 5) & 1),
        })),
        flyer: this.flyer && { x: this.flyer.x, y: this.flyer.y + Math.sin(this.flyer.phase * 0.5) * 2 + 6, frame: Math.floor(this.flyer.phase) & 1 },
        water: Math.floor(t / 0.5) & 1,
      };
    }

    // 地圖之上、角色之下：飛鳥的影子、路牌、校園範圍
    _drawTownUnder(ctx, k, ox, oy) {
      ctx.setTransform(k, 0, 0, k, -ox, -oy);
      const f = this.flyer;
      if (f) {
        ctx.fillStyle = 'rgba(18,14,28,0.28)';
        ctx.fillRect(Math.round(f.x) - 3, Math.round(f.y) + 14, 8, 2);
      }
      this._paintRoadLabels(ctx);
      this.drawCampusZone(ctx, 1 / Math.sqrt(this.cam.zoom));
    }

    // 立體畫面用螢幕的實際點數畫（文字更清楚）；其他情況維持原本的 480×350。回傳地圖一個單位是幾點
    _fitCanvas(sharp) {
      const canvas = this.els.canvas;
      let w = MAP_W;
      if (sharp && canvas.clientWidth > 0) w = Math.round(canvas.clientWidth * (window.devicePixelRatio || 1));
      const h = Math.round((w * MAP_H) / MAP_W);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      return w / MAP_W;
    }

    // 立體畫面的主角：朝向看最近移動的方向，停下維持原方向
    _heroActor() {
      const view = PGS.SpriteView;
      const p = this.player;
      const last = this._artLast;
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 20) {
        this._artDir = { up: 6, down: 2, left: 4, right: 0 }[p.dir];
      } else if (Math.hypot(p.x - last.x, p.y - last.y) > 0.01) {
        this._artDir = view.dir8((p.x - last.x) * 1000, (p.y - last.y) * 1000, this._artDir);
      }
      this._artLast = { x: p.x, y: p.y };
      const still = this._still();
      return {
        x: p.x, y: p.y, dir: this._artDir, frame: view.walkFrame(p.walkTimer > 0, p.walkTimer * 0.8),
        lift: still ? 0 : Math.round(Math.abs(Math.sin(this.animTime * 3)) * 4),
      };
    }

    _campusActors() {
      const view = PGS.SpriteView;
      const t = this.animTime;
      return {
        hero: this._heroActor(),
        kids: [0, 1, 2].map((i) => {
          const a = this._campusKid(i, t);
          const b = this._campusKid(i, t + 0.02);
          return { x: a.x, y: a.y, dir: view.dir8((b.x - a.x) * 1000, (b.y - a.y) * 1000, null), frame: view.walkFrame(true, t * 7 + i) };
        }),
        wave: Math.round(Math.sin(t * 5)),
      };
    }

    // 校園層的小動畫：操場跑步的同學、旗桿上飄動的旗
    drawCampusLife(ctx) {
      const t = this.animTime;
      const shirts = ['#e05a4a', '#4a8ae0', '#e0b84a'];
      shirts.forEach((shirt, i) => {
        const at = this._campusKid(i, t);
        const x = Math.round(at.x);
        const y = Math.round(at.y);
        const step = Math.floor(t * 8 + i) & 1;
        ctx.fillStyle = 'rgba(18,14,28,0.35)';
        ctx.fillRect(x - 3, y + 1, 7, 2);
        ctx.fillStyle = '#2b3a58';
        ctx.fillRect(x - 2, y - 2, 2, 3 + step);
        ctx.fillRect(x + 1, y - 2, 2, 4 - step);
        ctx.fillStyle = shirt;
        ctx.fillRect(x - 2, y - 7, 5, 5);
        ctx.fillStyle = '#ffd5a8';
        ctx.fillRect(x - 2, y - 10, 5, 3);
        ctx.fillStyle = '#3a2a24';
        ctx.fillRect(x - 2, y - 11, 5, 2);
      });
      const wave = Math.round(Math.sin(t * 5));
      ctx.fillStyle = '#e8483c';
      ctx.fillRect(CAMPUS_FLAG.x + 2, CAMPUS_FLAG.y, 8, 5);
      ctx.fillRect(CAMPUS_FLAG.x + 10, CAMPUS_FLAG.y + 1 + wave, 3, 3);
    }

    // 社區地圖上的北園國小：高亮校園範圍（淡黃底＋流動虛線框）
    drawCampusZone(ctx, invScale) {
      const z = CAMPUS_ZONE;
      const near = this.nearbyLoc?.portal === 'campus';
      ctx.fillStyle = near ? 'rgba(255,228,94,0.26)' : 'rgba(255,228,94,0.14)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = '#ffe45e';
      ctx.lineWidth = 1.5 * invScale;
      if (ctx.setLineDash) {
        ctx.setLineDash([4 * invScale, 3 * invScale]);
        ctx.lineDashOffset = -this.animTime * 6;
      }
      ctx.strokeRect(z.x, z.y, z.w, z.h);
      if (ctx.setLineDash) ctx.setLineDash([]);
    }

    // ===== 據點標記：會上下跳動的像素圖示＋名稱牌（含避讓）＋通關星星 =====
    _getMarkerIcon(loc) {
      this._markerIcons = this._markerIcons || {};
      const key = loc.atlasIcon || loc.id;
      if (this._markerIcons[key]) return this._markerIcons[key];
      const src = this.createAtlasIcon(loc.atlasIcon || 'gate', true);
      const c = document.createElement('canvas');
      c.width = 18;
      c.height = 18;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const sctx = src.getContext('2d');
      const sd = sctx.getImageData(0, 0, 16, 16).data;
      const solid = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && sd[(y * 16 + x) * 4 + 3] > 20;
      ctx.fillStyle = '#18122a';
      for (let y = -1; y <= 16; y++) {
        for (let x = -1; x <= 16; x++) {
          if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) ctx.fillRect(x + 1, y + 1, 1, 1);
        }
      }
      ctx.drawImage(src, 1, 1);
      this._markerIcons[key] = c;
      return c;
    }

    _drawStar(ctx, cx, cy, size) {
      const rows = ['..X..', '.XXX.', 'XXXXX', '.XXX.', 'X...X'];
      const px = size / 5;
      for (let r = 0; r < 5; r++) {
        for (let k = 0; k < 5; k++) {
          if (rows[r][k] !== 'X') continue;
          ctx.fillStyle = '#18122a';
          ctx.fillRect(cx - size / 2 + k * px - px * 0.35, cy - size / 2 + r * px - px * 0.35, px * 1.7, px * 1.7);
        }
      }
      for (let r = 0; r < 5; r++) {
        for (let k = 0; k < 5; k++) {
          if (rows[r][k] !== 'X') continue;
          ctx.fillStyle = r < 2 ? '#fff2a0' : '#ffd23c';
          ctx.fillRect(cx - size / 2 + k * px, cy - size / 2 + r * px, px + 0.2, px + 0.2);
        }
      }
    }

    drawLocationMarkers(ctx, invScale) {
      const t = this.animTime;
      const pulse = Math.sin(t * 4) * 2;
      // F9：只畫「這一層」看得到的據點，再加上進出校園的入口；位置依層取社區座標或校園座標
      const layer = this.layer;
      const target = this.moveTarget;
      const items = this.getInteractables().map((loc, i) => {
        const pos = posOf(loc, layer);
        const done = loc.rewards.length > 0 && loc.rewards.every((r) => this.isRewardUnlocked(r));
        const isNear = this.nearbyLoc?.id === loc.id;
        const isTarget = !!target && target.x === pos.x && target.y === pos.y;
        const landmark = !!loc.portal || ['beiyuan_gate', 'baoan_temple', 'zhenbei_temple'].includes(loc.id);
        const size = markerSize(loc) * invScale;
        return {
          loc,
          i,
          pos,
          done,
          isNear,
          landmark,
          focus: isNear || isTarget,
          size,
          bounce: Math.abs(Math.sin(t * 3 + i * 0.9)) * 3 * invScale * (isNear ? 1.6 : 1),
          // 以不含跳動的位置計算版面，避免名稱牌跟著抖動
          rect: markerRect(pos.x, pos.y, markerSize(loc), invScale),
        };
      });

      // 先畫圖示（y 小的先畫，下方的壓在上方的前面）
      for (const it of items.slice().sort((a, c) => a.pos.y - c.pos.y)) {
        const { loc, size, bounce, pos } = it;
        ctx.fillStyle = 'rgba(18,14,28,0.4)';
        ctx.fillRect(pos.x - 5 * invScale, pos.y - 1.5 * invScale, 10 * invScale, 3 * invScale);
        ctx.fillStyle = loc.color;
        ctx.fillRect(pos.x - 4 * invScale, pos.y - 1 * invScale, 8 * invScale, 2 * invScale);
        if (it.focus || loc.portal) {
          ctx.strokeStyle = loc.portal ? loc.color : '#ffffff';
          ctx.lineWidth = 1.2 * invScale;
          ctx.beginPath();
          ctx.ellipse(pos.x, pos.y, (9 + pulse * 0.4) * invScale, (4.5 + pulse * 0.2) * invScale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        const icon = this._getMarkerIcon(loc);
        const full = size + 2 * invScale;
        ctx.drawImage(icon, pos.x - full / 2, pos.y - 3 * invScale - full - bounce + invScale, full, full);
        if (it.done) {
          this._drawStar(ctx, pos.x + size / 2 + 1 * invScale, pos.y - 3 * invScale - size - bounce, 7 * invScale);
        }
      }

      // 再畫名稱牌：縮小時只顯示附近／選取／地標，放大後才顯示全部（校園層據點少，一律顯示）；重疊就換位置或略過
      const fontPx = Math.max(7, Math.round(9 * invScale));
      ctx.font = `bold ${fontPx}px sans-serif`;
      const showAll = this.cam.zoom >= 1.7 || layer === 'campus';
      const placed = items.map((it) => it.rect).concat(this.roadLabelRects || []);
      const overlaps = (r) => placed.some((p) => r.x < p.x + p.w && r.x + r.w > p.x && r.y < p.y + p.h && r.y + r.h > p.y);
      const rank = (it) => (it.focus ? 0 : it.landmark ? 1 : 2);
      const order = items.slice().sort((a, c) => rank(a) - rank(c) || a.i - c.i);
      for (const it of order) {
        if (!(it.focus || it.landmark || showAll)) continue;
        const { loc, pos } = it;
        const label = it.done ? `★ ${loc.name}` : loc.name;
        const w = ctx.measureText(label).width + 6 * invScale;
        const h = fontPx + 4 * invScale;
        const pad = 2 * invScale;
        const r = it.rect;
        const candidates = [
          { x: pos.x - w / 2, y: r.y - h - pad },
          { x: pos.x - w / 2, y: pos.y + 3 * invScale },
          { x: r.x + r.w + pad, y: r.y + (r.h - h) / 2 },
          { x: r.x - w - pad, y: r.y + (r.h - h) / 2 },
          // 四個基本位置都被擋住時（例如旁邊有路牌），再往更上方、更下方找
          { x: pos.x - w / 2, y: r.y - 2 * h - 2 * pad },
          { x: pos.x - w / 2, y: pos.y + 3 * invScale + h + pad },
        ].map((c) => ({ x: c.x, y: c.y, w, h }));
        let pick = candidates.find((c) => !overlaps(c));
        if (!pick) {
          if (!it.focus) continue;
          pick = candidates[0];
        }
        placed.push(pick);
        ctx.fillStyle = 'rgba(24,18,42,0.92)';
        ctx.fillRect(pick.x, pick.y, w, h);
        ctx.fillStyle = it.done ? '#4ce0c0' : loc.color;
        ctx.fillRect(pick.x, pick.y, w, invScale);
        ctx.fillRect(pick.x, pick.y + h - invScale, w, invScale);
        ctx.fillStyle = it.focus ? '#ffffff' : it.done ? '#9cf0dc' : '#ffe8b4';
        ctx.fillText(label, pick.x + 3 * invScale, pick.y + h - 3.2 * invScale);
      }
    }

    screenToWorld(sx, sy) {
      return {
        x: this.cam.x + (sx - MAP_W / 2) / this.cam.zoom,
        y: this.cam.y + (sy - MAP_H / 2) / this.cam.zoom,
      };
    }

    clampCamera() {
      const halfW = (MAP_W / 2) / this.cam.zoom;
      const halfH = (MAP_H / 2) / this.cam.zoom;
      if (halfW >= MAP_W / 2) {
        this.cam.x = MAP_W / 2;
      } else {
        this.cam.x = Math.max(halfW, Math.min(MAP_W - halfW, this.cam.x));
      }
      if (halfH >= MAP_H / 2) {
        this.cam.y = MAP_H / 2;
      } else {
        this.cam.y = Math.max(halfH, Math.min(MAP_H - halfH, this.cam.y));
      }
    }

    // ＋／－按鈕：主角放在畫面中間（到地圖邊緣照邊界限制），之後鏡頭繼續跟著
    zoomOnHero(nextZoom) {
      this.cam.zoom = Math.max(this.cam.minZoom, Math.min(this.cam.maxZoom, nextZoom));
      this.cam.x = this.player.x;
      this.cam.y = this.player.y;
      this.cam.followPlayer = true;
      this.clampCamera();
    }

    zoomAt(nextZoom, sx, sy) {
      const clamped = Math.max(this.cam.minZoom, Math.min(this.cam.maxZoom, nextZoom));
      const worldBefore = this.screenToWorld(sx, sy);
      this.cam.zoom = clamped;
      this.cam.x = worldBefore.x - (sx - MAP_W / 2) / this.cam.zoom;
      this.cam.y = worldBefore.y - (sy - MAP_H / 2) / this.cam.zoom;
      this.cam.followPlayer = false;
      this.clampCamera();
    }

    renderMap() {
      const ctx = this.ctx;
      if (!ctx) return;

      if (this.cam.followPlayer && this.cam.zoom > 1) {
        this.cam.x += (this.player.x - this.cam.x) * 0.14;
        this.cam.y += (this.player.y - this.cam.y) * 0.14;
        this.clampCamera();
      }

      const inCampus = this.layer === 'campus';
      let art = inCampus ? this._campusArt() : this._townArt();
      // 社區整批準備好，接著在背景準備校園
      if (!inCampus && this._townState && (this._townState.done || this._townState.failed)) this._campusArt();
      // 剛才畫的是舊平面圖、現在換立體圖：留一份舊畫面做短暫淡入（減少動態時直接換）
      if (art && this._flatShown === this.layer && !this._still()) this._keepFrame();
      // 立體圖還沒好：藍色角色圖可以用就畫它（畫布照裝置解析度，換圖時大小不變）
      let hero = art ? null : this._flatHero(inCampus);
      let scale = this._fitCanvas(!!(art || hero));
      let cam = this.cam;
      let drawn = null;
      if (art) {
        try {
          const { width, height } = this.els.canvas;
          drawn = inCampus
            ? PGS.ExploreCampus.draw(ctx, width, height, this.cam, this._campusActors(), CAMPUS_FLAG)
            : PGS.ExploreTown.draw(ctx, width, height, this.cam, this._townActors(), (c, k, ox, oy) => this._drawTownUnder(c, k, ox, oy));
          cam = { x: drawn.x, y: drawn.y, zoom: this.cam.zoom };
        } catch (error) {
          console.warn('探索地圖的立體畫面畫失敗，改用舊畫法', error);
          art.failed = true;
          art = null;
          hero = this._flatHero(inCampus);
          scale = this._fitCanvas(!!hero);
        }
      }
      this._flatShown = art ? null : this.layer;
      if (!art) ctx.clearRect(0, 0, this.els.canvas.width, this.els.canvas.height);
      ctx.save();
      if (art || hero) ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.translate(MAP_W / 2, MAP_H / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      // 地面兩幀（稻浪、水流）每 0.5 秒切換，其上疊道路／建築／樹木的預繪層
      if (art) {
        // 立體地圖和同學上面已經畫好，這裡接著畫標記和文字，最後疊主角
      } else if (inCampus) {
        // 校園層：整張校園地圖是程式繪製、預先畫在離屏畫布
        if (this.campusCanvas) {
          ctx.drawImage(this.campusCanvas, 0, 0);
        } else {
          ctx.fillStyle = '#5d9244';
          ctx.fillRect(0, 0, MAP_W, MAP_H);
        }
      } else {
        const frame = this.groundFrames ? this.groundFrames[Math.floor(this.animTime / 0.5) & 1] : null;
        if (frame) {
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.fillStyle = '#5d9244';
          ctx.fillRect(0, 0, MAP_W, MAP_H);
        }
        if (this.baseMapCanvas) ctx.drawImage(this.baseMapCanvas, 0, 0);
      }

      const invScale = 1 / Math.sqrt(this.cam.zoom);
      const pulse = Math.sin(this.animTime * 4) * 2;

      // 9. 裝飾小生物與據點標記（社區層：校園範圍高亮＋小生物；校園層：操場跑步的同學）
      if (inCampus) {
        if (!art) this.drawCampusLife(ctx);
      } else if (!art) {
        this.drawCampusZone(ctx, invScale);
        this.drawAmbient(ctx);
      }
      this.drawLocationMarkers(ctx, invScale);

      // 10. 點擊移動目標點
      if (this.moveTarget) {
        ctx.strokeStyle = '#4ce0c0';
        ctx.lineWidth = 1.5 * invScale;
        ctx.beginPath();
        ctx.arc(this.moveTarget.x, this.moveTarget.y, (5 + pulse * 0.5) * invScale, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 11. 主角像素小人（立體畫面用精靈圖，同樣疊在最上面）
      if (drawn) {
        ctx.restore();
        drawn.hero();
        this._drawFade();
        return;
      }
      if (hero) {
        this._drawFlatHero(hero);
        ctx.restore();
        return;
      }
      // 角色圖做不出來（瀏覽器不支援）才用這個簡單小人
      const px = Math.round(this.player.x);
      const py = Math.round(this.player.y);
      const bob = Math.sin(this.player.walkTimer) * 1.5;
      // 影子
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(px - 5, py + 4, 10, 4);
      // 身體（藍衣小學生/倖存者）
      ctx.fillStyle = '#47a3ff';
      ctx.fillRect(px - 4, py - 4 + bob, 8, 8);
      // 頭
      ctx.fillStyle = '#ffd5a8';
      ctx.fillRect(px - 4, py - 10 + bob, 8, 6);
      // 黃色小學生帽
      ctx.fillStyle = '#ffe45e';
      ctx.fillRect(px - 5, py - 12 + bob, 10, 3);
      // 眼睛
      ctx.fillStyle = '#18122a';
      if (this.player.dir === 'left') {
        ctx.fillRect(px - 3, py - 8 + bob, 2, 2);
      } else if (this.player.dir === 'right') {
        ctx.fillRect(px + 1, py - 8 + bob, 2, 2);
      } else {
        ctx.fillRect(px - 2, py - 8 + bob, 1.5, 2);
        ctx.fillRect(px + 1, py - 8 + bob, 1.5, 2);
      }

      ctx.restore();
    }
  }

  CommunityExplore.LOCATIONS = LOCATIONS;
  // F9：分區顯示用的資料與小工具（測試共用）
  CommunityExplore.CAMPUS = CAMPUS;
  CommunityExplore.CAMPUS_BUILDINGS = CAMPUS_BUILDINGS;
  CommunityExplore.PORTALS = PORTALS;
  CommunityExplore.CAMPUS_ZONE = CAMPUS_ZONE;
  CommunityExplore.CAMPUS_TRACK = CAMPUS_TRACK;
  CommunityExplore.isCampusLoc = isCampusLoc;
  CommunityExplore.posOf = posOf;
  CommunityExplore.markerSize = markerSize;
  CommunityExplore.markerRect = markerRect;
  PGS.CommunityExplore = CommunityExplore;
})(window);
