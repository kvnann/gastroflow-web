import type { Section } from '@kvnann/gastroflow-domain';
import { linkOptions, type LinkProps } from '@tanstack/react-router';
import {
  Banknote,
  Building2,
  CalendarCheck,
  CalendarDays,
  Clock,
  History,
  Plane,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { StoreContext } from '@/features/context/resolve-context';

export interface NavItem {
  id: string;
  labelKey: string;
  icon: LucideIcon;
  /** Path below `/b/<business>/s/<store>/` that identifies the item in the current URL; null for business pages. */
  segment: string | null;
  /** Section the user needs at least `view` on; null when the item has no section. */
  section: Section | null;
  ownerOnly?: boolean;
  /** Shown to Gastroflow's own staff only. */
  platformOnly?: boolean;
  link: (context: StoreContext) => LinkProps;
}

export const navItems: NavItem[] = [
  {
    id: 'dashboard',
    labelKey: 'nav:dashboard',
    icon: LayoutDashboard,
    segment: 'dashboard',
    section: null,
    link: (context) => linkOptions({ to: '/b/$businessId/s/$storeId/dashboard', params: context }),
  },
  {
    id: 'shifts',
    labelKey: 'nav:shifts',
    icon: CalendarDays,
    segment: 'shifts',
    section: null,
    link: (context) => linkOptions({ to: '/b/$businessId/s/$storeId/shifts', params: context }),
  },
  {
    id: 'availability',
    labelKey: 'nav:availability',
    icon: CalendarCheck,
    segment: 'availability',
    // Every member fills in the form; management controls check `availability: edit` themselves.
    section: null,
    link: (context) =>
      linkOptions({ to: '/b/$businessId/s/$storeId/availability', params: context }),
  },
  {
    id: 'absences',
    labelKey: 'nav:absences',
    icon: Plane,
    segment: 'absences',
    section: 'absences',
    link: (context) => linkOptions({ to: '/b/$businessId/s/$storeId/absences', params: context }),
  },
  {
    id: 'time-tracking',
    labelKey: 'nav:timeTracking',
    icon: Clock,
    segment: 'time-tracking',
    section: 'time_tracking',
    link: (context) =>
      linkOptions({ to: '/b/$businessId/s/$storeId/time-tracking', params: context }),
  },
  {
    id: 'payroll',
    labelKey: 'nav:payroll',
    icon: Banknote,
    segment: 'payroll',
    section: 'payroll',
    link: (context) => linkOptions({ to: '/b/$businessId/s/$storeId/payroll', params: context }),
  },
  {
    id: 'my-shifts',
    labelKey: 'app:myShifts.nav',
    icon: CalendarCheck,
    segment: 'my-shifts',
    section: null,
    link: (context) => linkOptions({ to: '/b/$businessId/s/$storeId/my-shifts', params: context }),
  },
  {
    id: 'workers',
    labelKey: 'nav:workers',
    icon: Users,
    segment: 'workers',
    section: 'workers',
    link: (context) => linkOptions({ to: '/b/$businessId/s/$storeId/workers', params: context }),
  },
  {
    id: 'store-settings',
    labelKey: 'nav:storeSettings',
    icon: Settings,
    segment: 'store-settings',
    section: 'store_settings',
    link: (context) =>
      linkOptions({ to: '/b/$businessId/s/$storeId/store-settings', params: context }),
  },
  {
    id: 'activities',
    labelKey: 'nav:activities',
    icon: History,
    segment: 'activities',
    section: 'activities',
    link: (context) => linkOptions({ to: '/b/$businessId/s/$storeId/activities', params: context }),
  },
  {
    id: 'stores',
    labelKey: 'nav:stores',
    icon: Store,
    segment: null,
    section: null,
    ownerOnly: true,
    link: (context) =>
      linkOptions({ to: '/b/$businessId/stores', params: { businessId: context.businessId } }),
  },
  {
    id: 'permissions-review',
    labelKey: 'nav:permissionReview',
    icon: ShieldCheck,
    segment: 'permissions-review',
    section: null,
    ownerOnly: true,
    link: (context) =>
      linkOptions({ to: '/b/$businessId/s/$storeId/permissions-review', params: context }),
  },
  {
    id: 'platform',
    labelKey: 'nav:platform',
    icon: Building2,
    segment: null,
    section: null,
    platformOnly: true,
    link: () => linkOptions({ to: '/platform' }),
  },
];

interface NavAccess {
  isOwner: boolean;
  isPlatformAdmin: boolean;
  can: (section: Section, level: 'view' | 'edit') => boolean;
}

/** The items a member may open: owner-only items for owners, section items from `view` upwards. */
export function visibleNavItems(items: readonly NavItem[], access: NavAccess): NavItem[] {
  return items.filter((item) => {
    if (item.platformOnly) return access.isPlatformAdmin;
    if (item.ownerOnly && !access.isOwner) return false;
    return item.section === null || access.can(item.section, 'view');
  });
}
