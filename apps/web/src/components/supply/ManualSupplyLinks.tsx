import { ExternalLink } from '@/components/icons';
import { useT } from '@/i18n';
import { useStores } from '@/store/session';

export function ManualSupplyLinks({ storeIds }: { storeIds: string[] }) {
  const t = useT('supply');
  const stores = useStores().filter(store =>
    storeIds.includes(store.id) && store.status === 'active' && /^\d+$/.test(store.uzumShopId ?? ''),
  );
  const linkClass = 'focusable inline-flex items-center gap-1 rounded text-sm font-medium text-brand-ink hover:underline';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="text-sm text-muted">{t('manualSupply')}</span>
      {stores.length ? stores.map(store => (
        <a key={store.id} href={`https://seller.uzum.uz/seller/${store.uzumShopId}/invoices/create-send`} target="_blank" rel="noopener noreferrer" className={linkClass}>
          {store.title}<ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )) : (
        <a href="https://seller.uzum.uz/seller/" target="_blank" rel="noopener noreferrer" className={linkClass}>
          {t('openSeller')}<ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}
    </div>
  );
}
