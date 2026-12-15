'use client';

import { useEffect, useState } from 'react';
import { becomePro, SERVICE_DRAFT_KEY, type TaskText } from '@/lib/become-pro';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { useTranslation } from '@/lib/i18n';

interface Preview {
    role: 'CUSTOMER' | 'PROVIDER';
    openTasks: number;
    blocker: string | null;
}

/** Shown when a task reads like a provider's ad: offer it as a service, or publish it anyway. */
export default function BecomeProOffer({ task, onDecline, onSignIn, onDone, onClose }: {
    task: TaskText;
    /** "No, I need a specialist": publish the task */
    onDecline: () => void;
    /** a guest signs in first; the draft brings the form back */
    onSignIn: () => void;
    /** the account is a provider now and the service draft is saved */
    onDone: () => void;
    onClose: () => void;
}) {
    const { t, tError } = useTranslation();
    const [preview, setPreview] = useState<Preview | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => { track(AnalyticsEvent.AdOfferShown); }, []);

    const run = async (work: () => Promise<void>) => {
        setBusy(true);
        setError('');
        try {
            await work();
        } catch (e) {
            setError(tError((e as Error).message) || t('common.somethingWentWrong'));
            setBusy(false);
        }
    };

    const finish = async (switchRole: boolean) => {
        const draft = await becomePro(task, switchRole);
        localStorage.setItem(SERVICE_DRAFT_KEY, JSON.stringify(draft));
        onDone();
    };

    const accept = () => run(async () => {
        // A provider is sent to a full page load right after, which would drop a queued event.
        track(AnalyticsEvent.AdOfferAccepted, undefined, { leavingPage: true });
        const res = await fetch('/api/account/role');
        if (res.status === 401) return onSignIn();
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (data.role === 'PROVIDER') return finish(false);
        setPreview(data);
        setBusy(false);
    });

    const decline = () => {
        track(AnalyticsEvent.AdOfferDeclined);
        onDecline();
    };

    const note: React.CSSProperties = { backgroundColor: '#FFF7ED', color: '#9A3412', padding: 12, borderRadius: 8, fontSize: '0.9rem', marginBottom: 12 };

    return (
        <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15,23,42,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            <div role="dialog" aria-modal="true" aria-labelledby="become-pro-title" onClick={(e) => e.stopPropagation()}
                style={{ background: 'white', borderRadius: 16, padding: 24, maxWidth: 480, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
                <h2 id="become-pro-title" style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 8 }}>
                    {preview ? t('adWarning.confirmTitle') : t('adWarning.title')}
                </h2>
                <p style={{ color: '#475569', lineHeight: 1.5, marginBottom: 16 }}>
                    {preview ? t('adWarning.confirmBody') : t('adWarning.body')}
                </p>

                {preview && !preview.blocker && preview.openTasks > 0 && (
                    <p style={note}>{t('switchRole.openTasksWarning', { count: String(preview.openTasks) })}</p>
                )}
                {preview?.blocker && <p role="alert" style={note}>{tError(preview.blocker)}</p>}
                {error && <p role="alert" style={{ ...note, backgroundColor: '#fee2e2', color: '#b91c1c' }}>{error}</p>}

                <div style={{ display: 'grid', gap: 10 }}>
                    {preview ? (
                        <>
                            {!preview.blocker && (
                                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(() => finish(true))}>{t('adWarning.confirm')}</button>
                            )}
                            <button type="button" className="btn btn-outline" disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
                        </>
                    ) : (
                        <>
                            <button type="button" className="btn btn-primary" disabled={busy} onClick={accept}>{t('adWarning.becomeProvider')}</button>
                            <button type="button" className="btn btn-outline" disabled={busy} onClick={decline}>{t('adWarning.postAnyway')}</button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
