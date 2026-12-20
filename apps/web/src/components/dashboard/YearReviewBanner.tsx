import { useState } from 'react';
import { Link } from 'react-router-dom';
import { defaultReviewYear, isYearReviewSeason, toBusinessDate } from '@savdoiq/shared';
import { ArrowRight, Sparkles, Star, X } from '@/components/icons';
import { Button, IconButton } from '@/components/ui';
import { registerNamespace, useT } from '@/i18n';
import { prefetchPage } from '@/lib/lazyPage';
import { useCanOpen } from '@/lib/view';
import { useSession } from '@/store/session';

/**
 * Yil yakunlari banneri (2026-12-20) — faqat dekabr va yanvarda, Boshqaruv
 * paneli tepasida. Yopilsa shu yil uchun boshqa chiqmaydi (yil kaliti
 * bilan), keyingi dekabrda yana chiqadi. Sahifaning o'zi menyuda yil bo'yi bor.
 */

registerNamespace('yearBanner', {
  uz: {
    title: '{year} yil yakunlari tayyor!',
    hint: 'Yilingiz raqamlarda: eng yaxshi kun, yil yulduzi mahsulot, rekord oy va xaridorlaringiz shaharlari.',
    open: 'Ko‘rish',
    close: 'Yopish',
  },
  ru: {
    title: 'Итоги {year} года готовы!',
    hint: 'Ваш год в цифрах: лучший день, звезда года, рекордный месяц и города ваших покупателей.',
    open: 'Смотреть',
    close: 'Закрыть',
  },
  en: {
    title: 'Your {year} in review is ready!',
    hint: 'Your year in numbers: best day, star product, record month and where your buyers live.',
    open: 'View',
    close: 'Close',
  },
});

const keyFor = (year: number) => `sq-year-review-banner-${year}`;

function dismissed(year: number): boolean {
  try {
    return localStorage.getItem(keyFor(year)) === '1';
  } catch {
    return false;
  }
}

export function YearReviewBanner() {
  const t = useT('yearBanner');
  const canOpen = useCanOpen();
  const access = useSession((s) => s.me?.features?.sales_analytics);
  const today = toBusinessDate(new Date());
  const year = defaultReviewYear(today);
  const [hidden, setHidden] = useState(() => dismissed(year));

  if (hidden || !isYearReviewSeason(today) || access !== 'full' || !canOpen('/dashboard/year')) return null;

  const close = () => {
    try {
      localStorage.setItem(keyFor(year), '1');
    } catch {
      // jim
    }
    setHidden(true);
  };

  return (
    <section className="card relative overflow-hidden border-brand/25 p-4 sm:p-5">
      {/* Bayram foni: brend va binafsha nur, uchqunlar */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="absolute inset-0 bg-gradient-to-r from-brand/15 via-violet/10 to-transparent" />
        <div className="absolute -right-10 -top-16 h-44 w-44 rounded-full bg-violet/20 blur-3xl" />
        <Sparkles className="absolute right-14 top-3 h-5 w-5 text-warn/60" />
        <Star className="absolute bottom-3 right-[38%] hidden h-3.5 w-3.5 text-brand/50 sm:block" />
      </div>

      <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3 pr-8">
        <p
          className="bg-gradient-to-br from-brand to-violet bg-clip-text font-title text-[40px] font-bold leading-none tracking-tight text-transparent sm:text-[48px]"
          aria-hidden
        >
          {year}
        </p>
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-display text-base font-bold text-ink sm:text-lg">{t('title', { year })}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted">{t('hint')}</p>
        </div>
        <Link
          to="/dashboard/year"
          onMouseEnter={() => prefetchPage('/dashboard/year')}
          onTouchStart={() => prefetchPage('/dashboard/year')}
        >
          <Button>
            {t('open')}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <IconButton label={t('close')} onClick={close} className="absolute right-2 top-2">
        <X className="h-4 w-4" />
      </IconButton>
    </section>
  );
}
