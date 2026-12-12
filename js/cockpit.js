// ============================================================================
// js/cockpit.js — 3D右ハンドル運転席コックピット（ステアリング・メーター・カーナビ・ルームミラー・ETC・ボンネット）
// ============================================================================
(function (global) {
  'use strict';

  const Keiyo = (global.KeiyoGame = global.KeiyoGame || {});

  class DriverCockpit {
    constructor() {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.04, 12);

      this.root = new THREE.Group();
      this.scene.add(this.root);

      this.cabinGroup = new THREE.Group();
      this.hoodGroup = new THREE.Group();
      this.root.add(this.cabinGroup);
      this.root.add(this.hoodGroup);

      this.viewMode = 0; // 0: 運転者目線(標準), 1: ワイド運転者目線, 2: ボンネット視点
      this.etcFlashTimer = 0;
      this.hudTick = 0;

      // Dynamic canvases
      this._initDynamicTextures();
      this._initLights();
      this._buildHood();
      this._buildCabinFrame();
      this._buildDashboard();
      this._buildSteeringWheel();
      this._buildMirrors();
    }

    _initDynamicTextures() {
      // 1. Instrument Cluster (Speedo + Tacho + MID)
      this.gaugeCanvas = document.createElement('canvas');
      this.gaugeCanvas.width = 512;
      this.gaugeCanvas.height = 224;
      this.gaugeCtx = this.gaugeCanvas.getContext('2d');
      this.gaugeTex = new THREE.CanvasTexture(this.gaugeCanvas);
      this.gaugeTex.encoding = THREE.sRGBEncoding;

      // 2. Dashboard Car Navi (カーナビ)
      this.naviCanvas = document.createElement('canvas');
      this.naviCanvas.width = 384;
      this.naviCanvas.height = 240;
      this.naviCtx = this.naviCanvas.getContext('2d');
      this.naviTex = new THREE.CanvasTexture(this.naviCanvas);
      this.naviTex.encoding = THREE.sRGBEncoding;

      // 3. Rear-view Mirror (ルームミラー)
      this.mirrorCanvas = document.createElement('canvas');
      this.mirrorCanvas.width = 256;
      this.mirrorCanvas.height = 84;
      this.mirrorCtx = this.mirrorCanvas.getContext('2d');
      this.mirrorTex = new THREE.CanvasTexture(this.mirrorCanvas);
      this.mirrorTex.encoding = THREE.sRGBEncoding;
    }

    _initLights() {
      this.hemi = new THREE.HemisphereLight(0x9ec8f5, 0x2a2e38, 0.85);
      this.scene.add(this.hemi);

      this.sun = new THREE.DirectionalLight(0xfff5e0, 1.05);
      this.sun.position.set(2.5, 3.5, -2.5);
      this.scene.add(this.sun);

      // Subtle dashboard ambient bounce
      this.dashGlow = new THREE.PointLight(0x4cb8ff, 0.28, 1.6);
      this.dashGlow.position.set(-0.15, -0.22, -0.58);
      this.scene.add(this.dashGlow);

      // Dynamic passing highway streetlight sweeping over hood & steering wheel!
      this.streetSweep = new THREE.PointLight(0xffcb78, 0.0, 4.5);
      this.streetSweep.position.set(0.3, 0.8, -1.5);
      this.scene.add(this.streetSweep);
    }

    _buildHood() {
      // Sculpted pearl metallic blue-silver Japanese sedan hood visible low through windshield
      // Car centerline is at x = -0.34 (since driver sits on RIGHT in Japan!)
      const hoodMat = new THREE.MeshStandardMaterial({
        color: 0x264b78,
        roughness: 0.22,
        metalness: 0.62
      });
      const mainHood = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.25), hoodMat);
      mainHood.position.set(-0.34, -0.44, -1.62);
      mainHood.rotation.x = 0.065; // Slopes gently downward toward front nose
      this.hoodGroup.add(mainHood);

      // Subtle aerodynamic hood character ridges (プレスライン)
      const ridgeGeo = new THREE.BoxGeometry(0.08, 0.035, 1.18);
      const ridgeL = new THREE.Mesh(ridgeGeo, hoodMat);
      ridgeL.position.set(-0.82, -0.39, -1.60);
      ridgeL.rotation.set(0.065, -0.05, 0);
      const ridgeR = new THREE.Mesh(ridgeGeo, hoodMat);
      ridgeR.position.set(0.14, -0.39, -1.60);
      ridgeR.rotation.set(0.065, 0.05, 0);
      this.hoodGroup.add(ridgeL, ridgeR);

      // Parked wiper blades near windshield base
      const wiperMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.7 });
      const wiper1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.014, 0.022), wiperMat);
      wiper1.position.set(-0.08, -0.345, -1.03);
      wiper1.rotation.z = 0.04;
      const wiper2 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.014, 0.022), wiperMat);
      wiper2.position.set(-0.62, -0.352, -1.03);
      wiper2.rotation.z = 0.03;
      this.hoodGroup.add(wiper1, wiper2);
    }

    _buildCabinFrame() {
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x22252c, roughness: 0.88, metalness: 0.05 });
      const headlinerMat = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.92 });

      // Right A-pillar (close to driver's right peripheral view)
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.88, 0.075), pillarMat);
      pillarR.position.set(0.47, 0.08, -0.60);
      pillarR.rotation.set(0.56, 0, 0.09);
      this.cabinGroup.add(pillarR);

      // Left A-pillar (passenger side)
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.88, 0.075), pillarMat);
      pillarL.position.set(-1.14, 0.08, -0.62);
      pillarL.rotation.set(0.56, 0, -0.11);
      this.cabinGroup.add(pillarL);

      // Upper roof header bar framing top of windshield (kept high so highway signs are crystal clear!)
      const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 0.24), headlinerMat);
      roofBar.position.set(-0.34, 0.45, -0.36);
      this.cabinGroup.add(roofBar);

      // Right door upper sill / arm panel edge
      const doorSillR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.85), pillarMat);
      doorSillR.position.set(0.52, -0.38, -0.45);
      this.cabinGroup.add(doorSillR);
    }

    _buildDashboard() {
      const leatherTex = Keiyo.Textures.createCockpitLeatherTexture();
      const dashMat = new THREE.MeshStandardMaterial({
        map: leatherTex,
        color: 0x9aa2ad,
        roughness: 0.78,
        metalness: 0.08
      });
      const dashTopMat = new THREE.MeshStandardMaterial({
        map: leatherTex,
        color: 0x7c848f,
        roughness: 0.86,
        metalness: 0.05
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x8b98a8, roughness: 0.3, metalness: 0.78 });
      const glossBlack = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.2, metalness: 0.4 });

      // Main sculpted upper dashboard cowl (deep behind instruments so it never clips gauges/navi)
      const dashCowl = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 0.28), dashTopMat);
      dashCowl.position.set(-0.34, -0.345, -0.92);
      dashCowl.rotation.x = 0.06;
      this.cabinGroup.add(dashCowl);

      // Lower dashboard base & knee bolster cleanly below the gauge cluster
      const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 0.34), dashTopMat);
      dashUpper.position.set(-0.34, -0.44, -0.76);
      this.cabinGroup.add(dashUpper);

      const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.30, 0.24), dashMat);
      dashLower.position.set(-0.34, -0.56, -0.68);
      this.cabinGroup.add(dashLower);

      // Metallic silver accent trim strip across the dashboard
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.014, 0.02), trimMat);
      trim.position.set(-0.34, -0.395, -0.62);
      this.cabinGroup.add(trim);

      // Raised instrument cluster binnacle / hood framing the gauges cleanly inside steering wheel window
      const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.032, 0.22), dashTopMat);
      hoodTop.position.set(0.0, -0.226, -0.74);
      hoodTop.rotation.x = 0.04;
      const hoodSideL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.175, 0.20), dashMat);
      hoodSideL.position.set(-0.202, -0.312, -0.74);
      const hoodSideR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.175, 0.20), dashMat);
      hoodSideR.position.set(0.202, -0.312, -0.74);
      const hoodBack = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.165, 0.02), glossBlack);
      hoodBack.position.set(0.0, -0.312, -0.70);
      this.cabinGroup.add(hoodTop, hoodSideL, hoodSideR, hoodBack);

      // Live 3D Instrument Cluster Screen (100% unobstructed inside steering wheel opening!)
      const gaugeMat = new THREE.MeshBasicMaterial({ map: this.gaugeTex });
      const gaugePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.365, 0.142), gaugeMat);
      gaugePlane.position.set(0.0, -0.312, -0.682);
      gaugePlane.rotation.x = -0.06;
      this.cabinGroup.add(gaugePlane);

      // Steering column shroud connecting wheel to dash
      const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.22, 12), dashMat);
      colMesh.rotation.x = Math.PI / 2 - 0.18;
      colMesh.position.set(0.0, -0.37, -0.57);
      this.cabinGroup.add(colMesh);

      // Center-Left Mounted Floating Car Navigation Screen (カーナビ) raised cleanly above iPad left controls!
      const naviGroup = new THREE.Group();
      naviGroup.position.set(-0.375, -0.195, -0.71);
      naviGroup.rotation.set(-0.05, 0.22, 0);

      const naviBezel = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.182, 0.022), glossBlack);
      const naviScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.266, 0.166),
        new THREE.MeshBasicMaterial({ map: this.naviTex })
      );
      naviScreen.position.z = 0.013;
      const naviStand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.04), dashMat);
      naviStand.position.set(0, -0.125, -0.015);
      naviGroup.add(naviBezel, naviScreen, naviStand);
      this.cabinGroup.add(naviGroup);

      // Air vents on right and center
      const ventMat = new THREE.MeshStandardMaterial({ color: 0x0f1217, roughness: 0.6 });
      const ventR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.052, 0.02), ventMat);
      ventR.position.set(0.31, -0.36, -0.64);
      const ventC1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.042, 0.02), ventMat);
      ventC1.position.set(-0.32, -0.415, -0.60);
      const ventC2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.042, 0.02), ventMat);
      ventC2.position.set(-0.46, -0.415, -0.60);
      this.cabinGroup.add(ventR, ventC1, ventC2);

      // ETC On-board Unit (ETC車載器) on right upper dash shelf with glowing status LED
      const etcBox = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.022, 0.06), glossBlack);
      etcBox.position.set(0.29, -0.32, -0.72);
      this.etcLedMat = new THREE.MeshBasicMaterial({ color: 0x22e875 });
      const etcLed = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.008, 0.006), this.etcLedMat);
      etcLed.position.set(0.29, -0.318, -0.688);
      this.cabinGroup.add(etcBox, etcLed);
    }

    _buildSteeringWheel() {
      this.wheelPivot = new THREE.Group();
      // Right in front of the driver's chest/hands, framing the full gauge cluster cleanly through the upper opening
      this.wheelPivot.position.set(0.0, -0.332, -0.46);
      this.wheelPivot.rotation.x = -0.24;

      this.wheelSpin = new THREE.Group();
      this.wheelPivot.add(this.wheelSpin);

      const leatherTex = Keiyo.Textures.createCockpitLeatherTexture();
      const leatherMat = new THREE.MeshStandardMaterial({
        map: leatherTex,
        color: 0x6f7682,
        roughness: 0.62,
        metalness: 0.14
      });
      const spokeMat = new THREE.MeshStandardMaterial({ color: 0x8b96a6, roughness: 0.3, metalness: 0.78 });
      const accentRed = new THREE.MeshStandardMaterial({ color: 0xd93038, roughness: 0.4 });
      const hubMat = new THREE.MeshStandardMaterial({ color: 0x1e2128, roughness: 0.52, metalness: 0.18 });

      // Main circular steering wheel rim (radius 0.184m so top arc frames binnacle without blocking dials)
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.0175, 14, 36), leatherMat);
      this.wheelSpin.add(rim);

      // Red 12-o'clock top center sport marker
      const topMark = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.0185, 10, 6, 0.14), accentRed);
      topMark.rotation.z = Math.PI / 2 - 0.07;
      this.wheelSpin.add(topMark);

      // Center airbag hub
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.034, 18), hubMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.z = -0.005;
      this.wheelSpin.add(hub);

      // Metallic center emblem ring
      const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0032, 8, 20), spokeMat);
      emblem.position.z = 0.014;
      this.wheelSpin.add(emblem);

      // 3 sporty spokes (left, right, bottom)
      const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.024, 0.015), spokeMat);
      spokeL.position.set(-0.11, -0.014, -0.004);
      spokeL.rotation.z = 0.14;
      const spokeR = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.024, 0.015), spokeMat);
      spokeR.position.set(0.11, -0.014, -0.004);
      spokeR.rotation.z = -0.14;
      const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.132, 0.015), spokeMat);
      spokeB.position.set(0, -0.11, -0.004);
      this.wheelSpin.add(spokeL, spokeR, spokeB);

      this.cabinGroup.add(this.wheelPivot);
    }

    _buildMirrors() {
      const housingMat = new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.45, metalness: 0.2 });

      // 1. Interior Rear-View Mirror (ルームミラー) centered neatly between left & right HUD panels!
      const rearGroup = new THREE.Group();
      rearGroup.position.set(-0.04, 0.285, -0.56);
      rearGroup.rotation.set(0.06, 0.06, 0);

      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 8), housingMat);
      stalk.position.set(0, 0.08, -0.02);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.076, 0.018), housingMat);
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.24, 0.064),
        new THREE.MeshBasicMaterial({ map: this.mirrorTex })
      );
      glass.position.z = 0.011;
      rearGroup.add(stalk, frame, glass);
      this.cabinGroup.add(rearGroup);

      // 2. Right Exterior Door Mirror (右ドアミラー) + BSM Blind-Spot Warning LED!
      const sideGroup = new THREE.Group();
      sideGroup.position.set(0.56, -0.22, -0.76);
      sideGroup.rotation.y = -0.22;
      const sideShell = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.04), housingMat);
      const sideGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.145, 0.082),
        new THREE.MeshStandardMaterial({ color: 0x5c7288, roughness: 0.1, metalness: 0.88 })
      );
      sideGlass.position.z = 0.021;
      this.bsmMat = new THREE.MeshBasicMaterial({ color: 0x22262e });
      const bsmLed = new THREE.Mesh(new THREE.CircleGeometry(0.012, 3), this.bsmMat);
      bsmLed.position.set(0.052, 0.022, 0.023);
      sideGroup.add(sideShell, sideGlass, bsmLed);
      this.cabinGroup.add(sideGroup);
    }

    setViewMode(mode) {
      this.viewMode = mode % 3;
      if (this.viewMode === 0) {
        // Standard RHD Cockpit View (運転者目線)
        this.cabinGroup.visible = true;
        this.hoodGroup.visible = true;
        this.root.position.set(0, 0, 0);
      } else if (this.viewMode === 1) {
        // Wide Driver View (少し前のめり・視野広め)
        this.cabinGroup.visible = true;
        this.hoodGroup.visible = true;
        this.root.position.set(0, 0.02, 0.11);
      } else {
        // Hood View (ボンネット視点)
        this.cabinGroup.visible = false;
        this.hoodGroup.visible = true;
        this.root.position.set(0.34, 0.12, 0.45);
      }
    }

    triggerETCFlash() {
      this.etcFlashTimer = 2.6;
    }

    syncAtmosphere(timeMode) {
      if (timeMode === 'night') {
        this.hemi.color.setHex(0x283e6a);
        this.hemi.groundColor.setHex(0x0b0e14);
        this.hemi.intensity = 0.45;
        this.sun.color.setHex(0x6e92d4);
        this.sun.intensity = 0.28;
        this.dashGlow.intensity = 0.42;
      } else if (timeMode === 'sunset') {
        this.hemi.color.setHex(0xff9f68);
        this.hemi.groundColor.setHex(0x2d2430);
        this.hemi.intensity = 0.72;
        this.sun.color.setHex(0xff843d);
        this.sun.intensity = 1.15;
        this.dashGlow.intensity = 0.30;
      } else {
        this.hemi.color.setHex(0x9ec8f5);
        this.hemi.groundColor.setHex(0x3a3e48);
        this.hemi.intensity = 0.88;
        this.sun.color.setHex(0xfff5e0);
        this.sun.intensity = 1.05;
        this.dashGlow.intensity = 0.16;
      }
    }

    // Draw crisp speedometer, tachometer, gear, odometer, blinkers onto gaugeCanvas
    _drawGauges(state) {
      const ctx = this.gaugeCtx;
      const W = 512, H = 224;

      ctx.fillStyle = '#090c12';
      ctx.fillRect(0, 0, W, H);

      // Subtle glass sheen border
      ctx.strokeStyle = '#1f2b3d';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, W - 8, H - 8);

      const drawDial = (cx, cy, r, value, maxVal, redStart, step, label, unit, isSpeed) => {
        // Outer metallic ring
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#0e131c';
        ctx.fill();
        ctx.strokeStyle = '#2d3d52';
        ctx.lineWidth = 3;
        ctx.stroke();

        const startA = Math.PI * 0.75;
        const endA = Math.PI * 2.25;
        const span = endA - startA;

        // Tick marks
        for (let v = 0; v <= maxVal; v += step) {
          const frac = v / maxVal;
          const ang = startA + frac * span;
          const isMajor = (v % (step * 2) === 0);
          const inner = r - (isMajor ? 16 : 9);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
          ctx.lineTo(cx + Math.cos(ang) * (r - 3), cy + Math.sin(ang) * (r - 3));
          ctx.strokeStyle = v >= redStart ? '#ff384b' : (isMajor ? '#d8e9ff' : '#5e738c');
          ctx.lineWidth = isMajor ? 2.5 : 1.5;
          ctx.stroke();

          if (isMajor) {
            const tx = cx + Math.cos(ang) * (r - 29);
            const ty = cy + Math.sin(ang) * (r - 29);
            ctx.fillStyle = v >= redStart ? '#ff5566' : '#b7cde6';
            ctx.font = 'bold 13px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(isSpeed ? String(v) : String(v / 1000), tx, ty);
          }
        }

        // Glow arc up to current value
        const clamped = Math.max(0, Math.min(maxVal, value));
        const valAng = startA + (clamped / maxVal) * span;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 6, startA, valAng);
        ctx.strokeStyle = value >= redStart ? '#ff3a4c' : (isSpeed ? '#2ad4ff' : '#35e89a');
        ctx.lineWidth = 4;
        ctx.stroke();

        // Needle
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(valAng) * (r - 14), cy + Math.sin(valAng) * (r - 14));
        ctx.strokeStyle = '#ff4444';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#d4deea';
        ctx.fill();

        ctx.fillStyle = '#738ca8';
        ctx.font = 'bold 11px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(unit, cx, cy + 36);
      };

      // Left: Tachometer (0..8000 RPM)
      drawDial(104, 118, 86, state.rpm, 8000, 6500, 500, 'RPM', 'x1000 RPM', false);
      // Right: Speedometer (0..180 km/h)
      drawDial(408, 118, 86, state.speedKmh, 180, 140, 10, 'SPD', 'km/h', true);

      // Center Multi-Information Display (MID)
      ctx.fillStyle = '#0c1624';
      ctx.fillRect(198, 22, 116, 180);
      ctx.strokeStyle = '#24405c';
      ctx.lineWidth = 2;
      ctx.strokeRect(198, 22, 116, 180);

      // Blinker arrows + Gear Indicator cleanly in the upper MID (always visible above steering hub!)
      const blinkOn = Math.floor(state.time * 2.5) % 2 === 0;
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = (state.blinker < 0 && blinkOn) ? '#29ff70' : '#1b2c25';
      ctx.fillText('◀', 216, 48);
      ctx.fillStyle = (state.blinker > 0 && blinkOn) ? '#29ff70' : '#1b2c25';
      ctx.fillText('▶', 296, 48);

      // Gear Badge (D1..D6) centered at top of MID
      ctx.fillStyle = '#152a42';
      ctx.fillRect(234, 28, 44, 26);
      ctx.fillStyle = '#38d8ff';
      ctx.font = 'bold 18px "Segoe UI", monospace';
      ctx.fillText(state.gearLabel || 'D1', 256, 47);

      // Digital speed readout
      const overLimit = state.speedKmh > state.speedLimit + 25;
      ctx.fillStyle = overLimit ? '#ff7066' : '#eef8ff';
      ctx.font = 'bold 46px "Segoe UI", monospace';
      ctx.fillText(String(Math.round(state.speedKmh)), 256, 102);
      ctx.fillStyle = '#7896b4';
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      ctx.fillText('km/h', 256, 122);

      // Status icons directly under km/h (ETC + Lights)
      ctx.fillStyle = this.etcFlashTimer > 0 ? '#b27aff' : '#32d977';
      ctx.font = 'bold 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('ETC', 210, 144);

      ctx.fillStyle = state.highBeam ? '#4ea3ff' : (state.timeMode !== 'day' ? '#32d977' : '#3b5166');
      ctx.textAlign = 'right';
      ctx.fillText(state.highBeam ? 'HI' : 'LO', 302, 144);

      this.gaugeTex.needsUpdate = true;
    }

    // Draw live Car Navi GPS map with upcoming road curvature, nearby traffic, and next IC!
    _drawCarNavi(state) {
      const ctx = this.naviCtx;
      const W = 384, H = 240;
      const Course = Keiyo.CourseData;
      const isNight = state.timeMode === 'night';

      // Map background
      ctx.fillStyle = isNight ? '#0e1929' : '#172638';
      ctx.fillRect(0, 0, W, H);

      // Subtle map grid lines
      ctx.strokeStyle = 'rgba(100,150,200,0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = 44; y < H; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }

      // Draw curved road ribbon ahead in player-heading-up coordinate space!
      const pFrame = Course.getRoadFrame(state.playerS);
      const px = pFrame.x + pFrame.rx * state.playerLat;
      const pz = pFrame.z + pFrame.rz * state.playerLat;
      const scale = 0.42; // px per meter
      const originX = W * 0.5;
      const originY = H - 36;

      const worldToNavi = (wx, wz) => {
        const dx = wx - px;
        const dz = wz - pz;
        // Project onto road right (rx, rz) and forward (tx, tz)
        const rightDist = dx * pFrame.rx + dz * pFrame.rz;
        const fwdDist = dx * pFrame.tx + dz * pFrame.tz;
        return [originX + rightDist * scale, originY - fwdDist * scale];
      };

      // Road outer stroke
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let ds = -40; ds <= 440; ds += 18) {
        const f = Course.getRoadFrame(state.playerS + ds);
        const [nx, ny] = worldToNavi(f.x, f.z);
        if (ds === -40) ctx.moveTo(nx, ny);
        else ctx.lineTo(nx, ny);
      }
      ctx.strokeStyle = '#00a86b'; // Japanese expressway green line on Car Navi!
      ctx.lineWidth = 18;
      ctx.stroke();

      ctx.strokeStyle = '#38f0a8';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Nearby AI traffic blips on Car Navi
      if (state.trafficCars) {
        for (let i = 0; i < state.trafficCars.length; i++) {
          const c = state.trafficCars[i];
          const ds = c.s - state.playerS;
          if (ds > -35 && ds < 400) {
            const f = Course.getRoadFrame(c.s);
            const [cx, cy] = worldToNavi(f.x + f.rx * c.lateral, f.z + f.rz * c.lateral);
            ctx.fillStyle = '#ffbb44';
            ctx.fillRect(cx - 3, cy - 4, 6, 8);
          }
        }
      }

      // Player car triangle icon
      ctx.save();
      ctx.translate(originX, originY);
      ctx.fillStyle = '#32b8ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(9, 9);
      ctx.lineTo(0, 4);
      ctx.lineTo(-9, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Top NEXCO green guidance header bar + Real Municipality Name!
      ctx.fillStyle = '#006e47';
      ctx.fillRect(0, 0, W, 52);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'left';
      const cityText = (state.navInfo && state.navInfo.prev && state.navInfo.prev.city)
        ? state.navInfo.prev.city
        : 'E14 京葉道路';
      ctx.fillText(cityText, 10, 19);

      const nav = state.navInfo;
      if (nav && nav.next) {
        ctx.fillStyle = '#ffe97a';
        ctx.font = 'bold 16px "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
        ctx.fillText(`次: ${nav.next.name}`, 10, 42);

        const distText = nav.distToNext >= 1000
          ? `${(nav.distToNext / 1000).toFixed(1)} km`
          : `${Math.round(nav.distToNext)} m`;
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 21px "Segoe UI", monospace';
        ctx.fillText(distText, W - 10, 38);
      }

      // Speed limit Japanese circular red-ring sign (bottom-left)
      ctx.beginPath();
      ctx.arc(36, H - 34, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#e02424';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#111111';
      ctx.font = 'bold 18px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(state.speedLimit), 36, H - 33);

      // Clock (bottom-right)
      ctx.fillStyle = 'rgba(10,16,26,0.82)';
      ctx.fillRect(W - 82, H - 32, 74, 24);
      ctx.fillStyle = '#d4ecff';
      ctx.font = 'bold 14px "Segoe UI", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(state.clockStr || '14:15', W - 45, H - 20);
      ctx.textBaseline = 'alphabetic';

      this.naviTex.needsUpdate = true;
    }

    // Draw live Rear-View Mirror (sky + road behind + trailing cars' headlights!)
    _drawRearMirror(state) {
      const ctx = this.mirrorCtx;
      const W = 256, H = 84;

      // Sky gradient matching time mode
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.48);
      if (state.timeMode === 'night') {
        sky.addColorStop(0, '#070e1f');
        sky.addColorStop(1, '#1c2b48');
      } else if (state.timeMode === 'sunset') {
        sky.addColorStop(0, '#3a3468');
        sky.addColorStop(1, '#e88b54');
      } else {
        sky.addColorStop(0, '#3a84d6');
        sky.addColorStop(1, '#b8ddf5');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H * 0.5);

      // Road trapezoid behind
      ctx.fillStyle = state.timeMode === 'night' ? '#171b24' : '#353a44';
      ctx.fillRect(0, H * 0.5, W, H * 0.5);

      // Perspective lane lines behind player (mirrored: right lane is on right side of mirror!)
      const horizonY = H * 0.48;
      const latShift = -state.playerLat * 8.5;
      ctx.strokeStyle = 'rgba(235,240,248,0.6)';
      ctx.lineWidth = 2;
      [-5.4, -1.8, 1.8, 5.4].forEach((lx) => {
        const bx = W * 0.5 + lx * 14 + latShift;
        const tx = W * 0.5 + lx * 2.2 + latShift * 0.12;
        ctx.beginPath();
        ctx.moveTo(tx, horizonY);
        ctx.lineTo(bx, H);
        ctx.stroke();
      });

      // Trailing AI cars behind player (distance 4m..110m behind)
      if (state.trafficCars) {
        const behind = [];
        for (let i = 0; i < state.trafficCars.length; i++) {
          const c = state.trafficCars[i];
          const dBehind = state.playerS - c.s;
          if (dBehind > 3 && dBehind < 110) {
            behind.push({ c, d: dBehind });
          }
        }
        behind.sort((a, b) => b.d - a.d); // Far to near

        behind.forEach(({ c, d }) => {
          const t = Math.max(0.08, 1 - d / 110);
          const persp = t * t;
          const cy = horizonY + persp * (H - horizonY - 6);
          const relLat = c.lateral - state.playerLat;
          const cx = W * 0.5 + relLat * (5 + persp * 18);
          const cw = 8 + persp * 34;
          const ch = 6 + persp * 22;

          ctx.fillStyle = state.timeMode === 'night' ? '#1f2633' : '#596778';
          ctx.fillRect(cx - cw * 0.5, cy - ch, cw, ch);

          // Glowing headlights of trailing car!
          ctx.fillStyle = '#fff5cc';
          const hlSize = Math.max(2, cw * 0.14);
          ctx.fillRect(cx - cw * 0.36, cy - ch * 0.38, hlSize, hlSize * 0.7);
          ctx.fillRect(cx + cw * 0.36 - hlSize, cy - ch * 0.38, hlSize, hlSize * 0.7);
        });
      }

      this.mirrorTex.needsUpdate = true;
    }

    resize(w, h) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    update(dt, state) {
      // Sync dynamic FOV with main world camera
      this.camera.fov = state.fov;
      this.camera.updateProjectionMatrix();

      // Rotate 3D steering wheel smoothly (~ ±135 deg)
      this.wheelSpin.rotation.z = -state.steerVisual * 2.35;

      // Subtle head-lag & G-force motion relative to the 3D cockpit
      const rumble = Math.sin(state.time * 48) * (state.speedKmh / 140) * 0.0014;
      const bridgeJolt = state.bridgeBounce || 0;
      this.camera.position.set(
        -state.lateralG * 0.016,
        state.pitchG * 0.012 + rumble + bridgeJolt * 0.018,
        state.accelG * 0.014
      );
      this.camera.rotation.set(
        state.pitchG * 0.025 + state.shakeY,
        -state.steerVisual * 0.032 + state.shakeX,
        -state.lateralG * 0.035
      );

      // Sweeping highway streetlight light across dashboard & steering wheel at sunset/night!
      if (state.timeMode !== 'day') {
        const lampSpacing = 42;
        const phase = ((state.playerS % lampSpacing) + lampSpacing) % lampSpacing / lampSpacing;
        this.streetSweep.position.set(0.35, 0.75, -2.4 + phase * 3.4);
        const bell = Math.sin(phase * Math.PI);
        this.streetSweep.intensity = bell * (state.timeMode === 'night' ? 1.45 : 0.65);
      } else {
        this.streetSweep.intensity = 0;
      }

      // ETC LED flash feedback
      if (this.etcFlashTimer > 0) {
        this.etcFlashTimer -= dt;
        const pulse = Math.floor(this.etcFlashTimer * 8) % 2 === 0;
        this.etcLedMat.color.setHex(pulse ? 0xb56dff : 0x44ff99);
      } else {
        this.etcLedMat.color.setHex(0x22e875);
      }

      // Blind-Spot Monitor (BSM) warning LED on right door mirror
      this.bsmMat.color.setHex(state.rightBlindSpot ? 0xff9d00 : 0x22262e);

      // Update dynamic cockpit displays at ~20–30 Hz (ultra crisp & negligible CPU)
      this.hudTick += dt;
      if (this.hudTick >= 0.045) {
        this.hudTick = 0;
        this._drawGauges(state);
        this._drawCarNavi(state);
        this._drawRearMirror(state);
      }
    }
  }

  Keiyo.DriverCockpit = DriverCockpit;
})(window);
