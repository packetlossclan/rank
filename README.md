# PKL Bot

Bot Discord para gerenciamento de sessões de jogo diárias. Abre uma lista automaticamente todo dia no horário configurado, coleta inscrições via botão e sorteia salas de 10 jogadores garantindo pelo menos 1 administrador por sala.

---

## Funcionalidades

- **Lista diária automática** — publicada todo dia no horário configurado (padrão 20:30 horário de Brasília)
- **Inscrição via botão** — qualquer membro clica em "Participar" para entrar na lista
- **Salas de 10 jogadores** — criadas automaticamente ao fechar a lista
- **1 ADM por sala** — o bot identifica admins pelo cargo configurado e garante no mínimo 1 por sala
- **Suplentes** — quem clicar depois de atingir múltiplo de 10 fica como SUPLENTE
- **Sorteio aleatório** — jogadores embaralhados entre as salas
- **Menções automáticas** — ao criar salas, o bot menciona cada jogador

---

## Pré-requisitos

- [Bun](https://bun.sh) ≥ 1.1
- [Docker](https://docs.docker.com/get-docker/) e [Docker Compose](https://docs.docker.com/compose/)
- Conta no [Discord Developer Portal](https://discord.com/developers/applications)
- (Produção) VPS com Debian 11+ e acesso SSH

---

## 1. Configuração no Discord Developer Portal

### 1.1 Criar a aplicação

1. Acesse [discord.com/developers/applications](https://discord.com/developers/applications)
2. Clique em **New Application**
3. Dê um nome (ex: `PKL Bot`) e confirme

### 1.2 Criar o Bot

1. No menu lateral, clique em **Bot**
2. Clique em **Add Bot** → **Yes, do it!**
3. Em **Token**, clique em **Reset Token** → copie e guarde com segurança
4. Desmarque **Public Bot** se quiser que só você possa adicionar o bot
5. Em **Privileged Gateway Intents**, **ative**:
   - **Server Members Intent** ← obrigatório para checar cargos
6. Clique em **Save Changes**

### 1.3 Convidar o Bot para o servidor

1. No menu lateral, clique em **OAuth2** → **URL Generator**
2. Em **Scopes**, marque:
   - `bot`
   - `applications.commands`
3. Em **Bot Permissions**, marque:
   - `Send Messages`
   - `Read Message History`
   - `Embed Links`
   - `Use Application Commands`
4. Copie a URL gerada, abra no navegador e selecione seu servidor

### 1.4 Pegar o Client ID

1. Menu lateral → **General Information**
2. Copie o **Application ID** — esse é o `DISCORD_CLIENT_ID`

---

## 2. Variáveis de ambiente

Copie `.env.example` para `.env` e preencha:

```bash
cp .env.example .env
```

```env
DISCORD_TOKEN=seu_bot_token_aqui
DISCORD_CLIENT_ID=seu_application_id_aqui

# Para desenvolvimento: registra comandos somente neste servidor (imediato)
# Para produção: deixe vazio para comandos globais (pode demorar até 1h)
GUILD_ID=id_do_seu_servidor

# Gerado automaticamente pelo docker-compose — altere para algo seguro em produção
DB_PASSWORD=pkl_secret_change_me
```

> **Como obter o GUILD_ID**: No Discord, ative o Modo Desenvolvedor (Configurações → Avançado → Modo Desenvolvedor), clique com botão direito no servidor → **Copiar ID do servidor**.

---

## 3. Executar com Docker (desenvolvimento/local)

```bash
# 1. Instalar dependências
bun install

# 2. Subir banco + bot
docker compose up --build

# OU em background
docker compose up -d --build

# Ver logs
docker compose logs -f bot

# Parar
docker compose down
```

O banco de dados e as migrações são executados automaticamente na inicialização.

---

## 4. Executar sem Docker (desenvolvimento)

```bash
# Instalar dependências
bun install

# Subir apenas o banco
docker compose up db -d

# Executar o bot com hot-reload
bun dev
```

---

## 5. Comandos do Bot

| Comando | Descrição | Permissão |
|---|---|---|
| `/config canal #canal` | Define onde a lista será postada | Administrador |
| `/config horario 20:30` | Define o horário da lista (fuso Brasília) | Administrador |
| `/config cargo-admin @Cargo` | Define o cargo que identifica admins | Administrador |
| `/config ver` | Mostra a configuração atual | Administrador |
| `/abrir` | Abre a lista manualmente | Administrador |
| `/fechar` | Fecha a lista e sorteia as salas | Administrador |
| `/status` | Mostra o status da sessão atual | Todos |

### Configuração inicial obrigatória

```
/config canal #seu-canal
/config cargo-admin @SeuCargoADM
```

O horário padrão é **20:30 (Brasília)**. Para alterar:
```
/config horario 21:00
```

---

## 6. Deploy na VPS com Ansible

### 6.1 Pré-requisitos na VPS

- Debian 11 (Bullseye), Debian 12 (Bookworm) ou Debian 13 (Trixie)
- Acesso SSH com chave pública configurada
- Usuário `deploy` (ou edite `ansible/inventory.ini`)

### 6.2 Instalar Ansible localmente

```bash
# Linux/macOS
pip install ansible

# Windows (WSL recomendado)
pip install ansible

# Instalar coleção Docker
ansible-galaxy collection install community.docker
```

### 6.3 Configurar inventory

Edite `ansible/inventory.ini`:

```ini
[vps]
123.45.67.89 ansible_user=deploy ansible_ssh_private_key_file=~/.ssh/id_rsa
```

### 6.4 Configurar segredos com Ansible Vault

```bash
# Criar arquivo de variáveis criptografado
ansible-vault create ansible/group_vars/all/vault.yml
```

Conteúdo do vault:
```yaml
vault_discord_token: "seu_token_aqui"
vault_discord_client_id: "seu_client_id_aqui"
vault_db_password: "senha_forte_aqui"
vault_guild_id: ""  # deixe vazio para comandos globais
```

### 6.5 Configurar URL do repositório

Edite `ansible/playbook.yml` e defina `repo_url` com a URL do seu repositório GitHub.

### 6.6 Executar o playbook

```bash
# Primeira execução (instala Docker, clona repo, sobe containers)
ansible-playbook -i ansible/inventory.ini ansible/playbook.yml --ask-vault-pass

# Redeploy (apenas atualiza código e reinicia)
ansible-playbook -i ansible/inventory.ini ansible/playbook.yml --ask-vault-pass --tags deploy
```

---

## 7. Deploy automático com GitHub Actions

### 7.1 Secrets necessários no GitHub

Vá em **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Valor |
|---|---|
| `VPS_HOST` | IP ou hostname da VPS |
| `VPS_USER` | Usuário SSH (ex: `deploy`) |
| `SSH_PRIVATE_KEY` | Conteúdo da chave privada SSH (`cat ~/.ssh/id_rsa`) |
| `VPS_PORT` | Porta SSH (padrão: `22`) — opcional |

### 7.2 Preparar a VPS para o CI/CD

O GitHub Actions fará `git pull` + `docker compose up --build` na VPS. A VPS precisa:

1. Ter o repositório clonado em `/opt/pkl-bot`
2. Ter o arquivo `.env` e `docker-compose.prod.yml` criados (via Ansible na primeira vez)
3. Ter o usuário `deploy` com acesso ao Docker

```bash
# Na VPS, primeira vez (após executar o Ansible)
sudo chown -R deploy:deploy /opt/pkl-bot
```

### 7.3 Como funciona

Todo push na branch `main` dispara:
1. SSH na VPS
2. `git pull` do repositório
3. `docker compose up -d --build` para rebuild e restart
4. Limpeza de imagens antigas

---

## 8. Estrutura do projeto

```
pkl-bot/
├── src/
│   ├── index.ts                 # Entry point
│   ├── db/
│   │   ├── schema.ts            # Schema Drizzle ORM
│   │   ├── index.ts             # Conexão com o banco
│   │   └── migrate.ts           # Migrações SQL
│   ├── commands/
│   │   └── index.ts             # Builders + registro de comandos
│   ├── handlers/
│   │   ├── interactions.ts      # Router de interações
│   │   ├── commands.ts          # Handlers de slash commands
│   │   └── buttons.ts           # Handlers de botões
│   ├── jobs/
│   │   └── scheduler.ts         # Agendamento cron diário
│   └── utils/
│       ├── embeds.ts            # Builders de embeds Discord
│       └── rooms.ts             # Algoritmo de sorteio de salas
├── ansible/                     # Deploy automático com Ansible
├── .github/workflows/           # CI/CD GitHub Actions
├── docker-compose.yml           # Ambiente local
├── Dockerfile                   # Imagem da aplicação
└── .env.example                 # Template de variáveis
```

---

## 9. Variáveis de ambiente (referência completa)

| Variável | Obrigatório | Descrição |
|---|---|---|
| `DISCORD_TOKEN` | ✅ | Token do bot (Discord Developer Portal → Bot → Token) |
| `DISCORD_CLIENT_ID` | ✅ | Application ID (General Information) |
| `DATABASE_URL` | ✅ | URL PostgreSQL — gerada automaticamente pelo Docker |
| `GUILD_ID` | ❌ | ID do servidor para comandos de desenvolvimento |
| `DB_PASSWORD` | ❌ | Senha do banco (Docker Compose) — padrão: `pkl_secret` |

---

## 10. Solução de problemas

**Bot não aparece online**
- Verifique se o `DISCORD_TOKEN` está correto
- Confira os logs: `docker compose logs bot`

**Comandos não aparecem no Discord**
- Com `GUILD_ID` definido: aparecem imediatamente no servidor especificado
- Sem `GUILD_ID`: comandos globais podem demorar até 1 hora para aparecer
- Use `/` e aguarde — se aparecerem cinza, o bot pode estar offline

**"Server Members Intent" error**
- No Developer Portal → Bot → ative **Server Members Intent**

**Banco não conecta**
- Aguarde o healthcheck do container `db` (até 50s na primeira vez)
- Verifique: `docker compose ps` — o banco deve estar `healthy`

**Salas sem ADM**
- Configure o cargo correto com `/config cargo-admin @Cargo`
- Ou adicione a permissão de Administrador ao cargo
