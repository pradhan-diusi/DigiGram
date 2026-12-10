import * as XLSX from 'xlsx';
import type { WorkPlanItem, WorkPlanProgram } from '../types';
import { VILLAGE_NAMES, VILLAGE_WARDS } from './validation';

export interface ParsedWorkPlanRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  item: Omit<WorkPlanItem, 'id' | 'createdAt'>;
}

function normalizeHeader(header: string): string {
  // Keep both ASCII alphanumerics and Devanagari Hindi characters
  return String(header ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  sn: 'serialNo',
  sno: 'serialNo',
  serialno: 'serialNo',
  क्रसं: 'serialNo',
  क्रमांक: 'serialNo',

  gramsabha: 'gramSabha',
  grampanchayat: 'gramSabha',
  grampanchayatname: 'gramSabha',
  panchayat: 'gramSabha',
  sabha: 'gramSabha',
  ग्रामपंचायतकानाम: 'gramSabha',
  ग्रामसभा: 'gramSabha',

  planningyear: 'planningYear',
  planyear: 'planningYear',
  financialyear: 'planningYear',
  year: 'planningYear',
  fy: 'planningYear',
  वर्ष: 'planningYear',

  themename: 'themeName',
  theme: 'themeName',

  categoryofworks: 'categoryOfWorks',
  कार्यकावर्गवारविवरणcategoryofworks: 'categoryOfWorks',
  कार्यकावर्गवारविवरण: 'categoryOfWorks',
  कार्यकावर्ग: 'categoryOfWorks',

  activitycode: 'activityCode',
  workcode: 'activityCode',
  code: 'activityCode',

  activityname: 'activityName',
  activity: 'activityName',
  workname: 'activityName',
  चयनितकार्यकानाम: 'activityName',
  कार्यकानाम: 'activityName',

  activitydescription: 'activityDescription',
  description: 'activityDescription',
  activitydesc: 'activityDescription',

  sector: 'sector',

  locationofassetvillage: 'village',
  locationofasset: 'village',
  assetlocation: 'village',
  village: 'village',
  villagename: 'village',
  कार्यस्थलकेग्रामवतोककानाम: 'worksiteLocation',
  कार्यस्थलकानाम: 'worksiteLocation',
  ग्रामवतोककानाम: 'worksiteLocation',

  wardno: 'ward',
  ward: 'ward',
  wardnumber: 'ward',

  activitytype: 'activityType',
  type: 'activityType',
  typeofwork: 'typeOfWork',
  worktype: 'typeOfWork',

  schemename: 'schemeName',
  scheme: 'schemeName',
  fundsource: 'schemeName',

  workvillage: 'workVillage',

  benificiery: 'beneficiary',
  beneficiary: 'beneficiary',
  beneficiaries: 'beneficiary',
  benificiary: 'beneficiary',

  executingagency: 'implementingAgency',
  implementingagency: 'implementingAgency',
  agency: 'implementingAgency',
  कार्यदायीसंस्थाकानाम: 'implementingAgency',
  कार्यदायीसंस्था: 'implementingAgency',

  totalapprovedcost: 'estimatedCost',
  totalapprovedcosr: 'estimatedCost',
  approvedcost: 'estimatedCost',
  estimatedcost: 'estimatedCost',
  estimatecost: 'estimatedCost',
  estimate: 'estimatedCost',
  totalcost: 'estimatedCost',
  कार्यकीकुललागत: 'estimatedCost',
  कुललागत: 'estimatedCost',

  allotedfund: 'allottedFund',
  allottedfund: 'allottedFund',
  allotedamount: 'allottedFund',
  allottedamount: 'allottedFund',
  sanctionedfund: 'allottedFund',

  scfund: 'scFund',
  stfund: 'stFund',
};

function parseAmount(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : 0;
  }
  const clean = String(raw ?? '')
    .replace(/[₹,\s]/g, '')
    .trim();
  if (!clean) return 0;
  const num = Number(clean);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
}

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

function parseWorksiteLocation(rawLocation: string): {
  village: string;
  ward: string;
  tokNote: string;
} {
  const clean = rawLocation.trim();
  if (!clean) return { village: '', ward: '', tokNote: '' };

  const matchedVillage = VILLAGE_NAMES.find((v) =>
    clean.toLowerCase().includes(v.toLowerCase())
  );
  const wardMatch = clean.match(/ward\s*0?(\d{1,2})/i);
  const explicitWard = wardMatch ? `Ward ${wardMatch[1].padStart(2, '0')}` : '';

  if (matchedVillage) {
    const knownWards = VILLAGE_WARDS[matchedVillage];
    const autoWard = explicitWard || (knownWards?.length === 1 ? knownWards[0] : '');
    return {
      village: matchedVillage,
      ward: autoWard,
      tokNote: clean,
    };
  }

  return {
    village: clean,
    ward: explicitWard,
    tokNote: clean,
  };
}

export async function parseWorkPlanFile(
  file: File,
  program: WorkPlanProgram,
  fallbackYear: string,
  fallbackGramSabha = 'Diusi'
): Promise<ParsedWorkPlanRow[]> {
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

      const serialNo = String(mapped.serialNo ?? '').trim();
      const gramSabha = String(mapped.gramSabha ?? '').trim() || fallbackGramSabha;
      const planningYear = String(mapped.planningYear ?? '').trim() || fallbackYear;
      const categoryOfWorks = String(mapped.categoryOfWorks ?? '').trim();
      const typeOfWork = String(mapped.typeOfWork ?? '').trim();
      const beneficiary = String(mapped.beneficiary ?? '').trim();
      const themeName =
        String(mapped.themeName ?? '').trim() || categoryOfWorks || 'General Theme';
      const activityName =
        String(mapped.activityName ?? '').trim() ||
        typeOfWork ||
        categoryOfWorks;
      const yearDigits = planningYear.replace(/[^0-9]/g, '').slice(0, 4) || '2026';
      const activityCodeRaw = String(mapped.activityCode ?? '').trim();
      const snPadded = serialNo ? serialNo.padStart(3, '0') : String(idx + 1).padStart(3, '0');
      const activityCode =
        activityCodeRaw ||
        (program === 'VB-GRAM-G' ? `VBG-${yearDigits}-${snPadded}` : `ACT-${yearDigits}-${snPadded}`);

      const workVillageRaw = String(mapped.workVillage ?? '').trim();
      const worksiteRaw = String(mapped.worksiteLocation ?? '').trim() || workVillageRaw;
      const parsedSite = worksiteRaw ? parseWorksiteLocation(worksiteRaw) : null;
      const village =
        String(mapped.village ?? '').trim() ||
        workVillageRaw ||
        parsedSite?.village ||
        '';
      const ward = normalizeWard(
        String(mapped.ward ?? '') || parsedSite?.ward || '',
        village
      );

      const activityDescription =
        String(mapped.activityDescription ?? '').trim() ||
        (parsedSite?.tokNote && parsedSite.tokNote !== village
          ? `Worksite: ${parsedSite.tokNote}`
          : '');

      const sector = String(mapped.sector ?? '').trim() || typeOfWork || categoryOfWorks;
      const activityType =
        typeOfWork ||
        String(mapped.activityType ?? '').trim() ||
        (program === 'VB-GRAM-G' ? categoryOfWorks || 'VB-GRAM-G Work' : 'New');
      const defaultScheme =
        program === 'VB-GRAM-G' ? 'VB-GRAM-G' : 'XV Finance Commission';
      const schemeName = String(mapped.schemeName ?? '').trim() || defaultScheme;
      const implementingAgency = String(mapped.implementingAgency ?? '').trim();

      const estimatedCost = parseAmount(mapped.estimatedCost);
      const allottedFundRaw = parseAmount(mapped.allottedFund);
      const allottedFund =
        allottedFundRaw > 0
          ? allottedFundRaw
          : program === 'VB-GRAM-G'
            ? estimatedCost
            : 0;
      const scFund = parseAmount(mapped.scFund);
      const stFund = parseAmount(mapped.stFund);

      if (!activityName) {
        errors.push(
          program === 'VB-GRAM-G' ? 'Type of Work / Activity Name missing' : 'Activity Name missing'
        );
      }
      if (!planningYear) errors.push('Planning Year missing');
      if (estimatedCost <= 0 && allottedFund <= 0) {
        errors.push(
          program === 'VB-GRAM-G'
            ? 'Total Approved Cost (> 0) required'
            : 'Estimated Cost or Alloted Fund (> 0) required'
        );
      }

      return {
        rowNumber,
        valid: errors.length === 0,
        errors,
        item: {
          program,
          serialNo: serialNo || (program === 'VB-GRAM-G' ? String(idx + 1) : undefined),
          gramSabha,
          planningYear,
          themeName,
          activityCode,
          activityName,
          activityDescription,
          sector,
          village,
          ward,
          activityType,
          schemeName,
          implementingAgency: implementingAgency || undefined,
          beneficiary: beneficiary || undefined,
          estimatedCost,
          allottedFund,
          scFund,
          stFund,
        },
      };
    })
    .filter((row) => {
      const it = row.item;
      return Boolean(
        it.activityName ||
          it.activityDescription ||
          it.village ||
          it.estimatedCost > 0 ||
          it.allottedFund > 0
      );
    });
}

export function downloadWorkPlanTemplate(
  program: WorkPlanProgram,
  planningYear: string,
  format: 'xlsx' | 'csv'
): void {
  const sampleRows =
    program === 'VB-GRAM-G'
      ? [
          {
            SN: 1,
            'Gram Panchayat': 'Diusi',
            'Category of Works': 'Water Conservation',
            'Type of Work': 'Jakhnoli Check Dam & Irrigation Channel',
            'Work Village': 'Jakhnoli',
            Benificiery: 'Gram Sabha Community / Farmers',
            'Total Approved Cost': 420000,
            'Executing Agency': 'Gram Panchayat Diusi',
          },
          {
            SN: 2,
            'Gram Panchayat': 'Diusi',
            'Category of Works': 'Rural Connectivity / CC Rasta',
            'Type of Work': 'Diusi Ward 01 Se Link Road Tak CC Marg',
            'Work Village': 'Diusi',
            Benificiery: 'Diusi Ward 01 Residents',
            'Total Approved Cost': 310000,
            'Executing Agency': 'Gram Panchayat Diusi',
          },
        ]
      : [
          {
            'Gram Sabha': 'Diusi',
            'Planning Year': planningYear,
            'Theme Name': 'Theme 4 - Water Sufficient Village',
            'Activity Code': 'FC-2026-101',
            'Activity Name': 'Diusi Ward 01 CC Road & Naali Nirman',
            'Activity Description': '180m CC Road and side drain repair from Primary School to Panchayat Ghar',
            Sector: 'Roads & Drains',
            'Location of Asset (Village)': 'Diusi',
            'Ward No.': 'Ward 01',
            'Activity Type': 'Fresh Work / Capital',
            'Scheme Name': 'XV Finance Commission',
            'Estimated Cost': 350000,
            'Alloted Fund': 320000,
            'SC Fund': 45000,
            'ST Fund': 0,
          },
          {
            'Gram Sabha': 'Diusi',
            'Planning Year': planningYear,
            'Theme Name': 'Theme 1 - Poverty Free & Enhanced Livelihoods Village',
            'Activity Code': 'FC-2026-102',
            'Activity Name': 'Bagasu Drinking Water Tank Repair',
            'Activity Description': 'Waterproofing, plaster and pipeline distribution standpost work',
            Sector: 'Drinking Water',
            'Location of Asset (Village)': 'Bagasu',
            'Ward No.': 'Ward 05',
            'Activity Type': 'Maintenance',
            'Scheme Name': 'Fourth State Finance Commission',
            'Estimated Cost': 185000,
            'Alloted Fund': 185000,
            'SC Fund': 0,
            'ST Fund': 0,
          },
        ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'WorkPlan');
  const slug = program === 'VB-GRAM-G' ? 'VB_GRAM_G' : 'Finance_Commission';
  const fileBase = `DigiGram_WorkPlan_${slug}_${planningYear}`;
  if (format === 'xlsx') {
    XLSX.writeFile(workbook, `${fileBase}.xlsx`);
  } else {
    XLSX.writeFile(workbook, `${fileBase}.csv`, { bookType: 'csv' });
  }
}
