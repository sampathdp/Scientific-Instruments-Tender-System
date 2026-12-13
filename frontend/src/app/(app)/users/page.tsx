"use client";

import { useQuery } from "@tanstack/react-query";
import { Pencil, Plus, ShieldCheck } from "lucide-react";
import { Fragment, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DataTable, type Column } from "@/components/data/data-table";
import { PageHeader } from "@/components/data/page-header";
import { RequirePermission } from "@/components/data/require-permission";
import { ActionDialog } from "@/components/forms/action-dialog";
import type { FieldDef } from "@/components/forms/entity-form";
import { bool, optText, reqText } from "@/components/forms/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/components/auth/auth-provider";
import { apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";
import { datetime } from "@/lib/format";
import { useInvalidate, useLookup } from "@/lib/hooks";
import { humanize } from "@/lib/utils";

interface UserRow { id: string; name: string; email: string; phone: string | null; designation: string | null; is_active: boolean; last_login_at: string | null; role: { id: number; slug: string; name: string } }
interface RoleRow { id: number; slug: string; name: string; description: string | null; users_count: number; permissions: string[] }
interface PermissionDef { id: number; name: string; module: string; description: string | null }

const passwordRule = z.string().min(8, "At least 8 characters.").regex(/[A-Za-z]/, "Include a letter.").regex(/\d/, "Include a number.");

function UserDialog({ user, trigger }: { user?: UserRow; trigger: React.ReactNode }) {
  const invalidate = useInvalidate();
  const { data: roles = [] } = useLookup("roles");
  const fields: FieldDef[] = [
    { name: "name", label: "Full name", required: true },
    { name: "email", label: "Email (login)", type: "email", required: true },
    { name: "role_id", label: "Role", type: "select", options: roles.map((r) => ({ value: String(r.value), label: r.label })), required: true },
    { name: "designation", label: "Designation" },
    { name: "phone", label: "Phone" },
    { name: "password", label: user ? "New password (leave blank to keep)" : "Initial password", type: "password", required: !user, help: "At least 8 characters with letters and numbers." },
    { name: "is_active", label: "Active", type: "checkbox" },
  ];
  const schema = z.object({
    name: reqText("Name"), email: z.string().trim().email("Enter a valid email address."), role_id: z.string().min(1, "Choose a role."),
    designation: optText(100), phone: optText(30), is_active: bool,
    password: user ? z.union([z.literal(""), passwordRule]).optional().nullable() : passwordRule,
  });
  return (
    <ActionDialog trigger={trigger} title={user ? `Edit ${user.name}` : "New user"} fields={fields} schema={schema} wide
      defaultValues={user ? { ...user, role_id: String(user.role.id), password: "" } : { is_active: true }}
      submitLabel={user ? "Save" : "Create user"}
      onSubmit={(v) => {
        const body = { ...v, role_id: Number(v.role_id), password: v.password || undefined };
        return (user ? apiPut(`/users/${user.id}`, body) : apiPost("/users", body)).then(() => invalidate("users"));
      }}
      successMessage={user ? "User updated." : "User created."} />
  );
}

function RoleMatrix() {
  const { can } = useAuth();
  const invalidate = useInvalidate();
  const { data } = useQuery({ queryKey: ["users", "roles"], queryFn: () => apiGet<{ data: { roles: RoleRow[]; permissions: Record<string, PermissionDef[]> } }>("/roles").then((r) => r.data) });
  const [draft, setDraft] = useState<Record<number, Set<string>>>({});
  const [saving, setSaving] = useState<number | null>(null);
  if (!data) return null;
  const editable = can("users.manage");
  const perms = (r: RoleRow) => draft[r.id] ?? new Set(r.permissions);
  const toggle = (r: RoleRow, p: string) => {
    const s = new Set(perms(r));
    if (s.has(p)) s.delete(p); else s.add(p);
    setDraft({ ...draft, [r.id]: s });
  };
  const save = async (r: RoleRow) => {
    setSaving(r.id);
    try {
      await apiPut(`/roles/${r.id}/permissions`, { permissions: [...perms(r)] });
      await invalidate("users");
      const next = { ...draft }; delete next[r.id]; setDraft(next);
      toast.success(`Permissions saved for ${r.name}.`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(null); }
  };
  return (
    <Card>
      <CardHeader><CardTitle>Role permissions</CardTitle><span className="text-xs text-slate-500">Enforced by the API on every request; the interface only hides what a role cannot use.</span></CardHeader>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Permission</th>
              {data.roles.map((r) => <th key={r.id} className="px-2 py-2 text-center font-medium">{r.name}<br /><span className="font-normal">{r.users_count} user{r.users_count === 1 ? "" : "s"}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {Object.entries(data.permissions).map(([module, list]) => (
              <Fragment key={module}>
                <tr className="bg-slate-50/60"><td colSpan={data.roles.length + 1} className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{humanize(module)}</td></tr>
                {list.map((p) => (
                  <tr key={p.name} className="border-t border-slate-100">
                    <td className="px-3 py-1.5"><p className="font-medium text-slate-700">{p.name}</p>{p.description && <p className="text-slate-500">{p.description}</p>}</td>
                    {data.roles.map((r) => (
                      <td key={r.id} className="px-2 py-1.5 text-center">
                        <Checkbox checked={perms(r).has(p.name)} disabled={!editable || r.slug === "super_admin"} onCheckedChange={() => toggle(r, p.name)} aria-label={`${r.name}: ${p.name}`} />
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {editable && Object.keys(draft).length > 0 && (
        <CardContent className="flex flex-wrap justify-end gap-2 border-t border-slate-100">
          {data.roles.filter((r) => draft[r.id]).map((r) => <Button key={r.id} size="sm" onClick={() => save(r)} loading={saving === r.id}><ShieldCheck /> Save {r.name}</Button>)}
          <Button size="sm" variant="ghost" onClick={() => setDraft({})}>Discard changes</Button>
        </CardContent>
      )}
    </Card>
  );
}

export default function UsersPage() {
  const { can } = useAuth();
  const manage = can("users.manage");
  const cols: Column<UserRow>[] = [
    { key: "name", header: "Name", sortKey: "name", cell: (r) => <div><p className="font-medium">{r.name}</p><p className="text-xs text-slate-500">{r.designation}</p></div> },
    { key: "email", header: "Email", sortKey: "email", cell: (r) => r.email },
    { key: "role", header: "Role", cell: (r) => <Badge tone="blue">{r.role.name}</Badge> },
    { key: "status", header: "Status", cell: (r) => (r.is_active ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Inactive</Badge>) },
    { key: "last_login", header: "Last sign-in", sortKey: "last_login_at", cell: (r) => (r.last_login_at ? datetime(r.last_login_at) : "Never") },
    ...(manage ? [{ key: "edit", header: "", cell: (r: UserRow) => <UserDialog user={r} trigger={<Button size="sm" variant="ghost" aria-label={`Edit ${r.name}`}><Pencil /></Button>} /> }] : []),
  ];
  return (
    <RequirePermission permission="users.view">
      <PageHeader title="Users & roles" description="Demo user accounts, their roles and the permissions each role grants."
        actions={manage && <UserDialog trigger={<Button><Plus /> New user</Button>} />} />
      <Tabs defaultValue="users">
        <TabsList><TabsTrigger value="users">Users</TabsTrigger><TabsTrigger value="roles">Roles & permissions</TabsTrigger></TabsList>
        <TabsContent value="users">
          <DataTable<UserRow> endpoint="/users" queryKey="users" columns={cols} searchPlaceholder="Name, email or designation…"
            filters={[{ key: "role_id", label: "Role", kind: "lookup", lookup: "roles" }, { key: "is_active", label: "Status", kind: "options", options: [{ value: "1", label: "Active" }, { value: "0", label: "Inactive" }] }]} />
        </TabsContent>
        <TabsContent value="roles"><RoleMatrix /></TabsContent>
      </Tabs>
    </RequirePermission>
  );
}
