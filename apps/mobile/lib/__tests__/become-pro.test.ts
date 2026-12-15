import { api } from '@/lib/api-client';
import { prepareService } from '../become-pro';

const get = api.get as jest.Mock;
const task = { category: 'Сантехника', city: 'Душанбе', title: 'Чиню краны', description: 'Быстро. Тел 900112233', amount: '80' };

describe('prepareService', () => {
  beforeEach(() => { jest.clearAllMocks(); });

  it('fills an empty profile and returns clean form params', async () => {
    get.mockResolvedValueOnce({ user: { fullName: 'Али', city: null, categories: [] } });

    await expect(prepareService(task)).resolves.toEqual({
      fromTask: '1', category: 'Сантехника', title: 'Чиню краны', price: '80', description: 'Быстро.',
    });
    expect(api.put).toHaveBeenCalledWith('/api/profile', { fullName: 'Али', categories: ['Сантехника'], city: 'Душанбе' });
  });

  it('leaves a full profile alone and picks one of its categories', async () => {
    get.mockResolvedValueOnce({ user: { fullName: 'Али', city: 'Худжанд', categories: ['1', '2', '3', '4', '5'] } });

    await expect(prepareService(task)).resolves.toMatchObject({ category: '1' });
    expect(api.put).not.toHaveBeenCalled();
  });
});
