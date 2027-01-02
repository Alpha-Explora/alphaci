import { AdminFrame } from '@/features/admin/users';

export default function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AdminFrame>{children}</AdminFrame>;
}
