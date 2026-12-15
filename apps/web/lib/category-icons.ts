/**
 * Icon and tint for each launch category, shown where there is no photo. A
 * category added later in dastiyor-admin gets a briefcase on grey.
 *
 * The app has its own map (apps/mobile/lib/categoryIcons.ts); a test fails when
 * the two name different categories.
 */
import { Wrench, Monitor, SprayCan, Truck, Zap, Camera, Palette, PartyPopper, Scale, Bot, Cpu, Laptop, Droplets, BookOpen, Sparkles, Briefcase, type LucideIcon } from 'lucide-react';

export interface CategoryIcon {
    icon: LucideIcon;
    /** Background of the square behind the icon. */
    tint: string;
    /** The icon itself, readable on the tint. */
    color: string;
}

const BLUE = { tint: '#DBEAFE', color: '#1D4ED8' };
const GREEN = { tint: '#D1FAE5', color: '#047857' };
const AMBER = { tint: '#FEF3C7', color: '#B45309' };
const VIOLET = { tint: '#EDE9FE', color: '#6D28D9' };
const PINK = { tint: '#FCE7F3', color: '#BE185D' };

export const CATEGORY_ICONS: Record<string, CategoryIcon> = {
    'Ремонт': { icon: Wrench, ...AMBER },
    'Уборка': { icon: SprayCan, ...GREEN },
    'Доставка': { icon: Truck, ...VIOLET },
    'Сантехника': { icon: Droplets, ...BLUE },
    'Электрик': { icon: Zap, ...AMBER },
    'IT и Веб': { icon: Monitor, ...VIOLET },
    'Компьютерная помощь': { icon: Laptop, ...VIOLET },
    'Ремонт техники': { icon: Cpu, ...BLUE },
    'Обучение': { icon: BookOpen, ...GREEN },
    'Дизайн': { icon: Palette, ...PINK },
    'Красота': { icon: Sparkles, ...PINK },
    'Фото и видео': { icon: Camera, ...BLUE },
    'Мероприятия': { icon: PartyPopper, ...PINK },
    'Юридические услуги': { icon: Scale, ...AMBER },
    'Виртуальный помощник': { icon: Bot, ...GREEN },
};

const FALLBACK: CategoryIcon = { icon: Briefcase, tint: '#E5E7EB', color: '#4B5563' };

export function categoryIcon(category: string): CategoryIcon {
    return CATEGORY_ICONS[category] ?? FALLBACK;
}
