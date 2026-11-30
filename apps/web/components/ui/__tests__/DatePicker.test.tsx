import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import DatePicker from '../DatePicker';

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 10, 20, 10, 0) }));
afterEach(() => jest.useRealTimers());

function Field({ initial = '', withTime = false }: { initial?: string; withTime?: boolean }) {
    const [value, setValue] = useState(initial);
    return (
        <form data-testid="form">
            <label id="due-label" htmlFor="due">Срок</label>
            <DatePicker id="due" labelId="due-label" name="deadline" withTime={withTime} value={value} onChange={setValue} />
            <button type="button">Дальше</button>
        </form>
    );
}

const trigger = () => screen.getByRole('button', { name: /^Срок/ });
const day = (name: string) => screen.getByRole('button', { name });
const sent = () => new FormData(screen.getByTestId('form') as HTMLFormElement).get('deadline');

it('picks a day, closes and puts it in the form', () => {
    render(<Field />);
    expect(trigger()).toHaveTextContent('Выберите дату');
    fireEvent.click(trigger());
    expect(screen.getByRole('dialog')).toHaveTextContent('Ноябрь 2026');
    expect(day('20 ноября 2026')).toHaveFocus();
    fireEvent.click(day('25 ноября 2026'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveTextContent('25 ноября 2026');
    expect(sent()).toBe('2026-11-25');
});

it('does not offer past days or months', () => {
    render(<Field />);
    fireEvent.click(trigger());
    expect(day('19 ноября 2026')).toBeDisabled();
    expect(day('20 ноября 2026')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Предыдущий месяц' })).toBeDisabled();
    fireEvent.keyDown(day('20 ноября 2026'), { key: 'ArrowLeft' });
    expect(day('20 ноября 2026')).toHaveFocus();
});

it('changes month with the arrows in the header', () => {
    render(<Field />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole('button', { name: 'Следующий месяц' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Декабрь 2026');
    fireEvent.click(screen.getByRole('button', { name: 'Предыдущий месяц' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Ноябрь 2026');
});

it('moves with the keyboard', () => {
    render(<Field />);
    fireEvent.click(trigger());
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    press('ArrowRight');
    expect(day('21 ноября 2026')).toHaveFocus();
    press('ArrowDown');
    expect(day('28 ноября 2026')).toHaveFocus();
    press('ArrowUp');
    press('Home');
    expect(day('20 ноября 2026')).toHaveFocus(); // Monday the 16th is over
    press('End');
    expect(day('22 ноября 2026')).toHaveFocus();
    press('PageDown');
    expect(day('22 декабря 2026')).toHaveFocus();
    press('PageUp');
    expect(day('22 ноября 2026')).toHaveFocus();
    press('a');
    expect(day('22 ноября 2026')).toHaveFocus();
});

it('closes on Escape, on a click outside, on tabbing out and on a second press', () => {
    render(<Field />);
    fireEvent.click(trigger());
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger()).toHaveFocus();

    fireEvent.click(trigger());
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger());
    fireEvent.blur(document.activeElement!, { relatedTarget: screen.getByRole('button', { name: 'Дальше' }) });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(trigger());
    fireEvent.click(trigger());
    expect(screen.queryByRole('dialog')).toBeNull();
});

it('clears the date', () => {
    render(<Field initial="2026-11-25" />);
    fireEvent.click(screen.getByRole('button', { name: 'Очистить дату' }));
    expect(trigger()).toHaveTextContent('Выберите дату');
    expect(sent()).toBe('');
});

it('picks a date and a time', () => {
    render(<Field withTime />);
    fireEvent.click(trigger());
    expect(screen.getByLabelText('Часы')).toBeDisabled();
    fireEvent.click(day('25 ноября 2026'));
    expect(sent()).toBe('2026-11-25T12:00');
    fireEvent.change(screen.getByLabelText('Часы'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Минуты'), { target: { value: '30' } });
    fireEvent.click(day('26 ноября 2026'));
    expect(sent()).toBe('2026-11-26T18:30');
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger()).toHaveTextContent('26 ноября 2026, 18:30');
});

it('keeps an odd minute from an older draft and opens on today for a past date', () => {
    render(<Field withTime initial="2026-11-01T09:07" />);
    fireEvent.click(trigger());
    expect(screen.getByLabelText('Минуты')).toHaveValue('07');
    expect(day('20 ноября 2026')).toHaveFocus();
});

it('opens on the chosen day', () => {
    render(<Field initial="2026-12-03" />);
    fireEvent.click(trigger());
    expect(day('3 декабря 2026')).toHaveFocus();
});

it('opens to the left of a field near the right edge', () => {
    const width = jest.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1200);
    render(<Field />);
    jest.spyOn(trigger().parentElement!, 'getBoundingClientRect').mockReturnValueOnce({ left: 100 } as DOMRect).mockReturnValueOnce({ left: 1000 } as DOMRect);
    fireEvent.click(trigger());
    const plain = screen.getByRole('dialog').className;
    fireEvent.click(trigger());
    fireEvent.click(trigger());
    expect(screen.getByRole('dialog').className).not.toBe(plain);
    width.mockRestore();
});
