import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupplyPlanStatus } from '@savdoiq/shared';
import { ArrowLeft, Ban, CalendarClock, CheckCircle2, KeyRound, Play, Plus, Truck } from '@/components/icons';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  PlanGate,
  ProductCell,
  SkeletonRows,
  toast,
  type Tone,
} from '@/components/ui';
import { SellerConnectionModal } from '@/components/supply/SellerConnectionModal';
import { ManualSupplyLinks } from '@/components/supply/ManualSupplyLinks';
import { SupplyPlanForm } from '@/components/supply/SupplyPlanForm';
import { SUPPLY_API, type SellerConnection, type SupplyPlan, type SupplyPlansResponse } from '@/components/supply/types';
import '@/components/supply/texts';
import { api } from '@/lib/api';
import { useFormat, useT } from '@/i18n';
import { useFeature } from '@/store/session';

const STATUS_TONE: Record<SupplyPlanStatus, Tone> = {
  waiting: 'info',
  checking: 'info',
  creating: 'violet',
  booked: 'brand',
  paused: 'muted',
  expired: 'muted',
  auth_required: 'warn',
  uncertain: 'warn',
  failed: 'danger',
};

export default function SupplyPlans() {
  const t = useT('supply');
  const qc = useQueryClient();
  const access = useFeature('shipments');
  const [newPlan, setNewPlan] = useState(false);
  const [connection, setConnection] = useState<SellerConnection | null>(null);
  const query = useQuery({
    queryKey: ['supply-plans'],
    queryFn: () => api.get<SupplyPlansResponse>(SUPPLY_API),
    enabled: access === 'full',
    refetchInterval: 30_000,
  });
  const data = query.data;

  const changeStatus = useMutation({
    mutationFn: ({ plan, status }: { plan: SupplyPlan; status: 'paused' | 'waiting' }) =>
      api.patch<SupplyPlan>(`${SUPPLY_API}/${plan.id}`, { status, expectedUpdatedAt: plan.updatedAt }),
    onSuccess: () => {
      toast.success(t('updated'));
      void qc.invalidateQueries({ queryKey: ['supply-plans'] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('status.failed'));
      void qc.invalidateQueries({ queryKey: ['supply-plans'] });
    },
  });

  return (
    <>
      <Link to="/shipments" className="focusable mb-4 inline-flex items-center gap-2 rounded-lg text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" />{t('back')}
      </Link>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        icon={<CalendarClock className="h-5 w-5" />}
        actions={data?.canEdit ? (
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setNewPlan(true)} disabled={!data.connections.some((item) => item.connected)}>
            {t('newPlan')}
          </Button>
        ) : undefined}
      />
      <PlanGate feature="shipments">
        {query.isLoading ? (
          <Card><CardBody><SkeletonRows rows={6} /></CardBody></Card>
        ) : query.isError ? (
          <Card><ErrorState message={query.error instanceof Error ? query.error.message : undefined} onRetry={() => void query.refetch()} retryLabel={t('retry')} /></Card>
        ) : data ? (
          <div className="space-y-5">
            <Card>
              <CardHeader title={t('connection')} icon={<KeyRound className="h-5 w-5" />} />
              <CardBody>
                {data.connections.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
                    <p>{t('noAccounts')}</p>
                    {data.isOwner ? <Link to="/settings" className="btn-outline">{t('settings')}</Link> : null}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.connections.map((item) => (
                      <div key={item.accountId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/30 p-3.5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <p className="font-semibold text-ink">{item.label}</p>
                            <Badge tone={item.connected ? 'brand' : 'muted'} dot>{t(item.connected ? 'connected' : 'disconnected')}</Badge>
                          </div>
                          {item.lastError ? <p className="mt-1.5 break-words text-sm text-warn-ink">{item.lastError}</p> : null}
                          {!item.connected && <div className="mt-2"><ManualSupplyLinks storeIds={item.storeIds} /></div>}
                        </div>
                        {data.isOwner ? (
                          <Button variant="outline" size="sm" onClick={() => setConnection(item)}>
                            {t(item.connected ? 'reconnect' : 'connect')}
                          </Button>
                        ) : null}
                      </div>
                    ))}
                    {!data.isOwner && data.connections.some((item) => !item.connected) ? <p className="text-xs text-muted">{t('ownerConnect')}</p> : null}
                  </div>
                )}
              </CardBody>
            </Card>
            {data.plans.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<Truck className="h-6 w-6" />}
                  title={t('empty')}
                  hint={t('emptyHint')}
                  action={data.canEdit && data.connections.some((item) => item.connected) ? <Button onClick={() => setNewPlan(true)}>{t('newPlan')}</Button> : undefined}
                />
              </Card>
            ) : data.plans.map((plan) => {
              const connected = data.connections.some((item) => item.connected && item.storeIds.includes(plan.storeId));
              const canPause = plan.status === 'waiting' || plan.status === 'checking';
              const canResume = ['paused', 'failed', 'auth_required'].includes(plan.status) && connected;
              return (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  canPause={data.canEdit && canPause}
                  canResume={data.canEdit && canResume}
                  busy={changeStatus.isPending && changeStatus.variables?.plan.id === plan.id}
                  onStatus={(status) => changeStatus.mutate({ plan, status })}
                />
              );
            })}
          </div>
        ) : null}
      </PlanGate>
      {connection ? <SellerConnectionModal connection={connection} onClose={() => setConnection(null)} /> : null}
      {newPlan && data ? <SupplyPlanForm connections={data.connections} intervalMinutes={data.intervalMinutes} onClose={() => setNewPlan(false)} /> : null}
    </>
  );
}

function PlanCard({
  plan,
  canPause,
  canResume,
  busy,
  onStatus,
}: {
  plan: SupplyPlan;
  canPause: boolean;
  canResume: boolean;
  busy: boolean;
  onStatus: (status: 'paused' | 'waiting') => void;
}) {
  const t = useT('supply');
  const f = useFormat();
  return (
    <Card>
      <CardHeader
        title={plan.storeTitle}
        subtitle={`${f.date(plan.from)} – ${f.date(plan.to)}`}
        icon={plan.status === 'booked' ? <CheckCircle2 className="h-5 w-5" /> : <CalendarClock className="h-5 w-5" />}
        tone={STATUS_TONE[plan.status]}
        actions={
          <>
            <Badge tone={STATUS_TONE[plan.status]} dot>{t(`status.${plan.status}`)}</Badge>
            {canPause ? <Button size="sm" variant="outline" icon={<Ban className="h-3.5 w-3.5" />} onClick={() => onStatus('paused')} loading={busy}>{t('pause')}</Button> : null}
            {canResume ? <Button size="sm" variant="outline" icon={<Play className="h-3.5 w-3.5" />} onClick={() => onStatus('waiting')} loading={busy}>{t('resume')}</Button> : null}
          </>
        }
      />
      <CardBody>
        <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-3 text-xs">
          {plan.lastCheckedAt ? <div><dt className="text-muted">{t('lastCheck')}</dt><dd className="mt-1 tnum text-ink">{f.dateTime(plan.lastCheckedAt)}</dd></div> : null}
          {plan.status === 'waiting' && plan.nextCheckAt ? <div><dt className="text-muted">{t('nextCheck')}</dt><dd className="mt-1 tnum text-ink">{f.dateTime(plan.nextCheckAt)}</dd></div> : null}
          {plan.slotAt ? (
            <div>
              <dt className="text-muted">{t(plan.status === 'booked' ? 'bookedAt' : 'selectedSlot')}</dt>
              <dd className={`mt-1 tnum font-semibold ${plan.status === 'booked' ? 'text-brand-ink' : 'text-ink'}`}>
                {f.dateTime(plan.slotAt)}
              </dd>
            </div>
          ) : null}
          {plan.invoiceCode || plan.invoiceId ? <div><dt className="text-muted">{t('invoice')}</dt><dd className="mt-1 tnum text-ink">{plan.invoiceCode || plan.invoiceId}</dd></div> : null}
        </dl>
        {plan.status === 'uncertain' ? <p className="mb-4 rounded-xl border border-warn/25 bg-warn/5 p-3 text-sm text-warn-ink">{t('uncertainHint')}</p> : null}
        {plan.lastError ? <p role="status" className="mb-4 break-words text-sm text-warn-ink">{plan.lastError}</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[430px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="pb-2 font-medium">{t('items')}</th>
                <th className="pb-2 pr-4 text-right font-medium">{t('quantity')}</th>
                <th className="pb-2 text-right font-medium">{t('price')}</th>
              </tr>
            </thead>
            <tbody>
              {plan.items.map((item) => (
                <tr key={item.skuId} className="border-b border-line/60 last:border-0">
                  <td className="py-3 pr-4"><ProductCell title={item.title} subtitle={item.sku} imageUrl={item.imageUrl} size={34} /></td>
                  <td className="tnum py-3 pr-4 text-right font-semibold">{f.num(item.quantity)}</td>
                  <td className="tnum whitespace-nowrap py-3 text-right">{f.money(item.purchasePrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {plan.invoiceId ? <Link to="/shipments" className="focusable mt-4 inline-flex rounded-lg text-sm font-semibold text-brand-ink hover:underline">{t('viewShipment')}</Link> : null}
      </CardBody>
    </Card>
  );
}
