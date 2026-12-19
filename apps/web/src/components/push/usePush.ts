import { useCallback, useEffect, useState } from 'react';
import { registerNamespace } from '@/i18n';
import { disablePush, enablePush, getPushState, sendTestPush, type PushState } from '@/lib/push';

registerNamespace('push', {
  uz: {
    title: 'Telefonga bildirishnoma',
    hint: 'Sotuv, bekor qilish va qaytarish haqida xabar telefon ekranining tepasidan ovoz bilan chiqadi — Telegramdan tashqari. Har qurilmada alohida yoqiladi.',
    on: 'Shu qurilmada yoqilgan',
    off: 'O‘chiq',
    blocked: 'Bloklangan',
    enable: 'Yoqish',
    disable: 'O‘chirish',
    test: 'Sinov xabari',
    enabled: 'Bildirishnomalar yoqildi — sinov xabari yuborildi',
    disabled: 'Bu qurilmada o‘chirildi',
    testSent: 'Sinov xabari yuborildi — telefonga qarang',
    testNone: 'Xabar yetib bormadi: bu qurilma ulanmagan. «O‘chirish», keyin «Yoqish»ni bosing',
    denied:
      'Bildirishnomalar bloklangan. Telefon sozlamalari → Ilovalar → SavdoIQ (yoki brauzer) → Bildirishnomalar → Ruxsat bering, keyin sahifani yangilang.',
    unsupported: 'Bu brauzer push xabarlarni qo‘llamaydi. SavdoIQ ilovasida yoki Chrome brauzerida oching.',
    unsupportedIos: 'iPhone’da: Safari’da «Ulashish → Bosh ekranga qo‘shish», keyin SavdoIQ’ni bosh ekrandan oching.',
    unconfigured: 'Serverda hali sozlanmagan',
    error: 'Yoqib bo‘lmadi',
    'prompt.title': 'Sotuv bo‘lganda telefoningizga xabar kelsinmi?',
    'prompt.hint': 'Ekranning tepasidan, ovoz bilan — Telegramni ochmasdan ham darhol bilasiz.',
    'prompt.later': 'Keyinroq',
  },
  ru: {
    title: 'Уведомления на телефон',
    hint: 'О продаже, отмене и возврате — всплывающее уведомление со звуком вверху экрана, в дополнение к Telegram. Включается на каждом устройстве отдельно.',
    on: 'Включено на этом устройстве',
    off: 'Выключено',
    blocked: 'Заблокировано',
    enable: 'Включить',
    disable: 'Выключить',
    test: 'Тестовое уведомление',
    enabled: 'Уведомления включены — отправлено тестовое',
    disabled: 'Выключено на этом устройстве',
    testSent: 'Тестовое уведомление отправлено — проверьте телефон',
    testNone: 'Не доставлено: устройство не подключено. Нажмите «Выключить», затем «Включить»',
    denied:
      'Уведомления заблокированы. Настройки телефона → Приложения → SavdoIQ (или браузер) → Уведомления → Разрешить, затем обновите страницу.',
    unsupported: 'Этот браузер не поддерживает push. Откройте в приложении SavdoIQ или в Chrome.',
    unsupportedIos: 'На iPhone: в Safari «Поделиться → На экран „Домой“», затем откройте SavdoIQ с экрана.',
    unconfigured: 'Ещё не настроено на сервере',
    error: 'Не удалось включить',
    'prompt.title': 'Присылать уведомление о продаже на телефон?',
    'prompt.hint': 'Сверху экрана, со звуком — узнаете сразу, даже не открывая Telegram.',
    'prompt.later': 'Позже',
  },
  en: {
    title: 'Phone notifications',
    hint: 'Sales, cancellations and returns pop up at the top of the screen with sound, in addition to Telegram. Enabled per device.',
    on: 'On for this device',
    off: 'Off',
    blocked: 'Blocked',
    enable: 'Turn on',
    disable: 'Turn off',
    test: 'Test notification',
    enabled: 'Notifications on — a test was sent',
    disabled: 'Turned off on this device',
    testSent: 'Test sent — check your phone',
    testNone: 'Not delivered: this device is not connected. Turn off, then on again',
    denied:
      'Notifications are blocked. Phone settings → Apps → SavdoIQ (or the browser) → Notifications → Allow, then reload the page.',
    unsupported: 'This browser does not support push. Open in the SavdoIQ app or in Chrome.',
    unsupportedIos: 'On iPhone: in Safari tap Share → Add to Home Screen, then open SavdoIQ from the home screen.',
    unconfigured: 'Not set up on the server yet',
    error: 'Could not turn on',
    'prompt.title': 'Get a phone notification when you make a sale?',
    'prompt.hint': 'At the top of the screen, with sound — know right away without opening Telegram.',
    'prompt.later': 'Later',
  },
});

/** Shu qurilmadagi push holati va boshqaruvi */
export function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void getPushState()
      .then((s) => {
        if (alive) setState(s);
      })
      .catch(() => {
        if (alive) setState('unsupported');
      });
    return () => {
      alive = false;
    };
  }, []);

  /** Yoqadi va darhol sinov xabarini yuboradi — sotuvchi ovozni eshitib ko'rsin */
  const enable = useCallback(async (): Promise<PushState> => {
    setBusy(true);
    try {
      const next = await enablePush();
      setState(next);
      if (next === 'on') await sendTestPush().catch(() => 0);
      return next;
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async (): Promise<PushState> => {
    setBusy(true);
    try {
      const next = await disablePush();
      setState(next);
      return next;
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, enable, disable };
}
