import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Cloud,
  CloudOff,
  FileBarChart2,
  FolderKanban,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { AssetsView } from './components/AssetsView';
import { DashboardView } from './components/DashboardView';
import { LoginScreen } from './components/LoginScreen';
import { PaymentsView } from './components/PaymentsView';
import { PinConfirmProvider, usePinConfirm } from './components/PinConfirmModal';
import { PortalSetupModal } from './components/PortalSetupModal';
import { ProjectsView } from './components/ProjectsView';
import { ReportsView } from './components/ReportsView';
import { WorkersMasterView } from './components/WorkersMasterView';
import { WorkPlanView } from './components/WorkPlanView';
import { useDigiGramStore } from './store/useDigiGramStore';
import type {
  ActiveTab,
  PermissionKey,
  PortalSetupSettings,
  ProjectDetailSubTab,
  WorkPlanItem,
  WorkPlanProgram,
} from './types';
import {
  applyPortalSetupToDOM,
  loadLocalPortalSetup,
  normalizePortalSetup,
  resolveBackgroundUrl,
} from './utils/portalSetup';
import {
  AUTH_SESSION_KEY,
  authenticateUser,
  hasPermission,
  isUserSuperAdmin,
  normalizeRolesAndUsers,
  TAB_PERMISSION_MAP,
} from './utils/rbac';

const NAV_ITEMS: { id: ActiveTab; label: string; shortLabel: string }[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home' },
  { id: 'workplan', label: 'Work Plan', shortLabel: 'Plan' },
  { id: 'projects', label: 'Projects', shortLabel: 'Projects' },
  { id: 'assets', label: 'Assets Register', shortLabel: 'Assets' },
  { id: 'workers', label: 'Workers & Vendors', shortLabel: 'Master' },
  { id: 'payments', label: 'Payments & Dues', shortLabel: 'Dues' },
  { id: 'reports', label: 'Reports & Backup', shortLabel: 'Reports' },
];

function renderNavIcon(id: ActiveTab, sizePx: number) {
  const style = { width: `${sizePx}px`, height: `${sizePx}px` };
  switch (id) {
    case 'dashboard':
      return <LayoutDashboard style={style} />;
    case 'workplan':
      return <ClipboardList style={style} />;
    case 'projects':
      return <FolderKanban style={style} />;
    case 'assets':
      return <Landmark style={style} />;
    case 'workers':
      return <Users style={style} />;
    case 'payments':
      return <IndianRupee style={style} />;
    case 'reports':
      return <FileBarChart2 style={style} />;
  }
}

function AppContent() {
  const store = useDigiGramStore();
  const { requestPin } = usePinConfirm();
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | 'ALL'>('ALL');
  const [openProjectId, setOpenProjectId] = useState<string | null>(null);
  const [projectSubTab, setProjectSubTab] = useState<ProjectDetailSubTab>('overview');
  const [createProjectSignal, setCreateProjectSignal] = useState(0);
  const [prefillWorkPlanActivity, setPrefillWorkPlanActivity] = useState<WorkPlanItem | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(AUTH_SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [localSetupFallback, setLocalSetupFallback] = useState<PortalSetupSettings>(
    loadLocalPortalSetup
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('digigram_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const portalSetup = store.data.portalSetup
    ? normalizePortalSetup(store.data.portalSetup)
    : localSetupFallback;

  const rbac = normalizeRolesAndUsers(store.data.roles, store.data.users);
  const currentUser = currentUserId
    ? rbac.users.find((u) => u.id === currentUserId && u.isActive) ?? null
    : null;
  const currentRole = currentUser
    ? rbac.roles.find((r) => r.id === currentUser.roleId) ?? null
    : null;
  const isSuperAdmin = isUserSuperAdmin(currentUser);

  const can = (perm: PermissionKey) => hasPermission(currentUser, currentRole, perm);
  const visibleNavItems = NAV_ITEMS.filter((item) => can(TAB_PERMISSION_MAP[item.id]));

  useEffect(() => {
    applyPortalSetupToDOM(portalSetup);
  }, [portalSetup]);

  useEffect(() => {
    if (!currentUser) return;
    if (visibleNavItems.length > 0 && !visibleNavItems.some((i) => i.id === activeTab)) {
      setActiveTab(visibleNavItems[0].id);
    }
  }, [currentUser, visibleNavItems, activeTab]);

  const handleLogin = (username: string, password: string): string | null => {
    const res = authenticateUser(username, password, rbac.users, rbac.roles);
    if (!res.ok) return res.error;
    try {
      localStorage.setItem(AUTH_SESSION_KEY, res.user.id);
    } catch {
      // ignore storage issues
    }
    setCurrentUserId(res.user.id);
    const firstAllowed = NAV_ITEMS.find((item) =>
      hasPermission(res.user, res.role, TAB_PERMISSION_MAP[item.id])
    );
    setActiveTab(firstAllowed?.id ?? 'dashboard');
    return null;
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
      // ignore
    }
    setSetupOpen(false);
    setOpenProjectId(null);
    setCurrentUserId(null);
  };

  const guardPerm = <T extends unknown[], R>(
    perm: PermissionKey,
    fn: (...args: T) => R,
    fallbackReturn?: R
  ) => {
    return (...args: T): R => {
      if (!can(perm)) {
        window.alert(
          `Access Restricted: Aapke role (${currentRole?.name ?? 'User'}) ko yeh action karne ki permission nahi hai.`
        );
        return fallbackReturn as R;
      }
      return fn(...args);
    };
  };

  const handleSavePortalSetup = (next: PortalSetupSettings) => {
    const clean = normalizePortalSetup(next);
    setLocalSetupFallback(clean);
    applyPortalSetupToDOM(clean);
    store.updatePortalSetup(clean);
  };

  const goHome = () => {
    setOpenProjectId(null);
    if (visibleNavItems.length > 0) {
      setActiveTab(can('dashboard.view') ? 'dashboard' : visibleNavItems[0].id);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('digigram_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  const handleOpenProject = (projectId: string | null, subTab: ProjectDetailSubTab = 'overview') => {
    if (!can('projects.view')) return;
    setOpenProjectId(projectId);
    setProjectSubTab(subTab);
    if (projectId) {
      setSelectedProjectId(projectId);
    }
    setActiveTab('projects');
  };

  const handleQuickAddProject = guardPerm('projects.create', () => {
    if (!can('projects.view')) return;
    setOpenProjectId(null);
    setActiveTab('projects');
    setCreateProjectSignal((s) => s + 1);
  });

  const guardedDeleteProject = guardPerm('records.delete', (id: string) => {
    const proj = store.data.projects.find((p) => p.id === id);
    requestPin({
      title: 'Delete Project',
      message: `Delete project "${proj?.name ?? id}" and all its expenses & attendance?`,
      onConfirm: () => {
        if (selectedProjectId === id) setSelectedProjectId('ALL');
        if (openProjectId === id) setOpenProjectId(null);
        store.deleteProject(id);
      },
    });
  });

  const guardedDeleteWorker = guardPerm('records.delete', (id: string) => {
    const worker = store.data.workers.find((w) => w.id === id);
    requestPin({
      title: 'Delete Worker',
      message: `Delete "${worker?.name ?? 'this worker'}" from Master Database and all project records?`,
      onConfirm: () => store.deleteWorker(id),
    });
  });

  const guardedDeleteVendor = guardPerm('records.delete', (id: string) => {
    const vendor = (store.data.vendors ?? []).find((v) => v.id === id);
    requestPin({
      title: 'Delete Vendor',
      message: `Delete vendor "${vendor?.name ?? 'this vendor'}" from Master Database?`,
      onConfirm: () => store.deleteVendor(id),
    });
  });

  const guardedUnassignWorker = guardPerm('projects.create', (projectId: string, workerId: string) => {
    const worker = store.data.workers.find((w) => w.id === workerId);
    requestPin({
      title: 'Remove Worker from Team',
      message: `Remove "${worker?.name ?? 'this worker'}" from this project team?`,
      confirmLabel: 'Verify & Remove',
      onConfirm: () => store.unassignWorkerFromProject(projectId, workerId),
    });
  });

  const guardedRemoveAttendance = guardPerm('records.delete', (id: string) => {
    requestPin({
      title: 'Clear Attendance Entry',
      message: 'Remove this daily haziri attendance record?',
      confirmLabel: 'Verify & Clear',
      onConfirm: () => store.removeAttendance(id),
    });
  });

  const guardedDeleteExpense = guardPerm('records.delete', (id: string) => {
    const exp = store.data.expenses.find((e) => e.id === id);
    requestPin({
      title: 'Delete Expense Record',
      message: `Delete expense "${exp?.description ?? 'entry'}"?`,
      onConfirm: () => store.deleteExpense(id),
    });
  });

  const guardedDeleteDailyLog = guardPerm('records.delete', (id: string) => {
    requestPin({
      title: 'Delete Site Diary Entry',
      message: 'Delete this daily site diary note?',
      onConfirm: () => store.deleteDailyLog(id),
    });
  });

  const guardedDeleteWorkPlanItem = guardPerm('records.delete', (id: string) => {
    const item = (store.data.workPlans ?? []).find((w) => w.id === id);
    requestPin({
      title: 'Delete Work Plan Activity',
      message: `Delete "${item?.activityName ?? 'this work plan activity'}"?`,
      onConfirm: () => store.deleteWorkPlanItem(id),
    });
  });

  const guardedDeleteAsset = guardPerm('records.delete', (id: string) => {
    const ast = (store.data.assets ?? []).find((a) => a.id === id);
    requestPin({
      title: 'Delete Asset',
      message: `Delete asset "${ast?.assetCode ?? ''} — ${ast?.assetName ?? 'this asset'}" from register?`,
      onConfirm: () => store.deleteAsset(id),
    });
  });

  const guardedClearWorkPlanScope = guardPerm(
    'records.delete',
    (program: WorkPlanProgram, planningYear?: string) => {
      const label =
        planningYear && planningYear !== 'ALL'
          ? `${program} (${planningYear})`
          : `all ${program}`;
      requestPin({
        title: 'Clear Work Plan',
        message: `Remove all work plan entries for ${label}?`,
        confirmLabel: 'Verify & Clear',
        onConfirm: () => store.clearWorkPlanByFilter(program, planningYear),
      });
    }
  );

  const guardedResetDemo = guardPerm('records.delete', () => {
    requestPin({
      title: 'Load Demo Data',
      message: 'Replace ALL current live data with sample demo projects?',
      confirmLabel: 'Verify & Replace',
      onConfirm: () => store.resetToDemo(),
    });
  });

  const guardedClearAllData = guardPerm('records.delete', () => {
    requestPin({
      title: 'Start Empty Workspace',
      message: 'Clear ALL projects, work plans, workers, attendance & expenses completely?',
      confirmLabel: 'Verify & Clear All',
      onConfirm: () => store.clearAllData(),
    });
  });

  const bgUrl = resolveBackgroundUrl(portalSetup);

  if (!currentUser) {
    return <LoginScreen portalSetup={portalSetup} onLogin={handleLogin} />;
  }

  return (
    <div
      className={`min-h-screen md:h-screen md:overflow-hidden flex flex-col ${
        bgUrl ? 'bg-cover bg-center bg-no-repeat' : 'bg-orange-50/40'
      }`}
      style={bgUrl ? { backgroundImage: `url("${bgUrl}")` } : undefined}
    >
      {/* Full-Width Gmail-Style Top Header (Frozen at top) */}
      <header
        className={`no-print shrink-0 sticky top-0 z-30 backdrop-blur-md border-b px-2.5 sm:px-4 py-2 flex items-center justify-between gap-2 sm:gap-3 ${
          bgUrl
            ? 'bg-white/75 border-white/50 shadow-2xs'
            : 'bg-orange-50/90 border-slate-200/80'
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {/* 3-line Collapse / Expand Button at Top-Left above Menu Rail */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={sidebarCollapsed ? 'Expand menu panel' : 'Collapse menu panel'}
            aria-label={sidebarCollapsed ? 'Expand menu panel' : 'Collapse menu panel'}
            className="hidden md:inline-flex p-2 rounded-full text-slate-600 hover:text-orange-700 hover:bg-orange-100/70 transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Portal Logo (Click goes to Home Page) */}
          <button
            type="button"
            onClick={goHome}
            title="Go to Home Page"
            className="flex items-center gap-2.5 min-w-0 text-left group shrink-0"
          >
            {portalSetup.logoDataUrl ? (
              <img
                src={portalSetup.logoDataUrl}
                alt="Portal Logo"
                style={{
                  height: `${portalSetup.logoSize}px`,
                  width: `${portalSetup.logoSize}px`,
                }}
                className="object-contain rounded-xl shrink-0 transition-transform group-hover:scale-105"
              />
            ) : (
              <div
                style={{
                  height: `${portalSetup.logoSize}px`,
                  width: `${portalSetup.logoSize}px`,
                }}
                className="rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-xs shrink-0 transition-transform group-hover:scale-105"
              >
                <Building2
                  style={{
                    width: `${Math.round(portalSetup.logoSize * 0.55)}px`,
                    height: `${Math.round(portalSetup.logoSize * 0.55)}px`,
                  }}
                />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight leading-none truncate group-hover:text-orange-600 transition-colors">
                DigiGram CRM
              </h1>
              <p className="hidden sm:block text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                Gram Sabha Work &amp; Cost
              </p>
            </div>
          </button>
        </div>

        {/* Right Controls: Setup Gear (Super Admin) + User Profile + Sign Out */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              title="Portal Setup (Logo, Favicon, Theme, Users & Roles)"
              aria-label="Portal Setup"
              className="p-2 rounded-full text-slate-600 hover:text-orange-700 hover:bg-orange-100/70 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          {/* Logged-in User Profile Pill & Sign Out */}
          <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200/80">
            <div className="hidden md:flex flex-col text-right leading-tight pr-1">
              <span className="text-xs font-bold text-slate-800 truncate max-w-[120px]">
                {currentUser.fullName}
              </span>
              <span className="text-[10px] font-semibold text-orange-700 truncate max-w-[120px]">
                {currentRole?.name ?? 'User'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title={`Sign out (${currentUser.username})`}
              aria-label="Sign out"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-semibold transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Body Container Below Header: Frozen Left Menu Rail + Independently Scrollable Right Workspace */}
      <div className="flex-1 flex min-h-0 md:overflow-hidden">
        {/* Desktop Left Rail Sidebar — Frozen on scroll, only expands/collapses */}
        <aside
          className={`no-print hidden md:flex md:flex-col shrink-0 h-full overflow-y-auto transition-all duration-200 ${
            sidebarCollapsed ? 'md:w-[78px]' : 'md:w-60'
          } ${bgUrl ? 'bg-white/65 backdrop-blur-md border-r border-white/40' : ''}`}
        >
          <div className="h-full flex flex-col justify-between p-2">
            <nav className="space-y-1 overflow-y-auto pt-1">
              {visibleNavItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    onClick={() => {
                      if (item.id === 'projects' && selectedProjectId !== 'ALL' && !openProjectId) {
                        setOpenProjectId(selectedProjectId);
                      }
                      setActiveTab(item.id);
                    }}
                    className={`w-full flex transition-colors ${
                      sidebarCollapsed
                        ? 'flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl hover:bg-orange-100/50'
                        : `items-center gap-3 px-4 py-2.5 rounded-full text-sm font-semibold ${
                            active
                              ? 'bg-orange-100 text-orange-800 shadow-2xs'
                              : 'text-slate-700 hover:bg-orange-100/50'
                          }`
                    }`}
                  >
                    <span
                      className={`${
                        sidebarCollapsed
                          ? `px-3 py-1 rounded-full transition-colors ${
                              active ? 'bg-orange-100 text-orange-800' : 'text-slate-600'
                            }`
                          : active
                            ? 'text-orange-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {renderNavIcon(item.id, portalSetup.menuIconSize)}
                    </span>
                    {sidebarCollapsed ? (
                      <span
                        className={`text-[10px] leading-tight truncate max-w-full ${
                          active ? 'font-bold text-orange-800' : 'font-medium text-slate-600'
                        }`}
                      >
                        {item.shortLabel}
                      </span>
                    ) : (
                      <span className="truncate">{item.label}</span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Bottom Menu Setup Option — Strictly Accessible to Super Admin Only */}
            {isSuperAdmin && (
              <div className="pt-2 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setSetupOpen(true)}
                  title="Portal Setup (Logo, Favicon, Theme, Users & Roles)"
                  className={`w-full flex transition-colors ${
                    sidebarCollapsed
                      ? 'flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl text-slate-600 hover:bg-orange-100/50'
                      : 'items-center gap-3 px-4 py-2.5 rounded-full text-sm font-semibold text-slate-700 hover:bg-orange-100/50'
                  }`}
                >
                  <span className={sidebarCollapsed ? 'px-3 py-1 rounded-full' : ''}>
                    <Settings
                      style={{
                        width: `${portalSetup.menuIconSize}px`,
                        height: `${portalSetup.menuIconSize}px`,
                      }}
                      className="text-slate-600"
                    />
                  </span>
                  {sidebarCollapsed ? (
                    <span className="text-[10px] font-medium text-slate-600">Setup</span>
                  ) : (
                    <span>Setup</span>
                  )}
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Right Main Content Workspace (Scrolls independently while Left Panel stays frozen) */}
        <div className="flex-1 flex flex-col min-w-0 pb-3 md:pr-3 md:py-2.5 md:pl-2 md:h-full md:overflow-y-auto">
          {/* Cloud Sync Guidance / Conflict Banners */}
          {store.syncInfo.status === 'waiting-primary' && (
            <div className="no-print mx-3 md:mx-0 mb-2.5 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
              <div>
                <b>Cloud Sync Ready:</b> Server par abhi tak live data upload nahi hua hai. Apne primary device (laptop/PC jahan real data saved hai) par{' '}
                <span className="font-mono font-semibold">dgpcrm.negis.workers.dev</span> ek baar open ya refresh karein — data automatically sabhi devices par sync ho jayega.
              </div>
              <button
                type="button"
                onClick={store.syncNow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0 self-start sm:self-center"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Check Again
              </button>
            </div>
          )}

          {store.syncInfo.status === 'conflict' && (
            <div className="no-print mx-3 md:mx-0 mb-2.5 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-950">
              <div>
                <b>Sync Conflict Detected:</b> Doosre device par naya update save hua hai aur is device par bhi unsynced changes hain.
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void store.resolveConflictUseCloud()}
                  className="px-3 py-1.5 rounded-xl bg-white border border-rose-300 hover:bg-rose-100 text-rose-900 font-bold"
                >
                  Load Latest Cloud Data
                </button>
                <button
                  type="button"
                  onClick={() => void store.resolveConflictPushLocal()}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                >
                  Keep This Device &amp; Push
                </button>
              </div>
            </div>
          )}

          {/* Active View inside Gmail-style Rounded Card Workspace */}
          <main className="flex-1 bg-white/95 md:rounded-2xl md:border md:border-slate-200/80 md:shadow-xs p-3 sm:p-5 lg:p-6 w-full">
          {visibleNavItems.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">No Module Access Assigned</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Your current role ({currentRole?.name ?? 'User'}) does not have any module permissions enabled yet. Contact Super Admin (pradeep.negi) to enable access.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && can('dashboard.view') && (
                <DashboardView
                  data={store.data}
                  selectedProjectId={selectedProjectId}
                  onOpenProject={(pid, sub) => handleOpenProject(pid, sub)}
                  onNavigate={(tab) => {
                    if (can(TAB_PERMISSION_MAP[tab])) setActiveTab(tab);
                  }}
                  onQuickAddProject={handleQuickAddProject}
                  canStartProject={can('projects.create') && can('projects.view')}
                  canOpenWorkPlan={can('workplan.view')}
                />
              )}

              {activeTab === 'workplan' && can('workplan.view') && (
                <WorkPlanView
                  data={store.data}
                  onImportWorkPlan={guardPerm('workplan.manage', store.importWorkPlanItems, [])}
                  onDeleteWorkPlanItem={guardedDeleteWorkPlanItem}
                  onClearWorkPlanScope={guardedClearWorkPlanScope}
                  onStartProjectFromActivity={(act) => {
                    if (!can('projects.create') || !can('projects.view')) {
                      window.alert(
                        `Access Restricted: Aapke role (${currentRole?.name ?? 'User'}) ko Start Project ki permission nahi hai.`
                      );
                      return;
                    }
                    setOpenProjectId(null);
                    setPrefillWorkPlanActivity(act);
                    setActiveTab('projects');
                  }}
                />
              )}

              {activeTab === 'projects' && can('projects.view') && (
                <ProjectsView
                  data={store.data}
                  activeProjectId={openProjectId}
                  activeSubTab={projectSubTab}
                  onOpenProject={handleOpenProject}
                  onChangeSubTab={setProjectSubTab}
                  onAddProject={guardPerm('projects.create', store.addProject)}
                  onAddProjectsBulk={guardPerm('projects.create', store.addProjectsBulk, [])}
                  onUpdateProject={guardPerm('projects.create', store.updateProject)}
                  onDeleteProject={guardedDeleteProject}
                  onAddCustomWorkType={guardPerm('projects.create', store.addCustomWorkType)}
                  onAddCustomScheme={guardPerm('projects.create', store.addCustomScheme)}
                  onAddCustomGramSabha={guardPerm('projects.create', store.addCustomGramSabha)}
                  onAddCustomVillage={guardPerm('projects.create', store.addCustomVillage)}
                  onAddCustomVillageWard={guardPerm('projects.create', store.addCustomVillageWard)}
                  onSaveManagedList={guardPerm('projects.create', store.saveManagedList)}
                  onSaveVillageWardsList={guardPerm('projects.create', store.saveVillageWardsList)}
                  onAssignWorker={guardPerm('projects.create', store.assignWorkerToProject)}
                  onUpdateAssignment={guardPerm('projects.create', store.updateProjectAssignment)}
                  onUnassignWorker={guardedUnassignWorker}
                  onAddWorker={guardPerm('workers.manage', store.addWorker)}
                  onMarkAttendance={guardPerm('projects.attendance', store.markAttendance)}
                  onRemoveAttendance={guardedRemoveAttendance}
                  onUpdateVbGramWageRates={guardPerm(
                    'projects.attendance',
                    store.updateVbGramWageRates
                  )}
                  onAddWorkerPayment={guardPerm('payments.manage', store.addWorkerPayment)}
                  onAddExpense={guardPerm('projects.expenses', store.addExpense)}
                  onUpdateExpense={guardPerm('projects.expenses', store.updateExpense)}
                  onDeleteExpense={guardedDeleteExpense}
                  onAddDailyLog={guardPerm('projects.attendance', store.addDailyLog)}
                  onDeleteDailyLog={guardedDeleteDailyLog}
                  openCreateModalSignal={createProjectSignal}
                  prefillActivity={prefillWorkPlanActivity}
                  onClearPrefillActivity={() => setPrefillWorkPlanActivity(null)}
                  onGoToWorkPlan={() => {
                    if (can('workplan.view')) setActiveTab('workplan');
                  }}
                />
              )}

              {activeTab === 'assets' && can('assets.view') && (
                <AssetsView
                  data={store.data}
                  canManage={can('assets.manage')}
                  onAddAsset={guardPerm('assets.manage', store.addAsset)}
                  onUpdateAsset={guardPerm('assets.manage', store.updateAsset)}
                  onDeleteAsset={guardedDeleteAsset}
                />
              )}

              {activeTab === 'workers' && can('workers.view') && (
                <WorkersMasterView
                  data={store.data}
                  onAddWorker={guardPerm('workers.manage', store.addWorker)}
                  onImportVbWorkersBulk={guardPerm(
                    'workers.manage',
                    store.importVbWorkersBulk,
                    { added: 0, updated: 0 }
                  )}
                  onUpdateVbGramWageRates={guardPerm(
                    'workers.manage',
                    store.updateVbGramWageRates
                  )}
                  onUpdateWorker={guardPerm('workers.manage', store.updateWorker)}
                  onDeleteWorker={guardedDeleteWorker}
                  onAddWorkerPayment={guardPerm('payments.manage', store.addWorkerPayment)}
                  onAddVendor={guardPerm('workers.manage', store.addVendor)}
                  onUpdateVendor={guardPerm('workers.manage', store.updateVendor)}
                  onDeleteVendor={guardedDeleteVendor}
                  onAddCustomVillage={guardPerm('workers.manage', store.addCustomVillage)}
                  onAddCustomVillageWard={guardPerm('workers.manage', store.addCustomVillageWard)}
                  onAddCustomBank={guardPerm('workers.manage', store.addCustomBank)}
                  onSaveManagedList={guardPerm('workers.manage', store.saveManagedList)}
                  onSaveVillageWardsList={guardPerm('workers.manage', store.saveVillageWardsList)}
                />
              )}

              {activeTab === 'payments' && can('payments.view') && (
                <PaymentsView
                  data={store.data}
                  selectedProjectId={selectedProjectId}
                  onUpdateExpense={guardPerm('payments.manage', store.updateExpense)}
                  onAddWorkerPayment={guardPerm('payments.manage', store.addWorkerPayment)}
                />
              )}

              {activeTab === 'reports' && can('reports.view') && (
                <ReportsView
                  data={store.data}
                  selectedProjectId={selectedProjectId}
                  onImportData={guardPerm('records.delete', store.importData)}
                  onResetDemo={guardedResetDemo}
                  onClearAll={guardedClearAllData}
                  onSaveManagedList={guardPerm('reports.view', store.saveManagedList)}
                  onSaveVillageWardsList={guardPerm('reports.view', store.saveVillageWardsList)}
                />
              )}
            </>
          )}
        </main>
        </div>
      </div>

      {/* Bottom Portal Footer — Copyrights & Creator hidden on Mobile; Cloud Sync Button always shown */}
      <footer
        className={`no-print shrink-0 mb-14 md:mb-0 border-t px-3 sm:px-5 py-2 flex items-center justify-end md:justify-between gap-2 text-xs ${
          bgUrl
            ? 'bg-white/80 backdrop-blur-md border-white/50 text-slate-700'
            : 'bg-orange-50/90 border-slate-200/80 text-slate-600'
        }`}
      >
        <div className="hidden md:flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium">
          <span>© {new Date().getFullYear()} DigiGram CRM. All rights reserved.</span>
          <span className="text-slate-400">•</span>
          <span className="font-semibold text-slate-800">Created by : Pradeep Negi</span>
        </div>

        <button
          type="button"
          onClick={store.syncNow}
          title={
            store.syncInfo.lastSyncedAt
              ? `Last synced: ${new Date(store.syncInfo.lastSyncedAt).toLocaleTimeString()} (Click to sync)`
              : 'Click to sync with Cloudflare Cloud'
          }
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
            store.syncInfo.status === 'synced'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              : store.syncInfo.status === 'syncing'
                ? 'bg-orange-50 text-orange-700 border-orange-200'
                : store.syncInfo.status === 'conflict'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : store.syncInfo.status === 'waiting-primary'
                    ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
          }`}
        >
          {store.syncInfo.status === 'synced' && <Cloud className="w-3.5 h-3.5" />}
          {store.syncInfo.status === 'syncing' && (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          )}
          {(store.syncInfo.status === 'offline' ||
            store.syncInfo.status === 'waiting-primary') && <CloudOff className="w-3.5 h-3.5" />}
          {store.syncInfo.status === 'conflict' && <AlertTriangle className="w-3.5 h-3.5" />}
          <span>
            {store.syncInfo.status === 'synced'
              ? 'Cloud Synced'
              : store.syncInfo.status === 'syncing'
                ? 'Syncing...'
                : store.syncInfo.status === 'waiting-primary'
                  ? 'Waiting Sync'
                  : store.syncInfo.status === 'conflict'
                    ? 'Sync Conflict'
                    : 'Offline'}
          </span>
        </button>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      {visibleNavItems.length > 0 && (
        <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-flow-col auto-cols-fr overflow-x-auto px-1 py-1.5 shadow-lg">
          {visibleNavItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg transition-colors ${
                  active ? 'text-orange-700 bg-orange-50' : 'text-slate-500'
                }`}
              >
                {renderNavIcon(item.id, portalSetup.menuIconSize)}
                <span className="text-[10px] font-semibold leading-tight">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}

      {isSuperAdmin && (
        <PortalSetupModal
          open={setupOpen}
          onClose={() => setSetupOpen(false)}
          setup={portalSetup}
          onSaveSetup={handleSavePortalSetup}
          roles={rbac.roles}
          users={rbac.users}
          onUpsertRole={store.upsertRole}
          onDeleteRole={store.deleteRole}
          onUpsertUser={store.upsertUser}
          onDeleteUser={store.deleteUser}
        />
      )}
    </div>
  );
}

export function App() {
  return (
    <PinConfirmProvider>
      <AppContent />
    </PinConfirmProvider>
  );
}

export default App;
