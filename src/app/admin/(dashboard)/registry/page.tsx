import type { Metadata } from "next";

import { getAdminSession } from "@/lib/content/admin";
import { fetchMemberProfiles } from "@/lib/content/queries";
import { RegistryManager } from "@/components/admin/registry-manager";

export const metadata: Metadata = { title: "Registered members" };

export default async function AdminRegistryPage() {
  const { supabase } = await getAdminSession();
  const { members, error } = await fetchMemberProfiles(supabase);
  return (
    <RegistryManager
      members={members}
      loadError={
        error
          ? /column .* does not exist/i.test(error)
            ? "Advocate and Student profiles aren't set up yet. Run supabase/member-profiles.sql in the Supabase SQL Editor."
            : error.includes("registered_members")
              ? "The member list isn't set up yet. Run supabase/team-and-registry.sql, then supabase/member-profiles.sql, in the Supabase SQL Editor."
              : error
          : undefined
      }
    />
  );
}
