import { useState } from 'react';
import { BellRing, X } from '@/components/icons';
import { Button, Card, toast } from '@/components/ui';
import { useT } from '@/i18n';
import { usePush } from './usePush';

const DISMISS_KEY = 'sq-push-prompt-dismissed';

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
    // "Keyinroq" — 14 kundan keyin yana bir marta so'raladi
    return at > 0 && Date.now() - at < 14 * 86_400_000;
  } catch {
    return false;
  }
}

/**
 * Boshqaruv paneli tepasida: push hali yoqilmagan va ruxsat so'ralmagan
 * qurilmada bir marta taklif. Yoqilgandan, rad etilgandan yoki "Keyinroq"dan
 * keyin ko'rinmaydi.
 */
export function PushPrompt() {
  const t = useT('push');
  const { state, busy, enable } = usePush();
  const [hidden, setHidden] = useState(dismissedRecently);

  const permissionAsked = typeof Notification !== 'undefined' && Notification.permission !== 'default';
  if (hidden || state !== 'off' || permissionAsked) return null;

  const later = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // jim
    }
    setHidden(true);
  };

  const turnOn = async () => {
    try {
      const next = await enable();
      if (next === 'on') toast.success(t('enabled'));
      else if (next === 'denied') toast.error(t('blocked'), t('denied'));
    } catch (err) {
      toast.error(t('error'), err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <Card tone="info" className="p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="icon-tile h-10 w-10 rounded-xl [&_svg]:h-5 [&_svg]:w-5" aria-hidden>
          <BellRing />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">{t('prompt.title')}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">{t('prompt.hint')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" icon={<BellRing className="h-3.5 w-3.5" />} loading={busy} onClick={() => void turnOn()}>
            {t('enable')}
          </Button>
          <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={later}>
            {t('prompt.later')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
