'use strict';
// Loaded after the existing game.js. Preserve the game and replace only its end-of-game handler.
endGame = async function(){
  if(run.over)return;run.over=true;cancelAnimationFrame(rafId);
  const score=Math.floor(run.score),level=run.level,coins=run.coins;
  $('finalScore').textContent=score.toLocaleString();$('finalLevel').textContent=level;$('finalCoins').textContent=coins;$('saveStatus').textContent='Saving points…';showScreen('over');
  try {
    const res=await fetch('/api/score',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:currentPlayer,score,level,coins,duration:Math.max(1,Math.floor(run.elapsed))})});
    const data=await res.json();if(!res.ok)throw new Error(data.error||'Could not save');
    $('saveStatus').textContent=`+${score.toLocaleString()} points added! Total: ${Number(data.total_score).toLocaleString()}${data.isPersonalBest?' — new personal best!':''}`;
  } catch(e){$('saveStatus').textContent='Points could not be confirmed. Check the leaderboard.';}
  await loadGameOverLeaderboard();
};
