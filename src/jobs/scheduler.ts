import cron from 'node-cron';
import { eq } from 'drizzle-orm';
import { type Client, TextChannel } from 'discord.js';
import { db } from '../db';
import { configs, sessions } from '../db/schema';
import { buildListEmbed, buildListComponents } from '../utils/embeds';

const jobs = new Map<string, cron.ScheduledTask>();

export async function setupSchedulers(client: Client) {
  const allConfigs = await db.select().from(configs);
  for (const cfg of allConfigs) {
    scheduleGuild(client, cfg.guildId, cfg.scheduleTime, cfg.timezone);
  }
  console.log(`📅 ${allConfigs.length} agendamento(s) carregado(s)`);
}

export function scheduleGuild(
  client: Client,
  guildId: string,
  time: string,
  timezone: string,
) {
  // Remove existing job for this guild
  jobs.get(guildId)?.stop();
  jobs.delete(guildId);

  const parts = time.split(':');
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);

  if (isNaN(hours) || isNaN(minutes)) {
    console.error(`Horário inválido para guild ${guildId}: ${time}`);
    return;
  }

  const expr = `${minutes} ${hours} * * *`;
  const task = cron.schedule(
    expr,
    () => void openDailySession(client, guildId),
    { timezone, scheduled: true },
  );

  jobs.set(guildId, task);
  console.log(`📅 Guild ${guildId} agendada: ${time} (${timezone}) → cron: ${expr}`);
}

export async function openDailySession(client: Client, guildId: string) {
  try {
    const config = await db.query.configs.findFirst({ where: eq(configs.guildId, guildId) });

    if (!config?.channelId) {
      console.warn(`[${guildId}] Canal não configurado. Use /config canal.`);
      return;
    }

    // Prevent duplicate open session
    const open = await db.query.sessions.findFirst({
      where: eq(sessions.guildId, guildId),
    });
    if (open?.status === 'open') {
      console.warn(`[${guildId}] Sessão já aberta, pulando.`);
      return;
    }

    const channel = (await client.channels.fetch(config.channelId)) as TextChannel | null;
    if (!channel?.isTextBased()) {
      console.error(`[${guildId}] Canal ${config.channelId} não encontrado ou inválido.`);
      return;
    }

    const today = new Date().toLocaleDateString('pt-BR', { timeZone: config.timezone });

    const [session] = await db
      .insert(sessions)
      .values({ guildId, channelId: config.channelId, sessionDate: today })
      .returning();

    const embed = buildListEmbed(session, [], true);
    const components = buildListComponents(session.id, true);

    const msg = await channel.send({ embeds: [embed], components });

    await db.update(sessions).set({ messageId: msg.id }).where(eq(sessions.id, session.id));

    console.log(`✅ [${guildId}] Sessão ${session.id} aberta, mensagem ${msg.id}`);
  } catch (err) {
    console.error(`Erro ao abrir sessão para guild ${guildId}:`, err);
  }
}
