// ============================================================================
// js/courseData.js — E14 京葉道路（下り線：東京都江戸川区 篠崎IC ➔ 千葉県千葉市中央区 蘇我IC）
// 実在のIC番号・JCT・PA・市区町村境界・接続路線を完全反映
// ============================================================================
(function (global) {
  'use strict';

  const Keiyo = (global.KeiyoGame = global.KeiyoGame || {});

  const ROUTE_LENGTH = 14000; // 14.0 km 実在全線（篠崎IC -> 蘇我IC）凝縮ドライブコース
  const SAMPLE_STEP = 2.0;
  const START_PAD = -240;
  const END_PAD = 14600;

  // 実在する京葉道路（E14 下り線）全IC・JCT・PA・ランドマーク
  const LANDMARKS = [
    {
      id: 'shinozaki',
      s: 0,
      name: '篠崎IC (1)',
      en: 'Shinozaki',
      city: '東京都 江戸川区 篠崎町',
      exitNo: '1',
      type: 'ic',
      limit: 60,
      zone: 'urban',
      desc: '首都高7号小松川線接続・国道14号 — 京葉道路 下りスタート'
    },
    {
      id: 'edogawa',
      s: 1150,
      name: '江戸川大橋',
      en: 'Edogawa Bridge',
      city: '東京都江戸川区 ➔ 千葉県市川市',
      type: 'bridge',
      limit: 60,
      zone: 'bridge',
      desc: '都県境 江戸川を渡り千葉県市川市へ（左遠景：東京スカイツリー）'
    },
    {
      id: 'keiyo_jct',
      s: 1900,
      name: '京葉JCT (1-1)',
      en: 'Keiyo JCT',
      city: '千葉県 市川市 稲荷木',
      exitNo: '1-1',
      type: 'jct',
      limit: 60,
      zone: 'urban',
      desc: 'C3 東京外環自動車道（三郷・高谷JCT方面）分岐'
    },
    {
      id: 'keiyo_ichikawa',
      s: 2550,
      name: '京葉市川IC (2)',
      en: 'Keiyo-Ichikawa',
      city: '千葉県 市川市 田尻・鬼高',
      exitNo: '2',
      type: 'ic',
      limit: 60,
      zone: 'urban',
      desc: '市川市街・本八幡・行徳方面'
    },
    {
      id: 'keiyo_ichikawa_pa',
      s: 3350,
      name: '京葉市川PA（鬼高）',
      en: 'Keiyo-Ichikawa PA',
      city: '千葉県 市川市 鬼高',
      type: 'pa',
      limit: 60,
      zone: 'urban',
      desc: '下り線パーキングエリア（旧・鬼高PAエリア）'
    },
    {
      id: 'baraki',
      s: 4150,
      name: '原木IC (3)',
      en: 'Baraki',
      city: '千葉県 市川市 原木・船橋市 西船',
      exitNo: '3',
      type: 'ic',
      limit: 60,
      zone: 'industrial',
      desc: '西船橋・中山競馬場・湾岸物流エリア'
    },
    {
      id: 'funabashi_toll',
      s: 5100,
      name: '船橋本線料金所',
      en: 'Funabashi Toll Gate',
      city: '千葉県 船橋市 印内',
      type: 'toll',
      limit: 60,
      zone: 'toll',
      desc: 'NEXCO東日本 船橋料金所 — ETCレーン減速通過推奨'
    },
    {
      id: 'funabashi',
      s: 6050,
      name: '船橋IC (4)',
      en: 'Funabashi',
      city: '千葉県 船橋市 海神',
      exitNo: '4',
      type: 'ic',
      limit: 80,
      zone: 'suburban',
      desc: '国道14号 千葉街道・船橋市街方面 — これより制限80km/h'
    },
    {
      id: 'hanawa',
      s: 6950,
      name: '花輪IC (5)',
      en: 'Hanawa',
      city: '千葉県 船橋市 宮本・習志野市 谷津',
      exitNo: '5',
      type: 'ic',
      limit: 80,
      zone: 'suburban',
      desc: '津田沼・ららぽーとTOKYO-BAY・国道296号方面'
    },
    {
      id: 'makuhari_ic',
      s: 7950,
      name: '幕張IC (6)',
      en: 'Makuhari',
      city: '千葉県 千葉市 花見川区 幕張町',
      exitNo: '6',
      type: 'ic',
      limit: 80,
      zone: 'makuhari',
      desc: '国道14号・幕張本郷・海浜幕張・幕張メッセ方面'
    },
    {
      id: 'makuhari_pa',
      s: 8750,
      name: '幕張PA（Pasar幕張）',
      en: 'Pasar Makuhari PA',
      city: '千葉県 千葉市 花見川区 幕張町',
      type: 'pa',
      limit: 80,
      zone: 'makuhari',
      desc: 'Pasar幕張 — 右手遠方に幕張新都心高層ビル群'
    },
    {
      id: 'takeishi',
      s: 9650,
      name: '武石IC (7)',
      en: 'Takeishi',
      city: '千葉県 千葉市 花見川区 武石町',
      exitNo: '7',
      type: 'ic',
      limit: 80,
      zone: 'chiba_green',
      desc: '新検見川・八千代・実籾方面'
    },
    {
      id: 'anagawa',
      s: 10650,
      name: '穴川IC (8)',
      en: 'Anagawa',
      city: '千葉県 千葉市 稲毛区 園生町・穴川',
      exitNo: '8',
      type: 'ic',
      limit: 80,
      zone: 'chiba_city',
      desc: '国道16号・稲毛・スポーツセンター（千葉都市モノレール交差）'
    },
    {
      id: 'kaizuka',
      s: 11600,
      name: '貝塚IC (9)',
      en: 'Kaizuka',
      city: '千葉県 千葉市 若葉区 貝塚町',
      exitNo: '9',
      type: 'ic',
      limit: 80,
      zone: 'chiba_green',
      desc: '国道51号・千葉市街・都賀・四街道方面'
    },
    {
      id: 'chiba_higashi_jct',
      s: 12350,
      name: '千葉東JCT (10)',
      en: 'Chiba-Higashi JCT',
      city: '千葉県 千葉市 中央区 仁戸名町',
      exitNo: '10',
      type: 'jct',
      limit: 80,
      zone: 'chiba_green',
      desc: 'E82 千葉東金道路（東金・九十九里・成田方面）分岐'
    },
    {
      id: 'matsugaoka',
      s: 13100,
      name: '松ヶ丘IC (11)',
      en: 'Matsugaoka',
      city: '千葉県 千葉市 中央区 松ヶ丘町',
      exitNo: '11',
      type: 'ic',
      limit: 80,
      zone: 'chiba_green',
      desc: '大網街道・千葉大学病院・仁戸名方面'
    },
    {
      id: 'soga',
      s: 14000,
      name: '蘇我IC (12)',
      en: 'Soga',
      city: '千葉県 千葉市 中央区 蘇我・浜野',
      exitNo: '12',
      type: 'goal',
      limit: 80,
      zone: 'chiba_green',
      desc: '京葉道路 終点ゴール — E14 館山自動車道（市原・木更津方面）接続'
    }
  ];

  // 市区町村カントリーサイン（境界標識）
  const CITY_SIGNS = [
    { s: 1470, pref: '千葉県', city: '市川市', sub: 'Ichikawa City' },
    { s: 4450, pref: '千葉県', city: '船橋市', sub: 'Funabashi City' },
    { s: 7180, pref: '千葉県', city: '習志野市', sub: 'Narashino City' },
    { s: 7680, pref: '千葉市', city: '花見川区', sub: 'Hanamigawa Ward' },
    { s: 10180, pref: '千葉市', city: '稲毛区', sub: 'Inage Ward' },
    { s: 11260, pref: '千葉市', city: '若葉区', sub: 'Wakaba Ward' },
    { s: 12580, pref: '千葉市', city: '中央区', sub: 'Chuo Ward' }
  ];

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function bump(s, center, halfWidth) {
    const d = Math.abs(s - center) / halfWidth;
    if (d >= 1) return 0;
    const t = 1 - d * d;
    return t * t;
  }

  // 船橋本線料金所 (s = 5100m) 拡幅係数 [0..1]
  function getTollExpand(s) {
    if (s < 4880 || s > 5320) return 0;
    const rampIn = smoothstep(4880, 5030, s);
    const rampOut = 1 - smoothstep(5170, 5320, s);
    return rampIn * rampOut;
  }

  // PA左側ランプ拡幅係数（京葉市川PA: 3350m, 幕張PA: 8750m）
  function getPAExpand(s) {
    const ichikawaPA = (s > 3150 && s < 3550)
      ? smoothstep(3150, 3270, s) * (1 - smoothstep(3430, 3550, s))
      : 0;
    const makuhariPA = (s > 8550 && s < 8970)
      ? smoothstep(8550, 8670, s) * (1 - smoothstep(8840, 8970, s))
      : 0;
    return Math.max(ichikawaPA, makuhariPA);
  }

  // 水平曲率 kappa(s)
  function getCurvature(s) {
    let k = 0;
    k += 0.00052 * bump(s, 460, 340);       // 篠崎IC合流〜緩やかな右
    k -= 0.00080 * bump(s, 1850, 420);      // 江戸川大橋通過後〜京葉JCT左
    k += 0.00068 * bump(s, 2900, 480);      // 京葉市川IC〜京葉市川PA右
    k += 0.00105 * bump(s, 3850, 380);      // 原木IC手前 右
    k -= 0.00110 * bump(s, 4480, 380);      // 原木IC〜船橋料金所前 S字左
    // 船橋本線料金所 (4850..5350) は直線
    k -= 0.00078 * bump(s, 5800, 440);      // 船橋IC手前 左
    k += 0.00112 * bump(s, 6750, 520);      // 花輪IC 大きく右カーブ
    k -= 0.00062 * bump(s, 7900, 620);      // 幕張IC〜幕張PA 緩やかな左
    k += 0.00122 * bump(s, 9400, 450);      // 武石IC 右
    k -= 0.00115 * bump(s, 10100, 440);     // 武石〜穴川 S字左
    k += 0.00095 * bump(s, 11100, 480);     // 穴川〜貝塚 右
    k -= 0.00100 * bump(s, 12150, 460);     // 千葉東JCT 左
    k += 0.00085 * bump(s, 13200, 450);     // 松ヶ丘〜蘇我 緩やかな右

    const tollMask = 1 - smoothstep(4750, 4900, s) * (1 - smoothstep(5300, 5450, s));
    const bridgeMask = 1 - smoothstep(780, 910, s) * (1 - smoothstep(1400, 1540, s));
    return k * tollMask * bridgeMask;
  }

  // 標高プロファイル y(s)
  function getElevation(s) {
    let y = 7.5;
    y += 7.8 * bump(s, 1150, 520);          // 江戸川大橋アーチ上昇
    y -= 2.2 * bump(s, 3300, 500);          // 京葉市川PA付近
    y += 4.2 * bump(s, 4250, 480);          // 原木IC高架
    const tollLevel = smoothstep(4850, 5000, s) * (1 - smoothstep(5220, 5380, s));
    y += 5.5 * bump(s, 6350, 580);          // 船橋〜花輪 丘陵
    y -= 2.5 * bump(s, 7450, 520);          // 習志野・幕張低地
    y += 3.8 * bump(s, 8650, 650);          // 幕張台地
    y += 8.6 * bump(s, 9950, 620);          // 武石〜穴川 千葉台地アップダウン
    y -= 3.8 * bump(s, 10700, 480);         // 穴川IC 掘割・モノレール下
    y += 7.5 * bump(s, 11900, 640);         // 貝塚〜千葉東JCT 丘陵
    y -= 2.5 * bump(s, 13350, 560);         // 松ヶ丘〜蘇我 臨海方面へ下り

    return y * (1 - tollLevel) + 6.5 * tollLevel;
  }

  // スプラインルックアップテーブル生成
  const numSamples = Math.floor((END_PAD - START_PAD) / SAMPLE_STEP) + 1;
  const posX = new Float64Array(numSamples);
  const posY = new Float64Array(numSamples);
  const posZ = new Float64Array(numSamples);
  const headings = new Float64Array(numSamples);
  const pitches = new Float64Array(numSamples);
  const curvatures = new Float64Array(numSamples);

  (function buildSpline() {
    const zeroIdx = Math.round((0 - START_PAD) / SAMPLE_STEP);

    posX[zeroIdx] = 0;
    posY[zeroIdx] = getElevation(0);
    posZ[zeroIdx] = 0;
    headings[zeroIdx] = 0;
    curvatures[zeroIdx] = getCurvature(0);

    for (let i = zeroIdx + 1; i < numSamples; i++) {
      const sPrev = START_PAD + (i - 1) * SAMPLE_STEP;
      const sCurr = START_PAD + i * SAMPLE_STEP;
      const kMid = getCurvature((sPrev + sCurr) * 0.5);
      const hMid = headings[i - 1] + kMid * SAMPLE_STEP * 0.5;
      headings[i] = headings[i - 1] + kMid * SAMPLE_STEP;
      curvatures[i] = getCurvature(sCurr);

      posX[i] = posX[i - 1] + Math.sin(hMid) * SAMPLE_STEP;
      posZ[i] = posZ[i - 1] - Math.cos(hMid) * SAMPLE_STEP;
      posY[i] = getElevation(sCurr);
    }

    for (let i = zeroIdx - 1; i >= 0; i--) {
      const sNext = START_PAD + (i + 1) * SAMPLE_STEP;
      const sCurr = START_PAD + i * SAMPLE_STEP;
      const kMid = getCurvature((sNext + sCurr) * 0.5);
      const hMid = headings[i + 1] - kMid * SAMPLE_STEP * 0.5;
      headings[i] = headings[i + 1] - kMid * SAMPLE_STEP;
      curvatures[i] = getCurvature(sCurr);

      posX[i] = posX[i + 1] - Math.sin(hMid) * SAMPLE_STEP;
      posZ[i] = posZ[i + 1] + Math.cos(hMid) * SAMPLE_STEP;
      posY[i] = getElevation(sCurr);
    }

    for (let i = 0; i < numSamples; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(numSamples - 1, i + 1);
      const ds = (i1 - i0) * SAMPLE_STEP;
      const dy = posY[i1] - posY[i0];
      pitches[i] = Math.atan2(dy, ds);
    }
  })();

  function getRoadFrame(s, out) {
    const clampedS = Math.max(START_PAD, Math.min(END_PAD - 0.01, s));
    const fIdx = (clampedS - START_PAD) / SAMPLE_STEP;
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(numSamples - 1, i0 + 1);
    const t = fIdx - i0;

    const x = posX[i0] + (posX[i1] - posX[i0]) * t;
    const y = posY[i0] + (posY[i1] - posY[i0]) * t;
    const z = posZ[i0] + (posZ[i1] - posZ[i0]) * t;
    const heading = headings[i0] + (headings[i1] - headings[i0]) * t;
    const pitch = pitches[i0] + (pitches[i1] - pitches[i0]) * t;
    const curvature = curvatures[i0] + (curvatures[i1] - curvatures[i0]) * t;

    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const res = out || {};
    res.x = x;
    res.y = y;
    res.z = z;
    res.heading = heading;
    res.pitch = pitch;
    res.curvature = curvature;
    res.tx = sinH * cosP;
    res.ty = sinP;
    res.tz = -cosH * cosP;
    res.rx = cosH;
    res.ry = 0;
    res.rz = sinH;
    res.ux = -sinH * sinP;
    res.uy = cosP;
    res.uz = cosH * sinP;
    return res;
  }

  const _tmpFrame = {};
  function roadToWorld(s, lateral, vertical, outVec) {
    const f = getRoadFrame(s, _tmpFrame);
    const v = outVec || new THREE.Vector3();
    v.set(
      f.x + f.rx * lateral + f.ux * (vertical || 0),
      f.y + f.ry * lateral + f.uy * (vertical || 0),
      f.z + f.rz * lateral + f.uz * (vertical || 0)
    );
    return v;
  }

  function getRoadBounds(s) {
    const toll = getTollExpand(s);
    const pa = getPAExpand(s);
    const leftEdge = -7.0 - toll * 3.5 - pa * 4.5;
    const rightEdge = 6.0 + toll * 0.4;
    return { leftEdge, rightEdge, toll, pa };
  }

  function getSpeedLimit(s) {
    if (s >= 4900 && s <= 5180) return 40; // 船橋料金所 ETC減速推奨
    if (s < 6050) return 60;               // 篠崎〜船橋IC 60km/h区間
    return 80;                             // 船橋IC〜蘇我IC 80km/h区間
  }

  function getZone(s) {
    if (s >= 840 && s <= 1500) return 'bridge';
    if (s >= 4880 && s <= 5320) return 'toll';
    if (s < 3700) return 'urban';
    if (s < 4880) return 'industrial';
    if (s < 7650) return 'suburban';
    if (s < 9350) return 'makuhari';
    if (s < 10350) return 'chiba_green';
    if (s < 11100) return 'chiba_city';
    return 'chiba_green';
  }

  function getNavigationInfo(s) {
    let prev = LANDMARKS[0];
    let next = LANDMARKS[LANDMARKS.length - 1];
    for (let i = 0; i < LANDMARKS.length; i++) {
      if (LANDMARKS[i].s <= s) {
        prev = LANDMARKS[i];
      } else {
        next = LANDMARKS[i];
        break;
      }
    }
    return {
      prev,
      next,
      distToNext: Math.max(0, next.s - s),
      distRemaining: Math.max(0, ROUTE_LENGTH - s),
      speedLimit: getSpeedLimit(s)
    };
  }

  // 実在の地名・IC番号・路線番号を使った頭上案内標識（NEXCO東日本）
  const OVERHEAD_SIGNS = [
    { s: 180,   badge: 'E14', title: '京葉道路  下り', sub: 'KEIYO ROAD  東京都江戸川区 篠崎', next1: '京葉市川 2.4km', next2: '船橋 6km  千葉 14km', style: 'route' },
    { s: 790,   badge: 'E14', title: '江戸川大橋', sub: 'Edogawa Bridge  東京都 ➔ 千葉県市川市', next1: '京葉JCT(外環道) 1.1km', next2: '京葉市川IC 1.7km', style: 'bridge' },
    { s: 1620,  badge: '1-1', title: '京葉JCT  C3 外環道', sub: 'Keiyo JCT  三郷・高谷JCT方面', next1: '↙ 東京外環道', next2: '直進: 船橋・千葉 ↑', style: 'exit' },
    { s: 2220,  badge: '2',   title: '京葉市川  出口 300m', sub: 'Keiyo-Ichikawa  本八幡・市川市街', next1: '↙ 京葉市川', next2: '京葉市川PA 1.1km ↑', style: 'exit' },
    { s: 2950,  badge: 'PA',  title: '京葉市川PA（鬼高）400m', sub: 'Keiyo-Ichikawa PA  市川市鬼高', next1: 'P  トイレ  売店  休憩', next2: '次のPA 幕張 5.4km', style: 'pa' },
    { s: 3750,  badge: '3',   title: '原木  出口 400m', sub: 'Baraki Exit  西船橋・中山競馬場方面', next1: '↙ 原木・西船橋', next2: '船橋料金所 1.3km ↑', style: 'exit' },
    { s: 4620,  badge: 'ETC', title: '船橋本線料金所  500m', sub: 'Funabashi Toll Gate  船橋市印内', next1: '一般(左) | ETC専用(中央・右)', next2: 'ETC 減速通過!', style: 'toll' },
    { s: 5620,  badge: '4',   title: '船橋  出口 400m', sub: 'Funabashi Exit  国道14号 千葉街道', next1: '↙ 船橋・海神', next2: 'この先 制限80km/h ↑', style: 'exit' },
    { s: 6520,  badge: '5',   title: '花輪  出口 400m', sub: 'Hanawa Exit  津田沼・ららぽーと方面', next1: '↙ 花輪・国道296号', next2: '幕張・千葉 ↑', style: 'exit' },
    { s: 7520,  badge: '6',   title: '幕張  出口 400m', sub: 'Makuhari Exit  国道14号・海浜幕張・メッセ', next1: '↙ 幕張本郷・習志野', next2: 'Pasar幕張 1.2km ↑', style: 'exit' },
    { s: 8320,  badge: 'PA',  title: '幕張PA（Pasar幕張）400m', sub: 'Makuhari PA  千葉市花見川区幕張町', next1: 'P  フードコート  売店  EV', next2: '武石・千葉市街 ↑', style: 'pa' },
    { s: 9220,  badge: '7',   title: '武石  出口 400m', sub: 'Takeishi Exit  新検見川・八千代方面', next1: '↙ 武石・実籾', next2: '穴川・蘇我 ↑', style: 'exit' },
    { s: 10200, badge: '8',   title: '穴川  出口 400m', sub: 'Anagawa Exit  国道16号・稲毛・スポーツセンター', next1: '↙ 穴川・稲毛', next2: 'モノレール高架交差 ↑', style: 'exit' },
    { s: 11180, badge: '9',   title: '貝塚  出口 400m', sub: 'Kaizuka Exit  国道51号・千葉市街・都賀', next1: '↙ 貝塚・四街道', next2: '千葉東JCT 1.2km ↑', style: 'exit' },
    { s: 11960, badge: '10',  title: '千葉東JCT  E82 東金道', sub: 'Chiba-Higashi JCT  東金・九十九里・成田', next1: '↙ 千葉東金道路', next2: '松ヶ丘・蘇我・木更津 ↑', style: 'exit' },
    { s: 12720, badge: '11',  title: '松ヶ丘  出口 400m', sub: 'Matsugaoka Exit  大網街道・仁戸名方面', next1: '↙ 松ヶ丘・千葉大病院', next2: '蘇我IC 1.3km ↑', style: 'exit' },
    { s: 13520, badge: '12',  title: '蘇我  出口 500m', sub: 'Soga Exit  千葉市中央区蘇我・浜野', next1: 'まもなくゴール！', next2: 'E14 館山道・木更津 ↑', style: 'exit' },
    { s: 14000, badge: 'E14', title: '蘇我IC (12) 到着', sub: 'GOAL — KEIYO ROAD COMPLETE (千葉市中央区)', next1: 'E14 館山自動車道 接続', next2: '市原・木更津方面', style: 'goal' }
  ];

  // 道路情報板（電光掲示板）
  const LED_BOARDS = [
    { s: 520,   line1: 'E14 京葉道路 下り線', line2: '市川・船橋方面 順調 制限60km/h', color: '#ffae00' },
    { s: 2740,  line1: '京葉市川PA（鬼高）空有', line2: '原木付近 S字カーブ速度注意', color: '#44ff88' },
    { s: 4320,  line1: '船橋本線料金所 800m先', line2: 'ETCレーン 減速して進入', color: '#ff6644' },
    { s: 5960,  line1: '船橋IC 制限速度 80km/h', line2: '花輪・幕張・千葉市街 順調', color: '#44ff88' },
    { s: 8080,  line1: 'この先 Pasar幕張 空有', line2: '右手 幕張新都心・東京湾方面', color: '#44ff88' },
    { s: 10380, line1: '穴川IC 国道16号接続', line2: '千葉都市モノレール高架 起伏注意', color: '#ffae00' },
    { s: 12450, line1: '千葉東JCT通過 蘇我方面', line2: '館山道 木更津・市原方面 順調', color: '#44ff88' }
  ];

  Keiyo.CourseData = {
    ROUTE_LENGTH,
    START_PAD,
    END_PAD,
    LANDMARKS,
    CITY_SIGNS,
    OVERHEAD_SIGNS,
    LED_BOARDS,
    getRoadFrame,
    roadToWorld,
    getRoadBounds,
    getTollExpand,
    getPAExpand,
    getSpeedLimit,
    getZone,
    getNavigationInfo,
    smoothstep
  };
})(window);
