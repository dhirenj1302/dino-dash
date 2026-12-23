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
  {name:'Rainbow Kingdom', sky:'#f3c6ff', ground:'#8ecf78', speed:485, spawn:1.06, obstacle:4, scoreEnd:13250},
  {name:'Underwater Kingdom',sky:'#42b9d7',ground:'#367c99',speed:495,spawn:1.04,obstacle:4,scoreEnd:15500},
  {name:'Haunted Forest',sky:'#443b65',ground:'#364c48',speed:505,spawn:1.02,obstacle:4,scoreEnd:18000},
  {name:'Candy Land',sky:'#ffc2e7',ground:'#e88bb7',speed:515,spawn:1.00,obstacle:4,scoreEnd:20750},
  {name:'Alien Planet',sky:'#463d8d',ground:'#7763aa',speed:525,spawn:.98,obstacle:4,scoreEnd:23750},
  {name:'Dragon Kingdom',sky:'#ef835c',ground:'#704c42',speed:0,spawn:99,obstacle:4,scoreEnd:28750},
  {name:'Pirate Island',sky:'#79d9ed',ground:'#d7ac64',speed:535,spawn:.96,obstacle:4,scoreEnd:32000},
  {name:'Jurassic Jungle',sky:'#a3db83',ground:'#397c46',speed:545,spawn:.94,obstacle:4,scoreEnd:35500},
  {name:'Cyber City',sky:'#34376c',ground:'#495278',speed:555,spawn:.92,obstacle:4,scoreEnd:39250},
  {name:'Galaxy Adventure',sky:'#24254f',ground:'#706b9a',speed:565,spawn:.90,obstacle:4,scoreEnd:43250},
  {name:"Titan's Fortress",sky:'#637c98',ground:'#414c62',speed:0,spawn:99,obstacle:4,scoreEnd:999999}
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
  leaderboardList.innerHTML = list.slice(0,20).map((p,i)=>`<li><span class="rank">${i+1}</span><span>${escapeHtml(p.name||p.nickname||'Player')}</span><span class="score">${Number(p.score ?? p.best_score ?? 0).toLocaleString()}</span><span class="lvl">L${Number(p.best_level ?? p.level ?? 1)}</span></li>`).join('');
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
  $('gameOverScreen').querySelector('h2').textContent='GAME OVER';currentPlayer=name;localStorage.setItem('dinoNickname',name);
  $('gameOverScreen').querySelector('h2').textContent='GAME OVER';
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
  const r=run,lvl=LEVELS[r.level-1]; if(r.boss){updateBoss(dt);return;} r.elapsed+=dt; r.score+=dt*(76+r.level*5);
  const next=r.level<LEVELS.length && r.score>=LEVELS[r.level-1].scoreEnd;
  if(next){r.level++;showLevelBanner();if(r.level%5===0){startBoss();return;}}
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
  if(r.boss)drawBoss();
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
  else if(level>=11){for(let x=25;x<r.w;x+=95){ctx.fillStyle=['#56e0bc','#25263b','#ff70b5','#a9ff7c','#592c36'][level-11];ctx.beginPath();if(level===11){ctx.ellipse(x,r.groundY-35,16,48,0,0,Math.PI*2);}else if(level===12){ctx.fillRect(x-5,r.groundY-95,10,95);ctx.moveTo(x-32,r.groundY-55);ctx.lineTo(x,r.groundY-135);ctx.lineTo(x+32,r.groundY-55);}else if(level===13){ctx.fillRect(x-4,r.groundY-65,8,65);ctx.arc(x,r.groundY-78,25,0,Math.PI*2);}else if(level===14){ctx.ellipse(x,r.groundY-100,36,12,0,0,Math.PI*2);}else{ctx.fillRect(x-20,r.groundY-85,40,85);ctx.fillRect(x-20,r.groundY-100,10,15);ctx.fillRect(x+10,r.groundY-100,10,15);}ctx.fill();}}
  else if(level===16){ctx.fillStyle='#865b36';for(let x=30;x<r.w;x+=240){ctx.fillRect(x,r.groundY-45,130,35);ctx.fillRect(x+60,r.groundY-145,5,100);ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(x+65,r.groundY-140);ctx.lineTo(x+125,r.groundY-70);ctx.lineTo(x+65,r.groundY-70);ctx.fill();ctx.fillStyle='#865b36';}}
  else if(level===17){ctx.fillStyle='#246b3a';for(let x=20;x<r.w;x+=95){ctx.fillRect(x,r.groundY-120,12,120);for(let i=0;i<3;i++){ctx.beginPath();ctx.ellipse(x+6,r.groundY-120+i*20,45,16,i*.4,0,Math.PI*2);ctx.fill();}}}
  else if(level===18){for(let x=0;x<r.w;x+=80){ctx.fillStyle='#182044';ctx.fillRect(x,r.groundY-160,60,160);ctx.fillStyle='#56f7ff';for(let y=r.groundY-145;y<r.groundY-10;y+=25)ctx.fillRect(x+10,y,40,4);}}
  else if(level===19){ctx.fillStyle='#fff';for(let i=0;i<60;i++)ctx.fillRect((i*97)%r.w,(i*47)%Math.max(1,r.groundY-30),2,2);ctx.fillStyle='#d9a5ff';ctx.beginPath();ctx.arc(r.w*.7,85,48,0,Math.PI*2);ctx.fill();}
  else if(level===20){ctx.fillStyle='#263b56';for(let x=0;x<r.w;x+=100){ctx.fillRect(x,r.groundY-145,80,145);ctx.fillStyle='#65faff';ctx.fillRect(x+15,r.groundY-120,50,5);ctx.fillStyle='#263b56';}}
  else {ctx.fillStyle='rgba(255,255,255,.35)' ;for(let x=0;x<r.w;x+=100)ctx.fillRect(x,r.groundY-80-(x%3)*30,55,80+(x%3)*30);}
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
async function loadGameOverLeaderboard(){try{const r=await fetch('/api/leaderboard',{cache:'no-store'});const d=await r.json();const p=d.players||d.scores||d||[];$('gameOverLeaderboard').innerHTML=p.slice(0,5).map((x,i)=>`<div><span>${i+1}. ${escapeHtml(x.name||'Player')}</span><strong>${Number(x.score??x.best_score??0).toLocaleString()}</strong></div>`).join('');}catch{$('gameOverLeaderboard').innerHTML='';}}

function startBoss(){
  const config={5:{name:'VOLCANO MONSTER',hp:10,bonus:1000,interval:2.0,speed:230,color:'#e36b25'},10:{name:'RAINBOW ROBOT',hp:15,bonus:2500,interval:1.65,speed:265,color:'#7856c9'},15:{name:'DRAGON KING',hp:20,bonus:5000,interval:1.35,speed:300,color:'#a92c48'},20:{name:'MEGA MECHA REX',hp:30,bonus:10000,interval:1.6,speed:290,color:'#647e99'}}[run.level];
  run.obstacles=[];run.coinsArr=[];run.boss={...config,maxHp:config.hp,lives:3,shots:[],fire:[],timer:2,cooldown:0,inv:0,won:false};
  $('levelValue').textContent=run.level;
  const banner=$('levelBanner');banner.textContent=run.boss.name+'! Tap screen to shoot';banner.classList.remove('hidden');
}
canvas.style.touchAction='none';
canvas.addEventListener('pointerdown',e=>{if(!run?.boss||run.over||state!=='game')return;e.preventDefault();const b=run.boss;if(b.cooldown>0)return;b.cooldown=.14;b.shots.push({x:run.player.x+55,y:run.player.y+38});});
function updateBoss(dt){
 const r=run,b=r.boss,p=r.player;r.elapsed+=dt;b.cooldown-=dt;b.inv-=dt;
 p.vy+=1900*dt;p.y+=p.vy*dt;if(p.y>=r.groundY-p.h){p.y=r.groundY-p.h;p.vy=0;p.jumps=0;}
 const bx=r.w- Math.min(105,r.w*.25), by=r.groundY-105;
 b.timer-=dt;if(b.timer<=0){const phase=r.level===20?(b.hp>20?0:b.hp>10?1:2):0;b.timer=b.interval-phase*.25;b.fire.push({x:bx-25,y:r.groundY-25});}
 for(const a of b.shots){a.x+=720*dt;if(a.x>=bx-38&&a.x<=bx+45&&a.y>=by-45&&a.y<=r.groundY){a.hit=true;b.hp--;}}
 b.shots=b.shots.filter(a=>!a.hit&&a.x<r.w+20);
 if(b.hp<=0){b.won=true;r.score=Math.max(r.score+b.bonus,LEVELS[r.level-1].scoreEnd===999999?0:LEVELS[r.level-1].scoreEnd);$('scoreValue').textContent=Math.floor(r.score).toLocaleString();if(r.level===20){endGame();$('gameOverScreen').querySelector('h2').textContent='VICTORY! MECHA REX DEFEATED';return;}r.boss=null;r.level++;r.spawnTimer=2.9;$('levelValue').textContent=r.level;showLevelBanner();return;}
 for(const a of b.fire){a.x-=(b.speed+(r.level===20?(b.hp>20?0:b.hp>10?35:70):0))*dt;if(!a.hit&&b.inv<=0&&circleRect({x:a.x,y:a.y,r:13},p)){a.hit=true;b.lives--;b.inv=1.1;}}
 b.fire=b.fire.filter(a=>!a.hit&&a.x>-20);if(b.lives<=0){endGame();return;}
 $('scoreValue').textContent=Math.floor(r.score).toLocaleString();$('levelValue').textContent=r.level;
}
function drawBoss(){
 const r=run,b=r.boss,p=r.player,x=r.w-Math.min(105,r.w*.25),y=r.groundY-105;
 ctx.save();ctx.fillStyle=b.color;if(r.level===20){ctx.fillRect(x-43,y+12,78,76);ctx.fillRect(x-58,y-24,70,43);ctx.fillRect(x-35,y+85,18,20);ctx.fillRect(x+12,y+85,18,20);ctx.beginPath();ctx.moveTo(x+30,y+35);ctx.lineTo(x+65,y+12);ctx.lineTo(x+30,y+65);ctx.fill();ctx.fillStyle='#65faff';ctx.fillRect(x-48,y-13,18,9);ctx.fillRect(x-20,y+38,40,9);ctx.fillStyle='#263b56';ctx.fillRect(x-54,y+5,35,6);}else if(r.level===10){ctx.fillRect(x-40,y-20,80,110);ctx.fillStyle='#b9e8ff';ctx.fillRect(x-30,y-10,60,28);ctx.fillStyle='#333';ctx.fillRect(x-22,y,12,8);ctx.fillRect(x+10,y,12,8);}else if(r.level===5){ctx.beginPath();ctx.moveTo(x-48,y+95);ctx.lineTo(x-20,y-35);ctx.lineTo(x+15,y-15);ctx.lineTo(x+48,y+95);ctx.fill();ctx.fillStyle='#ffcf49';ctx.fillRect(x-20,y+10,12,9);ctx.fillRect(x+8,y+10,12,9);}else{ctx.beginPath();ctx.ellipse(x,y+55,43,52,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.moveTo(x,y+25);ctx.lineTo(x+45,y-35);ctx.lineTo(x+30,y+65);ctx.fill();ctx.beginPath();ctx.arc(x-15,y,32,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffce54';ctx.beginPath();ctx.moveTo(x-40,y-22);ctx.lineTo(x-34,y-52);ctx.lineTo(x-17,y-29);ctx.lineTo(x,y-52);ctx.lineTo(x+9,y-22);ctx.fill();ctx.fillStyle='white';ctx.beginPath();ctx.arc(x-28,y-4,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#222';ctx.fillRect(x-31,y-7,4,6);}
 for(const a of b.fire){ctx.fillStyle='#ff5b22';ctx.beginPath();ctx.arc(a.x,a.y,13,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffd64c';ctx.beginPath();ctx.arc(a.x,a.y,6,0,Math.PI*2);ctx.fill();}
 for(const a of b.shots){ctx.fillStyle='#56f7ff';ctx.fillRect(a.x,a.y,18,5);}
 ctx.fillStyle='#263b56';ctx.fillRect(p.x+46,p.y+35,28,10);ctx.fillStyle='#56f7ff';ctx.fillRect(p.x+69,p.y+36,8,7);
 ctx.fillStyle='#263b56';ctx.fillRect(15,15,r.w-30,16);ctx.fillStyle='#ef455b';ctx.fillRect(15,15,(r.w-30)*Math.max(0,b.hp)/b.maxHp,16);ctx.fillStyle='#fff';ctx.font='bold 14px Arial';ctx.fillText(b.name+' '+Math.max(0,b.hp)+'/'+b.maxHp,20,28);ctx.fillStyle='#263b56';ctx.fillText('Lives: '+b.lives+'  |  Tap screen to shoot',15,52);ctx.restore();
}
loadLeaderboard();
if('serviceWorker'  in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
