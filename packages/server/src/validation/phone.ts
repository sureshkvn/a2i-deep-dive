/**
 * Server-side phone normalization (tier 2). In production this would be
 * libphonenumber; keeping it on the server keeps that library out of the
 * app bundle, which is the point of the remote tier here.
 */
export function normalizePhone(raw: string): { ok: true; e164: string } | { ok: false; reason: string } {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  // US/Canada numbers typed without a country code.
  if (!hasPlus && digits.length === 10) return validateNanp('1' + digits);
  if (!hasPlus && digits.length === 11 && digits.startsWith('1')) return validateNanp(digits);
  if (!hasPlus) return { ok: false, reason: 'Add the country code, e.g. +44 20 7946 0958' };

  if (digits.startsWith('1')) return validateNanp(digits);
  if (digits.length < 8 || digits.length > 15) return { ok: false, reason: 'Phone numbers have 8 to 15 digits' };
  return { ok: true, e164: '+' + digits };
}

function validateNanp(digits: string): { ok: true; e164: string } | { ok: false; reason: string } {
  if (digits.length !== 11) return { ok: false, reason: 'US numbers have 10 digits after +1' };
  const area = digits[1];
  const exchange = digits[4];
  if (area === '0' || area === '1' || exchange === '0' || exchange === '1') {
    return { ok: false, reason: 'This is not a valid US phone number' };
  }
  return { ok: true, e164: '+' + digits };
}
