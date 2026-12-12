// ============================================================================
// js/game.js — 京葉道路 3D DRIVE（iPadマルチタッチ/傾き操作 + PCキーボード完全対応）
// ============================================================================
(function (global) {
  'use strict';

  const Keiyo = (global.KeiyoGame = global.KeiyoGame || {});

  const VIEW_NAMES = ['運転席', 'ワイド', 'ボンネット'];
  const TIME_ORDER = ['day', 'sunset', 'night'];

  class KeiyoDriveGame {
    constructor() {
      this.canvasContainer = document.getElementById('canvas-container');

      // Renderer (capped DPR <= 2 for buttery 60fps on iPad Retina!)
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.autoClear = false;
      this.canvasContainer.appendChild(this.renderer.domElement);

      // World Scene & Camera
      this.worldScene = new THREE.Scene();
      this.worldCamera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.4, 1750);

      // Player Headlights
      this.headlight = new THREE.SpotLight(0xfff5e4, 0, 145, Math.PI * 0.24, 0.55, 1.2);
      this.worldScene.add(this.headlight);
      this.worldScene.add(this.headlight.target);

      // Subsystems
      this.world = new Keiyo.KeiyoWorld(this.worldScene);
      this.traffic = new Keiyo.TrafficManager(this.worldScene);
      this.cockpit = new Keiyo.DriverCockpit();
      this.audio = new Keiyo.SoundEngine();

      // Game State
      this.phase = 'menu'; // 'menu' | 'playing' | 'paused' | 'finished'
      this.helpReturnPhase = 'playing';
      this.mode = 'cruise';
      this.timeMode = 'day';
      this.lap = 1;

      // Player Vehicle Physics State
      this.playerS = 25;
      this.playerLat = 0.0;
      this.speedKmh = 46;
      this.steerInput = 0;
      this.steerVisual = 0;
      this.latVel = 0;
      this.rpm = 1600;
      this.gear = 2;
      this.blinker = 0;
      this.blinkerAutoTimer = 0;
      this.highBeamTimer = 0;
      this.invulnTimer = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;
      this.bridgeJointIdx = -1;
      this.bridgeBounce = 0;

      // iPad / Touch Assist State
      this.cruiseControl = false;
      this.touchPanelVisible = true; // iPad-first: ready out of the box on iPad & clickable on PC!
      this.sliderSteer = 0;
      this.sliderPointerId = null;
      this.gyroEnabled = false;
      this.gyroSteer = 0;

      // G-force / camera dynamics
      this.lateralG = 0;
      this.accelG = 0;
      this.pitchG = 0;
      this.prevSpeedKmh = 46;

      // Telemetry & Scoring
      this.elapsedTime = 0;
      this.runTime = 0;
      this.score = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.cleanPasses = 0;
      this.collisions = 0;
      this.maxSpeedKmh = 0;
      this.speedSum = 0;
      this.speedSamples = 0;
      this.etcPassed = false;
      this.etcResultText = '未通過';
      this.lastCheckpointIdx = 0;

      // Attract-mode live background camera along Edogawa Bridge
      this.demoS = 800;

      // Input state (multi-touch pointer sets for iPad!)
      this.keys = {};
      this.touchControls = { left: false, right: false, accel: false, brake: false, horn: false };

      this._cacheDOM();
      this._applyGeneratedHeroArt();
      this._bindEvents();
      this.setTimeOfDay('day');
      this.traffic.reset(this.demoS);

      this.lastTime = performance.now();
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);
    }

    _cacheDOM() {
      this.dom = {
        heroBanner: document.getElementById('hero-banner'),
        startOverlay: document.getElementById('start-overlay'),
        helpOverlay: document.getElementById('help-overlay'),
        pauseOverlay: document.getElementById('pause-overlay'),
        finishOverlay: document.getElementById('finish-overlay'),
        hudTop: document.getElementById('hud-top'),
        touchBar: document.getElementById('touch-controls'),
        keyHint: document.getElementById('key-hint'),

        // Top HUD readouts
        sectionLabel: document.getElementById('hud-section'),
        cityLabel: document.getElementById('hud-city'),
        distText: document.getElementById('hud-dist'),
        progressFill: document.getElementById('hud-progress-fill'),
        scoreVal: document.getElementById('hud-score'),
        comboBadge: document.getElementById('hud-combo'),
        timeVal: document.getElementById('hud-time'),
        modeBadge: document.getElementById('hud-mode-badge'),
        toastArea: document.getElementById('toast-area'),

        // Quick HUD buttons
        btnCam: document.getElementById('btn-cam'),
        btnTime: document.getElementById('btn-time'),
        btnMute: document.getElementById('btn-mute'),
        btnTouchToggle: document.getElementById('btn-touch-toggle'),
        btnHelp: document.getElementById('btn-help'),
        btnPause: document.getElementById('btn-pause'),

        // Touch controls elements
        tcSteerWrap: document.getElementById('tc-steer-wrap'),
        tcSteerSlider: document.getElementById('tc-steer-slider'),
        tcSteerKnob: document.getElementById('tc-steer-knob'),
        tcGyroBox: document.getElementById('tc-gyro-box'),
        tcGyroDot: document.getElementById('tc-gyro-dot'),
        tcGyroToggle: document.getElementById('tc-gyro-toggle'),
        btnGyroOff: document.getElementById('btn-gyro-off'),
        tcCruise: document.getElementById('tc-cruise'),
        tcBlinkL: document.getElementById('tc-blink-l'),
        tcBlinkR: document.getElementById('tc-blink-r'),
        tcPass: document.getElementById('tc-pass'),

        // Title screen buttons & tabs
        btnStart: document.getElementById('btn-start'),
        modeBtns: document.querySelectorAll('[data-mode]'),
        timeBtns: document.querySelectorAll('[data-time]'),
        tabBtns: document.querySelectorAll('[data-tab]'),

        // Help / Pause / Finish buttons
        btnHelpClose: document.getElementById('btn-help-close'),
        btnHelpResume: document.getElementById('btn-help-resume'),
        btnOpenHelpPause: document.getElementById('btn-open-help-pause'),
        btnResume: document.getElementById('btn-resume'),
        btnRestartPause: document.getElementById('btn-restart-pause'),
        btnBackMenuPause: document.getElementById('btn-menu-pause'),

        finRank: document.getElementById('fin-rank'),
        finScore: document.getElementById('fin-score'),
        finTime: document.getElementById('fin-time'),
        finAvgSpd: document.getElementById('fin-avg-spd'),
        finMaxSpd: document.getElementById('fin-max-spd'),
        finPasses: document.getElementById('fin-passes'),
        finEtc: document.getElementById('fin-etc'),
        finCollisions: document.getElementById('fin-collisions'),
        btnReplay: document.getElementById('btn-replay'),
        btnEndlessGo: document.getElementById('btn-endless-go'),
        btnBackMenuFin: document.getElementById('btn-menu-fin')
      };
    }

    _applyGeneratedHeroArt() {
      if (this.dom.heroBanner && Keiyo.ASSETS && Keiyo.ASSETS.titleHero) {
        this.dom.heroBanner.style.backgroundImage = `url("${Keiyo.ASSETS.titleHero}")`;
      }
    }

    _bindEvents() {
      // Prevent iOS Safari accidental pinch-zoom gestures
      document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

      window.addEventListener('resize', () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.renderer.setSize(w, h);
        this.worldCamera.aspect = w / h;
        this.worldCamera.updateProjectionMatrix();
        this.cockpit.resize(w, h);
      });

      // PC Keyboard Controls
      window.addEventListener('keydown', (e) => {
        const code = e.code;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
          e.preventDefault();
        }
        const wasDown = !!this.keys[code];
        this.keys[code] = true;

        if (!wasDown) {
          if (code === 'Escape' || code === 'KeyP') {
            if (!this.dom.helpOverlay.classList.contains('hidden')) this.closeHelp();
            else if (this.phase === 'playing') this.pauseGame();
            else if (this.phase === 'paused') this.resumeGame();
          } else if (code === 'KeyI') {
            if (!this.dom.helpOverlay.classList.contains('hidden')) this.closeHelp();
            else if (this.phase === 'playing' || this.phase === 'paused') this.openHelp();
          } else if (code === 'KeyC' && this.phase === 'playing') {
            this.cycleViewMode();
          } else if (code === 'KeyT') {
            this.cycleTimeOfDay();
          } else if (code === 'KeyM') {
            this.toggleMute();
          } else if (code === 'KeyR' && this.phase === 'playing') {
            this.toggleCruise();
          } else if (code === 'KeyQ' && this.phase === 'playing') {
            this.setBlinker(this.blinker === -1 ? 0 : -1);
          } else if (code === 'KeyE' && this.phase === 'playing') {
            this.setBlinker(this.blinker === 1 ? 0 : 1);
          } else if (code === 'KeyF' && this.phase === 'playing') {
            this.triggerPassingFlash();
          } else if (code === 'KeyH' && this.phase === 'playing') {
            this.traffic.alertCarAhead(this.playerS, this.playerLat);
          } else if (code === 'Enter' && this.phase === 'menu') {
            this.startGame();
          }
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      // Title screen tabs (iPad Guide / PC Guide / Real Route)
      this.dom.tabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.tab;
          this.dom.tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
          document.querySelectorAll('.tab-panel').forEach((p) => {
            p.classList.toggle('active', p.id === `tab-${id}`);
          });
        });
      });

      // Mode & Time selectors
      this.dom.modeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          this.mode = btn.dataset.mode;
          this.dom.modeBtns.forEach((b) => b.classList.toggle('active', b === btn));
        });
      });

      this.dom.timeBtns.forEach((btn) => {
        btn.addEventListener('click', () => this.setTimeOfDay(btn.dataset.time));
      });

      // Main menu / pause / help / finish actions
      this.dom.btnStart.addEventListener('click', () => this.startGame());
      this.dom.btnResume.addEventListener('click', () => this.resumeGame());
      this.dom.btnRestartPause.addEventListener('click', () => this.startGame());
      this.dom.btnBackMenuPause.addEventListener('click', () => this.returnToMenu());
      this.dom.btnReplay.addEventListener('click', () => this.startGame());
      this.dom.btnEndlessGo.addEventListener('click', () => {
        this.mode = 'endless';
        this.startGame();
      });
      this.dom.btnBackMenuFin.addEventListener('click', () => this.returnToMenu());

      // Help Guide modal triggers
      this.dom.btnHelp.addEventListener('click', () => this.openHelp());
      this.dom.btnOpenHelpPause.addEventListener('click', () => this.openHelp());
      this.dom.btnHelpClose.addEventListener('click', () => this.closeHelp());
      this.dom.btnHelpResume.addEventListener('click', () => this.closeHelp());

      // HUD quick buttons
      this.dom.btnCam.addEventListener('click', () => this.cycleViewMode());
      this.dom.btnTime.addEventListener('click', () => this.cycleTimeOfDay());
      this.dom.btnMute.addEventListener('click', () => this.toggleMute());
      this.dom.btnPause.addEventListener('click', () => {
        if (this.phase === 'playing') this.pauseGame();
      });
      this.dom.btnTouchToggle.addEventListener('click', () => {
        this.touchPanelVisible = !this.touchPanelVisible;
        this._syncTouchPanelVisibility();
      });

      // Multi-touch hold buttons (supports independent left & right thumbs simultaneously on iPad!)
      const bindMultiHold = (id, keyName, onPress) => {
        const el = document.getElementById(id);
        if (!el) return;
        const activePointers = new Set();

        const updateState = () => {
          const isDown = activePointers.size > 0;
          this.touchControls[keyName] = isDown;
          el.classList.toggle('pressed', isDown);
        };

        el.addEventListener('pointerdown', (ev) => {
          ev.preventDefault();
          this.audio.init();
          activePointers.add(ev.pointerId);
          try { el.setPointerCapture(ev.pointerId); } catch (_) {}
          updateState();
          if (onPress) onPress();
        });

        const release = (ev) => {
          activePointers.delete(ev.pointerId);
          updateState();
        };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
        el.addEventListener('lostpointercapture', release);
      };

      bindMultiHold('tc-left', 'left');
      bindMultiHold('tc-right', 'right');
      bindMultiHold('tc-accel', 'accel');
      bindMultiHold('tc-brake', 'brake', () => {
        if (this.cruiseControl) this.setCruise(false);
      });
      bindMultiHold('tc-horn', 'horn', () => {
        if (this.phase === 'playing') this.traffic.alertCarAhead(this.playerS, this.playerLat);
      });

      // Analog Swipe Steering Slider (smooth continuous steering on iPad & PC mouse drag!)
      const slider = this.dom.tcSteerSlider;
      const updateSliderFromClientX = (clientX) => {
        const rect = slider.getBoundingClientRect();
        const rel = ((clientX - rect.left) / rect.width) * 2 - 1; // -1..+1
        this.sliderSteer = Math.max(-1, Math.min(1, rel));
        const maxShift = (rect.width - 58) * 0.5;
        this.dom.tcSteerKnob.style.transform = `translateX(${(this.sliderSteer * maxShift).toFixed(1)}px)`;
      };

      slider.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        this.audio.init();
        this.sliderPointerId = ev.pointerId;
        try { slider.setPointerCapture(ev.pointerId); } catch (_) {}
        updateSliderFromClientX(ev.clientX);
      });

      slider.addEventListener('pointermove', (ev) => {
        if (ev.pointerId !== this.sliderPointerId) return;
        ev.preventDefault();
        updateSliderFromClientX(ev.clientX);
      });

      const endSlider = (ev) => {
        if (ev.pointerId !== this.sliderPointerId) return;
        this.sliderPointerId = null;
        this.sliderSteer = 0;
        this.dom.tcSteerKnob.style.transform = 'translateX(0px)';
      };
      slider.addEventListener('pointerup', endSlider);
      slider.addEventListener('pointercancel', endSlider);
      slider.addEventListener('lostpointercapture', endSlider);

      // Left quick switches (Blinkers & Passing)
      this.dom.tcBlinkL.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.setBlinker(this.blinker === -1 ? 0 : -1);
      });
      this.dom.tcBlinkR.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.setBlinker(this.blinker === 1 ? 0 : 1);
      });
      this.dom.tcPass.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.phase === 'playing') this.triggerPassingFlash();
      });

      // Cruise Control & Gyro Tilt Toggle
      this.dom.tcCruise.addEventListener('click', () => this.toggleCruise());
      this.dom.tcGyroToggle.addEventListener('click', () => this.toggleGyro());
      this.dom.btnGyroOff.addEventListener('click', () => this.disableGyro());

      // DeviceOrientation listener for iPad Tilt Steering
      window.addEventListener('deviceorientation', (ev) => {
        if (!this.gyroEnabled) return;
        const isLandscape = window.innerWidth >= window.innerHeight;
        let tiltDeg = 0;
        if (isLandscape) {
          // Landscape iPad: beta tilts left/right; sign depends on orientation angle
          const angle = (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number')
            ? window.screen.orientation.angle
            : (typeof window.orientation === 'number' ? window.orientation : 90);
          const sign = (angle === 270 || angle === -90) ? -1 : 1;
          tiltDeg = (ev.beta || 0) * sign;
        } else {
          tiltDeg = ev.gamma || 0;
        }
        // Comfortable deadzone ±3 deg, full lock at ±24 deg
        const abs = Math.abs(tiltDeg);
        if (abs < 3) {
          this.gyroSteer = 0;
        } else {
          this.gyroSteer = Math.sign(tiltDeg) * Math.min(1, (abs - 3) / 21);
        }
        if (this.dom.tcGyroDot) {
          this.dom.tcGyroDot.style.left = `${(50 + this.gyroSteer * 44).toFixed(1)}%`;
        }
      });
    }

    _syncTouchPanelVisibility() {
      const showTouch = this.touchPanelVisible && this.phase === 'playing';
      this.dom.touchBar.classList.toggle('hidden', !showTouch);
      this.dom.keyHint.classList.toggle('hidden', showTouch || this.phase !== 'playing');
      this.dom.btnTouchToggle.classList.toggle('active', this.touchPanelVisible);
    }

    async toggleGyro() {
      if (this.gyroEnabled) {
        this.disableGyro();
        return;
      }
      if (typeof DeviceOrientationEvent === 'undefined') {
        this.showToast('この端末では傾きセンサーが利用できません', 'warn');
        return;
      }
      // iOS 13+ / iPadOS Safari permission prompt!
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        try {
          const perm = await DeviceOrientationEvent.requestPermission();
          if (perm !== 'granted') {
            this.showToast('傾きセンサーの許可が必要です', 'warn');
            return;
          }
        } catch (err) {
          this.showToast('傾きセンサー許可に失敗しました（HTTPS環境が必要）', 'warn');
          return;
        }
      }
      this.gyroEnabled = true;
      this.gyroSteer = 0;
      this.dom.tcSteerWrap.classList.add('hidden');
      this.dom.tcGyroBox.classList.remove('hidden');
      this.dom.tcGyroToggle.classList.add('active');
      this.showToast('iPad 傾きステアリング ON！ 本体を傾けてハンドル操作', 'info');
    }

    disableGyro() {
      this.gyroEnabled = false;
      this.gyroSteer = 0;
      this.dom.tcSteerWrap.classList.remove('hidden');
      this.dom.tcGyroBox.classList.add('hidden');
      this.dom.tcGyroToggle.classList.remove('active');
      this.showToast('タッチステアリングに戻しました', 'info');
    }

    setCruise(on) {
      this.cruiseControl = on;
      this.dom.tcCruise.classList.toggle('active', on);
      this.dom.tcCruise.textContent = on ? '🛣️ クルーズ ON' : '🛣️ クルーズ OFF';
    }

    toggleCruise() {
      this.setCruise(!this.cruiseControl);
      this.showToast(
        this.cruiseControl
          ? 'オートクルーズ ON（制限速度に合わせて自動巡航）'
          : 'オートクルーズ OFF',
        'info'
      );
    }

    openHelp() {
      if (this.phase === 'playing') {
        this.helpReturnPhase = 'playing';
        this.phase = 'paused';
        this.audio.setHorn(false);
      } else {
        this.helpReturnPhase = this.phase;
      }
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.helpOverlay.classList.remove('hidden');
    }

    closeHelp() {
      this.dom.helpOverlay.classList.add('hidden');
      if (this.helpReturnPhase === 'playing') {
        this.resumeGame();
      } else if (this.helpReturnPhase === 'paused') {
        this.dom.pauseOverlay.classList.remove('hidden');
      }
    }

    setTimeOfDay(mode) {
      this.timeMode = mode;
      const preset = this.world.setTimeOfDay(mode);
      this.cockpit.syncAtmosphere(mode);

      this.dom.timeBtns.forEach((b) => b.classList.toggle('active', b.dataset.time === mode));
      if (this.dom.btnTime) {
        const icon = mode === 'day' ? '☀️ 昼' : (mode === 'sunset' ? '🌅 夕' : '🌙 夜');
        this.dom.btnTime.textContent = icon;
      }
      if (this.phase === 'playing') {
        this.showToast(`時間帯変更: ${preset.name}`, 'info');
      }
    }

    cycleTimeOfDay() {
      const idx = (TIME_ORDER.indexOf(this.timeMode) + 1) % TIME_ORDER.length;
      this.setTimeOfDay(TIME_ORDER[idx]);
    }

    cycleViewMode() {
      const next = (this.cockpit.viewMode + 1) % 3;
      this.cockpit.setViewMode(next);
      this.dom.btnCam.textContent = `📷 ${VIEW_NAMES[next]}`;
      this.showToast(`視点: ${VIEW_NAMES[next]}`, 'info');
    }

    toggleMute() {
      const muted = this.audio.toggleMute();
      this.dom.btnMute.textContent = muted ? '🔇' : '🔊';
    }

    setBlinker(dir) {
      this.blinker = dir;
      this.blinkerAutoTimer = dir !== 0 ? 4.5 : 0;
      this.dom.tcBlinkL.classList.toggle('active', dir < 0);
      this.dom.tcBlinkR.classList.toggle('active', dir > 0);
    }

    triggerPassingFlash() {
      this.highBeamTimer = 0.55;
      this.traffic.alertCarAhead(this.playerS, this.playerLat);
      this.showToast('パッシング！ 前方車両へ合図', 'info');
    }

    startGame() {
      this.audio.init();

      this.phase = 'playing';
      this.lap = 1;
      this.playerS = 25;
      this.playerLat = 0.0;
      this.speedKmh = 46;
      this.prevSpeedKmh = 46;
      this.steerInput = 0;
      this.steerVisual = 0;
      this.latVel = 0;
      this.setBlinker(0);
      this.setCruise(false);
      this.highBeamTimer = 0;
      this.invulnTimer = 0;
      this.shakeTimer = 0;
      this.bridgeJointIdx = -1;

      this.runTime = 0;
      this.score = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.cleanPasses = 0;
      this.collisions = 0;
      this.maxSpeedKmh = 0;
      this.speedSum = 0;
      this.speedSamples = 0;
      this.etcPassed = false;
      this.etcResultText = '未通過';
      this.lastCheckpointIdx = 0;

      this.traffic.reset(this.playerS);
      this.dom.startOverlay.classList.add('hidden');
      this.dom.helpOverlay.classList.add('hidden');
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.finishOverlay.classList.add('hidden');
      this.dom.hudTop.classList.remove('hidden');
      this.dom.modeBadge.textContent = this.mode === 'endless' ? 'ENDLESS 周回' : 'E14 下り全線';
      this._syncTouchPanelVisibility();

      this.showToast('東京都江戸川区 篠崎IC 合流 — 蘇我ICへ出発！', 'checkpoint');
    }

    pauseGame() {
      this.phase = 'paused';
      this.dom.pauseOverlay.classList.remove('hidden');
      this.audio.setHorn(false);
    }

    resumeGame() {
      this.phase = 'playing';
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.helpOverlay.classList.add('hidden');
      this._syncTouchPanelVisibility();
      this.lastTime = performance.now();
    }

    returnToMenu() {
      this.phase = 'menu';
      this.audio.setHorn(false);
      this.setCruise(false);
      this.dom.pauseOverlay.classList.add('hidden');
      this.dom.helpOverlay.classList.add('hidden');
      this.dom.finishOverlay.classList.add('hidden');
      this.dom.hudTop.classList.add('hidden');
      this.dom.touchBar.classList.add('hidden');
      this.dom.keyHint.classList.add('hidden');
      this.dom.startOverlay.classList.remove('hidden');
      this.demoS = 800;
      this.traffic.reset(this.demoS);
    }

    finishDrive() {
      this.phase = 'finished';
      this.audio.setHorn(false);
      this.audio.playETCChime(true);
      this.dom.touchBar.classList.add('hidden');
      this.dom.keyHint.classList.add('hidden');

      const avgSpd = this.speedSamples > 0 ? Math.round(this.speedSum / this.speedSamples) : 0;
      let rank = 'B';
      if (this.collisions === 0 && this.score >= 4400) rank = 'S';
      else if (this.collisions <= 1 && this.score >= 3000) rank = 'A';
      else if (this.collisions <= 3 && this.score >= 1600) rank = 'B';
      else rank = 'C';

      this.dom.finRank.textContent = rank;
      this.dom.finRank.className = `rank-badge rank-${rank.toLowerCase()}`;
      this.dom.finScore.textContent = `${Math.round(this.score).toLocaleString()} pt`;
      this.dom.finTime.textContent = this._formatTime(this.runTime);
      this.dom.finAvgSpd.textContent = `${avgSpd} km/h`;
      this.dom.finMaxSpd.textContent = `${Math.round(this.maxSpeedKmh)} km/h`;
      this.dom.finPasses.textContent = `${this.cleanPasses} 回`;
      this.dom.finEtc.textContent = this.etcResultText;
      this.dom.finCollisions.textContent = `${this.collisions} 回`;

      this.dom.finishOverlay.classList.remove('hidden');
    }

    showToast(text, type) {
      const el = document.createElement('div');
      el.className = `toast toast-${type || 'info'}`;
      el.textContent = text;
      this.dom.toastArea.appendChild(el);

      // Keep at most 2 compact translucent notifications so forward view always stays clear
      while (this.dom.toastArea.children.length > 2) {
        this.dom.toastArea.removeChild(this.dom.toastArea.firstChild);
      }

      const duration = (type === 'checkpoint' || type === 'etc') ? 2200 : 1750;
      setTimeout(() => {
        el.classList.add('fade-out');
        setTimeout(() => {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 340);
      }, duration);
    }

    _formatTime(sec) {
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      const d = Math.floor((sec % 1) * 10);
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
    }

    _getClockString() {
      const p = this.world.getTimePreset();
      const totalMin = p.clockBase + Math.floor(this.runTime / 15);
      const hh = Math.floor(totalMin / 60) % 24;
      const mm = totalMin % 60;
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }

    // =========================================================================
    // Physics & Gameplay Step
    // =========================================================================
    _updatePlaying(dt) {
      const Course = Keiyo.CourseData;
      this.runTime += dt;

      // Combine PC keyboard + iPad multi-touch pedals + Auto-Cruise
      let accel = (this.keys.KeyW || this.keys.ArrowUp || this.touchControls.accel) ? 1 : 0;
      const brake = (this.keys.KeyS || this.keys.ArrowDown || this.touchControls.brake) ? 1 : 0;
      const hardBrake = this.keys.Space ? 1 : 0;

      if ((brake || hardBrake) && this.cruiseControl) {
        this.setCruise(false);
      }

      // Auto-Cruise holds comfortable road speed limit (+10km/h on open stretches, 52km/h at toll!)
      let cruiseBrake = 0;
      if (this.cruiseControl && !accel && !brake && !hardBrake) {
        const limit = Course.getSpeedLimit(this.playerS);
        const targetCruise = limit === 40 ? 52 : (limit + 8);
        if (this.speedKmh < targetCruise - 1.5) accel = 0.72;
        else if (this.speedKmh > targetCruise + 4) cruiseBrake = 0.45;
      }

      const left = (this.keys.KeyA || this.keys.ArrowLeft || this.touchControls.left) ? 1 : 0;
      const right = (this.keys.KeyD || this.keys.ArrowRight || this.touchControls.right) ? 1 : 0;
      const horn = !!(this.keys.KeyH || this.touchControls.horn);
      this.audio.setHorn(horn);

      // Steering Priority: Swipe Slider / Keyboard & Buttons / Gyro Tilt
      let rawSteer = right - left;
      if (Math.abs(this.sliderSteer) > 0.02) {
        rawSteer = this.sliderSteer;
      } else if (this.gyroEnabled && rawSteer === 0) {
        rawSteer = this.gyroSteer;
      }

      const steerRate = rawSteer !== 0 ? 5.6 : 7.8;
      this.steerInput += (rawSteer - this.steerInput) * Math.min(1, dt * steerRate);
      this.steerVisual += (this.steerInput - this.steerVisual) * Math.min(1, dt * 10);

      // Blinker auto-cancel
      if (this.blinkerAutoTimer > 0) {
        this.blinkerAutoTimer -= dt;
        if (this.blinkerAutoTimer <= 0) this.setBlinker(0);
      }

      if (this.highBeamTimer > 0) this.highBeamTimer -= dt;
      if (this.invulnTimer > 0) this.invulnTimer -= dt;
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      const frame = Course.getRoadFrame(this.playerS);

      // Longitudinal physics
      const maxSpeed = 162;
      let accelKmhPerSec = 0;
      if (accel > 0) {
        const factor = Math.max(0.18, 1 - (this.speedKmh / (maxSpeed + 18)));
        accelKmhPerSec += 34 * factor * accel;
      } else {
        accelKmhPerSec -= 5.2;
      }
      if (brake) accelKmhPerSec -= 58;
      if (cruiseBrake > 0) accelKmhPerSec -= 36 * cruiseBrake;
      if (hardBrake) accelKmhPerSec -= 82;

      accelKmhPerSec -= (this.speedKmh * this.speedKmh) * 0.00042;
      accelKmhPerSec -= Math.sin(frame.pitch) * 18;

      this.prevSpeedKmh = this.speedKmh;
      this.speedKmh = Math.max(0, Math.min(maxSpeed, this.speedKmh + accelKmhPerSec * dt));
      const speedMs = this.speedKmh / 3.6;

      // 6-Speed AT RPM
      const gearBounds = [0, 28, 54, 82, 110, 138, 175];
      let g = 1;
      for (let i = 1; i <= 6; i++) {
        if (this.speedKmh >= gearBounds[i - 1]) g = i;
      }
      this.gear = g;
      const gMin = gearBounds[g - 1];
      const gMax = gearBounds[g];
      const gFrac = Math.max(0, Math.min(1, (this.speedKmh - gMin) / (gMax - gMin)));
      const targetRpm = 900 + (g === 1 ? gFrac * 5100 : (1450 + gFrac * 4400)) + accel * 350;
      this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 8);

      this.playerS += speedMs * dt;

      // Lateral movement
      const speedSteerAuthority = Math.min(1, this.speedKmh / 18);
      const steerLatVel = this.steerInput * (4.3 + Math.min(this.speedKmh, 115) * 0.056) * speedSteerAuthority;
      const curveDrift = -frame.curvature * speedMs * speedMs * 0.16;
      const targetLatVel = steerLatVel + curveDrift;

      this.latVel += (targetLatVel - this.latVel) * Math.min(1, dt * 11);
      this.playerLat += this.latVel * dt;

      // Guardrail bounds
      const bounds = Course.getRoadBounds(this.playerS);
      const carHalfW = 0.92;
      const minLat = bounds.leftEdge + carHalfW + 0.18;
      const maxLat = bounds.rightEdge - carHalfW - 0.18;

      if (this.playerLat < minLat) {
        this.playerLat = minLat;
        if (this.latVel < -1.5) {
          this.audio.playCollision(false);
          this._triggerShake(0.18, 0.025);
        }
        this.latVel = Math.max(0, this.latVel * -0.2);
        this.speedKmh = Math.max(15, this.speedKmh - 26 * dt);
      } else if (this.playerLat > maxLat) {
        this.playerLat = maxLat;
        if (this.latVel > 1.5) {
          this.audio.playCollision(false);
          this._triggerShake(0.18, 0.025);
        }
        this.latVel = Math.min(0, this.latVel * -0.2);
        this.speedKmh = Math.max(15, this.speedKmh - 26 * dt);
      }

      // Funabashi Toll Gate (s = 5100m)
      this._checkTollGate();

      // Edogawa Bridge expansion joints
      this.bridgeBounce *= Math.max(0, 1 - dt * 14);
      if (this.playerS >= 880 && this.playerS <= 1420 && this.speedKmh > 25) {
        const jIdx = Math.floor((this.playerS - 880) / 26);
        if (jIdx !== this.bridgeJointIdx) {
          this.bridgeJointIdx = jIdx;
          this.bridgeBounce = 0.8;
          this.audio.playBridgeJoint();
        }
      }

      // Traffic interactions
      this._checkTrafficInteractions(dt);

      // Score & Telemetry
      this.score += (speedMs * dt) * 0.14;
      if (this.speedKmh > this.maxSpeedKmh) this.maxSpeedKmh = this.speedKmh;
      this.speedSum += this.speedKmh;
      this.speedSamples++;

      this._checkCheckpoints();

      // G-forces
      const rawLatG = Math.max(-1, Math.min(1, (this.latVel * 0.12) + frame.curvature * speedMs * 2.2));
      const rawAccelG = Math.max(-1, Math.min(1, (this.speedKmh - this.prevSpeedKmh) / Math.max(dt, 0.001) * 0.022));
      this.lateralG += (rawLatG - this.lateralG) * Math.min(1, dt * 7);
      this.accelG += (rawAccelG - this.accelG) * Math.min(1, dt * 8);
      this.pitchG += (-rawAccelG * 0.85 - this.pitchG) * Math.min(1, dt * 8);

      // Finish / Endless loop at 蘇我IC (14,000m)
      if (this.playerS >= Course.ROUTE_LENGTH) {
        if (this.mode === 'cruise') {
          this.score += 1000;
          this.finishDrive();
          return;
        } else {
          this.lap++;
          this.playerS = 25;
          this.lastCheckpointIdx = 0;
          this.etcPassed = false;
          this.traffic.reset(this.playerS);
          this.cycleTimeOfDay();
          this.score += 1200;
          this.showToast(`蘇我IC通過！ 周回 ${this.lap} 周目スタート (+1200pt)`, 'checkpoint');
          this.audio.playETCChime(true);
        }
      }

      this.audio.update(this.speedKmh, this.rpm, accel, this.blinker, this.elapsedTime, false);
    }

    _checkTollGate() {
      const tc = this.world.tollConfig;
      const ds = Math.abs(this.playerS - tc.s);

      if (ds < tc.halfLength) {
        for (let i = 0; i < tc.islandX.length; i++) {
          const ix = tc.islandX[i];
          const minDist = tc.islandHalfWidth + 0.82;
          const diff = this.playerLat - ix;
          if (Math.abs(diff) < minDist) {
            this.playerLat = ix + (diff >= 0 ? minDist : -minDist);
            this.latVel = 0;
            if (this.invulnTimer <= 0) {
              this.speedKmh = Math.max(18, this.speedKmh * 0.45);
              this.collisions++;
              this.combo = 0;
              this.invulnTimer = 1.2;
              this.audio.playCollision(true);
              this._triggerShake(0.35, 0.055);
              this.showToast('料金所アイランド接触！ レーン中央を走行してください', 'warn');
            }
          }
        }
      }

      if (!this.etcPassed && this.playerS >= tc.s + 1.5) {
        this.etcPassed = true;
        let bestLane = tc.lanes[0];
        let bestDist = 999;
        tc.lanes.forEach((l) => {
          const d = Math.abs(this.playerLat - l.x);
          if (d < bestDist) { bestDist = d; bestLane = l; }
        });

        this.cockpit.triggerETCFlash();
        if (bestLane.isETC) {
          if (this.speedKmh <= 75) {
            this.score += 600;
            this.etcResultText = 'ETC PERFECT (+600pt)';
            this.audio.playETCChime(true);
            this.showToast('ピンポーン♪ 船橋本線料金所 ETC安全通過！ +600pt', 'etc');
          } else {
            this.score += 250;
            this.etcResultText = 'ETC通過・速度注意 (+250pt)';
            this.audio.playETCChime(false);
            this.showToast('ETC通過 (+250pt) — 次回は減速通過を推奨！', 'etc');
          }
        } else {
          this.score += 350;
          this.etcResultText = '一般レーン通過 (+350pt)';
          this.audio.playETCChime(true);
          this.showToast('船橋本線料金所 一般レーン通過！ +350pt', 'checkpoint');
        }
      }
    }

    _checkTrafficInteractions(dt) {
      const cars = this.traffic.cars;
      const playerHalfL = 2.25;
      const playerHalfW = 0.88;
      let rightBlindSpot = false;

      for (let i = 0; i < cars.length; i++) {
        const c = cars[i];
        const ds = c.s - this.playerS;
        const dLat = c.lateral - this.playerLat;

        if (dLat > 1.6 && dLat < 4.8 && ds > -8.5 && ds < 3.5) {
          rightBlindSpot = true;
        }

        const hitL = playerHalfL + c.arch.l * 0.48;
        const hitW = playerHalfW + c.arch.w * 0.46;

        if (Math.abs(ds) < hitL && Math.abs(dLat) < hitW) {
          if (this.invulnTimer <= 0) {
            this.collisions++;
            this.combo = 0;
            this.score = Math.max(0, this.score - 200);
            this.invulnTimer = 1.4;
            this.audio.playCollision(true);
            this._triggerShake(0.42, 0.068);
            this.showToast(`${c.arch.name}と接触！ (-200pt)`, 'warn');

            if (Math.abs(ds) > hitL * 0.55) {
              this.speedKmh = Math.max(15, Math.min(this.speedKmh * 0.45, c.speedKmh - 10));
              this.playerS = c.s - hitL - 0.5;
            } else {
              const pushDir = dLat >= 0 ? -1 : 1;
              this.playerLat += pushDir * 1.15;
              this.latVel = pushDir * 2.5;
              this.speedKmh = Math.max(20, this.speedKmh * 0.72);
            }
          }
        } else if (!c.passedNearMiss && ds < -3.0 && ds > -14.0 && Math.abs(dLat) < hitW + 1.55) {
          c.passedNearMiss = true;
          if (this.speedKmh >= 65 && this.invulnTimer <= 0) {
            this.cleanPasses++;
            this.combo++;
            this.comboTimer = 7.5;
            const pts = 120 + Math.min(this.combo - 1, 6) * 40;
            this.score += pts;
            this.audio.playNearMiss(this.combo);
            const msg = this.combo >= 2
              ? `華麗な追い越し x${this.combo}! +${pts}pt`
              : `クリーンパス! +${pts}pt`;
            this.showToast(msg, 'bonus');
          }
        }
      }

      this.rightBlindSpot = rightBlindSpot;
    }

    _checkCheckpoints() {
      const landmarks = Keiyo.CourseData.LANDMARKS;
      for (let i = this.lastCheckpointIdx + 1; i < landmarks.length; i++) {
        const lm = landmarks[i];
        if (this.playerS >= lm.s && lm.type !== 'goal') {
          this.lastCheckpointIdx = i;
          if (lm.type !== 'toll') {
            this.score += 300;
            this.audio.playCheckpoint();
            this.showToast(`通過: ${lm.name}【${lm.city}】 +300pt`, 'checkpoint');
          }
        }
      }
    }

    _triggerShake(duration, mag) {
      this.shakeTimer = Math.max(this.shakeTimer, duration);
      this.shakeMag = Math.max(this.shakeMag, mag);
    }

    // =========================================================================
    // Camera, Lighting & HUD Synchronization
    // =========================================================================
    _updateCameraAndRender(dt) {
      const Course = Keiyo.CourseData;
      const activeS = this.phase === 'menu' ? this.demoS : this.playerS;
      const activeLat = this.phase === 'menu' ? 0.0 : this.playerLat;
      const activeSpeed = this.phase === 'menu' ? 78 : this.speedKmh;

      const frame = Course.getRoadFrame(activeS);
      const eyeOffset = this.cockpit.viewMode === 2 ? 0.0 : 0.34;
      const eyeHeight = this.cockpit.viewMode === 2 ? 1.15 : 1.26;

      let shakeX = 0, shakeY = 0;
      if (this.shakeTimer > 0) {
        this.shakeTimer = Math.max(0, this.shakeTimer - dt);
        const s = this.shakeMag * (this.shakeTimer * 2.5);
        shakeX = (Math.random() * 2 - 1) * s;
        shakeY = (Math.random() * 2 - 1) * s;
      }

      const camX = frame.x + frame.rx * (activeLat + eyeOffset);
      const camY = frame.y + eyeHeight + this.bridgeBounce * 0.04;
      const camZ = frame.z + frame.rz * (activeLat + eyeOffset);

      this.worldCamera.position.set(camX, camY, camZ);

      const fov = 63 + Math.min(1, activeSpeed / 150) * 11;
      this.worldCamera.fov = fov;
      this.worldCamera.updateProjectionMatrix();

      const steerYaw = this.phase === 'menu' ? 0 : (-this.steerVisual * 0.055);
      const roll = this.phase === 'menu' ? 0 : (-this.lateralG * 0.024);
      const pitch = frame.pitch + (this.phase === 'menu' ? 0 : (this.pitchG * 0.018)) + shakeY;

      this.worldCamera.rotation.order = 'YXZ';
      this.worldCamera.rotation.set(pitch, -frame.heading + steerYaw + shakeX, roll);

      const preset = this.world.getTimePreset();
      const hiBoost = this.highBeamTimer > 0 ? 2.4 : 0;
      this.headlight.intensity = preset.headlightIntensity + hiBoost;
      this.headlight.color.setHex(this.highBeamTimer > 0 ? 0xdff0ff : 0xfff3db);
      this.headlight.position.set(
        frame.x + frame.rx * activeLat,
        frame.y + 0.95,
        frame.z + frame.rz * activeLat
      );
      const lookAhead = Course.getRoadFrame(activeS + (this.highBeamTimer > 0 ? 75 : 46));
      this.headlight.target.position.set(
        lookAhead.x + lookAhead.rx * activeLat,
        lookAhead.y + 0.25,
        lookAhead.z + lookAhead.rz * activeLat
      );

      this.world.update(dt, activeS, this.worldCamera.position);

      if (this.phase === 'playing') {
        this.traffic.update(dt, this.playerS, this.playerLat, this.speedKmh);
      } else if (this.phase === 'menu') {
        this.demoS += (78 / 3.6) * dt;
        if (this.demoS > 13000) {
          this.demoS = 800;
          this.traffic.reset(this.demoS);
        }
        this.traffic.update(dt, this.demoS, 0, 78);
      }

      const navInfo = Course.getNavigationInfo(activeS);
      this.cockpit.update(dt, {
        time: this.elapsedTime,
        timeMode: this.timeMode,
        fov,
        playerS: activeS,
        playerLat: activeLat,
        speedKmh: activeSpeed,
        rpm: this.phase === 'menu' ? 2350 : this.rpm,
        gearLabel: this.phase === 'menu' ? 'D4' : `D${this.gear}`,
        speedLimit: navInfo.speedLimit,
        steerVisual: this.phase === 'menu' ? (frame.curvature * 180) : this.steerVisual,
        blinker: this.phase === 'menu' ? 0 : this.blinker,
        highBeam: this.highBeamTimer > 0,
        lateralG: this.phase === 'menu' ? 0 : this.lateralG,
        accelG: this.phase === 'menu' ? 0 : this.accelG,
        pitchG: this.phase === 'menu' ? 0 : this.pitchG,
        bridgeBounce: this.bridgeBounce,
        shakeX,
        shakeY,
        rightBlindSpot: this.phase === 'playing' && !!this.rightBlindSpot,
        trafficCars: this.traffic.cars,
        navInfo,
        clockStr: this._getClockString()
      });

      if (this.phase === 'playing') {
        this._updateTopHUD(navInfo);
      }

      this.renderer.clear();
      this.renderer.render(this.worldScene, this.worldCamera);
      this.renderer.clearDepth();
      this.renderer.render(this.cockpit.scene, this.cockpit.camera);
    }

    _updateTopHUD(nav) {
      const totalKm = (Keiyo.CourseData.ROUTE_LENGTH / 1000).toFixed(1);
      const curKm = Math.min(Keiyo.CourseData.ROUTE_LENGTH, Math.max(0, this.playerS)) / 1000;
      const pct = Math.min(100, (this.playerS / Keiyo.CourseData.ROUTE_LENGTH) * 100);

      this.dom.sectionLabel.textContent = `${nav.prev.name} ➔ ${nav.next.name}`;
      this.dom.cityLabel.textContent = nav.prev.city || 'E14 京葉道路';
      this.dom.distText.textContent = `${curKm.toFixed(1)} / ${totalKm} km` + (this.mode === 'endless' ? ` (Lap ${this.lap})` : '');
      this.dom.progressFill.style.width = `${pct.toFixed(1)}%`;

      this.dom.scoreVal.textContent = Math.round(this.score).toLocaleString();
      this.dom.timeVal.textContent = this._formatTime(this.runTime);

      if (this.combo >= 2 && this.comboTimer > 0) {
        this.dom.comboBadge.textContent = `PASS x${this.combo}`;
        this.dom.comboBadge.classList.remove('hidden');
      } else {
        this.dom.comboBadge.classList.add('hidden');
      }
    }

    _loop(now) {
      requestAnimationFrame(this._loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsedTime += dt;

      if (this.phase === 'playing') {
        this._updatePlaying(dt);
      } else if (this.phase === 'paused') {
        this.audio.update(0, 800, 0, 0, this.elapsedTime, true);
      }

      this._updateCameraAndRender(dt);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    Keiyo.game = new KeiyoDriveGame();
  });
})(window);
