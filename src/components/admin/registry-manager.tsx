"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import {
  courtLevels,
  memberCategories,
  memberIdPrefix,
  type CourtLevel,
  type MemberCategory,
  type MemberProfile,
} from "@/lib/content/schema";
import {
  deleteRegisteredMembers,
  importRegisteredMembers,
  saveRegisteredMember,
} from "@/lib/admin/registry-actions";
import { parseMemberList, toCsv } from "@/lib/registry/parse";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ConfirmAction } from "@/components/admin/confirm-button";
import { ErrorNote } from "@/components/admin/events-manager";

const PAGE_SIZE = 50;

type Tab = MemberCategory | "old";

const TAB_LABEL: Record<Tab, string> = {
  advocate: "Advocates",
  student: "Students",
  old: "Old IDs",
};

/** Orders VES/ADV/0002/2026 before VES/ADV/0001/2027. */
const sortKey = (code: string) => {
  const match = /\/(\d+)\/(\d{4})$/.exec(code);
  return match ? `${match[2]}${match[1].padStart(8, "0")}` : code;
};

const formatDate = (iso: string) =>
  iso
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

const courtOf = (m: MemberProfile) =>
  [m.courtLevel && courtLevels[m.courtLevel], m.courtName].filter(Boolean).join(", ");

export function RegistryManager({
  members,
  loadError,
}: {
  members: MemberProfile[];
  loadError?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<Tab>("advocate");
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState(0);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [editing, setEditing] = React.useState<MemberProfile | "new" | null>(null);
  const [importing, setImporting] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const byTab = React.useMemo(() => {
    const groups: Record<Tab, MemberProfile[]> = { advocate: [], student: [], old: [] };
    for (const m of members) groups[m.category ?? "old"].push(m);
    for (const list of Object.values(groups)) {
      list.sort((a, b) => sortKey(a.code).localeCompare(sortKey(b.code)));
    }
    return groups;
  }, [members]);

  // The "Old IDs" tab goes away once everyone on it has been sorted.
  const active: Tab = tab === "old" && byTab.old.length === 0 ? "advocate" : tab;
  const category: MemberCategory = active === "old" ? "advocate" : active;
  const inTab = byTab[active];

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return inTab;
    return inTab.filter((m) =>
      [m.code, m.name, m.phone, m.parentName, courtOf(m), m.college, m.location]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [inTab, query]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const allShownSelected = shown.length > 0 && shown.every((m) => selected.has(m.id));

  const changeTab = (next: string) => {
    setTab(next as Tab);
    setPage(0);
    setSelected(new Set());
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleShown = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const m of shown) {
        if (allShownSelected) next.delete(m.id);
        else next.add(m.id);
      }
      return next;
    });

  const remove = async (ids: string[]) => {
    setBusy(true);
    const res = await deleteRegisteredMembers(ids);
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(`Deleted ${res.data.deleted} ${res.data.deleted === 1 ? "member" : "members"}`);
    setSelected(new Set());
    router.refresh();
  };

  const exportCsv = () => {
    const blob = new Blob([toCsv(inTab, category)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ves-${category}s-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = [
    "ID",
    "Name",
    "Phone",
    "Father / Mother",
    "Date of birth",
    "Member since",
    ...(active === "advocate" ? ["Court"] : active === "student" ? ["College"] : []),
    "Location",
  ];

  return (
    <>
      <AdminPageHeader
        eyebrow="Dashboard"
        title="Registered members"
        description="IDs are assigned automatically (VES/ADV/0001/2026 for Advocates, VES/STU/0001/2026 for Students). The public Registered Members page shows everything except phone number and date of birth."
        actions={
          <>
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={active === "old" || inTab.length === 0}
            >
              <Download /> Export CSV
            </Button>
            <Button variant="outline" onClick={() => setImporting(true)}>
              <FileUp /> Import list
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add member
            </Button>
          </>
        }
      />

      <div className="p-5 sm:p-8">
        {loadError && <ErrorNote message={loadError} />}

        <Tabs value={active} onValueChange={changeTab} className="mb-4">
          <TabsList>
            {(["advocate", "student", "old"] as const)
              .filter((t) => t !== "old" || byTab.old.length > 0)
              .map((t) => (
                <TabsTrigger key={t} value={t}>
                  {TAB_LABEL[t]}
                  <span className="text-xs tabular-nums opacity-60">
                    {byTab[t].length.toLocaleString("en-IN")}
                  </span>
                </TabsTrigger>
              ))}
          </TabsList>
        </Tabs>

        {active === "old" && (
          <p className="mb-4 text-sm text-muted-foreground">
            These members were added before Advocate and Student IDs. Edit each one and choose a
            type to give them a new ID.
          </p>
        )}

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {query && `${filtered.length.toLocaleString("en-IN")} match`}
          </p>
          <label className="relative sm:w-80">
            <span className="sr-only">Search members</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search by name, ID, phone, place…"
              className="h-10 bg-white pl-9"
            />
          </label>
        </div>

        {selected.size > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink bg-ink px-4 py-2.5 text-sm text-white">
            <span>
              {selected.size} selected
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="ml-3 text-white/60 underline-offset-4 hover:text-white hover:underline"
              >
                Clear
              </button>
            </span>
            <ConfirmAction
              title={`Delete ${selected.size} ${selected.size === 1 ? "member" : "members"}?`}
              description="They'll be removed from the Registered Members page. Their IDs won't be reused automatically."
              onConfirm={() => remove([...selected])}
            >
              <Button size="sm" variant="destructive" disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <Trash2 />} Delete selected
              </Button>
            </ConfirmAction>
          </div>
        )}

        {inTab.length === 0 && !loadError ? (
          <div className="rounded-xl border border-dashed bg-white px-6 py-16 text-center">
            <Users className="mx-auto size-10 text-gold" strokeWidth={1.4} />
            <h2 className="mt-4 font-serif text-2xl font-semibold text-ink">
              No {TAB_LABEL[active].toLowerCase()} yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Paste your list from Excel or Google Sheets, upload a CSV file, or add people one by
              one.
            </p>
            <div className="mt-6 flex justify-center gap-2">
              <Button variant="outline" onClick={() => setImporting(true)}>
                <FileUp /> Import list
              </Button>
              <Button onClick={() => setEditing("new")}>
                <Plus /> Add member
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full min-w-[72rem] text-left text-sm">
              <thead className="border-b bg-paper text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={allShownSelected}
                      onChange={toggleShown}
                      aria-label="Select all on this page"
                      className="size-4 accent-ink"
                    />
                  </th>
                  {columns.map((c) => (
                    <th key={c} className="px-3 py-2.5 font-semibold">
                      {c}
                    </th>
                  ))}
                  <th className="px-3 py-2.5">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.length === 0 && (
                  <tr>
                    <td
                      colSpan={columns.length + 2}
                      className="px-5 py-12 text-center text-muted-foreground"
                    >
                      {query ? `No members match “${query}”.` : "No members to show."}
                    </td>
                  </tr>
                )}
                {shown.map((m) => (
                  <tr key={m.id} className={cn("align-top", selected.has(m.id) && "bg-gold/5")}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(m.id)}
                        onChange={() => toggle(m.id)}
                        aria-label={`Select ${m.name}`}
                        className="size-4 accent-ink"
                      />
                    </td>
                    <td className="px-3 py-3 font-mono text-xs whitespace-nowrap text-gold-dark">
                      {m.code}
                    </td>
                    <td className="px-3 py-3 font-medium text-ink">{m.name}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{m.phone || "—"}</td>
                    <td className="px-3 py-3">{m.parentName || "—"}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatDate(m.dateOfBirth) || "—"}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{formatDate(m.joinedOn) || "—"}</td>
                    {active !== "old" && (
                      <td className="px-3 py-3">
                        {(active === "advocate" ? courtOf(m) : m.college) || "—"}
                      </td>
                    )}
                    <td className="px-3 py-3 text-muted-foreground">{m.location || "—"}</td>
                    <td className="px-3 py-2">
                      <span className="flex justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setEditing(m)}
                          aria-label={`Edit ${m.name}`}
                        >
                          <Pencil />
                        </Button>
                        <ConfirmAction
                          title="Delete this member?"
                          description={
                            <>
                              {m.name} ({m.code}) will be removed from the Registered Members page.
                            </>
                          }
                          onConfirm={() => remove([m.id])}
                        >
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            aria-label={`Delete ${m.name}`}
                          >
                            <Trash2 />
                          </Button>
                        </ConfirmAction>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 && (
          <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(current - 1)}
              disabled={current === 0}
            >
              <ChevronLeft /> Previous
            </Button>
            <span className="text-sm text-muted-foreground tabular-nums">
              Page {current + 1} of {pages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(current + 1)}
              disabled={current >= pages - 1}
            >
              Next <ChevronRight />
            </Button>
          </nav>
        )}
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {editing !== null && (
            <MemberForm
              key={editing === "new" ? "new" : editing.id}
              member={editing === "new" ? null : editing}
              defaultCategory={category}
              onDone={() => {
                setEditing(null);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={importing} onOpenChange={setImporting}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {importing && (
            <ImportForm
              defaultCategory={category}
              onDone={() => {
                setImporting(false);
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function CategoryPicker({
  value,
  onChange,
}: {
  value: MemberCategory;
  onChange: (value: MemberCategory) => void;
}) {
  return (
    <fieldset className="flex gap-5">
      <legend className="mb-2 text-sm font-medium">Member type</legend>
      {memberCategories.map((c) => (
        <label key={c} className="flex items-center gap-2 text-sm capitalize">
          <input
            type="radio"
            name="member-category"
            checked={value === c}
            onChange={() => onChange(c)}
            className="size-4 accent-ink"
          />
          {c}
        </label>
      ))}
    </fieldset>
  );
}

function Field({
  id,
  label,
  className,
  ...props
}: React.ComponentProps<typeof Input> & { id: string; label: string }) {
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...props} />
    </div>
  );
}

function MemberForm({
  member,
  defaultCategory,
  onDone,
}: {
  member: MemberProfile | null;
  defaultCategory: MemberCategory;
  onDone: () => void;
}) {
  const [form, setForm] = React.useState(() => ({
    category: member?.category ?? defaultCategory,
    name: member?.name ?? "",
    location: member?.location ?? "",
    phone: member?.phone ?? "",
    parent_name: member?.parentName ?? "",
    date_of_birth: member?.dateOfBirth ?? "",
    joined_on: member
      ? member.joinedOn
      : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
    court_level: (member?.courtLevel ?? "") as CourtLevel | "",
    court_name: member?.courtName ?? "",
    college: member?.college ?? "",
    member_code: member?.code ?? "",
  }));
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  /** True when saving will replace the current ID (type chosen or changed). */
  const newId = member !== null && member.category !== form.category;

  const bind = (key: Exclude<keyof typeof form, "category" | "court_level">) => ({
    id: `member-${key}`,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    // An unchanged ID isn't sent: the database keeps it, or replaces it if the type changed.
    const unchanged = member !== null && form.member_code === member.code;
    const res = await saveRegisteredMember(member?.id ?? null, {
      ...form,
      member_code: unchanged || newId ? "" : form.member_code,
    });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    toast.success(member && !newId ? "Member updated" : `Saved ${form.name} as ${res.data.code}`);
    onDone();
  };

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle className="font-serif text-2xl">
          {member ? "Edit member" : "Add a member"}
        </DialogTitle>
        <DialogDescription>
          Everything except the phone number and date of birth is shown on the public website.
        </DialogDescription>
      </DialogHeader>

      <CategoryPicker
        value={form.category}
        onChange={(category) => setForm({ ...form, category })}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field {...bind("name")} label="Full name" required autoFocus />
        <Field {...bind("phone")} label="Phone number" type="tel" />
        <Field {...bind("parent_name")} label="Father's / Mother's name" />
        <Field {...bind("date_of_birth")} label="Date of birth" type="date" />
        <Field {...bind("joined_on")} label="Date of membership" type="date" />
        <Field {...bind("location")} label="Location" placeholder="e.g. Lucknow, Uttar Pradesh" />
        {form.category === "advocate" ? (
          <>
            <div className="grid content-start gap-2">
              <Label htmlFor="member-court_level">Court</Label>
              <select
                id="member-court_level"
                value={form.court_level}
                onChange={(e) =>
                  setForm({ ...form, court_level: e.target.value as CourtLevel | "" })
                }
                className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
              >
                <option value="">Choose…</option>
                {Object.entries(courtLevels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <Field {...bind("court_name")} label="Court name / city" placeholder="e.g. Lucknow" />
          </>
        ) : (
          <Field {...bind("college")} label="College name" className="sm:col-span-2" />
        )}
      </div>

      {newId ? (
        <p className="text-sm text-muted-foreground">
          Saving assigns a new {memberIdPrefix[form.category]} ID in place of{" "}
          <span className="font-mono">{member.code}</span>.
        </p>
      ) : (
        <Field
          {...bind("member_code")}
          label="Member ID"
          placeholder={member ? "" : "Leave empty to assign the next ID automatically"}
          className="[&_input]:font-mono"
        />
      )}

      {error && <ErrorNote message={error} />}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {member ? "Save changes" : "Add member"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ImportForm({
  defaultCategory,
  onDone,
}: {
  defaultCategory: MemberCategory;
  onDone: () => void;
}) {
  const [category, setCategory] = React.useState(defaultCategory);
  const [text, setText] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const parsed = React.useMemo(() => parseMemberList(text, category), [text, category]);
  const withId = parsed.rows.filter((r) => r.member_code).length;

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError("That file is too large (5 MB max).");
    setText(await file.text());
    setError(null);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const res = await importRegisteredMembers(parsed.rows);
    setSaving(false);
    if (!res.ok) return setError(res.error);
    toast.success(`Added ${res.data.added.toLocaleString("en-IN")} members`);
    onDone();
  };

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle className="font-serif text-2xl">Import members</DialogTitle>
        <DialogDescription>
          Copy the rows from Excel or Google Sheets and paste them here, or upload a CSV file. Start
          with a header row to include all details:{" "}
          <strong>
            Name, Phone, Father / Mother name, Date of birth, Date of membership,{" "}
            {category === "advocate" ? "Court type, Court name" : "College"}, Location
          </strong>
          . Dates are DD/MM/YYYY; if the membership date is left out, today is used. IDs are
          assigned automatically.
        </DialogDescription>
      </DialogHeader>
      <CategoryPicker value={category} onChange={setCategory} />
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        placeholder={
          category === "advocate"
            ? "Name, Phone, Date of membership, Court type, Court name\nAarav Sharma, 9800000000, 28/12/2026, High Court, Lucknow"
            : "Name, Phone, Date of membership, College\nAnanya Iyer, 9800000000, 28/12/2026, Government Law College"
        }
        className="font-mono text-xs"
        aria-label="Member list"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-ink underline-offset-4 hover:underline">
          <FileUp className="size-4 text-gold-dark" /> Upload a CSV file
          <input
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="sr-only"
            onChange={(e) => {
              void readFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {text.trim() && (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-ink">
              {parsed.rows.length.toLocaleString("en-IN")}
            </span>{" "}
            members found
            {withId > 0 && ` · ${withId} with their own ID`}
            {parsed.skipped.length > 0 && ` · ${parsed.skipped.length} lines will be skipped`}
          </p>
        )}
      </div>
      {parsed.skipped.length > 0 && (
        <ul className="text-xs text-destructive">
          {parsed.skipped.slice(0, 5).map((s) => (
            <li key={s.line}>
              Line {s.line}: {s.reason}
            </li>
          ))}
        </ul>
      )}
      {parsed.rows.length > 0 && (
        <div className="overflow-hidden rounded-lg border">
          <p className="border-b bg-paper px-3 py-2 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Preview
          </p>
          <ul className="divide-y text-sm">
            {parsed.rows.slice(0, 5).map((r, i) => (
              <li key={i} className="grid grid-cols-[6.5rem_1fr_1fr] gap-3 px-3 py-2">
                <span className="truncate font-mono text-xs text-gold-dark">
                  {r.member_code || "auto"}
                </span>
                <span className="truncate font-medium text-ink">{r.name}</span>
                <span className="truncate text-muted-foreground">{r.location || "—"}</span>
              </li>
            ))}
          </ul>
          {parsed.rows.length > 5 && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              …and {(parsed.rows.length - 5).toLocaleString("en-IN")} more
            </p>
          )}
        </div>
      )}
      {error && <ErrorNote message={error} />}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || parsed.rows.length === 0}>
          {saving && <Loader2 className="animate-spin" />}
          {saving
            ? "Importing…"
            : `Import ${parsed.rows.length ? parsed.rows.length.toLocaleString("en-IN") + " " : ""}members`}
        </Button>
      </DialogFooter>
    </form>
  );
}
