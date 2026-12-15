import fs from 'fs';
import path from 'path';
import { Briefcase } from 'lucide-react';
import { CATEGORY_ICONS, categoryIcon } from '../category-icons';
import { CATEGORIES } from '../config-fallback';

describe('category icons', () => {
    it('has an icon for every launch category', () => {
        expect(Object.keys(CATEGORY_ICONS).sort()).toEqual([...CATEGORIES].sort());
        expect(categoryIcon('Уборка')).toBe(CATEGORY_ICONS['Уборка']);
    });

    it('falls back to a briefcase for a category added later', () => {
        expect(categoryIcon('Садоводство').icon).toBe(Briefcase);
    });

    it('names the same categories as the app', () => {
        const source = fs.readFileSync(path.join(__dirname, '../../../mobile/lib/categoryIcons.ts'), 'utf8');
        const names = [...source.matchAll(/^\s*'([^']+)':/gm)].map((match) => match[1]);
        expect(names.sort()).toEqual([...CATEGORIES].sort());
    });
});
