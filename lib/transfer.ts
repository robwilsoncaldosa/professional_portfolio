/** Money helpers behind the sample transfer form in the Approach section. */

export const FEE_CENTAVOS = 1510;

/** "1,500.10" → 150010. Returns null for anything that is not a peso amount. */
export function toCentavos(input: string): number | null {
  const clean = input.replace(/[₱,\s]/g, '');
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(clean);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function peso(centavos: number): string {
  const whole = Math.trunc(centavos / 100).toLocaleString('en-US');
  return `₱${whole}.${String(centavos % 100).padStart(2, '0')}`;
}
