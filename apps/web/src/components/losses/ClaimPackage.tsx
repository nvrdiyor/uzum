import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toBusinessDate, type ClaimRequisites, type ClaimRequisitesResponse } from '@savdoiq/shared';
import { CheckCircle2, Download } from '@/components/icons';
import { registerNamespace, useFormat, useT } from '@/i18n';
import { ApiError, api } from '@/lib/api';
import { downloadBlob } from '@/lib/utils';
import { useSession } from '@/store/session';
import { Button, Input, Skeleton, toast } from '@/components/ui';

/*
 * Uzum shablonidagi da'vo paketi (qo'llanma 6.8): Претензия, qo'shimcha
 * kelishuv va pozitsiyalar jadvali — bitta ZIP. Rekvizitlar bir marta
 * kiritiladi (server kompaniya sozlamasida saqlaydi) va har paketga
 * avtomatik yoziladi. Bank rekvizitlari — faqat ega va menejer uchun.
 */
registerNamespace('claimPackage', {
  uz: {
    reportDate: 'Hisobot sanasi', generate: 'Hisobotni shakllantirish', 'f.signature': 'Imzo (qisqa F.I.Sh.)', 'p.signature': 'Aliyev V.V',
    title: 'Uzum shablonidagi da’vo paketi',
    desc: 'Претензия, qo‘shimcha kelishuv va pozitsiyalar jadvali — bitta ZIP faylda. Rekvizitlaringiz avtomatik yoziladi.',
    'req.ok': 'Rekvizitlar to‘ldirilgan',
    'req.missing': 'Rekvizitlar to‘ldirilmagan: {fields}. Blankada bo‘sh joy qoladi, Uzum uni qaytarishi mumkin.',
    'btn.requisites': 'Rekvizitlar',
    'btn.download': 'ZIP yuklab olish',
    'btn.downloadN': 'ZIP yuklab olish ({n} ta yozuv)',
    'btn.markSent': 'Da’vo yuborildi deb belgilash',
    'done.title': '{file} yuklandi',
    'done.body': '{n} dona · {total}',
    'done.next':
      'Претензия va jadvalni Biznes-qo‘llab-quvvatlash xizmatiga (yoki shaxsiy menejerga) yuboring, qo‘shimcha kelishuvni imzolab Uzum ofisiga olib boring.',
    'marked': '{n} ta yozuv «Da’vo yuborilgan» deb belgilandi',
    'markedNone': 'Paketdagi yozuvlar allaqachon belgilangan',
    'noRole': 'Da’vo paketini faqat kompaniya egasi yoki menejeri tayyorlaydi — bank rekvizitlari kerak.',
    'failed': 'Paketni yuklab bo‘lmadi',
    'modal.title': 'Da’vo uchun rekvizitlar',
    'modal.desc': 'Претензия va qo‘shimcha kelishuvga yoziladi. SavdoIQ’da saqlanadi, bir marta kiritiladi.',
    'modal.agreement': 'Qo‘shimcha kelishuv uchun',
    'modal.save': 'Saqlash',
    'modal.cancel': 'Bekor qilish',
    'modal.saved': 'Rekvizitlar saqlandi',
    'f.fio': 'F.I.Sh.',
    'f.entity': 'YaTT / MChJ nomi',
    'f.tin': 'STIR / JShShIR',
    'f.account': 'Hisob raqami',
    'f.mfo': 'MFO',
    'f.bank': 'Bank nomi',
    'f.license': 'YaTT guvohnomasi / MChJ litsenziya raqami',
    'f.address': 'Tashkilot manzili',
    'f.contractNo': 'Uzum bilan shartnoma (oferta) raqami',
    'f.contractDate': 'Shartnoma sanasi',
    'p.fio': 'Aliyev Vali Valiyevich',
    'p.entity': 'YaTT Aliyev / MChJ «Savdo»',
    'p.tin': '9 yoki 14 raqam',
    'p.account': '20 raqam',
    'p.mfo': '5 raqam',
    'p.bank': 'AKB Kapitalbank',
    'p.license': 'guvohnomadan',
    'p.address': 'shahar, ko‘cha, uy',
    'p.contractNo': 'shartnomangizdan',
    'p.contractDate': 'KK.OO.YYYY',
  },
  ru: {
    reportDate: 'Дата отчёта', generate: 'Сформировать отчёт', 'f.signature': 'Подпись (инициалы)', 'p.signature': 'Алиев В.В',
    title: 'Пакет претензии по шаблону Uzum',
    desc: 'Претензия, дополнительное соглашение и таблица позиций — одним ZIP-файлом. Ваши реквизиты подставляются автоматически.',
    'req.ok': 'Реквизиты заполнены',
    'req.missing': 'Не заполнены реквизиты: {fields}. В бланке останутся пропуски, Uzum может его вернуть.',
    'btn.requisites': 'Реквизиты',
    'btn.download': 'Скачать ZIP',
    'btn.downloadN': 'Скачать ZIP ({n} записей)',
    'btn.markSent': 'Отметить претензию отправленной',
    'done.title': '{file} скачан',
    'done.body': '{n} шт. · {total}',
    'done.next':
      'Отправьте претензию и таблицу в Бизнес-поддержку (или персональному менеджеру), подписанное доп. соглашение отнесите в офис Uzum.',
    'marked': '{n} записей отмечены как «Претензия отправлена»',
    'markedNone': 'Записи из пакета уже отмечены',
    'noRole': 'Пакет претензии готовит только владелец или менеджер компании — нужны банковские реквизиты.',
    'failed': 'Не удалось скачать пакет',
    'modal.title': 'Реквизиты для претензии',
    'modal.desc': 'Подставляются в претензию и доп. соглашение. Хранятся в SavdoIQ, вводятся один раз.',
    'modal.agreement': 'Для дополнительного соглашения',
    'modal.save': 'Сохранить',
    'modal.cancel': 'Отмена',
    'modal.saved': 'Реквизиты сохранены',
    'f.fio': 'ФИО',
    'f.entity': 'ИП / ООО',
    'f.tin': 'ИНН / ПИНФЛ',
    'f.account': 'Расчётный счёт',
    'f.mfo': 'МФО',
    'f.bank': 'Банк',
    'f.license': 'Номер свидетельства ИП / лицензии ООО',
    'f.address': 'Адрес организации',
    'f.contractNo': 'Номер договора (оферты) с Uzum',
    'f.contractDate': 'Дата договора',
    'p.fio': 'Алиев Вали Валиевич',
    'p.entity': 'ИП Алиев / ООО «Савдо»',
    'p.tin': '9 или 14 цифр',
    'p.account': '20 цифр',
    'p.mfo': '5 цифр',
    'p.bank': 'АКБ Капиталбанк',
    'p.license': 'из свидетельства',
    'p.address': 'город, улица, дом',
    'p.contractNo': 'из вашего договора',
    'p.contractDate': 'ДД.ММ.ГГГГ',
  },
  en: {
    reportDate: 'Report date', generate: 'Generate report', 'f.signature': 'Signature (initials)', 'p.signature': 'Aliyev V.V',
    title: 'Claim package in Uzum’s template',
    desc: 'The claim, the additional agreement and the item table in one ZIP. Your details are filled in automatically.',
    'req.ok': 'Company details are filled in',
    'req.missing': 'Missing details: {fields}. The form will have blanks and Uzum may send it back.',
    'btn.requisites': 'Company details',
    'btn.download': 'Download ZIP',
    'btn.downloadN': 'Download ZIP ({n} records)',
    'btn.markSent': 'Mark the claim as sent',
    'done.title': '{file} downloaded',
    'done.body': '{n} units · {total}',
    'done.next':
      'Send the claim and the table to Business Support (or your personal manager); sign the additional agreement and take it to Uzum’s office.',
    'marked': '{n} records marked as “Claim sent”',
    'markedNone': 'The records in this package are already marked',
    'noRole': 'Only the company owner or a manager can prepare the claim package — it needs bank details.',
    'failed': 'Could not download the package',
    'modal.title': 'Details for the claim',
    'modal.desc': 'Filled into the claim and the additional agreement. Stored in SavdoIQ, entered once.',
    'modal.agreement': 'For the additional agreement',
    'modal.save': 'Save',
    'modal.cancel': 'Cancel',
    'modal.saved': 'Details saved',
    'f.fio': 'Full name',
    'f.entity': 'Sole trader / LLC name',
    'f.tin': 'TIN / PINFL',
    'f.account': 'Bank account',
    'f.mfo': 'MFO (bank code)',
    'f.bank': 'Bank',
    'f.license': 'Registration certificate / licence number',
    'f.address': 'Company address',
    'f.contractNo': 'Uzum contract (offer) number',
    'f.contractDate': 'Contract date',
    'p.fio': 'Aliyev Vali Valiyevich',
    'p.entity': 'Sole trader Aliyev / LLC Savdo',
    'p.tin': '9 or 14 digits',
    'p.account': '20 digits',
    'p.mfo': '5 digits',
    'p.bank': 'AKB Kapitalbank',
    'p.license': 'from the certificate',
    'p.address': 'city, street, building',
    'p.contractNo': 'from your contract',
    'p.contractDate': 'DD.MM.YYYY',
  },
});

const fields: (keyof ClaimRequisites)[] = [
  'fio', 'entity', 'license', 'tin', 'address', 'contractNo', 'contractDate', 'bank', 'account', 'mfo', 'signature',
];

interface Props {
  open: boolean;
  ids: string[];
  qty: number;
  amount: number;
}

export function ClaimPackagePanel(props: Props) {
  const t = useT('claimPackage');
  const company = useSession(s => s.me?.company);
  const allowed = company?.role === 'owner' || company?.role === 'manager';
  const req = useQuery({
    queryKey: ['losses-claim-requisites', company?.id],
    queryFn: () => api.get<ClaimRequisitesResponse>('/warehouse/losses/requisites'),
    enabled: props.open && allowed,
  });
  if (!allowed) return <p className="mb-4 text-sm text-muted">{t('noRole')}</p>;
  if (req.isError) return <p className="mb-4 text-sm text-danger-ink">{t('failed')}</p>;
  if (!req.data) return <Skeleton className="mb-3 h-36 w-full" />;
  return <ClaimForm {...props} key={company?.id} companyId={company!.id} initial={req.data.requisites} />;
}

function ClaimForm({ ids, qty, amount, initial, companyId }: Props & { initial: ClaimRequisites; companyId: string }) {
  const t = useT('claimPackage');
  const f = useFormat();
  const qc = useQueryClient();
  const base = useId();
  const [form, setForm] = useState(() => {
    const [name, ...parts] = initial.fio.trim().split(/\s+/);
    return { ...initial, signature: initial.signature || (parts.length ? name + ' ' +
      parts.slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('.') : '') };
  });
  const [date, setDate] = useState(() => toBusinessDate(new Date()));
  const [done, setDone] = useState<{ number: number; file: string; qty: number; total: number } | null>(null);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const download = useMutation({
    mutationFn: async () => {
      if (!ids.length || ids.length > 500 || !date) throw new Error(t('failed'));
      const result = await api.put<ClaimRequisitesResponse>('/warehouse/losses/requisites', form);
      qc.setQueryData(['losses-claim-requisites', companyId], result);
      return api.download('/warehouse/losses/claim-package', { ids, date, expectedQty: qty, expectedTotal: amount });
    },
    onSuccess: ({ blob, headers }) => {
      const number = Number(headers.get('X-Claim-Number')) || 0;
      const file = 'poteryanie_tovari_' + date.slice(2).replace(/-/g, '') + '-' + String(number).padStart(3, '0') + '.zip';
      downloadBlob(blob, file);
      setDone({ number, file, qty: Number(headers.get('X-Claim-Qty')), total: Number(headers.get('X-Claim-Total')) });
      void qc.invalidateQueries({ queryKey: ['claim-applications'] });
    },
    onError: (e) => {
      const details = e instanceof ApiError && Array.isArray(e.details) ? e.details : [];
      setErrors(Object.fromEntries(details.map(d => [d.path, d.message])));
      toast.error(details[0]?.message ?? (e instanceof Error ? e.message : t('failed')));
    },
  });
  const mark = useMutation({
    mutationFn: (number: number) => api.post<{ claimed: number }>('/warehouse/losses/claim-bulk', { number }),
    onSuccess: (r) => {
      toast.success(r.claimed > 0 ? t('marked', { n: r.claimed }) : t('markedNone'));
      setSent(true);
      void qc.invalidateQueries({ queryKey: ['warehouse-losses'] });
      void qc.invalidateQueries({ queryKey: ['claim-applications'] });
    },
    onError: e => toast.error(e instanceof Error ? e.message : t('failed')),
  });
  return <div className="mb-5 rounded-2xl border border-line bg-surface p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold text-ink">{t('modal.title')}</h3>
      <strong className="tnum text-sm text-brand-ink">{t('done.body', { n: f.num(qty), total: f.money(amount) })}</strong>
    </div>
    {done ? <div className="space-y-3 rounded-xl bg-brand/5 p-3 text-sm">
      <div className="flex items-center gap-2 font-semibold text-brand-ink">
        <CheckCircle2 className="h-4 w-4" />{t('done.title', { file: done.file })}
      </div>
      <p>{t('done.body', { n: f.num(done.qty), total: f.money(done.total) })}</p>
      <p className="text-xs text-muted">{t('done.next')}</p>
      {!sent && done.number > 0 && <Button size="sm" variant="outline" loading={mark.isPending}
        onClick={() => mark.mutate(done.number)}>{t('btn.markSent')}</Button>}
    </div> : <form onSubmit={e => { e.preventDefault(); if (!download.isPending) download.mutate(); }}>
      <p className="mb-4 text-xs text-muted">{t('modal.desc')}</p>
      <fieldset disabled={download.isPending} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor={base + 'date'}>{t('reportDate')}</label>
          <Input id={base + 'date'} type="date" value={date} required onChange={e => setDate(e.target.value)} /></div>
        {fields.map(key => <div key={key} className="min-w-0">
          <label htmlFor={base + key} className="label">{t('f.' + key)}</label>
          <Input id={base + key} value={form[key]} placeholder={t('p.' + key)} autoComplete="off"
            inputMode={['account','tin','mfo'].includes(key) ? 'numeric' : undefined}
            aria-invalid={!!errors[key]} onChange={e => {
              const value = e.target.value;
              setForm(cur => ({ ...cur, [key]: value }));
              setErrors(cur => ({ ...cur, [key]: '' }));
            }}/>
          {errors[key] && <p className="text-xs text-danger-ink">{errors[key]}</p>}
        </div>)}
      </fieldset>
      {fields.some(k => !form[k]?.trim()) && <p className="mt-3 text-xs text-warn-ink">
        {t('req.missing', { fields: fields.filter(k => !form[k]?.trim()).map(k => t('f.' + k)).join(', ') })}
      </p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <span className="text-xs text-muted">2 DOCX · 1 XLSX</span>
        <Button type="submit" icon={<Download className="h-4 w-4" />} disabled={!ids.length || ids.length > 500}
          loading={download.isPending}>{t('generate')}</Button>
      </div>
    </form>}
  </div>;
}
