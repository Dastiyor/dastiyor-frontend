'use client';

import { useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';
import { useAdoptTypedValue } from '@/lib/useHydrated';
import styles from './professionals.module.css';

/**
 * Search box, price range and city for /professionals. Writes canonical values to the URL;
 * categories are plain links on the page.
 * ponytail: a GET form on purpose (unlike login-style forms, which are POST): before hydration a
 * native submit is a working search, and nothing here is secret.
 */
export default function Filters({ cities, city }: { cities: string[]; city: string }) {
    const { t, tr } = useTranslation();
    const router = useRouter();
    const params = useSearchParams();
    const [q, setQ] = useState(params.get('q') ?? '');
    const [priceMin, setPriceMin] = useState(params.get('priceMin') ?? '');
    const [priceMax, setPriceMax] = useState(params.get('priceMax') ?? '');
    const qRef = useRef<HTMLInputElement>(null);
    const minRef = useRef<HTMLInputElement>(null);
    const maxRef = useRef<HTMLInputElement>(null);
    useAdoptTypedValue(qRef, setQ);
    useAdoptTypedValue(minRef, setPriceMin);
    useAdoptTypedValue(maxRef, setPriceMax);

    const apply = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params.toString());
        for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
        next.delete('page'); // a new filter starts from the first page
        const qs = next.toString();
        router.replace(qs ? `/professionals?${qs}` : '/professionals');
    };

    const price = (id: string, name: string, ref: React.RefObject<HTMLInputElement | null>, value: string, set: (v: string) => void, label: string) => (
        <div className={styles.field}>
            <label htmlFor={id} className={styles.label}>{label}</label>
            <input id={id} ref={ref} name={name} className={styles.input} inputMode="numeric" value={value} maxLength={8}
                onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />
        </div>
    );

    return (
        <form className={styles.filters} role="search" method="get" action="/professionals"
            onSubmit={(e) => { e.preventDefault(); apply({ q: q.trim(), priceMin, priceMax }); }}>
            <div className={styles.search}>
                <div className={styles.field} style={{ flex: 1 }}>
                    <label htmlFor="pro-q" className={styles.label}>{t('professionals.searchLabel')}</label>
                    <input id="pro-q" ref={qRef} name="q" className={styles.input} type="search" value={q} maxLength={100}
                        placeholder={t('services.searchPlaceholder')} onChange={(e) => setQ(e.target.value)} />
                </div>
                <button type="submit" className="btn btn-primary" style={{ alignSelf: 'end' }}>{t('professionals.searchBtn')}</button>
            </div>

            {price('pro-min', 'priceMin', minRef, priceMin, setPriceMin, t('services.priceMin'))}
            {price('pro-max', 'priceMax', maxRef, priceMax, setPriceMax, t('services.priceMax'))}

            <div className={styles.field}>
                <label htmlFor="pro-city" className={styles.label}>{t('professionals.city')}</label>
                <select id="pro-city" name="city" className={styles.input} value={city} onChange={(e) => apply({ city: e.target.value })}>
                    <option value="all">{t('professionals.allCities')}</option>
                    {cities.map(c => <option key={c} value={c}>{tr(c)}</option>)}
                </select>
            </div>
            {params.get('category') && <input type="hidden" name="category" value={params.get('category')!} />}
        </form>
    );
}
