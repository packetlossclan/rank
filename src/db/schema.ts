import { pgTable, serial, text, timestamp, boolean, integer } from 'drizzle-orm/pg-core';

export const configs = pgTable('configs', {
  id: serial('id').primaryKey(),
  guildId: text('guild_id').notNull().unique(),
  channelId: text('channel_id'),
  scheduleTime: text('schedule_time').notNull().default('20:30'),
  timezone: text('timezone').notNull().default('America/Sao_Paulo'),
  adminRoleId: text('admin_role_id'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  guildId: text('guild_id').notNull(),
  channelId: text('channel_id').notNull(),
  messageId: text('message_id'),
  status: text('status').notNull().default('open'),
  sessionDate: text('session_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  closedAt: timestamp('closed_at'),
});

export const signups = pgTable('signups', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .notNull()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  userName: text('user_name').notNull(),
  displayName: text('display_name').notNull(),
  isAdmin: boolean('is_admin').notNull().default(false),
  isSubstitute: boolean('is_substitute').notNull().default(false),
  signedUpAt: timestamp('signed_up_at').defaultNow().notNull(),
});

export const rooms = pgTable('rooms', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .notNull()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  roomNumber: integer('room_number').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roomMembers = pgTable('room_members', {
  id: serial('id').primaryKey(),
  roomId: integer('room_id')
    .notNull()
    .references(() => rooms.id, { onDelete: 'cascade' }),
  signupId: integer('signup_id')
    .notNull()
    .references(() => signups.id, { onDelete: 'cascade' }),
});
