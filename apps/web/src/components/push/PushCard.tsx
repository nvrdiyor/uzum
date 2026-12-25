import { useState } from 'react';
import { BellRing, Send } from '@/components/icons';
import { Badge, Button, toast } from '@/components/ui';
import { useT } from '@/i18n';
import { isIos, sendTestPush } from '@/lib/push';
import { cn } from '@/lib/utils';
import { usePush } from './usePush';

function errMessage(err: unknown): string | undefined {
  return err instanceof Error ? err.message : undefined;
}

/** Sozlamalar → Bildirishnomalar: shu qurilmaga push (telefon ekrani tepasidan, ovoz bilan) */
export function PushCard({ description }: { description?: string } = {}) {
  const t = useT('push');
  const { state, busy, enable, disable } = usePush();
  const [testing, setTesting] = useState(false);

  const on = state === 'on';
  const hint =
    state === 'denied'
      ? t('denied')
      : state === 'unsupported'
        ? isIos()
          ? t('unsupportedIos')
          : t('unsupported')
        : state === 'unconfigured'
          ? t('unconfigured')
          : description ?? t('hint');

  const turnOn = async () => {
    try {
      const next = await enable();
      if (next === 'on') toast.success(t('enabled'));
      else if (next === 'denied') toast.error(t('blocked'), t('denied'));
    } catch (err) {
      toast.error(t('error'), errMessage(err));
    }
  };

  const turnOff = async () => {
    try {
      await disable();
      toast.success(t('disabled'));
    } catch (err) {
      toast.error(t('error'), errMessage(err));
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const sent = await sendTestPush();
      if (sent > 0) toast.success(t('testSent'));
      else toast.error(t('testNone'));
    } catch (err) {
      toast.error(t('error'), errMessage(err));
    } finally {
      setTesting(false);
    }
  };

  return (
    /*
     * Telefonda tugmalar matn ostiga tushadi — yonma-yon qo'yilganda matn
     * tor ustunga siqilib, har so'z alohida qatorga tushardi
     */
    <div
      className={cn(
        'flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between',
        on ? 'border-brand/25 bg-brand/5' : state === 'denied' ? 'border-warn/25 bg-warn/10' : 'border-line bg-surface',
      )}
    >
      <div className="flex min-w-0 items-start gap-3 sm:flex-1">
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            state === 'denied' ? 'bg-warn/10 text-warn-ink' : 'bg-brand/10 text-brand-ink',
          )}
        >
          <BellRing className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            {t('title')}
            {state === 'on' || state === 'off' || state === 'denied' ? (
              <Badge tone={on ? 'brand' : state === 'denied' ? 'warn' : 'muted'} dot className="whitespace-nowrap">
                {on ? t('on') : state === 'denied' ? t('blocked') : t('off')}
              </Badge>
            ) : null}
          </p>
          <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">{hint}</p>
        </div>
      </div>
      {state === 'off' ? (
        <div className="pl-[52px] sm:shrink-0 sm:pl-0">
          <Button size="sm" icon={<BellRing className="h-3.5 w-3.5" />} loading={busy} onClick={() => void turnOn()}>
            {t('enable')}
          </Button>
        </div>
      ) : on ? (
        <div className="flex flex-wrap items-center gap-2 pl-[52px] sm:shrink-0 sm:pl-0">
          <Button size="sm" variant="soft" icon={<Send className="h-3.5 w-3.5" />} loading={testing} onClick={() => void test()}>
            {t('test')}
          </Button>
          <Button size="sm" variant="ghost" loading={busy} onClick={() => void turnOff()}>
            {t('disable')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
