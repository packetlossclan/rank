import type { Interaction } from 'discord.js';
import { handleCommand } from './commands';
import { handleButton } from './buttons';

export async function handleInteraction(interaction: Interaction) {
  try {
    if (interaction.isChatInputCommand()) {
      await handleCommand(interaction);
    } else if (interaction.isButton()) {
      await handleButton(interaction);
    }
  } catch (err) {
    console.error('Erro ao processar interação:', err);
    const reply = { content: '❌ Ocorreu um erro interno. Tente novamente.', ephemeral: true };
    if ('replied' in interaction && interaction.replied) return;
    if ('deferred' in interaction && interaction.deferred) {
      await (interaction as any).editReply(reply).catch(() => {});
    } else {
      await (interaction as any).reply(reply).catch(() => {});
    }
  }
}
