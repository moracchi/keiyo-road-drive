// ============================================================================
// js/traffic.js — 日本の高速道路AI交通システム（軽自動車・セダン・SUV・箱トラック・高速バス + 対向車）
// ============================================================================
(function (global) {
  'use strict';

  const Keiyo = (global.KeiyoGame = global.KeiyoGame || {});

  const LANE_X = [-3.6, 0.0, 3.6]; // Left (走行1), Center (走行2), Right (追越)
  const ONCOMING_LANE_X = [9.8, 12.8, 15.6]; // Oncoming 上り線 across median

  // Vehicle archetype definitions (dimensions in meters, Japanese road proportions)
  const VEHICLE_TYPES = [
    {
      id: 'kei',
      name: '軽ワゴン',
      w: 1.52, h: 1.72, l: 3.4,
      plateType: 'kei',
      colors: [0xf4f6f8, 0xd4e4f2, 0xe8d5b7, 0x8ea8c3, 0xd85a5a, 0x526b5c],
      baseSpeed: 68, // km/h
      preferredLanes: [0, 1]
    },
    {
      id: 'sedan',
      name: 'セダン',
      w: 1.80, h: 1.46, l: 4.55,
      plateType: 'regular',
      colors: [0xf0f2f5, 0x1e242b, 0x7e8a97, 0x244675, 0x8f242c, 0xc9cdd4],
      baseSpeed: 84,
      preferredLanes: [1, 2]
    },
    {
      id: 'suv',
      name: 'ミニバン / SUV',
      w: 1.86, h: 1.85, l: 4.85,
      plateType: 'regular',
      colors: [0xf5f6f7, 0x1c2026, 0x525d69, 0x2d4159, 0x595149],
      baseSpeed: 80,
      preferredLanes: [0, 1, 2]
    },
    {
      id: 'truck',
      name: '配送トラック',
      w: 2.15, h: 2.95, l: 6.4,
      plateType: 'commercial',
      colors: [0xeef2f5, 0xd5e2ec, 0xcfe8dc, 0x3578b8],
      baseSpeed: 64,
      preferredLanes: [0]
    },
    {
      id: 'bus',
      name: '高速バス',
      w: 2.42, h: 3.35, l: 10.6,
      plateType: 'commercial',
      colors: [0xf4f7fa, 0xe8eff5],
      baseSpeed: 72,
      preferredLanes: [0, 1]
    }
  ];

  // Shared materials for car parts
  let sharedMats = null;
  function getSharedMats() {
    if (sharedMats) return sharedMats;
    sharedMats = {
      glass: new THREE.MeshStandardMaterial({ color: 0x1a2533, roughness: 0.15, metalness: 0.7 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9 }),
      bumper: new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.7 }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfff8e6 }),
      tailIdle: new THREE.MeshBasicMaterial({ color: 0xc91822 }),
      tailBrake: new THREE.MeshBasicMaterial({ color: 0xff2b2b }),
      blinkerOff: new THREE.MeshBasicMaterial({ color: 0x4a3515 }),
      blinkerOn: new THREE.MeshBasicMaterial({ color: 0xffaa00 }),
      busStripe: new THREE.MeshStandardMaterial({ color: 0x0b5eb5, roughness: 0.4 }),
      truckCab: new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.45, metalness: 0.2 }),
      reflector: new THREE.MeshBasicMaterial({ color: 0xff5522 })
    };
    return sharedMats;
  }

  function buildVehicleMesh(archetype) {
    const M = getSharedMats();
    const root = new THREE.Group();
    const color = archetype.colors[Math.floor(Math.random() * archetype.colors.length)];
    const bodyMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.36,
      metalness: 0.38
    });

    const w = archetype.w;
    const h = archetype.h;
    const l = archetype.l;

    // Local forward is -Z (matches road heading convention!)
    if (archetype.id === 'truck') {
      // Cab-over-engine Japanese box truck (キャブオーバー箱トラック)
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.78, l * 0.72), bodyMat);
      cargo.position.set(0, h * 0.56, l * 0.14);
      root.add(cargo);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.56, l * 0.27), M.truckCab);
      cab.position.set(0, h * 0.38, -l * 0.36);
      root.add(cab);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, h * 0.24, 0.1), M.glass);
      windshield.position.set(0, h * 0.48, -l * 0.495);
      root.add(windshield);

      // Rear reflective stripes
      const refL = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), M.reflector);
      refL.position.set(-w * 0.34, 0.65, l * 0.502);
      const refR = refL.clone();
      refR.position.x = w * 0.34;
      root.add(refL, refR);
    } else if (archetype.id === 'bus') {
      // Highway Coach Bus (京成/リムジン高速バス風)
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.86, l), bodyMat);
      body.position.set(0, h * 0.52, 0);
      root.add(body);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.45, l + 0.02), M.busStripe);
      stripe.position.set(0, h * 0.38, 0);
      root.add(stripe);

      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 1.05, l * 0.84), M.glass);
      sideWin.position.set(0, h * 0.68, 0);
      root.add(sideWin);

      const frontWin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 1.35, 0.1), M.glass);
      frontWin.position.set(0, h * 0.62, -l * 0.502);
      root.add(frontWin);
    } else {
      // Passenger Car (Kei / Sedan / SUV)
      const lowerH = archetype.id === 'sedan' ? h * 0.50 : h * 0.48;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, l), bodyMat);
      lower.position.set(0, lowerH * 0.5 + 0.28, 0);
      root.add(lower);

      const cabinL = archetype.id === 'sedan' ? l * 0.52 : (archetype.id === 'kei' ? l * 0.72 : l * 0.68);
      const cabinH = h - lowerH - 0.22;
      const cabinZ = archetype.id === 'sedan' ? l * 0.05 : l * 0.06;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, cabinH, cabinL), bodyMat);
      cabin.position.set(0, lowerH + 0.25 + cabinH * 0.5, cabinZ);
      root.add(cabin);

      // Windows wrap around cabin
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(w * 0.90, cabinH * 0.72, cabinL * 0.88), M.glass);
      winBand.position.set(0, lowerH + 0.26 + cabinH * 0.52, cabinZ);
      root.add(winBand);

      const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.76, cabinH * 0.68), M.glass);
      rearGlass.position.set(0, lowerH + 0.28 + cabinH * 0.5, cabinZ + cabinL * 0.505);
      root.add(rearGlass);
    }

    // Wheels (4 wheels)
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const wx = w * 0.48;
    const wz = l * 0.31;
    [[-wx, -wz], [wx, -wz], [-wx, wz], [wx, wz]].forEach(([x, z]) => {
      const wheel = new THREE.Mesh(wheelGeo, M.tire);
      wheel.position.set(x, 0.32, z);
      root.add(wheel);
    });

    // Rear bumper
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.24, 0.14), M.bumper);
    rBumper.position.set(0, 0.36, l * 0.50);
    root.add(rBumper);

    // Authentic Japanese License Plate on the back!
    const plateTex = Keiyo.Textures.createLicensePlateTexture(archetype.plateType);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.23),
      new THREE.MeshBasicMaterial({ map: plateTex })
    );
    plateMesh.position.set(0, 0.66, l * 0.508);
    root.add(plateMesh);

    // Taillights (Left & Right, swapped to bright brake light material on braking)
    const tailY = archetype.id === 'truck' ? 0.58 : 0.86;
    const tailGeo = new THREE.PlaneGeometry(0.34, 0.16);
    const tailL = new THREE.Mesh(tailGeo, M.tailIdle);
    tailL.position.set(-w * 0.36, tailY, l * 0.506);
    const tailR = new THREE.Mesh(tailGeo, M.tailIdle);
    tailR.position.set(w * 0.36, tailY, l * 0.506);
    root.add(tailL, tailR);

    // Center high-mount brake light
    const highBrake = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.08), M.tailIdle);
    highBrake.position.set(0, h * 0.84, l * 0.42);
    root.add(highBrake);

    // Amber turn signals (ウインカー)
    const blinkGeo = new THREE.PlaneGeometry(0.16, 0.14);
    const blinkL = new THREE.Mesh(blinkGeo, M.blinkerOff);
    blinkL.position.set(-w * 0.44, tailY - 0.14, l * 0.507);
    const blinkR = new THREE.Mesh(blinkGeo, M.blinkerOff);
    blinkR.position.set(w * 0.44, tailY - 0.14, l * 0.507);
    root.add(blinkL, blinkR);

    // Front headlights (facing -Z)
    const headGeo = new THREE.PlaneGeometry(0.36, 0.18);
    const headL = new THREE.Mesh(headGeo, M.headlight);
    headL.rotation.y = Math.PI;
    headL.position.set(-w * 0.35, 0.72, -l * 0.506);
    const headR = headL.clone();
    headR.position.x = w * 0.35;
    root.add(headL, headR);

    return { root, tailL, tailR, highBrake, blinkL, blinkR };
  }

  class TrafficManager {
    constructor(scene) {
      this.scene = scene;
      this.cars = [];
      this.oncoming = [];
      this.blinkTimer = 0;

      this._initPool();
    }

    _pickArchetype() {
      const r = Math.random();
      if (r < 0.24) return VEHICLE_TYPES[0]; // Kei
      if (r < 0.56) return VEHICLE_TYPES[1]; // Sedan
      if (r < 0.78) return VEHICLE_TYPES[2]; // SUV / Minivan
      if (r < 0.94) return VEHICLE_TYPES[3]; // Delivery Truck
      return VEHICLE_TYPES[4];               // Highway Bus
    }

    _initPool() {
      // 22 active same-direction vehicles distributed smoothly ahead & behind player
      for (let i = 0; i < 22; i++) {
        const arch = this._pickArchetype();
        const built = buildVehicleMesh(arch);
        this.scene.add(built.root);
        this.cars.push({
          arch,
          ...built,
          s: 120 + i * 55,
          laneIdx: arch.preferredLanes[Math.floor(Math.random() * arch.preferredLanes.length)],
          lateral: 0,
          targetLaneIdx: 1,
          changingLane: false,
          signalDir: 0, // -1 left, +1 right
          signalPrepTimer: 0,
          speedKmh: arch.baseSpeed,
          desiredSpeedKmh: arch.baseSpeed,
          braking: false,
          passedNearMiss: false,
          yieldCooldown: 0
        });
      }

      // 14 oncoming vehicles streaming on 上り線 across the center median
      for (let i = 0; i < 14; i++) {
        const arch = this._pickArchetype();
        const built = buildVehicleMesh(arch);
        this.scene.add(built.root);
        const laneIdx = Math.floor(Math.random() * ONCOMING_LANE_X.length);
        this.oncoming.push({
          arch,
          ...built,
          s: 60 + i * 95,
          lateral: ONCOMING_LANE_X[laneIdx],
          speedKmh: 72 + Math.random() * 26
        });
      }
    }

    reset(playerS) {
      // Spread cars nicely ahead of the starting point with safe gaps
      const usedPositions = [];
      this.cars.forEach((c, idx) => {
        const laneIdx = c.arch.preferredLanes[idx % c.arch.preferredLanes.length];
        let s = playerS + 95 + idx * 52 + (Math.random() * 18 - 9);
        // Avoid spawning right inside toll booths (s = 5100m)
        if (Math.abs(s - 5100) < 60) s += 90;
        c.s = s;
        c.laneIdx = laneIdx;
        c.targetLaneIdx = laneIdx;
        c.lateral = LANE_X[laneIdx];
        c.changingLane = false;
        c.signalDir = 0;
        c.signalPrepTimer = 0;
        c.desiredSpeedKmh = c.arch.baseSpeed + (Math.random() * 16 - 6) + (laneIdx === 2 ? 12 : 0);
        c.speedKmh = c.desiredSpeedKmh;
        c.braking = false;
        c.passedNearMiss = false;
        usedPositions.push(c.s);
      });

      this.oncoming.forEach((c, idx) => {
        c.s = playerS + 80 + idx * 88;
      });
    }

    // Respond when player flashes high beams (パッシング) or honks behind an AI car!
    alertCarAhead(playerS, playerLat) {
      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        const ds = c.s - playerS;
        if (ds > 8 && ds < 65 && Math.abs(c.lateral - playerLat) < 2.2) {
          // If car is in overtaking lane (2) or center lane (1), try yielding left!
          if (!c.changingLane && c.laneIdx > 0 && c.yieldCooldown <= 0) {
            if (this._isLaneClear(c, c.laneIdx - 1, playerS, playerLat)) {
              c.targetLaneIdx = c.laneIdx - 1;
              c.signalDir = -1;
              c.signalPrepTimer = 0.7;
              c.yieldCooldown = 6.0;
            }
          }
        }
      }
    }

    _isLaneClear(car, targetLane, playerS, playerLat) {
      const targetX = LANE_X[targetLane];
      // Check against player
      if (Math.abs(car.s - playerS) < 26 && Math.abs(targetX - playerLat) < 2.6) {
        return false;
      }
      // Check against other AI cars
      for (let j = 0; j < this.cars.length; j++) {
        const other = this.cars[j];
        if (other === car) continue;
        if (Math.abs(other.lateral - targetX) < 2.5 || other.targetLaneIdx === targetLane) {
          if (Math.abs(other.s - car.s) < 26) return false;
        }
      }
      return true;
    }

    update(dt, playerS, playerLat, playerSpeedKmh) {
      const Course = Keiyo.CourseData;
      const M = getSharedMats();
      this.blinkTimer += dt;
      const blinkOn = Math.floor(this.blinkTimer * 2.6) % 2 === 0;
      const frame = {};

      // ---- 1. Update Same-Direction Traffic (下り線) ----
      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        if (c.yieldCooldown > 0) c.yieldCooldown -= dt;

        // Recycle cars that fall too far behind or get too far ahead
        if (c.s < playerS - 110 || c.s > playerS + 1050) {
          const spawnAhead = playerS + 420 + Math.random() * 520;
          let newS = spawnAhead;
          if (Math.abs(newS - 5100) < 50) newS += 85;
          const laneIdx = c.arch.preferredLanes[Math.floor(Math.random() * c.arch.preferredLanes.length)];

          // Ensure we don't spawn overlapping another car
          let clear = true;
          for (let j = 0; j < this.cars.length; j++) {
            const o = this.cars[j];
            if (o !== c && Math.abs(o.s - newS) < 24 && o.laneIdx === laneIdx) {
              clear = false;
              break;
            }
          }
          if (clear) {
            c.s = newS;
            c.laneIdx = laneIdx;
            c.targetLaneIdx = laneIdx;
            c.lateral = LANE_X[laneIdx];
            c.changingLane = false;
            c.signalDir = 0;
            c.signalPrepTimer = 0;
            const limitBoost = newS > 6050 ? 12 : 0;
            c.desiredSpeedKmh = c.arch.baseSpeed + limitBoost + (Math.random() * 14 - 5) + (laneIdx === 2 ? 12 : 0);
            c.speedKmh = c.desiredSpeedKmh;
            c.passedNearMiss = false;
          }
        }

        // Check car directly ahead in same lane
        let minGap = 999;
        let aheadSpeed = 999;
        for (let j = 0; j < this.cars.length; j++) {
          const o = this.cars[j];
          if (o === c) continue;
          const ds = o.s - c.s;
          if (ds > 0 && ds < 60 && Math.abs(o.lateral - c.lateral) < 2.2) {
            const gap = ds - (c.arch.l + o.arch.l) * 0.5;
            if (gap < minGap) {
              minGap = gap;
              aheadSpeed = o.speedKmh;
            }
          }
        }

        // Compute target speed (respect Funabashi Toll Gate & car ahead)
        let targetSpeed = c.desiredSpeedKmh;
        const distToToll = 5100 - c.s;
        if (distToToll > -25 && distToToll < 140) {
          targetSpeed = Math.min(targetSpeed, 45);
        }

        c.braking = false;
        if (minGap < 26) {
          targetSpeed = Math.min(targetSpeed, Math.max(25, aheadSpeed - 3));
          if (minGap < 16 || c.speedKmh > targetSpeed + 6) {
            c.braking = true;
          }
          // Try overtaking on the right if safe and not near toll gate
          if (!c.changingLane && c.signalPrepTimer <= 0 && Math.abs(c.s - 5100) > 220 && Math.random() < dt * 0.7) {
            const candidate = c.laneIdx < 2 ? c.laneIdx + 1 : 1;
            if (candidate !== c.laneIdx && this._isLaneClear(c, candidate, playerS, playerLat)) {
              c.targetLaneIdx = candidate;
              c.signalDir = candidate > c.laneIdx ? 1 : -1;
              c.signalPrepTimer = 1.1;
            }
          }
        }

        // Occasional natural lane return from overtaking lane to center lane
        if (!c.changingLane && c.signalPrepTimer <= 0 && c.laneIdx === 2 && Math.abs(c.s - 5100) > 240) {
          if (Math.random() < dt * 0.08 && this._isLaneClear(c, 1, playerS, playerLat)) {
            c.targetLaneIdx = 1;
            c.signalDir = -1;
            c.signalPrepTimer = 1.0;
          }
        }

        // Smooth acceleration / braking
        const accelRate = c.braking ? 38 : 14;
        if (c.speedKmh < targetSpeed) {
          c.speedKmh = Math.min(targetSpeed, c.speedKmh + accelRate * dt);
        } else {
          c.speedKmh = Math.max(targetSpeed, c.speedKmh - accelRate * dt);
        }

        // Advance along spline
        c.s += (c.speedKmh / 3.6) * dt;

        // Handle signaling & lane change lateral interpolation
        let desiredX = LANE_X[c.targetLaneIdx];
        // Align smoothly to Funabashi Toll ETC lanes (-4.2, 0.0, +4.2)
        const tollFactor = Course.getTollExpand(c.s);
        if (tollFactor > 0.01) {
          const tollLaneX = c.laneIdx === 0 ? -4.2 : (c.laneIdx === 1 ? 0.0 : 4.2);
          desiredX = LANE_X[c.laneIdx] * (1 - tollFactor) + tollLaneX * tollFactor;
          c.changingLane = false;
          c.signalDir = 0;
        } else if (c.signalPrepTimer > 0) {
          c.signalPrepTimer -= dt;
          if (c.signalPrepTimer <= 0) {
            if (this._isLaneClear(c, c.targetLaneIdx, playerS, playerLat)) {
              c.changingLane = true;
            } else {
              c.targetLaneIdx = c.laneIdx;
              c.signalDir = 0;
            }
          }
        }

        const latDiff = desiredX - c.lateral;
        if (c.changingLane || tollFactor > 0.01) {
          const maxShift = 2.6 * dt;
          if (Math.abs(latDiff) <= maxShift) {
            c.lateral = desiredX;
            c.laneIdx = c.targetLaneIdx;
            c.changingLane = false;
            c.signalDir = 0;
          } else {
            c.lateral += Math.sign(latDiff) * maxShift;
          }
        } else {
          c.lateral += (LANE_X[c.laneIdx] - c.lateral) * Math.min(1, dt * 4);
        }

        // Update brake & blinker visuals
        const tailMat = c.braking ? M.tailBrake : M.tailIdle;
        c.tailL.material = tailMat;
        c.tailR.material = tailMat;
        c.highBrake.material = tailMat;
        c.blinkL.material = (c.signalDir < 0 && blinkOn) ? M.blinkerOn : M.blinkerOff;
        c.blinkR.material = (c.signalDir > 0 && blinkOn) ? M.blinkerOn : M.blinkerOff;

        // Position & orient on road spline
        Course.getRoadFrame(c.s, frame);
        c.root.position.set(
          frame.x + frame.rx * c.lateral,
          frame.y,
          frame.z + frame.rz * c.lateral
        );
        const yawOffset = c.changingLane ? (-Math.sign(latDiff) * 0.06) : 0;
        c.root.rotation.set(frame.pitch, -frame.heading + yawOffset, 0, 'YXZ');
        c.root.visible = (c.s > playerS - 95 && c.s < playerS + 950);
      }

      // ---- 2. Update Oncoming Traffic (上り線, moving toward decreasing s) ----
      for (let i = 0; i < this.oncoming.length; i++) {
        const o = this.oncoming[i];
        o.s -= (o.speedKmh / 3.6) * dt;
        if (o.s < playerS - 80 || o.s > playerS + 1050) {
          o.s = playerS + 480 + Math.random() * 520;
          o.lateral = ONCOMING_LANE_X[Math.floor(Math.random() * ONCOMING_LANE_X.length)];
        }
        Course.getRoadFrame(o.s, frame);
        o.root.position.set(
          frame.x + frame.rx * o.lateral,
          frame.y,
          frame.z + frame.rz * o.lateral
        );
        // Face opposite direction (+PI yaw)
        o.root.rotation.set(-frame.pitch, -frame.heading + Math.PI, 0, 'YXZ');
        o.root.visible = (o.s > playerS - 60 && o.s < playerS + 950);
      }
    }
  }

  Keiyo.TrafficManager = TrafficManager;
})(window);
