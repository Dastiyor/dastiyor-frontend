'use client';

import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import {
    addDays, addMonths, formatDay, formatValue, monthWeeks, MONTHS, parseDay, timeOf, toDay, weekday, WEEKDAYS,
} from '@/lib/calendar';
import styles from './DatePicker.module.css';

const DEFAULT_TIME = '12:00';
/** The calendar's widest, for choosing which side of the field it opens on. */
const POPOVER_WIDTH = 320;
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, m) => String(m * 5).padStart(2, '0'));

interface Props {
    /** Id of the button that opens the calendar; point the field's label at it. */
    id: string;
    /** Id of that label, so screen readers hear the label and the chosen date. */
    labelId: string;
    /** "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm" with `withTime`; '' for none. */
    value: string;
    onChange: (value: string) => void;
    withTime?: boolean;
    /** Adds a hidden input, for forms read through FormData. */
    name?: string;
    /** For `--picker-radius` and `--picker-border`, to match the form around it. */
    style?: React.CSSProperties;
}

/** The website's calendar field. Days before today cannot be picked. */
export default function DatePicker({ id, labelId, value, onChange, withTime = false, name, style }: Props) {
    const { t, locale } = useTranslation();
    const [open, setOpen] = useState(false);
    const [alignRight, setAlignRight] = useState(false);
    // The day the arrow keys are on; its month is the one shown.
    const [cursor, setCursor] = useState<Date | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const cursorRef = useRef<HTMLButtonElement>(null);
    const focusCursor = useRef(false);

    const selected = parseDay(value);
    const time = timeOf(value) ?? DEFAULT_TIME;
    const [hour, minute] = time.split(':');
    const shown = formatValue(value, locale);

    useEffect(() => {
        if (focusCursor.current && cursorRef.current) {
            focusCursor.current = false;
            cursorRef.current.focus();
        }
    }, [open, cursor]);

    useEffect(() => {
        if (!open) return;
        const outside = (e: MouseEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', outside);
        return () => document.removeEventListener('mousedown', outside);
    }, [open]);

    const close = () => {
        setOpen(false);
        triggerRef.current?.focus();
    };

    const today = new Date();
    const todayDay = toDay(today);
    const isPast = (date: Date) => toDay(date) < todayDay;

    const toggle = () => {
        if (open) return setOpen(false);
        setCursor(selected && !isPast(selected) ? selected : parseDay(todayDay));
        focusCursor.current = true;
        const left = rootRef.current!.getBoundingClientRect().left;
        setAlignRight(left + POPOVER_WIDTH > document.documentElement.clientWidth);
        setOpen(true);
    };

    /** Move the cursor, never to a day that is already over. */
    const move = (date: Date, focus = true) => {
        focusCursor.current = focus;
        setCursor(isPast(date) ? parseDay(todayDay) : date);
    };

    const pick = (date: Date) => {
        setCursor(date);
        if (withTime) return onChange(`${toDay(date)}T${time}`);
        onChange(toDay(date));
        close();
    };

    const onGridKey = (e: React.KeyboardEvent, date: Date) => {
        const next: Record<string, () => Date> = {
            ArrowLeft: () => addDays(date, -1),
            ArrowRight: () => addDays(date, 1),
            ArrowUp: () => addDays(date, -7),
            ArrowDown: () => addDays(date, 7),
            Home: () => addDays(date, -weekday(date)),
            End: () => addDays(date, 6 - weekday(date)),
            PageUp: () => addMonths(date, -1),
            PageDown: () => addMonths(date, 1),
        };
        if (!next[e.key]) return;
        e.preventDefault();
        move(next[e.key]());
    };

    const setTime = (next: string) => {
        if (selected) onChange(`${toDay(selected)}T${next}`);
    };

    // A draft may hold a minute between the steps; keep it selectable.
    const minutes = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort();

    return (
        <div
            ref={rootRef}
            className={styles.root}
            style={style}
            onKeyDown={(e) => {
                if (open && e.key === 'Escape') {
                    e.preventDefault();
                    close();
                }
            }}
            onBlur={(e) => {
                // Tabbing out closes it. A click on a blank spot has no new target and is left to `outside`.
                if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
            }}
        >
            <button
                ref={triggerRef}
                id={id}
                type="button"
                className={shown ? `${styles.trigger} ${styles.hasValue}` : styles.trigger}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-labelledby={`${labelId} ${id}-value`}
                onClick={toggle}
            >
                <Calendar size={18} aria-hidden="true" />
                <span id={`${id}-value`} className={shown ? styles.value : styles.placeholder}>
                    {shown || t(withTime ? 'calendar.pickDateTime' : 'calendar.pickDate')}
                </span>
            </button>
            {shown && (
                <button type="button" className={styles.clear} aria-label={t('calendar.clear')} onClick={() => { onChange(''); close(); }}>
                    <X size={16} aria-hidden="true" />
                </button>
            )}
            {name && <input type="hidden" name={name} value={value} />}

            {open && cursor && (
                <div className={alignRight ? `${styles.popover} ${styles.alignRight}` : styles.popover} role="dialog" aria-labelledby={labelId}>
                    <div className={styles.header}>
                        <button
                            type="button"
                            className={styles.nav}
                            aria-label={t('calendar.previousMonth')}
                            disabled={cursor.getFullYear() === today.getFullYear() && cursor.getMonth() === today.getMonth()}
                            onClick={() => move(addMonths(cursor, -1), false)}
                        >
                            <ChevronLeft size={18} aria-hidden="true" />
                        </button>
                        <div className={styles.month} aria-live="polite">
                            {MONTHS[locale][cursor.getMonth()]} {cursor.getFullYear()}
                        </div>
                        <button type="button" className={styles.nav} aria-label={t('calendar.nextMonth')} onClick={() => move(addMonths(cursor, 1), false)}>
                            <ChevronRight size={18} aria-hidden="true" />
                        </button>
                    </div>

                    <table className={styles.grid} role="grid">
                        <thead>
                            <tr>{WEEKDAYS[locale].map(day => <th key={day} scope="col">{day}</th>)}</tr>
                        </thead>
                        <tbody>
                            {monthWeeks(cursor.getFullYear(), cursor.getMonth()).map((week, w) => (
                                <tr key={w}>
                                    {week.map((date, d) => {
                                        if (!date) return <td key={d} />;
                                        const day = toDay(date);
                                        const isCursor = day === toDay(cursor);
                                        const isSelected = !!selected && day === toDay(selected);
                                        return (
                                            <td key={d} aria-selected={isSelected}>
                                                <button
                                                    ref={isCursor ? cursorRef : undefined}
                                                    type="button"
                                                    className={[styles.day, isSelected && styles.selected, day === todayDay && styles.today].filter(Boolean).join(' ')}
                                                    tabIndex={isCursor ? 0 : -1}
                                                    disabled={isPast(date)}
                                                    aria-label={formatDay(date, locale)}
                                                    aria-current={day === todayDay ? 'date' : undefined}
                                                    onClick={() => pick(date)}
                                                    onKeyDown={(e) => onGridKey(e, date)}
                                                >
                                                    {date.getDate()}
                                                </button>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {withTime && (
                        <div className={styles.footer}>
                            <span>{t('calendar.time')}</span>
                            <select className={styles.select} aria-label={t('calendar.hours')} value={hour} disabled={!selected} onChange={(e) => setTime(`${e.target.value}:${minute}`)}>
                                {HOURS.map(h => <option key={h} value={h}>{h}</option>)}
                            </select>
                            <span aria-hidden="true">:</span>
                            <select className={styles.select} aria-label={t('calendar.minutes')} value={minute} disabled={!selected} onChange={(e) => setTime(`${hour}:${e.target.value}`)}>
                                {minutes.map(m => <option key={m} value={m}>{m}</option>)}
                            </select>
                            <button type="button" className={styles.done} onClick={close}>{t('calendar.done')}</button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
