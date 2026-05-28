import {
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  type Client,
} from 'discord.js';

export const commandBuilders = [
  // /config
  new SlashCommandBuilder()
    .setName('config')
    .setDescription('Configura o bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub
        .setName('canal')
        .setDescription('Define o canal onde a lista diária será postada')
        .addChannelOption(opt =>
          opt
            .setName('canal')
            .setDescription('Canal de texto')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true),
        ),
    )
    .addSubcommand(sub =>
      sub
        .setName('horario')
        .setDescription('Define o horário da lista diária (fuso Brasília)')
        .addStringOption(opt =>
          opt
            .setName('horario')
            .setDescription('Formato HH:MM — ex: 20:30')
            .setRequired(true),
        ),
    )
    .addSubcommand(sub =>
      sub
        .setName('cargo-admin')
        .setDescription('Define o cargo que identifica administradores')
        .addRoleOption(opt =>
          opt.setName('cargo').setDescription('Cargo ADM').setRequired(true),
        ),
    )
    .addSubcommand(sub =>
      sub.setName('ver').setDescription('Mostra a configuração atual'),
    ),

  // /abrir
  new SlashCommandBuilder()
    .setName('abrir')
    .setDescription('Abre manualmente a lista de inscrições do dia')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  // /fechar
  new SlashCommandBuilder()
    .setName('fechar')
    .setDescription('Fecha a lista e sorteia as salas')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  // /status
  new SlashCommandBuilder()
    .setName('status')
    .setDescription('Mostra o status da sessão atual'),
];

export async function registerCommands(client: Client) {
  const token = process.env.DISCORD_TOKEN;
  if (!token) throw new Error('DISCORD_TOKEN não definido');

  const rest = new REST().setToken(token);
  const body = commandBuilders.map(c => c.toJSON());

  const guildId = process.env.GUILD_ID;

  if (guildId) {
    await rest.put(Routes.applicationGuildCommands(client.user!.id, guildId), { body });
    console.log(`✅ Comandos registrados na guild ${guildId}`);
  } else {
    await rest.put(Routes.applicationCommands(client.user!.id), { body });
    console.log('✅ Comandos globais registrados');
  }
}
