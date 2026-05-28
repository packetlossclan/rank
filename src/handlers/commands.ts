import {
  type ChatInputCommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
  TextChannel,
} from 'discord.js';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { configs, sessions, signups } from '../db/schema';
import { buildListEmbed, buildListComponents } from '../utils/embeds';
import { scheduleGuild, openDailySession } from '../jobs/scheduler';
import { closeSession } from './buttons';

export async function handleCommand(interaction: ChatInputCommandInteraction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: '❌ Use este comando em um servidor.', ephemeral: true });
  }

  switch (interaction.commandName) {
    case 'config': return handleConfig(interaction);
    case 'abrir':  return handleAbrir(interaction);
    case 'fechar': return handleFechar(interaction);
    case 'status': return handleStatus(interaction);
  }
}

// ─── /config ─────────────────────────────────────────────────────────────────

async function handleConfig(interaction: ChatInputCommandInteraction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({ content: '❌ Apenas administradores podem usar /config.', ephemeral: true });
  }

  const guildId = interaction.guildId!;
  const sub = interaction.options.getSubcommand();

  if (sub === 'canal') {
    const channel = interaction.options.getChannel('canal', true);
    await upsertConfig(guildId, { channelId: channel.id });
    return interaction.reply({ content: `✅ Canal definido: ${channel}`, ephemeral: true });
  }

  if (sub === 'horario') {
    const time = interaction.options.getString('horario', true);
    if (!/^\d{1,2}:\d{2}$/.test(time)) {
      return interaction.reply({ content: '❌ Formato inválido. Use HH:MM — ex: 20:30', ephemeral: true });
    }
    await upsertConfig(guildId, { scheduleTime: time });
    const cfg = await db.query.configs.findFirst({ where: eq(configs.guildId, guildId) });
    if (cfg) scheduleGuild(interaction.client, guildId, time, cfg.timezone);
    return interaction.reply({ content: `✅ Horário definido: **${time}** (horário de Brasília)`, ephemeral: true });
  }

  if (sub === 'cargo-admin') {
    const role = interaction.options.getRole('cargo', true);
    await upsertConfig(guildId, { adminRoleId: role.id });
    return interaction.reply({ content: `✅ Cargo ADM definido: ${role}`, ephemeral: true });
  }

  if (sub === 'ver') {
    const cfg = await db.query.configs.findFirst({ where: eq(configs.guildId, guildId) });
    if (!cfg) {
      return interaction.reply({ content: '⚠️ Nenhuma configuração encontrada. Use /config para começar.', ephemeral: true });
    }
    const embed = new EmbedBuilder()
      .setTitle('⚙️ Configuração Atual')
      .setColor(0x5865f2)
      .addFields(
        { name: 'Canal',     value: cfg.channelId    ? `<#${cfg.channelId}>`    : '❌ Não definido', inline: true },
        { name: 'Horário',   value: `**${cfg.scheduleTime}** (Brasília)`,                            inline: true },
        { name: 'Cargo ADM', value: cfg.adminRoleId  ? `<@&${cfg.adminRoleId}>` : '❌ Não definido', inline: true },
      );
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
}

// ─── /abrir ───────────────────────────────────────────────────────────────────

async function handleAbrir(interaction: ChatInputCommandInteraction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({ content: '❌ Apenas administradores podem usar /abrir.', ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });

  const guildId = interaction.guildId!;

  const open = await db.query.sessions.findFirst({ where: eq(sessions.guildId, guildId) });
  if (open?.status === 'open') {
    return interaction.editReply('❌ Já existe uma sessão aberta. Use /fechar antes de abrir uma nova.');
  }

  const cfg = await db.query.configs.findFirst({ where: eq(configs.guildId, guildId) });
  if (!cfg?.channelId) {
    return interaction.editReply('❌ Nenhum canal configurado. Use /config canal primeiro.');
  }

  await openDailySession(interaction.client, guildId);
  return interaction.editReply('✅ Lista aberta com sucesso!');
}

// ─── /fechar ──────────────────────────────────────────────────────────────────

async function handleFechar(interaction: ChatInputCommandInteraction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({ content: '❌ Apenas administradores podem usar /fechar.', ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });

  const guildId = interaction.guildId!;
  const session = await db.query.sessions.findFirst({ where: eq(sessions.guildId, guildId) });

  if (!session || session.status !== 'open') {
    return interaction.editReply('❌ Nenhuma sessão aberta no momento.');
  }

  await closeSession(interaction.client, session);
  return interaction.editReply('✅ Lista fechada e salas sorteadas!');
}

// ─── /status ─────────────────────────────────────────────────────────────────

async function handleStatus(interaction: ChatInputCommandInteraction) {
  await interaction.deferReply({ ephemeral: true });

  const guildId = interaction.guildId!;
  const session = await db.query.sessions.findFirst({ where: eq(sessions.guildId, guildId) });

  if (!session) {
    return interaction.editReply('ℹ️ Nenhuma sessão encontrada. Use /abrir para iniciar uma.');
  }

  const allSignups = await db.query.signups.findMany({
    where: eq(signups.sessionId, session.id),
    orderBy: (t, { asc }) => [asc(t.signedUpAt)],
  });

  const regulars = allSignups.filter(s => !s.isSubstitute);
  const subs = allSignups.filter(s => s.isSubstitute);
  const admins = regulars.filter(s => s.isAdmin);

  const embed = new EmbedBuilder()
    .setTitle('📊 Status da Sessão')
    .setColor(session.status === 'open' ? 0x00e676 : 0xf44336)
    .addFields(
      { name: 'Status',    value: session.status === 'open' ? '🟢 Aberta' : '🔴 Fechada',           inline: true },
      { name: 'Data',      value: session.sessionDate,                                                inline: true },
      { name: 'Inscritos', value: `${regulars.length} (${admins.length} ADM)`,                        inline: true },
      { name: 'Suplentes', value: `${subs.length}`,                                                   inline: true },
      { name: 'Salas',     value: `${Math.floor(regulars.length / 10)} completa(s)`,                  inline: true },
    );

  return interaction.editReply({ embeds: [embed] });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function upsertConfig(guildId: string, values: Partial<typeof configs.$inferInsert>) {
  await db
    .insert(configs)
    .values({ guildId, ...values })
    .onConflictDoUpdate({
      target: configs.guildId,
      set: { ...values, updatedAt: new Date() },
    });
}
