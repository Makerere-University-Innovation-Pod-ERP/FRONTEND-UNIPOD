import { canCreateSubmission } from '@/lib/auth';

const PARTNER_READ_ROLES = [
  'ROLE_ADMINISTRATOR',
  'ROLE_DEPARTMENT_COORDINATOR',
  'ROLE_INNOVATION_COORDINATOR',
  'ROLE_RECEPTIONIST',
  'ROLE_REVIEWER',
  'ROLE_SECTOR_OFFICER',
  'ROLE_IP_LIAISON',
  'ROLE_FINANCE_OFFICER',
  'ROLE_OBSERVER',
];

/**
 * Pages and actions that are worth finding from the search box but are not
 * (or not always) in the sidebar, for example "Add partner". Each entry is
 * only offered to roles that can actually open it.
 */
const EXTRA_PAGES = [
  {
    label: 'Add partner',
    description: 'Record a new partner organisation and its MOU',
    href: '/partners?add=1',
    keywords: 'new partner create register organisation mou agreement',
    allowed: (roles) => roles.includes('ROLE_ADMINISTRATOR') || roles.includes('ROLE_DEPARTMENT_COORDINATOR'),
  },
  {
    label: 'Partners & MOUs',
    description: 'Partner organisations and MOU renewals',
    href: '/partners',
    keywords: 'partners mou agreements renewals organisations',
    allowed: (roles) => roles.some((role) => PARTNER_READ_ROLES.includes(role)),
  },
  {
    label: 'Payment Verification',
    description: 'Verify client payments and release receipts',
    href: '/finance/payments',
    keywords: 'invoices payments proof receipt verify reject finance',
    allowed: (roles) => roles.includes('ROLE_ADMINISTRATOR') || roles.includes('ROLE_FINANCE_OFFICER'),
  },
  {
    label: 'Price Lists & Invoices',
    description: 'Authorised service rates and invoices',
    href: '/finance/invoices',
    keywords: 'price list rates add rate invoices finance',
    allowed: (roles) => roles.includes('ROLE_ADMINISTRATOR') || roles.includes('ROLE_FINANCE_OFFICER'),
  },
  {
    label: 'Finance Overview',
    description: 'Income, outstanding invoices and finance summary',
    href: '/finance/overview',
    keywords: 'finance income money summary',
    allowed: (roles) => roles.includes('ROLE_ADMINISTRATOR') || roles.includes('ROLE_FINANCE_OFFICER'),
  },
  {
    label: 'Register submission',
    description: 'Create a new brief',
    href: '/submissions/new',
    keywords: 'new submission brief idea create register add',
    allowed: (roles) => canCreateSubmission(roles),
  },
];

/** Sidebar links plus the role-appropriate extras, without duplicates. */
export function buildPageIndex(navItems, roles) {
  const pages = navItems.map((item) => ({
    label: item.label,
    description: '',
    href: item.href,
    keywords: '',
  }));
  const seen = new Set(pages.map((page) => page.href));
  EXTRA_PAGES.forEach((extra) => {
    if (seen.has(extra.href) || !extra.allowed(roles)) return;
    seen.add(extra.href);
    pages.push({ label: extra.label, description: extra.description, href: extra.href, keywords: extra.keywords });
  });
  return pages;
}

/** Every word typed must appear in the page name, description or keywords. Name matches rank first. */
export function searchPages(pages, query, limit = 6) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return pages
    .map((page) => {
      const label = page.label.toLowerCase();
      const haystack = `${label} ${page.description.toLowerCase()} ${page.keywords}`;
      if (!words.every((word) => haystack.includes(word))) return null;
      const score = words.every((word) => label.includes(word)) ? (label.startsWith(words[0]) ? 0 : 1) : 2;
      return { page, score };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((entry) => entry.page);
}
