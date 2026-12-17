import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pharmacies, pharmacyMembers } from "@/db/schema";
import { UsersClient } from "@/components/admin/users-client";

export default async function AdminUsersPage() {
  const [users, allPharmacies] = await Promise.all([
    db
      .select({
        id: pharmacyMembers.id,
        userId: pharmacyMembers.userId,
        fullName: pharmacyMembers.fullName,
        email: pharmacyMembers.email,
        role: pharmacyMembers.role,
        isActive: pharmacyMembers.isActive,
        createdAt: pharmacyMembers.createdAt,
        pharmacyId: pharmacyMembers.pharmacyId,
        pharmacyName: pharmacies.name,
      })
      .from(pharmacyMembers)
      .innerJoin(pharmacies, eq(pharmacyMembers.pharmacyId, pharmacies.id))
      .orderBy(desc(pharmacyMembers.createdAt)),
    db
      .select({ id: pharmacies.id, name: pharmacies.name })
      .from(pharmacies)
      .orderBy(asc(pharmacies.name)),
  ]);

  return (
    <UsersClient
      initialUsers={users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
      }))}
      pharmacies={allPharmacies}
    />
  );
}
