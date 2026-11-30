import { PackageOpen, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
export function EmptyState({
  title,
  children,
  icon: Icon = PackageOpen,
}: {
  title?: string;
  icon?: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="empty" role="status">
      <Icon aria-hidden="true" />
      {title && <h3>{title}</h3>}
      {children}
    </div>
  );
}
