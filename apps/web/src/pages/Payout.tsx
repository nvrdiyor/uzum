import { useEffect, useState } from 'react';
import { CashForecast } from '@/components/finance/CashForecast';
import { useSeesMoney } from '@/lib/view';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  HelpCircle,
  Info,
  Receipt,
  Settings2,
  Zap,
} from '@/components/icons';
import {
  PAYOUT_MODES,
  SCHEDULE_FEE,
  type PayoutCalendarResponse,
  type PayoutCheck,
  type PayoutDay,
  type PayoutMode,
  type PayoutOrder,
  type PayoutOrderState,
  type PayoutHistoryRow,
  type PayoutPlanDay,
  type PayoutRulesRequest,
} from '@savdoiq/shared';
import { api } from '@/lib/api';
import { usePeriodQuery } from '@/store/ui';
import { useSession } from '@/store/session';
import { registerNamespace, useFormat, useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { BarsChart, ChartCard, CHART_COLORS } from '@/components/charts';
import { PayoutHero } from '@/components/finance/PayoutHero';
import { DataFreshness } from '@/components/trust/DataFreshness';
import {
  Amount,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  PlanGate,
  Segmented,
  Select,
  SkeletonRows,
  Toggle,
  toast,
} from '@/components/ui';

registerNamespace('payout', {
  uz: {
    title: 'Pul kalendari',
    subtitle: 'Qaysi summa qaysi kuni yechib olish uchun ochiladi',
    'hero.available': 'Yechib olish mumkin',
    'hero.noNext': 'Yaqin kunlarda ochiladigan buyurtma yo‘q',
    'kpi.unlocked': 'Ochilgan',
    'kpi.unlockedHint': 'Yechib olish mumkin: xizmat to‘lovlari ayirilgan',
    'kpi.unlockedHintWithdrawn': 'Xizmat to‘lovlari va yechib olingan {amount} ayirilgan',
    'kpi.pending': 'Kutilmoqda',
    'kpi.pendingHint': 'Qabul sanasidan {n} kun o‘tishi kerak',
    'kpi.next': 'Eng yaqin ochilish',
    'kpi.charges': 'Xizmat to‘lovlari',
    'kpi.chargesHint': 'Logistika, reklama va saqlash — davr ichida',
    'chart.title': 'Pul qaysi kuni ochiladi',
    'chart.subtitle': 'Har bir ustun — o‘sha kuni yechib olish uchun ochiladigan summa',
    'chart.unlocked': 'Ochilgan',
    'chart.pending': 'Kutilmoqda',
    'chart.empty': 'Ko‘rsatadigan kun yo‘q',
    'cal.title': 'Ochilish jadvali',
    'cal.subtitle': 'Faqat hali kelmagan pul — yechib olingani ro‘yxatdan chiqadi',
    'cal.count': '{n} ta buyurtma',
    'cal.transitHint': 'Sotilgan, xaridor hali qabul qilmagan. Qabul qilingach {n} kundan keyin ochiladi',
    'state.unlocked': 'Ochilgan',
    'state.waiting': 'Kutilmoqda',
    'state.transit': 'Yo‘lda',
    'ord.title': 'Buyurtmalar bo‘yicha',
    'ord.subtitle': 'Sotilgan buyurtma shu yerga qo‘shiladi, puli yechib olingach chiqib ketadi',
    'ord.days': '{n} kun',
    'ord.hours': '{n} soat',
    'ord.ready': 'Tayyor',
    'ord.all': 'Hammasi',
    'ord.payOn': 'To‘lov: {date}',
    'ord.unlockOn': 'Ochiladi: {date}',
    'ord.overdue': 'Uzum hali ochmagan',
    'ord.overdueHint': '10 kunlik muddat o‘tgan, lekin Uzum pulni hali chiqarmagan — eng yaqin to‘lovga kirmaydi, keyingisiga o‘tadi',
    'ord.soldOn': 'Sotilgan: {date}',
    'ord.none': 'Bu holatda buyurtma yo‘q',
    'list.more': 'Yana {n} ta ko‘rsatish',
    'list.less': 'Yig‘ish',
    'inst.title': 'Tezkor yechib olish',
    'inst.subtitle': 'Uzum shartlari bo‘yicha — {n} kunni kutmasdan yechish mumkinmi',
    'inst.yes': 'Shartlar bajarilgan',
    'inst.no': 'Shartlar bajarilmagan',
    'inst.maybe': 'To‘liq aytib bo‘lmaydi',
    'inst.maybeHint': 'Bizga ko‘rinadigan shartlar bajarilgan, lekin ikkitasini faqat Uzum biladi',
    'inst.auto':
      'Ertaroq yechib olishni Uzumning o‘zi avtomatik beradi: hammaga emas va har doim ham butun summaga emas. Uni qo‘lda yoqib ham, qo‘llab-quvvatlash orqali qo‘shtirib ham bo‘lmaydi. Bu yerdagi shartlar — taxminiy; aniq summani Uzum kabinetidagi «Ertaroq yechib olish» ko‘rsatadi.',
    'inst.fee': 'Xizmat haqi {n}%',
    'inst.feeFree': 'Xizmat haqi 0% · {date} gacha',
    'chk.no_debt': 'Marketpleys oldida qarzdorlik yo‘q',
    'chk.not_blocked': 'Hisob bloklanmagan',
    'chk.age_60d': 'Platformada 2 oydan ortiq',
    'chk.stable_sales': 'Barqaror savdo',
    'chk.no_anomaly': 'Savdo dinamikasida anomaliya yo‘q',
    'chk.antifraud': 'Qo‘shimcha antifrod cheklovlari',
    'empty.title': 'Kutilayotgan pul yo‘q',
    'empty.hint': 'Yangi sotuv bo‘lganda shu yerda ko‘rinadi',
    'plan.title': 'To‘lov jadvali',
    'plan.subtitle': 'Keyingi to‘lovlar: Uzum pulni jadval kunining boshida, soat 00:00 da o‘tkazadi',
    'plan.date': 'To‘lov sanasi',
    'plan.amount': 'Summa',
    'plan.net': 'Qo‘lga tegadi',
    'plan.orders': 'Buyurtma',
    'mode.daily': 'Har ish kuni',
    'mode.weekly': 'Har hafta: 7, 14, 21, 28',
    'mode.biweekly': '2 haftada: 7 va 21',
    'mode.monthly': 'Oyiga bir marta: 7-sanada',
    'plan.fee': 'Jadval haqi {n}%',
    'plan.today': 'Bugun tushadi',
    'plan.inDays': '{n} kundan keyin',
    'plan.deducted': 'Buyurtmalar {gross}, Uzum ushlagan xizmat to‘lovlari −{v}',
    'plan.hint': 'To‘lov = shu kungacha ochilgan buyurtmalar (sotuv − komissiya) minus Uzum ushlagan xizmat to‘lovlari. Summalar taxminiy: Uzum to‘lov kunigacha ushlaydigan yangi to‘lovlar va yo‘ldagi buyurtmalar hali hisobga kirmagan.',
    'plan.until': '{date} gacha qabul qilingan buyurtmalar',
    'plan.none': 'Hozircha bu sanaga ochiladigan buyurtma yo‘q',
    'plan.transit': 'Yo‘lda yana {n} ta buyurtma (≈{v}): {date} gacha qabul qilinsa shu to‘lovga qo‘shiladi',
    'plan.transitPlus': '+ ≈{v} yo‘ldagilardan',
    'plan.estimate': 'Taxminan',
    'hist.title': 'To‘lovlar tarixi',
    'hist.subtitle': 'Uzum kabinetidagi to‘lovlar — haqi bilan',
    'hist.scheduled': 'Jadval bo‘yicha',
    'hist.early': 'Erta yechish',
    'hist.earlier': 'Oldingi to‘lovlar (jami)',
    'hist.fee': 'haq {fee} · hisobga {net}',
    'hist.total': 'Hisobingizga tushgan jami',
    'hist.empty': 'Hali to‘lov bo‘lmagan',
    'hist.note': 'Uzum API’da to‘lovlar tarixi yo‘q — ro‘yxat yechib olingan summa o‘zgarishidan tuziladi.',
    'kpi.transit': 'Yo‘lda',
    'kpi.transitHint': 'Xaridorga yetmagan — qabul qilingach 10 kun sanaladi',
    'plan.switchHere': 'Yangi jadval',
    'plan.empty': 'Oldinda turgan to‘lov yo‘q',
    'plan.emptyHint': 'Yangi buyurtma qabul qilingach, bu yerda to‘lov sanasi paydo bo‘ladi',
    'plan.assumed': 'Sanalar standart jadval bo‘yicha taxmin qilingan.',
    'sched.edit': 'Jadvalni sozlash',
    'sched.title': 'To‘lov jadvalini sozlash',
    'sched.subtitle': 'Uzum kabinetida qaysi variant belgilangan bo‘lsa, shuni tanlang',
    'sched.why': 'Uzum to‘lov jadvalini API orqali bermaydi — biz uni kalitdan o‘qiy olmaymiz. Shu sababli bir marta o‘zingiz belgilaysiz, keyin butun kalendar shu bo‘yicha hisoblanadi.',
    'sched.unconfirmed': 'Jadval tasdiqlanmagan — hisob standart «{mode}» bo‘yicha ketyapti. Kabinetdagi variantni belgilang.',
    'sched.pending': '{date} dan: {mode}',
    'sched.pendingHint': 'Shu sanagacha eski jadval ishlaydi',
    'sched.hasSwitch': 'Jadval kelajakda o‘zgaradi',
    'sched.switchHint': 'Uzum jadvalni darhol almashtirmaydi: kabinetda «… dan amal qiladi» deb turadi. O‘sha sanani yozing — belgilangan kuni hisob o‘zi o‘tadi.',
    'sched.newMode': 'Yangi jadval',
    'sched.from': 'Amal qilish sanasi',
    'sched.save': 'Saqlash',
    'sched.cancel': 'Bekor qilish',
    'sched.saved': 'Jadval saqlandi',
    'sched.free': 'haqsiz',
    note: 'Bu hisob Uzum shartlari asosida qurilgan. Yakuniy raqam har doim Uzum kabinetida — farq bo‘lsa ayting, qoidani moslaymiz.',
  },
  ru: {
    title: 'Календарь выплат',
    subtitle: 'Какая сумма и когда открывается к выводу',
    'hero.available': 'Можно вывести',
    'hero.noNext': 'В ближайшие дни ничего не открывается',
    'kpi.unlocked': 'Доступно',
    'kpi.unlockedHint': 'Можно вывести: платежи за услуги вычтены',
    'kpi.unlockedHintWithdrawn': 'Вычтены платежи за услуги и выведенные {amount}',
    'kpi.pending': 'Ожидает',
    'kpi.pendingHint': 'Нужно {n} дней с даты получения',
    'kpi.next': 'Ближайшее открытие',
    'kpi.charges': 'Платежи за услуги',
    'kpi.chargesHint': 'Логистика, реклама и хранение — за период',
    'chart.title': 'Когда открываются деньги',
    'chart.subtitle': 'Каждый столбец — сумма, открывающаяся к выводу в этот день',
    'chart.unlocked': 'Открыто',
    'chart.pending': 'Ожидается',
    'chart.empty': 'Нет дней для показа',
    'cal.title': 'График открытия',
    'cal.subtitle': 'Только деньги, которые ещё не пришли — выведенное уходит из списка',
    'cal.count': 'заказов: {n}',
    'cal.transitHint': 'Продано, покупатель ещё не получил. Откроется через {n} дн. после получения',
    'state.unlocked': 'Открыто',
    'state.waiting': 'Ожидает',
    'state.transit': 'В пути',
    'ord.title': 'По заказам',
    'ord.subtitle': 'Проданный заказ появляется здесь и уходит из списка после вывода денег',
    'ord.days': '{n} дн',
    'ord.hours': '{n} ч',
    'ord.ready': 'Готово',
    'ord.all': 'Все',
    'ord.payOn': 'Выплата: {date}',
    'ord.unlockOn': 'Откроется: {date}',
    'ord.overdue': 'Uzum ещё не открыл',
    'ord.overdueHint': '10 дней прошло, но Uzum ещё не выпустил деньги — в ближайшую выплату не войдут, перейдут в следующую',
    'ord.soldOn': 'Продан: {date}',
    'ord.none': 'В этом статусе заказов нет',
    'list.more': 'Показать ещё {n}',
    'list.less': 'Свернуть',
    'inst.title': 'Мгновенный вывод',
    'inst.subtitle': 'По условиям Uzum — можно ли вывести не дожидаясь {n} дней',
    'inst.yes': 'Условия выполнены',
    'inst.no': 'Условия не выполнены',
    'inst.maybe': 'Точно сказать нельзя',
    'inst.maybeHint': 'Видимые нам условия выполнены, но два известны только Uzum',
    'inst.auto':
      'Досрочный вывод Uzum открывает сам и автоматически: не всем и не всегда на всю сумму. Включить его вручную или через поддержку нельзя. Условия здесь — ориентир; точную сумму показывает «Вывести досрочно» в кабинете Uzum.',
    'inst.fee': 'Комиссия {n}%',
    'inst.feeFree': 'Комиссия 0% · до {date}',
    'chk.no_debt': 'Нет задолженности перед маркетплейсом',
    'chk.not_blocked': 'Аккаунт не заблокирован',
    'chk.age_60d': 'На платформе более 2 месяцев',
    'chk.stable_sales': 'Стабильные продажи',
    'chk.no_anomaly': 'Нет аномалий в динамике продаж',
    'chk.antifraud': 'Дополнительные антифрод-ограничения',
    'empty.title': 'Ожидаемых денег нет',
    'empty.hint': 'Новая продажа появится здесь',
    'plan.title': 'График выплат',
    'plan.subtitle': 'Ближайшие выплаты: Uzum переводит деньги в начале дня графика, в 00:00',
    'plan.date': 'Дата выплаты',
    'plan.amount': 'Сумма',
    'plan.net': 'К получению',
    'plan.orders': 'Заказов',
    'mode.daily': 'Каждый рабочий день',
    'mode.weekly': 'Еженедельно: 7, 14, 21, 28',
    'mode.biweekly': 'Раз в 2 недели: 7 и 21',
    'mode.monthly': 'Раз в месяц: 7 числа',
    'plan.fee': 'Комиссия графика {n}%',
    'plan.today': 'Поступит сегодня',
    'plan.inDays': 'Через {n} дн',
    'plan.deducted': 'Заказы {gross}, удержано Uzum за услуги −{v}',
    'plan.hint': 'Выплата = открытые к этой дате заказы (продажа − комиссия) минус удержанные Uzum платежи за услуги. Суммы ориентировочные: новые удержания до дня выплаты и заказы в пути ещё не учтены.',
    'plan.until': 'Заказы, полученные до {date}',
    'plan.none': 'Пока нет заказов, которые откроются к этой дате',
    'plan.transit': 'В пути ещё {n} заказ(ов) (≈{v}): если их получат до {date}, они войдут в эту выплату',
    'plan.transitPlus': '+ ≈{v} из заказов в пути',
    'plan.estimate': 'Примерно',
    'hist.title': 'История выплат',
    'hist.subtitle': 'Выплаты как в кабинете Uzum — с комиссией',
    'hist.scheduled': 'По графику',
    'hist.early': 'Досрочный вывод',
    'hist.earlier': 'Предыдущие выплаты (всего)',
    'hist.fee': 'комиссия {fee} · на счёт {net}',
    'hist.total': 'Всего поступило на счёт',
    'hist.empty': 'Выплат ещё не было',
    'hist.note': 'В API Uzum нет истории выплат — список строится по изменению выведенной суммы.',
    'kpi.transit': 'В пути',
    'kpi.transitHint': 'Не дошли до покупателя — после получения отсчитываются 10 дней',
    'plan.switchHere': 'Новый график',
    'plan.empty': 'Предстоящих выплат нет',
    'plan.emptyHint': 'Когда покупатель получит новый заказ, здесь появится дата выплаты',
    'plan.assumed': 'Даты рассчитаны по графику по умолчанию.',
    'sched.edit': 'Настроить график',
    'sched.title': 'Настройка графика выплат',
    'sched.subtitle': 'Выберите тот вариант, который стоит в кабинете Uzum',
    'sched.why': 'Uzum не отдаёт график выплат через API — прочитать его по ключу невозможно. Поэтому вы указываете его один раз, и весь календарь считается по нему.',
    'sched.unconfirmed': 'График не подтверждён — расчёт идёт по варианту «{mode}» по умолчанию. Укажите тот, что в кабинете.',
    'sched.pending': 'С {date}: {mode}',
    'sched.pendingHint': 'До этой даты работает прежний график',
    'sched.hasSwitch': 'График изменится в будущем',
    'sched.switchHint': 'Uzum меняет график не сразу: в кабинете стоит «действует с …». Укажите эту дату — в нужный день расчёт переключится сам.',
    'sched.newMode': 'Новый график',
    'sched.from': 'Действует с',
    'sched.save': 'Сохранить',
    'sched.cancel': 'Отмена',
    'sched.saved': 'График сохранён',
    'sched.free': 'без комиссии',
    note: 'Расчёт построен на условиях Uzum. Итоговая цифра всегда в кабинете — если есть расхождение, скажите, скорректируем правило.',
  },
  en: {
    title: 'Payout calendar',
    subtitle: 'Which amount unlocks for withdrawal, and when',
    'hero.available': 'Available to withdraw',
    'hero.noNext': 'Nothing unlocks in the coming days',
    'kpi.unlocked': 'Available',
    'kpi.unlockedHint': 'Available to withdraw: service fees deducted',
    'kpi.unlockedHintWithdrawn': 'Service fees and {amount} already withdrawn are deducted',
    'kpi.pending': 'Pending',
    'kpi.pendingHint': 'Needs {n} days from the acceptance date',
    'kpi.next': 'Next unlock',
    'kpi.charges': 'Service charges',
    'kpi.chargesHint': 'Logistics, ads and storage — in the period',
    'chart.title': 'When the money unlocks',
    'chart.subtitle': 'Each bar is the amount that becomes withdrawable that day',
    'chart.unlocked': 'Unlocked',
    'chart.pending': 'Pending',
    'chart.empty': 'Nothing to show yet',
    'cal.title': 'Unlock schedule',
    'cal.subtitle': 'Only money still to come — withdrawn amounts drop off the list',
    'cal.count': '{n} orders',
    'cal.transitHint': 'Sold, not yet accepted by the buyer. Unlocks {n} days after acceptance',
    'state.unlocked': 'Unlocked',
    'state.waiting': 'Waiting',
    'state.transit': 'In transit',
    'ord.title': 'By order',
    'ord.subtitle': 'A sold order appears here and leaves the list once its money is withdrawn',
    'ord.days': '{n} d',
    'ord.hours': '{n} h',
    'ord.ready': 'Ready',
    'ord.all': 'All',
    'ord.payOn': 'Payout: {date}',
    'ord.unlockOn': 'Unlocks: {date}',
    'ord.overdue': 'Not yet released by Uzum',
    'ord.overdueHint': 'The 10-day hold has passed but Uzum has not released the money yet — it moves to the following payout',
    'ord.soldOn': 'Sold: {date}',
    'ord.none': 'No orders in this state',
    'list.more': 'Show {n} more',
    'list.less': 'Show less',
    'inst.title': 'Instant withdrawal',
    'inst.subtitle': 'Per Uzum terms — can you withdraw without waiting {n} days',
    'inst.yes': 'Conditions met',
    'inst.no': 'Conditions not met',
    'inst.maybe': 'Cannot say for sure',
    'inst.maybeHint': 'What we can see is fine, but two conditions are known only to Uzum',
    'inst.auto':
      'Uzum grants early withdrawal on its own, automatically — not to every seller and not always for the full amount. It cannot be turned on manually or through support. The conditions here are a guide; the exact amount is shown under “Withdraw early” in your Uzum cabinet.',
    'inst.fee': 'Fee {n}%',
    'inst.feeFree': 'Fee 0% · until {date}',
    'chk.no_debt': 'No debt to the marketplace',
    'chk.not_blocked': 'Account not blocked',
    'chk.age_60d': 'More than 2 months on the platform',
    'chk.stable_sales': 'Stable sales',
    'chk.no_anomaly': 'No anomalies in sales dynamics',
    'chk.antifraud': 'Additional antifraud limits',
    'empty.title': 'No money pending',
    'empty.hint': 'A new sale will show up here',
    'plan.title': 'Payout schedule',
    'plan.subtitle': 'Upcoming payouts: Uzum transfers at the start of the schedule day, 00:00',
    'plan.date': 'Payout date',
    'plan.amount': 'Amount',
    'plan.net': 'You receive',
    'plan.orders': 'Orders',
    'mode.daily': 'Every business day',
    'mode.weekly': 'Weekly: 7, 14, 21, 28',
    'mode.biweekly': 'Every 2 weeks: 7 and 21',
    'mode.monthly': 'Monthly: on the 7th',
    'plan.fee': 'Schedule fee {n}%',
    'plan.today': 'Arrives today',
    'plan.inDays': 'In {n} days',
    'plan.deducted': 'Orders {gross}, service fees held by Uzum −{v}',
    'plan.hint': 'Payout = orders unlocked by that date (sale − commission) minus service fees held by Uzum. Amounts are estimates: fees charged before the payout day and orders in transit are not included yet.',
    'plan.until': 'Orders accepted through {date}',
    'plan.none': 'No orders unlock for this date yet',
    'plan.transit': '{n} more order(s) in transit (≈{v}): they join this payout if accepted by {date}',
    'plan.transitPlus': '+ ≈{v} from orders in transit',
    'plan.estimate': 'Approx.',
    'hist.title': 'Payout history',
    'hist.subtitle': 'Payouts as shown in the Uzum cabinet, fee included',
    'hist.scheduled': 'Scheduled',
    'hist.early': 'Early withdrawal',
    'hist.earlier': 'Earlier payouts (total)',
    'hist.fee': 'fee {fee} · received {net}',
    'hist.total': 'Total received',
    'hist.empty': 'No payouts yet',
    'hist.note': 'Uzum API has no payout history — this list is built from changes in the withdrawn total.',
    'kpi.transit': 'In transit',
    'kpi.transitHint': 'Not delivered yet — the 10-day hold starts on acceptance',
    'plan.switchHere': 'New schedule',
    'plan.empty': 'No upcoming payouts',
    'plan.emptyHint': 'Once a new order is accepted, its payout date appears here',
    'plan.assumed': 'Dates are based on the default schedule.',
    'sched.edit': 'Configure schedule',
    'sched.title': 'Payout schedule settings',
    'sched.subtitle': 'Pick the option that is selected in your Uzum cabinet',
    'sched.why': 'Uzum does not expose the payout schedule through its API, so we cannot read it from your key. You set it once and the whole calendar follows it.',
    'sched.unconfirmed': 'Schedule not confirmed — the calculation uses the default “{mode}”. Pick the one from your cabinet.',
    'sched.pending': 'From {date}: {mode}',
    'sched.pendingHint': 'The previous schedule applies until then',
    'sched.hasSwitch': 'The schedule changes later',
    'sched.switchHint': 'Uzum does not switch immediately — the cabinet says “effective from …”. Enter that date and the calculation flips itself on the day.',
    'sched.newMode': 'New schedule',
    'sched.from': 'Effective from',
    'sched.save': 'Save',
    'sched.cancel': 'Cancel',
    'sched.saved': 'Schedule saved',
    'sched.free': 'no fee',
    note: 'This is computed from Uzum’s terms, not taken from Uzum. The authoritative figure is always in the cabinet — tell us if it differs and we will adjust the rule.',
  },
});

export default function Payout() {
  const seesMoney = useSeesMoney();
  const scope = useSession(s => [s.me?.user.id, s.me?.company?.id].join(':'));
  const t = useT('payout');
  const f = useFormat();
  const q = usePeriodQuery();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['payout', q],
    queryFn: () => api.get<PayoutCalendarResponse>('/payout', q),
  });

  const hold = data?.rules.holdDays ?? 10;
  const [editing, setEditing] = useState(false);
  /*
   * Jadvalni faqat egasi va menejer o'zgartira oladi — server ham shunday.
   * Kuzatuvchiga tugmani ko'rsatib, formani to'ldirgandan keyin 403 berish
   * ochiqdan-ochiq vaqtini olish bo‘lardi.
   */
  const canEdit = useSession((st) => st.me?.company?.role !== 'viewer');

  // Ma'lumot yangiligi — kalendar sinxrondagi buyurtmalardan quriladi, eski bo'lsa sanalar ham siljiydi
  const header = (
    <PageHeader
      icon={<CalendarClock className="h-5 w-5" />}
      title={t('title')}
      description={t('subtitle')}
      meta={<DataFreshness />}
    />
  );

  if (isError) {
    return (
      <>
        {header}
        <Card>
          <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => void refetch()} />
        </Card>
      </>
    );
  }

  return (
    <>
      {header}

      <PlanGate feature="unit_economics">
        {/* To'rtta kartochka o'rniga bitta bosh blok: tayyor pul, eng yaqin ochilish, qulfdagi pul */}
        <PayoutHero totals={data?.totals} hold={hold} loading={isLoading} />

        {data && !q.storeId && seesMoney && <CashForecast key={scope} plan={data.plan} />}
        {data && data.instant.checks.length > 0 ? (
          <InstantCard
            instant={data.instant}
            hold={hold}
            fee={data.rules.earlyFeePct}
            freeUntil={data.rules.earlyFeeFreeUntil ?? null}
          />
        ) : null}

        {data ? (
          <Card className="mt-5">
            <CardHeader
              icon={<CalendarClock className="h-4 w-4" />}
              title={t('plan.title')}
              subtitle={t('plan.subtitle')}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="info">{t(`mode.${data.rules.mode}`)}</Badge>
                  <Badge tone={data.rules.scheduleFeePct > 0 ? 'warn' : 'muted'}>
                    {t('plan.fee', { n: f.dec(data.rules.scheduleFeePct, 1) })}
                  </Badge>
                  {/* Kelajakdagi jadval haqi boshqa — sarlavha ikkalasini ko‘rsatadi */}
                  {data.rules.nextMode ? (
                    <Badge tone="info">
                      → {t(`mode.${data.rules.nextMode}`)}
                    </Badge>
                  ) : null}
                  {canEdit ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Settings2 className="h-3.5 w-3.5" />}
                      onClick={() => setEditing(true)}
                    >
                      {t('sched.edit')}
                    </Button>
                  ) : null}
                </div>
              }
            />
            <CardBody>
              {/*
                Jadval tasdiqlanmagan bo'lsa buni ochiq aytamiz: butun
                kalendar shu taxminga tayanadi, jim turgani chalg'itadi.
              */}
              {!data.rules.confirmed ? (
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setEditing(true)}
                  className="mb-3.5 flex w-full items-start gap-2.5 rounded-xl border border-warn/30 bg-warn/5 p-3 text-left transition-colors enabled:hover:bg-warn/10 disabled:cursor-default"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn-ink" />
                  <span className="text-xs leading-relaxed text-ink">
                    {t('sched.unconfirmed', { mode: t(`mode.${data.rules.mode}`) })}
                  </span>
                </button>
              ) : null}

              {/* Kelajakdagi o'zgarish — kabinetdagi «… dan amal qiladi» */}
              {data.rules.nextMode && data.rules.nextFrom ? (
                <div className="mb-3.5 flex items-start gap-2.5 rounded-xl border border-info/30 bg-info/5 p-3">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-info-ink" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      {t('sched.pending', {
                        date: f.date(data.rules.nextFrom),
                        mode: t(`mode.${data.rules.nextMode}`),
                      })}
                    </p>
                    <p className="mt-0.5 text-2xs text-muted">{t('sched.pendingHint')}</p>
                  </div>
                </div>
              ) : null}

              {data.plan.length > 0 ? (
                <ol className="space-y-2.5">
                  {data.plan.map((row, i) => (
                    <PlanRow
                      key={row.date}
                      row={row}
                      first={i === 0}
                      /*
                       * Rejim almashgan birinchi satr ajratib belgilanadi.
                       * Taqqoslash BUGUNGI jadvaldan boshlanadi: aks holda
                       * o'zgarish ro'yxatdagi birinchi sanada kuchga kirsa,
                       * belgi umuman chiqmay qolardi.
                       */
                      switched={(i === 0 ? data.rules.mode : data.plan[i - 1].mode) !== row.mode}
                    />
                  ))}
                </ol>
              ) : (
                <EmptyState
                  icon={<CalendarClock className="h-6 w-6" />}
                  title={t('plan.empty')}
                  hint={t('plan.emptyHint')}
                />
              )}

              <p className="mt-3.5 border-t border-line pt-3 text-xs leading-relaxed text-muted">
                {t('plan.hint')}
                {!data.rules.confirmed ? <> {t('plan.assumed')}</> : null}
              </p>
            </CardBody>
          </Card>
        ) : null}

        {data ? <HistoryCard rows={data.history ?? []} total={data.totals.paidOut} /> : null}

        {data && data.days.length > 0 ? (
          <ChartCard
            className="mt-5"
            icon={<BarChart3 className="h-4 w-4" />}
            title={t('chart.title')}
            subtitle={t('chart.subtitle')}
          >
            <BarsChart
              // Faqat puli hali kelmagan kunlar: to'langani serverdan kelmaydi
              data={chartDays(data.days)}
              xKey="date"
              xIsDate
              stacked
              showLegend
              height={260}
              series={[
                { key: 'unlocked', name: t('chart.unlocked'), color: CHART_COLORS.brand, money: true },
                { key: 'pending', name: t('chart.pending'), color: CHART_COLORS.warn, money: true },
              ]}
            />
          </ChartCard>
        ) : null}

        <div className="mt-5 grid items-start gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader icon={<CalendarClock className="h-4 w-4" />} title={t('cal.title')} subtitle={t('cal.subtitle')} />
            {isLoading || !data ? (
              <div className="p-5">
                <SkeletonRows rows={6} />
              </div>
            ) : (
              <DayList
                days={data.days}
                transitOrders={data.totals.transitOrders}
                transitAmount={data.totals.inTransit}
                hold={hold}
              />
            )}
          </Card>

          <Card>
            <CardHeader icon={<Receipt className="h-4 w-4" />} title={t('ord.title')} subtitle={t('ord.subtitle')} />
            {isLoading || !data ? (
              <div className="p-5">
                <SkeletonRows rows={6} />
              </div>
            ) : (
              <OrderList orders={data.orders} />
            )}
          </Card>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-muted">{t('note')}</p>
      </PlanGate>

      {data && canEdit ? (
        <ScheduleModal open={editing} onClose={() => setEditing(false)} rules={data.rules} />
      ) : null}
    </>
  );
}

/** Ro'yxatda dastlab ko'rinadigan qatorlar — qolgani tugma bilan ochiladi */
const ROWS_SHOWN = 8;
/** Tugma har bosilganda shuncha qator qo'shiladi: minglab qator birdaniga chizilmasin */
const ROWS_STEP = 40;

/** Bir sana ikki qator bo'lishi mumkin (ochilgan va kutilayotgan) — grafikda bitta ustun */
function chartDays(days: PayoutDay[]) {
  const byDate = new Map<string, { date: string; unlocked: number; pending: number }>();
  for (const d of days) {
    const cur = byDate.get(d.date) ?? { date: d.date, unlocked: 0, pending: 0 };
    if (d.unlocked) cur.unlocked += d.amount;
    else cur.pending += d.amount;
    byDate.set(d.date, cur);
  }
  return [...byDate.values()].slice(-30);
}

/** Uzun ro'yxat sahifani cho'zib yubormasin: qolgan qatorlar shu tugma ortida */
function ShowMore({
  total,
  limit,
  onLimit,
}: {
  total: number;
  limit: number;
  onLimit: (next: number) => void;
}) {
  const t = useT('payout');
  const hidden = Math.max(0, total - limit);
  const expanded = limit > ROWS_SHOWN;
  if (hidden === 0 && !expanded) return null;
  return (
    <div className="flex flex-wrap items-center gap-1 border-t border-line px-3 py-2">
      {hidden > 0 ? (
        <Button size="sm" variant="ghost" onClick={() => onLimit(limit + ROWS_STEP)}>
          {t('list.more', { n: Math.min(hidden, ROWS_STEP) })}
        </Button>
      ) : null}
      {expanded ? (
        <Button size="sm" variant="ghost" onClick={() => onLimit(ROWS_SHOWN)}>
          {t('list.less')}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Ochilish jadvali: bir kun — bir qator, faqat puli hali kelmagan kunlar.
 * Oxirida yo'ldagi buyurtmalar bitta qator: ularning ochilish sanasi xaridor
 * tovarni qabul qilgandagina ma'lum bo'ladi.
 */
function DayList({
  days,
  transitOrders,
  transitAmount,
  hold,
}: {
  days: PayoutDay[];
  transitOrders: number;
  transitAmount: number;
  hold: number;
}) {
  const t = useT('payout');
  const f = useFormat();
  const [limit, setLimit] = useState(ROWS_SHOWN);
  const shown = days.slice(0, limit);

  if (days.length === 0 && transitOrders === 0) {
    return <EmptyState icon={<CalendarClock className="h-6 w-6" />} title={t('empty.title')} hint={t('empty.hint')} />;
  }

  return (
    <>
      <ul className="divide-y divide-line/60">
        {shown.map((d) => (
          <li key={`${d.date}-${d.unlocked ? 1 : 0}`} className="flex items-center gap-3 px-5 py-2.5">
            <span className="tnum min-w-[5.5rem] shrink-0 whitespace-nowrap text-sm text-ink">{f.date(d.date)}</span>
            <Badge tone={d.unlocked ? 'brand' : 'warn'} dot>
              {d.unlocked ? t('state.unlocked') : t('state.waiting')}
            </Badge>
            <span className="tnum ml-auto hidden whitespace-nowrap text-xs text-muted sm:inline">
              {t('cal.count', { n: d.orders })}
            </span>
            <span
              className={cn(
                'tnum ml-auto w-32 shrink-0 whitespace-nowrap text-right text-sm font-semibold sm:ml-0',
                d.unlocked ? 'text-brand-ink' : 'text-ink',
              )}
            >
              {f.money(d.amount)}
            </span>
          </li>
        ))}
      </ul>
      <ShowMore total={days.length} limit={limit} onLimit={setLimit} />
      {transitOrders > 0 ? (
        <div className="flex items-center gap-3 border-t border-line px-5 py-3">
          <div className="min-w-0 flex-1">
            <Badge tone="muted" dot>
              {t('state.transit')}
            </Badge>
            <p className="mt-1.5 text-xs leading-snug text-muted">{t('cal.transitHint', { n: hold })}</p>
          </div>
          <span className="tnum hidden whitespace-nowrap text-xs text-muted sm:inline">
            {t('cal.count', { n: transitOrders })}
          </span>
          <span className="tnum w-32 shrink-0 whitespace-nowrap text-right text-sm font-semibold text-ink">
            {f.money(transitAmount)}
          </span>
        </div>
      ) : null}
    </>
  );
}

type OrderTab = 'all' | PayoutOrderState;

/**
 * Buyurtmalar: puli hali kelmaganlari. Yangi sotuv "Yo'lda" bo'lib qo'shiladi,
 * qabul qilingach "Kutilmoqda", muddat o'tgach "Tayyor" bo'ladi, pul yechib
 * olingach ro'yxatdan chiqadi.
 */
function OrderList({ orders }: { orders: PayoutOrder[] }) {
  const t = useT('payout');
  const f = useFormat();
  const [tab, setTab] = useState<OrderTab>('all');
  const [limit, setLimit] = useState(ROWS_SHOWN);

  if (orders.length === 0) {
    return <EmptyState icon={<Receipt className="h-6 w-6" />} title={t('empty.title')} hint={t('empty.hint')} />;
  }

  const count = (state: PayoutOrderState) => orders.filter((o) => o.state === state).length;
  const list = tab === 'all' ? orders : orders.filter((o) => o.state === tab);
  const shown = list.slice(0, limit);

  return (
    <>
      <div className="px-5 pb-1 pt-3">
        <Segmented<OrderTab>
          size="sm"
          value={tab}
          onChange={(v) => {
            setTab(v);
            setLimit(ROWS_SHOWN);
          }}
          options={[
            { value: 'all', label: t('ord.all'), count: orders.length },
            { value: 'ready', label: t('ord.ready'), count: count('ready') },
            { value: 'waiting', label: t('state.waiting'), count: count('waiting') },
            { value: 'transit', label: t('state.transit'), count: count('transit') },
          ]}
        />
      </div>

      {list.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{t('ord.none')}</p>
      ) : (
        <ul className="divide-y divide-line/60">
          {shown.map((o, i) => (
            <li key={`${o.uzumOrderId ?? i}-${o.state}`} className="flex items-center gap-3 px-5 py-2.5">
              {/* Ikki ustun: chapda buyurtma va holati, o'ngda summa va sana — telefonda ham sig'adi */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="tnum whitespace-nowrap text-sm font-medium text-ink">№{o.uzumOrderId ?? '—'}</span>
                  {o.state === 'ready' ? (
                    <Badge tone="brand">{t('ord.ready')}</Badge>
                  ) : o.overdue ? (
                    // Muddati o'tgan, lekin Uzum pulni hali ochmagan
                    <Badge tone="warn" title={t('ord.overdueHint')}>
                      {t('ord.overdue')}
                    </Badge>
                  ) : o.state === 'waiting' ? (
                    <Badge tone="warn" title={o.unlockTime ? f.dateTime(o.unlockTime) : undefined}>
                      {o.hoursLeft < 24 ? t('ord.hours', { n: o.hoursLeft }) : t('ord.days', { n: o.daysLeft })}
                    </Badge>
                  ) : (
                    <Badge tone="muted">{t('state.transit')}</Badge>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-muted">{o.title}</p>
              </div>
              <div className="shrink-0 text-right">
                <p
                  className={cn(
                    'tnum whitespace-nowrap text-sm font-semibold',
                    o.state === 'ready' ? 'text-brand-ink' : 'text-ink',
                  )}
                >
                  {f.money(o.amount)}
                </p>
                <p className="tnum mt-0.5 whitespace-nowrap text-2xs text-muted">
                  {(o.state === 'ready' || o.overdue) && o.payoutAt
                    ? t('ord.payOn', { date: f.dateShort(o.payoutAt) })
                    : o.state === 'waiting' && o.unlockAt
                      ? t('ord.unlockOn', { date: f.dateShort(o.unlockAt) })
                      : t('ord.soldOn', { date: f.dateShort(o.orderedAt) })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ShowMore total={list.length} limit={limit} onLimit={setLimit} />
    </>
  );
}

/**
 * To'lovlar tarixi — Uzum haqiqatda o'tkazgan pul.
 * Asosiy raqam — Uzum kabinetidagi kabi haqi bilan birga (`gross`):
 * 14.11 da 1 210 900, ostida "haq 12 109 · hisobga 1 198 791". Ilgari faqat
 * hisobga tushgani ko'rinib, kabinetdagidan kam edi va haq 0 turardi
 * (2026-11-14). Sarlavhadagi jami — hisobga tushgan pul (net).
 */
function HistoryCard({ rows, total }: { rows: PayoutHistoryRow[]; total: number }) {
  const t = useT('payout');
  const f = useFormat();

  return (
    <Card className="mt-5">
      <CardHeader
        icon={<Receipt className="h-4 w-4" />}
        title={t('hist.title')}
        subtitle={t('hist.subtitle')}
        actions={
          total > 0 ? (
            <div className="text-right">
              <p className="eyebrow">{t('hist.total')}</p>
              <p className="tnum font-display text-base font-bold text-ink">
                <Amount value={f.money(total)} />
              </p>
            </div>
          ) : undefined
        }
      />
      <CardBody>
        {rows.length > 0 ? (
          <ul className="divide-y divide-line">
            {rows.map((r, i) => (
              <li key={`${r.date}-${r.kind}-${i}`} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                    r.kind === 'early' ? 'bg-warn/12 text-warn-ink' : 'bg-brand/12 text-brand-ink',
                  )}
                >
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="tnum text-sm font-semibold text-ink">
                    {r.kind === 'earlier' ? t('hist.earlier') : f.date(r.date)}
                  </p>
                  <p className="text-xs text-muted">
                    {r.kind === 'earlier' ? f.date(r.date) : t(`hist.${r.kind}`)}
                    {r.fee > 0 ? <> · {t('hist.fee', { fee: f.money(r.fee), net: f.money(r.amount) })}</> : null}
                  </p>
                </div>
                <p className="tnum shrink-0 font-display text-base font-bold text-ink">
                  <Amount value={f.money(r.gross)} />
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-2 text-sm text-muted">{t('hist.empty')}</p>
        )}
        <p className="mt-3.5 border-t border-line pt-3 text-xs leading-relaxed text-muted">{t('hist.note')}</p>
      </CardBody>
    </Card>
  );
}

/**
 * To'lov kuni — sana chapda yirik belgi, summa o'ngda.
 * Eng yaqin to'lov ajratib ko'rsatiladi: sotuvchi birinchi navbatda
 * "eng yaqini qachon va qancha" degan savolga javob izlaydi.
 */
function PlanRow({ row, first, switched }: { row: PayoutPlanDay; first: boolean; switched: boolean }) {
  const t = useT('payout');
  const f = useFormat();

  const d = new Date(`${row.date}T00:00:00Z`);
  const day = d.getUTCDate();
  const month = f.monthShort(row.date);
  /*
   * Qolgan kun SERVERDAN keladi. Ilgari u brauzerda UTC yarim tunini
   * mahalliy vaqt bilan solishtirib sanalardi va Toshkentda 00:00–05:00
   * orasida bir kunga adashardi: to‘lov kuni "1 kun" deb ko‘rinardi.
   */
  const daysLeft = row.daysLeft;

  return (
    <li
      className={cn(
        /*
         * Telefonda summa alohida qatorga tushadi (flex-wrap + w-full). Uchta
         * ustun bir qatorda qolsa, summa ustuni siqilmaydi va o'rtadagi matnga
         * 30–40 px qolib, u so'zma-so'z ustun bo'lib tizilib qolardi.
         */
        'flex flex-wrap items-center gap-x-3.5 gap-y-2.5 p-3.5 transition-colors sm:flex-nowrap sm:gap-4',
        // Keyingilari sahifadagi boshqa ichki plitkalar bilan bir xil `.well`
        first ? 'rounded-xl border border-brand/30 bg-brand/[0.06]' : 'well',
      )}
    >
      {/* Sana belgisi */}
      <div
        className={cn(
          'flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl',
          first ? 'bg-brand text-on-brand' : 'bg-surface-3 text-ink',
        )}
      >
        <span className="tnum font-display text-xl font-bold leading-none">{day}</span>
        <span className="mt-0.5 text-2xs font-medium opacity-80">{month}</span>
        <span className="tnum text-2xs leading-none opacity-50">{d.getUTCFullYear()}</span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">
          {daysLeft === 0 ? t('plan.today') : t('plan.inDays', { n: daysLeft })}
        </p>
        {row.orders > 0 || row.amount > 0 ? (
          <p className="mt-0.5 text-xs text-muted">
            {t('plan.orders')}: <span className="tnum">{f.num(row.orders)}</span>
            {row.feePct > 0 ? <> · {t('plan.fee', { n: f.dec(row.feePct, 1) })}</> : null}
          </p>
        ) : (
          <p className="mt-0.5 text-xs text-muted">{t('plan.none')}</p>
        )}
        {/* Kabinetdagi "… gacha yig'ilgan jami pul" — qaysi buyurtmalar kirishini aytadi */}
        <p className="tnum mt-0.5 text-xs text-muted">{t('plan.until', { date: f.date(row.acceptedUntil) })}</p>
        {/* Yo'ldagilar: sotilgan, lekin xaridor hali olmagan — shartli, asosiy summaga kirmaydi */}
        {row.transitOrders > 0 ? (
          <p className="tnum mt-1 text-xs text-warn-ink">
            {t('plan.transit', {
              n: f.num(row.transitOrders),
              v: f.money(row.transitAmount),
              date: f.date(row.acceptedUntil),
            })}
          </p>
        ) : null}
        {/* Uzum balansdan ushlagan xizmat to'lovlari — nega buyurtmalar yig'indisidan kam ekanini tushuntiradi */}
        {row.deducted > 0 ? (
          <p className="tnum mt-0.5 text-xs text-muted">
            {t('plan.deducted', { gross: f.money(row.gross), v: f.money(row.deducted) })}
          </p>
        ) : null}
        {/* Shu satrdan boshlab yangi jadval ishlaydi */}
        {switched ? (
          <p className="mt-1">
            <Badge tone="info">
              {t('plan.switchHere')}: {t(`mode.${row.mode}`)}
            </Badge>
          </p>
        ) : null}
      </div>

      <div className="w-full border-t border-line/60 pt-2.5 text-right sm:w-auto sm:shrink-0 sm:border-0 sm:pt-0">
        <p className={cn('tnum font-display text-lg font-bold tracking-[-0.01em]', first ? 'text-brand-ink' : 'text-ink')}>
          <Amount value={f.money(row.net)} />
        </p>
        {/* Haq ushlansa, asl summa ham ko'rsatiladi */}
        {row.net !== row.amount ? (
          <p className="tnum mt-0.5 text-2xs text-muted line-through">{f.money(row.amount)}</p>
        ) : (
          <p className="mt-0.5 eyebrow">{t('plan.estimate')}</p>
        )}
        {row.transitAmount > 0 ? (
          <p className="tnum mt-1 text-xs font-semibold text-warn-ink">
            {t('plan.transitPlus', { v: f.money(Math.round(row.transitAmount * (1 - row.feePct / 100))) })}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/**
 * To'lov jadvalini sozlash oynasi — kabinetdagi ro'yxatning aynan o'zi.
 *
 * NEGA QO'LDA. Uzumning ochiq API'sida bu jadval uchun endpoint yo'q,
 * ya'ni kalitdan o'qib bo'lmaydi. Lekin jadval butun Pul kalendarini
 * suradi, shuning uchun uni bilish shart: sotuvchi bir marta belgilaydi.
 *
 * KELAJAKDAGI O'ZGARISH. Uzum jadvalni darhol almashtirmaydi — kabinetda
 * "08.10.2026 dan amal qiladi" deb turadi. Shu sana kiritilsa, hisob
 * o'sha kuni o'zi o'tadi va sotuvchi qaytib kelishi shart emas.
 */
function ScheduleModal({
  open,
  onClose,
  rules,
}: {
  open: boolean;
  onClose: () => void;
  rules: PayoutCalendarResponse['rules'];
}) {
  const t = useT('payout');
  const f = useFormat();
  const qc = useQueryClient();

  const [mode, setMode] = useState<PayoutMode>(rules.mode);
  const [hasSwitch, setHasSwitch] = useState(Boolean(rules.nextMode));
  const [nextMode, setNextMode] = useState<PayoutMode>(rules.nextMode ?? otherMode(rules.mode));
  const [nextFrom, setNextFrom] = useState(rules.nextFrom ?? '');

  /*
   * Oyna bir marta yig‘iladi va yopilganda yo‘qolmaydi, shuning uchun
   * `useState` boshlang'ich qiymatlari FAQAT birinchi ochilishda ishlaydi.
   * Busiz saqlangandan keyin yoki bekor qilingandan keyin qayta ochilgan
   * oyna eski, saqlanmagan qiymatlarni ko‘rsatardi.
   */
  useEffect(() => {
    if (!open) return;
    setMode(rules.mode);
    setHasSwitch(Boolean(rules.nextMode));
    setNextMode(rules.nextMode ?? otherMode(rules.mode));
    setNextFrom(rules.nextFrom ?? '');
  }, [open, rules.mode, rules.nextMode, rules.nextFrom]);

  /*
   * Joriy jadval tanlanganda kelajakdagisi u bilan bir xil bo'lib qolmasin:
   * bunda ro'yxatdan o'zi tushib qolib, maydon bo'sh ko'rinardi va Saqlash
   * tugmasi hech qachon yonmasdi.
   */
  const pickMode = (m: PayoutMode) => {
    setMode(m);
    if (nextMode === m) setNextMode(otherMode(m));
  };

  const save = useMutation({
    mutationFn: (body: PayoutRulesRequest) => api.patch('/payout/rules', body),
    onSuccess: () => {
      toast.success(t('sched.saved'));
      onClose();
      // Moliya sahifasidagi "Keyingi to'lov" ham shu jadvaldan hisoblanadi
      void qc.invalidateQueries({ queryKey: ['payout'] });
      void qc.invalidateQueries({ queryKey: ['finance'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : ''),
  });

  /*
   * Kelajakdagi jadval joriysi bilan ustma-ust tushib qolmasligi RENDERDA
   * hal qilinadi, holatni yangilash tartibiga tayanmasdan. Aks holda maydon
   * o'z ro'yxatidan tushib qolgan qiymatni ushlab turib, Saqlash tugmasi
   * sababsiz o'chib qolardi.
   */
  const effectiveNextMode = nextMode === mode ? otherMode(mode) : nextMode;

  /*
   * Server ham tekshiradi, lekin tugmani o'chirib qo'ygan ma'qul:
   * xatoni oldindan ko'rsatish qayta urinishdan yaxshiroq.
   */
  const switchInvalid = hasSwitch && (!nextFrom || nextFrom < toInputDate(1));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('sched.title')}
      description={t('sched.subtitle')}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('sched.cancel')}
          </Button>
          <Button
            onClick={() =>
              save.mutate({
                mode,
                nextMode: hasSwitch ? effectiveNextMode : null,
                nextFrom: hasSwitch ? nextFrom : null,
              })
            }
            disabled={switchInvalid || save.isPending}
          >
            {t('sched.save')}
          </Button>
        </div>
      }
    >
      <div className="space-y-2" role="radiogroup" aria-label={t('sched.subtitle')}>
        {PAYOUT_MODES.map((m) => (
          <label
            key={m}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors',
              mode === m ? 'border-brand/40 bg-brand/5' : 'border-line bg-surface-2 hover:bg-surface-3',
            )}
          >
            <input
              type="radio"
              name="payout-mode"
              className="h-4 w-4 shrink-0 accent-[rgb(var(--c-brand))]"
              checked={mode === m}
              onChange={() => pickMode(m)}
            />
            <span className="min-w-0 flex-1 text-sm font-medium text-ink">{t(`mode.${m}`)}</span>
            <Badge tone={SCHEDULE_FEE[m] > 0 ? 'warn' : 'muted'}>
              {SCHEDULE_FEE[m] > 0 ? t('plan.fee', { n: f.dec(SCHEDULE_FEE[m], 1) }) : t('sched.free')}
            </Badge>
          </label>
        ))}
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <Toggle checked={hasSwitch} onChange={setHasSwitch} label={t('sched.hasSwitch')} hint={t('sched.switchHint')} />

        {hasSwitch ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="eyebrow">{t('sched.newMode')}</span>
              <Select
                className="mt-1"
                value={effectiveNextMode}
                onChange={(e) => setNextMode(e.target.value as PayoutMode)}
              >
                {PAYOUT_MODES.filter((m) => m !== mode).map((m) => (
                  <option key={m} value={m}>
                    {t(`mode.${m}`)} — {SCHEDULE_FEE[m]}%
                  </option>
                ))}
              </Select>
            </label>
            <label className="block">
              <span className="eyebrow">{t('sched.from')}</span>
              <Input
                className="mt-1"
                type="date"
                value={nextFrom}
                min={toInputDate(1)}
                onChange={(e) => setNextFrom(e.target.value)}
              />
            </label>
          </div>
        ) : null}
      </div>

      <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-muted">{t('sched.why')}</p>
    </Modal>
  );
}

/**
 * Berilganidan farq qiladigan birinchi jadval.
 *
 * Kelajakdagi o'zgarish joriy jadval bilan bir xil bo'lishi mantiqsiz —
 * Uzum ham bunday tanlovni bermaydi. Standart qiymat sifatida `weekly`
 * olinganda, sotuvchining joriy jadvali `weekly` bo‘lsa, maydon o‘z
 * ro‘yxatidan tushib qolardi.
 */
function otherMode(mode: PayoutMode): PayoutMode {
  return PAYOUT_MODES.find((m) => m !== mode) ?? mode;
}

/** Bugundan `days` kun keyingi sana — <input type="date"> uchun */
function toInputDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Tezkor yechib olish mezonlari ro'yxati */
function InstantCard({
  instant,
  hold,
  fee,
  freeUntil,
}: {
  instant: PayoutCalendarResponse['instant'];
  hold: number;
  fee: number;
  /** Erta yechish shu sanagacha bepul (ISO) — Uzum aksiyasi */
  freeUntil: string | null;
}) {
  const t = useT('payout');
  const f = useFormat();

  const tone: 'brand' | 'danger' | 'warn' =
    instant.eligible === true ? 'brand' : instant.eligible === false ? 'danger' : 'warn';
  const label =
    instant.eligible === true ? t('inst.yes') : instant.eligible === false ? t('inst.no') : t('inst.maybe');

  return (
    <Card className="mt-5">
      <CardHeader
        icon={<Zap className="h-4 w-4" />}
        // Ikonka plitkasi holat rangida — sarlavhaning o'zi javobni aytsin
        tone={tone}
        title={t('inst.title')}
        subtitle={t('inst.subtitle', { n: hold })}
        actions={
          <div className="flex flex-wrap items-center gap-2 [&>span]:whitespace-nowrap">
            {freeUntil ? (
              <Badge tone="brand">{t('inst.feeFree', { date: f.date(freeUntil) })}</Badge>
            ) : (
              <Badge tone="muted">{t('inst.fee', { n: f.dec(fee, 1) })}</Badge>
            )}
            <Badge tone={tone} dot>
              {label}
            </Badge>
          </div>
        }
      />
      <CardBody>
        <ul className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
          {instant.checks.map((c) => (
            <CheckRow key={c.key} check={c} />
          ))}
        </ul>
        {/*
         * Erta yechishni Uzum o'zi avtomatik beradi (hammaga emas, butun summaga
         * emas) — qo'lda yoki qo'llab-quvvatlash orqali yoqilmaydi. Shartlar
         * ro'yxati bunga va'da emas, taxmin ekanini doim aytamiz (egasi, 2026-10-29).
         */}
        <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs leading-relaxed text-muted">
          {instant.eligible === null ? <p>{t('inst.maybeHint')}</p> : null}
          <p className="flex gap-2">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{t('inst.auto')}</span>
          </p>
        </div>
      </CardBody>
    </Card>
  );
}

function CheckRow({ check }: { check: PayoutCheck }) {
  const t = useT('payout');
  const Icon = check.status === 'ok' ? CheckCircle2 : check.status === 'fail' ? AlertTriangle : HelpCircle;
  const color =
    check.status === 'ok' ? 'text-brand-ink' : check.status === 'fail' ? 'text-danger' : 'text-muted';

  return (
    <li className="flex gap-3">
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', color)} />
      <div className="min-w-0">
        <p className={cn('text-sm font-semibold', check.status === 'fail' ? 'text-ink' : 'text-ink')}>
          {t(`chk.${check.key}`)}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{check.detail}</p>
      </div>
    </li>
  );
}
