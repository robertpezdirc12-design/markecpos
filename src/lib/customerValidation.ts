import { isValidPhone, normalizePhone } from './reservationValidation';

export interface CustomerDraftInput {
  name: string;
  phone: string;
  email: string;
  editingId?: string | null;
}

export interface ExistingCustomerRef {
  id: string;
  name: string;
  phone: string;
  email: string;
}

export function validateCustomerDraft(
  input: CustomerDraftInput,
  existing: ExistingCustomerRef[]
): { ok: boolean; error?: string } {
  if (!input.name.trim()) return { ok: false, error: 'Ime stranke je obvezno.' };

  if (input.phone.trim() && !isValidPhone(input.phone)) {
    return { ok: false, error: 'Vnesite veljavno telefonsko številko (8–15 številk).' };
  }

  const email = input.email.trim().toLowerCase();
  const phone = normalizePhone(input.phone);

  if (email && existing.some((c) => c.id !== input.editingId && c.email.toLowerCase() === email)) {
    return { ok: false, error: 'Ista e-pošta že obstaja pri drugi stranki.' };
  }
  if (phone && existing.some((c) => c.id !== input.editingId && normalizePhone(c.phone) === phone)) {
    return { ok: false, error: 'Ista telefonska številka že obstaja pri drugi stranki.' };
  }

  return { ok: true };
}