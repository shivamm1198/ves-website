"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

import { memberCategories, memberIdPrefix } from "@/lib/content/schema";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { missingDetails, type CertificateMember } from "./layout";

export type IssueResult =
  { ok: true; member: CertificateMember; template: string } | { ok: false; error: string };

// Kept out of /public so the blank, signed certificates can't be downloaded.
const TEMPLATES = { advocate: "advocate.jpg", student: "student.jpg" };

const schema = z
  .object({
    category: z.enum(memberCategories, "Choose Advocate or Student"),
    member_code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^VES\/(ADV|STU)\/\d{4,}\/\d{4}$/, "Enter your VES ID like VES/ADV/0001/2026"),
    date_of_birth: z.iso.date("Enter your date of birth"),
  })
  .refine((v) => v.member_code.startsWith(`${memberIdPrefix[v.category]}/`), {
    message: "That VES ID doesn't match the member type you chose.",
  });

const fail = (error: string): IssueResult => ({ ok: false, error });

/** Checks a member's VES ID and date of birth and hands back what their certificate needs. */
export async function issueCertificate(input: unknown): Promise<IssueResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  if (!isSupabaseConfigured) return fail("Certificates aren't available on this preview site.");

  const { category, member_code, date_of_birth } = parsed.data;
  // The database counts wrong attempts and locks the ID, see certificates.sql.
  const { data, error } = await createPublicClient().rpc("member_certificate", {
    p_category: category,
    p_member_code: member_code,
    p_dob: date_of_birth,
  });
  if (error) {
    console.error("[certificate] Lookup failed (is certificates.sql run?):", error.message);
    return fail("Certificates aren't available right now. Please try again later.");
  }

  const result = data as { status: "ok" | "invalid" | "locked"; member?: CertificateMember };
  if (result.status === "locked") {
    return fail("Too many wrong attempts for this ID. Please try again in an hour.");
  }
  if (result.status !== "ok" || !result.member) {
    return fail(
      "Those details don't match our records. Check your VES ID and date of birth, or contact the VES office.",
    );
  }

  const missing = missingDetails(result.member);
  if (missing.length) {
    return fail(
      `Your record is missing your ${missing.join(" and ")}. Please ask the VES office to add it.`,
    );
  }

  const image = await readFile(
    path.join(process.cwd(), "src/lib/certificate/templates", TEMPLATES[category]),
  );
  return {
    ok: true,
    member: result.member,
    template: `data:image/jpeg;base64,${image.toString("base64")}`,
  };
}
