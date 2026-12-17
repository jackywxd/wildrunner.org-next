/**
 * A stretch of time to narrow 穿越時光 and 野馬足跡 to — "only 2026", or
 * "January 2025 to October 2026".
 *
 * MONTHS, NOT DAYS, AND EITHER END MAY BE OPEN. `?from=2025-01&to=2026-10`.
 * A month is the finest grain a reader thinks of a season in, and it is what
 * `<input type="month">` produces, so the form needs no script to build the
 * address. A year is just a period from its January to its December — there
 * is no separate `?year=`, so there is one rule and not two.
 *
 * DECIDED BY `sortDay`, the same field that decides the rail's order. For a
 * race that is usually an inference — the event's typical day projected onto
 * that year, because past editions carry no `startDate` (see
 * `RaceEditionFacts.typicalDay` in `timeline.ts`). Filtering by the shown
 * `day` instead would leave every such race with only a year, and a range
 * ending in October would then keep a November race. The inference already
 * decides where a race sits on the rail; deciding which side of a month
 * boundary it falls on is the same claim, not a stronger one.
 *
 * A ROW WITH NO `sortDay` AT ALL is "some time in that year". It is kept when
 * its year touches the period at all, because dropping a race the club ran in
 * the chosen year is a worse answer than showing one that may sit a few
 * months outside it.
 *
 * PURE, so the page, the scroll route and the map apply the exact same rule,
 * and it is checked without a server (`U-PERIOD`).
 */

/** "YYYY-MM". Either end absent means unbounded on that side. */
export type Period = { from?: string; to?: string };

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

function month(value: string | string[] | null | undefined): string | undefined {
  return typeof value === "string" && MONTH.test(value) ? value : undefined;
}

/**
 * Read a period from search params. Anything malformed is ignored rather than
 * an error — a hand-edited address shows everything, never a blank page. Ends
 * given the wrong way round are swapped: the reader meant the range between
 * them, and an empty result would only look like the club ran nothing.
 */
export function parsePeriod(
  params: Record<string, string | string[] | undefined> | URLSearchParams,
): Period {
  const get = (name: string) =>
    params instanceof URLSearchParams ? params.get(name) : params[name];
  let from = month(get("from"));
  let to = month(get("to"));
  if (from && to && from > to) [from, to] = [to, from];
  return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

export function isPeriodSet(period: Period): boolean {
  return Boolean(period.from || period.to);
}

/** Whether a rail row (or a map stop built from one) falls inside the period. */
export function inPeriod(row: { year: number; sortDay?: string }, period: Period): boolean {
  if (row.sortDay) {
    const m = row.sortDay.slice(0, 7);
    if (period.from && m < period.from) return false;
    if (period.to && m > period.to) return false;
    return true;
  }
  if (period.from && row.year < Number(period.from.slice(0, 4))) return false;
  if (period.to && row.year > Number(period.to.slice(0, 4))) return false;
  return true;
}

export function filterByPeriod<T extends { year: number; sortDay?: string }>(
  rows: T[],
  period: Period,
): T[] {
  return isPeriodSet(period) ? rows.filter((row) => inPeriod(row, period)) : rows;
}

/** The whole of one year, as a period. */
export function yearPeriod(year: number): Period {
  return { from: `${year}-01`, to: `${year}-12` };
}

/** The year this period is exactly, if it is one — so its shortcut lights up. */
export function periodYear(period: Period): number | undefined {
  if (!period.from || !period.to) return undefined;
  const year = period.from.slice(0, 4);
  return period.from === `${year}-01` && period.to === `${year}-12` ? Number(year) : undefined;
}

/**
 * An address with the period added to whatever query `href` already has.
 * Every link that leaves one of these pages for the other carries it, so
 * switching 單線/交會 or flying to 足跡 does not quietly drop the reader's
 * choice.
 */
export function withPeriod(href: string, period: Period): string {
  if (!isPeriodSet(period)) return href;
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  if (period.from) params.set("from", period.from);
  if (period.to) params.set("to", period.to);
  return `${path}?${params}`;
}

/** The years there is anything in, newest first — the shortcut buttons. */
export function periodYears(rows: { year: number }[]): number[] {
  return [...new Set(rows.map((row) => row.year))].sort((a, b) => b - a);
}
