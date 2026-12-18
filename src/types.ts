export type ProjectWorkType = string;

export const DEFAULT_WORK_TYPES: string[] = [
  'Rasta Nirman',
  'Tank Nirman',
  'Safai Abhiyan',
  'Naali / Drainage',
  'Samudayik Bhawan',
  'Solar / Street Light',
  'Other',
];

export const DEFAULT_GRAM_SABHAS: string[] = ['Diusi'];

export const DEFAULT_SCHEMES: string[] = [
  'VB-GRAM-G',
  'XV Finance Commission',
  'XVI Finance Commission',
  'Fourth State Finance Commission',
  'Own Funds',
];

export const DEFAULT_BANKS: string[] = [
  'State Bank of India (SBI)',
  'Uttarakhand Gramin Bank',
  'Punjab National Bank (PNB)',
  'Bank of Baroda',
  'Canara Bank',
  'Union Bank of India',
  'Cooperative Bank',
  'Post Office / IPPB',
  'HDFC Bank',
  'ICICI Bank',
];

export type ProjectStatus = 'Planned' | 'In Progress' | 'On Hold' | 'Completed';

export type WorkPlanProgram = 'Finance Commission' | 'VB-GRAM-G';

export interface WorkPlanItem {
  id: string;
  program: WorkPlanProgram;
  serialNo?: string;
  gramSabha: string;
  planningYear: string;
  themeName: string;
  activityCode: string;
  activityName: string;
  activityDescription: string;
  sector: string;
  village: string;
  ward: string;
  activityType: string;
  schemeName: string;
  implementingAgency?: string;
  beneficiary?: string;
  estimatedCost: number;
  allottedFund: number;
  scFund: number;
  stFund: number;
  createdAt: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  workType: ProjectWorkType;
  gramSabha: string;
  village?: string;
  ward: string;
  scheme: string;
  sanctionedBudget: number;
  startDate: string;
  targetEndDate: string;
  status: ProjectStatus;
  physicalProgress: number; // 0 - 100
  targetMeasure: string;
  achievedMeasure: string;
  supervisorName: string;
  supervisorPhone: string;
  khaccharRate?: number;
  khaccharRateUnit?: string;
  notes: string;
  workPlanId?: string;
  planningYear?: string;
  themeName?: string;
  sector?: string;
  implementingAgency?: string;
  beneficiary?: string;
  activityDescription?: string;
  estimatedCost?: number;
  allottedFund?: number;
  scFund?: number;
  stFund?: number;
  createdAt: string;
}

export type VendorType = string;

export const VENDOR_TYPES: string[] = [
  'Hardware Wala',
  'Transport Wala',
  'Khacchar Dhulai Wala',
  'Other',
];

export interface Vendor {
  id: string;
  name: string;
  vendorType: VendorType;
  businessName?: string;
  phone: string;
  village?: string;
  ward?: string;
  villageOrWard: string;
  upiOrBank: string;
  bankName?: string;
  bankAccountNumber?: string;
  ifscCode?: string;
  defaultRate?: number;
  rateUnit?: string;
  notes?: string;
  active: boolean;
}

export type WorkerRole = string;

export type WorkerDatabaseType = 'regular' | 'vb-gram-g';
export type VbGramWorkerType = 'Skilled' | 'Unskilled';
export type EkycStatus = 'Done' | 'Pending' | 'eKYC Done';
export type WorkerGender = 'Male' | 'Female' | 'Other';
export type WorkerCaste = 'General' | 'SC' | 'ST' | 'OBC' | 'Other';

export const DEFAULT_WORKER_ROLES: string[] = [
  'Mazdoor',
  'Rajmistri',
  'Beldar',
  'Safai Karmi',
  'Mate / Supervisor',
  'Driver / Operator',
  'Other',
];

export interface Worker {
  id: string;
  workerCategory?: WorkerDatabaseType;
  name: string;
  phone: string;
  role: WorkerRole;
  defaultDailyWage: number;
  villageOrWard: string;
  village?: string;
  ward?: string;
  upiOrBank: string;
  bankName?: string;
  bankAccountNumber?: string;
  ifscCode?: string;
  jobCardNumber?: string;
  headOfHouseholdName?: string;
  caste?: WorkerCaste;
  fatherHusbandName?: string;
  gender?: WorkerGender;
  disabled?: boolean;
  vbWorkerType?: VbGramWorkerType;
  ekycStatus?: EkycStatus;
  ekycDoneBy?: string;
  ekycDoneOn?: string;
  headOfFamily?: boolean;
  assignedProjectIds: string[];
  active: boolean;
}

export type AttendanceStatus = 'Present' | 'Full' | 'Half' | 'Absent' | 'Overtime';
export type NmmsAttendanceStatus = 'Marked' | 'Not Marked';

export interface AttendanceRecord {
  id: string;
  projectId: string;
  workerId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  multiplier: number; // 1, 0.5, 0, 1.5
  dailyWageApplied: number;
  overtimeBonus: number;
  computedWage: number;
  taskNote: string;
  nmmsStatus?: NmmsAttendanceStatus;
  nmmsMarkedDate?: string; // YYYY-MM-DD
}

export interface VbGramWageRates {
  skilledWage: number;
  unskilledWage: number;
}

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'PFMS' | 'Credit / Udhar';

export interface WorkerPayment {
  id: string;
  projectId: string;
  workerId: string;
  date: string;
  amount: number;
  paymentType: 'Wage Payout' | 'Advance' | 'Final Settlement';
  mode: Exclude<PaymentMode, 'Credit / Udhar'>;
  referenceNo: string;
  notes: string;
}

export type ExpenseCategory =
  | 'Material'
  | 'Dhulai'
  | 'Transportation'
  | 'Machine / Equipment'
  | 'Contractor / Mistri'
  | 'Safai Supplies'
  | 'Misc / Other';

export type PaymentStatus = 'Paid' | 'Partial' | 'Pending';

export interface ExpenseItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface Expense {
  id: string;
  projectId: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  subCategory: string;
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  totalAmount: number;
  items?: ExpenseItem[];
  vendorId?: string;
  vendorName: string;
  vendorPhone: string;
  billNo: string;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  paymentMode: PaymentMode;
  paidDate: string;
  notes: string;
}

export interface DailyLog {
  id: string;
  projectId: string;
  date: string;
  workSummary: string;
  measurementNote: string;
  issuesOrRemarks: string;
}

export interface ProjectAssignment {
  id: string;
  projectId: string;
  workerId: string;
  role: WorkerRole;
  dailyWage: number;
  assignedDate: string;
}

export type ManagedListKey =
  | 'workTypes'
  | 'schemes'
  | 'gramSabhas'
  | 'villages'
  | 'banks'
  | 'workerRoles'
  | 'vendorTypes';

export interface ManagedLists {
  workTypes?: string[];
  schemes?: string[];
  gramSabhas?: string[];
  villages?: string[];
  villageWards?: Record<string, string[]>;
  banks?: string[];
  workerRoles?: string[];
  vendorTypes?: string[];
}

export type PortalThemeId =
  | 'saffron'
  | 'emerald'
  | 'ocean'
  | 'indigo'
  | 'teal'
  | 'crimson'
  | 'amber'
  | 'violet'
  | 'slate'
  | 'forest'
  | 'custom';

export interface PortalSetupSettings {
  logoDataUrl?: string;
  faviconDataUrl?: string;
  logoSize: number;
  menuIconSize: number;
  fontSize: number;
  themeId: PortalThemeId;
  customThemeColor?: string;
  backgroundId?: string;
  backgroundCustomUrl?: string;
}

export type AssetType = 'Immovable' | 'Movable' | 'Natural & Land';

export type AssetCategoryCode =
  | 'BLD'
  | 'RDC'
  | 'WTR'
  | 'SAN'
  | 'REC'
  | 'ENR'
  | 'OFC'
  | 'TLS'
  | 'LND';

export type AssetStatus =
  | 'Functional (Working)'
  | 'Needs Repair'
  | 'Damaged / Non-Functional'
  | 'Written-Off';

export interface GramAsset {
  id: string;
  assetCode: string; // e.g., GP-DIU-BLD-2026-001
  gramSabha: string;
  assetType: AssetType;
  categoryCode: AssetCategoryCode;
  categoryName: string;
  assetName: string;
  customTitle?: string;
  village: string;
  ward: string;
  fundingSource: string;
  financialYear: string;
  completionDate?: string;
  totalCost: number;
  latitude?: string;
  longitude?: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
  status: AssetStatus;
  custodianName: string;
  custodianRole?: string;
  custodianPhone?: string;
  linkedProjectId?: string;
  notes?: string;
  createdAt: string;
}

export type PermissionKey =
  | 'dashboard.view'
  | 'workplan.view'
  | 'workplan.manage'
  | 'projects.view'
  | 'projects.create'
  | 'projects.attendance'
  | 'projects.expenses'
  | 'assets.view'
  | 'assets.manage'
  | 'workers.view'
  | 'workers.manage'
  | 'payments.view'
  | 'payments.manage'
  | 'reports.view'
  | 'records.delete';

export interface AppRole {
  id: string;
  name: string;
  description?: string;
  isSystem?: boolean;
  permissions: PermissionKey[];
  createdAt: string;
}

export interface AppUser {
  id: string;
  username: string;
  fullName: string;
  password: string;
  roleId: string;
  isSuperAdmin?: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface DigiGramData {
  projects: Project[];
  workPlans?: WorkPlanItem[];
  workers: Worker[];
  vbGramWageRates?: VbGramWageRates;
  vendors?: Vendor[];
  assignments: ProjectAssignment[];
  attendance: AttendanceRecord[];
  workerPayments: WorkerPayment[];
  expenses: Expense[];
  dailyLogs: DailyLog[];
  customWorkTypes?: string[];
  customSchemes?: string[];
  customGramSabhas?: string[];
  customVillages?: string[];
  customVillageWards?: Record<string, string[]>;
  customBanks?: string[];
  managedLists?: ManagedLists;
  portalSetup?: PortalSetupSettings;
  roles?: AppRole[];
  users?: AppUser[];
  assets?: GramAsset[];
}

export type ActiveTab =
  | 'dashboard'
  | 'workplan'
  | 'projects'
  | 'assets'
  | 'workers'
  | 'payments'
  | 'reports';

export type ProjectDetailSubTab =
  | 'overview'
  | 'team'
  | 'attendance'
  | 'expenses'
  | 'payments';
