import { LayoutGrid, Target } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import { APPLICATION_STATUS_META } from '@placepilot/backend/constants';

const CHART_COLORS = ['#4F46E5', '#7C3AED', '#2563EB', '#D97706', '#059669', '#E11D48', '#64748B'];

export function DashboardCharts({ data }) {
  return (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Application Activity Over Time</CardTitle>
              <CardDescription>Monthly volume of tracked applications</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              {data.applicationsOverTime.length === 0 ? (
                <EmptyState
                  icon={LayoutGrid}
                  title="No application activity yet"
                  description="Add your first application to populate your timeline chart."
                  className="h-full py-6"
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.applicationsOverTime}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Applications" fill="#4F46E5" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Pipeline Status Distribution</CardTitle>
              <CardDescription>Current spread across placement stages</CardDescription>
            </CardHeader>
            <CardContent className="h-64">
              {data.statusDistribution.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="Pipeline is empty"
                  description="Track saved or applied roles to inspect conversion stages."
                  className="h-full py-6"
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.statusDistribution.map((s) => ({
                      name: APPLICATION_STATUS_META[s.status]?.label || s.status,
                      count: s.count,
                    }))}
                    layout="vertical"
                    margin={{ left: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                      {data.statusDistribution.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
  );
}
