import { percentageChange, percentageDifference, percentageOf } from '../percentage';
import { calculateFD, calculateFDGrowthSchedule } from '../../fd/calculateFD';
import { calculateSimpleInterest } from '../../interest/simpleInterest';
import { calculateCompoundInterest } from '../../interest/compoundInterest';
import { calculateCAGR } from '../../investment/calculateCAGR';
import { calculateROI } from '../../investment/calculateROI';

describe('FD growth table', () => {
  it.each([
    [14 / 12, 'quarterly', 5],
    [4 / 12, 'yearly', 1],
    [1, 'quarterly', 4],
    [0.1, 'monthly', 2],
    [2.5, 'half-yearly', 5],
  ])('ends at the maturity amount for %s years, %s', (years, frequency, rows) => {
    const schedule = calculateFDGrowthSchedule(100000, 7, years, frequency);
    expect(schedule).toHaveLength(rows);
    expect(schedule[rows - 1].maturityAmount).toBe(calculateFD(100000, 7, years, frequency).data.maturityAmount);
  });
});

describe('Percentage difference', () => {
  it('compares values with opposite signs', () => {
    expect(percentageDifference(5, -5).data.percentageDifference).toBe(200);
    expect(percentageDifference(-10, -20).data.percentageDifference).toBe(66.67);
    expect(percentageDifference(0, 0).data.percentageDifference).toBe(0);
  });
});

describe('Very large inputs', () => {
  it.each([
    ['simple interest', () => calculateSimpleInterest('1e300', 10, 5)],
    ['simple interest years', () => calculateSimpleInterest(1000, 10, 1e6)],
    ['compound interest', () => calculateCompoundInterest(1000, 100, 1e6, 'monthly')],
    ['CAGR', () => calculateCAGR(1, 1000000000000, 0.0001)],
    ['ROI', () => calculateROI('1e-300', 1000000000000)],
    ['percentage of', () => percentageOf('1e200', '1e200')],
    ['percentage change', () => percentageChange('1e-200', '1e200')],
    ['numbers beyond the range', () => percentageOf('1e999', 1)],
  ])('gives an error instead of Infinity for %s', (_, calculate) => {
    const result = calculate();
    expect(result.success).toBe(false);
    expect(result.errors[0].message).toBeTruthy();
  });

  it('still accepts large realistic amounts', () => {
    expect(calculateCompoundInterest(5000000000, 12, 30, 'quarterly').success).toBe(true);
  });
});
