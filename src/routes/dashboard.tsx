import { DashboardView } from '@/components/views/DashboardView';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/dashboard')({
  component: DashboardView,
});
