import {
  DEFAULT_BANKS,
  DEFAULT_GRAM_SABHAS,
  DEFAULT_SCHEMES,
  DEFAULT_WORKER_ROLES,
  DEFAULT_WORK_TYPES,
  VENDOR_TYPES,
  type DigiGramData,
  type ManagedListKey,
} from '../types';
import { VILLAGE_NAMES, VILLAGE_WARDS } from './validation';

function dedupeStrings(values: (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    const clean = (val ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function getDropdownOptions(data: DigiGramData, key: ManagedListKey): string[] {
  const override = data.managedLists?.[key];
  if (Array.isArray(override)) {
    return dedupeStrings(override);
  }

  switch (key) {
    case 'workTypes':
      return dedupeStrings([
        ...DEFAULT_WORK_TYPES,
        ...(data.customWorkTypes ?? []),
        ...data.projects.map((p) => p.workType),
      ]);
    case 'schemes':
      return dedupeStrings([
        ...DEFAULT_SCHEMES,
        ...(data.customSchemes ?? []),
        ...data.projects.map((p) => p.scheme),
      ]);
    case 'gramSabhas':
      return dedupeStrings([
        ...DEFAULT_GRAM_SABHAS,
        ...(data.customGramSabhas ?? []),
        ...data.projects.map((p) => p.gramSabha),
      ]);
    case 'villages':
      return dedupeStrings([
        ...VILLAGE_NAMES,
        ...(data.customVillages ?? []),
        ...data.projects.map((p) => p.village),
        ...data.workers.map((w) => w.village),
        ...(data.vendors ?? []).map((v) => v.village),
      ]);
    case 'banks':
      return dedupeStrings([
        ...DEFAULT_BANKS,
        ...(data.customBanks ?? []),
        ...data.workers.map((w) => w.bankName),
        ...(data.vendors ?? []).map((v) => v.bankName),
      ]);
    case 'workerRoles':
      return dedupeStrings([
        ...DEFAULT_WORKER_ROLES,
        ...data.workers.map((w) => w.role),
        ...data.assignments.map((a) => a.role),
      ]);
    case 'vendorTypes':
      return dedupeStrings([
        ...VENDOR_TYPES,
        ...(data.vendors ?? []).map((v) => v.vendorType),
      ]);
  }
}

export function getVillageWardOptions(data: DigiGramData, village: string): string[] {
  const cleanV = village.trim();
  if (!cleanV) return [];

  const managedMap = data.managedLists?.villageWards;
  if (managedMap && Array.isArray(managedMap[cleanV])) {
    return dedupeStrings(managedMap[cleanV]);
  }

  return dedupeStrings([
    ...(VILLAGE_WARDS[cleanV] ?? []),
    ...(data.customVillageWards?.[cleanV] ?? []),
    ...data.projects.filter((p) => p.village === cleanV).map((p) => p.ward),
    ...data.workers.filter((w) => w.village === cleanV).map((w) => w.ward),
    ...(data.vendors ?? []).filter((v) => v.village === cleanV).map((v) => v.ward),
  ]);
}
