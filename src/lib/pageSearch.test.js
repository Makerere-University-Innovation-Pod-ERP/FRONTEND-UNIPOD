import { describe, expect, it } from 'vitest';
import { buildPageIndex, searchPages } from './pageSearch';

const nav = [{ label: 'Overview', href: '/' }, { label: 'User Management', href: '/user-management' }];

describe('page search', () => {
  it('finds the add partner page for administrators by name or by loose keywords', () => {
    const pages = buildPageIndex(nav, ['ROLE_ADMINISTRATOR']);
    expect(searchPages(pages, 'add partner')[0]).toMatchObject({ label: 'Add partner', href: '/partners?add=1' });
    expect(searchPages(pages, 'new mou')[0].label).toBe('Add partner');
  });

  it('ranks sidebar names ahead of keyword-only matches', () => {
    const pages = buildPageIndex(nav, ['ROLE_ADMINISTRATOR']);
    expect(searchPages(pages, 'user')[0].label).toBe('User Management');
  });

  it('does not offer pages the role cannot open', () => {
    const pages = buildPageIndex(nav, ['ROLE_RECEPTIONIST']);
    expect(searchPages(pages, 'add partner')).toEqual([]);
    expect(searchPages(pages, 'payment')).toEqual([]);
    expect(searchPages(pages, 'partners')[0].href).toBe('/partners');
  });

  it('returns nothing for an empty query', () => {
    expect(searchPages(buildPageIndex(nav, ['ROLE_ADMINISTRATOR']), '  ')).toEqual([]);
  });
});
