import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import type { InferSelectModel } from 'drizzle-orm';
import type { signups, sessions } from '../db/schema';

type Signup = InferSelectModel<typeof signups>;
type Session = InferSelectModel<typeof sessions>;

export function buildListEmbed(session: Session, signupList: Signup[], isOpen: boolean) {
  const regulars = signupList.filter(s => !s.isSubstitute);
  const subs = signupList.filter(s => s.isSubstitute);

  const dateStr = new Date(session.createdAt).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const embed = new EmbedBuilder()
    .setTitle(`🎮 Lista do Dia — ${dateStr}`)
    .setColor(isOpen ? 0x00e676 : 0xf44336)
    .setTimestamp()
    .setFooter({
      text: isOpen
        ? '✅ Lista aberta — clique em Participar para entrar'
        : '🔒 Lista encerrada',
    });

  if (regulars.length === 0) {
    embed.addFields({ name: '👥 Inscritos (0)', value: '*Ninguém inscrito ainda...*' });
  } else {
    const lines = regulars.map((s, i) => `${i + 1}. ${s.isAdmin ? '🛡️ ' : ''}${s.displayName}`);
    embed.addFields({ name: `👥 Inscritos (${regulars.length})`, value: lines.join('\n') });
  }

  if (subs.length > 0) {
    const subLines = subs.map((s, i) => `${i + 1}. ${s.displayName}`);
    embed.addFields({ name: '📋 Suplentes', value: subLines.join('\n') });
  }

  return embed;
}

export function buildListComponents(sessionId: number, isOpen: boolean) {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`signup:${sessionId}`)
      .setLabel('🎮 Participar')
      .setStyle(isOpen ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setDisabled(!isOpen),
    new ButtonBuilder()
      .setCustomId(`close:${sessionId}`)
      .setLabel(isOpen ? '🔒 Fechar Lista' : '🔒 Lista Fechada')
      .setStyle(isOpen ? ButtonStyle.Danger : ButtonStyle.Secondary)
      .setDisabled(!isOpen),
  );
  return [row];
}

export function buildRoomEmbed(roomNumber: number, members: Signup[]) {
  const admin = members.find(m => m.isAdmin);
  const lines = members.map((m, i) => `${i + 1}. ${m.isAdmin ? '🛡️ ' : ''}${m.displayName}`);

  return new EmbedBuilder()
    .setTitle(`🏠 Sala ${roomNumber}`)
    .setColor(0x5865f2)
    .addFields({ name: `👥 Jogadores (${members.length}/10)`, value: lines.join('\n') || '*Vazia*' })
    .setFooter({ text: admin ? `ADM: ${admin.displayName}` : '⚠️ Sala sem administrador' });
}

export function buildSubstitutesEmbed(subs: Signup[]) {
  const lines = subs.map((s, i) => `${i + 1}. ${s.displayName}`);
  return new EmbedBuilder()
    .setTitle('📋 Suplentes')
    .setColor(0xffa726)
    .addFields({ name: 'Aguardando vaga', value: lines.join('\n') });
}
