import type { MigrateUpArgs, MigrateDownArgs } from '@payloadcms/db-d1-sqlite'
import { sql } from '@payloadcms/db-d1-sqlite/drizzle'

/**
 * The Tenzing Hillary Everest Marathon, as a catalogue event with its three
 * categories.
 *
 * WHY A MIGRATION. Events have no importer: `seed-data.ts` reaches only a
 * fresh database, through `20260805_153543_add_race_domain_model`, so a race
 * added to `data/race-events.csv` never reaches staging or production on its
 * own. `20260829_041500_add_marathon_majors` records the same reasoning at
 * more length. The alternative — an admin typing the event into `/admin` —
 * is how three production events got there, and it works, but the key is
 * then whatever was typed. Badge colour is `hash(event.key)`, so a key that
 * differs from the CSV's by one character gives this race a different
 * colour per environment and a different identity from the reviewed data.
 *
 * THE ROWS ARE INLINE, NOT IMPORTED FROM `seed-data.ts`, for the reason the
 * marathon-majors migration gives: that file is regenerated whenever the
 * CSVs change, and a migration has to describe one moment.
 *
 * Every value is the one in `data/race-events.csv` and
 * `data/race-categories.csv`, read from everestmarathon.com on 2026-12-16.
 * `elevation_gain_m` is absent because the site states none (only an
 * elevation chart as an image), and both qualifier dates are absent because
 * neither lottery's list was read for this change — empty means never, and
 * a `no` with a date would claim a check nobody made.
 *
 * NO EDITION HERE. The 2027 edition is in `data/race-editions.csv` and goes
 * in through `pnpm seed:editions` (`:staging`, `:prod`) once this has run —
 * editions are upserted by an importer because their dates and registration
 * windows change, and a migration runs once.
 *
 * EVERY STATEMENT IS SAFE TO RUN TWICE: build workers enter a pending
 * migration together (AGENTS.md, "A migration is entered by several
 * processes at once"). `ON CONFLICT DO NOTHING` against the unique indexes
 * on `race_events.key` and `race_categories(event_id, key)` lets the database
 * decide inside the statement, so the second writer is a no-op.
 */

const EVENT = {
  country: 'NPL',
  key: 'other-everest-marathon',
  name: 'Tenzing Hillary Everest Marathon',
  nameZh: '珠峰馬拉松',
  series: 'others',
  source: 'https://www.everestmarathon.com/',
  verifiedAt: '2026-12-16',
  website: 'https://www.everestmarathon.com/',
}

const CATEGORIES = [
  {
    distanceKm: 70,
    key: '70k',
    label: '70K',
    order: 1,
    source: 'https://www.everestmarathon.com/events/utme-70-km',
  },
  {
    distanceKm: 42.195,
    key: '42k',
    label: '42K',
    order: 2,
    source: 'https://www.everestmarathon.com/events/full-marathon-42km',
  },
  {
    distanceKm: 21,
    key: '21k',
    label: '21K',
    order: 3,
    source: 'https://www.everestmarathon.com/events/half-marathon-21km',
  },
]

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`INSERT INTO \`race_events\`
    (\`key\`, \`name\`, \`name_zh\`, \`series\`, \`country\`, \`website\`, \`source\`, \`verified_at\`)
    VALUES (${EVENT.key}, ${EVENT.name}, ${EVENT.nameZh}, ${EVENT.series}, ${EVENT.country},
            ${EVENT.website}, ${EVENT.source}, ${EVENT.verifiedAt})
    ON CONFLICT DO NOTHING;`)

  for (const category of CATEGORIES) {
    await db.run(sql`INSERT INTO \`race_categories\`
      (\`event_id\`, \`key\`, \`label\`, \`distance_km\`, \`order\`, \`verified\`,
       \`source\`, \`verified_at\`)
      SELECT \`id\`, ${category.key}, ${category.label}, ${category.distanceKm},
             ${category.order}, 1, ${category.source}, ${EVENT.verifiedAt}
      FROM \`race_events\` WHERE \`key\` = ${EVENT.key}
      ON CONFLICT DO NOTHING;`)
  }

  // Poll the end state. A category insert whose SELECT matched no event
  // writes nothing and raises nothing, so the statements alone cannot say
  // whether this worked.
  //
  // `count`, not `find`: `find` selects every column the collection declares,
  // so on a fresh database it would read columns a *later* migration adds —
  // the mechanism behind AGENTS.md's "A new `date` field kills a fresh
  // database's migrations". A count reads none of them.
  const events = await payload.count({
    collection: 'race-events',
    req,
    where: { key: { equals: EVENT.key } },
  })
  if (events.totalDocs !== 1) {
    throw new Error(`everest marathon: expected 1 event, found ${events.totalDocs}`)
  }

  const categories = await payload.count({
    collection: 'race-categories',
    req,
    where: { 'event.key': { equals: EVENT.key } },
  })
  if (categories.totalDocs !== CATEGORIES.length) {
    throw new Error(
      `everest marathon: expected ${CATEGORIES.length} categories, found ${categories.totalDocs}`,
    )
  }

  payload.logger.info(
    `everest marathon: ${events.totalDocs} event, ${categories.totalDocs} categories`,
  )
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  // REFUSES TO RUN once anything points at this event. A member's record
  // would be detached from the race it names (the foreign key sets null), and
  // an edition would lose its event. Rolling back is then a decision with a
  // cost, made by whoever is told the cost.
  const records = await payload.count({
    collection: 'race-records',
    req,
    where: { eventId: { equals: EVENT.key } },
  })
  const editions = await payload.count({
    collection: 'race-editions',
    req,
    where: { 'event.key': { equals: EVENT.key } },
  })
  if (records.totalDocs > 0 || editions.totalDocs > 0) {
    throw new Error(
      `everest marathon: ${records.totalDocs} race record(s) and ${editions.totalDocs} ` +
        `edition(s) point at this event — remove or reassign them first.`,
    )
  }

  // By the literal key this migration created, never by a pattern.
  await db.run(sql`DELETE FROM \`race_categories\` WHERE \`event_id\` IN (
    SELECT \`id\` FROM \`race_events\` WHERE \`key\` = ${EVENT.key}
  );`)
  await db.run(sql`DELETE FROM \`race_events\` WHERE \`key\` = ${EVENT.key};`)
}
