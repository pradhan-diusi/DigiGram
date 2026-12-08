export const VILLAGE_WARDS: Record<string, string[]> = {
  Diusi: ['Ward 01', 'Ward 02', 'Ward 03', 'Ward 06'],
  Jakhnoli: ['Ward 07'],
  Bagasu: ['Ward 05'],
  Singakoti: ['Ward 04'],
  Kund: ['Ward 04'],
  Silwad: ['Ward 06'],
  Bhalli: ['Ward 06'],
};

export const VILLAGE_NAMES = Object.keys(VILLAGE_WARDS);

export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}

export function validatePhone10(phone: string, required = false): string | null {
  const trimmed = phone.trim();
  if (!trimmed) {
    return required ? '10-digit mobile number is required.' : null;
  }
  if (!/^\d{10}$/.test(trimmed)) {
    return 'Mobile number must be exactly 10 digits.';
  }
  return null;
}

export function sanitizeAccountNumber(value: string): string {
  return value.replace(/\D/g, '').slice(0, 18);
}

export function validateAccountNumber(acc: string): string | null {
  const trimmed = acc.trim();
  if (!trimmed) return null;
  if (!/^\d{9,18}$/.test(trimmed)) {
    return 'Bank Account Number must be 9 to 18 digits.';
  }
  return null;
}

export function sanitizeIFSC(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11);
}

export function validateIFSC(ifsc: string): string | null {
  const trimmed = ifsc.trim();
  if (!trimmed) return null;
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(trimmed)) {
    return 'IFSC must be 11 characters (e.g., SBIN0001234).';
  }
  return null;
}

/** Allow digits 0-9 only (plain integer string) */
export function sanitizeIntegerInput(value: string): string {
  return value.replace(/\D/g, '');
}

/** Allow digits 0-9 and at most one decimal dot */
export function sanitizeDecimalInput(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
}

export interface ProjectDuplicateCandidate {
  id?: string;
  code: string;
  name: string;
  gramSabha: string;
  village?: string;
  ward: string;
  workPlanId?: string;
}

export interface DuplicateProjectMatch {
  field: 'code' | 'name' | 'workPlanId';
  message: string;
}

/** Checks whether a candidate project duplicates an existing project by activity, code, or name+location. */
export function findDuplicateProject(
  candidate: ProjectDuplicateCandidate,
  existingProjects: ProjectDuplicateCandidate[],
  ignoreId?: string | null
): DuplicateProjectMatch | null {
  const norm = (s?: string) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const candCode = norm(candidate.code);
  const candName = norm(candidate.name);
  const candSabha = norm(candidate.gramSabha);
  const candVillage = norm(candidate.village);
  const candWard = norm(candidate.ward);
  const candPlanId = candidate.workPlanId?.trim();

  for (const existing of existingProjects) {
    if (ignoreId && existing.id === ignoreId) continue;

    if (candPlanId && existing.workPlanId && existing.workPlanId === candPlanId) {
      return {
        field: 'workPlanId',
        message: `Is Work Plan Activity se project pehle hi ban chuka hai (${existing.code} — ${existing.name}).`,
      };
    }

    if (candCode && norm(existing.code) === candCode) {
      return {
        field: 'code',
        message: `Duplicate Project Code "${candidate.code.trim()}" pehle se मौजूद hai (${existing.name}).`,
      };
    }

    if (
      candName &&
      norm(existing.name) === candName &&
      norm(existing.gramSabha) === candSabha &&
      norm(existing.village) === candVillage &&
      norm(existing.ward) === candWard
    ) {
      return {
        field: 'name',
        message: `Duplicate Project: "${candidate.name.trim()}" (${candidate.village || candidate.gramSabha}${candidate.ward ? ` • ${candidate.ward}` : ''}) pehle se मौजूद hai.`,
      };
    }
  }

  return null;
}
