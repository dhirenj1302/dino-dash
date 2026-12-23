const NAME_PATTERN = /^[A-Za-z0-9 _-]{1,16}$/;
const DDL = `CREATE TABLE IF NOT EXISTS player_totals (player_key TEXT PRIMARY KEY, total_score INTEGER NOT NULL DEFAULT 0, games_played INTEGER NOT NULL DEFAULT 0)`;
export async function onRequestPost({request,env}) {
  let body; try { body=await request.json(); } catch { return json({error:'Invalid request.'},400); }
  if (!body || typeof body !== 'object') return json({error:'Invalid request.'},400);
  const name=String(body.name||'').trim(), score=Number(body.score), level=Number(body.level), coins=Number(body.coins), duration=Number(body.duration);
  if (!NAME_PATTERN.test(name)) return json({error:'Use a short first name or nickname.'},400);
  if (![score,level,coins,duration].every(Number.isInteger) || score<0 || score>500000 || level<1 || level>20 || coins<0 || coins>10000 || duration<1 || duration>7200 || score>duration*240+coins*80+3000+(level>=20?18500:level>=15?8500:level>=10?3500:level>=5?1000:0)+6000) return json({error:'Invalid score data.'},400);
  const key=name.toLowerCase(), db=env.DB;
  try {
    await db.prepare(DDL).run();
    const results=await db.batch([
      db.prepare('SELECT best_score FROM players WHERE player_key=?').bind(key),
      db.prepare(`INSERT INTO player_totals(player_key,total_score,games_played) VALUES (?,COALESCE((SELECT best_score FROM players WHERE player_key=?),0)+?,1) ON CONFLICT(player_key) DO UPDATE SET total_score=player_totals.total_score+?,games_played=player_totals.games_played+1`).bind(key,key,score,score),
      db.prepare(`INSERT INTO players(player_key,name,best_score,best_level,best_coins,updated_at) VALUES (?,?,?,?,?,datetime('now')) ON CONFLICT(player_key) DO UPDATE SET name=excluded.name,best_score=MAX(players.best_score,excluded.best_score),best_level=CASE WHEN excluded.best_score>players.best_score THEN excluded.best_level ELSE players.best_level END,best_coins=CASE WHEN excluded.best_score>players.best_score THEN excluded.best_coins ELSE players.best_coins END,updated_at=datetime('now')`).bind(key,name,score,level,coins),
      db.prepare('SELECT total_score,games_played FROM player_totals WHERE player_key=?').bind(key)
    ]);
    const old=results[0].results[0];
    return json({ok:true,isPersonalBest:!old||score>old.best_score,...results[3].results[0]});
  } catch { return json({error:'The leaderboard database is not ready.'},500); }
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});}
