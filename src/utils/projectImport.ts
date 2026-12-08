import * as XLSX from 'xlsx';
import type { Project, ProjectStatus } from '../types';
import { getTodayISO } from './format';
import {
  findDuplicateProject,
  sanitizePhoneInput,
  validatePhone10,
  VILLAGE_WARDS,
} from './validation';

export interface ParsedProjectRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  project: Omit<Project, 'id' | 'createdAt'>;
}

const VALID_STATUSES: ProjectStatus[] = ['Planned', 'In Progress', 'On Hold', 'Completed'];

function normalizeHeader(header: string): string {
  return String(header ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  code: 'code',
  projectcode: 'code',
  workcode: 'code',
  projectid: 'code',

  name: 'name',
  projectname: 'name',
  workname: 'name',
  projectworkname: 'name',
  title: 'name',
  work: 'name',

  worktype: 'workType',
  workcategory: 'workType',
  category: 'workType',
  type: 'workType',

  gramsabha: 'gramSabha',
  panchayat: 'gramSabha',
  sabha: 'gramSabha',

  village: 'village',
  villagename: 'village',
  gaon: 'village',
  gram: 'village',

  ward: 'ward',
  wardno: 'ward',
  wardnumber: 'ward',

  scheme: 'scheme',
  fundsource: 'scheme',
  schemefundsource: 'scheme',
  fund: 'scheme',
  yojana: 'scheme',

  sanctionedbudget: 'sanctionedBudget',
  budget: 'sanctionedBudget',
  amount: 'sanctionedBudget',
  sanctionedamount: 'sanctionedBudget',
  estimate: 'sanctionedBudget',

  startdate: 'startDate',
  fromdate: 'startDate',

  targetenddate: 'targetEndDate',
  enddate: 'targetEndDate',
  todate: 'targetEndDate',
  completiondate: 'targetEndDate',

  status: 'status',
  projectstatus: 'status',

  physicalprogress: 'physicalProgress',
  progress: 'physicalProgress',

  targetmeasure: 'targetMeasure',
  target: 'targetMeasure',
  quantity: 'targetMeasure',

  achievedmeasure: 'achievedMeasure',
  achieved: 'achievedMeasure',

  supervisorname: 'supervisorName',
  supervisor: 'supervisorName',
  matename: 'supervisorName',
  mate: 'supervisorName',

  supervisorphone: 'supervisorPhone',
  phone: 'supervisorPhone',
  mobile: 'supervisorPhone',
  mobileno: 'supervisorPhone',
  contact: 'supervisorPhone',

  khaccharrate: 'khaccharRate',
  khacchardhulaiprice: 'khaccharRate',
  khaccharprice: 'khaccharRate',
  dhulairate: 'khaccharRate',

  khaccharrateunit: 'khaccharRateUnit',
  khaccharunit: 'khaccharRateUnit',
  dhulaiunit: 'khaccharRateUnit',

  notes: 'notes',
  remarks: 'notes',
  note: 'notes',
};

function parsePositiveNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : undefined;
  }
  const clean = String(raw ?? '')
    .replace(/[₹,\s]/g, '')
    .trim();
  if (!clean) return undefined;
  const num = Number(clean);
  return Number.isFinite(num) ? num : undefined;
}

function formatDateISO(raw: unknown, fallback: string): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const yyyy = raw.getFullYear();
    const mm = String(raw.getMonth() + 1).padStart(2, '0');
    const dd = String(raw.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (typeof raw === 'number' && raw > 20000 && raw < 90000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(raw ?? '').trim();
  if (!s) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return fallback;
}

function normalizeWard(rawWard: string, village: string): string {
  const clean = rawWard.trim();
  if (!clean) {
    const knownWards = VILLAGE_WARDS[village];
    if (knownWards && knownWards.length === 1) {
      return knownWards[0];
    }
    return '';
  }
  if (/^\d{1,2}$/.test(clean)) {
    return `Ward ${clean.padStart(2, '0')}`;
  }
  const wardNumMatch = clean.match(/^ward\s*0?(\d{1,2})$/i);
  if (wardNumMatch) {
    return `Ward ${wardNumMatch[1].padStart(2, '0')}`;
  }
  return clean;
}

function normalizeStatus(raw: string): ProjectStatus {
  const lower = raw.trim().toLowerCase();
  const found = VALID_STATUSES.find((s) => s.toLowerCase() === lower);
  if (found) return found;
  if (lower.includes('complete') || lower.includes('done')) return 'Completed';
  if (lower.includes('hold') || lower.includes('pause')) return 'On Hold';
  if (lower.includes('plan')) return 'Planned';
  return 'In Progress';
}

export async function parseProjectsFile(
  file: File,
  existingProjects: Project[]
): Promise<ParsedProjectRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('No worksheet found in uploaded file.');
  }
  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

  if (rawRows.length === 0) {
    throw new Error('Uploaded file has no project rows.');
  }

  const today = getTodayISO();
  const seenProjects = [...existingProjects];

  return rawRows
    .map((rawRow, idx) => {
      const mapped: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(rawRow)) {
        const canonical = HEADER_ALIASES[normalizeHeader(key)];
        if (canonical && mapped[canonical] === undefined) {
          mapped[canonical] = val;
        }
      }

      const rowNumber = idx + 2; // 1-based Excel row with header at row 1
      const errors: string[] = [];

      const name = String(mapped.name ?? '').trim();
      if (!name) errors.push('Project Name missing');

      const codeRaw = String(mapped.code ?? '').trim();
      const seq = existingProjects.length + idx + 1;
      const code = codeRaw || `GS-2026-${String(seq).padStart(2, '0')}`;

      const workType = String(mapped.workType ?? '').trim() || 'Rasta Nirman';
      const gramSabha = String(mapped.gramSabha ?? '').trim() || 'Diusi';
      const village = String(mapped.village ?? '').trim();
      const ward = normalizeWard(String(mapped.ward ?? ''), village);

      if (!village && !ward) {
        errors.push('Village or Ward No. required');
      } else if (village && !ward) {
        errors.push(`Ward No. required for ${village}`);
      }

      const scheme = String(mapped.scheme ?? '').trim() || 'VB-GRAM-G';
      const budget = parsePositiveNumber(mapped.sanctionedBudget);
      if (budget === undefined || budget <= 0) {
        errors.push('Valid Sanctioned Budget (> 0) required');
      }

      const startDate = formatDateISO(mapped.startDate, today);
      const targetEndDate = formatDateISO(mapped.targetEndDate, startDate);
      if (targetEndDate < startDate) {
        errors.push('Target End Date cannot be before Start Date');
      }

      const status = normalizeStatus(String(mapped.status ?? ''));
      const progressRaw = parsePositiveNumber(mapped.physicalProgress) ?? 0;
      const physicalProgress = Math.max(0, Math.min(100, Math.round(progressRaw)));

      const supervisorName = String(mapped.supervisorName ?? '').trim();
      const supervisorPhone = sanitizePhoneInput(String(mapped.supervisorPhone ?? ''));
      const phoneErr = validatePhone10(supervisorPhone, false);
      if (phoneErr) errors.push(phoneErr);

      const khaccharRaw = parsePositiveNumber(mapped.khaccharRate);
      const khaccharRate = khaccharRaw && khaccharRaw > 0 ? khaccharRaw : undefined;
      const khaccharRateUnit =
        String(mapped.khaccharRateUnit ?? '').trim() || 'Per Chakkar / Trip';

      const project: Omit<Project, 'id' | 'createdAt'> = {
        code,
        name,
        workType,
        gramSabha,
        village: village || undefined,
        ward,
        scheme,
        sanctionedBudget: budget ?? 0,
        startDate,
        targetEndDate,
        status,
        physicalProgress,
        targetMeasure: String(mapped.targetMeasure ?? '').trim(),
        achievedMeasure: String(mapped.achievedMeasure ?? '').trim(),
        supervisorName,
        supervisorPhone,
        khaccharRate,
        khaccharRateUnit,
        notes: String(mapped.notes ?? '').trim(),
      };

      const isBlankRow = !(
        project.name ||
        project.village ||
        project.ward ||
        project.sanctionedBudget > 0 ||
        project.supervisorName ||
        project.notes
      );

      if (!isBlankRow) {
        const dup = findDuplicateProject(project, seenProjects);
        if (dup) {
          errors.push(dup.message);
        } else if (errors.length === 0) {
          seenProjects.push({
            ...project,
            id: `temp_${rowNumber}`,
            createdAt: '',
          });
        }
      }

      return {
        rowNumber,
        valid: errors.length === 0,
        errors,
        project,
      };
    })
    .filter((row) => {
      // Ignore completely blank trailing rows in Excel
      const p = row.project;
      return Boolean(
        p.name || p.village || p.ward || p.sanctionedBudget > 0 || p.supervisorName || p.notes
      );
    });
}

const TEMPLATE_ROWS = [
  {
    Code: 'GS-2026-101',
    'Project Name': 'Diusi Ward 01 CC Rasta Nirman',
    'Work Category': 'Rasta Nirman',
    'Gram Sabha': 'Diusi',
    Village: 'Diusi',
    'Ward No': 'Ward 01',
    'Scheme / Fund Source': 'VB-GRAM-G',
    'Sanctioned Budget': 350000,
    'Start Date': '2026-12-08',
    'Target End Date': '2027-01-30',
    Status: 'In Progress',
    'Target Measure': '150 Meter CC Road',
    'Supervisor Name': 'Ramesh Singh',
    'Supervisor Phone': '9876543210',
    'Khacchar Rate': 120,
    'Khacchar Unit': 'Per Chakkar / Trip',
    Notes: 'Sample project 1',
  },
  {
    Code: 'GS-2026-102',
    'Project Name': 'Jakhnoli Jal Tanki Repair',
    'Work Category': 'Tank Nirman',
    'Gram Sabha': 'Diusi',
    Village: 'Jakhnoli',
    'Ward No': 'Ward 07',
    'Scheme / Fund Source': 'XV Finance Commission',
    'Sanctioned Budget': 220000,
    'Start Date': '2026-12-10',
    'Target End Date': '2027-02-15',
    Status: 'Planned',
    'Target Measure': '10,000 Ltr Tank',
    'Supervisor Name': 'Mohan Lal',
    'Supervisor Phone': '9811223344',
    'Khacchar Rate': 150,
    'Khacchar Unit': 'Per Bag / Katta',
    Notes: 'Sample project 2',
  },
];

export function downloadProjectTemplate(format: 'xlsx' | 'csv'): void {
  const worksheet = XLSX.utils.json_to_sheet(TEMPLATE_ROWS);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Projects');
  if (format === 'xlsx') {
    XLSX.writeFile(workbook, 'DigiGram_Projects_Template.xlsx');
  } else {
    XLSX.writeFile(workbook, 'DigiGram_Projects_Template.csv', { bookType: 'csv' });
  }
}
