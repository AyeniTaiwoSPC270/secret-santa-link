// Test-only stand-in for Supabase's REST layer: serves POST /rest/v1/rpc/<fn> by calling the
// real SQL functions in a scratch Postgres, as the anon role. No Supabase project needed.
import http from 'node:http';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(req.url ?? '');
  if (req.method !== 'POST' || !m) { res.writeHead(404, CORS); return res.end('{}'); }
  let body = '';
  for await (const chunk of req) body += chunk;
  const db = await pool.connect();
  try {
    const args = JSON.parse(body || '{}');
    const keys = Object.keys(args);
    if (!keys.every((k) => /^p_[a-z_]+$/.test(k))) throw new Error('bad argument name');
    await db.query('begin; set local role anon');
    const { rows } = await db.query(`select ${m[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, keys.map((k) => args[k]));
    await db.query('commit');
    const r = rows[0].r;
    if (r === '') { res.writeHead(204, CORS); res.end(); }
    else { res.writeHead(200, { ...CORS, 'content-type': 'application/json' }); res.end(JSON.stringify(r)); }
  } catch (e) {
    await db.query('rollback').catch(() => {});
    res.writeHead(400, { ...CORS, 'content-type': 'application/json' });
    res.end(JSON.stringify({ message: e.message }));
  } finally {
    db.release();
  }
}).listen(54330, () => console.log('rpc shim on 54330'));
