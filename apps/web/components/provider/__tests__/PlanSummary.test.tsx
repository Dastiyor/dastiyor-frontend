import { render, screen } from '@testing-library/react';
import PlanSummary from '../PlanSummary';

const t = (key: string, params?: Record<string, string | number>) => (params ? `${key} ${params.date}` : key);
const future = new Date('2999-01-15T10:00:00Z');

it('shows a running plan and its end date, with nothing to press', () => {
    render(<PlanSummary t={t} subscription={{ plan: 'pro_plus', isActive: true, endDate: future }} />);
    expect(screen.getByText(/plans.currentTitle/)).toHaveTextContent('plans.currentTitle: PRO+');
    expect(screen.getByText('plans.until 15.01.2999')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
});

it('reads a plan stored under an old name', () => {
    render(<PlanSummary t={t} subscription={{ plan: 'premium', isActive: true, endDate: future }} />);
    expect(screen.getByText(/BUSINESS/)).toBeInTheDocument();
});

it('shows nothing on FREE, after the plan ended or was switched off', () => {
    for (const subscription of [
        null,
        { plan: 'pro', isActive: false, endDate: future },
        { plan: 'pro', isActive: true, endDate: new Date('2020-01-01') },
        { plan: 'unknown', isActive: true, endDate: future },
    ]) {
        expect(render(<PlanSummary t={t} subscription={subscription} />).container).toBeEmptyDOMElement();
    }
});
