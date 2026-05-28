import {
  type ButtonInteraction,
  GuildMember,
  PermissionFlagsBits,
  TextChannel,
} from 'discord.js';
import { and, eq } from 'drizzle-orm';
import { db } from '../db';
import { configs, sessions, signups } from '../db/schema';
import {
  buildListEmbed,
  buildListComponents,
  buildRoomEmbed,
  buildSubstitutesEmbed,
} from '../utils/embeds';
import { buildRooms } from '../utils/rooms';

export async function handleButton(interaction: ButtonInteraction) {
  const [action, sessionIdStr] = interaction.customId.split(':');
  const sessionId = parseInt(sessionIdStr, 10);

  if (action === 'signup') return handleSignup(interaction, sessionId);
  if (action === 'close') return handleClose(interaction, sessionId);
}

// ─── Signup ──────────────────────────────────────────────────────────────────

async function handleSignup(interaction: ButtonInteraction, sessionId: number) {
  await interaction.deferReply({ ephemeral: true });

  const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });

  if (!session || session.status !== 'open') {
    return interaction.editReply('❌ Esta lista já está fechada.');
  }

  const alreadyIn = await db.query.signups.findFirst({
    where: and(eq(signups.sessionId, sessionId), eq(signups.userId, interaction.user.id)),
  });
  if (alreadyIn) {
    return interaction.editReply('❌ Você já está na lista!');
  }

  const member = interaction.member as GuildMember;
  const config = await db.query.configs.findFirst({
    where: eq(configs.guildId, session.guildId),
  });

  const isAdmin = config?.adminRoleId
    ? member.roles.cache.has(config.adminRoleId)
    : member.permissions.has(PermissionFlagsBits.Administrator);

  const displayName = member.displayName ?? interaction.user.username;

  await db.insert(signups).values({
    sessionId,
    userId: interaction.user.id,
    userName: interaction.user.username,
    displayName,
    isAdmin,
  });

  await refreshListMessage(interaction, session.id, session.channelId, session.messageId);

  return interaction.editReply(
    `✅ Você foi adicionado à lista!${isAdmin ? ' (🛡️ ADM)' : ''}`,
  );
}

// ─── Close via button ────────────────────────────────────────────────────────

async function handleClose(interaction: ButtonInteraction, sessionId: number) {
  const member = interaction.member as GuildMember;
  const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });

  if (!session) return interaction.reply({ content: '❌ Sessão não encontrada.', ephemeral: true });
  if (session.status !== 'open') {
    return interaction.reply({ content: '❌ A lista já está fechada.', ephemeral: true });
  }

  const config = await db.query.configs.findFirst({
    where: eq(configs.guildId, session.guildId),
  });

  const hasPermission =
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    (config?.adminRoleId ? member.roles.cache.has(config.adminRoleId) : false);

  if (!hasPermission) {
    return interaction.reply({ content: '❌ Sem permissão para fechar a lista.', ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });
  await closeSession(interaction.client, session);
  return interaction.editReply('✅ Lista fechada e salas sorteadas!');
}

// ─── Shared helpers ──────────────────────────────────────────────────────────

export async function closeSession(
  client: ButtonInteraction['client'],
  session: typeof sessions.$inferSelect,
) {
  await db
    .update(sessions)
    .set({ status: 'closed', closedAt: new Date() })
    .where(eq(sessions.id, session.id));

  // Update original list message to show closed state
  if (session.messageId) {
    try {
      const channel = (await client.channels.fetch(session.channelId)) as TextChannel | null;
      if (channel) {
        const msg = await channel.messages.fetch(session.messageId);
        const allSignups = await db.query.signups.findMany({
          where: eq(signups.sessionId, session.id),
          orderBy: (t, { asc }) => [asc(t.signedUpAt)],
        });
        await msg.edit({
          embeds: [buildListEmbed(session, allSignups, false)],
          components: buildListComponents(session.id, false),
        });
      }
    } catch {
      // Message may have been deleted — not fatal
    }
  }

  // Build rooms
  const result = await buildRooms(session.id);

  const channel = (await client.channels.fetch(session.channelId)) as TextChannel | null;
  if (!channel) return;

  // Post warnings
  for (const w of result.warnings) {
    await channel.send(w);
  }

  if (result.rooms.length === 0) return;

  // Post each room as a separate message with @mentions
  for (const room of result.rooms) {
    const mentions = room.members.map(m => `<@${m.userId}>`).join(' ');
    await channel.send({
      content: `🏠 **Sala ${room.roomNumber}** — ${mentions}`,
      embeds: [buildRoomEmbed(room.roomNumber, room.members)],
    });
  }

  // Post substitutes if any
  if (result.substitutes.length > 0) {
    const mentions = result.substitutes.map(s => `<@${s.userId}>`).join(' ');
    await channel.send({
      content: `📋 **Suplentes** — ${mentions}`,
      embeds: [buildSubstitutesEmbed(result.substitutes)],
    });
  }
}

async function refreshListMessage(
  interaction: ButtonInteraction,
  sessionId: number,
  channelId: string,
  messageId: string | null,
) {
  if (!messageId) return;
  try {
    const channel = (await interaction.client.channels.fetch(channelId)) as TextChannel | null;
    if (!channel) return;
    const msg = await channel.messages.fetch(messageId);

    const allSignups = await db.query.signups.findMany({
      where: eq(signups.sessionId, sessionId),
      orderBy: (t, { asc }) => [asc(t.signedUpAt)],
    });

    const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
    if (!session) return;

    await msg.edit({
      embeds: [buildListEmbed(session, allSignups, true)],
      components: buildListComponents(sessionId, true),
    });
  } catch {
    // Best-effort update
  }
}
