import { useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Modal, toast } from '@/components/ui';
import { ExternalLink } from '@/components/icons';
import { api, ApiError } from '@/lib/api';
import { useT } from '@/i18n';
import { SUPPLY_API, type SellerConnection } from './types';
import './texts';

export function SellerConnectionModal({
  connection,
  onClose,
}: {
  connection: SellerConnection;
  onClose: () => void;
}) {
  const t = useT('supply');
  const qc = useQueryClient();
  const formId = useId();
  const loginId = useId();
  const passwordId = useId();
  const [login, setLogin] = useState('');
  const [retryServer, setRetryServer] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);

  const connect = useMutation({
    // Parol mutation variables yoki React holatiga yozilmaydi.
    mutationFn: async () => {
      const password = passwordInput.current?.value ?? '';
      if (passwordInput.current) passwordInput.current.value = '';
      return api.post<SellerConnection>(`${SUPPLY_API}/connect`, {
        accountId: connection.accountId,
        login: login.trim(),
        password,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['supply-plans'] });
      toast.success(t('connectionSaved'));
      onClose();
    },
    onError: () => { void qc.invalidateQueries({ queryKey: ['supply-plans'] }); },
  });
  const errorCode = connect.error instanceof ApiError ? connect.error.code : '';
  const accessIssue = errorCode === 'portal_browser_verification' || errorCode === 'portal_access_denied'
    ? errorCode : !retryServer && connection.accessIssue;
  const errorText = ['portal_credentials_rejected', 'portal_session_rejected', 'portal_rate_limited'].includes(errorCode)
    ? t(errorCode) : connect.error?.message ?? t('status.failed');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!login.trim() || !passwordInput.current?.value || connect.isPending) return;
    connect.mutate();
  };

  return (
    <Modal
      open
      onClose={() => { if (!connect.isPending) onClose(); }}
      title={`${t('connect')} · ${connection.label}`}
      description={accessIssue ? undefined : t('connectionHelp')}
      closeOnBackdrop={!connect.isPending}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={connect.isPending}>{t(accessIssue ? 'close' : 'cancel')}</Button>
          <a href="https://seller.uzum.uz/seller/signin" target="_blank" rel="noopener noreferrer" className={accessIssue ? 'btn-primary' : 'btn-outline'}>
            {t('browserSignIn')}<ExternalLink className="h-4 w-4" aria-hidden />
          </a>
          {!accessIssue && <Button type="submit" form={formId} loading={connect.isPending}>{t('connectServer')}</Button>}
        </div>
      }
    >
      {accessIssue ? (
        <div className="space-y-4">
          <p role="alert" className="text-sm text-warn-ink">{t(accessIssue)}</p>
          <p className="text-sm text-muted">{t('browserSignInHelp')}</p>
          <button type="button" className="focusable rounded text-sm text-brand-ink hover:underline" onClick={() => { connect.reset(); setRetryServer(true); }}>
            {t('retryServer')}
          </button>
        </div>
      ) : <form id={formId} onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor={loginId} className="label">{t('login')}</label>
          <Input
            id={loginId}
            name="username"
            maxLength={200}
            autoComplete="username"
            value={login}
            onChange={(event) => setLogin(event.target.value)}
            disabled={connect.isPending}
            required
          />
        </div>
        <div>
          <label htmlFor={passwordId} className="label">{t('password')}</label>
          <Input
            ref={passwordInput}
            id={passwordId}
            name="password"
            maxLength={2000}
            type="password"
            autoComplete="current-password"
            disabled={connect.isPending}
            required
          />
        </div>
        {connect.isError ? (
          <p role="alert" className="text-sm text-danger">
            {errorText}
          </p>
        ) : null}
      </form>}
    </Modal>
  );
}
