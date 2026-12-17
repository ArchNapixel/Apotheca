import { apiServer } from "@/lib/api-server";
import {
  AdminUserRow,
  PharmacyOption,
  UsersClient,
} from "@/components/admin/users-client";

export default async function AdminUsersPage() {
  const { data } = await apiServer<{
    users: AdminUserRow[];
    pharmacies: PharmacyOption[];
  }>("/api/admin/users");

  return (
    <UsersClient
      initialUsers={data?.users ?? []}
      pharmacies={data?.pharmacies ?? []}
    />
  );
}
