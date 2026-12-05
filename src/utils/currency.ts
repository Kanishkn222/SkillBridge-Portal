export type CompensationType = 'Internship' | 'Full-Time';

const inrNumberFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

export function formatINRNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return inrNumberFormatter.format(safe);
}

export function formatCompensationINR(amount: number, type: CompensationType): string {
  const formatted = formatINRNumber(amount);
  return type === 'Internship' ? `₹${formatted}/month` : `₹${formatted}/year`;
}

export function parseINRAmount(value: string | number | null | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  }
  if (typeof value !== 'string') return null;
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatStipendDisplay(
  stipend: string,
  stipendAmount?: number | null,
  type: CompensationType = 'Internship'
): string {
  if (typeof stipendAmount === 'number' && Number.isFinite(stipendAmount) && stipendAmount > 0) {
    return formatCompensationINR(stipendAmount, type);
  }
  if (stipend.includes('₹')) {
    return stipend;
  }
  const parsed = parseINRAmount(stipend);
  if (parsed !== null && parsed > 0) {
    return formatCompensationINR(parsed, type);
  }
  return stipend;
}
