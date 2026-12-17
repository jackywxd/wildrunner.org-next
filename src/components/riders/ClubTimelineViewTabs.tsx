import Link from "@/components/i18n/locale-link";

import { TimelinePlayer } from "@/components/riders/TimelinePlayer";
import { cn } from "@/lib/utils";
import { getDictionary } from "@/lib/i18n/dictionary";
import { withPeriod, type Period } from "@/lib/riders/period";

export type ClubTimelineView = "braid" | "single";

/**
 * The switch between the club rail's two drawings: the single line it has
 * always had, and the braid of one lane per member.
 *
 * LINKS, NOT CLIENT STATE, for the reason `RiderViewTabs` gives: both views
 * are fully server-rendered, each has its own URL, and an e2e assertion is a
 * plain click. It also means the braid can be linked to, and that a reload
 * never flashes the single line before swapping to the one the reader chose.
 *
 * The braid has the bare address: 交會 is what the club asked people to land
 * on, so it is the default, and the single line is `?view=single`.
 * `?view=braid` is still read, because the homepage map and every link shared
 * before the switch name it explicitly.
 */
export function parseClubTimelineView(
  params: Record<string, string | string[] | undefined>,
): ClubTimelineView {
  return params.view === "single" ? "single" : "braid";
}

export async function ClubTimelineViewTabs({
  active,
  period = {},
}: {
  active: ClubTimelineView;
  /** Carried by both tabs and by 足跡, so switching drawings keeps the range. */
  period?: Period;
}) {
  const t = await getDictionary();
  const tabs = [
    { href: withPeriod("/riders/timeline?view=single", period), label: t.clubTimeline.viewSingle, view: "single" as const },
    { href: withPeriod("/riders/timeline", period), label: t.clubTimeline.viewBraid, view: "braid" as const },
  ];

  return (
    <nav
      aria-label={t.clubTimeline.viewAria}
      className="mt-6 flex items-center gap-2 print:hidden"
      data-testid="club-timeline-views"
    >
      {tabs.map((tab) => (
        <Link
          aria-current={tab.view === active ? "page" : undefined}
          className={cn(
            "border hit-area inline-flex min-h-9 items-center px-3 text-tag transition-colors",
            tab.view === active
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-muted-foreground hover:text-foreground",
          )}
          data-testid="club-timeline-view"
          data-view={tab.view}
          href={tab.href}
          key={tab.view}
        >
          {tab.label}
        </Link>
      ))}
      <div className="ml-auto flex items-center gap-2">
        {/* 播放 watches this page scroll by, with music; it works on either
            drawing, so it sits with 對照 rather than among the two tabs. */}
        <TimelinePlayer />
        {/* Like 對照, a way out of the two drawings rather than one of them:
            the same races, flown over a map instead of laid along a rail. */}
        <Link
          className="border border-border bg-background hit-area inline-flex min-h-9 items-center px-3 text-tag text-muted-foreground transition-colors hover:text-foreground"
          data-testid="club-timeline-footprints"
          href={withPeriod("/riders/footprints", period)}
        >
          {t.clubTimeline.footprints}
        </Link>
        {/* Beside the two drawings rather than one of them: it leaves this
            page for 成員對照, the same rail narrowed to two or three people. */}
        <Link
          className="border border-border bg-background hit-area inline-flex min-h-9 items-center px-3 text-tag text-muted-foreground transition-colors hover:text-foreground"
          data-testid="club-timeline-compare"
          href="/riders/compare"
        >
          {t.clubTimeline.compare}
        </Link>
      </div>
    </nav>
  );
}
