
import * as THREE from 'three';

const game = document.getElementById('game');

const scoreEl = document.getElementById('score');
const coinsEl = document.getElementById('coins');
const bestEl = document.getElementById('best');

const startScreen = document.getElementById('startScreen');
const overScreen = document.getElementById('gameOverScreen');

let scene, camera, renderer, clock;
let player, playerParts = {};

let roadLines = [];
let buildings = [];
let obstacles = [];
let coinObjects = [];

let state = 'ready';

let lane = 0;
let targetX = 0;

let score = 0;
let coinCount = 0;
let speed = 22;

let jumpY = 0;
let jumpV = 0;
let slideTimer = 0;

let spawnTimer = 0;
let coinTimer = 0;

let best = Number(
  localStorage.getItem('neonRunner3DBest') || 0
);

bestEl.textContent = String(best).padStart(5, '0');

const laneX = [-3.2, 0, 3.2];

function mat(color, roughness = 0.55, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness
  });
}

// INITIALIZE THREE JS

function init() {

  scene = new THREE.Scene();

  scene.background = new THREE.Color(0x090f24);

  scene.fog = new THREE.Fog(
    0x090f24,
    28,
    125
  );

  camera = new THREE.PerspectiveCamera(
    62,
    innerWidth / innerHeight,
    0.1,
    220
  );

  camera.position.set(0, 7.2, 13.5);

  camera.lookAt(0, 2, -12);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  });

  renderer.setPixelRatio(
    Math.min(devicePixelRatio, 1.8)
  );

  renderer.setSize(innerWidth, innerHeight);

  renderer.shadowMap.enabled = true;

  renderer.shadowMap.type =
    THREE.PCFSoftShadowMap;

  renderer.outputColorSpace =
    THREE.SRGBColorSpace;

  renderer.toneMapping =
    THREE.ACESFilmicToneMapping;

  renderer.toneMappingExposure = 1.18;

  game.prepend(renderer.domElement);

  clock = new THREE.Clock();

  // LIGHTS

  scene.add(
    new THREE.HemisphereLight(
      0x9bbcff,
      0x171226,
      2
    )
  );

  const moon = new THREE.DirectionalLight(
    0xd4edff,
    2.2
  );

  moon.position.set(-8, 18, 8);
  moon.castShadow = true;

  scene.add(moon);

  const pinkLight = new THREE.PointLight(
    0xff3cbf,
    28,
    35
  );

  pinkLight.position.set(8, 5, -18);
  scene.add(pinkLight);

  const cyanLight = new THREE.PointLight(
    0x39e9ff,
    25,
    35
  );

  cyanLight.position.set(-8, 5, -28);
  scene.add(cyanLight);

  buildWorld();
  buildPlayer();

  window.addEventListener('resize', onResize);

  document.getElementById('startBtn')
    .addEventListener('click', startGame);

  document.getElementById('restartBtn')
    .addEventListener('click', startGame);

  document.addEventListener('keydown', onKey);

  document.querySelectorAll(
    '.touch-controls button'
  ).forEach(button => {

    button.addEventListener('pointerdown', e => {
      e.preventDefault();
      action(button.dataset.action);
    });

  });

  renderer.setAnimationLoop(animate);
}

// CITY AND RAILWAY

function buildWorld() {

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 240),
    mat(0x10172c)
  );

  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.08, -75);

  scene.add(ground);

  const track = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.18, 220),
    mat(0x252b40)
  );

  track.position.set(0, 0, -80);
  scene.add(track);

  const railMat = mat(0x8996aa, 0.28, 0.85);

  for (const x of [-4.7, -1.6, 1.6, 4.7]) {

    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.16, 220),
      railMat
    );

    rail.position.set(x, 0.18, -80);
    scene.add(rail);
  }

  const sleeperMat = mat(0x454b61);

  for (let z = 8; z > -190; z -= 2.6) {

    const sleeper = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.13, 0.42),
      sleeperMat
    );

    sleeper.position.set(0, 0.12, z);

    scene.add(sleeper);

    roadLines.push(sleeper);
  }

  // CITY BUILDINGS

  const buildingMats = [
    0x17213b,
    0x20213d,
    0x182b42,
    0x28213d
  ].map(c => mat(c));

  for (const side of [-1, 1]) {

    for (let i = 0; i < 24; i++) {

      const h = 5 + Math.random() * 15;
      const w = 3 + Math.random() * 3;
      const d = 5 + Math.random() * 7;

      const building = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        buildingMats[i % buildingMats.length]
      );

      building.position.set(
        side * (9 + Math.random() * 8),
        h / 2,
        -i * 9 - 8
      );

      scene.add(building);

      buildings.push(building);
    }
  }

  // STREET LIGHTS

  const lampMat = mat(0x26354e);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x62fff1
  });

  for (const side of [-1, 1]) {

    for (let z = 5; z > -180; z -= 22) {

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.08, 0.12, 5, 8
        ),
        lampMat
      );

      pole.position.set(side * 6.3, 2.5, z);

      scene.add(pole);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10),
        glowMat
      );

      bulb.position.set(side * 6.3, 5, z);

      scene.add(bulb);
    }
  }
}

// 3D PLAYER

function makeLimb(color, length) {

  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, length, 0.32),
    mat(color)
  );

  mesh.castShadow = true;

  return mesh;
}

function buildPlayer() {

  player = new THREE.Group();

  const skin = mat(0xf0b88f);
  const jacket = mat(0x14c9c6);
  const dark = mat(0x18213a);
  const pink = mat(0xff4fc8);

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.15, 0.52),
    jacket
  );

  torso.position.y = 1.55;
  player.add(torso);

  const chest = new THREE.Mesh(
    new THREE.BoxGeometry(0.98, 0.16, 0.55),
    pink
  );

  chest.position.y = 1.58;
  player.add(chest);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 24, 18),
    skin
  );

  head.position.y = 2.42;
  player.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.39, 20, 12,
      0, Math.PI * 2, 0, Math.PI * 0.48
    ),
    dark
  );

  hair.position.y = 2.55;
  player.add(hair);

  const armL = makeLimb(0x14c9c6, 0.85);
  const armR = makeLimb(0x14c9c6, 0.85);

  armL.position.set(-0.62, 1.52, 0);
  armR.position.set(0.62, 1.52, 0);

  const legL = makeLimb(0x263451, 0.9);
  const legR = makeLimb(0x263451, 0.9);

  legL.position.set(-0.27, 0.55, 0);
  legR.position.set(0.27, 0.55, 0);

  player.add(armL, armR, legL, legR);

  playerParts = {
    armL,
    armR,
    legL,
    legR,
    torso
  };

  player.position.set(0, 0, 5);

  scene.add(player);
}

// OBSTACLES

function makeObstacle(type, laneIndex, z = -95) {

  const group = new THREE.Group();

  group.position.set(laneX[laneIndex], 0, z);

  if (type === 'train') {

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 3.4, 9),
      mat(0x263e62, 0.3, 0.65)
    );

    body.position.y = 1.8;
    group.add(body);

    const front = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 1.1, 0.12),
      mat(0x4c7390)
    );

    front.position.set(0, 2.7, 4.56);
    group.add(front);

    for (const x of [-0.7, 0.7]) {

      const window = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.75, 0.08),
        new THREE.MeshBasicMaterial({
          color: 0x61f8ee
        })
      );

      window.position.set(x, 2.45, 4.64);
      group.add(window);
    }

  } else if (type === 'barrier') {

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 1.05, 0.38),
      mat(0xffb547)
    );

    board.position.y = 1.05;
    group.add(board);

    for (const x of [-0.82, 0.82]) {

      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 1.15, 0.2),
        mat(0xeeeeef)
      );

      leg.position.set(x, 0.55, 0);
      group.add(leg);
    }

  } else {

    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.32, 0.4),
      mat(0xff4fc8)
    );

    beam.position.y = 1.35;
    group.add(beam);

    for (const x of [-1.15, 1.15]) {

      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 2.7, 0.28),
        mat(0x64718e)
      );

      post.position.set(x, 1.25, 0);
      group.add(post);
    }
  }

  scene.add(group);

  obstacles.push({
    group,
    type,
    lane: laneIndex,
    passed: false
  });
}

// COINS

function makeCoin(laneIndex, z) {

  const coin = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.13, 12, 24),
    new THREE.MeshStandardMaterial({
      color: 0xffd45c,
      metalness: 0.8,
      roughness: 0.2,
      emissive: 0x9a5b00
    })
  );

  coin.position.set(laneX[laneIndex], 1.5, z);

  scene.add(coin);

  coinObjects.push({
    mesh: coin,
    lane: laneIndex,
    taken: false
  });
}

// RANDOM SPAWNING

function spawnPattern() {

  const l = Math.floor(Math.random() * 3);

  const types = [
    'train',
    'barrier',
    'gate'
  ];

  const type = types[
    Math.floor(Math.random() * types.length)
  ];

  makeObstacle(type, l);

  if (Math.random() > 0.32) {

    const coinLane = Math.floor(Math.random() * 3);

    for (let i = 0; i < 5; i++) {
      makeCoin(coinLane, -76 - i * 3);
    }
  }
}

// START GAME

function startGame() {

  obstacles.forEach(o => scene.remove(o.group));

  coinObjects.forEach(c => scene.remove(c.mesh));

  obstacles = [];
  coinObjects = [];

  lane = 1;
  targetX = laneX[1];

  player.position.x = targetX;

  score = 0;
  coinCount = 0;
  speed = 22;

  jumpY = 0;
  jumpV = 0;
  slideTimer = 0;

  spawnTimer = 1.3;
  coinTimer = 2;

  state = 'playing';

  startScreen.classList.add('hidden');
  overScreen.classList.add('hidden');

  updateHud();
}

// GAME OVER

function endGame() {

  if (state !== 'playing') return;

  state = 'over';

  const final = Math.floor(score);

  document.getElementById('finalScore').textContent = final;
  document.getElementById('finalCoins').textContent = coinCount;

  if (final > best) {

    best = final;

    localStorage.setItem(
      'neonRunner3DBest',
      best
    );

    bestEl.textContent = String(best).padStart(5, '0');
  }

  overScreen.classList.remove('hidden');
}

// CONTROLS

function move(dir) {

  if (state !== 'playing') return;

  lane = Math.max(0, Math.min(2, lane + dir));

  targetX = laneX[lane];
}

function jump() {

  if (state === 'playing' && jumpY <= 0.01 && slideTimer <= 0) {
    jumpV = 10.5;
  }
}

function slide() {

  if (state === 'playing' && jumpY <= 0.1) {
    slideTimer = 0.8;
  }
}

function action(a) {

  if (a === 'left') move(-1);
  if (a === 'right') move(1);
  if (a === 'jump') jump();
  if (a === 'slide') slide();
}

function onKey(e) {

  const k = e.key.toLowerCase();

  if ([
    'arrowleft',
    'arrowright',
    'arrowup',
    'arrowdown',
    ' '
  ].includes(k)) {
    e.preventDefault();
  }

  if (k === 'arrowleft' || k === 'a') action('left');
  if (k === 'arrowright' || k === 'd') action('right');
  if (k === 'arrowup' || k === 'w' || k === ' ') action('jump');
  if (k === 'arrowdown' || k === 's') action('slide');
}

// HUD

function updateHud() {

  scoreEl.textContent =
    String(Math.floor(score)).padStart(5, '0');

  coinsEl.textContent =
    String(coinCount).padStart(2, '0');
}

// RESIZE

function onResize() {

  camera.aspect = innerWidth / innerHeight;

  camera.fov = innerWidth < 600 ? 68 : 62;

  camera.updateProjectionMatrix();

  renderer.setSize(innerWidth, innerHeight);
}

// UPDATE GAME

function update(dt) {

  if (state !== 'playing') return;

  score += dt * speed * 0.42;

  speed = Math.min(39, 22 + score * 0.012);

  spawnTimer -= dt;
  coinTimer -= dt;

  if (spawnTimer <= 0) {

    spawnPattern();

    spawnTimer =
      Math.max(0.72, 1.45 - score * 0.0006)
      + Math.random() * 0.35;
  }

  if (coinTimer <= 0) {

    const l = Math.floor(Math.random() * 3);

    for (let i = 0; i < 5; i++) {
      makeCoin(l, -85 - i * 3);
    }

    coinTimer = 3.2 + Math.random() * 1.2;
  }

  // PLAYER MOVEMENT

  targetX = laneX[lane];

  player.position.x = THREE.MathUtils.damp(
    player.position.x,
    targetX,
    12,
    dt
  );

  // JUMP PHYSICS

  if (jumpV !== 0 || jumpY > 0) {

    jumpY += jumpV * dt;

    jumpV -= 27 * dt;

    if (jumpY < 0) {
      jumpY = 0;
      jumpV = 0;
    }
  }

  if (slideTimer > 0) {
    slideTimer -= dt;
  }

  player.position.y = jumpY;

  player.scale.y = slideTimer > 0 ? 0.58 : 1;

  player.position.y +=
    slideTimer > 0 ? -0.42 : 0;

  // RUNNING ANIMATION

  const t = clock.elapsedTime * 12;

  if (slideTimer <= 0) {

    playerParts.legL.rotation.x =
      Math.sin(t) * 0.75;

    playerParts.legR.rotation.x =
      Math.sin(t + Math.PI) * 0.75;

    playerParts.armL.rotation.x =
      Math.sin(t + Math.PI) * 0.65;

    playerParts.armR.rotation.x =
      Math.sin(t) * 0.65;
  }

  // MOVE TRACK

  roadLines.forEach(s => {

    s.position.z += speed * dt;

    if (s.position.z > 12) {
      s.position.z = -195;
    }
  });

  // MOVE BUILDINGS

  buildings.forEach(b => {

    b.position.z += speed * dt * 0.55;

    if (b.position.z > 20) {
      b.position.z -= 220;
    }
  });

  // OBSTACLE COLLISION

  obstacles.forEach(o => {

    o.group.position.z += speed * dt;

    if (!o.passed && o.group.position.z > 3.8) {

      o.passed = true;

      const sameLane = o.lane === lane;

      const safe =
        (o.type === 'barrier' && jumpY > 1.1) ||
        (o.type === 'gate' && slideTimer > 0);

      if (sameLane && !safe) {
        endGame();
      }
    }
  });

  obstacles = obstacles.filter(o => {

    if (o.group.position.z > 16) {

      scene.remove(o.group);

      return false;
    }

    return true;
  });

  // COIN COLLECTION

  coinObjects.forEach(c => {

    c.mesh.position.z += speed * dt;

    c.mesh.rotation.y += dt * 4;

    if (
      !c.taken &&
      c.lane === lane &&
      Math.abs(c.mesh.position.z - 4.7) < 1.15
    ) {

      c.taken = true;

      coinCount++;

      score += 35;

      scene.remove(c.mesh);
    }
  });

  coinObjects = coinObjects.filter(c => {

    if (c.taken || c.mesh.position.z > 15) {

      scene.remove(c.mesh);

      return false;
    }

    return true;
  });

  camera.position.x = THREE.MathUtils.damp(
    camera.position.x,
    player.position.x * 0.12,
    2.5,
    dt
  );

  camera.lookAt(player.position.x * 0.12, 2, -13);

  updateHud();
}

// MAIN LOOP

function animate() {

  const dt = Math.min(clock.getDelta(), 0.04);

  if (state === 'playing') {
    update(dt);
  }

  renderer.render(scene, camera);
}

init();
