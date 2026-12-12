'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useDispatch, useSelector } from 'react-redux';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { toast } from 'sonner';
import {
  Archive,
  Building2,
  Calendar as CalendarIcon,
  Download,
  ExternalLink,
  Kanban,
  List,
  Plus,
  Search,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { EmptyState } from '@/components/shared/empty-state';
import { JobListStatus } from '@/features/jobs/job-list-status';
import { applicationQuery } from '@/features/applications/application-query';
import { requestJobData, useDebouncedJobSearch } from '@/features/jobs/job-queries';
import { parseApplicationsCsv } from '@/features/applications/application-csv';
import { setApplicationView } from '@/stores/workspace-store';
import { APPLICATION_STATUSES, APPLICATION_STATUS_META } from '@placepilot/backend/constants';
import { formatCurrency, formatDateTime } from '@placepilot/backend/utils/format';

const KANBAN_COLUMNS = [
  'SAVED',
  'PLANNING_TO_APPLY',
  'APPLIED',
  'SHORTLISTED',
  'ONLINE_ASSESSMENT',
  'TECHNICAL_INTERVIEW',
  'HR_INTERVIEW',
  'OFFER_RECEIVED',
  'REJECTED',
];

function KanbanCard({ app }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: app.id,
    data: { app },
  });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={`cursor-grab rounded-lg border border-slate-200 bg-white p-3 shadow-2xs transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 ${
        isDragging ? 'opacity-70 ring-2 ring-indigo-500' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/applications/${app.id}`}
          prefetch={false}
          onClick={(e) => e.stopPropagation()}
          className="text-sm font-semibold hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          {app.companyName}
        </Link>
        <Badge variant="outline" className="text-[10px]">{app.priority}</Badge>
      </div>
      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{app.jobTitle}</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
        <span>{app.location || app.workMode}</span>
        {app.salaryAmount ? (
          <span className="font-mono font-medium">{formatCurrency(app.salaryAmount, app.salaryCurrency)}</span>
        ) : null}
      </div>
    </div>
  );
}

function KanbanColumn({ status, apps }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = APPLICATION_STATUS_META[status];

  return (
    <div
      ref={setNodeRef}
      data-kanban-column={status}
      className={`flex w-72 shrink-0 flex-col rounded-xl border p-3 transition-colors ${
        isOver
          ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-700 dark:bg-indigo-950/30'
          : 'border-slate-200 bg-slate-100/60 dark:border-slate-800 dark:bg-slate-900/50'
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          {meta?.label || status}
        </span>
        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {apps.length}
        </span>
      </div>
      <div className="flex min-h-[120px] flex-1 flex-col gap-2.5">
        {apps.map((app) => (
          <KanbanCard key={app.id} app={app} />
        ))}
      </div>
    </div>
  );
}

export function ApplicationsWorkspace({ newApplication = false }) {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const view = useSelector((state) => state.workspace.applicationView);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [createOpen, setCreateOpen] = useState(newApplication);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [saving, setSaving] = useState(false);

  const [newApp, setNewApp] = useState({
    companyName: '',
    jobTitle: '',
    jobSource: 'LinkedIn',
    applicationUrl: '',
    employmentType: 'FULL_TIME',
    category: 'OFF_CAMPUS',
    location: '',
    workMode: 'HYBRID',
    salaryAmount: '',
    salaryCurrency: 'INR',
    requiredSkillsText: '',
    deadline: '',
    status: 'APPLIED',
    priority: 'MEDIUM',
    recruiterName: '',
    recruiterEmail: '',
    notesSummary: '',
    tagsText: '',
  });

  const appsQuery = useQuery(applicationQuery({
    search: useDebouncedJobSearch(search),
    status: statusFilter,
    category: categoryFilter,
    archived: showArchived,
    page,
  }));

  const apps = useMemo(() => appsQuery.data?.data || [], [appsQuery.data]);
  const pagination = appsQuery.data?.meta;

  function changePage(nextPage) {
    setPage(nextPage);
    setSelectedIds([]);
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        companyName: newApp.companyName,
        jobTitle: newApp.jobTitle,
        jobSource: newApp.jobSource,
        applicationUrl: newApp.applicationUrl || null,
        employmentType: newApp.employmentType,
        category: newApp.category,
        location: newApp.location || null,
        workMode: newApp.workMode,
        salaryAmount: newApp.salaryAmount ? Number(newApp.salaryAmount) : null,
        salaryCurrency: newApp.salaryCurrency,
        requiredSkills: newApp.requiredSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
        deadline: newApp.deadline ? new Date(newApp.deadline).toISOString() : null,
        status: newApp.status,
        priority: newApp.priority,
        recruiterName: newApp.recruiterName || null,
        recruiterEmail: newApp.recruiterEmail || null,
        notesSummary: newApp.notesSummary || null,
        tags: newApp.tagsText.split(',').map((s) => s.trim()).filter(Boolean),
      };
      await requestJobData('/api/v1/applications', { method: 'POST', body: payload });
      toast.success('Application added');
      setCreateOpen(false);
      setNewApp((p) => ({ ...p, companyName: '', jobTitle: '', applicationUrl: '', notesSummary: '' }));
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusTransition(appId, nextStatus) {
    try {
      await requestJobData(`/api/v1/applications/${appId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      toast.success(`Moved to ${APPLICATION_STATUS_META[nextStatus]?.label || nextStatus}`);
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['application-detail'] });
      invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts');
    } catch (error) {
      toast.error(error.message);
    }
  }

  function onDragEnd(event) {
    const { active, over } = event;
    if (!over) return;
    const appId = active.id;
    const nextStatus = over.id;
    const currentApp = apps.find((a) => a.id === appId);
    if (!currentApp || currentApp.status === nextStatus) return;
    handleStatusTransition(appId, nextStatus);
  }

  async function handleBulkAction(action, status = undefined) {
    const ids = apps.filter(({ id }) => selectedIds.includes(id)).map(({ id }) => id);
    if (!ids.length || saving) return;
    setSaving(true);
    try {
      await requestJobData('/api/v1/applications', { method: 'PATCH', body: { ids, action, status } });
      toast.success(`Updated ${ids.length} application(s)`);
      setSelectedIds([]);
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['application-detail'] });
      invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCsvImport(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const rows = parseApplicationsCsv(csvText);
      if (!rows.length || rows.length > 100) throw new Error('Enter 1 to 100 applications per import.');
      const result = await requestJobData('/api/v1/applications/import', { method: 'POST', body: { rows } });
      toast.success(`Imported ${result.importedCount} applications`);
      setImportOpen(false);
      setCsvText('');
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      invalidateDashboard(queryClient, 'summary', 'insights', 'pipeline', 'charts');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  const companyGroups = useMemo(() => {
    const map = new Map();
    for (const a of apps) {
      const list = map.get(a.companyName) || [];
      list.push(a);
      map.set(a.companyName, list);
    }
    return Array.from(map.entries());
  }, [apps]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Job Application Tracker"
        description="Track every stage from Saved to Offer across Kanban, Table, List, Calendar, and Company views."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Applications' }]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href="/api/v1/applications/export" download>
                <Download className="h-4 w-4" /> Export CSV
              </a>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Add Application
            </Button>
          </>
        }
      />

      {/* Filter & View Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); changePage(1); }}
              maxLength={200}
              placeholder="Search company, role, location..."
              className="pl-8"
            />
          </div>

          <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value); changePage(1); }}>
            <SelectTrigger className="w-44"><SelectValue placeholder="All Statuses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              {APPLICATION_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>{APPLICATION_STATUS_META[st]?.label || st}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={categoryFilter} onValueChange={(value) => { setCategoryFilter(value); changePage(1); }}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Types</SelectItem>
              <SelectItem value="ON_CAMPUS">On-Campus</SelectItem>
              <SelectItem value="OFF_CAMPUS">Off-Campus</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant={showArchived ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => { setShowArchived((v) => !v); changePage(1); }}
          >
            <Archive className="h-4 w-4" />
            {showArchived ? 'Showing Archived' : 'Active Only'}
          </Button>
        </div>

        <Tabs value={view} onValueChange={(nextView) => dispatch(setApplicationView(nextView))}>
          <TabsList className="h-auto max-w-full flex-wrap">
            <TabsTrigger value="kanban"><Kanban className="mr-1 h-3.5 w-3.5" /> Kanban</TabsTrigger>
            <TabsTrigger value="table"><Table2 className="mr-1 h-3.5 w-3.5" /> Table</TabsTrigger>
            <TabsTrigger value="list"><List className="mr-1 h-3.5 w-3.5" /> List</TabsTrigger>
            <TabsTrigger value="calendar"><CalendarIcon className="mr-1 h-3.5 w-3.5" /> Calendar</TabsTrigger>
            <TabsTrigger value="company"><Building2 className="mr-1 h-3.5 w-3.5" /> Company</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs dark:border-indigo-900 dark:bg-indigo-950/40">
          <span className="font-semibold">{selectedIds.length} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => handleBulkAction('CHANGE_STATUS', 'SHORTLISTED')}>
              Mark Shortlisted
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleBulkAction(showArchived ? 'UNARCHIVE' : 'ARCHIVE')}>
              {showArchived ? 'Unarchive' : 'Archive'}
            </Button>
            <Button size="sm" variant="destructive" onClick={() => handleBulkAction('DELETE')}>
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        </div>
      ) : null}

      {/* Content Views */}
      {appsQuery.isPending || (appsQuery.isError && !appsQuery.data) ? (
        <JobListStatus query={appsQuery} label="applications" />
      ) : apps.length === 0 ? (
        <EmptyState
          title="No applications match your filters"
          description="Add a new job application or import existing roles via CSV."
          action={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add Application</Button>}
        />
      ) : view === 'kanban' ? (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4">
            {KANBAN_COLUMNS.map((status) => (
              <KanbanColumn
                key={status}
                status={status}
                apps={apps.filter((a) => a.status === status)}
              />
            ))}
          </div>
        </DndContext>
      ) : view === 'table' ? (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <Checkbox
                    checked={selectedIds.length === apps.length && apps.length > 0}
                    onCheckedChange={(checked) => setSelectedIds(checked ? apps.map((a) => a.id) : [])}
                  />
                </TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>CTC / Salary</TableHead>
                <TableHead>Deadline</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apps.map((app) => (
                <TableRow key={app.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.includes(app.id)}
                      onCheckedChange={(checked) =>
                        setSelectedIds((prev) =>
                          checked ? [...prev, app.id] : prev.filter((id) => id !== app.id)
                        )
                      }
                    />
                  </TableCell>
                  <TableCell className="font-semibold">
                    <Link href={`/applications/${app.id}`} prefetch={false} className="hover:text-indigo-600">{app.companyName}</Link>
                  </TableCell>
                  <TableCell>{app.jobTitle}</TableCell>
                  <TableCell>
                    <Select value={app.status} onValueChange={(v) => handleStatusTransition(app.id, v)}>
                      <SelectTrigger className="h-7 w-40 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {APPLICATION_STATUSES.map((st) => (
                          <SelectItem key={st} value={st}>{APPLICATION_STATUS_META[st]?.label || st}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-xs text-slate-500">{app.location || app.workMode}</TableCell>
                  <TableCell className="font-mono text-xs">{app.salaryAmount ? formatCurrency(app.salaryAmount, app.salaryCurrency) : '—'}</TableCell>
                  <TableCell className="text-xs">{app.deadline ? formatDateTime(app.deadline) : '—'}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/applications/${app.id}`} prefetch={false}>Details <ExternalLink className="h-3.5 w-3.5" /></Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : view === 'list' ? (
        <div className="space-y-2.5">
          {apps.map((app) => (
            <Card key={app.id}>
              <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <Link href={`/applications/${app.id}`} prefetch={false} className="text-base font-semibold hover:text-indigo-600">
                      {app.companyName} — {app.jobTitle}
                    </Link>
                    <StatusBadge status={app.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {app.category.replace('_', '-')} • {app.workMode} • Source: {app.jobSource}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/applications/${app.id}`} prefetch={false}>Open Timeline</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : view === 'calendar' ? (
        <Card>
          <CardHeader><CardTitle>Application Deadlines & Submission Dates</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {apps
              .slice()
              .sort((a, b) => new Date(a.deadline || a.createdAt) - new Date(b.deadline || b.createdAt))
              .map((app) => (
                <div key={app.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <div>
                    <p className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                      {app.deadline ? `Deadline: ${formatDateTime(app.deadline)}` : `Tracked: ${formatDateTime(app.createdAt)}`}
                    </p>
                    <Link href={`/applications/${app.id}`} prefetch={false} className="text-sm font-semibold hover:underline">
                      {app.companyName} — {app.jobTitle}
                    </Link>
                  </div>
                  <StatusBadge status={app.status} />
                </div>
              ))}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {companyGroups.map(([company, companyApps]) => (
            <Card key={company}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>{company}</span>
                  <Badge variant="secondary">{companyApps.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {companyApps.map((app) => (
                  <Link
                    key={app.id}
                    href={`/applications/${app.id}`}
                    prefetch={false}
                    className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                  >
                    <span className="font-medium">{app.jobTitle}</span>
                    <StatusBadge status={app.status} />
                  </Link>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {pagination && (page > 1 || pagination.totalPages > 1) ? (
        <div className="flex items-center justify-end gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => changePage(page - 1)}>Previous</Button>
          <span>{pagination.total} applications · Page {Math.min(page, pagination.totalPages)} of {pagination.totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= pagination.totalPages} onClick={() => changePage(page + 1)}>Next</Button>
        </div>
      ) : null}

      {/* Create Application Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Job Application</DialogTitle>
            <DialogDescription>Store role, source, compensation, skills, and recruiter details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="grid gap-3.5 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="co">Company Name *</Label>
              <Input id="co" required value={newApp.companyName} onChange={(e) => setNewApp({ ...newApp, companyName: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="role">Job Title *</Label>
              <Input id="role" required value={newApp.jobTitle} onChange={(e) => setNewApp({ ...newApp, jobTitle: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="status">Status</Label>
              <Select value={newApp.status} onValueChange={(v) => setNewApp({ ...newApp, status: v })}>
                <SelectTrigger id="status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {APPLICATION_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>{APPLICATION_STATUS_META[st]?.label || st}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="priority">Priority</Label>
              <Select value={newApp.priority} onValueChange={(v) => setNewApp({ ...newApp, priority: v })}>
                <SelectTrigger id="priority"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="src">Job Source</Label>
              <Input id="src" value={newApp.jobSource} onChange={(e) => setNewApp({ ...newApp, jobSource: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="url">Application URL</Label>
              <Input id="url" type="url" placeholder="https://..." value={newApp.applicationUrl} onChange={(e) => setNewApp({ ...newApp, applicationUrl: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="loc">Location</Label>
              <Input id="loc" placeholder="Bengaluru / Remote" value={newApp.location} onChange={(e) => setNewApp({ ...newApp, location: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ctc">Expected / Listed CTC ({newApp.salaryCurrency})</Label>
              <Input id="ctc" type="number" value={newApp.salaryAmount} onChange={(e) => setNewApp({ ...newApp, salaryAmount: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="skills">Required Skills (comma-separated)</Label>
              <Input id="skills" placeholder="React, Node.js, PostgreSQL" value={newApp.requiredSkillsText} onChange={(e) => setNewApp({ ...newApp, requiredSkillsText: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="notes">Notes</Label>
              <Textarea id="notes" rows={3} value={newApp.notesSummary} onChange={(e) => setNewApp({ ...newApp, notesSummary: e.target.value })} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Application'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* CSV Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import Applications from CSV</DialogTitle>
            <DialogDescription>Paste CSV lines formatted as: Company,Role,Status,Location,Source</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCsvImport} className="space-y-3">
            <Textarea
              rows={6}
              placeholder={'Stripe,Backend Engineer,APPLIED,Bengaluru,LinkedIn\nGoogle,SWE New Grad,SAVED,Hyderabad,Careers'}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
              <Button type="submit">Import Rows</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
