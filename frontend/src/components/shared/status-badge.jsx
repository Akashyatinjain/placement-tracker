import { cn } from '@/utils/cn';
import { APPLICATION_STATUS_META } from '@placepilot/backend/constants';
import { Badge } from '@/components/ui/badge';

export function StatusBadge({ status, className }) {
  const meta = APPLICATION_STATUS_META[status] || {
    label: status || 'Unknown',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300',
  };
  return (
    <Badge className={cn('font-medium', meta.badgeClass, className)}>
      {meta.label}
    </Badge>
  );
}
