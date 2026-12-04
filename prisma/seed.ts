import { loadEnvConfig } from '@next/env';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { addDays, set, startOfToday } from 'date-fns';
import { Importance, PrismaClient } from '../src/generated/prisma/client';

const DEMO_USER = { name: 'Demo User', email: 'demo@example.com' };
const DEMO_PASSWORD = 'demo-password';

// Days are relative to today, so the current month and both halves of the list are never empty.
const DEMO_EVENTS = [
  { day: -9, hour: 11, title: 'Dentist appointment', importance: Importance.NORMAL },
  { day: -3, hour: 16, title: 'Quarterly report due', importance: Importance.CRITICAL },
  { day: -1, hour: 19, title: 'Dinner with Olena', importance: Importance.NORMAL },
  {
    day: 0,
    hour: 10,
    title: 'Team stand-up',
    importance: Importance.NORMAL,
    description: 'Blockers first, then the plan for the week.',
  },
  {
    day: 0,
    hour: 18,
    title: 'Submit the test task',
    importance: Importance.CRITICAL,
    description: 'Repository link and a short demo video.',
  },
  { day: 2, hour: 9, title: 'Design review', importance: Importance.IMPORTANT },
  { day: 4, hour: 13, title: 'Lunch with the mentor', importance: Importance.NORMAL },
  {
    day: 6,
    hour: 15,
    title: 'Release planning',
    importance: Importance.IMPORTANT,
    description: 'Agree on the scope and who is on call.',
  },
  { day: 11, hour: 8, title: 'Flight to Lviv', importance: Importance.CRITICAL },
  { day: 17, hour: 20, title: 'Concert', importance: Importance.NORMAL },
];

loadEnvConfig(process.cwd());

function localDatabaseUrl(): string {
  const url = process.env['DATABASE_URL'];
  // The demo password is public, so the account must never exist in a deployed database.
  if (!url || !['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
    throw new Error('The seed runs only against a local database (DATABASE_URL on localhost).');
  }
  return url;
}

async function main() {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: localDatabaseUrl() }) });
  const passwordHash = await hash(DEMO_PASSWORD);
  const today = startOfToday();
  const events = DEMO_EVENTS.map(({ day, hour, ...event }) => ({
    ...event,
    startsAt: set(addDays(today, day), { hours: hour }),
  }));

  // Running it again resets the demo account instead of piling up copies.
  await db.$transaction(async (transaction) => {
    const user = await transaction.user.upsert({
      where: { email: DEMO_USER.email },
      create: { ...DEMO_USER, passwordHash },
      update: { passwordHash },
      select: { id: true },
    });
    await transaction.event.deleteMany({ where: { userId: user.id } });
    await transaction.event.createMany({ data: events.map((event) => ({ ...event, userId: user.id })) });
  });
  await db.$disconnect();

  console.log(`Seeded ${events.length} events. Sign in as ${DEMO_USER.email} / ${DEMO_PASSWORD}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
