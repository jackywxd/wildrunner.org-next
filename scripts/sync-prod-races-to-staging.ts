/**
 * Copy production's race records into staging, all under one test account.
 *
 * `sync-prod-content-to-staging.ts` copies posts, galleries and media and
 * deliberately stops there — so staging's 野馬足跡 and 穿越時光 had one race
 * between them, and nothing that depends on many races (the map's route, the
 * period filter, the braid) could be looked at before production. This is
 * the races half, with the same two limits and for the same reasons:
 *
 * - READ OVER PRODUCTION'S PUBLIC REST API, never its database. Race records
 *   are public (`RaceRecords.access.read`), and `depth=0` gives the owner as
 *   a bare id, so not one field of a `users` row is read, let alone copied.
 * - EVERY RECORD IS GIVEN TO ONE STAGING ACCOUNT (--owner, a test account by
 *   default — not a real member's staging login, so nobody's 成員 page there
 *   claims the whole club's races). The consequence is deliberate and worth
 *   knowing when reading the result: five members at one race become one
 *   record, so a stop says 1 位野馬 where production says 5. Where the races
 *   were and when is exact; who and how many is not.
 *
 * Written through `payload.create`, as `seed-e2e-account.ts` writes its
 * records, so the collection's own hooks do what they do for a member:
 * `validateRaceCatalogueRef` refuses an event staging's catalogue lacks (that
 * row is reported and skipped), and `populateRaceRecordRefs` resolves — or
 * creates — the edition and category. With no `req.user`, `setOwner` leaves
 * the given owner alone.
 *
 * ADDITIVE AND RE-RUNNABLE. Nothing is deleted. A record the owner already
 * has for that (event, distance, year) is skipped, so a second run reports
 * `exists` instead of writing twice. Every id it creates is printed at the
 * end, so removing them later is by id and never by pattern.
 *
 * Boots Payload with NODE_ENV=production against staging, like
 * `sync:staging` — which applies any pending staging migration on connect.
 * Check staging's ledger first (AGENTS.md, "The two environment variables").
 *
 *   pnpm sync:staging:races --dry-run
 *   pnpm sync:staging:races [--owner=<staging email>]
 */
import 'dotenv/config'
import { getPayload } from 'payload'
import config from '@payload-config'

const PROD = process.env.PROD_BASE_URL ?? 'https://wildrunner.org'
const dryRun = process.argv.includes('--dry-run')

function argValue(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`))
  return hit?.split('=').slice(1).join('=')
}

const ownerEmail = argValue('owner') ?? 'member@wildrunner.test'

type ProdRecord = {
  id: number
  eventId: string
  distanceId: string
  year: number
  result?: 'finished' | 'dnf' | null
  finishSeconds?: number | null
}

async function prodRecords(): Promise<ProdRecord[]> {
  const out: ProdRecord[] = []
  for (let page = 1; ; page += 1) {
    const response = await fetch(
      `${PROD}/api/race-records?limit=100&depth=0&page=${page}`,
      { headers: { Accept: 'application/json' } },
    )
    if (!response.ok) {
      throw new Error(`prod race-records page ${page}: ${response.status} ${await response.text()}`)
    }
    const body = (await response.json()) as { docs: ProdRecord[]; hasNextPage: boolean }
    out.push(...body.docs)
    if (!body.hasNextPage) return out
  }
}

/** The database's own words, which Drizzle keeps a `cause` or two down. */
function reason(error: unknown): string {
  const parts: string[] = []
  let current: unknown = error
  for (let depth = 0; current && depth < 4; depth += 1) {
    if (current instanceof Error) parts.push(current.message)
    current = (current as { cause?: unknown }).cause
  }
  return parts.join(' <- ').slice(0, 300)
}

async function main() {
  const payload = await getPayload({ config })

  const owner = (
    await payload.find({
      collection: 'users',
      where: { email: { equals: ownerEmail } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]
  if (!owner) throw new Error(`No staging user ${ownerEmail} — pass --owner=<email>`)

  const records = await prodRecords()
  console.log(`prod: ${records.length} race records; owner on staging: ${ownerEmail} (#${owner.id})${dryRun ? ' — DRY RUN' : ''}`)

  const seen = new Set<string>()
  const created: number[] = []
  let duplicate = 0
  let exists = 0
  const failed: string[] = []

  for (const record of records) {
    const key = `${record.eventId}|${record.distanceId}|${record.year}`
    // Two members at one race are one record once they share an owner.
    if (seen.has(key)) {
      duplicate += 1
      continue
    }
    seen.add(key)

    const already = await payload.count({
      collection: 'race-records',
      where: {
        and: [
          { owner: { equals: owner.id } },
          { eventId: { equals: record.eventId } },
          { distanceId: { equals: record.distanceId } },
          { year: { equals: record.year } },
        ],
      },
      overrideAccess: true,
    })
    if (already.totalDocs > 0) {
      exists += 1
      continue
    }

    if (dryRun) {
      console.log(`  + ${key}`)
      continue
    }

    try {
      const doc = await payload.create({
        collection: 'race-records',
        data: {
          owner: owner.id,
          eventId: record.eventId,
          distanceId: record.distanceId,
          year: record.year,
          result: record.result ?? undefined,
          finishSeconds: record.finishSeconds ?? undefined,
        },
        overrideAccess: true,
      })
      created.push(doc.id)
      console.log(`  + ${key} -> #${doc.id}`)
    } catch (error) {
      // Query before believing this: D1 can apply a write and still raise on
      // the way back (AGENTS.md, "A row reported as failed may already be
      // written"). The next run's `exists` count says which it was.
      failed.push(`${key}: ${reason(error)}`)
    }
  }

  console.log(
    `\ncreated=${created.length} exists=${exists} merged-duplicates=${duplicate} failed=${failed.length}${dryRun ? ' (dry run: nothing written)' : ''}`,
  )
  for (const line of failed) console.log(`  ! ${line}`)
  if (created.length) console.log(`created ids: ${created.join(',')}`)
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
