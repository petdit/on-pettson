// SENTINEL: guards Jest's testMatch. This file is deliberately NOT named *.test.ts.
// If Jest ever collects it (testMatch widened, e.g. back to jest-expo defaults that
// match everything under __tests__), this failing test turns `npm run verify` red.
// Do not rename, fix, or delete it.
describe('testMatch sentinel', () => {
  it('must never be collected by Jest', () => {
    throw new Error('sentinel.frozen.ts was collected: Jest testMatch is too broad');
  });
});
