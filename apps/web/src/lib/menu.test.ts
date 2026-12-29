import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeMenu, defaultMenu, menuGroups, parseMenu } from './menu';
import { Star } from '../components/icons/glyphs/Star';
import type { NavGroup } from './nav';

const groups: NavGroup[] = [{ titleKey: 'Savdo', items: ['O‘sish', 'Tahlil', 'Foyda'].map(labelKey =>
  ({ labelKey, to: '/' + labelKey, icon: Star })) }];

test('menu filters allowed pages, restores hidden links only in edit mode, tolerates broken settings', () => {
  const prefs = parseMenu('{"favorites":["/admin","/Foyda"],"hidden":["/Tahlil"]}');
  const visible = menuGroups(groups, prefs, '', false, k => k);
  assert.deepEqual(visible.flatMap(g => g.items.map(i => i.to)), ['/Foyda', '/O‘sish']);
  assert.equal(menuGroups(groups, prefs, "o'sish", false, k => k)[0]?.items.length, 1);
  assert.equal(menuGroups(groups, prefs, '', true, k => k)[0]?.items.length, 3);
  assert.deepEqual(parseMenu('{'), defaultMenu);
});

test('moving, hiding and starring preserve one link per page', () => {
  const items = groups[0]!.items;
  const moved = changeMenu(defaultMenu, '/Foyda', 'up', items);
  assert.deepEqual(moved.order, ['/O‘sish', '/Foyda', '/Tahlil']);
  const hidden = changeMenu(moved, '/Foyda', 'hide', items);
  const star = changeMenu(hidden, '/Foyda', 'favorite', items);
  assert.deepEqual(star.hidden, []);
  assert.deepEqual(star.favorites, ['/Foyda']);
  assert.deepEqual(changeMenu(star, '/Foyda', 'hide', items).favorites, []);
});
