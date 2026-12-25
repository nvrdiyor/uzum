import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BUSINESS_TZ_OFFSET_MS, type Paginated, type ReminderRow } from '@savdoiq/shared';
import { BellRing, Clock, Pencil, Plus, Trash2 } from '@/components/icons';
import { PushCard } from '@/components/push/PushCard';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, SkeletonRows, toast } from '@/components/ui';
import { registerNamespace, useLang, useT } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/store/session';

registerNamespace('reminders', {
  uz: {
    hint: 'Vaqti kelganda Telegram bot va push yoqilgan qurilmalaringizga xabar keladi.',
    push: 'Eslatmalar ekranning tepasida chiqishi uchun shu qurilmada bildirishnomalarni yoqing.',
    add: 'Eslatma qo‘shish', edit: 'Eslatmani tahrirlash', text: 'Nimani eslataylik?',
    example: 'Masalan, yangi yetkazma uchun tovarlarni tayyorlash', time: 'Sana va vaqt (Toshkent)',
    save: 'Saqlash', cancel: 'Bekor qilish', delete: 'O‘chirish', confirm: 'Bu eslatma o‘chirilsinmi?',
    saved: 'Eslatma saqlandi', deleted: 'Eslatma o‘chirildi', error: 'Amalni bajarib bo‘lmadi',
    past: 'Kelajakdagi sana va vaqtni tanlang.', conflict: 'Eslatma vaqti kelgani uchun uni tahrirlab bo‘lmaydi.',
    empty: 'Hozircha eslatma yo‘q', scheduled: 'Rejalashtirilgan', due: 'Eslatildi',
    prev: 'Oldingi', next: 'Keyingi', demo: 'Shaxsiy eslatmalar uchun Telegram orqali o‘z hisobingizga kiring.',
  },
  ru: {
    hint: 'В назначенное время придёт сообщение в Telegram и push на устройства с включёнными уведомлениями.',
    push: 'Включите уведомления на этом устройстве, чтобы напоминания появлялись вверху экрана.',
    add: 'Добавить напоминание', edit: 'Изменить напоминание', text: 'О чём напомнить?',
    example: 'Например, подготовить товары к новой поставке', time: 'Дата и время (Ташкент)',
    save: 'Сохранить', cancel: 'Отмена', delete: 'Удалить', confirm: 'Удалить это напоминание?',
    saved: 'Напоминание сохранено', deleted: 'Напоминание удалено', error: 'Не удалось выполнить действие',
    past: 'Выберите дату и время в будущем.', conflict: 'Время напоминания уже наступило. Его нельзя изменить.',
    empty: 'Напоминаний пока нет', scheduled: 'Запланировано', due: 'Сработало',
    prev: 'Назад', next: 'Далее', demo: 'Войдите в свой аккаунт через Telegram, чтобы создавать личные напоминания.',
  },
  en: {
    hint: 'When a reminder is due, you’ll get a Telegram message and a push notification on devices that allow it.',
    push: 'Allow notifications on this device to show reminders at the top of your screen.',
    add: 'Add reminder', edit: 'Edit reminder', text: 'What should we remind you about?',
    example: 'For example, prepare items for the next shipment', time: 'Date and time (Tashkent)',
    save: 'Save', cancel: 'Cancel', delete: 'Delete', confirm: 'Delete this reminder?',
    saved: 'Reminder saved', deleted: 'Reminder deleted', error: 'Could not complete the action',
    past: 'Choose a date and time in the future.', conflict: 'This reminder has already come due and can no longer be edited.',
    empty: 'No reminders yet', scheduled: 'Scheduled', due: 'Triggered',
    prev: 'Previous', next: 'Next', demo: 'Sign in to your own account through Telegram to use personal reminders.',
  },
});

function toTashkentInput(timestamp: number): string {
  return new Date(timestamp + BUSINESS_TZ_OFFSET_MS).toISOString().slice(0, 16);
}

export default function Reminders() {
  const t = useT('reminders');
  const common = useT('common');
  const lang = useLang();
  const userId = useSession((s) => s.me?.user.id);
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<{ id?: string; body: string; time: string } | null>(null);
  const [deleting, setDeleting] = useState<ReminderRow | null>(null);
  const [formError, setFormError] = useState('');
  const list = useQuery({
    queryKey: ['reminders', userId, page],
    queryFn: ({ signal }) => api.get<Paginated<ReminderRow>>('/reminders', { page }, signal),
    refetchInterval: 30_000,
    retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
  });
  const demo = list.error instanceof ApiError && list.error.code === 'demo_reminders';
  const dateFormat = new Intl.DateTimeFormat(lang === 'uz' ? 'uz-UZ' : lang, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tashkent',
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ['reminders', userId] });
  const save = useMutation({
    mutationFn: async ({ id, ...input }: { id?: string; body: string; dueAt: string }) => {
      await (id ? api.patch<void>(`/reminders/${id}`, input) : api.post<ReminderRow>('/reminders', input));
    },
    onSuccess: (_result, input) => {
      setEditor(null);
      if (!input.id) setPage(1);
      void refresh();
      toast.success(t('saved'));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'past_reminder') setFormError(t('past'));
      else if (error instanceof ApiError && error.status === 409) {
        setFormError(t('conflict'));
        void refresh();
      } else setFormError(t('error'));
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.del<void>(`/reminders/${id}`),
    onSuccess: () => {
      setDeleting(null);
      void refresh();
      toast.success(t('deleted'));
    },
    onError: () => toast.error(t('error')),
  });

  function openEditor(row?: ReminderRow) {
    setFormError('');
    setEditor({ id: row?.id, body: row?.body ?? '', time: toTashkentInput(row ? Date.parse(row.dueAt) : Date.now() + 3_600_000) });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !editor.body.trim() || save.isPending) return;
    const dueAt = Date.parse(`${editor.time}:00+05:00`);
    if (!Number.isFinite(dueAt) || dueAt <= Date.now()) {
      setFormError(t('past'));
      return;
    }
    save.mutate({ id: editor.id, body: editor.body.trim(), dueAt: new Date(dueAt).toISOString() });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        icon={<BellRing />} title={common('nav.reminders')} description={t('hint')}
        actions={!demo && <Button icon={<Plus className="h-4 w-4" />} onClick={() => openEditor()}>{t('add')}</Button>}
      />
      <Card className="overflow-hidden">
        {list.isPending ? <SkeletonRows rows={3} className="p-5" /> : list.isError && !list.data ? (
          demo ? <EmptyState icon={<BellRing className="h-6 w-6" />} title={t('demo')} /> :
            <ErrorState onRetry={() => void list.refetch()} />
        ) : !list.data?.items.length ? (
          <EmptyState icon={<BellRing className="h-6 w-6" />} title={t('empty')} />
        ) : (
          <ul className="divide-y divide-line">
            {list.data.items.map((row) => (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="whitespace-pre-wrap break-words text-sm font-semibold leading-6 text-ink">{row.body}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
                    <time dateTime={row.dueAt} className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> {dateFormat.format(new Date(row.dueAt))}
                    </time>
                    <Badge tone={row.notifiedAt ? 'muted' : 'brand'}>{t(row.notifiedAt ? 'due' : 'scheduled')}</Badge>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!row.notifiedAt && <Button size="sm" variant="ghost" aria-label={t('edit')} title={t('edit')} onClick={() => openEditor(row)}><Pencil className="h-4 w-4" /></Button>}
                  <Button size="sm" variant="ghost" aria-label={t('delete')} title={t('delete')} onClick={() => setDeleting(row)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {list.data && list.data.pages > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-line p-4">
            <Button size="sm" variant="outline" disabled={list.data.page <= 1} onClick={() => setPage((list.data?.page ?? 1) - 1)}>{t('prev')}</Button>
            <span className="text-xs text-muted">{list.data.page} / {list.data.pages}</span>
            <Button size="sm" variant="outline" disabled={list.data.page >= list.data.pages} onClick={() => setPage((list.data?.page ?? 1) + 1)}>{t('next')}</Button>
          </div>
        )}
      </Card>
      {!demo && <PushCard description={t('push')} />}

      <Modal open={editor !== null} title={t(editor?.id ? 'edit' : 'add')} onClose={() => !save.isPending && setEditor(null)}>
        {editor && (
          <form onSubmit={submit} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium text-ink">
              <span>{t('text')}</span>
              <textarea
                required rows={4} maxLength={500} value={editor.body} placeholder={t('example')}
                onChange={(event) => setEditor({ ...editor, body: event.target.value })}
                className="block w-full resize-y rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-ink">
              <span>{t('time')}</span>
              <Input type="datetime-local" required value={editor.time}
                onChange={(event) => { setEditor({ ...editor, time: event.target.value }); setFormError(''); }} />
            </label>
            {formError && <p role="alert" className="text-sm text-danger">{formError}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => setEditor(null)}>{t('cancel')}</Button>
              <Button type="submit" disabled={!editor.body.trim()} loading={save.isPending}>{t('save')}</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal open={deleting !== null} title={t('confirm')} onClose={() => !remove.isPending && setDeleting(null)}>
        <p className="whitespace-pre-wrap break-words text-sm text-muted">{deleting?.body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" disabled={remove.isPending} onClick={() => setDeleting(null)}>{t('cancel')}</Button>
          <Button variant="danger" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>{t('delete')}</Button>
        </div>
      </Modal>
    </div>
  );
}
