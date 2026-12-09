'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckSquare, Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';

export default function TasksPage() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('DSA');
  const [priority, setPriority] = useState('MEDIUM');

  const tasksQuery = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => {
      const res = await fetch('/api/v1/tasks');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data || [];
    },
  });

  async function addTask(e) {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, category, priority, isDailyGoal: true }),
    });
    if (res.ok) {
      setTitle('');
      toast.success('Task added');
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
    }
  }

  async function toggleTask(t) {
    await fetch('/api/v1/tasks', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: t.id, isCompleted: !t.isCompleted }),
    });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  }

  async function deleteTask(id) {
    await fetch(`/api/v1/tasks?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  }

  const tasks = tasksQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Preparation Tasks & Daily Checklist"
        description="Track daily study targets, application follow-ups, and interview prep items."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Tasks' }]}
      />

      <Card>
        <CardHeader><CardTitle>Add Task</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={addTask} className="grid gap-3 sm:grid-cols-4">
            <Input placeholder="e.g. Solve 3 DP medium problems" value={title} onChange={(e) => setTitle(e.target.value)} className="sm:col-span-2" />
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['DSA', 'INTERVIEW', 'APPLICATION', 'RESUME', 'NETWORKING', 'PREP'].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button type="submit"><Plus className="h-4 w-4" /></Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {tasks.length === 0 ? (
        <EmptyState icon={CheckSquare} title="No preparation tasks yet" description="Add your first daily goal or follow-up reminder above." />
      ) : (
        <div className="space-y-2.5">
          {tasks.map((t) => (
            <Card key={t.id}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <label className="flex flex-1 cursor-pointer items-center gap-3">
                  <Checkbox checked={t.isCompleted} onCheckedChange={() => toggleTask(t)} />
                  <span className={`text-sm font-medium ${t.isCompleted ? 'line-through text-slate-400' : ''}`}>{t.title}</span>
                </label>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{t.category}</Badge>
                  <Badge variant={t.priority === 'URGENT' || t.priority === 'HIGH' ? 'warning' : 'secondary'}>{t.priority}</Badge>
                  <Button variant="ghost" size="icon-sm" onClick={() => deleteTask(t.id)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
