import type { LinkProps } from '@tanstack/react-router';
import { LayoutDashboard, type LucideIcon } from 'lucide-react';

export interface NavItem {
  id: string;
  labelKey: string;
  icon: LucideIcon;
  to: NonNullable<LinkProps['to']>;
}

export const navItems: NavItem[] = [
  { id: 'dashboard', labelKey: 'nav:dashboard', icon: LayoutDashboard, to: '/dashboard' },
];
