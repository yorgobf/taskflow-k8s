const os = require('os');
const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT) || 4000;
const APP_ENV = process.env.APP_ENV || 'development';
const APP_VERSION = process.env.APP_VERSION || 'dev';
const PRIORITIES = ['low', 'medium', 'high'];

// Database connection settings come from environment variables
// (defaults are for local development).
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'taskdb',
});

// Create the table on startup. Retries because the database
// container may take a few seconds to be ready.
async function initDb(retries = 10) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS tasks (
          id          SERIAL PRIMARY KEY,
          title       TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          priority    TEXT NOT NULL DEFAULT 'medium'
                      CHECK (priority IN ('low', 'medium', 'high')),
          completed   BOOLEAN NOT NULL DEFAULT false,
          created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `);
      console.log('Database ready');
      return;
    } catch (err) {
      console.log(`Database not ready (attempt ${attempt}/${retries}): ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  throw new Error('Could not connect to the database');
}

// ---------- Routes ----------

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.status(500).json({ status: 'error', database: 'disconnected' });
  }
});

// Instance info – shows which container/Pod answered and its configuration.
// Useful to see load balancing across replicas and ConfigMap values.
app.get('/api/info', (req, res) => {
  res.json({
    hostname: os.hostname(),
    environment: APP_ENV,
    version: APP_VERSION,
    dbHost: pool.options.host,
    dbName: pool.options.database,
  });
});

// List tasks (optional filter: ?status=pending | completed)
app.get('/api/tasks', async (req, res, next) => {
  try {
    const { status } = req.query;
    let sql = 'SELECT * FROM tasks';
    if (status === 'pending') sql += ' WHERE completed = false';
    if (status === 'completed') sql += ' WHERE completed = true';
    sql += ' ORDER BY completed ASC, created_at DESC';
    const { rows } = await pool.query(sql);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Get one task
app.get('/api/tasks/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// Create a task
app.post('/api/tasks', async (req, res, next) => {
  try {
    const { title, description = '', priority = 'medium' } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }
    if (!PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: 'Priority must be low, medium or high' });
    }
    const { rows } = await pool.query(
      'INSERT INTO tasks (title, description, priority) VALUES ($1, $2, $3) RETURNING *',
      [title.trim(), description.trim(), priority]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// Update a task (any of: title, description, priority, completed)
app.patch('/api/tasks/:id', async (req, res, next) => {
  try {
    const { title, description, priority, completed } = req.body;
    if (priority !== undefined && !PRIORITIES.includes(priority)) {
      return res.status(400).json({ error: 'Priority must be low, medium or high' });
    }
    if (title !== undefined && !String(title).trim()) {
      return res.status(400).json({ error: 'Title cannot be empty' });
    }
    const { rows } = await pool.query(
      `UPDATE tasks SET
         title       = COALESCE($1, title),
         description = COALESCE($2, description),
         priority    = COALESCE($3, priority),
         completed   = COALESCE($4, completed)
       WHERE id = $5
       RETURNING *`,
      [title ?? null, description ?? null, priority ?? null, completed ?? null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Task not found' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// Delete a task
app.delete('/api/tasks/:id', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Task not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// Statistics
app.get('/api/stats', async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        COUNT(*)::int                                       AS total,
        COUNT(*) FILTER (WHERE completed)::int              AS completed,
        COUNT(*) FILTER (WHERE NOT completed)::int          AS pending,
        COUNT(*) FILTER (WHERE priority = 'high')::int      AS high,
        COUNT(*) FILTER (WHERE priority = 'medium')::int    AS medium,
        COUNT(*) FILTER (WHERE priority = 'low')::int       AS low
      FROM tasks
    `);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  // 22P02 = invalid input syntax (e.g. /api/tasks/abc)
  if (err.code === '22P02') return res.status(400).json({ error: 'Invalid id' });
  res.status(500).json({ error: 'Internal server error' });
});

initDb()
  .then(() => {
    app.listen(PORT, () =>
      console.log(`TaskFlow API ${APP_VERSION} (${APP_ENV}) running on port ${PORT}`)
    );
  })
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
