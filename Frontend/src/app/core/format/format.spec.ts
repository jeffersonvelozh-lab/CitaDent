import { formatDuration, formatUsd } from './format';

describe('formatUsd', () => {
  it.each([
    [25, '$25,00'],
    [1234.5, '$1.234,50'],
    [0, '$0,00'],
  ])('formats %s as %s', (amount, text) => {
    expect(formatUsd(amount)).toBe(text);
  });
});

describe('formatDuration', () => {
  it.each([
    [15, '15 min'],
    [60, '1 h'],
    [90, '1 h 30 min'],
    [125, '2 h 5 min'],
  ])('formats %s minutes as %s', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });
});
