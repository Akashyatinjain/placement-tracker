'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { formatCurrency, formatDateTime } from '@placepilot/backend/utils/format';

export default function OffersPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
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
    noticePeriodDays: '60',
    bondDetails: '',
  });

  const offersQuery = useQuery({
    queryKey: ['offers'],
    queryFn: async () => {
      const res = await fetch('/api/v1/offers');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data || [];
    },
  });

  async function saveOffer(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/offers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: form.companyName,
        role: form.role,
        annualCtc: Number(form.annualCtc),
        fixedSalary: Number(form.fixedSalary),
        variableSalary: Number(form.variableSalary || 0),
        joiningBonus: Number(form.joiningBonus || 0),
        stockOptionsValue: Number(form.stockOptionsValue || 0),
        currency: form.currency,
        location: form.location || null,
        offerExpiryDate: form.offerExpiryDate ? new Date(form.offerExpiryDate).toISOString() : null,
        noticePeriodDays: form.noticePeriodDays ? Number(form.noticePeriodDays) : null,
        bondDetails: form.bondDetails || null,
      }),
    });
    if (res.ok) {
      toast.success('Offer recorded securely');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['offers'] });
    }
  }

  async function updateDecision(id, decisionStatus) {
    await fetch('/api/v1/offers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, decisionStatus }),
    });
    queryClient.invalidateQueries({ queryKey: ['offers'] });
  }

  async function deleteOffer(id) {
    await fetch(`/api/v1/offers?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['offers'] });
  }

  const offers = offersQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offer Management & Comparison"
        description="Compare guaranteed fixed compensation separately from variable pay, bonuses, and equity."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Offers' }]}
        actions={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Record Offer
          </Button>
        }
      />

      {offers.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No job offers recorded yet"
          description="Record offer terms to compare fixed vs variable CTC side by side and track acceptance deadlines."
          action={<Button size="sm" onClick={() => setModalOpen(true)}>Add Offer</Button>}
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
                  <TableHead className="text-right">Remove</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {offers.map((o) => (
                  <TableRow key={o.id}>
                    <TableCell>
                      <p className="font-semibold">{o.companyName}</p>
                      <p className="text-xs text-slate-500">{o.role} • {o.location || 'India'}</p>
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
                      <Select value={o.decisionStatus} onValueChange={(v) => updateDecision(o.id, v)}>
                        <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="PENDING">Pending</SelectItem>
                          <SelectItem value="ACCEPTED">Accepted</SelectItem>
                          <SelectItem value="DECLINED">Declined</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" onClick={() => deleteOffer(o.id)}>
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Record Private Job Offer</DialogTitle></DialogHeader>
          <form onSubmit={saveOffer} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Company *</Label><Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
            <div className="space-y-1"><Label>Role *</Label><Input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></div>
            <div className="space-y-1"><Label>Guaranteed Fixed Salary *</Label><Input required type="number" value={form.fixedSalary} onChange={(e) => setForm({ ...form, fixedSalary: e.target.value })} /></div>
            <div className="space-y-1"><Label>Annual CTC *</Label><Input required type="number" value={form.annualCtc} onChange={(e) => setForm({ ...form, annualCtc: e.target.value })} /></div>
            <div className="space-y-1"><Label>Variable Salary</Label><Input type="number" value={form.variableSalary} onChange={(e) => setForm({ ...form, variableSalary: e.target.value })} /></div>
            <div className="space-y-1"><Label>Joining Bonus</Label><Input type="number" value={form.joiningBonus} onChange={(e) => setForm({ ...form, joiningBonus: e.target.value })} /></div>
            <div className="space-y-1"><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="space-y-1"><Label>Acceptance Deadline</Label><Input type="date" value={form.offerExpiryDate} onChange={(e) => setForm({ ...form, offerExpiryDate: e.target.value })} /></div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Offer</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
