// ============================================================================
// js/textures.js — 生成画像テクスチャ＋日本高速道路プロシージャル合成テクスチャエンジン
// ============================================================================
(function (global) {
  'use strict';

  const Keiyo = (global.KeiyoGame = global.KeiyoGame || {});

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Helper: safely load base64 Data URI image from Keiyo.ASSETS
  function loadAssetImage(key, onLoad) {
    const assets = Keiyo.ASSETS;
    if (!assets || !assets[key]) return;
    const img = new Image();
    img.onload = () => onLoad(img);
    img.src = assets[key];
  }

  // Draw crisp NEXCO Japanese 3-lane markings onto any road canvas
  function drawRoadMarkings(ctx, W, H) {
    const laneU = [
      (-3.6 + 7.0) / 13.0,
      (0.0 + 7.0) / 13.0,
      (3.6 + 7.0) / 13.0
    ];
    laneU.forEach((u) => {
      const cx = u * W;
      const g = ctx.createLinearGradient(cx - 52, 0, cx + 52, 0);
      g.addColorStop(0.0, 'rgba(12,14,18,0)');
      g.addColorStop(0.28, 'rgba(12,14,18,0.28)');
      g.addColorStop(0.5, 'rgba(20,22,26,0.06)');
      g.addColorStop(0.72, 'rgba(12,14,18,0.28)');
      g.addColorStop(1.0, 'rgba(12,14,18,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 54, 0, 108, H);
    });

    // Subtle transverse pavement seam
    ctx.fillStyle = 'rgba(10,12,16,0.42)';
    ctx.fillRect(0, 0, W, 3);

    // Solid white shoulder lines (車道外側線)
    ctx.fillStyle = '#edf1f5';
    ctx.fillRect(Math.round(0.123 * W) - 4, 0, 8, H);
    ctx.fillRect(Math.round(0.954 * W) - 4, 0, 8, H);

    // Dashed white lane dividers (車線境界線)
    const drawDashed = (u) => {
      const x = Math.round(u * W) - 3;
      ctx.fillStyle = '#f2f5f8';
      ctx.fillRect(x, 30, 7, 195);
      ctx.fillRect(x, 286, 7, 195);
    };
    drawDashed(0.400);
    drawDashed(0.677);
  }

  // Main 3-lane Japanese expressway asphalt texture (AI photo base + exact NEXCO markings)
  function createRoadTexture() {
    const W = 512, H = 512;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    // Immediate fallback base before DataURI image finishes decoding (~3ms)
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(0, 0, W, H);
    drawRoadMarkings(ctx, W, H);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;

    loadAssetImage('asphalt', (img) => {
      // Tile asphalt photo across road width so stone aggregate looks finely scaled
      ctx.drawImage(img, 0, 0, W * 0.5, H);
      ctx.drawImage(img, W * 0.5, 0, W * 0.5, H);
      // Slightly darken to realistic Japanese porous highway asphalt tone
      ctx.fillStyle = 'rgba(16, 20, 26, 0.34)';
      ctx.fillRect(0, 0, W, H);
      drawRoadMarkings(ctx, W, H);
      tex.needsUpdate = true;
    });

    return tex;
  }

  // Oncoming carriageway asphalt texture (AI photo base + lane lines)
  function createOncomingRoadTexture() {
    const W = 256, H = 256;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    const drawLines = () => {
      ctx.fillStyle = '#dfe5ec';
      ctx.fillRect(14, 0, 5, H);
      ctx.fillRect(W - 19, 0, 5, H);
      ctx.fillRect(W * 0.36, 18, 5, 96);
      ctx.fillRect(W * 0.36, 146, 5, 96);
      ctx.fillRect(W * 0.64, 18, 5, 96);
      ctx.fillRect(W * 0.64, 146, 5, 96);
    };

    ctx.fillStyle = '#2c3037';
    ctx.fillRect(0, 0, W, H);
    drawLines();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;

    loadAssetImage('asphalt', (img) => {
      ctx.drawImage(img, 0, 0, W, H);
      ctx.fillStyle = 'rgba(16, 20, 26, 0.36)';
      ctx.fillRect(0, 0, W, H);
      drawLines();
      tex.needsUpdate = true;
    });

    return tex;
  }

  // 360° Seamless Equirectangular Sky Dome Texture built from AI-generated sky panoramas!
  // Mirrors horizontally [img | flipped img] for zero vertical seam and maps sky cleanly onto upper hemisphere!
  function createSkyPanoramaTexture(assetKey, horizonFillHex) {
    const W = 1536, H = 768;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    // Immediate clean gradient fallback
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#10254a');
    grad.addColorStop(0.5, horizonFillHex || '#8ab8e0');
    grad.addColorStop(1, horizonFillHex || '#556677');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.encoding = THREE.sRGBEncoding;

    loadAssetImage(assetKey, (img) => {
      // Upper hemisphere (y = 0 .. H*0.54) carries the generated sky + horizon city/bay silhouette
      const skyH = Math.round(H * 0.54);
      const halfW = W / 2;

      // Left half: original panorama
      ctx.drawImage(img, 0, 0, halfW, skyH);

      // Right half: horizontally mirrored panorama so left/right edges wrap seamlessly 360°!
      ctx.save();
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, halfW, skyH);
      ctx.restore();

      // Lower hemisphere below horizon: smooth matching horizon mist color
      const lowGrad = ctx.createLinearGradient(0, skyH - 12, 0, H);
      lowGrad.addColorStop(0, horizonFillHex || '#334455');
      lowGrad.addColorStop(1, '#101620');
      ctx.fillStyle = lowGrad;
      ctx.fillRect(0, skyH, W, H - skyH);

      // Soft horizon blend band right across skyH
      const blend = ctx.createLinearGradient(0, skyH - 22, 0, skyH + 22);
      blend.addColorStop(0, 'rgba(0,0,0,0)');
      blend.addColorStop(0.5, horizonFillHex || '#334455');
      blend.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = blend;
      ctx.fillRect(0, skyH - 22, W, 44);
      ctx.globalAlpha = 1.0;

      tex.needsUpdate = true;
    });

    return tex;
  }

  // Photorealistic NEXCO Sound Barrier texture (AI-generated photo)
  // Note: buildRibbonGeometry maps U from top (3.6m) -> bottom (1.05m) and V along road length (s / 16).
  // So we draw the photo rotated 90° CCW onto the canvas so top polycarbonate sits at U=0, concrete/ribs at U=1, and H-beams stand vertically!
  function createSoundBarrierTexture() {
    const W = 256, H = 512;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(180,210,230,0.65)';
    ctx.fillRect(0, 0, W * 0.45, H);
    ctx.fillStyle = '#9aa3ad';
    ctx.fillRect(W * 0.45, 0, W * 0.55, H);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;

    loadAssetImage('soundBarrier', (img) => {
      ctx.save();
      // Rotate +90° clockwise: image top (y=0, polycarbonate) -> canvas left (x=0, U=0 -> top of wall)
      // Wait: if we translate(W, 0) and rotate(+90deg):
      //   img (0,0) -> (W, 0) [x=W, bottom]; img (0, H_img) -> (0, 0) [x=0, top].
      // To put img top (y=0) at x=0 (U=0 = 3.6m top) and img bottom (y=H_img) at x=W (U=1 = 1.05m bottom):
      //   translate(0, H) and rotate(-90deg): (x_img, y_img) -> (y_img, H - x_img)!
      //   Check: y_img = 0 (top polycarbonate) -> canvas x = 0 (U=0 = 3.6m top)!
      //          y_img = H_img (bottom ribs)   -> canvas x = W (U=1 = 1.05m bottom)!
      ctx.translate(0, H);
      ctx.rotate(-Math.PI / 2);
      ctx.drawImage(img, 0, 0, H, W);
      ctx.restore();
      tex.needsUpdate = true;
    });

    return tex;
  }

  // Photorealistic Cockpit Leather grain texture (AI-generated macro photo)
  function createCockpitLeatherTexture() {
    const W = 256, H = 256;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#20242c';
    ctx.fillRect(0, 0, W, H);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 4);
    tex.encoding = THREE.sRGBEncoding;

    loadAssetImage('leather', (img) => {
      ctx.drawImage(img, 0, 0, W, H);
      tex.needsUpdate = true;
    });

    return tex;
  }

  // Photorealistic Japanese Building Facade Textures (AI photo map + calibrated night-lit emissiveMap)
  function createBuildingTextures(style) {
    const W = 512, H = 512;
    const dayCanvas = makeCanvas(W, H);
    const dctx = dayCanvas.getContext('2d');
    const emCanvas = makeCanvas(W, H);
    const ectx = emCanvas.getContext('2d');

    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, W, H);

    // Fallback draw
    dctx.fillStyle = style === 'makuhari' ? '#48688c' : (style === 'warehouse' ? '#8f98a3' : '#b8b1a7');
    dctx.fillRect(0, 0, W, H);

    const map = new THREE.CanvasTexture(dayCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    map.encoding = THREE.sRGBEncoding;

    const emissiveMap = new THREE.CanvasTexture(emCanvas);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.encoding = THREE.sRGBEncoding;

    if (style === 'mansion') {
      // Photorealistic Ichikawa/Funabashi Japanese Apartment Building!
      loadAssetImage('mansion', (img) => {
        dctx.drawImage(img, 0, 0, W, H);
        map.needsUpdate = true;
      });
      // Calibrated night balcony windows matching the 8 rows x 4 double-window bays of building_mansion_jp.jpg!
      const rows = 8;
      const cols = 4;
      const rowH = H / rows;
      const colW = W / cols;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (Math.random() < 0.42) {
            const warm = Math.random() < 0.78;
            ectx.fillStyle = warm ? '#ffd88c' : '#cde6ff';
            // Left and right sliding glass doors on each balcony
            const bx = c * colW + colW * 0.16;
            const by = r * rowH + rowH * 0.24;
            if (Math.random() < 0.75) ectx.fillRect(bx, by, colW * 0.24, rowH * 0.34);
            if (Math.random() < 0.75) ectx.fillRect(bx + colW * 0.34, by, colW * 0.24, rowH * 0.34);
          }
        }
      }
      emissiveMap.needsUpdate = true;
    } else if (style === 'makuhari' || style === 'office') {
      // Photorealistic Makuhari New City / Chiba Glass Curtain-Wall Office Tower!
      loadAssetImage('makuhari', (img) => {
        dctx.drawImage(img, 0, 0, W, H);
        if (style === 'office') {
          // Slightly warmer neutral tint for urban Ichikawa/Funabashi offices vs cool blue Makuhari
          dctx.fillStyle = 'rgba(130, 122, 112, 0.22)';
          dctx.fillRect(0, 0, W, H);
        }
        map.needsUpdate = true;
      });
      // Calibrated glowing office curtain-wall windows (8 floors x 12 bays)
      const floors = 8;
      const bays = 12;
      const fh = H / floors;
      const bw = W / bays;
      for (let f = 0; f < floors; f++) {
        const floorLit = Math.random() < 0.72;
        if (!floorLit) continue;
        for (let b = 0; b < bays; b++) {
          if (Math.random() < 0.62) {
            ectx.fillStyle = Math.random() < 0.32 ? '#ffe1a0' : '#bde4ff';
            ectx.fillRect(b * bw + 4, f * fh + 8, bw - 8, fh * 0.66);
          }
        }
      }
      emissiveMap.needsUpdate = true;
    } else {
      // Industrial / Logistics Warehouse (原木・湾岸エリア)
      dctx.fillStyle = '#9aa2ab';
      dctx.fillRect(0, 0, W, H);
      dctx.fillStyle = '#1f538c';
      dctx.fillRect(0, 56, W, 38);
      for (let x = 0; x < W; x += 24) {
        dctx.fillStyle = 'rgba(0,0,0,0.07)';
        dctx.fillRect(x, 0, 6, H);
      }
      for (let x = 36; x < W - 36; x += 96) {
        dctx.fillStyle = '#2d3b4c';
        dctx.fillRect(x, 190, 60, 38);
        if (Math.random() < 0.55) {
          ectx.fillStyle = '#d8eeff';
          ectx.fillRect(x + 3, 193, 54, 32);
        }
      }
      map.needsUpdate = true;
      emissiveMap.needsUpdate = true;
    }

    return { map, emissiveMap };
  }

  // Authentic NEXCO東日本 Japanese Expressway Overhead Green Gantry Sign
  function createHighwaySignTexture(cfg) {
    const W = 1024, H = 340;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    let bg = '#006843';
    if (cfg.style === 'toll') bg = '#1e2740';
    if (cfg.style === 'goal') bg = '#005638';

    ctx.fillStyle = '#11161c';
    ctx.fillRect(0, 0, W, H);

    const pad = 10;
    ctx.fillStyle = bg;
    ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

    ctx.strokeStyle = '#f2f7f5';
    ctx.lineWidth = 8;
    ctx.strokeRect(pad + 12, pad + 12, W - (pad + 12) * 2, H - (pad + 12) * 2);

    // Badge box on top-left
    const bx = 46, by = 46, bw = 136, bh = 96;
    if (cfg.style === 'toll') ctx.fillStyle = '#6c3ce9';
    else if (cfg.style === 'pa') ctx.fillStyle = '#0060a8';
    else ctx.fillStyle = '#008c55';

    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.badge || 'E14', bx + bw / 2, by + bh / 2 + 2);

    // Main Japanese title
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", sans-serif';
    ctx.fillText(cfg.title, 206, 92);

    // Subtitle (real city/road names)
    ctx.fillStyle = '#d7f3e5';
    ctx.font = '600 30px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(cfg.sub || '', 208, 152);

    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(46, 198);
    ctx.lineTo(W - 46, 198);
    ctx.stroke();

    if (cfg.style === 'toll') {
      ctx.fillStyle = '#00884a';
      ctx.fillRect(52, 224, 180, 66);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 34px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('一般 (左)', 142, 258);

      ctx.fillStyle = '#6c3ce9';
      ctx.fillRect(258, 224, 380, 66);
      ctx.fillStyle = '#fff';
      ctx.fillText('ETC専用 (中央・右)', 448, 258);

      ctx.fillStyle = '#ffdd55';
      ctx.textAlign = 'right';
      ctx.font = 'bold 36px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
      ctx.fillText('減速通過!', W - 52, 258);
    } else {
      ctx.fillStyle = '#ffec80';
      ctx.font = 'bold 38px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(cfg.next1 || '', 54, 258);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 38px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(cfg.next2 || '', W - 54, 258);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 8;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Japanese Municipality Boundary Country Sign (カントリーサイン: 千葉県 市川市 / 船橋市 / 千葉市稲毛区 etc.)
  function createCitySignTexture(cfg) {
    const W = 512, H = 220;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#006843';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    ctx.fillStyle = '#d4f7e6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 36px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(cfg.pref, W / 2, 54);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 68px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(cfg.city, W / 2, 122);

    ctx.fillStyle = '#ffec88';
    ctx.font = '600 26px "Segoe UI", Arial, sans-serif';
    ctx.fillText(cfg.sub || '', W / 2, 180);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Electronic LED Variable Message Sign (道路情報板)
  function createLedSignTexture(line1, line2, color) {
    const W = 768, H = 192;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0a0d10';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#38424d';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 16; y < H - 16; y += 8) {
      ctx.fillRect(16, y, W - 32, 2);
    }

    ctx.shadowColor = color || '#ffae00';
    ctx.shadowBlur = 14;
    ctx.fillStyle = color || '#ffae00';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 50px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", monospace';
    ctx.fillText(line1, W / 2, 66);

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#88ddff';
    ctx.shadowBlur = 8;
    ctx.font = 'bold 40px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", monospace';
    ctx.fillText(line2, W / 2, 134);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createTollLaneSignTexture(isETC) {
    const W = 256, H = 160;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = isETC ? '#5c2fd6' : '#007d47';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, W - 12, H - 12);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isETC) {
      ctx.font = 'bold 62px "Segoe UI", Arial, sans-serif';
      ctx.fillText('ETC', W / 2, 62);
      ctx.fillStyle = '#ffe966';
      ctx.font = 'bold 36px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
      ctx.fillText('専 用', W / 2, 120);
    } else {
      ctx.font = 'bold 60px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
      ctx.fillText('一 般', W / 2, 66);
      ctx.fillStyle = '#d5ffe9';
      ctx.font = 'bold 28px "Segoe UI", Arial, sans-serif';
      ctx.fillText('CASH / CARD', W / 2, 122);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createTollHeaderTexture() {
    const W = 1024, H = 160;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#14332a';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#00704a';
    ctx.fillRect(0, 0, W, 18);
    ctx.fillStyle = '#6c3ce9';
    ctx.fillRect(0, H - 18, W, 18);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 60px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText('E14  船 橋 本 線 料 金 所', W / 2, 68);
    ctx.fillStyle = '#b9f3dd';
    ctx.font = '600 26px "Segoe UI", Arial, sans-serif';
    ctx.fillText('FUNABASHI TOLL GATE (船橋市印内) — NEXCO EAST', W / 2, 122);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  const PLATE_AREAS = ['千葉', '習志野', '市川', '船橋', '足立', '品川', '袖ヶ浦', '松戸'];
  const PLATE_HIRA = ['あ', 'い', 'う', 'か', 'き', 'く', 'さ', 'せ', 'た', 'な', 'は', 'ま', 'ら'];
  function createLicensePlateTexture(type) {
    const W = 128, H = 64;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');

    let bg = '#f5f6f2', fg = '#165232';
    if (type === 'kei') { bg = '#f2cf2c'; fg = '#1b1b1b'; }
    if (type === 'commercial') { bg = '#15633a'; fg = '#f5f6f2'; }

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    const area = PLATE_AREAS[Math.floor(Math.random() * PLATE_AREAS.length)];
    const cls = type === 'kei' ? '580' : (type === 'commercial' ? '100' : (Math.random() < 0.5 ? '330' : '500'));
    const hira = PLATE_HIRA[Math.floor(Math.random() * PLATE_HIRA.length)];
    const n1 = String(10 + Math.floor(Math.random() * 89));
    const n2 = String(10 + Math.floor(Math.random() * 89));

    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(`${area} ${cls}`, W / 2, 20);
    ctx.font = 'bold 26px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(`${hira} ${n1}-${n2}`, W / 2, 50);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createLightPoolTexture() {
    const W = 128, H = 128;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W / 2);
    g.addColorStop(0, 'rgba(255, 212, 138, 0.72)');
    g.addColorStop(0.45, 'rgba(255, 190, 105, 0.25)');
    g.addColorStop(1, 'rgba(255, 175, 80, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createPABannerTexture(title, sub, accent) {
    const W = 512, H = 128;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#182434';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = accent || '#008c55';
    ctx.fillRect(0, 0, 26, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText(title, 42, 50);
    ctx.fillStyle = '#b9e3ff';
    ctx.font = '600 22px "Hiragino Kaku Gothic ProN", "Segoe UI", sans-serif';
    ctx.fillText(sub, 44, 96);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createRoadETCMarkTexture() {
    const W = 128, H = 256;
    const canvas = makeCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#5f32d4';
    ctx.fillRect(8, 0, W - 16, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px "Segoe UI", Arial, sans-serif';
    ctx.fillText('ETC', W / 2, H * 0.35);
    ctx.font = 'bold 34px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
    ctx.fillText('専用', W / 2, H * 0.68);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  Keiyo.Textures = {
    createRoadTexture,
    createOncomingRoadTexture,
    createSkyPanoramaTexture,
    createSoundBarrierTexture,
    createCockpitLeatherTexture,
    createBuildingTextures,
    createHighwaySignTexture,
    createCitySignTexture,
    createLedSignTexture,
    createTollLaneSignTexture,
    createTollHeaderTexture,
    createLicensePlateTexture,
    createLightPoolTexture,
    createPABannerTexture,
    createRoadETCMarkTexture
  };
})(window);
