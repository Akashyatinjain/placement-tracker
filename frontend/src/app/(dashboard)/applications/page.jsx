import { ApplicationsWorkspace } from '@/features/applications/applications-workspace';

export const metadata = {
  title: 'Applications',
};

export default async function ApplicationsPage({ searchParams }) {
  const params = await searchParams;
  const newApplication = params.new === '1';
  return <ApplicationsWorkspace key={String(newApplication)} newApplication={newApplication} />;
}
