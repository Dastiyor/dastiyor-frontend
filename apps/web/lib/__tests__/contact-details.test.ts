import { findContactDetail, stripContactDetails } from '../contact-details';

describe('findContactDetail', () => {
    it.each([
        ['Звоните +992 90 123 45 67', 'phone'],
        ['90-123-45-67', 'phone'],
        ['тел. 901234567', 'phone'],
        ['(90) 123 45 67', 'phone'],
        ['90.123.45.67', 'phone'],
        ['Сайт https://example.org', 'url'],
        ['www.remont.tj', 'url'],
        ['пишите на master@mail.ru', 'url'],
        ['t.me/usto', 'url'],
        ['Мой ник @usto_ali', 'handle'],
        ['Пишите в WhatsApp', 'messenger'],
        ['есть ВАТСАП', 'messenger'],
        ['Телеграм', 'messenger'],
        ['вайбер', 'messenger'],
    ])('finds the contact in "%s"', (text, kind) => {
        expect(findContactDetail(text)).toBe(kind);
    });

    it.each([
        '',
        'Ремонт стиральных машин на дому',
        'Цена от 100 до 5000 сомони',
        'опыт 8 лет, гарантия 12 месяцев',
        'Работаю 2015–2024, более 300 заказов',
        'с 9:00 до 22:00 без выходных',
        'Любые марки, т.е. LG, Samsung и т.д.',
        'Берём заказы @ 5',
        'Бюджет 10 000 - 50 000 сомони',
        'от 100000-200000',
        'Свободен 01.12.2026 - 15.12.2026',
    ])('leaves ordinary text alone: "%s"', (text) => {
        expect(findContactDetail(text)).toBeNull();
    });
});

describe('stripContactDetails', () => {
    it('drops the sentences and lines with contacts and keeps the rest', () => {
        expect(stripContactDetails('Чиню краны. Звоните +992 900 11 22 33!\nСайт: master.tj\nВыезд по городу.'))
            .toBe('Чиню краны.\n\nВыезд по городу.');
    });

    it('leaves clean text alone', () => {
        expect(stripContactDetails(' Ремонт с 2015-2024, от 100 сомони. ')).toBe('Ремонт с 2015-2024, от 100 сомони.');
    });
});
