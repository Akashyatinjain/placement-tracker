'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { JobListStatus } from '@/features/jobs/job-list-status';
import { offerQuery, requestJobData } from '@/features/jobs/job-queries';
import { toLocalDateTimeInput } from '@/features/jobs/local-date-time';
import { formatCurrency, formatDateTime } from '@placepilot/backend/utils/format';

const emptyOffer = {
  companyName: '',
  role: '',
  annualCtc: '',
  fixedSalary: '',
  variableSalary: '0',
  joiningBonus: '0',
  stockOptionsValue: '0',
  currency: 'INR',
  location: '',
  offerExpiryDate: '',
  noticePeriodDays: '',
  bondDetails: '',
};

export default function OffersPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyOffer);
  const offersQuery = useQuery(offerQuery());
  const offerMutation = useMutation({
    mutationFn: ({ path = '/api/v1/offers', method, body }) => requestJobData(path, { method, body }),
    onSuccess: async (_, { closeEditor, method }) => {
      if (closeEditor) {
        setModalOpen(false);
        setForm(emptyOffer);
        setEditing(null);
        toast.success(method === 'POST' ? 'Offer recorded' : 'Offer updated');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: offerQuery().queryKey }),
        invalidateDashboard(queryClient, 'summary'),
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
      ]);
    },
    onError: (error) => toast.error(error.message),
  });

  function openEditor(offer = null) {
    setEditing(offer ? { id: offer.id, offerExpiryDate: toLocalDateTimeInput(offer.offerExpiryDate) } : null);
    setForm(offer ? {
      companyName: offer.companyName,
      role: offer.role,
      annualCtc: String(offer.annualCtc),
      fixedSalary: String(offer.fixedSalary),
      variableSalary: String(offer.variableSalary),
      joiningBonus: String(offer.joiningBonus),
      stockOptionsValue: String(offer.stockOptionsValue),
      currency: offer.currency,
      location: offer.location ?? '',
      offerExpiryDate: toLocalDateTimeInput(offer.offerExpiryDate),
      noticePeriodDays: String(offer.noticePeriodDays ?? ''),
      bondDetails: offer.bondDetails ?? '',
    } : emptyOffer);
    setModalOpen(true);
  }

  function saveOffer(e) {
    e.preventDefault();
    offerMutation.mutate({
      method: editing ? 'PATCH' : 'POST',
      closeEditor: true,
      body: {
        ...(editing ? { id: editing.id } : {}),
        companyName: form.companyName,
        role: form.role,
        annualCtc: Number(form.annualCtc),
        fixedSalary: Number(form.fixedSalary),
        variableSalary: Number(form.variableSalary || 0),
        joiningBonus: Number(form.joiningBonus || 0),
        stockOptionsValue: Number(form.stockOptionsValue || 0),
        currency: form.currency,
        location: form.location || null,
        ...(form.offerExpiryDate !== editing?.offerExpiryDate ? {
          offerExpiryDate: form.offerExpiryDate ? new Date(form.offerExpiryDate).toISOString() : null,
        } : {}),
        noticePeriodDays: form.noticePeriodDays ? Number(form.noticePeriodDays) : null,
        bondDetails: form.bondDetails || null,
      },
    });
  }

  const offers = offersQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offer Management & Comparison"
        description="Compare guaranteed fixed compensation separately from variable pay, bonuses, and equity."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Offers' }]}
        actions={
          <Button size="sm" onClick={() => openEditor()}>
            <Plus className="h-4 w-4" /> Record Offer
          </Button>
        }
      />

      {offersQuery.isPending || (offersQuery.isError && !offersQuery.data) ? (
        <JobListStatus query={offersQuery} label="offers" />
      ) : offers.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No job offers recorded yet"
          description="Record offer terms to compare fixed vs variable CTC side by side and track acceptance deadlines."
          action={<Button size="sm" onClick={() => openEditor()}>Add Offer</Button>}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Side-by-Side Compensation Comparison</CardTitle>
            <CardDescription>Guaranteed fixed pay is isolated from variable/bonus/ESOP components</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company & Role</TableHead>
                  <TableHead>Guaranteed Fixed</TableHead>
                  <TableHead>Variable + Bonus</TableHead>
                  <TableHead>Equity / ESOP</TableHead>
                  <TableHead>Total CTC</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead>Decision</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <p className="font-semibold">{o.companyName}</p>
                      <p className="text-xs text-slate-500">{o.role}{o.location ? ` · ${o.location}` : ''}</p>
                    </TableCell>
                    <TableCell className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(o.fixedSalary, o.currency)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {formatCurrency(Number(o.variableSalary) + Number(o.joiningBonus), o.currency)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {formatCurrency(o.stockOptionsValue, o.currency)}
                    </TableCell>
                    <TableCell className="font-mono font-bold">
                      {formatCurrency(o.annualCtc, o.currency)}
                    </TableCell>
                    <TableCell className="text-xs">{o.offerExpiryDate ? formatDateTime(o.offerExpiryDate) : '—'}</TableCell>
                    <TableCell>
                      <Select value={o.decisionStatus} disabled={offerMutation.isPending} onValueChange={(decisionStatus) => offerMutation.mutate({ method: 'PATCH', body: { id: o.id, decisionStatus } })}>
                        <SelectTrigger aria-label={`Decision for ${o.companyName}`} className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PENDING">Pending</SelectItem>
                          <SelectItem value="ACCEPTED">Accepted</SelectItem>
                          <SelectItem value="DECLINED">Declined</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button aria-label={`Edit offer from ${o.companyName}`} variant="ghost" size="icon-sm" disabled={offerMutation.isPending} onClick={() => openEditor(o)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button aria-label={`Remove offer from ${o.companyName}`} variant="ghost" size="icon-sm" disabled={offerMutation.isPending} onClick={() => offerMutation.mutate({ path: `/api/v1/offers?id=${encodeURIComponent(o.id)}`, method: 'DELETE' })}>
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Job Offer' : 'Record Private Job Offer'}</DialogTitle>
            <DialogDescription>Use the same currency for all amounts in this offer.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveOffer} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="offer-company">Company *</Label><Input id="offer-company" required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-role">Role *</Label><Input id="offer-role" required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-fixed">Guaranteed Fixed Salary *</Label><Input id="offer-fixed" required type="number" min="0" step="0.01" value={form.fixedSalary} onChange={(e) => setForm({ ...form, fixedSalary: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-ctc">Annual CTC *</Label><Input id="offer-ctc" required type="number" min="0" step="0.01" value={form.annualCtc} onChange={(e) => setForm({ ...form, annualCtc: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-variable">Variable Salary</Label><Input id="offer-variable" type="number" min="0" step="0.01" value={form.variableSalary} onChange={(e) => setForm({ ...form, variableSalary: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-bonus">Joining Bonus</Label><Input id="offer-bonus" type="number" min="0" step="0.01" value={form.joiningBonus} onChange={(e) => setForm({ ...form, joiningBonus: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-equity">Equity / ESOP</Label><Input id="offer-equity" type="number" min="0" step="0.01" value={form.stockOptionsValue} onChange={(e) => setForm({ ...form, stockOptionsValue: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-currency">Currency</Label><Input id="offer-currency" required pattern="[A-Z]{3}" maxLength={3} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-location">Location</Label><Input id="offer-location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-expiry">Acceptance Deadline</Label><Input id="offer-expiry" type="datetime-local" value={form.offerExpiryDate} onChange={(e) => setForm({ ...form, offerExpiryDate: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-notice">Notice Period (days)</Label><Input id="offer-notice" type="number" min="0" value={form.noticePeriodDays} onChange={(e) => setForm({ ...form, noticePeriodDays: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="offer-bond">Bond Terms</Label><Input id="offer-bond" value={form.bondDetails} onChange={(e) => setForm({ ...form, bondDetails: e.target.value })} /></div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={offerMutation.isPending}>{offerMutation.isPending ? 'Saving…' : editing ? 'Save Changes' : 'Save Offer'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
