import { courtLevels, type CourtLevel, type MemberCategory } from "@/lib/content/schema";

/** What a signed-in member's certificate is filled with (database column names). */
export type CertificateMember = {
  member_code: string;
  category: MemberCategory;
  name: string;
  parent_name: string;
  joined_on: string | null;
  court_level: CourtLevel | "";
  court_name: string;
  college: string;
};

/*
 * All positions are pixels on the template images in ./templates, which are A4
 * pages at 300 dpi. If a template is redesigned, measure these again.
 */
export const CERTIFICATE_SIZE = { width: 2480, height: 3507 };
export const PHOTO_BOX = { x: 1763, y: 1533, width: 357, height: 441, radius: 12 };
/** The templates have no place for the member's signature: it goes under the photo. */
export const SIGNATURE_BOX = { x: 1765, y: 1984, width: 355, height: 104 };

type Line = { x1: number; x2: number; y: number; center?: boolean };
type Field = "name" | "parent" | "id" | "joined" | "place";

/** The blank lines printed on each template. `place` is the court or college. */
export const LINES: Record<MemberCategory, Record<Field, Line>> = {
  advocate: {
    name: { x1: 641, x2: 1377, y: 1662 },
    parent: { x1: 450, x2: 1377, y: 1758 },
    id: { x1: 680, x2: 1422, y: 1883 },
    joined: { x1: 783, x2: 1422, y: 1976 },
    place: { x1: 884, x2: 1617, y: 2257, center: true },
  },
  student: {
    name: { x1: 415, x2: 1377, y: 1641 },
    parent: { x1: 450, x2: 1377, y: 1758 },
    id: { x1: 680, x2: 1422, y: 1883 },
    joined: { x1: 783, x2: 1422, y: 1976 },
    place: { x1: 749, x2: 2157, y: 2225, center: true },
  },
};

/** "High Court, Allahabad". A court name that already says "Court" is used as it is. */
function courtText({ court_level, court_name }: CertificateMember) {
  if (/court/i.test(court_name)) return court_name;
  return [court_level && courtLevels[court_level], court_name].filter(Boolean).join(", ");
}

const longDate = (iso: string | null) =>
  iso
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

export function certificateText(m: CertificateMember): Record<Field, string> {
  const advocate = m.category === "advocate";
  return {
    // The Advocate template already prints "Advocate" before the name.
    name: advocate ? m.name.replace(/^(advocate\b|adv\b\.?)\s*/i, "") : m.name,
    parent: m.parent_name,
    id: m.member_code,
    joined: longDate(m.joined_on),
    place: advocate ? courtText(m) : m.college,
  };
}

/** Details that must be on record before a certificate can be issued. */
export function missingDetails(m: CertificateMember) {
  const text = certificateText(m);
  return [
    !text.parent && "father's / mother's name",
    !text.joined && "date of membership",
    !text.place && (m.category === "advocate" ? "court" : "college name"),
  ].filter((v): v is string => Boolean(v));
}
