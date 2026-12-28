"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Search, Users } from "lucide-react";

import { cn } from "@/lib/utils";
import { courtLevels, type MemberCategory, type PublicMember } from "@/lib/content/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PAGE_SIZE = 50;

/** Lower-case text without accents, for forgiving search. */
const fold = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** The last part of "City, State" — used for the place filter. */
const regionOf = (location: string) => location.split(",").pop()?.trim() ?? "";

const courtOf = (m: PublicMember) =>
  [m.court_level && courtLevels[m.court_level], m.court_name].filter(Boolean).join(", ");

const formatDate = (iso: string | null) =>
  iso
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

/** Orders VES/ADV/0002/2026 before VES/ADV/0001/2027. */
const sortKey = (code: string) => {
  const match = /\/(\d+)\/(\d{4})$/.exec(code);
  return match ? `${match[2]}${match[1].padStart(8, "0")}` : code;
};

/** Stacked on phones, columns from tablet width up. */
const ROW =
  "grid gap-x-4 gap-y-1 px-5 md:grid-cols-[10.5rem_1.2fr_1fr_1.3fr_7rem_1fr] md:items-center";

/** One value; on phones it carries its own label and is left out when empty. */
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <span
      className={cn("order-3 text-muted-foreground md:order-none", !value && "hidden md:block")}
    >
      <span className="md:hidden">{label}: </span>
      {value || "—"}
    </span>
  );
}

/** Searchable, paginated list of every registered member. */
export function RegistryList({ members }: { members: PublicMember[] }) {
  const [category, setCategory] = React.useState<MemberCategory>("advocate");
  const [query, setQuery] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [page, setPage] = React.useState(0);
  const listTop = React.useRef<HTMLDivElement>(null);

  const inTab = React.useMemo(
    () =>
      members
        .filter((m) => m.category === category)
        .sort((a, b) => sortKey(a.member_code).localeCompare(sortKey(b.member_code))),
    [members, category],
  );

  const regions = React.useMemo(
    () =>
      Array.from(new Set(inTab.map((m) => regionOf(m.location)).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [inTab],
  );

  const filtered = React.useMemo(() => {
    const q = fold(query.trim());
    return inTab.filter(
      (m) =>
        (!region || regionOf(m.location) === region) &&
        (!q ||
          fold(`${m.member_code} ${m.name} ${m.location} ${courtOf(m)} ${m.college}`).includes(q)),
    );
  }, [inTab, query, region]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const go = (next: number) => {
    setPage(next);
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (members.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-20 text-center">
        <Users className="size-10 text-gold" strokeWidth={1.3} />
        <p className="mt-4 font-serif text-2xl text-ink">The member list is being prepared</p>
        <p className="mt-2 text-sm text-muted-foreground">Check back soon.</p>
      </div>
    );
  }

  return (
    <div ref={listTop} className="scroll-mt-28">
      <Tabs
        value={category}
        onValueChange={(next) => {
          setCategory(next as MemberCategory);
          setRegion("");
          setPage(0);
        }}
        className="mb-4"
      >
        <TabsList>
          {(
            [
              ["advocate", "Advocates"],
              ["student", "Students"],
            ] as const
          ).map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
              <span className="text-xs tabular-nums opacity-60">
                {members.filter((m) => m.category === value).length.toLocaleString("en-IN")}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search members</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder={
              category === "advocate"
                ? "Search by name, ID, court or place"
                : "Search by name, ID, college or place"
            }
            className="h-12 bg-white pl-10 text-base"
          />
        </label>
        {regions.length > 1 && (
          <label className="sm:w-60">
            <span className="sr-only">Filter by place</span>
            <select
              value={region}
              onChange={(e) => {
                setRegion(e.target.value);
                setPage(0);
              }}
              className="h-12 w-full rounded-md border border-input bg-white px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
            >
              <option value="">All places</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <p className="mt-6 mb-3 text-sm text-muted-foreground" aria-live="polite">
        {filtered.length === inTab.length
          ? `${inTab.length.toLocaleString("en-IN")} ${inTab.length === 1 ? "member" : "members"}`
          : `${filtered.length.toLocaleString("en-IN")} of ${inTab.length.toLocaleString("en-IN")} members`}
        {pages > 1 &&
          ` · showing ${(current * PAGE_SIZE + 1).toLocaleString("en-IN")}–${Math.min(
            (current + 1) * PAGE_SIZE,
            filtered.length,
          ).toLocaleString("en-IN")}`}
      </p>

      <div className="overflow-hidden rounded-xl border bg-white">
        <div
          className={cn(
            ROW,
            "hidden border-b bg-paper py-3 text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase md:grid",
          )}
        >
          <span>VES ID</span>
          <span>Name</span>
          <span>Father / Mother</span>
          <span>{category === "advocate" ? "Court" : "College"}</span>
          <span>Member since</span>
          <span>Location</span>
        </div>
        {shown.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-muted-foreground">
            {query ? `No members match “${query}”.` : "No members listed here yet."}
          </p>
        ) : (
          <ol className="divide-y">
            {shown.map((m) => (
              <li
                key={m.id}
                className={cn(ROW, "py-3.5 text-sm transition-colors hover:bg-paper/60")}
              >
                <span className="order-2 font-mono text-xs text-gold-dark md:order-none">
                  {m.member_code}
                </span>
                <span className="order-1 text-base font-medium text-ink md:order-none md:text-sm">
                  {m.name}
                </span>
                <Detail label="Father / Mother" value={m.parent_name} />
                <Detail
                  label={m.category === "advocate" ? "Court" : "College"}
                  value={m.category === "advocate" ? courtOf(m) : m.college}
                />
                <Detail label="Member since" value={formatDate(m.joined_on)} />
                <Detail label="Location" value={m.location} />
              </li>
            ))}
          </ol>
        )}
      </div>

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-3">
          <Button variant="outline" onClick={() => go(current - 1)} disabled={current === 0}>
            <ChevronLeft /> Previous
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            Page {current + 1} of {pages}
          </span>
          <Button variant="outline" onClick={() => go(current + 1)} disabled={current >= pages - 1}>
            Next <ChevronRight />
          </Button>
        </nav>
      )}
    </div>
  );
}
