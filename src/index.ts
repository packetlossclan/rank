import { Client, Events, GatewayIntentBits } from 'discord.js';
import { runMigrations } from './db/migrate';
import { sql } from './db';
import { registerCommands } from './commands/index';
import { setupSchedulers } from './jobs/scheduler';
import { handleInteraction } from './handlers/interactions';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
  ],
});

client.once(Events.ClientReady, async c => {
  console.log(`✅ Bot conectado como ${c.user.tag}`);
  await registerCommands(c);
  await setupSchedulers(c);
});

client.on(Events.InteractionCreate, handleInteraction);

client.on(Events.Error, err => console.error('Discord client error:', err));

// Graceful shutdown
async function shutdown() {
  console.log('Encerrando...');
  client.destroy();
  await sql.end();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// ── Start ────────────────────────────────────────────────────────────────────
const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('❌ DISCORD_TOKEN não definido');
  process.exit(1);
}

await runMigrations();
await client.login(token);
