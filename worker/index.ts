const STATE_ID = 'primary';

interface AppStateRow {
  id: string;
  payload: string;
  revision: number;
  updated_at: string;
}

interface PutPayloadBody {
  data?: {
    projects?: unknown[];
    expenses?: unknown[];
  };
  baseRevision?: number;
  force?: boolean;
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, PUT, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, no-cache, must-revalidate',
      ...CORS_HEADERS,
    },
  });
}

async function ensureSchema(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS app_state (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      )`
    )
    .run();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/') && request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === '/api/health') {
      try {
        await ensureSchema(env.DB);
        return jsonResponse({ ok: true });
      } catch (err) {
        console.error(JSON.stringify({ event: 'health_error', error: String(err) }));
        return jsonResponse({ ok: false, error: 'Database unavailable' }, 500);
      }
    }

    if (url.pathname === '/api/data') {
      try {
        await ensureSchema(env.DB);

        if (request.method === 'GET') {
          const row = await env.DB.prepare(
            'SELECT id, payload, revision, updated_at FROM app_state WHERE id = ?'
          )
            .bind(STATE_ID)
            .first<AppStateRow>();

          if (!row) {
            return jsonResponse({
              exists: false,
              revision: 0,
              updatedAt: null,
              data: null,
            });
          }

          return jsonResponse({
            exists: true,
            revision: row.revision,
            updatedAt: row.updated_at,
            data: JSON.parse(row.payload),
          });
        }

        if (request.method === 'PUT') {
          const body = (await request.json()) as PutPayloadBody;
          if (
            !body?.data ||
            !Array.isArray(body.data.projects) ||
            !Array.isArray(body.data.expenses)
          ) {
            return jsonResponse({ error: 'Invalid DigiGram payload' }, 400);
          }

          const serialized = JSON.stringify(body.data);
          const now = new Date().toISOString();
          const current = await env.DB.prepare(
            'SELECT revision, updated_at FROM app_state WHERE id = ?'
          )
            .bind(STATE_ID)
            .first<{ revision: number; updated_at: string }>();

          if (!current) {
            await env.DB.prepare(
              'INSERT INTO app_state (id, payload, revision, updated_at) VALUES (?, ?, 1, ?)'
            )
              .bind(STATE_ID, serialized, now)
              .run();

            console.log(
              JSON.stringify({
                event: 'sync_init',
                revision: 1,
                bytes: serialized.length,
              })
            );
            return jsonResponse({ ok: true, revision: 1, updatedAt: now });
          }

          if (
            !body.force &&
            typeof body.baseRevision === 'number' &&
            body.baseRevision !== current.revision
          ) {
            return jsonResponse(
              {
                error: 'conflict',
                serverRevision: current.revision,
                updatedAt: current.updated_at,
              },
              409
            );
          }

          const nextRevision = current.revision + 1;
          const result = body.force
            ? await env.DB.prepare(
                'UPDATE app_state SET payload = ?, revision = ?, updated_at = ? WHERE id = ?'
              )
                .bind(serialized, nextRevision, now, STATE_ID)
                .run()
            : await env.DB.prepare(
                'UPDATE app_state SET payload = ?, revision = ?, updated_at = ? WHERE id = ? AND revision = ?'
              )
                .bind(serialized, nextRevision, now, STATE_ID, current.revision)
                .run();

          if (!result.meta.changes) {
            const latest = await env.DB.prepare(
              'SELECT revision, updated_at FROM app_state WHERE id = ?'
            )
              .bind(STATE_ID)
              .first<{ revision: number; updated_at: string }>();
            return jsonResponse(
              {
                error: 'conflict',
                serverRevision: latest?.revision ?? current.revision,
                updatedAt: latest?.updated_at ?? now,
              },
              409
            );
          }

          console.log(
            JSON.stringify({
              event: 'sync_update',
              revision: nextRevision,
              bytes: serialized.length,
            })
          );
          return jsonResponse({ ok: true, revision: nextRevision, updatedAt: now });
        }

        return jsonResponse({ error: 'Method not allowed' }, 405);
      } catch (err) {
        console.error(JSON.stringify({ event: 'api_data_error', error: String(err) }));
        return jsonResponse({ error: 'Failed to sync with Cloudflare D1' }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
