'use strict';

const byId = (id) => document.getElementById(id);
const screens = { start: byId('startScreen'), game: byId('gameScreen'), over: byId('gameOverScreen') };
const canvas = byId('gameCanvas');
const ctx = canvas.getContext('2d');
const jumpButton = byId('jumpButton');

const LEVELS = [
  { name:'Green Valley', icon:'🌳', sky:'#9be7ff', ground:'#6ecf68', speed:270, spawn:1.70, threshold:0 },
  { name:'Jungle', icon:'🌴', sky:'#72dbc4', ground:'#318c43', speed:285, spawn:1.62, threshold:700 },
  { name:'Desert', icon:'🏜️', sky:'#ffd995', ground:'#dea13b', speed:300, spawn:1.54, threshold:1550 },
  { name:'Snow', icon:'❄️', sky:'#dff7ff', ground:'#e8faff', speed:315, spawn:1.47, threshold:2550 },
  { name:'Volcano', icon:'🌋', sky:'#ff9d78', ground:'#61312e', speed:330, spawn:1.40, threshold:3700 },
  { name:'Moon', icon:'🌙', sky:'#1e2c61', ground:'#a6adb7', speed:345, spawn:1.34, threshold:5000 },
  { name:'Storm', icon:'⛈️', sky:'#78818f', ground:'#47515d', speed:360, spawn:1.28, threshold:6450 },
  { name:'Robot City', icon:'🤖', sky:'#aeb8ff', ground:'#66788b', speed:375, spawn:1.22, threshold:8050 },
  { name:'Meteor World', icon:'☄️', sky:'#50227d', ground:'#7f3825', speed:390, spawn:1.17, threshold:9800 },
  { name:'Rainbow Kingdom', icon:'🌈', sky:'#ecaaf7', ground:'#79db8b', speed:405, spawn:1.12, threshold:11700 }
];

let selfieData = '';
let selfieImage = null;
let running = false;
let paused = false;
let rafId = 0;
let lastFrame = 0;
let startedAt = 0;
let score = 0;
let coins = 0;
let level = 1;
let spawnClock = 0;
let coinClock = 0;
let announcementClock = 0;
let obstacles = [];
let coinItems = [];
let particles = [];

const player = { x:145, y:390, w:76, h:86, vy:0, jumps:0 };

function cleanName(value) {
  return String(value || '').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 16);
}

function showScreen(name) {
  Object.values(screens).forEach((screen) => screen.classList.remove('active'));
  screens[name].classList.add('active');
  jumpButton.hidden = name === 'over';
}

function updateHud() {
  byId('hudScore').textContent = Math.floor(score).toLocaleString('en-GB');
  byId('hudLevel').textContent = String(level);
  byId('hudCoins').textContent = String(coins);
}

function announce(text, duration = 1100) {
  byId('announcement').textContent = text;
  announcementClock = duration;
}

function renderLeaderboard(element, rows) {
  element.innerHTML = '';
  if (!rows.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'No scores yet — be the first!';
    element.append(empty);
    return;
  }
  rows.forEach((row) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    const scoreEl = document.createElement('span');
    const levelEl = document.createElement('span');
    name.className = 'player-name';
    scoreEl.className = 'score';
    levelEl.className = 'level-badge';
    name.textContent = row.name;
    scoreEl.textContent = Number(row.score).toLocaleString('en-GB');
    levelEl.textContent = `L${row.level}`;
    item.append(name, scoreEl, levelEl);
    element.append(item);
  });
}

async function loadLeaderboard(targetId = 'leaderboardList') {
  const status = targetId === 'leaderboardList' ? byId('leaderboardStatus') : byId('submitStatus');
  status.textContent = 'Loading scores…';
  try {
    const response = await fetch('/api/leaderboard', { cache:'no-store', headers:{ accept:'application/json' } });
    if (!response.ok) throw new Error('Leaderboard request failed');
    const data = await response.json();
    const rows = Array.isArray(data.scores) ? data.scores : [];
    renderLeaderboard(byId(targetId), rows);
    status.textContent = rows.length ? '' : 'No scores yet — be the first!';
    if (targetId === 'leaderboardList') byId('leaderboardUpdated').textContent = 'Updated just now';
  } catch (error) {
    renderLeaderboard(byId(targetId), []);
    status.textContent = 'Leaderboard unavailable. Check the Cloudflare database binding.';
  }
}

function resetGame() {
  score = 0;
  coins = 0;
  level = 1;
  obstacles = [];
  coinItems = [];
  particles = [];
  spawnClock = 2.8;
  coinClock = 1.1;
  player.y = 390;
  player.vy = 0;
  player.jumps = 0;
  updateHud();
}

function startGame() {
  const name = cleanName(byId('playerName').value);
  if (!name) {
    byId('startHint').textContent = 'Please enter a first name or nickname';
    byId('playerName').focus();
    return;
  }
  localStorage.setItem('dinoName', name);
  byId('hudName').textContent = name;
  resetGame();
  showScreen('game');
  running = true;
  paused = false;
  startedAt = performance.now();
  lastFrame = performance.now();
  announce('LEVEL 1\nGREEN VALLEY', 1500);
  performJump();
  rafId = requestAnimationFrame(loop);
}

function performJump() {
  if (player.jumps >= 2) return;
  player.vy = -650;
  player.jumps += 1;
  particleBurst(player.x + 28, player.y + 75, '#ffffff');
}

function jumpOrStart() {
  if (!running) {
    if (screens.start.classList.contains('active')) startGame();
    return;
  }
  if (!paused) performJump();
}

function spawnObstacle() {
  const pool = ['🌵','🪨','🍌','📚','🍩','🐔','⚽','🛹'];
  const available = Math.min(pool.length, 2 + Math.ceil(level / 2));
  const emoji = pool[Math.floor(Math.random() * available)];
  const size = 52 + Math.min(18, level * 2);
  obstacles.push({ x:canvas.width + 30, y:476 - size, w:size * .82, h:size, size, emoji, passed:false });
}

function spawnCoin() {
  coinItems.push({ x:canvas.width + 20, y:285 + Math.random() * 130, r:18, spin:0 });
}

function particleBurst(x, y, colour) {
  for (let i = 0; i < 9; i += 1) {
    particles.push({ x, y, vx:(Math.random() - .5) * 180, vy:(Math.random() - .75) * 190, life:.65, colour });
  }
}

function levelForScore(currentScore) {
  let resolved = 1;
  for (let i = 1; i < LEVELS.length; i += 1) {
    if (currentScore >= LEVELS[i].threshold) resolved = i + 1;
  }
  return resolved;
}

function update(dt) {
  const currentLevel = LEVELS[level - 1];
  score += dt * (72 + level * 5);

  const newLevel = levelForScore(score);
  if (newLevel !== level) {
    level = newLevel;
    announce(`LEVEL ${level}\n${LEVELS[level - 1].name.toUpperCase()}`, 1500);
    particleBurst(canvas.width / 2, 220, '#ffd43b');
  }

  player.vy += 1700 * dt;
  player.y += player.vy * dt;
  if (player.y >= 390) {
    player.y = 390;
    player.vy = 0;
    player.jumps = 0;
  }

  spawnClock -= dt;
  if (spawnClock <= 0) {
    spawnObstacle();
    const variability = .25 + Math.random() * .50;
    spawnClock = currentLevel.spawn + variability;
  }

  coinClock -= dt;
  if (coinClock <= 0) {
    spawnCoin();
    coinClock = .9 + Math.random() * 1.4;
  }

  obstacles.forEach((item) => { item.x -= currentLevel.speed * dt; });
  coinItems.forEach((item) => { item.x -= currentLevel.speed * dt; item.spin += dt * 8; });
  particles.forEach((item) => {
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.vy += 500 * dt;
    item.life -= dt;
  });

  obstacles = obstacles.filter((item) => item.x > -100);
  coinItems = coinItems.filter((item) => item.x > -50);
  particles = particles.filter((item) => item.life > 0);

  const hitbox = { x:player.x + 13, y:player.y + 9, w:player.w - 26, h:player.h - 11 };
  for (const obstacle of obstacles) {
    const obstacleBox = { x:obstacle.x + 6, y:obstacle.y + 5, w:obstacle.w - 12, h:obstacle.h - 5 };
    if (rectanglesOverlap(hitbox, obstacleBox)) {
      finishGame();
      return;
    }
  }

  coinItems = coinItems.filter((coin) => {
    const collected = coin.x + coin.r > hitbox.x && coin.x - coin.r < hitbox.x + hitbox.w && coin.y + coin.r > hitbox.y && coin.y - coin.r < hitbox.y + hitbox.h;
    if (collected) {
      coins += 1;
      score += 65;
      particleBurst(coin.x, coin.y, '#ffd43b');
    }
    return !collected;
  });

  if (announcementClock > 0) {
    announcementClock -= dt * 1000;
    if (announcementClock <= 0) byId('announcement').textContent = '';
  }

  updateHud();
}

function rectanglesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function drawBackground(config) {
  ctx.globalAlpha = .20;
  ctx.font = '82px sans-serif';
  for (let i = 0; i < 6; i += 1) {
    const x = 110 + i * 210 - (score * .28) % 210;
    const y = 115 + (i % 2) * 95;
    ctx.fillText(config.icon, x, y);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,.82)';
  ctx.font = 'bold 22px Arial';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LEVEL ${level} • ${config.name}`, 22, 38);
}

function drawCoin(coin) {
  ctx.save();
  ctx.translate(coin.x, coin.y);
  ctx.scale(Math.abs(Math.cos(coin.spin)) + .18, 1);
  ctx.fillStyle = '#ffd43b';
  ctx.beginPath();
  ctx.arc(0, 0, coin.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8b5c00';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#8b5c00';
  ctx.font = 'bold 19px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, 1);
  ctx.restore();
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.font = '76px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('🦖', 0, 8);
  if (selfieImage && selfieImage.complete) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(46, 25, 36, 0, Math.PI * 2);
    ctx.clip();
    const side = Math.min(selfieImage.naturalWidth, selfieImage.naturalHeight);
    const sx = (selfieImage.naturalWidth - side) / 2;
    const sy = (selfieImage.naturalHeight - side) / 2;
    ctx.drawImage(selfieImage, sx, sy, side, side, 10, -11, 72, 72);
    ctx.restore();
    ctx.strokeStyle = '#15314f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(46, 25, 36, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function draw() {
  const config = LEVELS[level - 1];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = config.sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawBackground(config);
  ctx.fillStyle = config.ground;
  ctx.fillRect(0, 476, canvas.width, 64);
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  for (let x = 0; x < canvas.width + 90; x += 90) {
    ctx.fillRect(x - (score * 2) % 90, 490, 44, 8);
  }
  coinItems.forEach(drawCoin);
  obstacles.forEach((obstacle) => {
    ctx.font = `${obstacle.size}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(obstacle.emoji, obstacle.x, obstacle.y);
  });
  drawPlayer();
  particles.forEach((particle) => {
    ctx.globalAlpha = Math.max(0, particle.life / .65);
    ctx.fillStyle = particle.colour;
    ctx.fillRect(particle.x, particle.y, 7, 7);
  });
  ctx.globalAlpha = 1;
}

function loop(now) {
  if (!running || paused) return;
  const dt = Math.min(.032, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  if (running) draw();
  if (running) rafId = requestAnimationFrame(loop);
}

async function finishGame() {
  if (!running) return;
  running = false;
  cancelAnimationFrame(rafId);
  const finalScore = Math.floor(score);
  const localBest = Math.max(finalScore, Number(localStorage.getItem('dinoBest') || 0));
  localStorage.setItem('dinoBest', String(localBest));

  byId('finalScore').textContent = finalScore.toLocaleString('en-GB');
  byId('finalLevel').textContent = String(level);
  byId('finalCoins').textContent = String(coins);
  byId('personalBest').textContent = localBest.toLocaleString('en-GB');
  byId('gameOverMessage').textContent = level === 10 ? 'You reached the final level!' : `You reached Level ${level}.`;
  showScreen('over');
  byId('submitStatus').textContent = 'Saving score…';

  try {
    const duration = Math.max(1, Math.round((performance.now() - startedAt) / 1000));
    const response = await fetch('/api/score', {
      method:'POST',
      headers:{ 'content-type':'application/json', accept:'application/json' },
      body:JSON.stringify({ name:cleanName(byId('playerName').value), score:finalScore, level, coins, duration })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Score could not be saved');
    byId('submitStatus').textContent = data.isPersonalBest ? '🎉 New personal best saved!' : 'Score saved. Your highest score remains on the board.';
  } catch (error) {
    byId('submitStatus').textContent = 'Score was not saved. Check the D1 binding and redeploy.';
  }

  await loadLeaderboard('gameOverLeaderboard');
}

byId('playerName').value = localStorage.getItem('dinoName') || '';
byId('playerName').addEventListener('input', (event) => {
  event.target.value = cleanName(event.target.value);
  localStorage.setItem('dinoName', event.target.value);
});

byId('selfieInput').addEventListener('change', (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = () => {
    selfieData = String(reader.result);
    selfieImage = new Image();
    selfieImage.src = selfieData;
    byId('selfiePreview').src = selfieData;
    byId('selfiePreviewWrap').hidden = false;
    byId('removeSelfie').hidden = false;
  };
  reader.readAsDataURL(file);
});

byId('removeSelfie').addEventListener('click', () => {
  selfieData = '';
  selfieImage = null;
  byId('selfieInput').value = '';
  byId('selfiePreviewWrap').hidden = true;
  byId('removeSelfie').hidden = true;
});

jumpButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  jumpOrStart();
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space' || event.code === 'ArrowUp') {
    event.preventDefault();
    jumpOrStart();
  }
});

byId('pauseButton').addEventListener('click', () => {
  if (!running) return;
  paused = !paused;
  byId('pauseButton').textContent = paused ? '▶' : 'Ⅱ';
  if (paused) {
    cancelAnimationFrame(rafId);
    announce('PAUSED', 60000);
  } else {
    byId('announcement').textContent = '';
    announcementClock = 0;
    lastFrame = performance.now();
    rafId = requestAnimationFrame(loop);
  }
});

byId('playAgain').addEventListener('click', async () => {
  showScreen('start');
  byId('startHint').textContent = 'Enter a nickname, then press JUMP';
  await loadLeaderboard();
});

byId('refreshLeaderboard').addEventListener('click', () => loadLeaderboard());

showScreen('start');
loadLeaderboard();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
