import {
  courtLevels,
  registeredMemberInputSchema,
  type MemberCategory,
  type MemberProfile,
  type RegisteredMemberInput,
} from "../content/schema";

export type ParsedImport = {
  rows: RegisteredMemberInput[];
  skipped: { line: number; reason: string }[];
};

/** Splits one CSV line, honouring "quoted, values". */
function splitCsv(line: string) {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cell);
      cell = "";
    } else cell += ch;
  }
  out.push(cell);
  return out.map((c) => c.trim());
}

const looksLikeId = (v: string) =>
  /^(VES\/(ADV|STU)\/\d{4,}\/\d{4}|[A-Za-z]{1,6}[-/]?\d{1,8})$/i.test(v.trim());

const HEADERS = {
  name: /^(full\s*)?name$/i,
  location: /^(location|place|city|state|district|address)$/i,
  member_code:
    /^(ves\s*(id|no\.?)|id|member\s*id|membership\s*(id|no\.?|number)|code|member\s*code|reg(istration)?\s*(id|no\.?))$/i,
  phone: /^(phone|mobile|contact)(\s*(no\.?|number))?$/i,
  parent_name: /^(father|mother|parent|guardian)('?s)?(\s*\/\s*(father|mother)('?s)?)?(\s*name)?$/i,
  date_of_birth: /^(date\s*of\s*birth|d\.?o\.?b\.?|birth\s*date)$/i,
  joined_on:
    /^(date\s*of\s*(membership|joining)|membership\s*date|joined(\s*on)?|member\s*since)$/i,
  court_level: /^court\s*(type|level)$/i,
  court_name: /^court(\s*name)?$/i,
  college: /^(college|university|institute)(\s*name)?$/i,
};
type Field = keyof typeof HEADERS;

const SLASH_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

/**
 * Spreadsheets often export US dates (month/day/year). A column is read that way
 * only if some date in it can't be day/month and none can't be month/day.
 */
function isMonthFirst(column: string[]) {
  let onlyMonthFirst = false;
  for (const value of column) {
    const match = SLASH_DATE.exec(value.trim());
    if (!match) continue;
    if (Number(match[1]) > 12) return false;
    if (Number(match[2]) > 12) onlyMonthFirst = true;
  }
  return onlyMonthFirst;
}

/** VES/STU/01/2025 becomes VES/STU/0001/2025. */
const padId = (code: string) =>
  code.replace(
    /^(VES\/(?:ADV|STU))\/(\d{1,3})\/(\d{4})$/i,
    (_, prefix: string, number: string, year: string) =>
      `${prefix}/${number.padStart(4, "0")}/${year}`,
  );

/**
 * Accepts 2026-12-28 or 28/12/2026 (12/28/2026 when monthFirst). Returns null if
 * it isn't a real date.
 */
function parseDate(value: string, monthFirst = false) {
  if (!value) return "";
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const slash = SLASH_DATE.exec(value);
  const [y, m, d] = iso
    ? [iso[1], iso[2], iso[3]]
    : slash
      ? [slash[3], slash[monthFirst ? 1 : 2], slash[monthFirst ? 2 : 1]]
      : ["", "", ""];
  if (!y) return null;
  const out = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const date = new Date(`${out}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(out) ? out : null;
}

/**
 * Reads a pasted list or CSV file into members of one category. Accepts:
 *  - spreadsheet rows copied from Excel / Google Sheets (tab separated)
 *  - CSV with a header row, for all the details
 *  - plain "Name, City, State, ID" lines without a header (the ID is optional)
 */
export function parseMemberList(text: string, category: MemberCategory): ParsedImport {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const rows: RegisteredMemberInput[] = [];
  const skipped: ParsedImport["skipped"] = [];

  const cellsOf = (line: string) =>
    line.includes("\t") ? line.split("\t").map((c) => c.trim()) : splitCsv(line);

  // Optional header row: map columns by name.
  let start = 0;
  let columns: Partial<Record<Field, number>> | null = null;
  const firstIndex = lines.findIndex((l) => l.trim() !== "");
  if (firstIndex >= 0) {
    const head = cellsOf(lines[firstIndex]);
    const found: Partial<Record<Field, number>> = {};
    for (const [field, re] of Object.entries(HEADERS)) {
      const index = head.findIndex((c) => re.test(c.trim()));
      if (index >= 0) found[field as Field] = index;
    }
    if (found.name !== undefined) {
      columns = found;
      start = firstIndex + 1;
    }
  }

  const columnValues = (field: Field) => {
    const index = columns?.[field];
    return index === undefined ? [] : lines.slice(start).map((l) => cellsOf(l)[index] ?? "");
  };
  // Decided per column: one sheet can hold both styles.
  const monthFirst = {
    joined_on: isMonthFirst(columnValues("joined_on")),
    date_of_birth: isMonthFirst(columnValues("date_of_birth")),
  };

  for (let i = start; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) continue;
    const cells = cellsOf(raw);
    const values: Partial<Record<Field, string>> = {};

    if (columns) {
      for (const [field, index] of Object.entries(columns)) {
        values[field as Field] = (cells[index] ?? "").trim();
      }
    } else {
      const parts = cells.filter((c, idx) => c !== "" || idx === 0);
      // An ID may come first or last.
      if (parts.length > 1 && looksLikeId(parts[0])) values.member_code = parts.shift()!;
      else if (parts.length > 1 && looksLikeId(parts[parts.length - 1])) {
        values.member_code = parts.pop()!;
      }
      values.name = parts.shift() ?? "";
      values.location = parts.join(", ");
    }

    const skip = (reason: string) => skipped.push({ line: i + 1, reason });
    if (!values.name?.trim()) {
      skip("no name");
      continue;
    }
    const joined = parseDate(values.joined_on ?? "", monthFirst.joined_on);
    if (joined === null) {
      skip("date not understood (use DD/MM/YYYY)");
      continue;
    }
    const born = parseDate(values.date_of_birth ?? "", monthFirst.date_of_birth);
    if (born === null) {
      skip("date of birth not understood (use DD/MM/YYYY)");
      continue;
    }
    // "High Court" / "District Court" may be in either court column.
    const level = `${values.court_level ?? ""} ${values.court_name ?? ""}`.toLowerCase();

    const parsed = registeredMemberInputSchema.safeParse({
      ...values,
      member_code: padId(values.member_code ?? ""),
      category,
      joined_on: joined,
      date_of_birth: born,
      court_level: level.includes("high") ? "high" : level.includes("district") ? "district" : "",
    });
    if (parsed.success) rows.push(parsed.data);
    else {
      const issue = parsed.error.issues[0];
      skip(`${String(issue.path[0]).replace(/_/g, " ")}: ${issue.message}`);
    }
  }
  return { rows, skipped };
}

/** One CSV line with quotes where needed. */
const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** A spreadsheet of one category, with headings that can be imported again. */
export function toCsv(members: MemberProfile[], category: MemberCategory) {
  const head = [
    "ID",
    "Name",
    "Phone",
    "Father / Mother name",
    "Date of birth",
    "Date of membership",
  ];
  const extra = category === "advocate" ? ["Court type", "Court name"] : ["College"];
  return [
    [...head, ...extra, "Location"],
    ...members.map((m) => [
      m.code,
      m.name,
      m.phone,
      m.parentName,
      m.dateOfBirth,
      m.joinedOn,
      ...(category === "advocate"
        ? [m.courtLevel ? courtLevels[m.courtLevel] : "", m.courtName]
        : [m.college]),
      m.location,
    ]),
  ]
    .map((line) => line.map(csvCell).join(","))
    .join("\n");
}
