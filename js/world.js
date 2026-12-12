// ============================================================================
// js/world.js — 京葉道路 3Dワールド構築（道路・江戸川大橋・船橋料金所・PA・幕張・モノレール・標識・街灯・時間帯）
// ============================================================================
(function (global) {
  'use strict';

  const Keiyo = (global.KeiyoGame = global.KeiyoGame || {});

  // Deterministic seeded PRNG for consistent roadside layout
  function createRNG(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Time-of-day atmospheric presets (paired with photorealistic 360° sky panoramas)
  const TIME_PRESETS = {
    day: {
      name: '昼 (晴天)',
      clockBase: 14 * 60 + 15,
      skyAsset: 'skyDay',
      horizonHex: '#b9daf2',
      fogColor: 0xbddaf0,
      fogDensity: 0.00082,
      sunColor: 0xfff8e8,
      sunIntensity: 1.28,
      sunPos: [180, 260, -140],
      hemiSky: 0xa2d0ff,
      hemiGround: 0x555d66,
      hemiIntensity: 0.74,
      ambientIntensity: 0.24,
      lampGlow: 0.08,
      lightPoolOpacity: 0.0,
      windowGlow: 0.0,
      signEmissive: 0.12,
      headlightIntensity: 0.0
    },
    sunset: {
      name: '夕方 (マジックアワー)',
      clockBase: 17 * 60 + 35,
      skyAsset: 'skySunset',
      horizonHex: '#d9895b',
      fogColor: 0xc27a63,
      fogDensity: 0.0010,
      sunColor: 0xff8c42,
      sunIntensity: 1.32,
      sunPos: [-260, 48, -220],
      hemiSky: 0xffa675,
      hemiGround: 0x352b3c,
      hemiIntensity: 0.62,
      ambientIntensity: 0.22,
      lampGlow: 0.88,
      lightPoolOpacity: 0.36,
      windowGlow: 0.62,
      signEmissive: 0.44,
      headlightIntensity: 0.68
    },
    night: {
      name: '夜 (ナイトクルーズ)',
      clockBase: 21 * 60 + 10,
      skyAsset: 'skyNight',
      horizonHex: '#182238',
      fogColor: 0x0d1526,
      fogDensity: 0.00125,
      sunColor: 0x7098dd,
      sunIntensity: 0.24,
      sunPos: [140, 200, -180],
      hemiSky: 0x263a62,
      hemiGround: 0x0e1118,
      hemiIntensity: 0.28,
      ambientIntensity: 0.13,
      lampGlow: 1.0,
      lightPoolOpacity: 0.80,
      windowGlow: 1.08,
      signEmissive: 0.74,
      headlightIntensity: 1.25
    }
  };

  // Helper: build a continuous ribbon BufferGeometry between lateral offsets [latA(s), latB(s)]
  function buildRibbonGeometry(sStart, sEnd, step, getLeftLat, getRightLat, yOffsetA, yOffsetB, vRepeatMeters) {
    const Course = Keiyo.CourseData;
    const steps = Math.max(1, Math.round((sEnd - sStart) / step));
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];

    const f = {};
    for (let i = 0; i <= steps; i++) {
      const s = sStart + (sEnd - sStart) * (i / steps);
      Course.getRoadFrame(s, f);
      const latA = typeof getLeftLat === 'function' ? getLeftLat(s) : getLeftLat;
      const latB = typeof getRightLat === 'function' ? getRightLat(s) : getRightLat;
      const yA = typeof yOffsetA === 'function' ? yOffsetA(s) : yOffsetA;
      const yB = typeof yOffsetB === 'function' ? yOffsetB(s) : yOffsetB;

      // Left vertex
      positions.push(
        f.x + f.rx * latA + f.ux * yA,
        f.y + f.uy * yA,
        f.z + f.rz * latA + f.uz * yA
      );
      // Right vertex
      positions.push(
        f.x + f.rx * latB + f.ux * yB,
        f.y + f.uy * yB,
        f.z + f.rz * latB + f.uz * yB
      );

      // Compute approximate face normal
      const dx = (latB - latA) * f.rx + (yB - yA) * f.ux;
      const dy = (yB - yA) * f.uy;
      const dz = (latB - latA) * f.rz + (yB - yA) * f.uz;
      // Cross(rightEdge, forward) -> upward normal
      let nx = dy * f.tz - dz * f.ty;
      let ny = dz * f.tx - dx * f.tz;
      let nz = dx * f.ty - dy * f.tx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      normals.push(nx, ny, nz, nx, ny, nz);
      const vCoord = s / (vRepeatMeters || 20);
      uvs.push(0, vCoord, 1, vCoord);

      if (i < steps) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    return geom;
  }

  // Helper: place an Object3D aligned to the road frame at (s, lateral, vertical)
  function placeOnRoad(obj, s, lateral, vertical, extraYaw) {
    const f = Keiyo.CourseData.getRoadFrame(s);
    obj.position.set(
      f.x + f.rx * lateral + f.ux * (vertical || 0),
      f.y + f.uy * (vertical || 0),
      f.z + f.rz * lateral + f.uz * (vertical || 0)
    );
    // Road heading = 0 faces -Z; in Three.js rotation.y = -heading aligns local -Z with tangent!
    obj.rotation.set(0, -f.heading + (extraYaw || 0), 0);
    return obj;
  }

  class KeiyoWorld {
    constructor(scene) {
      this.scene = scene;
      this.chunks = [];
      this.timeMode = 'day';
      this.monorailTrain = null;
      this.monorailPhase = 0;
      this.tollBarriers = [];
      this.tollOpenAmount = 0;
      this.lampMat = null;
      this.lightPoolMat = null;
      this.signMaterials = [];
      this.buildingMaterials = [];
      this.skyUniforms = null;
      this.sunDisk = null;
      this.stars = null;
      this.groundMesh = null;
      this.waterMesh = null;
      this.timeElapsed = 0;

      // Toll island collision data (船橋本線料金所: s = 5100m)
      this.tollConfig = {
        s: 5100,
        halfLength: 8.5,
        islandX: [-10.5, -6.3, -2.1, 2.1, 6.3],
        islandHalfWidth: 0.52,
        lanes: [
          { x: -8.4, isETC: false, label: '一般' },
          { x: -4.2, isETC: true, label: 'ETC専用' },
          { x: 0.0,  isETC: true, label: 'ETC専用' },
          { x: 4.2,  isETC: true, label: 'ETC専用' }
        ]
      };

      this._initMaterials();
      this._initSkyAndLights();
      this._initGround();
      this._buildChunks();
      this._buildEdogawaBridge();
      this._buildSkytree();
      this._buildFunabashiTollGate();
      this._buildParkingAreas();
      this._buildMakuhariSkyline();
      this._buildChibaMonorail();
      this._buildOverheadSignsAndLEDs();
      this._buildCityBoundarySigns();
      this._buildStreetlights();

      this.setTimeOfDay('day');
    }

    _initMaterials() {
      const Tex = Keiyo.Textures;

      this.roadTex = Tex.createRoadTexture();
      this.oncomingTex = Tex.createOncomingRoadTexture();
      this.soundBarrierTex = Tex.createSoundBarrierTexture();
      this.soundBarrierTex.repeat.set(1, 1);

      this.mats = {
        road: new THREE.MeshStandardMaterial({
          map: this.roadTex,
          roughness: 0.86,
          metalness: 0.06
        }),
        oncomingRoad: new THREE.MeshStandardMaterial({
          map: this.oncomingTex,
          roughness: 0.88,
          metalness: 0.05
        }),
        asphaltPlain: new THREE.MeshStandardMaterial({
          color: 0x2c3037,
          roughness: 0.88,
          metalness: 0.05
        }),
        concrete: new THREE.MeshStandardMaterial({
          color: 0x8e959e,
          roughness: 0.9,
          metalness: 0.05
        }),
        concreteDark: new THREE.MeshStandardMaterial({
          color: 0x6f7780,
          roughness: 0.92,
          metalness: 0.05
        }),
        guardrailWhite: new THREE.MeshStandardMaterial({
          color: 0xd5dbe3,
          roughness: 0.6,
          metalness: 0.25
        }),
        soundBarrier: new THREE.MeshStandardMaterial({
          map: this.soundBarrierTex,
          transparent: true,
          opacity: 0.94,
          roughness: 0.45,
          metalness: 0.2,
          side: THREE.DoubleSide
        }),
        steel: new THREE.MeshStandardMaterial({
          color: 0x677582,
          roughness: 0.5,
          metalness: 0.6
        }),
        bridgeSteel: new THREE.MeshStandardMaterial({
          color: 0x2b6e88, // Classic teal-blue Japanese steel truss bridge
          roughness: 0.45,
          metalness: 0.55
        }),
        treeFoliage: new THREE.MeshStandardMaterial({
          color: 0x2d6b38,
          roughness: 0.9,
          metalness: 0.0
        }),
        treeFoliageDark: new THREE.MeshStandardMaterial({
          color: 0x20522b,
          roughness: 0.92,
          metalness: 0.0
        }),
        treeTrunk: new THREE.MeshStandardMaterial({
          color: 0x5c4635,
          roughness: 0.95
        }),
        grassSlope: new THREE.MeshStandardMaterial({
          color: 0x3b6c39,
          roughness: 0.95
        })
      };

      // Building style materials with night window emissive maps
      this.buildingStyleMats = {};
      ['office', 'mansion', 'makuhari', 'warehouse'].forEach((style) => {
        const pair = Tex.createBuildingTextures(style);
        const mat = new THREE.MeshStandardMaterial({
          map: pair.map,
          emissive: new THREE.Color(0xffffff),
          emissiveMap: pair.emissiveMap,
          emissiveIntensity: 0.0,
          roughness: style === 'makuhari' ? 0.35 : 0.78,
          metalness: style === 'makuhari' ? 0.45 : 0.1
        });
        this.buildingStyleMats[style] = mat;
        this.buildingMaterials.push(mat);
      });

      this.lampMat = new THREE.MeshBasicMaterial({ color: 0xffd58f });
      this.lightPoolMat = new THREE.MeshBasicMaterial({
        map: Tex.createLightPoolTexture(),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
    }

    _initSkyAndLights() {
      const Tex = Keiyo.Textures;

      // Lights
      this.hemiLight = new THREE.HemisphereLight(0xa2d0ff, 0x555d66, 0.74);
      this.scene.add(this.hemiLight);

      this.ambientLight = new THREE.AmbientLight(0xffffff, 0.24);
      this.scene.add(this.ambientLight);

      this.sunLight = new THREE.DirectionalLight(0xfff8e8, 1.28);
      this.sunLight.position.set(180, 260, -140);
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      // Fog
      this.scene.fog = new THREE.FogExp2(0xbddaf0, 0.00082);

      // Photorealistic 360° AI-Generated Sky Panorama Textures (Day / Sunset / Night)
      this.skyTextures = {
        day: Tex.createSkyPanoramaTexture('skyDay', '#b9daf2'),
        sunset: Tex.createSkyPanoramaTexture('skySunset', '#d9895b'),
        night: Tex.createSkyPanoramaTexture('skyNight', '#141e33')
      };

      const skyGeo = new THREE.SphereGeometry(1520, 40, 24);
      this.skyMat = new THREE.MeshBasicMaterial({
        map: this.skyTextures.day,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      });

      this.skyGroup = new THREE.Group();
      this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
      // Slight yaw so sunset glow sits dramatically ahead-right toward Tokyo Bay!
      this.skyDome.rotation.y = Math.PI * 0.48;
      this.skyGroup.add(this.skyDome);
      this.scene.add(this.skyGroup);
    }

    _initGround() {
      // Broad ground plane centered around player at y = 0
      const groundGeo = new THREE.PlaneGeometry(3200, 3200);
      groundGeo.rotateX(-Math.PI / 2);
      this.groundMat = new THREE.MeshStandardMaterial({
        color: 0x3b483d,
        roughness: 0.95,
        metalness: 0.02
      });
      this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
      this.groundMesh.position.y = -0.35;
      this.scene.add(this.groundMesh);
    }

    _buildChunks() {
      const Course = Keiyo.CourseData;
      const chunkLen = 250;
      const rng = createRNG(1414);

      for (let s0 = -200; s0 < 14500; s0 += chunkLen) {
        const s1 = Math.min(14550, s0 + chunkLen);
        const group = new THREE.Group();
        const midS = (s0 + s1) * 0.5;
        const zone = Course.getZone(midS);

        // 1. Outbound road asphalt ribbon (leftEdge to rightEdge)
        const roadGeo = buildRibbonGeometry(
          s0, s1, 5.0,
          (s) => Course.getRoadBounds(s).leftEdge,
          (s) => Course.getRoadBounds(s).rightEdge,
          0, 0, 22
        );
        const roadMesh = new THREE.Mesh(roadGeo, this.mats.road);
        group.add(roadMesh);

        // 2. Oncoming inbound carriageway (+7.8m to +17.6m)
        const oncomingGeo = buildRibbonGeometry(
          s0, s1, 5.0,
          7.8, 17.6,
          0, 0, 22
        );
        const oncomingMesh = new THREE.Mesh(oncomingGeo, this.mats.oncomingRoad);
        group.add(oncomingMesh);

        // 3. Center Median Barrier (+6.0m to +7.8m, raised 1.15m concrete box)
        const medLeftGeo = buildRibbonGeometry(s0, s1, 6.0, (s) => Course.getRoadBounds(s).rightEdge, (s) => Course.getRoadBounds(s).rightEdge + 0.25, 0, 1.15, 16);
        const medTopGeo = buildRibbonGeometry(s0, s1, 6.0, (s) => Course.getRoadBounds(s).rightEdge + 0.25, 7.6, 1.15, 1.15, 16);
        const medRightGeo = buildRibbonGeometry(s0, s1, 6.0, 7.6, 7.8, 1.15, 0, 16);
        group.add(new THREE.Mesh(medLeftGeo, this.mats.concrete));
        group.add(new THREE.Mesh(medTopGeo, this.mats.concreteDark));
        group.add(new THREE.Mesh(medRightGeo, this.mats.concrete));

        // 4. Left Outer Concrete Wall + Viaduct Side Skirt
        const leftWallInner = buildRibbonGeometry(
          s0, s1, 6.0,
          (s) => Course.getRoadBounds(s).leftEdge - 0.15,
          (s) => Course.getRoadBounds(s).leftEdge,
          1.1, 0, 16
        );
        const leftWallTop = buildRibbonGeometry(
          s0, s1, 6.0,
          (s) => Course.getRoadBounds(s).leftEdge - 0.55,
          (s) => Course.getRoadBounds(s).leftEdge - 0.15,
          1.1, 1.1, 16
        );
        const leftViaductSkirt = buildRibbonGeometry(
          s0, s1, 6.0,
          (s) => Course.getRoadBounds(s).leftEdge - 0.55,
          (s) => Course.getRoadBounds(s).leftEdge - 0.55,
          -2.4, 1.1, 16
        );
        group.add(new THREE.Mesh(leftWallInner, this.mats.concrete));
        group.add(new THREE.Mesh(leftWallTop, this.mats.concreteDark));
        group.add(new THREE.Mesh(leftViaductSkirt, this.mats.concreteDark));

        // 5. Right Outer Wall (far side of oncoming lanes)
        const rightWall = buildRibbonGeometry(s0, s1, 6.0, 17.6, 17.85, 0, 1.1, 16);
        const rightSkirt = buildRibbonGeometry(s0, s1, 6.0, 18.0, 18.0, 1.1, -2.4, 16);
        group.add(new THREE.Mesh(rightWall, this.mats.concrete));
        group.add(new THREE.Mesh(rightSkirt, this.mats.concreteDark));

        // 6. Sound Barriers (遮音壁) on urban/suburban sections (not on bridge, toll, or PA pullout)
        const hasSoundBarrier = (
          zone === 'urban' || zone === 'suburban' || zone === 'chiba_city'
        ) && (s1 < 3120 || s0 > 3580) && (s1 < 8520 || s0 > 9000);

        if (hasSoundBarrier) {
          const sbLeft = buildRibbonGeometry(
            s0, s1, 8.0,
            (s) => Course.getRoadBounds(s).leftEdge - 0.4,
            (s) => Course.getRoadBounds(s).leftEdge - 0.4,
            3.6, 1.05, 16
          );
          group.add(new THREE.Mesh(sbLeft, this.mats.soundBarrier));
        }

        // 7. Viaduct Concrete Support Piers (橋脚) every 50m (skip over water center)
        for (let ps = s0 + 25; ps < s1; ps += 50) {
          if (ps > 900 && ps < 1400) continue; // Edogawa bridge has its own river piers
          const f = Course.getRoadFrame(ps);
          if (f.y > 2.5) {
            const pierH = f.y;
            const pierGeo = new THREE.BoxGeometry(2.2, pierH, 2.2);
            const p1 = new THREE.Mesh(pierGeo, this.mats.concreteDark);
            placeOnRoad(p1, ps, -2.0, -pierH * 0.5 - 1.5);
            const p2 = new THREE.Mesh(pierGeo, this.mats.concreteDark);
            placeOnRoad(p2, ps, 12.0, -pierH * 0.5 - 1.5);
            group.add(p1, p2);
          }
        }

        // 8. Roadside Buildings & Greenery inside this chunk
        this._populateChunkScenery(group, s0, s1, zone, rng);

        this.scene.add(group);
        this.chunks.push({ s0, s1, group });
      }
    }

    _populateChunkScenery(group, s0, s1, zone, rng) {
      const Course = Keiyo.CourseData;
      if (zone === 'bridge') return; // Open river view!

      // Shared geometries for scenery efficiency
      if (!this._treeConeGeo) {
        this._treeConeGeo = new THREE.ConeGeometry(3.2, 8.5, 6);
        this._treeRoundGeo = new THREE.DodecahedronGeometry(3.4, 0);
        this._trunkGeo = new THREE.CylinderGeometry(0.45, 0.65, 3.2, 5);
      }

      for (let s = s0 + 14; s < s1; s += 26) {
        // Avoid placing buildings right on top of PA aprons or toll plaza
        const nearIchikawaPA = s > 3120 && s < 3580;
        const nearMakuhariPA = s > 8520 && s < 9000;
        const nearToll = s > 4860 && s < 5340;

        // Left side scenery (lateral < -12)
        if (!nearIchikawaPA && !nearMakuhariPA && !nearToll) {
          this._spawnRoadsideObject(group, s, -1, zone, rng);
        }
        // Right side scenery (beyond oncoming carriageway, lateral > +24)
        if (!nearToll) {
          this._spawnRoadsideObject(group, s, +1, zone, rng);
        }
      }
    }

    _spawnRoadsideObject(group, s, side, zone, rng) {
      const Course = Keiyo.CourseData;
      const f = Course.getRoadFrame(s);
      const baseDist = side < 0 ? (-16 - rng() * 26) : (26 + rng() * 30);

      // Decide building vs tree cluster based on zone
      let treeProb = 0.22;
      if (zone === 'chiba_green') treeProb = 0.72;
      if (zone === 'suburban') treeProb = 0.42;
      if (zone === 'makuhari' && side < 0) treeProb = 0.55;
      if (zone === 'industrial') treeProb = 0.15;

      if (rng() < treeProb) {
        // Tree cluster
        const treeGroup = new THREE.Group();
        const scale = 0.85 + rng() * 0.9;
        const trunk = new THREE.Mesh(this._trunkGeo, this.mats.treeTrunk);
        trunk.position.y = 1.6 * scale;
        trunk.scale.setScalar(scale);
        const foliageGeo = rng() < 0.5 ? this._treeConeGeo : this._treeRoundGeo;
        const foliageMat = rng() < 0.5 ? this.mats.treeFoliage : this.mats.treeFoliageDark;
        const crown = new THREE.Mesh(foliageGeo, foliageMat);
        crown.position.y = (foliageGeo === this._treeConeGeo ? 6.2 : 5.2) * scale;
        crown.scale.setScalar(scale);
        treeGroup.add(trunk, crown);

        // Place trees grounded near highway embankment or city ground
        const baseY = zone === 'chiba_green' ? Math.max(0, f.y - 3.0) : 0;
        treeGroup.position.set(
          f.x + f.rx * baseDist,
          baseY,
          f.z + f.rz * baseDist
        );
        group.add(treeGroup);
      } else {
        // Japanese building (mansion / office / warehouse / makuhari tower)
        let style = 'mansion';
        let w = 12 + rng() * 14;
        let d = 12 + rng() * 14;
        let h = 14 + rng() * 24;

        if (zone === 'urban' || zone === 'chiba_city') {
          style = rng() < 0.55 ? 'mansion' : 'office';
          h = 16 + rng() * 34;
        } else if (zone === 'industrial') {
          style = rng() < 0.7 ? 'warehouse' : 'office';
          w = 18 + rng() * 20;
          d = 16 + rng() * 16;
          h = 10 + rng() * 14;
        } else if (zone === 'makuhari' && side > 0) {
          style = 'makuhari';
          w = 18 + rng() * 16;
          d = 18 + rng() * 16;
          h = 34 + rng() * 52;
        } else {
          style = rng() < 0.65 ? 'mansion' : 'office';
          h = 11 + rng() * 20;
        }

        const bGeo = new THREE.BoxGeometry(w, h, d);
        const bMesh = new THREE.Mesh(bGeo, this.buildingStyleMats[style]);
        const lat = baseDist + (side < 0 ? -w * 0.5 : w * 0.5);
        bMesh.position.set(
          f.x + f.rx * lat,
          h * 0.5,
          f.z + f.rz * lat
        );
        bMesh.rotation.y = -f.heading;
        group.add(bMesh);
      }
    }

    // =========================================================================
    // 江戸川大橋 (Edogawa Bridge: s = 820m .. 1460m)
    // =========================================================================
    _buildEdogawaBridge() {
      const Course = Keiyo.CourseData;
      const bridgeGroup = new THREE.Group();

      // Wide Edogawa River water plane at s = 1140m
      const fMid = Course.getRoadFrame(1140);
      const waterGeo = new THREE.PlaneGeometry(780, 560);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x1d5e8a,
        roughness: 0.22,
        metalness: 0.65
      });
      this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
      this.waterMesh.position.set(fMid.x + 5, 0.35, fMid.z);
      this.waterMesh.rotation.y = -fMid.heading;
      bridgeGroup.add(this.waterMesh);

      // Green riverbanks (河川敷) on north/south ends of the bridge
      const bankGeo = new THREE.BoxGeometry(780, 1.4, 90);
      const bank1 = new THREE.Mesh(bankGeo, this.mats.grassSlope);
      placeOnRoad(bank1, 820, 5, -fMid.y + 0.7);
      const bank2 = new THREE.Mesh(bankGeo, this.mats.grassSlope);
      placeOnRoad(bank2, 1460, 5, -fMid.y + 0.7);
      bridgeGroup.add(bank1, bank2);

      // Iconic steel Pratt Truss arches along the bridge (s = 880..1400, bay = 26m)
      const bayLen = 26;
      const trussH = 8.6;
      const postGeo = new THREE.BoxGeometry(0.65, trussH, 0.65);
      const topChordGeo = new THREE.BoxGeometry(0.65, 0.65, bayLen + 0.6);
      const crossBeamGeo = new THREE.BoxGeometry(26.4, 0.65, 0.65);
      const diagLen = Math.hypot(bayLen * 0.5, trussH);
      const diagGeo = new THREE.BoxGeometry(0.42, diagLen, 0.42);
      const diagAngle = Math.atan2(bayLen * 0.5, trussH);

      const xPositions = [-7.35, 6.9, 18.2]; // Left truss, center median truss, far right truss

      for (let s = 880; s <= 1374; s += bayLen) {
        // Vertical steel posts on 3 truss planes
        xPositions.forEach((lx) => {
          const post = new THREE.Mesh(postGeo, this.mats.bridgeSteel);
          placeOnRoad(post, s, lx, trussH * 0.5);
          bridgeGroup.add(post);

          if (s < 1374) {
            // Top horizontal chord
            const topChord = new THREE.Mesh(topChordGeo, this.mats.bridgeSteel);
            placeOnRoad(topChord, s + bayLen * 0.5, lx, trussH);
            bridgeGroup.add(topChord);

            // Diagonal V-bracing
            const d1 = new THREE.Mesh(diagGeo, this.mats.bridgeSteel);
            placeOnRoad(d1, s + bayLen * 0.25, lx, trussH * 0.5);
            d1.rotateX(diagAngle);
            const d2 = new THREE.Mesh(diagGeo, this.mats.bridgeSteel);
            placeOnRoad(d2, s + bayLen * 0.75, lx, trussH * 0.5);
            d2.rotateX(-diagAngle);
            bridgeGroup.add(d1, d2);
          }
        });

        // Overhead lateral cross-beam arching above both carriageways!
        const beam = new THREE.Mesh(crossBeamGeo, this.mats.bridgeSteel);
        placeOnRoad(beam, s, 5.4, trussH);
        bridgeGroup.add(beam);
      }

      // River piers
      for (let ps = 940; ps <= 1340; ps += 100) {
        const f = Course.getRoadFrame(ps);
        const pier = new THREE.Mesh(new THREE.BoxGeometry(24, f.y, 3.2), this.mats.concreteDark);
        placeOnRoad(pier, ps, 5.4, -f.y * 0.5 - 1.5);
        bridgeGroup.add(pier);
      }

      this.scene.add(bridgeGroup);
    }

    // =========================================================================
    // 遠景 東京スカイツリー (Tokyo Skytree Silhouette on Tokyo-side horizon)
    // =========================================================================
    _buildSkytree() {
      const f = Keiyo.CourseData.getRoadFrame(900);
      const tree = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xcbd8e6,
        emissive: 0x3b6cb5,
        emissiveIntensity: 0.25,
        roughness: 0.4,
        metalness: 0.4
      });
      const glowRingMat = new THREE.MeshBasicMaterial({ color: 0x62c7ff });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(7, 22, 160, 6), bodyMat);
      base.position.y = 80;
      const deck1 = new THREE.Mesh(new THREE.CylinderGeometry(14, 12, 16, 12), glowRingMat);
      deck1.position.y = 165;
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 8, 90, 8), bodyMat);
      mid.position.y = 215;
      const deck2 = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 10, 12), glowRingMat);
      deck2.position.y = 258;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 4.0, 95, 6), bodyMat);
      spire.position.y = 308;

      tree.add(base, deck1, mid, deck2, spire);
      // Place dramatically off to the front-left / Tokyo side so player sees it crossing Edogawa Bridge!
      tree.position.set(f.x - 420, 0, f.z - 220);
      this.scene.add(tree);
    }

    // =========================================================================
    // 船橋本線料金所 (Funabashi Toll Plaza at s = 4900m)
    // =========================================================================
    _buildFunabashiTollGate() {
      const Tex = Keiyo.Textures;
      const tc = this.tollConfig;
      const tollGroup = new THREE.Group();

      // Large overhead steel canopy spanning from -11.5m to +7.2m
      const canopyW = 19.6;
      const canopyCenterX = -2.1;
      const canopyY = 6.2;

      const canopyMesh = new THREE.Mesh(
        new THREE.BoxGeometry(canopyW, 1.35, 11.0),
        this.mats.steel
      );
      placeOnRoad(canopyMesh, tc.s, canopyCenterX, canopyY);
      tollGroup.add(canopyMesh);

      // Glowing header fascia sign ("E14 船橋本線料金所") facing approaching traffic (+Z local)
      const headerMat = new THREE.MeshStandardMaterial({
        map: Tex.createTollHeaderTexture(),
        emissive: 0xffffff,
        emissiveMap: Tex.createTollHeaderTexture(),
        emissiveIntensity: 0.35,
        roughness: 0.4
      });
      this.signMaterials.push(headerMat);
      const headerSign = new THREE.Mesh(new THREE.PlaneGeometry(17.5, 2.3), headerMat);
      placeOnRoad(headerSign, tc.s - 5.6, canopyCenterX, canopyY + 1.45);
      tollGroup.add(headerSign);

      // 5 Toll Islands (concrete bullnose + booth + support pillars)
      const boothMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.4, metalness: 0.2 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x3a6a8c,
        emissive: 0x66aaff,
        emissiveIntensity: 0.25,
        roughness: 0.2
      });
      const cushionMat = new THREE.MeshStandardMaterial({ color: 0xf5c400, roughness: 0.5 });

      tc.islandX.forEach((ix) => {
        // Base island curb
        const curb = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.9, 16.0), this.mats.concrete);
        placeOnRoad(curb, tc.s, ix, 0.45);
        tollGroup.add(curb);

        // Front yellow crash cushion
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 2.2), cushionMat);
        placeOnRoad(cushion, tc.s - 8.4, ix, 0.58);
        tollGroup.add(cushion);

        // Toll booth cabin
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.5, 4.6), boothMat);
        placeOnRoad(cabin, tc.s, ix, 2.15);
        tollGroup.add(cabin);

        // Lit window band
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.95, 3.8), glassMat);
        placeOnRoad(win, tc.s, ix, 2.6);
        tollGroup.add(win);

        // Canopy support column
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, canopyY, 0.65), this.mats.steel);
        placeOnRoad(col, tc.s, ix, canopyY * 0.5);
        tollGroup.add(col);
      });

      // Lane signs (一般 / ETC専用) + painted purple ETC road strips + animated ETC barrier arms
      const etcSignTex = Tex.createTollLaneSignTexture(true);
      const cashSignTex = Tex.createTollLaneSignTexture(false);
      const etcSignMat = new THREE.MeshStandardMaterial({
        map: etcSignTex,
        emissive: 0xffffff,
        emissiveMap: etcSignTex,
        emissiveIntensity: 0.45
      });
      const cashSignMat = new THREE.MeshStandardMaterial({
        map: cashSignTex,
        emissive: 0xffffff,
        emissiveMap: cashSignTex,
        emissiveIntensity: 0.45
      });
      this.signMaterials.push(etcSignMat, cashSignMat);

      const etcRoadTex = Tex.createRoadETCMarkTexture();
      const etcRoadMat = new THREE.MeshStandardMaterial({
        map: etcRoadTex,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const barMat = new THREE.MeshStandardMaterial({ color: 0xffd226, emissive: 0x332200, roughness: 0.4 });

      tc.lanes.forEach((lane) => {
        // Illuminated lane sign mounted under front edge of canopy
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, 1.55),
          lane.isETC ? etcSignMat : cashSignMat
        );
        placeOnRoad(sign, tc.s - 5.65, lane.x, 4.7);
        tollGroup.add(sign);

        // Purple painted ETC approach strip on asphalt!
        if (lane.isETC) {
          for (let ds = -70; ds <= -18; ds += 24) {
            const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 9.5), etcRoadMat);
            strip.rotation.x = -Math.PI / 2;
            const holder = new THREE.Group();
            holder.add(strip);
            placeOnRoad(holder, tc.s + ds, lane.x, 0.04);
            tollGroup.add(holder);
          }
        }

        // Animated ETC / Gate barrier arm pivoted from the left side of each lane
        const pivot = new THREE.Group();
        placeOnRoad(pivot, tc.s + 2.5, lane.x - 1.5, 1.05);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.14, 0.14), barMat);
        arm.position.set(1.42, 0, 0);
        pivot.add(arm);
        tollGroup.add(pivot);
        this.tollBarriers.push({ pivot, isETC: lane.isETC });
      });

      this.scene.add(tollGroup);
    }

    // =========================================================================
    // 京葉市川PA（鬼高: 3350m） & 幕張PA / Pasar幕張 (8750m)
    // =========================================================================
    _buildParkingAreas() {
      const Tex = Keiyo.Textures;
      const pas = [
        { s: 3350, title: '京葉市川PA (鬼高)', sub: '市川市鬼高 — P / WC / SHOP / CAFE', accent: '#008c55' },
        { s: 8750, title: 'Pasar 幕張 (幕張PA)', sub: '千葉市花見川区幕張町 — FOOD / SHOP / EV', accent: '#ff7b29' }
      ];

      pas.forEach((pa) => {
        const g = new THREE.Group();

        // Main modern PA building on the left side
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(16, 7.5, 58),
          this.buildingStyleMats.office
        );
        placeOnRoad(bldg, pa.s, -22, 3.75);
        g.add(bldg);

        // Illuminated fascia canopy facing the highway
        const roof = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.6, 62), this.mats.steel);
        placeOnRoad(roof, pa.s, -13.5, 5.2);
        g.add(roof);

        const bannerTex = Tex.createPABannerTexture(pa.title, pa.sub, pa.accent);
        const bannerMat = new THREE.MeshStandardMaterial({
          map: bannerTex,
          emissive: 0xffffff,
          emissiveMap: bannerTex,
          emissiveIntensity: 0.45
        });
        this.signMaterials.push(bannerMat);
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(24, 5.2), bannerMat);
        banner.rotation.y = Math.PI / 2; // faces +X toward highway
        const bHolder = new THREE.Group();
        bHolder.add(banner);
        placeOnRoad(bHolder, pa.s, -13.8, 6.2);
        g.add(bHolder);

        this.scene.add(g);
      });
    }

    // =========================================================================
    // 幕張新都心 (Makuhari New City Skyline on south/right horizon around s=8300..9200)
    // =========================================================================
    _buildMakuhariSkyline() {
      const Course = Keiyo.CourseData;
      const f = Course.getRoadFrame(8750);
      const skyline = new THREE.Group();
      const rng = createRNG(909);

      const specs = [
        { dx: 110, dz: -80,  w: 28, d: 24, h: 118 }, // WBG Twin Tower 1
        { dx: 145, dz: -40,  w: 28, d: 24, h: 118 }, // WBG Twin Tower 2
        { dx: 185, dz: -130, w: 32, d: 28, h: 148 }, // APA Resort Makuhari tall tower!
        { dx: 120, dz: 60,   w: 36, d: 24, h: 88 },  // NTT / Aeon Mall towers
        { dx: 175, dz: 100,  w: 30, d: 26, h: 105 },
        { dx: 95,  dz: -180, w: 42, d: 26, h: 72 },
        { dx: 215, dz: 25,   w: 48, d: 30, h: 64 }
      ];

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
      const beaconGeo = new THREE.SphereGeometry(1.5, 8, 8);

      specs.forEach((sp) => {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(sp.w, sp.h, sp.d),
          this.buildingStyleMats.makuhari
        );
        mesh.position.set(
          f.x + f.rx * sp.dx + f.tx * sp.dz,
          sp.h * 0.5,
          f.z + f.rz * sp.dx + f.tz * sp.dz
        );
        mesh.rotation.y = -f.heading + (rng() - 0.5) * 0.15;
        skyline.add(mesh);

        // Red rooftop aviation warning light
        const beacon = new THREE.Mesh(beaconGeo, beaconMat);
        beacon.position.set(mesh.position.x, sp.h + 1.8, mesh.position.z);
        skyline.add(beacon);
      });

      this.scene.add(skyline);
    }

    // =========================================================================
    // 千葉都市モノレール高架橋 (Chiba Urban Monorail suspended overpass near 穴川IC s=10650)
    // =========================================================================
    _buildChibaMonorail() {
      const sMono = 10650;
      const g = new THREE.Group();

      // Twin suspended monorail guideway beams crossing overhead at +11m
      const beamGeo = new THREE.BoxGeometry(90, 1.35, 1.4);
      const beam1 = new THREE.Mesh(beamGeo, this.mats.steel);
      beam1.position.set(5, 11.2, -1.6);
      const beam2 = new THREE.Mesh(beamGeo, this.mats.steel);
      beam2.position.set(5, 11.2, 1.6);

      // Massive concrete support pillars on left and right sides of the highway
      const pGeo = new THREE.BoxGeometry(2.6, 22, 4.8);
      const pLeft = new THREE.Mesh(pGeo, this.mats.concrete);
      pLeft.position.set(-14, 0.5, 0);
      const pRight = new THREE.Mesh(pGeo, this.mats.concrete);
      pRight.position.set(24, 0.5, 0);

      // Animated Chiba Monorail 2-car suspended train HANGING UNDER the track!
      const train = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe6eef6, roughness: 0.35, metalness: 0.35 });
      const blueStripeMat = new THREE.MeshStandardMaterial({ color: 0x0b6ec7, roughness: 0.35 });
      const winMat = new THREE.MeshStandardMaterial({
        color: 0x20354a,
        emissive: 0xffe4a0,
        emissiveIntensity: 0.65
      });

      for (let c = -1; c <= 1; c += 2) {
        const car = new THREE.Group();
        car.position.x = c * 7.6;
        // Suspension bogie arm attaching car roof up to the overhead rail
        const hanger = new THREE.Mesh(new THREE.BoxGeometry(8, 1.5, 0.8), this.mats.steel);
        hanger.position.y = 10.2;
        const body = new THREE.Mesh(new THREE.BoxGeometry(14.2, 2.7, 2.5), bodyMat);
        body.position.y = 8.4;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.55, 2.58), blueStripeMat);
        stripe.position.y = 7.7;
        const windows = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.95, 2.56), winMat);
        windows.position.y = 8.7;
        car.add(hanger, body, stripe, windows);
        train.add(car);
      }
      train.position.z = -1.6;
      this.monorailTrain = train;

      g.add(beam1, beam2, pLeft, pRight, train);
      placeOnRoad(g, sMono, 0, 0, 0.14); // Slight diagonal crossing angle just like real Anagawa!
      this.scene.add(g);
    }

    // =========================================================================
    // 頭上標識 (Overhead Highway Gantry Signs) & 電光掲示板 (LED Boards)
    // =========================================================================
    _buildOverheadSignsAndLEDs() {
      const Course = Keiyo.CourseData;
      const Tex = Keiyo.Textures;

      // Overhead portal gantry signs
      Course.OVERHEAD_SIGNS.forEach((cfg) => {
        const g = new THREE.Group();
        const spanW = 14.8;
        const h = 7.8;

        // Steel portal legs (left of shoulder and center median)
        const legGeo = new THREE.CylinderGeometry(0.26, 0.32, h, 8);
        const legL = new THREE.Mesh(legGeo, this.mats.steel);
        legL.position.set(-7.6, h * 0.5, 0);
        const legR = new THREE.Mesh(legGeo, this.mats.steel);
        legR.position.set(6.7, h * 0.5, 0);
        // Horizontal truss crossbar
        const bar = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.42, 0.42), this.mats.steel);
        bar.position.set(-0.45, h - 0.5, 0);

        const tex = Tex.createHighwaySignTexture(cfg);
        const signMat = new THREE.MeshStandardMaterial({
          map: tex,
          emissive: 0xffffff,
          emissiveMap: tex,
          emissiveIntensity: 0.15,
          roughness: 0.42
        });
        this.signMaterials.push(signMat);

        // Sign plate facing +Z (facing approaching player travelling toward -Z!)
        const signBack = new THREE.Mesh(new THREE.BoxGeometry(9.8, 3.2, 0.18), this.mats.steel);
        signBack.position.set(-0.4, h - 0.6, -0.1);
        const signFace = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 3.1), signMat);
        signFace.position.set(-0.4, h - 0.6, 0.05);

        g.add(legL, legR, bar, signBack, signFace);
        placeOnRoad(g, cfg.s, 0, 0);
        this.scene.add(g);
      });

      // Electronic LED Variable Message Boards (道路情報板)
      Course.LED_BOARDS.forEach((cfg) => {
        const g = new THREE.Group();
        const h = 6.9;

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, h, 8), this.mats.steel);
        pole.position.set(-7.6, h * 0.5, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 0.35), this.mats.steel);
        arm.position.set(-3.5, h - 0.4, 0);

        const ledTex = Tex.createLedSignTexture(cfg.line1, cfg.line2, cfg.color);
        const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });

        const box = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.85, 0.38), this.mats.concreteDark);
        box.position.set(-1.8, h - 0.4, -0.1);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 1.72), ledMat);
        face.position.set(-1.8, h - 0.4, 0.12);

        g.add(pole, arm, box, face);
        placeOnRoad(g, cfg.s, 0, 0);
        this.scene.add(g);
      });
    }

    // =========================================================================
    // 市区町村カントリーサイン（境界標識: 市川市・船橋市・習志野市・千葉市各区）
    // =========================================================================
    _buildCityBoundarySigns() {
      const Course = Keiyo.CourseData;
      const Tex = Keiyo.Textures;
      if (!Course.CITY_SIGNS) return;

      Course.CITY_SIGNS.forEach((cfg) => {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.6, 8), this.mats.steel);
        pole.position.set(0, 2.3, 0);

        const tex = Tex.createCitySignTexture(cfg);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          emissive: 0xffffff,
          emissiveMap: tex,
          emissiveIntensity: 0.18,
          roughness: 0.4
        });
        this.signMaterials.push(mat);

        const plate = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.48), mat);
        plate.position.set(0, 3.9, 0.08);
        const back = new THREE.Mesh(new THREE.BoxGeometry(3.48, 1.54, 0.12), this.mats.steel);
        back.position.set(0, 3.9, 0);

        g.add(pole, back, plate);
        placeOnRoad(g, cfg.s, -7.8, 0);
        this.scene.add(g);
      });
    }

    // =========================================================================
    // 高速道路街灯 (Instanced Double-Arm Median Streetlights + Night Light Pools)
    // =========================================================================
    _buildStreetlights() {
      const Course = Keiyo.CourseData;
      const spacing = 42;
      const samples = [];
      for (let s = -160; s <= 14400; s += spacing) {
        if (s > 5040 && s < 5160) continue; // Skip inside Funabashi Toll canopy
        samples.push(s);
      }
      const count = samples.length;

      const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.8, 6);
      const armGeo = new THREE.BoxGeometry(4.8, 0.14, 0.14);
      const headGeo = new THREE.BoxGeometry(1.1, 0.16, 0.45);
      const poolGeo = new THREE.PlaneGeometry(14, 24);
      poolGeo.rotateX(-Math.PI / 2);

      const poles = new THREE.InstancedMesh(poleGeo, this.mats.steel, count);
      const arms = new THREE.InstancedMesh(armGeo, this.mats.steel, count);
      const headsOut = new THREE.InstancedMesh(headGeo, this.lampMat, count);
      const headsIn = new THREE.InstancedMesh(headGeo, this.lampMat, count);
      const pools = new THREE.InstancedMesh(poolGeo, this.lightPoolMat, count);

      const dummy = new THREE.Object3D();
      const f = {};

      for (let i = 0; i < count; i++) {
        const s = samples[i];
        Course.getRoadFrame(s, f);

        // Pole on center median (+6.9m)
        dummy.position.set(f.x + f.rx * 6.9, f.y + 4.4, f.z + f.rz * 6.9);
        dummy.rotation.set(0, -f.heading, 0);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);

        // Cross arm at top
        dummy.position.set(f.x + f.rx * 6.9, f.y + 8.7, f.z + f.rz * 6.9);
        dummy.updateMatrix();
        arms.setMatrixAt(i, dummy.matrix);

        // Lamp head over outbound lanes (+4.5m)
        dummy.position.set(f.x + f.rx * 4.5, f.y + 8.58, f.z + f.rz * 4.5);
        dummy.updateMatrix();
        headsOut.setMatrixAt(i, dummy.matrix);

        // Lamp head over inbound lanes (+9.3m)
        dummy.position.set(f.x + f.rx * 9.3, f.y + 8.58, f.z + f.rz * 9.3);
        dummy.updateMatrix();
        headsIn.setMatrixAt(i, dummy.matrix);

        // Road glow pool decal centered over outbound carriageway
        dummy.position.set(f.x + f.rx * 0.8, f.y + 0.06, f.z + f.rz * 0.8);
        dummy.rotation.set(f.pitch, -f.heading, 0);
        dummy.updateMatrix();
        pools.setMatrixAt(i, dummy.matrix);
      }

      poles.frustumCulled = false;
      arms.frustumCulled = false;
      headsOut.frustumCulled = false;
      headsIn.frustumCulled = false;
      pools.frustumCulled = false;

      this.scene.add(poles, arms, headsOut, headsIn, pools);
      this.lightPools = pools;
    }

    // =========================================================================
    // Time-of-Day Switcher (昼 / 夕方 / 夜)
    // =========================================================================
    setTimeOfDay(mode) {
      const p = TIME_PRESETS[mode] || TIME_PRESETS.day;
      this.timeMode = mode;

      // Swap photorealistic 360° sky panorama texture!
      if (this.skyMat && this.skyTextures[mode]) {
        this.skyMat.map = this.skyTextures[mode];
        this.skyMat.needsUpdate = true;
      }

      this.scene.fog.color.setHex(p.fogColor);
      this.scene.fog.density = p.fogDensity;

      this.sunLight.color.setHex(p.sunColor);
      this.sunLight.intensity = p.sunIntensity;
      this.sunPosOffset = new THREE.Vector3(...p.sunPos);

      this.hemiLight.color.setHex(p.hemiSky);
      this.hemiLight.groundColor.setHex(p.hemiGround);
      this.hemiLight.intensity = p.hemiIntensity;
      this.ambientLight.intensity = p.ambientIntensity;

      // Lamp & window illumination
      this.lampMat.color.setHex(mode === 'day' ? 0xdbe0e6 : (mode === 'sunset' ? 0xffcb78 : 0xffd27a));
      this.lightPoolMat.opacity = p.lightPoolOpacity;

      this.buildingMaterials.forEach((m) => {
        m.emissiveIntensity = p.windowGlow;
      });
      this.signMaterials.forEach((m) => {
        m.emissiveIntensity = p.signEmissive;
      });

      this.groundMat.color.setHex(mode === 'night' ? 0x111722 : (mode === 'sunset' ? 0x3b3536 : 0x3f4e41));

      return p;
    }

    getTimePreset() {
      return TIME_PRESETS[this.timeMode] || TIME_PRESETS.day;
    }

    // Per-frame world update (chunk culling, sky/ground tracking, monorail, ETC gates)
    update(dt, playerS, playerWorldPos) {
      this.timeElapsed += dt;

      // Keep sky dome, directional light, and ground plane centered on player
      this.skyGroup.position.copy(playerWorldPos);
      this.groundMesh.position.x = playerWorldPos.x;
      this.groundMesh.position.z = playerWorldPos.z;

      if (this.sunPosOffset) {
        this.sunLight.position.copy(playerWorldPos).add(this.sunPosOffset);
        this.sunLight.target.position.copy(playerWorldPos);
      }

      // Chunk visibility culling: keep [-260m .. +1350m] visible
      const minVis = playerS - 280;
      const maxVis = playerS + 1380;
      for (let i = 0; i < this.chunks.length; i++) {
        const c = this.chunks[i];
        c.group.visible = (c.s1 >= minVis && c.s0 <= maxVis);
      }

      // Animate Chiba Urban Monorail gliding overhead near Anagawa IC (s = 10650m)
      if (this.monorailTrain && Math.abs(playerS - 10650) < 1200) {
        this.monorailPhase += dt * 0.42;
        this.monorailTrain.position.x = Math.sin(this.monorailPhase) * 32;
      }

      // Animate Funabashi Toll Gate ETC barriers opening smoothly as player approaches
      const distToToll = this.tollConfig.s - playerS;
      const targetOpen = (distToToll < 46 && distToToll > -18) ? 1.0 : 0.0;
      this.tollOpenAmount += (targetOpen - this.tollOpenAmount) * Math.min(1, dt * 6.5);
      for (let i = 0; i < this.tollBarriers.length; i++) {
        const b = this.tollBarriers[i];
        // ETC gates open automatically smoothly; 一般 gate opens slightly closer
        const open = b.isETC ? this.tollOpenAmount : Math.max(0, this.tollOpenAmount * 1.15 - 0.15);
        b.pivot.rotation.z = open * 1.38; // Swing up ~79 deg
      }
    }
  }

  Keiyo.TIME_PRESETS = TIME_PRESETS;
  Keiyo.KeiyoWorld = KeiyoWorld;
})(window);
