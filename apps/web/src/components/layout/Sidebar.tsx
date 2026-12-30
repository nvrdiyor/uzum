import { useState, type ReactNode } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { ChevronLeft, ChevronDown, ChevronUp, Lock, Rocket, ShieldCheck, SlidersHorizontal, Eye, EyeOff, Star, Search, Check } from '@/components/icons';
import { useNavGroups } from '@/lib/view';
import { useT } from '@/i18n';
import { useUi } from '@/store/ui';
import { useSession } from '@/store/session';
import { cn } from '@/lib/utils';
import { prefetchPage } from '@/lib/lazyPage';
import { getPlan } from '@savdoiq/shared';
import { BrandLogo } from '@/components/brand/Logo';
import { hasNestedNavItem } from '@/lib/nav';
import { changeMenu, defaultMenu, menuGroups, parseMenu, type MenuPrefs } from '@/lib/menu';

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link to="/dashboard" aria-label="SavdoIQ" className="focusable rounded-xl outline-none">
      <BrandLogo compact={compact} />
    </Link>
  );
}

function PlanCard() {
  const t = useT('common');
  const sub = useSession((s) => s.me?.subscription);
  if (!sub) return null;
  const plan = getPlan(sub.plan);
  const low = sub.daysLeft <= 3;

  return (
    <div className="mx-3 mb-3 rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex min-w-0 items-center gap-1.5 font-semibold text-ink">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand" />
          <span className="truncate">{plan.name}</span>
        </span>
        <span className={cn('tnum shrink-0 font-medium', low ? 'text-danger-ink' : 'text-muted')}>
          {sub.daysLeft > 0 ? t('plan.daysLeft', { days: sub.daysLeft }) : t('plan.expired')}
        </span>
      </div>
      <Link to="/pricing" className="btn-primary mt-2.5 w-full rounded-lg px-3 py-2 text-xs">
        <Rocket className="h-3.5 w-3.5" />
        {t('btn.upgrade')}
      </Link>
    </div>
  );
}

type SidebarProps = { onNavigate?: () => void; top?: ReactNode };

export function SidebarContent(props: SidebarProps) {
  const storageKey = useSession(s => 'sq-menu-v1:' + s.me?.user.id + ':' + s.me?.company?.id);
  return <Menu key={storageKey} storageKey={storageKey} {...props} />;
}

function Menu({ onNavigate, top, storageKey }: SidebarProps & { storageKey: string }) {
  const t = useT('common');
  const collapsed = useUi((s) => s.rail);
  const rail = !onNavigate && collapsed;
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [prefs, setPrefs] = useState<MenuPrefs>(() => {
    try { return parseMenu(localStorage.getItem(storageKey)); } catch { return defaultMenu; }
  });
  function save(next: MenuPrefs) {
    setPrefs(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* private browser */ }
  }
  const toggleRail = useUi((s) => s.toggleRail);
  const features = useSession((s) => s.me?.features);
  // Ko'rinish shablonida yopiq sahifalar menyuda ham ko'rinmaydi (lib/view.ts)
  const allowed = useNavGroups();
  const groups = menuGroups(allowed, prefs, rail ? '' : query, !rail && editing, t);
  const action = 'focusable flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-25';
  function simpleMenu() {
    const paths = allowed.flatMap(g => g.items).filter(item => !item.primary &&
      !['/settings', '/stocks', '/cost-price', '/product-profit', '/reminders', '/ai'].includes(item.to));
    save({ ...defaultMenu, hidden: paths.map(item => item.to) });
  }

  return (
    <div className="flex h-full flex-col">
      {/*
        Yig'ilgan menyuda tugma logoning TAGIDA turadi: avval u logo ustiga
        absolute qo'yilgan edi va belgining o'ng chetini yopib, "kesilgan"
        ko'rinish berardi.
      */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center justify-between px-5',
          rail && 'h-auto flex-col justify-start gap-2 px-2 pb-3 pt-4',
        )}
      >
        <Logo compact={rail} />
        <button
          onClick={toggleRail}
          className="focusable hidden h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink lg:flex"
          aria-label={rail ? 'Menyuni yoyish' : 'Menyuni yig‘ish'}
          title={rail ? 'Menyuni yoyish' : 'Menyuni yig‘ish'}
        >
          <ChevronLeft className={cn('h-4 w-4 transition-transform duration-300', rail && 'rotate-180')} />
        </button>
      </div>

      {top}
      {!rail && (
        <div className="mx-3 mb-2 space-y-2">
          <div className="flex items-center gap-1">
            <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-surface px-2.5 focus-within:border-brand">
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input type="search" value={query} onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); } }}
                placeholder={t('menu.search')} aria-label={t('menu.search')}
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted" />
            </label>
            <button type="button" className={cn(action, editing && 'bg-brand/10 text-brand-ink')}
              aria-pressed={editing} title={t(editing ? 'menu.done' : 'menu.edit')} aria-label={t(editing ? 'menu.done' : 'menu.edit')}
              onClick={() => { setEditing(!editing); setQuery(''); }}>
              {editing ? <Check className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
            </button>
          </div>
          {editing && <div className="flex flex-wrap justify-between gap-1 text-xs text-brand-ink">
            <button className="focusable rounded-md px-1 py-1" onClick={simpleMenu}>{t('menu.simple')}</button>
            <button className="focusable rounded-md px-1 py-1" onClick={() => save(defaultMenu)}>{t('menu.reset')}</button>
          </div>}
        </div>
      )}

      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4 pt-1">
        {!groups.length && <p className="py-4 text-center text-sm text-muted">{t('menu.empty')}</p>}
        {groups.map((group) => (
          <div key={group.titleKey} className="mb-4">
            {!rail ? (
              <p className="eyebrow mb-1.5 px-2.5 text-muted/80">{t(group.titleKey)}</p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-line" />
            )}
            <ul className="space-y-px">
              {group.items.map((item, index) => {
                if (!rail && editing) {
                  const favorite = prefs.favorites.includes(item.to);
                  const hidden = prefs.hidden.includes(item.to);
                  const label = t(item.labelKey);
                  const change = (mode: Parameters<typeof changeMenu>[2]) => save(changeMenu(prefs, item.to, mode, group.items));
                  const buttonLabel = (name: string) => t('menu.' + name) + ' · ' + label;
                  return (
                    <li key={item.to} className="rounded-lg border border-line bg-surface px-2 py-1 text-sm">
                      <p className={cn('break-words px-1 pt-1 font-medium', hidden ? 'text-muted line-through' : 'text-ink')}>{label}</p>
                      <div className="flex items-center justify-between">
                        <button className={cn(action, favorite && 'text-brand-ink')} aria-pressed={favorite}
                          title={buttonLabel('favorite')} aria-label={buttonLabel('favorite')} onClick={() => change('favorite')}>
                          <Star className={cn('h-4 w-4', favorite && 'fill-current')} />
                        </button>
                        <button className={action} aria-label={buttonLabel(hidden ? 'show' : 'hide')}
                          title={buttonLabel(hidden ? 'show' : 'hide')} onClick={() => change('hide')}>
                          {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                        <button className={action} aria-label={buttonLabel('up')} title={buttonLabel('up')}
                          disabled={index === 0 || !!query} onClick={() => change('up')}><ChevronUp className="h-4 w-4" /></button>
                        <button className={action} aria-label={buttonLabel('down')} title={buttonLabel('down')}
                          disabled={index === group.items.length - 1 || !!query} onClick={() => change('down')}><ChevronDown className="h-4 w-4" /></button>
                      </div>
                    </li>
                  );
                }
                const access = item.feature ? (features?.[item.feature] ?? 'off') : 'full';
                const locked = access !== 'full';
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={hasNestedNavItem(item.to)}
                      onClick={() => { setQuery(''); onNavigate?.(); }}
                      // Sahifa fayli bosishdan oldin kelib turadi — ochilish kutishsiz
                      onMouseEnter={() => prefetchPage(item.to)}
                      onTouchStart={() => prefetchPage(item.to)}
                      onFocus={() => prefetchPage(item.to)}
                      title={rail ? t(item.labelKey) : undefined}
                      className={({ isActive }) =>
                        cn(
                          'focusable group relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition-colors duration-150',
                          rail && 'h-10 justify-center px-0',
                          /*
                            Faol band brend rangida. Ilgari u kulrang sirt edi —
                            qorong'i mavzuda fon bilan deyarli bir xil bo'lib,
                            qaysi sahifada turganingiz faqat 3px chiziqdan bilinardi.
                          */
                          isActive
                            ? 'bg-brand/10 font-semibold text-ink shadow-[inset_0_0_0_1px_rgb(var(--c-brand)/0.22)]'
                            : 'font-medium text-ink-soft hover:bg-surface-2/70 hover:text-ink',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive ? (
                            /*
                              layoutId ATAYLAB ishlatilmaydi.

                              U framer-motion'ning "layout" mexanizmini yoqadi va
                              element o'zini AnimatePresence oldida "hali tugamadim"
                              deb ro'yxatga oladi. Mobil menyu yopilganda esa u
                              hech qachon "tugadim" demaydi — natijada butun ekranni
                              qoplaydigan ko'rinmas qatlam (fixed inset-0 z-50)
                              o'chmay qoladi va saytdagi HECH BIR tugma bosilmaydi.
                              Oddiy span bir xil ko'rinishni beradi, muammosiz.
                            */
                            <span className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand" />
                          ) : null}
                          <item.icon
                            className={cn(
                              'h-[18px] w-[18px] shrink-0 transition-colors',
                              isActive ? 'text-brand' : 'text-muted group-hover:text-ink-soft',
                            )}
                          />
                          {!rail ? (
                            <>
                              <span className="flex-1 truncate">{t(item.labelKey)}</span>
                              {item.badge ? (
                                <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-2xs font-semibold text-brand-ink">
                                  {item.badge}
                                </span>
                              ) : null}
                              {locked ? <Lock className="h-3 w-3 text-muted/70" /> : null}
                            </>
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {/*
          Administrator bo'limi yon menyuda ATAYLAB ko'rsatilmaydi.
          Unga faqat manzilni bilgan odam kiradi: /admin
          (marshrutning o'zi va serverdagi huquq tekshiruvi joyida qoladi).
        */}
      </nav>

      {!rail ? <PlanCard /> : null}
    </div>
  );
}

export function Sidebar() {
  const rail = useUi((s) => s.rail);
  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 hidden shrink-0 border-r border-line bg-bg-soft transition-[width] duration-300 ease-spring lg:block"
      style={{ width: rail ? 'var(--sq-rail)' : 'var(--sq-sidebar)' }}
    >
      <SidebarContent />
    </aside>
  );
}
