import type {
  AssetCategoryCode,
  AssetStatus,
  AssetType,
  GramAsset,
} from '../types';

export interface AssetCategoryDefinition {
  assetType: AssetType;
  code: AssetCategoryCode;
  name: string;
  items: string[];
}

export const ASSET_TYPES: AssetType[] = ['Immovable', 'Movable', 'Natural & Land'];

/**
 * 3-Level Master Hierarchy:
 * Level 1: Asset Type (Immovable / Movable / Natural & Land)
 * Level 2: Category (with 3-letter Code)
 * Level 3: Specific Asset Name / Sub-Category
 */
export const ASSET_MASTER_CATALOG: AssetCategoryDefinition[] = [
  {
    assetType: 'Immovable',
    code: 'BLD',
    name: '1. Buildings & Community Spaces',
    items: [
      'Panchayat Bhawan',
      'Community Hall / Barat Ghar',
      'Anganwadi Kendra',
      'Primary School Building',
      'Sub-Health Center (ANM Center)',
      'Mahila Mangal Dal Bhawan',
      'Yuvak Mangal Dal Bhawan',
      'Community Gaushala (Pashu Ashray)',
      'Passenger / Bus Shelter (Yatri Shed)',
      'Shamshan Ghat Shed & Boundary',
    ],
  },
  {
    assetType: 'Immovable',
    code: 'RDC',
    name: '2. Roads, Paths & Connectivity',
    items: [
      'CC Road (Cement Concrete)',
      'Kharanja / Interlocking Tile Path',
      'Pedestal Path / Pagdandi (Pakka Rasta)',
      'Retaining Wall (Pushta / Safety Wall)',
      'Culvert / Small Bridge (Puliya)',
      'Roadside Drain (Nali)',
    ],
  },
  {
    assetType: 'Immovable',
    code: 'WTR',
    name: '3. Water & Irrigation',
    items: [
      'Water Storage Tank (Jal Kund / Hauz)',
      'Naula / Baori (Traditional Water Source)',
      'Handpump (India Mark-II)',
      'Check Dam',
      'Chal-Khal (Rainwater Harvesting Pit)',
      'Amrit Sarovar / Community Pond',
      'Irrigation Canal (Gool / Nahar)',
      'Standpost / Public Tap (JJM)',
    ],
  },
  {
    assetType: 'Immovable',
    code: 'SAN',
    name: '4. Sanitation & Waste',
    items: [
      'Community Sanitary Complex (CSC / Sarvajanik Shauchalaya)',
      'Solid Waste Segregation Shed (Kachra Ghar)',
      'Compost Pit / Vermicompost Unit',
      'Community Soak Pit',
      'Incinerator Unit',
    ],
  },
  {
    assetType: 'Immovable',
    code: 'REC',
    name: '5. Sports & Public Recreation',
    items: [
      'Playground / Khel Maidan',
      'Open Gym Equipment Set',
      'Public Chabutra / Chaupal',
      "Children's Park / Jhula Set",
    ],
  },
  {
    assetType: 'Movable',
    code: 'ENR',
    name: '6. Streetlights & Energy',
    items: [
      'Solar Street Light',
      'High-Mast Solar Light',
      'LED Street Light (Electric)',
      'Rooftop Solar Panel System',
      'Inverter & Battery Backup',
    ],
  },
  {
    assetType: 'Movable',
    code: 'OFC',
    name: '7. Office & IT Equipment',
    items: [
      'Desktop Computer',
      'Laptop',
      'Printer / Scanner',
      'Biometric / Fingerprint Device',
      'Almirah (Steel/Iron)',
      'Office Table & Chairs',
      'Plastic Chairs (Event/Meeting use)',
      'Dari / Carpet / Tent Material',
      'Public Address (PA) System / Mike',
    ],
  },
  {
    assetType: 'Movable',
    code: 'TLS',
    name: '8. Sanitation & Field Tools',
    items: [
      'Garbage Collection Cart / E-Rickshaw',
      'Twin-Bin Dustbin Set',
      'Fogging Machine',
      'Brush Cutter (Grass Cutting Machine)',
      'Water Tanker (Trolley)',
      'Construction Tools (Belcha, Gaiti, Tasla set)',
    ],
  },
  {
    assetType: 'Natural & Land',
    code: 'LND',
    name: '9. Panchayat Land & Forest',
    items: [
      'Gram Sabha Banjar Land',
      'Charagah (Pasture Land)',
      'Khalihan Land',
      'Community Plantation / Orchard',
      'Revenue Shops (Kiraye ki Dukanein)',
    ],
  },
];

export const ASSET_FUNDING_SOURCES: string[] = [
  '15th FC',
  'State Finance (SFC)',
  'VB-G RAM G / MGNREGA',
  'MP/MLA Fund',
  'OSR (Own Source)',
  'Other',
];

export const ASSET_STATUSES: AssetStatus[] = [
  'Functional (Working)',
  'Needs Repair',
  'Damaged / Non-Functional',
  'Written-Off',
];

export const ASSET_CUSTODIAN_ROLES: string[] = [
  'Ward Member',
  'Anganwadi Worker',
  'Pradhan / Secretary',
  'School Headmaster',
  'Mahila Mangal Dal',
  'Yuvak Mangal Dal',
  'Jal Samiti / Pump Operator',
  'Caretaker / Other',
];

export const ASSET_FINANCIAL_YEARS: string[] = [
  '2027-2028',
  '2026-2027',
  '2025-2026',
  '2024-2025',
  '2023-2024',
  '2022-2023',
  'Before 2022',
];

export function getCategoriesForType(assetType: AssetType): AssetCategoryDefinition[] {
  return ASSET_MASTER_CATALOG.filter((c) => c.assetType === assetType);
}

export function getCategoryByCode(code: AssetCategoryCode): AssetCategoryDefinition {
  return ASSET_MASTER_CATALOG.find((c) => c.code === code) ?? ASSET_MASTER_CATALOG[0];
}

export function deriveVillageCode(village: string, gramSabha = 'DIUSI'): string {
  const letters = (village || gramSabha || 'DIU')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  if (letters.length >= 3) return letters.slice(0, 3);
  return letters.padEnd(3, 'X');
}

export function extractYearDigits(financialYear: string): string {
  const match = (financialYear || '').match(/\d{4}/);
  return match ? match[0] : String(new Date().getFullYear());
}

/**
 * Generates unique structured Asset ID:
 * Format: GP-<VILLAGE_3_CODE>-<CATEGORY_CODE>-<YEAR>-<SERIAL>
 * Example: GP-DIU-BLD-2026-001
 */
export function generateNextAssetId(
  village: string,
  gramSabha: string,
  categoryCode: AssetCategoryCode,
  financialYear: string,
  existingAssets: GramAsset[],
  excludeAssetId?: string
): string {
  const vCode = deriveVillageCode(village, gramSabha);
  const year = extractYearDigits(financialYear);
  const prefix = `GP-${vCode}-${categoryCode}-${year}-`;

  let maxSerial = 0;
  for (const asset of existingAssets) {
    if (excludeAssetId && asset.id === excludeAssetId) continue;
    const code = (asset.assetCode || '').trim().toUpperCase();
    if (code.startsWith(prefix)) {
      const tail = Number.parseInt(code.slice(prefix.length), 10);
      if (Number.isFinite(tail) && tail > maxSerial) {
        maxSerial = tail;
      }
    }
  }

  return `${prefix}${String(maxSerial + 1).padStart(3, '0')}`;
}
