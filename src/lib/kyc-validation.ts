export const PAN_STRICT_REGEX = /^[A-Z]{3}[ABCFGHLJPT][A-Z][0-9]{4}[A-Z]$/;
export const IFSC_STRICT_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const AADHAAR_12_REGEX = /^[2-9][0-9]{11}$/;

const DUMMY_PANS = new Set([
  'ABCDE1234F',
  'AAAAA1111A',
  'AAAAA0000A',
  'ZZZZZ9999Z',
]);

const DUMMY_NAMES = new Set([
  'TEST USER',
  'TEST ACCOUNT',
  'DEMO USER',
  'JOHN DOE',
  'JANE DOE',
  'ASDF ASDF',
  'QWERTY UIOP',
  'ADMIN USER',
  'SAMPLE NAME',
]);

// Official UIDAI Verhoeff Checksum Tables for 12-digit Aadhaar validation
const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function isValidLegalName(raw: string): boolean {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length < 4 || clean.length > 80) return false;
  if (!/^[A-Za-z]+(?:\s+[A-Za-z.]+)+$/.test(clean)) return false;
  if (DUMMY_NAMES.has(clean.toUpperCase())) return false;
  return true;
}

export function isValidPanNumber(raw: string): boolean {
  const pan = raw.trim().toUpperCase();
  if (!PAN_STRICT_REGEX.test(pan)) return false;
  if (DUMMY_PANS.has(pan)) return false;
  // Reject 4 identical digits (e.g., AAAAA0000A or BNZPM9999F)
  if (/^([0-9])\1{3}$/.test(pan.slice(5, 9))) return false;
  return true;
}

export function normalizeAadhaarDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function isValidAadhaarVerhoeff(raw: string): boolean {
  const digits = normalizeAadhaarDigits(raw);
  if (!AADHAAR_12_REGEX.test(digits)) return false;
  if (/^(\d)\1{11}$/.test(digits)) return false;
  if (digits === '234567890123') return false;

  let c = 0;
  const rev = digits.split('').reverse().map(Number);
  for (let i = 0; i < rev.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][rev[i]]];
  }
  return c === 0;
}

export function maskAadhaarNumber(raw: string): string {
  const digits = normalizeAadhaarDigits(raw);
  return `XXXX XXXX ${digits.slice(-4)}`;
}

export function isValidBankAccount(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 18) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  if ('0123456789012345678'.includes(digits)) return false;
  return true;
}

export function isValidIfsc(raw: string): boolean {
  const ifsc = raw.trim().toUpperCase();
  if (!IFSC_STRICT_REGEX.test(ifsc)) return false;
  if (ifsc.slice(4) === '0000000') return false;
  return true;
}
