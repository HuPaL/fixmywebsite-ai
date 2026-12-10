export interface DashboardNavItem {
  label: string
  to: string
}

// Only routes that exist belong here. Add an item together with its page.
const items: readonly DashboardNavItem[] = [
  { label: 'Dashboard', to: '/dashboard' },
]

export function useDashboardNav() {
  return items
}
