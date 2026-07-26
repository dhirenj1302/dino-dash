'use strict';

const $ = (id) => document.getElementById(id);
const screens = { start: $('startScreen'), game: $('gameScreen'), over: $('gameOverScreen') };
const canvas = $('gameCanvas');
const ctx = canvas.getContext('2d');
const jumpButton = $('jumpButton');
const nicknameInput = $('nickname');
const leaderboardList = $('leaderboardList');
const leaderboardStatus = $('leaderboardStatus');
const selfieInput = $('selfieInput');
const selfiePreview = $('selfiePreview');
const selfiePreviewWrap = $('selfiePreviewWrap');

let state = 'start';
let selfieImage = null;
let selfieData = localStorage.getItem('dinoSelfie') || '';
let currentPlayer = localStorage.getItem('dinoNickname') || '';
let run = null;
let rafId = 0;
let lastTime = 0;

nicknameInput.value = currentPlayer;
if (selfieData) loadSelfie(selfieData);

const LEVELS = [
  {name:'Green Valley', sky:'#a7ebff', ground:'#6fca56', speed:305, spawn:1.75, obstacle:1, scoreEnd:650},
  {name:'Jungle', sky:'#84dfcc', ground:'#3ea64f', speed:325, spawn:1.62, obstacle:1, scoreEnd:1450},
  {name:'Desert', sky:'#ffd58a', ground:'#ddad4c', speed:345, spawn:1.52, obstacle:2, scoreEnd:2400},
  {name:'Snow', sky:'#dff7ff', ground:'#c8e6ee', speed:365, spawn:1.43, obstacle:2, scoreEnd:3500},
  {name:'Volcano', sky:'#f39b76', ground:'#6b4039', speed:385, spawn:1.36, obstacle:2, scoreEnd:4750},
  {name:'Moon', sky:'#172c57', ground:'#7180a7', speed:405, spawn:1.30, obstacle:3, scoreEnd:6150},
  {name:'Storm', sky:'#718aa5', ground:'#4e785f', speed:425, spawn:1.24, obstacle:3, scoreEnd:7700},
  {name:'Robot City', sky:'#9ec6dc', ground:'#6a7889', speed:445, spawn:1.18, obstacle:3, scoreEnd:9400},
  {name:'Meteor World', sky:'#5c396d', ground:'#5b4a52', speed:465, spawn:1.12, obstacle:4, scoreEnd:11250},
  {name:'Rainbow Kingdom', sky:'#f3c6ff', ground:'#8ecf78', speed:485, spawn:1.06, obstacle:4, scoreEnd:999999}
];

function showScreen(name){
  Object.values(screens).forEach(s=>s.classList.remove('active'));
  screens[name].classList.add('active');
  state = name;
}

async function loadLeaderboard(){
  leaderboardStatus.textContent = 'Refreshing…';
  try{
    const res = await fetch('/api/leaderboard', {cache:'no-store'});
    if(!res.ok) throw new Error('Leaderboard unavailable');
    const data = await res.json();
    renderLeaderboard(data.players || data.scores || data || []);
    leaderboardStatus.textContent = 'Updated just now';
  }catch(err){
    leaderboardList.innerHTML = '<li class="empty">Leaderboard unavailable — try refresh</li>';
    leaderboardStatus.textContent = 'Could not connect';
  }
}

function renderLeaderboard(players){
  const list = Array.isArray(players) ? players : [];
  if(!list.length){ leaderboardList.innerHTML = '<li class="empty">No scores yet — be the first!</li>'; return; }
  leaderboardList.innerHTML = list.slice(0,20).map((p,i)=>`<li><span class="rank">${i+1}</span><span>${escapeHtml(p.name||p.nickname||'Player')}</span><span class="score">${Number(p.best_score ?? p.score ?? 0).toLocaleString()}</span><span class="lvl">L${Number(p.best_level ?? p.level ?? 1)}</span></li>`).join('');
}

function escapeHtml(s){return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));}

function loadSelfie(src){
  const img = new Image();
  img.onload=()=>{selfieImage=img;selfiePreview.src=src;selfiePreviewWrap.classList.remove('hidden');};
  img.src=src;
}

selfieInput.addEventListener('change',()=>{
  const file=selfieInput.files && selfieInput.files[0]; if(!file)return;
  const reader=new FileReader();
  reader.onload=()=>{
    const img=new Image();
    img.onload=()=>{
      const c=document.createElement('canvas'); c.width=c.height=256;
      const x=Math.max(0,(img.width-img.height)/2), y=Math.max(0,(img.height-img.width)/2), size=Math.min(img.width,img.height);
      c.getContext('2d').drawImage(img,x,y,size,size,0,0,256,256);
      selfieData=c.toDataURL('image/jpeg',.82); localStorage.setItem('dinoSelfie',selfieData); loadSelfie(selfieData);
    }; img.src=reader.result;
  }; reader.readAsDataURL(file);
});
$('removeSelfie').addEventListener('click',()=>{selfieData='';selfieImage=null;localStorage.removeItem('dinoSelfie');selfiePreviewWrap.classList.add('hidden');selfieInput.value='';});
$('refreshLeaderboard').addEventListener('click',loadLeaderboard);
$('backToStart').addEventListener('click',()=>{showScreen('start');loadLeaderboard();});

function resizeCanvas(){
  const rect=canvas.getBoundingClientRect();
  const dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.max(640,Math.floor(rect.width*dpr)); canvas.height=Math.max(360,Math.floor(rect.height*dpr));
  ctx.setTransform(dpr,0,0,dpr,0,0);
}
window.addEventListener('resize',resizeCanvas);

function createRun(){
  const rect=canvas.getBoundingClientRect();
  return {
    w:rect.width,h:rect.height,score:0,coins:0,level:1,elapsed:0,spawnTimer:2.9,started:false,over:false,
    player:{x:Math.max(70,rect.width*.12),y:0,w:58,h:74,vy:0,jumps:0},
    obstacles:[],coinsArr:[],particles:[],clouds:Array.from({length:5},(_,i)=>({x:i*220+60,y:60+Math.random()*130,s:35+Math.random()*35})),
    groundY:rect.height*.78
  };
}

async function beginGame(){
  const name=nicknameInput.value.trim().replace(/\s+/g,' ').slice(0,16);
  if(!name){$('startHint').textContent='Please enter a nickname first';nicknameInput.focus();return;}
  currentPlayer=name;localStorage.setItem('dinoNickname',name);
  showScreen('game');
  requestAnimationFrame(()=>{
    resizeCanvas(); run=createRun(); run.player.y=run.groundY-run.player.h; countdownStart();
  });
}

async function countdownStart(){
  const el=$('countdown'); el.classList.remove('hidden');
  for(const text of ['3','2','1','GO!']){el.textContent=text;await wait(text==='GO!'?450:600);}
  el.classList.add('hidden'); run.started=true; jump(); lastTime=performance.now(); cancelAnimationFrame(rafId); rafId=requestAnimationFrame(loop);
}
function wait(ms){return new Promise(r=>setTimeout(r,ms));}

function jump(){
  if(!run || run.over || !run.started)return;
  if(run.player.jumps<2){run.player.vy=run.player.jumps===0?-690:-620;run.player.jumps++;burst(run.player.x+20,run.groundY,6,'#fff');}
}

jumpButton.addEventListener('pointerdown',(e)=>{e.preventDefault(); if(state==='start')beginGame(); else if(state==='game')jump(); else if(state==='over'){showScreen('start');loadLeaderboard();}});
window.addEventListener('keydown',(e)=>{if(e.code==='Space'||e.code==='ArrowUp'){e.preventDefault();if(state==='start')beginGame();else if(state==='game')jump();}});

function loop(t){
  if(!run||run.over)return;
  const dt=Math.min(.033,(t-lastTime)/1000||0);lastTime=t;update(dt);draw();rafId=requestAnimationFrame(loop);
}

function update(dt){
  const r=run,lvl=LEVELS[r.level-1]; r.elapsed+=dt; r.score+=dt*(76+r.level*5);
  const next=r.level<10 && r.score>=LEVELS[r.level-1].scoreEnd;
  if(next){r.level++;showLevelBanner();}
  const current=LEVELS[r.level-1];
  r.player.vy+=1900*dt;r.player.y+=r.player.vy*dt;
  if(r.player.y>=r.groundY-r.player.h){r.player.y=r.groundY-r.player.h;r.player.vy=0;r.player.jumps=0;}
  r.spawnTimer-=dt;
  if(r.spawnTimer<=0){spawnObstacle();r.spawnTimer=current.spawn*(.82+Math.random()*.42);}
  for(const o of r.obstacles)o.x-=current.speed*dt;
  for(const c of r.coinsArr){c.x-=current.speed*dt;c.spin+=dt*8;}
  r.obstacles=r.obstacles.filter(o=>o.x+o.w>-30);r.coinsArr=r.coinsArr.filter(c=>c.x>-30&&!c.hit);
  for(const p of r.particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=500*dt;p.life-=dt;}r.particles=r.particles.filter(p=>p.life>0);
  for(const c of r.clouds){c.x-=18*dt;if(c.x<-100)c.x=r.w+100;}
  for(const o of r.obstacles){if(rectHit(r.player,o,{x:8,y:8,w:-16,h:-8}))return endGame();}
  for(const c of r.coinsArr){if(!c.hit&&circleRect(c,r.player)){c.hit=true;r.coins++;r.score+=40;burst(c.x,c.y,10,'#ffd54e');}}
  $('scoreValue').textContent=Math.floor(r.score).toLocaleString();$('levelValue').textContent=r.level;$('coinValue').textContent=r.coins;
}

function spawnObstacle(){
  const r=run,lvl=LEVELS[r.level-1];
  const kinds=['rock','cactus','stump','meteor']; const kind=kinds[Math.min(kinds.length-1,Math.floor(Math.random()*lvl.obstacle))];
  const dims=kind==='cactus'?{w:44,h:74}:kind==='meteor'?{w:58,h:58}:{w:58+Math.random()*28,h:42+Math.random()*24};
  const o={x:r.w+40,y:r.groundY-dims.h,w:dims.w,h:dims.h,kind};r.obstacles.push(o);
  if(Math.random()<.72){const count=2+Math.floor(Math.random()*4);for(let i=0;i<count;i++)r.coinsArr.push({x:o.x+100+i*42,y:r.groundY-110-(i%2)*28,r:12,spin:0,hit:false});}
}

function showLevelBanner(){const b=$('levelBanner');b.textContent=`LEVEL ${run.level} — ${LEVELS[run.level-1].name}`;b.classList.remove('hidden');setTimeout(()=>b.classList.add('hidden'),1400);}

function rectHit(a,b,p={x:0,y:0,w:0,h:0}){return a.x+p.x<b.x+b.w&&a.x+a.w+p.w>b.x&&a.y+p.y<b.y+b.h&&a.y+a.h+p.h>b.y;}
function circleRect(c,r){const x=Math.max(r.x,Math.min(c.x,r.x+r.w)),y=Math.max(r.y,Math.min(c.y,r.y+r.h));return (c.x-x)**2+(c.y-y)**2<c.r**2;}
function burst(x,y,n,color){if(!run)return;for(let i=0;i<n;i++)run.particles.push({x,y,vx:(Math.random()-.5)*240,vy:-Math.random()*260,life:.5+Math.random()*.4,color});}

function draw(){
  const r=run,lvl=LEVELS[r.level-1];ctx.clearRect(0,0,r.w,r.h);
  const grad=ctx.createLinearGradient(0,0,0,r.h);grad.addColorStop(0,lvl.sky);grad.addColorStop(1,'#eefacb');ctx.fillStyle=grad;ctx.fillRect(0,0,r.w,r.h);
  drawWorld(r.level,r);drawClouds(r);ctx.fillStyle=lvl.ground;ctx.fillRect(0,r.groundY,r.w,r.h-r.groundY);ctx.fillStyle='rgba(0,0,0,.12)';ctx.fillRect(0,r.groundY, r.w,7);
  for(const c of r.coinsArr)drawCoin(c);for(const o of r.obstacles)drawObstacle(o);drawPlayer(r.player);
  for(const p of r.particles){ctx.globalAlpha=Math.max(0,p.life*2);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,5,5);}ctx.globalAlpha=1;
  ctx.fillStyle='rgba(20,53,86,.82)';ctx.font='800 18px Arial';ctx.fillText(lvl.name,18,r.h-18);
}

function drawWorld(level,r){
  ctx.save();ctx.globalAlpha=.5;
  if(level===1||level===2){ctx.fillStyle='#4b9d50';for(let x=0;x<r.w+160;x+=150){const h=80+(x%300)/4;ctx.beginPath();ctx.moveTo(x,r.groundY);ctx.lineTo(x+75,r.groundY-h);ctx.lineTo(x+150,r.groundY);ctx.fill();}}
  else if(level===3){ctx.fillStyle='#c68a38';for(let x=0;x<r.w;x+=220){ctx.beginPath();ctx.arc(x+100,r.groundY,120,Math.PI,0);ctx.fill();}}
  else if(level===4){ctx.fillStyle='#fff';for(let x=0;x<r.w;x+=190){ctx.beginPath();ctx.moveTo(x,r.groundY);ctx.lineTo(x+90,r.groundY-120);ctx.lineTo(x+180,r.groundY);ctx.fill();}}
  else if(level===5){ctx.fillStyle='#8a3a2d';ctx.beginPath();ctx.moveTo(r.w*.55,r.groundY);ctx.lineTo(r.w*.72,r.groundY-210);ctx.lineTo(r.w*.88,r.groundY);ctx.fill();}
  else if(level===6){ctx.fillStyle='#fff';for(let i=0;i<60;i++)ctx.fillRect((i*97)%r.w,(i*47)%(r.groundY-30),2,2);}
  else {ctx.fillStyle='rgba(255,255,255,.35)';for(let x=0;x<r.w;x+=100)ctx.fillRect(x,r.groundY-80-(x%3)*30,55,80+(x%3)*30);}
  ctx.restore();
}
function drawClouds(r){ctx.fillStyle='rgba(255,255,255,.72)';for(const c of r.clouds){ctx.beginPath();ctx.arc(c.x,c.y,c.s*.45,0,Math.PI*2);ctx.arc(c.x+c.s*.5,c.y+5,c.s*.35,0,Math.PI*2);ctx.arc(c.x-c.s*.5,c.y+7,c.s*.32,0,Math.PI*2);ctx.fill();}}
function drawCoin(c){ctx.save();ctx.translate(c.x,c.y);ctx.scale(Math.max(.25,Math.abs(Math.cos(c.spin))),1);ctx.fillStyle='#ffd332';ctx.strokeStyle='#9a6500';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,c.r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#a56b00';ctx.font='bold 13px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('★',0,1);ctx.restore();}
function drawObstacle(o){ctx.save();if(o.kind==='cactus'){ctx.fillStyle='#2d9b4c';roundRect(o.x,o.y,o.w,o.h,10);ctx.fill();ctx.fillRect(o.x-12,o.y+26,20,15);ctx.fillRect(o.x+o.w-5,o.y+40,18,14);}else if(o.kind==='meteor'){ctx.fillStyle='#704f4b';ctx.beginPath();ctx.arc(o.x+o.w/2,o.y+o.h/2,o.w/2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#493332';ctx.beginPath();ctx.arc(o.x+20,o.y+18,7,0,Math.PI*2);ctx.fill();}else{ctx.fillStyle=o.kind==='stump'?'#8c5a2c':'#6b7782';roundRect(o.x,o.y,o.w,o.h,12);ctx.fill();ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(o.x+10,o.y+8,o.w*.35,8);}ctx.restore();}
function roundRect(x,y,w,h,r){ctx.beginPath();ctx.roundRect?ctx.roundRect(x,y,w,h,r):(ctx.rect(x,y,w,h));}
function drawPlayer(p){
  ctx.save();
  const bob=p.vy===0?Math.sin(run.elapsed*11)*2:0;ctx.translate(p.x,p.y+bob);
  ctx.fillStyle='#38b95b';ctx.beginPath();ctx.ellipse(31,45,30,25,0,0,Math.PI*2);ctx.fill();ctx.fillRect(13,57,13,17);ctx.fillRect(39,57,13,17);
  ctx.beginPath();ctx.moveTo(6,43);ctx.lineTo(-24,32);ctx.lineTo(6,58);ctx.fill();
  const headX=34,headY=17,headR=selfieImage?31:24;
  if(selfieImage){ctx.save();ctx.beginPath();ctx.arc(headX,headY,headR,0,Math.PI*2);ctx.clip();ctx.drawImage(selfieImage,headX-headR,headY-headR,headR*2,headR*2);ctx.restore();ctx.strokeStyle='#143556';ctx.lineWidth=4;ctx.beginPath();ctx.arc(headX,headY,headR,0,Math.PI*2);ctx.stroke();}
  else{ctx.fillStyle='#47cb68';ctx.beginPath();ctx.arc(headX,headY,headR,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(42,10,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#143556';ctx.beginPath();ctx.arc(44,10,3,0,Math.PI*2);ctx.fill();ctx.fillRect(39,26,16,3);}
  ctx.restore();
}

async function endGame(){
  if(run.over)return;run.over=true;cancelAnimationFrame(rafId);
  const score=Math.floor(run.score),level=run.level,coins=run.coins;
  $('finalScore').textContent=score.toLocaleString();$('finalLevel').textContent=level;$('finalCoins').textContent=coins;$('saveStatus').textContent='Saving score…';showScreen('over');
  try{
    const res=await fetch('/api/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:currentPlayer,score,level,coins,duration:Math.max(1,Math.floor(run.elapsed))})});
    const data=await res.json();if(!res.ok)throw new Error(data.error||'Could not save');
    $('saveStatus').textContent=data.isPersonalBest===false?'Score saved — personal best unchanged':'New personal best saved!';
  }catch(e){$('saveStatus').textContent='Score could not be saved. Check the database binding.';}
  await loadGameOverLeaderboard();
}
async function loadGameOverLeaderboard(){try{const r=await fetch('/api/leaderboard',{cache:'no-store'});const d=await r.json();const p=d.players||d.scores||d||[];$('gameOverLeaderboard').innerHTML=p.slice(0,5).map((x,i)=>`<div><span>${i+1}. ${escapeHtml(x.name||'Player')}</span><strong>${Number(x.best_score??x.score??0).toLocaleString()}</strong></div>`).join('');}catch{$('gameOverLeaderboard').innerHTML='';}}

loadLeaderboard();
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
