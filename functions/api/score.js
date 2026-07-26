const NAME_PATTERN = /^[A-Za-z0-9 _-]{1,16}$/;

export async function onRequestPost(context) {
  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ error:'Invalid request.' }, 400);
  }

  const name = String(body.name || '').trim();
  const score = Number(body.score);
  const level = Number(body.level);
  const coins = Number(body.coins);
  const duration = Number(body.duration);

  if (!NAME_PATTERN.test(name)) return json({ error:'Use a short first name or nickname.' }, 400);
  if (![score, level, coins, duration].every(Number.isFinite)) return json({ error:'Invalid score data.' }, 400);
  if (score < 0 || score > 500000 || level < 1 || level > 10 || coins < 0 || coins > 10000 || duration < 1 || duration > 7200) {
    return json({ error:'Score outside the allowed range.' }, 400);
  }

  const plausibleMaximum = duration * 240 + coins * 80 + 3000;
  if (score > plausibleMaximum) return json({ error:'Score could not be verified.' }, 400);

  const playerKey = name.toLowerCase();

  try {
    const existing = await context.env.DB.prepare(
      'SELECT best_score FROM players WHERE player_key = ?'
    ).bind(playerKey).first();

    const isPersonalBest = !existing || Math.floor(score) > Number(existing.best_score);

    await context.env.DB.prepare(`
      INSERT INTO players (player_key, name, best_score, best_level, best_coins, updated_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(player_key) DO UPDATE SET
        name = excluded.name,
        best_score = MAX(players.best_score, excluded.best_score),
        best_level = CASE WHEN excluded.best_score > players.best_score THEN excluded.best_level ELSE players.best_level END,
        best_coins = CASE WHEN excluded.best_score > players.best_score THEN excluded.best_coins ELSE players.best_coins END,
        updated_at = CASE WHEN excluded.best_score > players.best_score THEN datetime('now') ELSE players.updated_at END
    `).bind(playerKey, name, Math.floor(score), Math.floor(level), Math.floor(coins)).run();

    return json({ ok:true, isPersonalBest });
  } catch (error) {
    return json({ error:'The leaderboard database is not ready.' }, 500);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers:{ 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store' }
  });
}
