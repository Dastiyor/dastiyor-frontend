/** @jest-environment node */
export {}; // a module, so its names stay its own
// jest.setup.js stubs the client for every other test.
jest.unmock('@/lib/prisma');
const PrismaClient = jest.fn().mockImplementation(() => ({}));
jest.mock('@prisma/client', () => ({ PrismaClient }));

const ENV = { ...process.env };
const store = global as unknown as { prisma?: unknown };
const load = () => {
    let mod!: typeof import('@/lib/prisma');
    jest.isolateModules(() => { mod = require('@/lib/prisma'); });
    return mod.prisma;
};
beforeEach(() => { process.env = { ...ENV }; delete store.prisma; PrismaClient.mockClear(); });
afterAll(() => { process.env = ENV; delete store.prisma; });

it('keeps one client across reloads in development', () => {
    expect(load()).toBe(load());
    expect(PrismaClient).toHaveBeenCalledTimes(1);
});

it('keeps nothing global in production', () => {
    Object.assign(process.env, { NODE_ENV: 'production' });
    load();
    expect(store.prisma).toBeUndefined();
});
