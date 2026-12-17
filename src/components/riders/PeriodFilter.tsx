import Link from "@/components/i18n/locale-link";

import { currentLocale, getDictionary } from "@/lib/i18n/dictionary";
import { localizedPath } from "@/lib/i18n/locales";
import { periodYear, withPeriod, yearPeriod, type Period } from "@/lib/riders/period";
import { cn } from "@/lib/utils";

/**
 * 時間範圍 for 穿越時光 and 野馬足跡: a row of year shortcuts and a
 * from/to month pair.
 *
 * LINKS AND A GET FORM, NOT CLIENT STATE — the reason `ClubTimelineViewTabs`
 * gives. Both pages are server-rendered from the address, so a period is
 * linkable, survives a reload, and the form submits without a script. The
 * form's `action` is built here with the locale because a native form does
 * not pass through `LocaleLink`.
 *
 * `keep` carries the other query parameters the page owns (`view`) through a
 * submit, which would otherwise replace the whole query string.
 */
export async function PeriodFilter({
  keep = {},
  path,
  period,
  years,
}: {
  keep?: Record<string, string>;
  path: string;
  period: Period;
  years: number[];
}) {
  const t = await getDictionary();
  const locale = await currentLocale();
  const base = Object.keys(keep).length ? `${path}?${new URLSearchParams(keep)}` : path;
  const activeYear = periodYear(period);
  const all = !period.from && !period.to;

  const chip = (active: boolean) =>
    cn(
      "border hit-area inline-flex min-h-9 items-center px-3 text-tag transition-colors",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-border bg-background text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="mt-4 flex flex-col gap-3 print:hidden" data-testid="period-filter">
      <nav aria-label={t.period.aria} className="flex flex-wrap items-center gap-2">
        <Link aria-current={all ? "page" : undefined} className={chip(all)} data-testid="period-year" data-year="all" href={base}>
          {t.period.all}
        </Link>
        {years.map((year) => (
          <Link
            aria-current={activeYear === year ? "page" : undefined}
            className={chip(activeYear === year)}
            data-testid="period-year"
            data-year={year}
            href={withPeriod(base, yearPeriod(year))}
            key={year}
          >
            {year}
          </Link>
        ))}
      </nav>

      <form action={localizedPath(locale, path)} className="flex flex-wrap items-center gap-2 text-tag" method="get">
        {Object.entries(keep).map(([name, value]) => (
          <input key={name} name={name} type="hidden" value={value} />
        ))}
        <label className="flex items-center gap-2 text-muted-foreground">
          {t.period.from}
          <input
            className="min-h-9 border border-border bg-background px-2 text-foreground"
            data-testid="period-from"
            defaultValue={period.from}
            name="from"
            pattern="\d{4}-\d{2}"
            placeholder="2025-01"
            type="month"
          />
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          {t.period.to}
          <input
            className="min-h-9 border border-border bg-background px-2 text-foreground"
            data-testid="period-to"
            defaultValue={period.to}
            name="to"
            pattern="\d{4}-\d{2}"
            placeholder="2026-10"
            type="month"
          />
        </label>
        <button
          className="hit-area inline-flex min-h-9 items-center border border-border bg-background px-3 text-muted-foreground transition-colors hover:text-foreground"
          data-testid="period-apply"
          type="submit"
        >
          {t.period.apply}
        </button>
      </form>
    </div>
  );
}
