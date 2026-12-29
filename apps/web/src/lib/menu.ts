import type { NavGroup, NavItem } from './nav';

export interface MenuPrefs {
  favorites: string[];
  hidden: string[];
  order: string[];
}
export const defaultMenu: MenuPrefs = { favorites: [], hidden: [], order: [] };
export const favoritesKey = 'menu.favorites';

export function parseMenu(value: string | null): MenuPrefs {
  try {
    const data = JSON.parse(value || '{}');
    const paths = (v: unknown) =>
      Array.isArray(v) ? [...new Set(v.filter((p): p is string => typeof p === 'string'))] : [];
    return { favorites: paths(data.favorites), hidden: paths(data.hidden), order: paths(data.order) };
  } catch {
    return defaultMenu;
  }
}

const normalize = (v: string) => v.toLowerCase().replace(/[’ʻʼ‘'\x60]/g, '').trim();

// Only work with the links already allowed by the current membership.
export function menuGroups(groups: NavGroup[], prefs: MenuPrefs, query: string, editing: boolean, label: (key: string) => string) {
  const q = normalize(query);
  const order = new Map(prefs.order.map((path, i) => [path, i]));
  const favorites: NavItem[] = [];
  const visible = groups.map(({ titleKey, items }) => {
    const filtered = items.filter((item) => {
      if (q && !normalize(label(item.labelKey) + ' ' + label(titleKey)).includes(q)) return false;
      if (editing) return true;
      if (prefs.hidden.includes(item.to)) return false;
      if (!prefs.favorites.includes(item.to)) return true;
      favorites.push(item);
      return false;
    });
    return { titleKey, items: filtered.sort((a, b) => (order.get(a.to) ?? Infinity) - (order.get(b.to) ?? Infinity)) };
  }).filter(g => g.items.length);
  if (favorites.length) {
    favorites.sort((a, b) => prefs.favorites.indexOf(a.to) - prefs.favorites.indexOf(b.to));
    visible.unshift({ titleKey: favoritesKey, items: favorites });
  }
  return visible;
}

export function changeMenu(prefs: MenuPrefs, path: string, mode: 'favorite' | 'hide' | 'up' | 'down', group: NavItem[]): MenuPrefs {
  const toggle = (list: string[]) => list.includes(path) ? list.filter(p => p !== path) : [...list, path];
  if (mode === 'favorite') return { ...prefs, favorites: toggle(prefs.favorites), hidden: prefs.hidden.filter(p => p !== path) };
  if (mode === 'hide') return { ...prefs, hidden: toggle(prefs.hidden), favorites: prefs.favorites.filter(p => p !== path) };
  const paths = group.map(item => item.to);
  const i = paths.indexOf(path);
  const j = i + (mode === 'up' ? -1 : 1);
  if (i < 0 || j < 0 || j >= paths.length) return prefs;
  paths.splice(i, 1);
  paths.splice(j, 0, path);
  return { ...prefs, order: [...paths, ...prefs.order.filter(p => !paths.includes(p))] };
}
