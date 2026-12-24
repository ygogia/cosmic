export const household = {
  cash: { owner: 'household', unit: 'INR paise', opening: 8_000_000, floor: 3_000_000 },
  leave: { owner: 'employee-1/employer-1', unit: 'days', opening: 3, floor: 0 }
} as const;

export const baseline = [
  { id: 'salary', date: '2027-01-02', resource: 'cash', delta: 9_000_000 },
  { id: 'emi', date: '2027-01-05', resource: 'cash', delta: -3_500_000 },
  { id: 'fees', date: '2027-01-08', resource: 'cash', delta: -2_000_000 },
  { id: 'deposit', date: '2027-01-10', resource: 'cash', delta: -3_000_000 },
  { id: 'holiday', date: '2027-01-21', resource: 'leave', delta: -2 }
] as const;

export const scenarios = {
  baseline: {},
  delayed: { salary: '2027-01-12' },
  rescheduled: { salary: '2027-01-12', deposit: '2027-01-13' }
} as const;
