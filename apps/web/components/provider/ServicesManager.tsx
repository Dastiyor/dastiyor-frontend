'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Image as ImageIcon, Plus, X } from 'lucide-react';
import type { MyService, MyServicesResponse } from '@dastiyor/types';
import CategorySquare from '@/components/services/CategorySquare';
import { findContactDetail } from '@/lib/contact-details';
import { SERVICE_DRAFT_KEY } from '@/lib/become-pro';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { useTranslation } from '@/lib/i18n';

const MAX_PHOTOS = 4;

type Draft = { id: string | null; category: string; title: string; price: string; description: string; images: string[]; fromTask?: boolean };

const card: React.CSSProperties = { backgroundColor: 'white', borderRadius: '16px', border: '1px solid #E2E8F0', padding: '20px' };
const input: React.CSSProperties = { width: '100%', padding: '12px 14px', borderRadius: '10px', border: '1px solid #E2E8F0', fontSize: '1rem' };

const emptyDraft = (category: string): Draft => ({ id: null, category, title: '', price: '', description: '', images: [] });

/** The provider's own services: list, add, edit, hide and delete. */
export default function ServicesManager() {
    const { t, tr, tError } = useTranslation();
    const [services, setServices] = useState<MyService[]>([]);
    const [max, setMax] = useState(0);
    const [categories, setCategories] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [confirmId, setConfirmId] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    // A task that read like an ad was turned into a service: open the form with it.
    useEffect(() => {
        const saved = localStorage.getItem(SERVICE_DRAFT_KEY);
        if (!saved) return;
        try {
            setDraft({ ...JSON.parse(saved), id: null, fromTask: true });
        } catch { /* a broken draft is just dropped */ }
    }, []);

    const closeForm = () => {
        localStorage.removeItem(SERVICE_DRAFT_KEY);
        setDraft(null);
    };

    const load = useCallback(async () => {
        const [mine, profile] = await Promise.all(
            ['/api/services/mine', '/api/profile'].map((url) => fetch(url).then((res) => {
                if (!res.ok) throw new Error(url);
                return res.json();
            })),
        ) as [MyServicesResponse, { user: { categories: string[] } }];
        setServices(mine.services);
        setMax(mine.max);
        setCategories(profile.user.categories);
    }, []);

    useEffect(() => {
        load().catch(() => setError(t('services.loadFailed'))).finally(() => setLoading(false));
    }, [load, t]);

    /** One call to the services API; reloads the list when it worked. */
    const send = async (url: string, method: string, body?: unknown) => {
        setBusy(true);
        setError('');
        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                ...(body ? { body: JSON.stringify(body) } : {}),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                setError(tError(data.error) || t('services.saveFailed'));
                return false;
            }
            await load();
            return true;
        } catch {
            setError(t('services.saveFailed'));
            return false;
        } finally {
            setBusy(false);
        }
    };

    const uploadPhotos = async (files: FileList | null) => {
        if (!files || !draft) return;
        setBusy(true);
        setError('');
        const urls: string[] = [];
        try {
            for (const file of Array.from(files).slice(0, MAX_PHOTOS - draft.images.length)) {
                const body = new FormData();
                body.append('file', file);
                const res = await fetch('/api/upload', { method: 'POST', body });
                // A too-large body is rejected by the platform with an HTML 413, so json() can throw.
                const data = await res.json().catch(() => ({}));
                if (res.ok && data.url) urls.push(data.url);
                else setError(tError(data.error) || t('profileEdit.uploadFailed'));
            }
        } catch {
            setError(t('profileEdit.uploadFailed'));
        } finally {
            setDraft((d) => d && { ...d, images: [...d.images, ...urls] });
            setBusy(false);
        }
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!draft) return;
        const { id, price, fromTask, ...fields } = draft;
        const saved = await send(id ? `/api/services/${id}` : '/api/services', id ? 'PATCH' : 'POST', {
            ...fields,
            priceFrom: price ? Number(price) : null,
        });
        if (!saved) return;
        if (fromTask) track(AnalyticsEvent.ServiceCreatedFromTask, { category: fields.category });
        closeForm();
    };

    if (loading) return <p>{t('common.loading')}</p>;

    const hasContacts = draft !== null && findContactDetail(`${draft.title}\n${draft.description}`) !== null;
    const full = services.length >= max;

    return (
        <div style={{ display: 'grid', gap: '16px' }}>
            {error && <div role="alert" style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '12px 16px', borderRadius: '8px' }}>{error}</div>}

            <div style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                    <span>{t('services.used')}</span>
                    <span>{services.length} / {max}</span>
                </div>
                <progress value={services.length} max={max || 1} style={{ width: '100%' }} />
                <p style={{ color: '#64748B', fontSize: '0.9rem' }}>{t('services.oneCard')}</p>
            </div>

            {draft ? (
                <form onSubmit={save} style={{ ...card, display: 'grid', gap: '14px' }}>
                    <fieldset style={{ border: 'none', padding: 0 }}>
                        <legend style={{ fontWeight: 600, marginBottom: 8 }}>{t('services.category')}</legend>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {categories.map((name) => (
                                <button key={name} type="button" aria-pressed={draft.category === name}
                                    className={draft.category === name ? 'btn btn-primary' : 'btn btn-outline'}
                                    onClick={() => setDraft({ ...draft, category: name })}>{tr(name)}</button>
                            ))}
                        </div>
                        <p style={{ color: '#64748B', fontSize: '0.85rem', marginTop: 8 }}>
                            {t('services.fromProfile')} <Link href="/provider/profile/edit">{t('services.editProfile')}</Link>
                        </p>
                    </fieldset>
                    <label htmlFor="sv-title" style={{ fontWeight: 600 }}>{t('services.name')}</label>
                    <input id="sv-title" style={input} value={draft.title} minLength={5} maxLength={80} required
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                    <label htmlFor="sv-price" style={{ fontWeight: 600 }}>{t('services.priceFromLabel')}</label>
                    <input id="sv-price" style={input} inputMode="numeric" value={draft.price} placeholder={t('services.onRequest')}
                        onChange={(e) => setDraft({ ...draft, price: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
                    <label htmlFor="sv-desc" style={{ fontWeight: 600 }}>{t('services.description')}</label>
                    <textarea id="sv-desc" style={{ ...input, resize: 'vertical' }} rows={4} maxLength={600} value={draft.description}
                        onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
                    {hasContacts && <p role="status" style={{ color: '#B45309', fontSize: '0.9rem' }}>{t('services.noContacts')}</p>}

                    <span style={{ fontWeight: 600 }}>{t('services.photos')}</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {draft.images.map((src, i) => (
                            <div key={src + i} style={{ position: 'relative', width: 88, height: 88 }}>
                                <img src={src} alt={`${t('portfolio.photo')} ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }} />
                                <button type="button" aria-label={t('portfolio.removePhoto')}
                                    onClick={() => setDraft({ ...draft, images: draft.images.filter((_, j) => j !== i) })}
                                    style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 8, border: '1px solid #E2E8F0', background: 'white', cursor: 'pointer' }}><X size={14} /></button>
                            </div>
                        ))}
                        {draft.images.length < MAX_PHOTOS && (
                            <label htmlFor="sv-photos" className="btn btn-outline" style={{ width: 88, height: 88, flexDirection: 'column', gap: 4, fontSize: '0.75rem' }}>
                                <ImageIcon size={20} />{t('portfolio.addPhotos')}
                                <input id="sv-photos" type="file" accept="image/*" multiple disabled={busy} style={{ display: 'none' }}
                                    onChange={(e) => uploadPhotos(e.target.files)} />
                            </label>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: '12px' }}>
                        <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={closeForm}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={busy || hasContacts || !draft.category}>
                            {draft.id ? t('services.save') : t('services.publish')}
                        </button>
                    </div>
                </form>
            ) : categories.length === 0 ? (
                <p style={card}>{t('services.needCategory')} <Link href="/provider/profile/edit">{t('services.editProfile')}</Link></p>
            ) : (
                <button type="button" className="btn btn-primary" style={{ justifySelf: 'start', display: 'inline-flex', gap: 8, alignItems: 'center' }}
                    disabled={full} onClick={() => setDraft(emptyDraft(categories[0]))}>
                    <Plus size={18} />{t('services.add')}
                </button>
            )}

            {services.length === 0 && !draft && <p style={{ color: '#64748B' }}>{t('services.empty')}</p>}

            {services.map((service) => (
                <article key={service.id} style={{ ...card, display: 'grid', gap: '12px' }}>
                    <div style={{ display: 'flex', gap: 14, alignItems: 'start' }}>
                        <CategorySquare category={service.category} image={service.images[0]} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <h3 style={{ fontWeight: 700, fontSize: '1.05rem', overflowWrap: 'anywhere' }}>{service.title}</h3>
                            <p style={{ color: '#64748B' }}>
                                {tr(service.category)} · {service.priceFrom === null ? t('services.onRequest') : `${t('services.from')} ${service.priceFrom} TJS`}
                            </p>
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: service.status === 'ACTIVE' ? '#047857' : service.status === 'BLOCKED' ? '#b91c1c' : '#64748B' }}>
                            {t(`services.status.${service.status}`)}
                        </span>
                    </div>
                    {service.status !== 'BLOCKED' && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button type="button" className="btn btn-outline" onClick={() => setDraft({
                                id: service.id, category: service.category, title: service.title,
                                price: service.priceFrom === null ? '' : String(service.priceFrom),
                                description: service.description ?? '', images: service.images,
                            })}>{t('services.edit')}</button>
                            <button type="button" className="btn btn-outline" disabled={busy}
                                onClick={() => send(`/api/services/${service.id}`, 'PATCH', { status: service.status === 'ACTIVE' ? 'HIDDEN' : 'ACTIVE' })}>
                                {service.status === 'ACTIVE' ? t('services.hide') : t('services.show')}
                            </button>
                            <button type="button" className="btn btn-outline" style={{ color: '#b91c1c' }} onClick={() => setConfirmId(service.id)}>{t('services.delete')}</button>
                        </div>
                    )}
                    {confirmId === service.id && (
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <span>{t('services.deleteQuestion')}</span>
                            <button type="button" className="btn btn-outline" onClick={() => setConfirmId(null)}>{t('common.cancel')}</button>
                            <button type="button" className="btn" style={{ background: '#b91c1c', color: 'white' }} disabled={busy}
                                onClick={() => { setConfirmId(null); send(`/api/services/${service.id}`, 'DELETE'); }}>{t('services.confirmDelete')}</button>
                        </div>
                    )}
                </article>
            ))}
        </div>
    );
}
