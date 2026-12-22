export async function onRequestGet({env}) {
  try {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS player_totals (player_key TEXT PRIMARY KEY, total_score INTEGER NOT NULL DEFAULT 0, games_played INTEGER NOT NULL DEFAULT 0)').run();
    const result=await env.DB.prepare(`SELECT p.name,COALESCE(t.total_score,p.best_score) AS score,p.best_score AS personal_best,p.best_level AS level,COALESCE(t.games_played,0) AS games_played,p.updated_at FROM players p LEFT JOIN player_totals t ON p.player_key=t.player_key ORDER BY score DESC,p.updated_at ASC LIMIT 20`).all();
    return Response.json({scores:result.results||[]},{headers:{'Cache-Control':'no-store, no-cache, must-revalidate'}});
  } catch { return Response.json({error:'Leaderboard database is not ready.',scores:[]},{status:500,headers:{'Cache-Control':'no-store'}}); }
}
