import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu } from '@/components/icons';
import { useT } from '@/i18n';
import { prefetchPage } from '@/lib/lazyPage';
import { hasNestedNavItem } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { useNavGroups } from '@/lib/view';
import { useUi } from '@/store/ui';

/**
 * Telefondagi pastki menyu (2026-12-20) — ilovadagidek: eng ko'p ochiladigan
 * to'rt bo'lim (NAV dagi `primary`) va to'liq menyu tugmasi. Ilgari har
 * o'tish uchun chapdagi "hamburger"ni ochib, ro'yxatdan qidirish kerak edi.
 *
 * Ko'rinish shabloni yopgan bo'lim bu yerda ham chiqmaydi (useNavGroups).
 * lg dan keng ekranda yon menyu bor — pastki menyu yashirinadi. Egallagan
 * joyi `--sq-tabbar` (styles/index.css): toast va saqlash panellari undan
 * yuqorida turadi.
 */

const MAX_TABS = 4;

export function BottomTabs() {
  const t = useT('common');
  const groups = useNavGroups();
  const openMenu = useUi((s) => s.setMobileNav);
  const tabs = groups
    .flatMap((g) => g.items)
    .filter((i) => i.primary)
    .slice(0, MAX_TABS);

  // Pastki menyu bor ekan — sahifa oxiri, toast va suzuvchi panellar unga joy qoldirsin
  useEffect(() => {
    document.documentElement.classList.add('has-tabbar');
    return () => document.documentElement.classList.remove('has-tabbar');
  }, []);

  return (
    <nav
      aria-label={t('tab.label')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-surface/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(var(--c-shadow)/0.18)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto flex h-[3.75rem] max-w-lg items-stretch px-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to} className="min-w-0 flex-1">
              <NavLink
                to={item.to}
                end={hasNestedNavItem(item.to)}
                onTouchStart={() => prefetchPage(item.to)}
                className={({ isActive }) =>
                  cn(
                    'focusable flex h-full flex-col items-center justify-center gap-1 rounded-xl text-[11px] leading-none transition-colors',
                    isActive ? 'font-semibold text-brand-ink' : 'font-medium text-muted active:text-ink',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'flex h-7 w-14 items-center justify-center rounded-full transition-[background-color,transform] duration-200 ease-spring',
                        isActive ? 'scale-100 bg-brand/15' : 'scale-90',
                      )}
                    >
                      <Icon className="h-[21px] w-[21px]" />
                    </span>
                    <span className="max-w-full truncate px-0.5">{t(item.shortKey ?? item.labelKey)}</span>
                  </>
                )}
              </NavLink>
            </li>
          );
        })}
        <li className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => openMenu(true)}
            className="focusable flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium leading-none text-muted transition-colors active:text-ink"
          >
            <span className="flex h-7 w-14 scale-90 items-center justify-center rounded-full">
              <Menu className="h-[21px] w-[21px]" />
            </span>
            <span className="max-w-full truncate px-0.5">{t('tab.menu')}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
