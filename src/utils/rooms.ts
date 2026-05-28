import { eq } from 'drizzle-orm';
import { db } from '../db';
import { signups, rooms, roomMembers } from '../db/schema';
import type { InferSelectModel } from 'drizzle-orm';

type Signup = InferSelectModel<typeof signups>;

type RoomResult = {
  rooms: { roomNumber: number; roomId: number; members: Signup[] }[];
  substitutes: Signup[];
  warnings: string[];
};

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export async function buildRooms(sessionId: number): Promise<RoomResult> {
  const warnings: string[] = [];

  // Fetch all signups ordered by time — earliest = higher priority to play
  const all = await db.query.signups.findMany({
    where: eq(signups.sessionId, sessionId),
    orderBy: (t, { asc }) => [asc(t.signedUpAt)],
  });

  const total = all.length;

  if (total < 10) {
    return {
      rooms: [],
      substitutes: all,
      warnings: [`Apenas ${total} inscrito(s). São necessários no mínimo 10 para criar uma sala.`],
    };
  }

  const numRooms = Math.floor(total / 10);
  const players = all.slice(0, numRooms * 10);
  const subs = all.slice(numRooms * 10);

  // Mark substitutes in DB
  for (const sub of subs) {
    await db.update(signups).set({ isSubstitute: true }).where(eq(signups.id, sub.id));
  }

  // Separate admins and non-admins among players
  const admins = shuffle(players.filter(p => p.isAdmin));
  const nonAdmins = shuffle(players.filter(p => !p.isAdmin));

  if (admins.length < numRooms) {
    warnings.push(
      `⚠️ Apenas ${admins.length} ADM(s) para ${numRooms} sala(s). ` +
        `${numRooms - admins.length} sala(s) ficará(ão) sem administrador.`,
    );
  }

  // Create rooms in DB
  const roomRows = await db
    .insert(rooms)
    .values(Array.from({ length: numRooms }, (_, i) => ({ sessionId, roomNumber: i + 1 })))
    .returning();

  const assignments: RoomResult['rooms'] = roomRows.map(r => ({
    roomNumber: r.roomNumber,
    roomId: r.id,
    members: [] as Signup[],
  }));

  // Assign one admin per room (when available)
  for (let i = 0; i < numRooms; i++) {
    if (admins[i]) assignments[i].members.push(admins[i]);
  }

  // Remaining admins join the normal-player pool
  const extra = admins.slice(numRooms);
  const pool = shuffle([...nonAdmins, ...extra]);

  // Fill remaining 9 (or 10 if no admin) spots per room
  let idx = 0;
  for (const room of assignments) {
    const spots = 10 - room.members.length;
    for (let j = 0; j < spots && idx < pool.length; j++, idx++) {
      room.members.push(pool[idx]);
    }
  }

  // Persist room members
  const memberRows = assignments.flatMap(room =>
    room.members.map(m => ({ roomId: room.roomId, signupId: m.id })),
  );
  if (memberRows.length > 0) {
    await db.insert(roomMembers).values(memberRows);
  }

  return { rooms: assignments, substitutes: subs, warnings };
}
