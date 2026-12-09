'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Activity, Building2, ShieldAlert, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { formatDateTime } from '@placepilot/backend/utils/format';

export default function AdminConsolePage() {
  const queryClient = useQueryClient();
  const [instForm, setInstForm] = useState({ name: '', code: '', domain: '', city: '' });

  const adminQuery = useQuery({
    queryKey: ['admin-console'],
    queryFn: async () => {
      const res = await fetch('/api/v1/admin');
      if (!res.ok) throw new Error('Forbidden or failed');
      return (await res.json()).data;
    },
  });

  async function updateUserRole(userId, role) {
    const res = await fetch('/api/v1/admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'UPDATE_USER', userId, role }),
    });
    if (res.ok) {
      toast.success('User role updated');
      queryClient.invalidateQueries({ queryKey: ['admin-console'] });
    }
  }

  async function toggleSuspension(userId, isSuspended) {
    const res = await fetch('/api/v1/admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'UPDATE_USER', userId, isSuspended }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || 'Action failed');
      return;
    }
    toast.success(isSuspended ? 'Account suspended' : 'Account reactivated');
    queryClient.invalidateQueries({ queryKey: ['admin-console'] });
  }

  async function updateMembership(membershipId, isAuthorized) {
    const response = await fetch('/api/v1/admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'UPDATE_STUDENT_MEMBERSHIP', membershipId, isAuthorized }),
    });
    if (!response.ok) {
      const body = await response.json();
      toast.error(body?.error?.message || 'Unable to update campus access');
      return;
    }
    toast.success(isAuthorized ? 'Campus access approved' : 'Campus access revoked');
    queryClient.invalidateQueries({ queryKey: ['admin-console'] });
  }

  async function createInstitution(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/admin', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CREATE_INSTITUTION', ...instForm }),
    });
    if (res.ok) {
      toast.success('Verified institution created');
      setInstForm({ name: '', code: '', domain: '', city: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-console'] });
    }
  }

  const data = adminQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Administration Console"
        description="Manage platform users, verified institutions, provider health, and immutable audit logs."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Admin' }]}
      />

      {data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Total Users</p><p className="mt-1 font-mono text-2xl font-bold">{data.stats.totalUsers}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Institutions</p><p className="mt-1 font-mono text-2xl font-bold">{data.stats.totalInstitutions}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Opportunities</p><p className="mt-1 font-mono text-2xl font-bold">{data.stats.totalOpportunities}</p></CardContent></Card>
            <Card><CardContent className="p-4"><p className="text-xs text-slate-500">Redis / S3 / Resend</p><p className="mt-1 text-xs font-medium">{data.capabilities.redis ? 'Redis ON' : 'Redis Memory'} • {data.capabilities.s3 ? 'S3 ON' : 'Local Private'}</p></CardContent></Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-4 w-4 text-indigo-600" /> User & Role Management</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>2FA</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Campus Access</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="font-semibold">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </TableCell>
                      <TableCell>
                        <Select value={u.role} onValueChange={(r) => updateUserRole(u.id, r)}>
                          <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="STUDENT">STUDENT</SelectItem>
                            <SelectItem value="COORDINATOR">COORDINATOR</SelectItem>
                            <SelectItem value="ADMIN">ADMIN</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell><Badge variant={u.twoFactorEnabled ? 'success' : 'secondary'}>{u.twoFactorEnabled ? 'On' : 'Off'}</Badge></TableCell>
                      <TableCell><Badge variant={u.isSuspended ? 'destructive' : 'outline'}>{u.isSuspended ? 'Suspended' : 'Active'}</Badge></TableCell>
                      <TableCell>
                        {u.institutionMemberships.filter((membership) => membership.role === 'STUDENT').map((membership) => (
                          <div key={membership.id} className="flex items-center gap-2 py-1">
                            <span>{membership.institution.code}</span>
                            <Button variant="outline" size="sm" onClick={() => updateMembership(membership.id, !membership.isAuthorized)}>
                              {membership.isAuthorized ? 'Revoke' : 'Approve'}
                            </Button>
                          </div>
                        ))}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => toggleSuspension(u.id, !u.isSuspended)}>
                          {u.isSuspended ? 'Reactivate' : 'Suspend'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="h-4 w-4 text-indigo-600" /> Add Verified Institution</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={createInstitution} className="grid gap-3 sm:grid-cols-5">
                <Input required placeholder="Institution Name" value={instForm.name} onChange={(e) => setInstForm({ ...instForm, name: e.target.value })} className="sm:col-span-2" />
                <Input required placeholder="Code (e.g. IITB)" value={instForm.code} onChange={(e) => setInstForm({ ...instForm, code: e.target.value })} />
                <Input aria-label="Verified email domain" placeholder="Verified email domain" value={instForm.domain} onChange={(e) => setInstForm({ ...instForm, domain: e.target.value })} />
                <Input placeholder="City" value={instForm.city} onChange={(e) => setInstForm({ ...instForm, city: e.target.value })} />
                <Button type="submit">Create</Button>
              </form>
              <div className="grid gap-2 sm:grid-cols-3">
                {data.institutions.map((inst) => (
                  <div key={inst.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                    <p className="font-semibold">{inst.name}</p>
                    <p className="text-slate-500">Code: {inst.code} • {inst._count.memberships} members • {inst._count.drives} drives</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-4 w-4 text-indigo-600" /> Audit Logs</CardTitle><CardDescription>Administrative actions & system events</CardDescription></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.auditLogs.length === 0 ? (
                <p className="text-slate-500">No audit entries logged yet.</p>
              ) : (
                data.auditLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between border-b border-slate-100 py-2 last:border-0 dark:border-slate-800">
                    <div>
                      <Badge variant="outline">{log.action}</Badge>
                      <span className="ml-2 text-slate-600 dark:text-slate-300">{log.entityType} ({log.entityId || '—'})</span>
                    </div>
                    <span className="font-mono text-slate-400">{formatDateTime(log.createdAt)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="flex items-center gap-2 text-sm text-slate-500"><ShieldAlert className="h-4 w-4" /> Loading admin console...</div>
      )}
    </div>
  );
}
