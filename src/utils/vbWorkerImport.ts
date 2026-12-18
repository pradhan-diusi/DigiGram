import * as XLSX from 'xlsx';
import type {
  EkycStatus,
  VbGramWorkerType,
  Worker,
  WorkerCaste,
  WorkerGender,
} from '../types';
import { getTodayISO } from './format';
import { VILLAGE_WARDS } from './validation';

export interface ParsedVbWorkerRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  worker: Omit<Worker, 'id'>;
}

export const VB_CASTES: WorkerCaste[] = ['General', 'SC', 'ST', 'OBC', 'Other'];
export const VB_GENDERS: WorkerGender[] = ['Male', 'Female', 'Other'];

function normalizeHeader(h: string): string {
  return String(h ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  village: 'village',
  villagename: 'village',
  gram: 'village',
  gaon: 'village',

  ward: 'ward',
  wardno: 'ward',
  wardnumber: 'ward',

  headofhouseholdname: 'headOfHouseholdName',
  headofhousehold: 'headOfHouseholdName',
  headoffamilyname: 'headOfHouseholdName',
  headoffamily: 'headOfHouseholdName',
  hofname: 'headOfHouseholdName',
  hof: 'headOfHouseholdName',

  caste: 'caste',
  socialcategory: 'caste',

  nameofapplicant: 'name',
  applicantname: 'name',
  workername: 'name',
  workernaam: 'name',
  name: 'name',

  fatherhusbandname: 'fatherHusbandName',
  fatherorhusbandname: 'fatherHusbandName',
  fathername: 'fatherHusbandName',
  husbandname: 'fatherHusbandName',
  guardianname: 'fatherHusbandName',

  gender: 'gender',
  sex: 'gender',

  jobcardnumber: 'jobCardNumber',
  jobcardno: 'jobCardNumber',
  jobcard: 'jobCardNumber',

  disabled: 'disabled',
  isdisabled: 'disabled',
  divyang: 'disabled',
  pwd: 'disabled',

  category: 'vbWorkerType',
  workertype: 'vbWorkerType',
  skillcategory: 'vbWorkerType',
  type: 'vbWorkerType',

  ekycstatus: 'ekycStatus',
  ekyc: 'ekycStatus',
  kycstatus: 'ekycStatus',

  ekycdoneby: 'ekycDoneBy',
  kycdoneby: 'ekycDoneBy',
  verifiedby: 'ekycDoneBy',

  ekycdoneon: 'ekycDoneOn',
  ekycdonedate: 'ekycDoneOn',
  ekycdate: 'ekycDoneOn',
  kycdoneon: 'ekycDoneOn',
};

function normalizeWard(rawWard: string, village: string): string {
  const clean = rawWard.trim();
  if (!clean) {
    const known = VILLAGE_WARDS[village];
    if (known && known.length === 1) return known[0];
    return '';
  }
  if (/^\d{1,2}$/.test(clean)) {
    return `Ward ${clean.padStart(2, '0')}`;
  }
  const match = clean.match(/^ward\s*0?(\d{1,2})$/i);
  if (match) {
    return `Ward ${match[1].padStart(2, '0')}`;
  }
  return clean;
}

function normalizeCaste(raw: string): WorkerCaste {
  const s = raw.trim().toLowerCase();
  if (s === 'sc' || s.includes('scheduled caste')) return 'SC';
  if (s === 'st' || s.includes('scheduled tribe')) return 'ST';
  if (s === 'obc' || s.includes('backward')) return 'OBC';
  if (s === 'gen' || s === 'general' || s === 'ur') return 'General';
  return 'Other';
}

function normalizeGender(raw: string): WorkerGender {
  const s = raw.trim().toLowerCase();
  if (s === 'm' || s === 'male' || s.startsWith('male')) return 'Male';
  if (s === 'f' || s === 'female' || s.startsWith('female')) return 'Female';
  return 'Other';
}

function normalizeYesNo(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  return s === 'yes' || s === 'y' || s === 'true' || s === '1';
}

function normalizeWorkerType(raw: string): VbGramWorkerType {
  const s = raw.trim().toLowerCase();
  return s === 'skilled' || s.startsWith('skill') ? 'Skilled' : 'Unskilled';
}

function normalizeEkycStatus(raw: string): EkycStatus {
  const s = raw.trim().toLowerCase();
  if (s === 'done' || s === 'ekyc done' || s === 'completed' || s === 'yes' || s === 'verified') {
    return 'Done';
  }
  return 'Pending';
}

function normalizeExcelDate(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return '';
}

export async function parseVbWorkerFile(file: File): Promise<ParsedVbWorkerRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    throw new Error('No worksheet found in uploaded file.');
  }

  const worksheet = workbook.Sheets[firstSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error('Uploaded file has no rows.');
  }

  return rawRows
    .map((rawRow, idx) => {
      const mapped: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        const canonical = HEADER_ALIASES[normalizeHeader(k)];
        if (canonical && mapped[canonical] === undefined) {
          mapped[canonical] = v;
        }
      }

      const rowNumber = idx + 2;
      const errors: string[] = [];

      const village = String(mapped.village ?? '').trim();
      const ward = normalizeWard(String(mapped.ward ?? ''), village);
      const headOfHouseholdName = String(mapped.headOfHouseholdName ?? '').trim();
      const caste = normalizeCaste(String(mapped.caste ?? 'General'));
      const name = String(mapped.name ?? '').trim();
      const fatherHusbandName = String(mapped.fatherHusbandName ?? '').trim();
      const gender = normalizeGender(String(mapped.gender ?? 'Male'));
      const jobCardNumber = String(mapped.jobCardNumber ?? '').trim();
      const disabled = normalizeYesNo(String(mapped.disabled ?? 'No'));
      const vbWorkerType = normalizeWorkerType(String(mapped.vbWorkerType ?? 'Unskilled'));
      const ekycStatus = normalizeEkycStatus(String(mapped.ekycStatus ?? 'Pending'));
      const ekycDoneBy = String(mapped.ekycDoneBy ?? '').trim();
      const ekycDoneOn = normalizeExcelDate(mapped.ekycDoneOn);

      if (!village) errors.push('Village missing');
      if (!name) errors.push('Name of Applicant missing');
      if (!jobCardNumber) errors.push('Job card number missing');

      const combinedLocation =
        village && ward ? `${village} (${ward})` : village || ward || '';

      const hofMatchesApplicant =
        Boolean(headOfHouseholdName) &&
        Boolean(name) &&
        headOfHouseholdName.toLowerCase() === name.toLowerCase();

      return {
        rowNumber,
        valid: errors.length === 0,
        errors,
        worker: {
          workerCategory: 'vb-gram-g' as const,
          name,
          phone: '',
          role: vbWorkerType,
          defaultDailyWage: 0,
          village,
          ward,
          villageOrWard: combinedLocation,
          upiOrBank: '',
          jobCardNumber,
          headOfHouseholdName,
          caste,
          fatherHusbandName,
          gender,
          disabled,
          vbWorkerType,
          ekycStatus,
          ekycDoneBy: ekycDoneBy || undefined,
          ekycDoneOn: ekycDoneOn || undefined,
          headOfFamily: hofMatchesApplicant,
          assignedProjectIds: [],
          active: true,
        },
      };
    })
    .filter((r) => Boolean(r.worker.name || r.worker.jobCardNumber || r.worker.village));
}

export function downloadVbWorkerTemplate(format: 'xlsx' | 'csv'): void {
  const sampleRows = [
    {
      Village: 'Diusi',
      Ward: 'Ward 01',
      'Head of HouseHold - Name': 'Ramesh Singh',
      Caste: 'General',
      'Name of Applicant': 'Ramesh Singh',
      'Father/Husband Name': 'Mohan Singh',
      Gender: 'Male',
      'Job card number': 'UK-05-012-001/101',
      Disabled: 'No',
      Category: 'Unskilled',
      'eKYC Status': 'Done',
      'eKYC Done By': 'Gram Rozgar Sevak',
      'eKYC Done on': getTodayISO(),
    },
    {
      Village: 'Jakhnoli',
      Ward: 'Ward 07',
      'Head of HouseHold - Name': 'Ramesh Singh',
      Caste: 'General',
      'Name of Applicant': 'Kamla Devi',
      'Father/Husband Name': 'Ramesh Singh',
      Gender: 'Female',
      'Job card number': 'UK-05-012-001/101',
      Disabled: 'No',
      Category: 'Skilled',
      'eKYC Status': 'Pending',
      'eKYC Done By': '',
      'eKYC Done on': '',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'VB_GRAM_G_Workers');
  const fileBase = 'DigiGram_VB_GRAM_G_Workers_Template';
  if (format === 'xlsx') {
    XLSX.writeFile(wb, `${fileBase}.xlsx`);
  } else {
    XLSX.writeFile(wb, `${fileBase}.csv`, { bookType: 'csv' });
  }
}
