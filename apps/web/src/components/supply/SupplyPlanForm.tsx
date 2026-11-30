import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toBusinessDate, type ProductsResponse } from '@savdoiq/shared';
import { Plus, X } from '@/components/icons';
import { Button, ErrorState, IconButton, Input, Modal, ProductCell, Select, SkeletonRows, toast } from '@/components/ui';
import { SkuSearchInput } from '@/components/products/SkuSearchInput';
import { CostInput } from '@/components/costprice/CostInput';
import { api } from '@/lib/api';
import { useStores } from '@/store/session';
import { useFormat, useT } from '@/i18n';
import { SUPPLY_API, type SellerConnection, type SupplyPlan, type SupplyPlanItem } from './types';
import './texts';

interface DraftItem extends Omit<SupplyPlanItem, 'quantity'> {
  quantity: string;
}

export function SupplyPlanForm({
  connections,
  intervalMinutes,
  onClose,
}: {
  connections: SellerConnection[];
  intervalMinutes: number;
  onClose: () => void;
}) {
  const t = useT('supply');
  const f = useFormat();
  const stores = useStores();
  const qc = useQueryClient();
  const formId = useId();
  const storeInputId = useId();
  const fromInputId = useId();
  const toInputId = useId();
  const today = toBusinessDate(new Date());
  const [storeId, setStoreId] = useState(stores.length === 1 ? stores[0].id : '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [tried, setTried] = useState(false);
  const request = useRef<{ payload: string; id: string } | null>(null);
  const connected = connections.some((connection) => connection.connected && connection.storeIds.includes(storeId));

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const catalog = useQuery({
    queryKey: ['supply-sku-search', storeId, debounced],
    queryFn: () => api.get<ProductsResponse>('/products', {
      storeId,
      search: debounced,
      page: 1,
      pageSize: 20,
    }),
    enabled: Boolean(storeId) && debounced.length >= 2,
  });

  const options = useMemo(() => {
    const selected = new Set(items.map((item) => item.skuId));
    return (catalog.data?.items.items ?? []).flatMap((product) =>
      (product.skus ?? []).filter((sku) => !selected.has(sku.id)).map((sku) => ({
        skuId: sku.id,
        sku: sku.sku,
        title: sku.title || product.title,
        imageUrl: product.imageUrl,
        quantity: '1',
        purchasePrice: sku.purchasePrice,
      })),
    ).slice(0, 30);
  }, [catalog.data, items]);

  const valid = Boolean(storeId) && connected && from >= today && to >= from && Boolean(from) && Boolean(to)
    && items.length > 0 && items.every((item) =>
      Number.isInteger(Number(item.quantity)) && Number(item.quantity) > 0
      && Number.isFinite(item.purchasePrice) && item.purchasePrice >= 0,
    );

  const create = useMutation({
    mutationFn: () => {
      const body = {
        storeId,
        from,
        to,
        items: items.map((item) => ({
          skuId: item.skuId,
          quantity: Number(item.quantity),
          purchasePrice: item.purchasePrice,
        })),
      };
      const payload = JSON.stringify(body);
      if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() };
      return api.post<SupplyPlan>(SUPPLY_API, { ...body, clientRequestId: request.current.id });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['supply-plans'] });
      toast.success(t('saved'));
      onClose();
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (valid && !create.isPending) create.mutate();
  };

  const chooseStore = (value: string) => {
    setStoreId(value);
    setItems([]);
    setSearch('');
    setDebounced('');
  };

  const addItem = (item: DraftItem) => {
    setItems((current) => [...current, item]);
    setSearch('');
    setDebounced('');
  };

  const patchItem = (skuId: string, patch: Partial<DraftItem>) => {
    setItems((current) => current.map((item) => item.skuId === skuId ? { ...item, ...patch } : item));
  };

  const total = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * item.purchasePrice, 0);

  return (
    <Modal
      open
      onClose={() => { if (!create.isPending) onClose(); }}
      title={t('newPlan')}
      size="xl"
      closeOnBackdrop={!create.isPending}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{t('total')} <strong className="tnum text-ink">{f.money(total)}</strong></p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={create.isPending}>{t('cancel')}</Button>
            <Button type="submit" form={formId} loading={create.isPending} disabled={!connected}>{t('start')}</Button>
          </div>
        </div>
      }
    >
      <form id={formId} onSubmit={submit} className="space-y-5">
        <div>
          <label htmlFor={storeInputId} className="label">{t('store')}</label>
          <Select id={storeInputId} value={storeId} onChange={(event) => chooseStore(event.target.value)} disabled={create.isPending} required>
            <option value="">{t('chooseStore')}</option>
            {stores.map((store) => <option key={store.id} value={store.id}>{store.title}</option>)}
          </Select>
          {storeId && !connected ? <p className="mt-2 text-sm text-warn-ink">{t('needConnection')}</p> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={fromInputId} className="label">{t('from')}</label>
            <Input
              id={fromInputId}
              type="date"
              value={from}
              min={today}
              onChange={(event) => setFrom(event.target.value)}
              disabled={create.isPending}
              required
            />
          </div>
          <div>
            <label htmlFor={toInputId} className="label">{t('to')}</label>
            <Input
              id={toInputId}
              type="date"
              value={to}
              min={from || today}
              onChange={(event) => setTo(event.target.value)}
              disabled={create.isPending}
              required
            />
          </div>
        </div>
        <div className="space-y-3">
          <h3 className="section-title">{t('items')}</h3>
          {storeId ? <SkuSearchInput value={search} onChange={setSearch} /> : null}
          {storeId && debounced.length >= 2 ? (
            <div className="max-h-56 overflow-y-auto rounded-xl border border-line bg-surface-2/40 p-2">
              {catalog.isLoading ? <SkeletonRows rows={3} /> : catalog.isError ? (
                <ErrorState message={catalog.error instanceof Error ? catalog.error.message : undefined} onRetry={() => void catalog.refetch()} />
              ) : options.length === 0 ? <p className="p-3 text-sm text-muted">{t('noResults')}</p> : options.map((item) => (
                <button
                  key={item.skuId}
                  type="button"
                  disabled={create.isPending}
                  onClick={() => addItem(item)}
                  className="focusable flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-surface-2"
                >
                  <div className="min-w-0 flex-1"><ProductCell title={item.title} subtitle={item.sku} imageUrl={item.imageUrl} size={34} /></div>
                  <Plus className="h-4 w-4 shrink-0 text-brand" />
                </button>
              ))}
            </div>
          ) : storeId ? <p className="text-xs text-muted">{t('searchHint')}</p> : null}
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-7 text-center text-sm text-muted">{t('noItems')}</p>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.skuId} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2/40 p-3">
                  <div className="min-w-[180px] flex-1"><ProductCell title={item.title} subtitle={item.sku} imageUrl={item.imageUrl} size={38} /></div>
                  <label className="w-24 text-xs text-muted">
                    {t('quantity')}
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      value={item.quantity}
                      onChange={(event) => patchItem(item.skuId, { quantity: event.target.value })}
                      className="mt-1 tnum"
                      disabled={create.isPending}
                      required
                    />
                  </label>
                  <label className="w-36 text-xs text-muted">
                    {t('price')}
                    <CostInput
                      value={item.purchasePrice}
                      onChange={(purchasePrice) => patchItem(item.skuId, { purchasePrice })}
                      className="mt-1"
                      disabled={create.isPending}
                      ariaLabel={`${t('price')} · ${item.sku}`}
                    />
                  </label>
                  <IconButton label={t('remove')} type="button" onClick={() => setItems((current) => current.filter((row) => row.skuId !== item.skuId))} disabled={create.isPending}>
                    <X className="h-4 w-4" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </div>
        <p className="rounded-xl border border-brand/20 bg-brand/5 p-3 text-sm leading-relaxed text-ink-soft">{t('startHint', { n: intervalMinutes })}</p>
        {tried && !valid ? <p role="alert" className="text-sm text-danger">{t('validation')}</p> : null}
        {create.isError ? <p role="alert" className="text-sm text-danger">{create.error instanceof Error ? create.error.message : t('status.failed')}</p> : null}
      </form>
    </Modal>
  );
}
