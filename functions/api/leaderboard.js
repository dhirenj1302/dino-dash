export async function onRequestGet(context) {
  try {
    const result = await context.env.DB.prepare(`
      SELECT name, best_score AS score, best_level AS level, updated_at
      FROM players
      ORDER BY best_score DESC, updated_at ASC
      LIMIT 20
    `).all();

    return Response.json(
      { scores: result.results || [] },
      { headers: { 'Cache-Control':'no-store, no-cache, must-revalidate' } }
    );
  } catch (error) {
    return Response.json(
      { error:'Leaderboard database is not ready.', scores:[] },
      { status:500, headers:{ 'Cache-Control':'no-store' } }
    );
  }
}
