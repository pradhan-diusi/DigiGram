import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Edit3,
  LayoutGrid,
  Lock,
  MapPin,
  Plus,
  Table2,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  type AttendanceStatus,
  type DailyLog,
  type DigiGramData,
  type Expense,
  type ManagedListKey,
  type NmmsAttendanceStatus,
  type Project,
  type ProjectAssignment,
  type ProjectDetailSubTab,
  type ProjectStatus,
  type ProjectWorkType,
  type VbGramWageRates,
  type Worker,
  type WorkerPayment,
  type WorkerRole,
  type WorkPlanItem,
} from '../types';
import { computeProjectSummary } from '../utils/calculations';
import { formatDateIN, formatINR, getTodayISO } from '../utils/format';
import { getDropdownOptions, getVillageWardOptions } from '../utils/lists';
import {
  findDuplicateProject,
  sanitizeIntegerInput,
  sanitizePhoneInput,
  validatePhone10,
} from '../utils/validation';
import { BulkProjectUploadModal } from './BulkProjectUploadModal';
import { DropdownEditorModal } from './DropdownEditorModal';
import { ProjectDetailView } from './ProjectDetailView';
import { Badge, Modal } from './ui/Primitives';

interface ProjectsViewProps {
  data: DigiGramData;
  activeProjectId: string | null;
  activeSubTab: ProjectDetailSubTab;
  onOpenProject: (projectId: string | null, subTab?: ProjectDetailSubTab) => void;
  onChangeSubTab: (subTab: ProjectDetailSubTab) => void;
  onAddProject: (proj: Omit<Project, 'id' | 'createdAt'>) => Project;
  onAddProjectsBulk: (items: Array<Omit<Project, 'id' | 'createdAt'>>) => Project[];
  onUpdateProject: (id: string, patch: Partial<Project>) => void;
  onDeleteProject: (id: string) => void;
  onAddCustomWorkType: (name: string) => void;
  onAddCustomScheme: (name: string) => void;
  onAddCustomGramSabha: (name: string) => void;
  onAddCustomVillage: (name: string) => void;
  onAddCustomVillageWard: (village: string, ward: string) => void;
  onSaveManagedList: (
    key: ManagedListKey,
    nextItems: string[],
    renames?: Array<{ from: string; to: string }>
  ) => void;
  onSaveVillageWardsList: (
    village: string,
    nextWards: string[],
    renames?: Array<{ from: string; to: string }>
  ) => void;
  onAssignWorker: (params: {
    projectId: string;
    workerId: string;
    role: WorkerRole;
    dailyWage: number;
  }) => void;
  onUpdateAssignment: (
    projectId: string,
    workerId: string,
    patch: Partial<Pick<ProjectAssignment, 'role' | 'dailyWage'>>
  ) => void;
  onUnassignWorker: (projectId: string, workerId: string) => void;
  onAddWorker: (w: Omit<Worker, 'id'>) => Worker;
  onMarkAttendance: (params: {
    projectId: string;
    workerId: string;
    date: string;
    status: AttendanceStatus;
    dailyWageApplied: number;
    overtimeBonus?: number;
    taskNote?: string;
    nmmsStatus?: NmmsAttendanceStatus;
    nmmsMarkedDate?: string;
  }) => void;
  onUpdateVbGramWageRates?: (
    rates: VbGramWageRates,
    options?: { syncExistingAttendance?: boolean }
  ) => void;
  onRemoveAttendance: (id: string) => void;
  onAddWorkerPayment: (p: Omit<WorkerPayment, 'id'>) => void;
  onAddExpense: (exp: Omit<Expense, 'id'>) => void;
  onUpdateExpense: (id: string, patch: Partial<Expense>) => void;
  onDeleteExpense: (id: string) => void;
  onAddDailyLog: (log: Omit<DailyLog, 'id'>) => void;
  onDeleteDailyLog: (id: string) => void;
  openCreateModalSignal: number;
  prefillActivity?: WorkPlanItem | null;
  onClearPrefillActivity?: () => void;
  onGoToWorkPlan?: () => void;
}

const STATUS_OPTIONS: ProjectStatus[] = ['Planned', 'In Progress', 'On Hold', 'Completed'];

const STATUS_TONE: Record<ProjectStatus, 'slate' | 'emerald' | 'amber' | 'sky'> = {
  Planned: 'slate',
  'In Progress': 'sky',
  'On Hold': 'amber',
  Completed: 'emerald',
};

type ProjectFormState = Omit<
  Project,
  'id' | 'createdAt' | 'sanctionedBudget' | 'khaccharRate'
> & {
  sanctionedBudget: number | '';
  khaccharRate: number | '';
};

const EMPTY_FORM: ProjectFormState = {
  code: '',
  name: '',
  workType: 'Rasta Nirman',
  gramSabha: 'Diusi',
  village: '',
  ward: '',
  scheme: 'VB-GRAM-G',
  sanctionedBudget: '',
  startDate: getTodayISO(),
  targetEndDate: getTodayISO(),
  status: 'In Progress',
  physicalProgress: 0,
  targetMeasure: '',
  achievedMeasure: '',
  supervisorName: '',
  supervisorPhone: '',
  khaccharRate: '',
  khaccharRateUnit: 'Per Chakkar / Trip',
  notes: '',
};

type ProjectFormErrors = Partial<
  Record<
    'code' | 'name' | 'gramSabha' | 'village' | 'ward' | 'scheme' | 'sanctionedBudget' | 'targetEndDate' | 'supervisorPhone' | 'workPlanId',
    string
  >
>;

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  data,
  activeProjectId,
  activeSubTab,
  onOpenProject,
  onChangeSubTab,
  onAddProject,
  onAddProjectsBulk,
  onUpdateProject,
  onDeleteProject,
  onAddCustomWorkType,
  onAddCustomScheme,
  onAddCustomGramSabha,
  onAddCustomVillage,
  onAddCustomVillageWard,
  onSaveManagedList,
  onSaveVillageWardsList,
  onAssignWorker,
  onUpdateAssignment,
  onUnassignWorker,
  onAddWorker,
  onMarkAttendance,
  onRemoveAttendance,
  onUpdateVbGramWageRates,
  onAddWorkerPayment,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
  onAddDailyLog,
  onDeleteDailyLog,
  openCreateModalSignal,
  prefillActivity,
  onClearPrefillActivity,
  onGoToWorkPlan,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<ProjectFormErrors>({});
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'ALL'>('ALL');
  const [yearListFilter, setYearListFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Work Plan cascading selector state inside Create Project modal
  const [planYearFilter, setPlanYearFilter] = useState<string>('ALL');
  const [planSchemeFilter, setPlanSchemeFilter] = useState<string>('ALL');
  const [planThemeFilter, setPlanThemeFilter] = useState<string>('ALL');
  const [selectedActivityId, setSelectedActivityId] = useState<string>('');

  const [addingCustomCategory, setAddingCustomCategory] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState('');

  const [addingCustomScheme, setAddingCustomScheme] = useState(false);
  const [customSchemeInput, setCustomSchemeInput] = useState('');

  const [addingCustomGramSabha, setAddingCustomGramSabha] = useState(false);
  const [customGramSabhaInput, setCustomGramSabhaInput] = useState('');

  const [addingCustomVillage, setAddingCustomVillage] = useState(false);
  const [customVillageInput, setCustomVillageInput] = useState('');

  const [addingCustomWard, setAddingCustomWard] = useState(false);
  const [customWardInput, setCustomWardInput] = useState('');

  const [listEditor, setListEditor] = useState<
    | { kind: 'list'; key: ManagedListKey; title: string }
    | { kind: 'wards'; village: string }
    | null
  >(null);

  const availableWorkTypes = useMemo(() => getDropdownOptions(data, 'workTypes'), [data]);
  const availableSchemes = useMemo(() => getDropdownOptions(data, 'schemes'), [data]);
  const availableGramSabhas = useMemo(() => getDropdownOptions(data, 'gramSabhas'), [data]);
  const availableVillages = useMemo(() => getDropdownOptions(data, 'villages'), [data]);

  const availableWardsForVillage = useMemo(() => {
    const v = (form.village ?? '').trim();
    if (!v) return [];
    const list = getVillageWardOptions(data, v);
    if (form.ward.trim() && !list.some((w) => w.toLowerCase() === form.ward.trim().toLowerCase())) {
      return [...list, form.ward.trim()];
    }
    return list;
  }, [form.village, form.ward, data]);

  const workPlans = useMemo(() => data.workPlans ?? [], [data.workPlans]);

  const wpYears = useMemo(() => {
    const set = new Set<string>();
    for (const w of workPlans) {
      if (w.planningYear.trim()) set.add(w.planningYear.trim());
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [workPlans]);

  const wpSchemes = useMemo(() => {
    const set = new Set<string>();
    for (const w of workPlans) {
      if (planYearFilter !== 'ALL' && w.planningYear !== planYearFilter) continue;
      if (w.schemeName.trim()) set.add(w.schemeName.trim());
    }
    return Array.from(set);
  }, [workPlans, planYearFilter]);

  const wpThemes = useMemo(() => {
    const set = new Set<string>();
    for (const w of workPlans) {
      if (planYearFilter !== 'ALL' && w.planningYear !== planYearFilter) continue;
      if (planSchemeFilter !== 'ALL' && w.schemeName !== planSchemeFilter) continue;
      if (w.themeName.trim()) set.add(w.themeName.trim());
    }
    return Array.from(set);
  }, [workPlans, planYearFilter, planSchemeFilter]);

  const wpActivities = useMemo(() => {
    return workPlans.filter((w) => {
      if (planYearFilter !== 'ALL' && w.planningYear !== planYearFilter) return false;
      if (planSchemeFilter !== 'ALL' && w.schemeName !== planSchemeFilter) return false;
      if (planThemeFilter !== 'ALL' && w.themeName !== planThemeFilter) return false;
      return true;
    });
  }, [workPlans, planYearFilter, planSchemeFilter, planThemeFilter]);

  const selectedPlanActivity = useMemo(
    () => workPlans.find((w) => w.id === selectedActivityId) ?? null,
    [workPlans, selectedActivityId]
  );

  const wpSource = !editingId ? selectedPlanActivity : null;
  const isCodeLocked = Boolean(wpSource?.activityCode?.trim());
  const isNameLocked = Boolean(wpSource?.activityName?.trim());
  const isWorkTypeLocked = Boolean(wpSource?.sector?.trim());
  const isBudgetLocked = Boolean(
    wpSource && (wpSource.allottedFund > 0 || wpSource.estimatedCost > 0)
  );
  const isGramSabhaLocked = Boolean(wpSource?.gramSabha?.trim());
  const isVillageLocked = Boolean(wpSource?.village?.trim());
  const isWardLocked = Boolean(wpSource?.ward?.trim());
  const isSchemeLocked = Boolean(wpSource?.schemeName?.trim());

  const startedWorkPlanIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of data.projects) {
      if (p.workPlanId) set.add(p.workPlanId);
    }
    return set;
  }, [data.projects]);

  const projectPlanningYears = useMemo(() => {
    const set = new Set<string>(wpYears);
    for (const p of data.projects) {
      if (p.planningYear?.trim()) set.add(p.planningYear.trim());
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [wpYears, data.projects]);

  const applyActivityToForm = (act: WorkPlanItem) => {
    const budgetVal =
      act.allottedFund > 0
        ? act.allottedFund
        : act.estimatedCost > 0
          ? act.estimatedCost
          : '';
    const matchedSector =
      availableWorkTypes.find(
        (wt) => wt.toLowerCase() === (act.sector || '').trim().toLowerCase()
      ) ??
      (act.sector.trim() || EMPTY_FORM.workType);

    setForm((prev) => ({
      ...prev,
      code: act.activityCode || prev.code,
      name: act.activityName || prev.name,
      workType: matchedSector,
      gramSabha: act.gramSabha || prev.gramSabha,
      village: act.village || '',
      ward: act.ward || '',
      scheme: act.schemeName || prev.scheme,
      sanctionedBudget: budgetVal,
      workPlanId: act.id,
      planningYear: act.planningYear,
      themeName: act.themeName,
      sector: act.sector,
      implementingAgency: act.implementingAgency,
      beneficiary: act.beneficiary,
      activityDescription: act.activityDescription,
      estimatedCost: act.estimatedCost,
      allottedFund: act.allottedFund,
      scFund: act.scFund,
      stFund: act.stFund,
    }));
    setErrors({});
  };

  React.useEffect(() => {
    if (openCreateModalSignal > 0) {
      openNew();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateModalSignal]);

  React.useEffect(() => {
    if (!prefillActivity) return;
    setEditingId(null);
    setErrors({});
    setAddingCustomCategory(false);
    setAddingCustomScheme(false);
    setAddingCustomGramSabha(false);
    setAddingCustomVillage(false);
    setAddingCustomWard(false);
    setPlanYearFilter(prefillActivity.planningYear || 'ALL');
    setPlanSchemeFilter(prefillActivity.schemeName || 'ALL');
    setPlanThemeFilter(prefillActivity.themeName || 'ALL');
    setSelectedActivityId(prefillActivity.id);
    setForm({
      ...EMPTY_FORM,
      startDate: getTodayISO(),
      targetEndDate: getTodayISO(),
    });
    applyActivityToForm(prefillActivity);
    setModalOpen(true);
    onClearPrefillActivity?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillActivity]);

  const openNew = () => {
    setEditingId(null);
    setErrors({});
    setAddingCustomCategory(false);
    setCustomCategoryInput('');
    setAddingCustomScheme(false);
    setCustomSchemeInput('');
    setAddingCustomGramSabha(false);
    setCustomGramSabhaInput('');
    setAddingCustomVillage(false);
    setCustomVillageInput('');
    setAddingCustomWard(false);
    setCustomWardInput('');
    setPlanYearFilter(wpYears[0] ?? 'ALL');
    setPlanSchemeFilter('ALL');
    setPlanThemeFilter('ALL');
    setSelectedActivityId('');
    setForm({
      ...EMPTY_FORM,
      code: `GS-2026-0${data.projects.length + 1}`,
      startDate: getTodayISO(),
      targetEndDate: getTodayISO(),
    });
    setModalOpen(true);
  };

  const openEdit = (p: Project) => {
    setEditingId(p.id);
    setErrors({});
    setAddingCustomCategory(false);
    setCustomCategoryInput('');
    setAddingCustomScheme(false);
    setCustomSchemeInput('');
    setAddingCustomGramSabha(false);
    setCustomGramSabhaInput('');
    setAddingCustomVillage(false);
    setCustomVillageInput('');
    setAddingCustomWard(false);
    setCustomWardInput('');
    setForm({
      code: p.code,
      name: p.name,
      workType: p.workType,
      gramSabha: p.gramSabha,
      village: p.village ?? '',
      ward: p.ward,
      scheme: p.scheme,
      sanctionedBudget: p.sanctionedBudget,
      startDate: p.startDate,
      targetEndDate: p.targetEndDate,
      status: p.status,
      physicalProgress: p.physicalProgress,
      targetMeasure: p.targetMeasure,
      achievedMeasure: p.achievedMeasure,
      supervisorName: p.supervisorName,
      supervisorPhone: p.supervisorPhone,
      khaccharRate: p.khaccharRate ?? '',
      khaccharRateUnit: p.khaccharRateUnit ?? 'Per Chakkar / Trip',
      notes: p.notes,
      workPlanId: p.workPlanId,
      planningYear: p.planningYear,
      themeName: p.themeName,
      sector: p.sector,
      implementingAgency: p.implementingAgency,
      beneficiary: p.beneficiary,
      activityDescription: p.activityDescription,
      estimatedCost: p.estimatedCost,
      allottedFund: p.allottedFund,
      scFund: p.scFund,
      stFund: p.stFund,
    });
    setModalOpen(true);
  };

  const handleVillageChange = (village: string) => {
    const wards = getVillageWardOptions(data, village);
    const nextWard = wards.length === 1 ? wards[0] : wards.includes(form.ward) ? form.ward : '';
    setForm((prev) => ({
      ...prev,
      village,
      ward: nextWard,
    }));
    setErrors((prev) => ({ ...prev, village: undefined, ward: nextWard ? undefined : prev.ward }));
  };

  const handleSaveCustomVillage = () => {
    const clean = customVillageInput.trim();
    if (!clean) return;
    onAddCustomVillage(clean);
    setForm((prev) => ({ ...prev, village: clean, ward: '' }));
    setCustomVillageInput('');
    setAddingCustomVillage(false);
    setErrors((prev) => ({ ...prev, village: undefined }));
  };

  const handleSaveCustomWard = () => {
    const cleanW = customWardInput.trim();
    const cleanV = (form.village ?? '').trim();
    if (!cleanW) return;
    if (cleanV) {
      onAddCustomVillageWard(cleanV, cleanW);
    }
    setForm((prev) => ({ ...prev, ward: cleanW }));
    setCustomWardInput('');
    setAddingCustomWard(false);
    setErrors((prev) => ({ ...prev, ward: undefined }));
  };

  const handleSaveCustomCategory = () => {
    const clean = customCategoryInput.trim();
    if (!clean) return;
    onAddCustomWorkType(clean);
    setForm((prev) => ({ ...prev, workType: clean }));
    setCustomCategoryInput('');
    setAddingCustomCategory(false);
  };

  const handleSaveCustomScheme = () => {
    const clean = customSchemeInput.trim();
    if (!clean) return;
    onAddCustomScheme(clean);
    setForm((prev) => ({ ...prev, scheme: clean }));
    setCustomSchemeInput('');
    setAddingCustomScheme(false);
    setErrors((prev) => ({ ...prev, scheme: undefined }));
  };

  const handleSaveCustomGramSabha = () => {
    const clean = customGramSabhaInput.trim();
    if (!clean) return;
    onAddCustomGramSabha(clean);
    setForm((prev) => ({ ...prev, gramSabha: clean }));
    setCustomGramSabhaInput('');
    setAddingCustomGramSabha(false);
    setErrors((prev) => ({ ...prev, gramSabha: undefined }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    let finalWorkType = form.workType;
    if (addingCustomCategory && customCategoryInput.trim()) {
      finalWorkType = customCategoryInput.trim();
      onAddCustomWorkType(finalWorkType);
    }

    let finalScheme = form.scheme;
    if (addingCustomScheme) {
      finalScheme = customSchemeInput.trim();
      if (finalScheme) {
        onAddCustomScheme(finalScheme);
      }
    }

    let finalGramSabha = form.gramSabha;
    if (addingCustomGramSabha) {
      finalGramSabha = customGramSabhaInput.trim();
      if (finalGramSabha) {
        onAddCustomGramSabha(finalGramSabha);
      }
    }

    let finalVillage = (form.village ?? '').trim();
    if (addingCustomVillage && customVillageInput.trim()) {
      finalVillage = customVillageInput.trim();
      onAddCustomVillage(finalVillage);
    }

    let finalWard = form.ward.trim();
    if (addingCustomWard && customWardInput.trim()) {
      finalWard = customWardInput.trim();
      if (finalVillage) {
        onAddCustomVillageWard(finalVillage, finalWard);
      }
    }

    const parsedBudget = form.sanctionedBudget === '' ? NaN : Number(form.sanctionedBudget);

    const nextErrors: ProjectFormErrors = {};
    if (!form.name.trim() || form.name.trim().length < 2) {
      nextErrors.name = 'Project / Work Name is required (min 2 characters).';
    }
    if (!finalGramSabha.trim()) {
      nextErrors.gramSabha = 'Please select or enter a Gram Sabha.';
    }
    if (!finalVillage) {
      nextErrors.village = 'Please select or enter a Village.';
    }
    if (!finalWard) {
      nextErrors.ward = 'Please select or enter a Ward No.';
    }
    if (!finalScheme.trim()) {
      nextErrors.scheme = 'Please select or enter a Scheme / Fund Source.';
    }
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      nextErrors.sanctionedBudget = 'Sanctioned Budget is required and must be greater than ₹0.';
    }
    if (form.startDate && form.targetEndDate && form.targetEndDate < form.startDate) {
      nextErrors.targetEndDate = 'Target End Date cannot be before Start Date.';
    }
    const phoneErr = validatePhone10(form.supervisorPhone, false);
    if (phoneErr) {
      nextErrors.supervisorPhone = phoneErr;
    }

    const dupMatch = findDuplicateProject(
      {
        code: form.code,
        name: form.name,
        gramSabha: finalGramSabha,
        village: finalVillage,
        ward: finalWard,
        workPlanId: form.workPlanId,
      },
      data.projects,
      editingId
    );
    if (dupMatch) {
      nextErrors[dupMatch.field] = dupMatch.message;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const payload: Omit<Project, 'id' | 'createdAt'> = {
      ...form,
      name: form.name.trim(),
      gramSabha: finalGramSabha.trim(),
      village: finalVillage,
      ward: finalWard,
      workType: finalWorkType,
      scheme: finalScheme.trim(),
      sanctionedBudget: parsedBudget,
      khaccharRate:
        form.khaccharRate === '' || Number(form.khaccharRate) <= 0
          ? undefined
          : Number(form.khaccharRate),
      khaccharRateUnit: form.khaccharRateUnit || 'Per Chakkar / Trip',
      supervisorPhone: sanitizePhoneInput(form.supervisorPhone),
    };

    if (editingId) {
      onUpdateProject(editingId, payload);
    } else {
      const created = onAddProject(payload);
      onOpenProject(created.id, 'team');
    }
    setModalOpen(false);
  };

  const activeProject = activeProjectId
    ? data.projects.find((p) => p.id === activeProjectId) ?? null
    : null;

  const filtered = data.projects
    .filter((p) => statusFilter === 'ALL' || p.status === statusFilter)
    .filter((p) => yearListFilter === 'ALL' || p.planningYear === yearListFilter);

  return (
    <>
      {activeProject ? (
        <ProjectDetailView
          project={activeProject}
          data={data}
          activeSubTab={activeSubTab}
          onChangeSubTab={onChangeSubTab}
          onBack={() => onOpenProject(null)}
          onEditProject={openEdit}
          onUpdateProject={onUpdateProject}
          onAssignWorker={onAssignWorker}
          onUpdateAssignment={onUpdateAssignment}
          onUnassignWorker={onUnassignWorker}
          onAddWorker={onAddWorker}
          onMarkAttendance={onMarkAttendance}
          onRemoveAttendance={onRemoveAttendance}
          onUpdateVbGramWageRates={onUpdateVbGramWageRates}
          onAddWorkerPayment={onAddWorkerPayment}
          onAddExpense={onAddExpense}
          onUpdateExpense={onUpdateExpense}
          onDeleteExpense={onDeleteExpense}
          onAddDailyLog={onAddDailyLog}
          onDeleteDailyLog={onDeleteDailyLog}
          openExpenseSignal={0}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Gram Sabha Projects ({filtered.length})
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Click any project to manage its Workers, Attendance, Expenses & Payment Status
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden md:inline-flex rounded-xl bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    viewMode === 'table' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" /> Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    viewMode === 'cards' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" /> Cards
                </button>
              </div>
              <button
                type="button"
                onClick={() => setBulkUploadOpen(true)}
                className="hidden md:inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-sm shadow-xs transition-colors"
              >
                <Upload className="w-4 h-4 text-orange-600" />
                Upload Excel / CSV
              </button>
              <button
                type="button"
                onClick={openNew}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                Start New Project
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 pb-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase shrink-0">Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | 'ALL')}
                aria-label="Filter projects by status"
                className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-orange-500 outline-none"
              >
                <option value="ALL">All Projects</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            {projectPlanningYears.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-500 uppercase shrink-0">Year:</span>
                <select
                  value={yearListFilter}
                  onChange={(e) => setYearListFilter(e.target.value)}
                  aria-label="Filter projects by planning year"
                  className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-orange-500 outline-none"
                >
                  <option value="ALL">All Years</option>
                  {projectPlanningYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {workPlans.length > 0 && (
            <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-indigo-950">
              <span>
                <b>Work Plan Synced:</b> {workPlans.length} planned activities loaded ({startedWorkPlanIds.size} converted to Projects). Click <b>Start New Project</b> to pick by Planning Year, Scheme &amp; Theme.
              </span>
              {onGoToWorkPlan && (
                <button
                  type="button"
                  onClick={onGoToWorkPlan}
                  className="text-xs font-bold text-indigo-700 hover:underline shrink-0 self-start sm:self-center"
                >
                  View Work Plan →
                </button>
              )}
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
              <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No projects in this filter</p>
              <p className="text-xs text-slate-500 mt-1">
                Create a new Gram Sabha work project to start tracking.
              </p>
            </div>
          ) : (
            <>
              {viewMode === 'table' && (
                <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700">
                      <th className="py-3 px-3 font-bold">Code</th>
                      <th className="py-3 px-3 font-bold">Project / Work Name</th>
                      <th className="py-3 px-3 font-bold">Category</th>
                      <th className="py-3 px-3 font-bold">Village & Ward</th>
                      <th className="py-3 px-3 font-bold">Scheme</th>
                      <th className="py-3 px-3 font-bold text-center">Team</th>
                      <th className="py-3 px-3 font-bold text-right">Budget</th>
                      <th className="py-3 px-3 font-bold text-right">Running</th>
                      <th className="py-3 px-3 font-bold text-right">Balance</th>
                      <th className="py-3 px-3 font-bold text-center">Status</th>
                      <th className="py-3 px-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((proj) => {
                      const summary = computeProjectSummary(proj, data);
                      const teamCount = data.assignments.filter((a) => a.projectId === proj.id).length;
                      const locationText = proj.village
                        ? `${proj.village}${proj.ward ? ` • ${proj.ward}` : ''}`
                        : proj.ward || proj.gramSabha;

                      return (
                        <tr key={proj.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3">
                            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                              {proj.code}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 min-w-[200px]">
                            <button
                              type="button"
                              onClick={() => onOpenProject(proj.id, 'overview')}
                              className="font-bold text-slate-900 hover:text-orange-600 text-left"
                            >
                              {proj.name}
                            </button>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {proj.physicalProgress}% work • {formatDateIN(proj.startDate)}
                              {proj.planningYear ? ` • Plan ${proj.planningYear}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge tone="indigo">{proj.workType}</Badge>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-600">
                            <div>{locationText}</div>
                            <div className="text-[11px] text-slate-400">{proj.gramSabha}</div>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-600 max-w-[160px]">
                            <div className="truncate">{proj.scheme}</div>
                            {proj.themeName && (
                              <div className="text-[11px] text-slate-400 truncate" title={proj.themeName}>
                                {proj.themeName}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center text-xs font-bold text-slate-700">
                            {teamCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold">
                            {formatINR(summary.budget)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold">
                            {formatINR(summary.totalRunningCost)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-bold ${
                              summary.varianceAmount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {summary.varianceAmount >= 0
                              ? formatINR(summary.varianceAmount)
                              : `-${formatINR(Math.abs(summary.varianceAmount))}`}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <Badge tone={STATUS_TONE[proj.status]}>{proj.status}</Badge>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => onOpenProject(proj.id, 'attendance')}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-slate-700"
                              >
                                Haziri
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenProject(proj.id, 'expenses')}
                                className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-slate-700"
                              >
                                Exp
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenProject(proj.id, 'overview')}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-orange-600 hover:bg-orange-700 text-white"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(proj)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                title="Edit project"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteProject(proj.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                title="Delete project"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
              )}
              <div
                className={
                  viewMode === 'table'
                    ? 'grid grid-cols-1 gap-3.5 md:hidden'
                    : 'grid grid-cols-1 md:grid-cols-2 gap-4'
                }
              >
              {filtered.map((proj) => {
                const summary = computeProjectSummary(proj, data);
                const teamCount = data.assignments.filter((a) => a.projectId === proj.id).length;
                const barColor =
                  summary.varianceStatus === 'overbudget' || summary.varianceStatus === 'critical'
                    ? 'bg-rose-500'
                    : summary.varianceStatus === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-orange-500';
                const locationText = proj.village
                  ? `${proj.village}${proj.ward ? ` • ${proj.ward}` : ''}`
                  : proj.ward || proj.gramSabha;

                return (
                  <div
                    key={proj.id}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-orange-400 p-4 sm:p-5 shadow-xs transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                            {proj.code}
                          </span>
                          <Badge tone="indigo">{proj.workType}</Badge>
                          <Badge tone={STATUS_TONE[proj.status]}>{proj.status}</Badge>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(proj)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                            title="Edit project"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(proj.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete project"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <h3
                        onClick={() => onOpenProject(proj.id, 'overview')}
                        className="text-base font-bold text-slate-900 mt-2.5 cursor-pointer hover:text-orange-600"
                      >
                        {proj.name}
                      </h3>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {locationText}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                          {proj.supervisorName || 'No supervisor'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {teamCount} Assigned Workers
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {formatDateIN(proj.startDate)}
                        </span>
                      </div>

                      <div className="mt-4 bg-slate-50 rounded-xl p-3 border border-slate-100">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div>
                            <p className="text-[11px] text-slate-500">Budget</p>
                            <p className="text-xs sm:text-sm font-bold text-slate-900">
                              {formatINR(summary.budget)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">Running Cost</p>
                            <p className="text-xs sm:text-sm font-bold text-slate-900">
                              {formatINR(summary.totalRunningCost)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-slate-500">
                              {summary.varianceAmount >= 0 ? 'Remaining' : 'Overrun'}
                            </p>
                            <p
                              className={`text-xs sm:text-sm font-bold ${
                                summary.varianceAmount >= 0 ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                            >
                              {formatINR(Math.abs(summary.varianceAmount))}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2.5">
                          <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                            <span>Budget Used: {summary.budgetUsedPct.toFixed(1)}%</span>
                            <span>Work Progress: {proj.physicalProgress}%</span>
                          </div>
                          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.min(100, summary.budgetUsedPct)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenProject(proj.id, 'attendance')}
                          className="py-2 px-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-slate-700 text-center"
                        >
                          Haziri
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProject(proj.id, 'expenses')}
                          className="py-2 px-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-slate-700 text-center"
                        >
                          Expenses
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProject(proj.id, 'payments')}
                          className="py-2 px-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-slate-700 text-center"
                        >
                          Payments
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id, 'overview')}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white transition-colors"
                      >
                        Open Project <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Gram Sabha Project' : 'Start New Gram Sabha Project'}
        subtitle="Select Planning Year, Scheme, Theme & Activity from Work Plan; fill remaining details"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {!editingId && (
            <div className="space-y-3">
              {/* Work Plan Cascading Filter Selector */}
              {workPlans.length > 0 ? (
                <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-950">
                      Pick from Uploaded Work Plan (Year → Scheme → Theme → Activity)
                    </span>
                    <span className="text-[11px] font-semibold text-indigo-700">
                      {wpActivities.length} matching activities
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        1. Planning Year
                      </label>
                      <select
                        value={planYearFilter}
                        onChange={(e) => {
                          setPlanYearFilter(e.target.value);
                          setPlanSchemeFilter('ALL');
                          setPlanThemeFilter('ALL');
                          setSelectedActivityId('');
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-semibold"
                      >
                        <option value="ALL">All Years ({wpYears.length})</option>
                        {wpYears.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        2. Scheme Name
                      </label>
                      <select
                        value={planSchemeFilter}
                        onChange={(e) => {
                          setPlanSchemeFilter(e.target.value);
                          setPlanThemeFilter('ALL');
                          setSelectedActivityId('');
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-semibold"
                      >
                        <option value="ALL">All Schemes ({wpSchemes.length})</option>
                        {wpSchemes.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        3. Theme Name
                      </label>
                      <select
                        value={planThemeFilter}
                        onChange={(e) => {
                          setPlanThemeFilter(e.target.value);
                          setSelectedActivityId('');
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs font-semibold"
                      >
                        <option value="ALL">All Themes ({wpThemes.length})</option>
                        {wpThemes.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      4. Choose Activity * (Auto-fills fields; Start Date → Notes remain manual)
                    </label>
                    <select
                      value={selectedActivityId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedActivityId(id);
                        const found = workPlans.find((w) => w.id === id);
                        if (found) {
                          setAddingCustomCategory(false);
                          setAddingCustomGramSabha(false);
                          setAddingCustomVillage(false);
                          setAddingCustomWard(false);
                          setAddingCustomScheme(false);
                          applyActivityToForm(found);
                        } else {
                          setForm((prev) => ({
                            ...prev,
                            workPlanId: undefined,
                            planningYear: undefined,
                            themeName: undefined,
                            sector: undefined,
                            implementingAgency: undefined,
                            beneficiary: undefined,
                            activityDescription: undefined,
                            estimatedCost: undefined,
                            allottedFund: undefined,
                            scFund: undefined,
                            stFund: undefined,
                          }));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-xs font-semibold text-slate-800"
                    >
                      <option value="">
                        -- Select Activity from Filtered List ({wpActivities.length}) --
                      </option>
                      {wpActivities.map((act) => {
                        const already = startedWorkPlanIds.has(act.id);
                        const fundLabel = formatINR(
                          act.allottedFund > 0 ? act.allottedFund : act.estimatedCost
                        );
                        return (
                          <option key={act.id} value={act.id}>
                            [{act.activityCode}] {act.activityName}
                            {act.village ? ` • ${act.village}` : ''}
                            {act.ward ? ` (${act.ward})` : ''} • {fundLabel}
                            {already ? ' [Already Created]' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {selectedPlanActivity && (
                    <div className="bg-white rounded-lg border border-indigo-100 p-2.5 text-[11px] text-slate-600 space-y-1">
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-semibold text-slate-800">
                        <span>
                          {selectedPlanActivity.program === 'VB-GRAM-G' ? 'Category' : 'Sector'}:{' '}
                          {selectedPlanActivity.themeName || selectedPlanActivity.sector || '—'}
                        </span>
                        <span>
                          {selectedPlanActivity.program === 'VB-GRAM-G' ? 'Type of Work' : 'Type'}:{' '}
                          {selectedPlanActivity.activityType || '—'}
                        </span>
                        {selectedPlanActivity.beneficiary && (
                          <span>Benificiery: {selectedPlanActivity.beneficiary}</span>
                        )}
                        {selectedPlanActivity.implementingAgency && (
                          <span>
                            {selectedPlanActivity.program === 'VB-GRAM-G'
                              ? 'Executing Agency'
                              : 'Agency'}
                            : {selectedPlanActivity.implementingAgency}
                          </span>
                        )}
                        <span>
                          {selectedPlanActivity.program === 'VB-GRAM-G'
                            ? 'Approved Cost'
                            : 'Est'}
                          : {formatINR(selectedPlanActivity.estimatedCost)}
                        </span>
                        {selectedPlanActivity.program !== 'VB-GRAM-G' && (
                          <span>Alloted: {formatINR(selectedPlanActivity.allottedFund)}</span>
                        )}
                        {(selectedPlanActivity.scFund > 0 || selectedPlanActivity.stFund > 0) && (
                          <span>
                            SC: {formatINR(selectedPlanActivity.scFund)} / ST:{' '}
                            {formatINR(selectedPlanActivity.stFund)}
                          </span>
                        )}
                      </div>
                      {selectedPlanActivity.activityDescription && (
                        <p className="text-slate-500">
                          {selectedPlanActivity.activityDescription}
                        </p>
                      )}
                    </div>
                  )}
                  {errors.workPlanId && (
                    <p className="text-[11px] text-rose-600 font-semibold">{errors.workPlanId}</p>
                  )}
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Work Plan activities abhi upload nahi hui hain. Upload karne par yahan Year → Scheme → Theme filter se activity pick kar sakte hain.
                  </span>
                  {onGoToWorkPlan && (
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        onGoToWorkPlan();
                      }}
                      className="text-xs font-bold text-orange-600 hover:underline shrink-0"
                    >
                      Go to Work Plan →
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-700 mb-1">
                {isCodeLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                Project Code
              </label>
              <input
                type="text"
                readOnly={isCodeLocked}
                value={form.code}
                onChange={(e) => {
                  if (isCodeLocked) return;
                  setForm({ ...form, code: e.target.value });
                  setErrors((prev) => ({ ...prev, code: undefined }));
                }}
                placeholder="GS-2026-04"
                className={`w-full px-3 py-2 rounded-xl border text-sm focus:ring-2 focus:ring-orange-500 outline-none ${
                  isCodeLocked
                    ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed'
                    : errors.code
                      ? 'border-rose-500 bg-rose-50/40'
                      : 'border-slate-300'
                }`}
              />
              {errors.code && <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.code}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-700 mb-1">
                {isNameLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                Project / Work Name *
              </label>
              <input
                type="text"
                required
                readOnly={isNameLocked}
                value={form.name}
                onChange={(e) => {
                  if (isNameLocked) return;
                  setForm({ ...form, name: e.target.value });
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="e.g., Ward 04 CC Rasta Nirman / Tanki Nirman"
                className={`w-full px-3 py-2 rounded-xl border text-sm focus:ring-2 focus:ring-orange-500 outline-none ${
                  isNameLocked
                    ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed'
                    : errors.name
                      ? 'border-rose-500 bg-rose-50/40'
                      : 'border-slate-300'
                }`}
              />
              {errors.name && <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.name}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                  {isWorkTypeLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                  Work Category *
                </label>
                {!isWorkTypeLocked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setListEditor({ kind: 'list', key: 'workTypes', title: 'Work Categories' })
                      }
                      className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCustomCategory((v) => !v)}
                      className="text-[11px] font-bold text-orange-600 hover:underline"
                    >
                      {addingCustomCategory ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                )}
              </div>
              {addingCustomCategory && !isWorkTypeLocked ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={customCategoryInput}
                    onChange={(e) => setCustomCategoryInput(e.target.value)}
                    placeholder="New category..."
                    className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomCategory}
                    className="px-2.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.workType}
                  disabled={isWorkTypeLocked}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM__') {
                      setAddingCustomCategory(true);
                    } else {
                      setForm({ ...form, workType: e.target.value as ProjectWorkType });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                >
                  {form.workType && !availableWorkTypes.includes(form.workType) && (
                    <option value={form.workType}>{form.workType}</option>
                  )}
                  {availableWorkTypes.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                  {!isWorkTypeLocked && (
                    <option value="__ADD_CUSTOM__">+ Add Custom Category...</option>
                  )}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-slate-700 mb-1">
                {isBudgetLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                Sanctioned Budget (₹) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                readOnly={isBudgetLocked}
                placeholder="Enter budget ₹"
                value={form.sanctionedBudget}
                onChange={(e) => {
                  if (isBudgetLocked) return;
                  const val = sanitizeIntegerInput(e.target.value);
                  setForm({ ...form, sanctionedBudget: val === '' ? '' : Number(val) });
                  setErrors((prev) => ({ ...prev, sanctionedBudget: undefined }));
                }}
                className={`w-full px-3 py-2 rounded-xl border text-sm font-semibold focus:ring-2 focus:ring-orange-500 outline-none ${
                  isBudgetLocked
                    ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed'
                    : errors.sanctionedBudget
                      ? 'border-rose-500 bg-rose-50/40'
                      : 'border-slate-300'
                }`}
              />
              {errors.sanctionedBudget && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">
                  {errors.sanctionedBudget}
                </p>
              )}
            </div>
          </div>

          {/* Gram Sabha, Village & Dependent Ward No */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                  {isGramSabhaLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                  Gram Sabha *
                </label>
                {!isGramSabhaLocked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setListEditor({ kind: 'list', key: 'gramSabhas', title: 'Gram Sabhas' })
                      }
                      className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCustomGramSabha((v) => !v)}
                      className="text-[11px] font-bold text-orange-600 hover:underline"
                    >
                      {addingCustomGramSabha ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                )}
              </div>
              {addingCustomGramSabha && !isGramSabhaLocked ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={customGramSabhaInput}
                    onChange={(e) => {
                      setCustomGramSabhaInput(e.target.value);
                      setErrors((prev) => ({ ...prev, gramSabha: undefined }));
                    }}
                    placeholder="New Gram Sabha..."
                    className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomGramSabha}
                    className="px-2.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.gramSabha}
                  disabled={isGramSabhaLocked}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM_GS__') {
                      setAddingCustomGramSabha(true);
                    } else {
                      setForm({ ...form, gramSabha: e.target.value });
                      setErrors((prev) => ({ ...prev, gramSabha: undefined }));
                    }
                  }}
                  className={`w-full px-3 py-2 rounded-xl border text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed ${
                    errors.gramSabha ? 'border-rose-500 bg-rose-50/40' : 'border-slate-300'
                  }`}
                >
                  {form.gramSabha && !availableGramSabhas.includes(form.gramSabha) && (
                    <option value={form.gramSabha}>{form.gramSabha}</option>
                  )}
                  {availableGramSabhas.map((gs) => (
                    <option key={gs} value={gs}>
                      {gs}
                    </option>
                  ))}
                  {!isGramSabhaLocked && (
                    <option value="__ADD_CUSTOM_GS__">+ Add Custom Gram Sabha...</option>
                  )}
                </select>
              )}
              {errors.gramSabha && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.gramSabha}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                  {isVillageLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                  Village *
                </label>
                {!isVillageLocked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setListEditor({ kind: 'list', key: 'villages', title: 'Villages' })
                      }
                      className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCustomVillage((v) => !v)}
                      className="text-[11px] font-bold text-orange-600 hover:underline"
                    >
                      {addingCustomVillage ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                )}
              </div>
              {addingCustomVillage && !isVillageLocked ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={customVillageInput}
                    onChange={(e) => {
                      setCustomVillageInput(e.target.value);
                      setErrors((prev) => ({ ...prev, village: undefined }));
                    }}
                    placeholder="New Village..."
                    className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomVillage}
                    className="px-2.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.village ?? ''}
                  disabled={isVillageLocked}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM_VILLAGE__') {
                      setAddingCustomVillage(true);
                    } else {
                      handleVillageChange(e.target.value);
                    }
                  }}
                  className={`w-full px-3 py-2 rounded-xl border text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed ${
                    errors.village ? 'border-rose-500 bg-rose-50/40' : 'border-slate-300'
                  }`}
                >
                  <option value="">Select Village</option>
                  {form.village && !availableVillages.includes(form.village) && (
                    <option value={form.village}>{form.village}</option>
                  )}
                  {availableVillages.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                  {!isVillageLocked && (
                    <option value="__ADD_CUSTOM_VILLAGE__">+ Add Custom Village...</option>
                  )}
                </select>
              )}
              {errors.village && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.village}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                  {isWardLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                  Ward No. *
                </label>
                {form.village && !isWardLocked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setListEditor({ kind: 'wards', village: form.village! })}
                      className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCustomWard((v) => !v)}
                      className="text-[11px] font-bold text-orange-600 hover:underline"
                    >
                      {addingCustomWard ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                )}
              </div>
              {addingCustomWard && !isWardLocked ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={customWardInput}
                    onChange={(e) => {
                      setCustomWardInput(e.target.value);
                      setErrors((prev) => ({ ...prev, ward: undefined }));
                    }}
                    placeholder="e.g. Ward 08..."
                    className="w-full px-2.5 py-2 rounded-xl border border-orange-400 text-xs focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomWard}
                    className="px-2.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.ward}
                  disabled={isWardLocked || (!form.village && availableWardsForVillage.length === 0)}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM_WARD__') {
                      setAddingCustomWard(true);
                    } else {
                      setForm({ ...form, ward: e.target.value });
                      setErrors((prev) => ({ ...prev, ward: undefined }));
                    }
                  }}
                  className={`w-full px-3 py-2 rounded-xl border text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed ${
                    errors.ward ? 'border-rose-500 bg-rose-50/40' : 'border-slate-300'
                  }`}
                >
                  <option value="">
                    {form.village ? 'Select Ward No.' : 'Select Village First'}
                  </option>
                  {availableWardsForVillage.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                  {form.village && !isWardLocked && (
                    <option value="__ADD_CUSTOM_WARD__">+ Add Custom Ward...</option>
                  )}
                </select>
              )}
              {errors.ward && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.ward}</p>
              )}
            </div>
          </div>

          {/* Scheme / Fund Source Dropdown + Custom Field */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                  {isSchemeLocked && <Lock className="w-3 h-3 text-indigo-600" />}
                  Scheme / Fund Source *
                </label>
                {!isSchemeLocked && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setListEditor({
                          kind: 'list',
                          key: 'schemes',
                          title: 'Schemes & Fund Sources',
                        })
                      }
                      className="text-[11px] font-semibold text-slate-500 hover:text-orange-600"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingCustomScheme((v) => !v)}
                      className="text-[11px] font-bold text-orange-600 hover:underline"
                    >
                      {addingCustomScheme ? 'Choose List' : '+ Custom'}
                    </button>
                  </div>
                )}
              </div>
              {addingCustomScheme && !isSchemeLocked ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={customSchemeInput}
                    onChange={(e) => {
                      setCustomSchemeInput(e.target.value);
                      setErrors((prev) => ({ ...prev, scheme: undefined }));
                    }}
                    placeholder="Enter custom scheme / fund source..."
                    className="w-full px-3 py-2 rounded-xl border border-orange-400 text-sm focus:ring-2 focus:ring-orange-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomScheme}
                    className="px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={form.scheme}
                  disabled={isSchemeLocked}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_CUSTOM_SCHEME__') {
                      setAddingCustomScheme(true);
                    } else {
                      setForm({ ...form, scheme: e.target.value });
                      setErrors((prev) => ({ ...prev, scheme: undefined }));
                    }
                  }}
                  className={`w-full px-3 py-2 rounded-xl border text-sm bg-white focus:ring-2 focus:ring-orange-500 outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed ${
                    errors.scheme ? 'border-rose-500 bg-rose-50/40' : 'border-slate-300'
                  }`}
                >
                  {form.scheme && !availableSchemes.includes(form.scheme) && (
                    <option value={form.scheme}>{form.scheme}</option>
                  )}
                  {availableSchemes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  {!isSchemeLocked && (
                    <option value="__ADD_CUSTOM_SCHEME__">+ Add Custom Scheme...</option>
                  )}
                </select>
              )}
              {errors.scheme && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.scheme}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Physical Progress ({form.physicalProgress}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={form.physicalProgress}
                onChange={(e) => setForm({ ...form, physicalProgress: Number(e.target.value) })}
                className="w-full accent-orange-600 mt-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => {
                  setForm({ ...form, startDate: e.target.value });
                  setErrors((prev) => ({ ...prev, targetEndDate: undefined }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target End Date</label>
              <input
                type="date"
                value={form.targetEndDate}
                onChange={(e) => {
                  setForm({ ...form, targetEndDate: e.target.value });
                  setErrors((prev) => ({ ...prev, targetEndDate: undefined }));
                }}
                className={`w-full px-3 py-2 rounded-xl border text-sm ${
                  errors.targetEndDate ? 'border-rose-500 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {errors.targetEndDate && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">
                  {errors.targetEndDate}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Measurement</label>
              <input
                type="text"
                value={form.targetMeasure}
                onChange={(e) => setForm({ ...form, targetMeasure: e.target.value })}
                placeholder="e.g., 200m CC Road / 10,000L Tank"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Achieved So Far</label>
              <input
                type="text"
                value={form.achievedMeasure}
                onChange={(e) => setForm({ ...form, achievedMeasure: e.target.value })}
                placeholder="e.g., 120m Laid"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mate / Supervisor Name
              </label>
              <input
                type="text"
                value={form.supervisorName}
                onChange={(e) => setForm({ ...form, supervisorName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Supervisor Phone (10 digits)
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.supervisorPhone}
                onChange={(e) => {
                  const cleaned = sanitizePhoneInput(e.target.value);
                  setForm({ ...form, supervisorPhone: cleaned });
                  setErrors((prev) => ({ ...prev, supervisorPhone: undefined }));
                }}
                placeholder="10-digit mobile number"
                className={`w-full px-3 py-2 rounded-xl border text-sm ${
                  errors.supervisorPhone ? 'border-rose-500 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {errors.supervisorPhone && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">
                  {errors.supervisorPhone}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Project Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
            >
              {editingId ? 'Save Changes' : 'Start & Open Project'}
            </button>
          </div>
        </form>
      </Modal>

      <BulkProjectUploadModal
        open={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        existingProjects={data.projects}
        onImportProjects={onAddProjectsBulk}
      />

      <DropdownEditorModal
        open={Boolean(listEditor)}
        onClose={() => setListEditor(null)}
        title={
          listEditor?.kind === 'list'
            ? `Edit ${listEditor.title}`
            : listEditor?.kind === 'wards'
              ? `Edit Wards — ${listEditor.village}`
              : 'Edit Dropdown'
        }
        items={
          listEditor?.kind === 'list'
            ? getDropdownOptions(data, listEditor.key)
            : listEditor?.kind === 'wards'
              ? getVillageWardOptions(data, listEditor.village)
              : []
        }
        onSaveItems={(nextItems, renames) => {
          if (!listEditor) return;
          if (listEditor.kind === 'list') {
            onSaveManagedList(listEditor.key, nextItems, renames);
            const renameMap = new Map(renames.map((r) => [r.from, r.to]));
            setForm((prev) => ({
              ...prev,
              workType:
                listEditor.key === 'workTypes'
                  ? renameMap.get(prev.workType) ?? prev.workType
                  : prev.workType,
              gramSabha:
                listEditor.key === 'gramSabhas'
                  ? renameMap.get(prev.gramSabha) ?? prev.gramSabha
                  : prev.gramSabha,
              village:
                listEditor.key === 'villages'
                  ? renameMap.get(prev.village ?? '') ?? prev.village
                  : prev.village,
              scheme:
                listEditor.key === 'schemes'
                  ? renameMap.get(prev.scheme) ?? prev.scheme
                  : prev.scheme,
            }));
          } else {
            onSaveVillageWardsList(listEditor.village, nextItems, renames);
            const renameMap = new Map(renames.map((r) => [r.from, r.to]));
            setForm((prev) => ({
              ...prev,
              ward: renameMap.get(prev.ward) ?? prev.ward,
            }));
          }
        }}
      />
    </>
  );
};
