import { sql } from './index';

export async function runMigrations() {
  console.log('🔄 Executando migrações...');

  await sql`
    CREATE TABLE IF NOT EXISTS configs (
      id         SERIAL PRIMARY KEY,
      guild_id   TEXT NOT NULL UNIQUE,
      channel_id TEXT,
      schedule_time TEXT NOT NULL DEFAULT '20:30',
      timezone   TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
      admin_role_id TEXT,
      updated_at TIMESTAMP DEFAULT NOW() NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      id           SERIAL PRIMARY KEY,
      guild_id     TEXT NOT NULL,
      channel_id   TEXT NOT NULL,
      message_id   TEXT,
      status       TEXT NOT NULL DEFAULT 'open',
      session_date TEXT NOT NULL,
      created_at   TIMESTAMP DEFAULT NOW() NOT NULL,
      closed_at    TIMESTAMP
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS signups (
      id           SERIAL PRIMARY KEY,
      session_id   INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      user_id      TEXT NOT NULL,
      user_name    TEXT NOT NULL,
      display_name TEXT NOT NULL,
      is_admin     BOOLEAN NOT NULL DEFAULT FALSE,
      is_substitute BOOLEAN NOT NULL DEFAULT FALSE,
      signed_up_at TIMESTAMP DEFAULT NOW() NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS rooms (
      id          SERIAL PRIMARY KEY,
      session_id  INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      room_number INTEGER NOT NULL,
      created_at  TIMESTAMP DEFAULT NOW() NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS room_members (
      id        SERIAL PRIMARY KEY,
      room_id   INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      signup_id INTEGER NOT NULL REFERENCES signups(id) ON DELETE CASCADE
    )
  `;

  console.log('✅ Migrações concluídas');
}

// Permite rodar diretamente: bun src/db/migrate.ts
if (import.meta.main) {
  await runMigrations();
  await sql.end();
  process.exit(0);
}
