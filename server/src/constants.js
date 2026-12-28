export const AGE_BANDS = [
  { key: 'lt1',   label: 'Below 1 yr', excelLabel: 'TOTAL NO OF PATIENTS BELOW 1 YR:',        min: 0,  max: 0,   isChild: true  },
  { key: '1_4',   label: '1-4 yrs',    excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 1-4 YRS:',   min: 1,  max: 4,   isChild: true  },
  { key: '5_9',   label: '5-9 yrs',    excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 5-9 YRS:',   min: 5,  max: 9,   isChild: true  },
  { key: '10_14', label: '10-14 yrs',  excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 10-14 YRS:', min: 10, max: 14,  isChild: true  },
  { key: '15_17', label: '15-17 yrs',  excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 15-17 YRS:', min: 15, max: 17,  isChild: false },
  { key: '18_24', label: '18-24 yrs',  excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 18-24 YRS:', min: 18, max: 24,  isChild: false },
  { key: '25_34', label: '25-34 yrs',  excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 25-34 YRS:', min: 25, max: 34,  isChild: false },
  { key: '35_49', label: '35-49 yrs',  excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 35-49 YRS:', min: 35, max: 49,  isChild: false },
  { key: '50_64', label: '50-64 yrs',  excelLabel: 'TOTAL NO OF PATIENTS BETWEEN 50-64 YRS:', min: 50, max: 64,  isChild: false },
  { key: '65p',   label: '65+ yrs',    excelLabel: 'TOTAL NO OF PATIENTS ABOVE 65 YRS:',      min: 65, max: 999, isChild: false }
];

export const MONTH_NAMES = [
  'JAN', 'FEB', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
];

export const MONTH_SHORT = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'
];

export const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function getAgeBandKey(ageYears) {
  const age = Math.max(0, Number.isFinite(Number(ageYears)) ? Math.floor(Number(ageYears)) : 0);
  for (const band of AGE_BANDS) {
    if (age >= band.min && age <= band.max) return band.key;
  }
  return '65p';
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}
