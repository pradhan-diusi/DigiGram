import { useCallback, useEffect, useRef, useState } from 'react';
import { SEED_DATA } from '../data/seedData';
import type {
  AppRole,
  AppUser,
  AttendanceRecord,
  AttendanceStatus,
  DailyLog,
  DigiGramData,
  Expense,
  GramAsset,
  ManagedListKey,
  NmmsAttendanceStatus,
  PortalSetupSettings,
  Project,
  ProjectAssignment,
  VbGramWageRates,
  Vendor,
  Worker,
  WorkerPayment,
  WorkerRole,
  WorkPlanItem,
  WorkPlanProgram,
} from '../types';
import { apiUrl } from '../utils/api';
import { generateId, getTodayISO } from '../utils/format';
import { normalizePortalSetup } from '../utils/portalSetup';
import {
  normalizeRolesAndUsers,
  SUPER_ADMIN_ROLE_ID,
  SUPER_ADMIN_USER_ID,
} from '../utils/rbac';
import { findDuplicateProject } from '../utils/validation';
import { getVbGramWorkerWage, isVbGramProject, isVbGramWorker } from '../utils/workers';

const STORAGE_KEY = 'digigram_crm_data_v1';
const SYNC_META_KEY = 'digigram_sync_meta_v1';

export type SyncStatus = 'syncing' | 'synced' | 'waiting-primary' | 'offline' | 'conflict';

export interface SyncInfo {
  status: SyncStatus;
  revision: number;
  lastSyncedAt: string | null;
  error?: string;
}

interface SyncMeta {
  syncedRevision: number;
  dirty: boolean;
  lastSyncedAt: string | null;
}

interface CloudGetResponse {
  exists: boolean;
  revision: number;
  updatedAt: string | null;
  data: Partial<DigiGramData> | null;
}

function buildAssignmentsFallback(workers: Worker[]): ProjectAssignment[] {
  const list: ProjectAssignment[] = [];
  for (const w of workers) {
    for (const pid of w.assignedProjectIds ?? []) {
      list.push({
        id: generateId('asg'),
        projectId: pid,
        workerId: w.id,
        role: w.role,
        dailyWage: w.defaultDailyWage,
        assignedDate: getTodayISO(),
      });
    }
  }
  return list;
}

function normalizeData(parsed: Partial<DigiGramData>): DigiGramData {
  const workers = Array.isArray(parsed.workers) ? parsed.workers : [];
  const assignments = Array.isArray(parsed.assignments)
    ? parsed.assignments
    : buildAssignmentsFallback(workers);
  const { roles, users } = normalizeRolesAndUsers(parsed.roles, parsed.users);
  return {
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    workPlans: Array.isArray(parsed.workPlans) ? parsed.workPlans : [],
    workers,
    vbGramWageRates:
      parsed.vbGramWageRates && typeof parsed.vbGramWageRates === 'object'
        ? {
            skilledWage: Math.max(0, Number(parsed.vbGramWageRates.skilledWage ?? 0)),
            unskilledWage: Math.max(0, Number(parsed.vbGramWageRates.unskilledWage ?? 0)),
          }
        : undefined,
    vendors: Array.isArray(parsed.vendors) ? parsed.vendors : [],
    assignments,
    attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
    workerPayments: Array.isArray(parsed.workerPayments) ? parsed.workerPayments : [],
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    dailyLogs: Array.isArray(parsed.dailyLogs) ? parsed.dailyLogs : [],
    customWorkTypes: Array.isArray(parsed.customWorkTypes) ? parsed.customWorkTypes : [],
    customSchemes: Array.isArray(parsed.customSchemes) ? parsed.customSchemes : [],
    customGramSabhas: Array.isArray(parsed.customGramSabhas) ? parsed.customGramSabhas : [],
    customVillages: Array.isArray(parsed.customVillages) ? parsed.customVillages : [],
    customVillageWards:
      parsed.customVillageWards && typeof parsed.customVillageWards === 'object'
        ? parsed.customVillageWards
        : {},
    customBanks: Array.isArray(parsed.customBanks) ? parsed.customBanks : [],
    managedLists:
      parsed.managedLists && typeof parsed.managedLists === 'object'
        ? parsed.managedLists
        : undefined,
    portalSetup:
      parsed.portalSetup && typeof parsed.portalSetup === 'object'
        ? normalizePortalSetup(parsed.portalSetup)
        : undefined,
    roles,
    users,
    assets: Array.isArray(parsed.assets) ? parsed.assets : [],
  };
}

function canonicalForSeedCompare(d: DigiGramData): string {
  return JSON.stringify({
    projects: d.projects ?? [],
    workPlans: d.workPlans ?? [],
    workers: d.workers ?? [],
    vendors: d.vendors ?? [],
    assignments: d.assignments ?? [],
    attendance: d.attendance ?? [],
    workerPayments: d.workerPayments ?? [],
    expenses: d.expenses ?? [],
    dailyLogs: d.dailyLogs ?? [],
    customWorkTypes: d.customWorkTypes ?? [],
    customSchemes: d.customSchemes ?? [],
    customGramSabhas: d.customGramSabhas ?? [],
    customVillages: d.customVillages ?? [],
    customVillageWards: d.customVillageWards ?? {},
    customBanks: d.customBanks ?? [],
    managedLists: d.managedLists ?? null,
    portalSetup: d.portalSetup ?? null,
  });
}

const SEED_SIGNATURE = canonicalForSeedCompare(SEED_DATA);

function isUntouchedSeedData(candidate: DigiGramData): boolean {
  return canonicalForSeedCompare(candidate) === SEED_SIGNATURE;
}

function loadSyncMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncMeta>;
      return {
        syncedRevision: typeof parsed.syncedRevision === 'number' ? parsed.syncedRevision : 0,
        dirty: Boolean(parsed.dirty),
        lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      };
    }
  } catch {
    // ignore
  }
  return { syncedRevision: 0, dirty: false, lastSyncedAt: null };
}

function saveSyncMeta(meta: SyncMeta): void {
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

function loadInitialData(): DigiGramData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DigiGramData>;
      if (parsed && Array.isArray(parsed.projects)) {
        return normalizeData(parsed);
      }
    }
  } catch {
    // ignore storage corruption and fall back to seed
  }
  return normalizeData(SEED_DATA);
}

function saveLocalData(next: DigiGramData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

export function useDigiGramStore() {
  const [data, setRawData] = useState<DigiGramData>(loadInitialData);
  const dataRef = useRef<DigiGramData>(data);
  const metaRef = useRef<SyncMeta>(loadSyncMeta());
  const pushTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const pendingPushRef = useRef(false);
  const pendingForceRef = useRef(false);

  const [syncInfo, setSyncInfo] = useState<SyncInfo>(() => ({
    status: 'syncing',
    revision: metaRef.current.syncedRevision,
    lastSyncedAt: metaRef.current.lastSyncedAt,
  }));

  const updateMeta = useCallback((nextMeta: SyncMeta) => {
    metaRef.current = nextMeta;
    saveSyncMeta(nextMeta);
  }, []);

  const pushToCloud = useCallback(
    async (force = false) => {
      if (inFlightRef.current) {
        pendingPushRef.current = true;
        if (force) pendingForceRef.current = true;
        return;
      }
      inFlightRef.current = true;
      pendingPushRef.current = false;
      pendingForceRef.current = false;
      setSyncInfo((prev) => ({ ...prev, status: 'syncing', error: undefined }));

      const payloadSnapshot = dataRef.current;
      try {
        const res = await fetch(apiUrl('/api/data'), {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            data: payloadSnapshot,
            baseRevision: metaRef.current.syncedRevision,
            force,
          }),
        });

        if (res.status === 409) {
          const conflictBody = (await res.json()) as {
            serverRevision?: number;
            updatedAt?: string;
          };
          setSyncInfo({
            status: 'conflict',
            revision: conflictBody.serverRevision ?? metaRef.current.syncedRevision,
            lastSyncedAt: conflictBody.updatedAt ?? metaRef.current.lastSyncedAt,
            error: 'Data was updated from another device.',
          });
          return;
        }

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const saved = (await res.json()) as { revision: number; updatedAt: string };
        const stillDirty = dataRef.current !== payloadSnapshot;
        updateMeta({
          syncedRevision: saved.revision,
          dirty: stillDirty,
          lastSyncedAt: saved.updatedAt,
        });
        setSyncInfo({
          status: stillDirty ? 'syncing' : 'synced',
          revision: saved.revision,
          lastSyncedAt: saved.updatedAt,
        });

        if (stillDirty) {
          inFlightRef.current = false;
          void pushToCloud(force);
        }
      } catch (err) {
        setSyncInfo({
          status: 'offline',
          revision: metaRef.current.syncedRevision,
          lastSyncedAt: metaRef.current.lastSyncedAt,
          error: err instanceof Error ? err.message : 'Network error',
        });
      } finally {
        inFlightRef.current = false;
        if (pendingPushRef.current) {
          const nextForce = pendingForceRef.current;
          pendingPushRef.current = false;
          pendingForceRef.current = false;
          void pushToCloud(nextForce);
        }
      }
    },
    [updateMeta]
  );

  const pullFromCloud = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const res = await fetch(apiUrl('/api/data'), { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const remote = (await res.json()) as CloudGetResponse;

      if (!remote.exists || !remote.data) {
        // Cloud DB is empty: upload only if this device has real (non-seed) data
        if (!isUntouchedSeedData(dataRef.current) || metaRef.current.dirty) {
          inFlightRef.current = false;
          await pushToCloud(true);
          return;
        }
        setSyncInfo({
          status: 'waiting-primary',
          revision: 0,
          lastSyncedAt: null,
        });
        return;
      }

      if (metaRef.current.dirty) {
        if (remote.revision === metaRef.current.syncedRevision) {
          inFlightRef.current = false;
          await pushToCloud(false);
          return;
        }
        setSyncInfo({
          status: 'conflict',
          revision: remote.revision,
          lastSyncedAt: remote.updatedAt,
          error: 'Both this device and Cloud have unsynced changes.',
        });
        return;
      }

      if (
        remote.revision !== metaRef.current.syncedRevision ||
        isUntouchedSeedData(dataRef.current)
      ) {
        const normalized = normalizeData(remote.data);
        dataRef.current = normalized;
        setRawData(normalized);
        saveLocalData(normalized);
      }

      updateMeta({
        syncedRevision: remote.revision,
        dirty: false,
        lastSyncedAt: remote.updatedAt,
      });
      setSyncInfo({
        status: 'synced',
        revision: remote.revision,
        lastSyncedAt: remote.updatedAt,
      });
    } catch (err) {
      setSyncInfo({
        status: 'offline',
        revision: metaRef.current.syncedRevision,
        lastSyncedAt: metaRef.current.lastSyncedAt,
        error: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      inFlightRef.current = false;
      if (pendingPushRef.current) {
        const nextForce = pendingForceRef.current;
        pendingPushRef.current = false;
        pendingForceRef.current = false;
        void pushToCloud(nextForce);
      }
    }
  }, [pushToCloud, updateMeta]);

  useEffect(() => {
    // Ensure initial local cache exists on first visit
    saveLocalData(dataRef.current);
    void pullFromCloud();
  }, [pullFromCloud]);

  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void pullFromCloud();
      }
    };
    const onOnline = () => {
      void pullFromCloud();
    };
    const onPageHide = () => {
      if (metaRef.current.dirty && navigator.onLine !== false) {
        void fetch('/api/data', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            data: dataRef.current,
            baseRevision: metaRef.current.syncedRevision,
            force: false,
          }),
          keepalive: true,
        }).catch(() => {});
      }
    };

    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('pagehide', onPageHide);

    const intervalMs = syncInfo.status === 'waiting-primary' ? 8000 : 20000;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullFromCloud();
      }
    }, intervalMs);

    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('pagehide', onPageHide);
      window.clearInterval(timer);
    };
  }, [pullFromCloud, syncInfo.status]);

  const setData = useCallback(
    (updater: DigiGramData | ((prev: DigiGramData) => DigiGramData)) => {
      const next = typeof updater === 'function' ? updater(dataRef.current) : updater;
      dataRef.current = next;
      setRawData(next);
      saveLocalData(next);
      updateMeta({ ...metaRef.current, dirty: true });
      setSyncInfo((prev) => ({ ...prev, status: 'syncing', error: undefined }));
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }
      pushTimerRef.current = window.setTimeout(() => {
        pushTimerRef.current = null;
        void pushToCloud(false);
      }, 250);
    },
    [pushToCloud, updateMeta]
  );

  const replaceAndForceCloud = useCallback(
    (next: DigiGramData) => {
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      dataRef.current = next;
      setRawData(next);
      saveLocalData(next);
      updateMeta({ ...metaRef.current, dirty: true });
      void pushToCloud(true);
    },
    [pushToCloud, updateMeta]
  );

  const syncNow = useCallback(() => {
    void pullFromCloud();
  }, [pullFromCloud]);

  const resolveConflictUseCloud = useCallback(async () => {
    updateMeta({ ...metaRef.current, dirty: false, syncedRevision: -1 });
    await pullFromCloud();
  }, [pullFromCloud, updateMeta]);

  const resolveConflictPushLocal = useCallback(async () => {
    await pushToCloud(true);
  }, [pushToCloud]);

  // Projects
  const addProject = (proj: Omit<Project, 'id' | 'createdAt'>): Project => {
    const created: Project = {
      ...proj,
      id: generateId('proj'),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({ ...prev, projects: [created, ...prev.projects] }));
    return created;
  };

  const addProjectsBulk = (items: Array<Omit<Project, 'id' | 'createdAt'>>): Project[] => {
    if (items.length === 0) return [];
    const now = new Date().toISOString();
    const accepted: Project[] = [];
    const seen = [...dataRef.current.projects];

    for (const proj of items) {
      if (findDuplicateProject(proj, seen)) continue;
      const created: Project = {
        ...proj,
        id: generateId('proj'),
        createdAt: now,
      };
      accepted.push(created);
      seen.push(created);
    }

    if (accepted.length === 0) return [];
    const createdList = accepted;

    setData((prev) => {
      const mergeUnique = (existing: string[] | undefined, incoming: string[]) => {
        const list = [...(existing ?? [])];
        const seen = new Set(list.map((v) => v.toLowerCase()));
        for (const val of incoming) {
          const clean = val.trim();
          if (clean && !seen.has(clean.toLowerCase())) {
            seen.add(clean.toLowerCase());
            list.push(clean);
          }
        }
        return list;
      };

      const nextCustomWards = { ...(prev.customVillageWards ?? {}) };
      const nextManagedWards = prev.managedLists?.villageWards
        ? { ...prev.managedLists.villageWards }
        : undefined;

      for (const p of createdList) {
        if (p.village && p.ward) {
          nextCustomWards[p.village] = mergeUnique(nextCustomWards[p.village], [p.ward]);
          if (nextManagedWards && Array.isArray(nextManagedWards[p.village])) {
            nextManagedWards[p.village] = mergeUnique(nextManagedWards[p.village], [p.ward]);
          }
        }
      }

      const nextManaged = prev.managedLists
        ? {
            ...prev.managedLists,
            ...(Array.isArray(prev.managedLists.workTypes)
              ? {
                  workTypes: mergeUnique(
                    prev.managedLists.workTypes,
                    createdList.map((p) => p.workType)
                  ),
                }
              : {}),
            ...(Array.isArray(prev.managedLists.schemes)
              ? {
                  schemes: mergeUnique(
                    prev.managedLists.schemes,
                    createdList.map((p) => p.scheme)
                  ),
                }
              : {}),
            ...(Array.isArray(prev.managedLists.gramSabhas)
              ? {
                  gramSabhas: mergeUnique(
                    prev.managedLists.gramSabhas,
                    createdList.map((p) => p.gramSabha)
                  ),
                }
              : {}),
            ...(Array.isArray(prev.managedLists.villages)
              ? {
                  villages: mergeUnique(
                    prev.managedLists.villages,
                    createdList.map((p) => p.village ?? '')
                  ),
                }
              : {}),
            ...(nextManagedWards ? { villageWards: nextManagedWards } : {}),
          }
        : undefined;

      return {
        ...prev,
        projects: [...createdList, ...prev.projects],
        customWorkTypes: mergeUnique(
          prev.customWorkTypes,
          createdList.map((p) => p.workType)
        ),
        customSchemes: mergeUnique(
          prev.customSchemes,
          createdList.map((p) => p.scheme)
        ),
        customGramSabhas: mergeUnique(
          prev.customGramSabhas,
          createdList.map((p) => p.gramSabha)
        ),
        customVillages: mergeUnique(
          prev.customVillages,
          createdList.map((p) => p.village ?? '')
        ),
        customVillageWards: nextCustomWards,
        managedLists: nextManaged,
      };
    });

    return createdList;
  };

  const updateProject = (id: string, patch: Partial<Project>) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const deleteProject = (id: string) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== id),
      assignments: prev.assignments.filter((a) => a.projectId !== id),
      attendance: prev.attendance.filter((a) => a.projectId !== id),
      workerPayments: prev.workerPayments.filter((wp) => wp.projectId !== id),
      expenses: prev.expenses.filter((e) => e.projectId !== id),
      dailyLogs: prev.dailyLogs.filter((l) => l.projectId !== id),
      workers: prev.workers.map((w) => ({
        ...w,
        assignedProjectIds: w.assignedProjectIds.filter((pid) => pid !== id),
      })),
    }));
  };

  // Workers (Master Database)
  const addWorker = (worker: Omit<Worker, 'id'>): Worker => {
    const created: Worker = { ...worker, id: generateId('wrk') };
    setData((prev) => ({ ...prev, workers: [created, ...prev.workers] }));
    return created;
  };

  const importVbWorkersBulk = (
    incoming: Array<Omit<Worker, 'id'>>,
    mode: 'upsert' | 'skipDuplicates' = 'upsert'
  ): { added: number; updated: number } => {
    if (incoming.length === 0) return { added: 0, updated: 0 };
    const keyOf = (jobCard?: string, name?: string) =>
      `${(jobCard ?? '').trim().toLowerCase()}::${(name ?? '').trim().toLowerCase()}`;

    let added = 0;
    let updated = 0;
    const seenKeys = new Set<string>();
    const normalizedIncoming: Array<Omit<Worker, 'id'>> = [];

    for (const item of incoming) {
      const k = keyOf(item.jobCardNumber, item.name);
      if (!item.name.trim() || !item.jobCardNumber?.trim() || seenKeys.has(k)) continue;
      seenKeys.add(k);
      normalizedIncoming.push({
        ...item,
        workerCategory: 'vb-gram-g',
      });
    }

    const existingVbKeys = new Set(
      dataRef.current.workers
        .filter((w) => w.workerCategory === 'vb-gram-g')
        .map((w) => keyOf(w.jobCardNumber, w.name))
    );
    for (const item of normalizedIncoming) {
      const k = keyOf(item.jobCardNumber, item.name);
      if (existingVbKeys.has(k)) {
        if (mode === 'upsert') updated += 1;
      } else {
        added += 1;
      }
    }

    setData((prev) => {
      const byKey = new Map<string, Worker>();
      for (const w of prev.workers) {
        if (w.workerCategory === 'vb-gram-g') {
          byKey.set(keyOf(w.jobCardNumber, w.name), w);
        }
      }

      const incomingByKey = new Map<string, Omit<Worker, 'id'>>();
      const toInsert: Worker[] = [];
      for (const item of normalizedIncoming) {
        const resolvedWage =
          item.defaultDailyWage > 0
            ? item.defaultDailyWage
            : getVbGramWorkerWage(prev, item.vbWorkerType);
        const enrichedItem = { ...item, defaultDailyWage: resolvedWage };
        const k = keyOf(enrichedItem.jobCardNumber, enrichedItem.name);
        if (byKey.has(k)) {
          if (mode === 'upsert') incomingByKey.set(k, enrichedItem);
        } else {
          toInsert.push({ ...enrichedItem, id: generateId('wrk') });
        }
      }

      const updatedExisting = prev.workers.map((w) => {
        if (w.workerCategory !== 'vb-gram-g') return w;
        const patch = incomingByKey.get(keyOf(w.jobCardNumber, w.name));
        if (!patch) return w;
        return {
          ...w,
          ...patch,
          id: w.id,
          assignedProjectIds: w.assignedProjectIds,
          phone: w.phone || patch.phone,
          defaultDailyWage: w.defaultDailyWage > 0 ? w.defaultDailyWage : patch.defaultDailyWage,
        };
      });

      const mergeUnique = (existing: string[] | undefined, vals: string[]) => {
        const list = [...(existing ?? [])];
        const set = new Set(list.map((v) => v.toLowerCase()));
        for (const raw of vals) {
          const clean = raw.trim();
          if (clean && !set.has(clean.toLowerCase())) {
            set.add(clean.toLowerCase());
            list.push(clean);
          }
        }
        return list;
      };

      const nextCustomWards = { ...(prev.customVillageWards ?? {}) };
      const nextManagedWards = prev.managedLists?.villageWards
        ? { ...prev.managedLists.villageWards }
        : undefined;

      for (const item of normalizedIncoming) {
        if (item.village && item.ward) {
          nextCustomWards[item.village] = mergeUnique(nextCustomWards[item.village], [item.ward]);
          if (nextManagedWards && Array.isArray(nextManagedWards[item.village])) {
            nextManagedWards[item.village] = mergeUnique(nextManagedWards[item.village], [item.ward]);
          }
        }
      }

      const nextManaged = prev.managedLists
        ? {
            ...prev.managedLists,
            ...(Array.isArray(prev.managedLists.villages)
              ? {
                  villages: mergeUnique(
                    prev.managedLists.villages,
                    normalizedIncoming.map((w) => w.village ?? '')
                  ),
                }
              : {}),
            ...(nextManagedWards ? { villageWards: nextManagedWards } : {}),
          }
        : undefined;

      return {
        ...prev,
        workers: [...toInsert, ...updatedExisting],
        customVillages: mergeUnique(
          prev.customVillages,
          normalizedIncoming.map((w) => w.village ?? '')
        ),
        customVillageWards: nextCustomWards,
        managedLists: nextManaged,
      };
    });

    return { added, updated };
  };

  const updateWorker = (id: string, patch: Partial<Worker>) => {
    setData((prev) => ({
      ...prev,
      workers: prev.workers.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  };

  const deleteWorker = (id: string) => {
    setData((prev) => ({
      ...prev,
      workers: prev.workers.filter((w) => w.id !== id),
      assignments: prev.assignments.filter((a) => a.workerId !== id),
      attendance: prev.attendance.filter((a) => a.workerId !== id),
      workerPayments: prev.workerPayments.filter((wp) => wp.workerId !== id),
    }));
  };

  // VB-GRAM-G Wage Rates (Skilled & Unskilled) synced across VB workers & VB projects
  const updateVbGramWageRates = (
    rates: VbGramWageRates,
    options?: { syncExistingAttendance?: boolean }
  ) => {
    const cleanRates: VbGramWageRates = {
      skilledWage: Math.max(0, Math.round(Number(rates.skilledWage) || 0)),
      unskilledWage: Math.max(0, Math.round(Number(rates.unskilledWage) || 0)),
    };
    const syncAtt = options?.syncExistingAttendance ?? true;

    setData((prev) => {
      const workPlans = prev.workPlans ?? [];
      const vbProjectIds = new Set(
        prev.projects.filter((p) => isVbGramProject(p, workPlans)).map((p) => p.id)
      );
      const vbWorkerTypes = new Map<string, 'Skilled' | 'Unskilled'>();
      for (const w of prev.workers) {
        if (isVbGramWorker(w)) {
          vbWorkerTypes.set(w.id, w.vbWorkerType === 'Skilled' ? 'Skilled' : 'Unskilled');
        }
      }

      const rateFor = (workerId: string) =>
        vbWorkerTypes.get(workerId) === 'Skilled'
          ? cleanRates.skilledWage
          : cleanRates.unskilledWage;

      const nextWorkers = prev.workers.map((w) => {
        if (!isVbGramWorker(w)) return w;
        const nextWage =
          w.vbWorkerType === 'Skilled' ? cleanRates.skilledWage : cleanRates.unskilledWage;
        return { ...w, defaultDailyWage: nextWage };
      });

      const nextAssignments = prev.assignments.map((a) => {
        if (!vbProjectIds.has(a.projectId) || !vbWorkerTypes.has(a.workerId)) return a;
        return { ...a, dailyWage: rateFor(a.workerId) };
      });

      const nextAttendance = syncAtt
        ? prev.attendance.map((att) => {
            if (!vbProjectIds.has(att.projectId) || !vbWorkerTypes.has(att.workerId)) return att;
            const nextRate = rateFor(att.workerId);
            const nextComputed =
              att.status === 'Absent'
                ? 0
                : Math.round(nextRate * (att.multiplier || 1) + (att.overtimeBonus ?? 0));
            return {
              ...att,
              dailyWageApplied: nextRate,
              computedWage: nextComputed,
            };
          })
        : prev.attendance;

      return {
        ...prev,
        vbGramWageRates: cleanRates,
        workers: nextWorkers,
        assignments: nextAssignments,
        attendance: nextAttendance,
      };
    });
  };

  // Vendors (Hardware, Transport, Khacchar Dhulai)
  const addVendor = (vendor: Omit<Vendor, 'id'>): Vendor => {
    const created: Vendor = { ...vendor, id: generateId('vnd') };
    setData((prev) => ({ ...prev, vendors: [created, ...(prev.vendors ?? [])] }));
    return created;
  };

  const updateVendor = (id: string, patch: Partial<Vendor>) => {
    setData((prev) => ({
      ...prev,
      vendors: (prev.vendors ?? []).map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  };

  const deleteVendor = (id: string) => {
    setData((prev) => ({
      ...prev,
      vendors: (prev.vendors ?? []).filter((v) => v.id !== id),
    }));
  };

  // Project Worker Assignments (Role-wise)
  const assignWorkerToProject = (params: {
    projectId: string;
    workerId: string;
    role: WorkerRole;
    dailyWage: number;
  }) => {
    setData((prev) => {
      const exists = prev.assignments.some(
        (a) => a.projectId === params.projectId && a.workerId === params.workerId
      );
      const nextAssignments = exists
        ? prev.assignments.map((a) =>
            a.projectId === params.projectId && a.workerId === params.workerId
              ? { ...a, role: params.role, dailyWage: params.dailyWage }
              : a
          )
        : [
            {
              id: generateId('asg'),
              projectId: params.projectId,
              workerId: params.workerId,
              role: params.role,
              dailyWage: params.dailyWage,
              assignedDate: getTodayISO(),
            },
            ...prev.assignments,
          ];

      const nextWorkers = prev.workers.map((w) =>
        w.id === params.workerId && !w.assignedProjectIds.includes(params.projectId)
          ? { ...w, assignedProjectIds: [...w.assignedProjectIds, params.projectId] }
          : w
      );

      return { ...prev, assignments: nextAssignments, workers: nextWorkers };
    });
  };

  const updateProjectAssignment = (
    projectId: string,
    workerId: string,
    patch: Partial<Pick<ProjectAssignment, 'role' | 'dailyWage'>>
  ) => {
    setData((prev) => ({
      ...prev,
      assignments: prev.assignments.map((a) =>
        a.projectId === projectId && a.workerId === workerId ? { ...a, ...patch } : a
      ),
    }));
  };

  const unassignWorkerFromProject = (projectId: string, workerId: string) => {
    setData((prev) => ({
      ...prev,
      assignments: prev.assignments.filter(
        (a) => !(a.projectId === projectId && a.workerId === workerId)
      ),
      workers: prev.workers.map((w) =>
        w.id === workerId
          ? {
              ...w,
              assignedProjectIds: w.assignedProjectIds.filter((pid) => pid !== projectId),
            }
          : w
      ),
    }));
  };

  // Attendance (upsert by projectId + workerId + date)
  const markAttendance = (params: {
    projectId: string;
    workerId: string;
    date: string;
    status: AttendanceStatus;
    dailyWageApplied: number;
    overtimeBonus?: number;
    taskNote?: string;
    nmmsStatus?: NmmsAttendanceStatus;
    nmmsMarkedDate?: string;
  }) => {
    const multiplier =
      params.status === 'Present' || params.status === 'Full' || params.status === 'Overtime'
        ? 1
        : params.status === 'Half'
          ? 0.5
          : 0;
    const overtimeBonus = params.status === 'Overtime' ? Math.max(0, params.overtimeBonus ?? 0) : 0;
    const computedWage =
      params.status === 'Absent'
        ? 0
        : Math.round(params.dailyWageApplied * multiplier + overtimeBonus);

    setData((prev) => {
      const existingIdx = prev.attendance.findIndex(
        (a) =>
          a.projectId === params.projectId &&
          a.workerId === params.workerId &&
          a.date === params.date
      );
      const prevRec = existingIdx >= 0 ? prev.attendance[existingIdx] : undefined;
      const nextNmmsStatus = params.nmmsStatus ?? prevRec?.nmmsStatus;
      const nextNmmsMarkedDate =
        nextNmmsStatus === 'Not Marked'
          ? undefined
          : params.nmmsMarkedDate !== undefined
            ? params.nmmsMarkedDate || undefined
            : prevRec?.nmmsMarkedDate;
      const record: AttendanceRecord = {
        id: existingIdx >= 0 ? prev.attendance[existingIdx].id : generateId('att'),
        projectId: params.projectId,
        workerId: params.workerId,
        date: params.date,
        status: params.status,
        multiplier,
        dailyWageApplied: params.dailyWageApplied,
        overtimeBonus,
        computedWage,
        taskNote: params.taskNote ?? (existingIdx >= 0 ? prev.attendance[existingIdx].taskNote : ''),
        nmmsStatus: nextNmmsStatus,
        nmmsMarkedDate: nextNmmsMarkedDate,
      };
      if (existingIdx >= 0) {
        const next = [...prev.attendance];
        next[existingIdx] = record;
        return { ...prev, attendance: next };
      }
      return { ...prev, attendance: [record, ...prev.attendance] };
    });
  };

  const removeAttendance = (id: string) => {
    setData((prev) => ({
      ...prev,
      attendance: prev.attendance.filter((a) => a.id !== id),
    }));
  };

  // Worker Payments
  const addWorkerPayment = (payment: Omit<WorkerPayment, 'id'>) => {
    const created: WorkerPayment = { ...payment, id: generateId('wp') };
    setData((prev) => ({
      ...prev,
      workerPayments: [created, ...prev.workerPayments],
    }));
  };

  const deleteWorkerPayment = (id: string) => {
    setData((prev) => ({
      ...prev,
      workerPayments: prev.workerPayments.filter((p) => p.id !== id),
    }));
  };

  // Expenses
  const addExpense = (expense: Omit<Expense, 'id'>) => {
    const created: Expense = { ...expense, id: generateId('exp') };
    setData((prev) => ({ ...prev, expenses: [created, ...prev.expenses] }));
  };

  const updateExpense = (id: string, patch: Partial<Expense>) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  };

  const deleteExpense = (id: string) => {
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
  };

  // Daily Logs
  const addDailyLog = (log: Omit<DailyLog, 'id'>) => {
    const created: DailyLog = { ...log, id: generateId('log') };
    setData((prev) => ({ ...prev, dailyLogs: [created, ...prev.dailyLogs] }));
  };

  const deleteDailyLog = (id: string) => {
    setData((prev) => ({
      ...prev,
      dailyLogs: prev.dailyLogs.filter((l) => l.id !== id),
    }));
  };

  // Custom Work Categories
  const addCustomWorkType = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setData((prev) => {
      const existing = prev.customWorkTypes ?? [];
      const nextCustom = existing.some((t) => t.toLowerCase() === clean.toLowerCase())
        ? existing
        : [...existing, clean];
      const managed = prev.managedLists?.workTypes;
      const nextManaged = managed
        ? managed.some((t) => t.toLowerCase() === clean.toLowerCase())
          ? managed
          : [...managed, clean]
        : undefined;
      return {
        ...prev,
        customWorkTypes: nextCustom,
        managedLists: nextManaged
          ? { ...(prev.managedLists ?? {}), workTypes: nextManaged }
          : prev.managedLists,
      };
    });
  };

  // Custom Schemes / Fund Sources
  const addCustomScheme = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setData((prev) => {
      const existing = prev.customSchemes ?? [];
      const nextCustom = existing.some((t) => t.toLowerCase() === clean.toLowerCase())
        ? existing
        : [...existing, clean];
      const managed = prev.managedLists?.schemes;
      const nextManaged = managed
        ? managed.some((t) => t.toLowerCase() === clean.toLowerCase())
          ? managed
          : [...managed, clean]
        : undefined;
      return {
        ...prev,
        customSchemes: nextCustom,
        managedLists: nextManaged
          ? { ...(prev.managedLists ?? {}), schemes: nextManaged }
          : prev.managedLists,
      };
    });
  };

  // Custom Gram Sabhas
  const addCustomGramSabha = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setData((prev) => {
      const existing = prev.customGramSabhas ?? [];
      const nextCustom = existing.some((t) => t.toLowerCase() === clean.toLowerCase())
        ? existing
        : [...existing, clean];
      const managed = prev.managedLists?.gramSabhas;
      const nextManaged = managed
        ? managed.some((t) => t.toLowerCase() === clean.toLowerCase())
          ? managed
          : [...managed, clean]
        : undefined;
      return {
        ...prev,
        customGramSabhas: nextCustom,
        managedLists: nextManaged
          ? { ...(prev.managedLists ?? {}), gramSabhas: nextManaged }
          : prev.managedLists,
      };
    });
  };

  // Custom Villages
  const addCustomVillage = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setData((prev) => {
      const existing = prev.customVillages ?? [];
      const nextCustom = existing.some((t) => t.toLowerCase() === clean.toLowerCase())
        ? existing
        : [...existing, clean];
      const managed = prev.managedLists?.villages;
      const nextManaged = managed
        ? managed.some((t) => t.toLowerCase() === clean.toLowerCase())
          ? managed
          : [...managed, clean]
        : undefined;
      return {
        ...prev,
        customVillages: nextCustom,
        managedLists: nextManaged
          ? { ...(prev.managedLists ?? {}), villages: nextManaged }
          : prev.managedLists,
      };
    });
  };

  // Custom Wards per Village
  const addCustomVillageWard = (village: string, ward: string) => {
    const cleanV = village.trim();
    const cleanW = ward.trim();
    if (!cleanV || !cleanW) return;
    setData((prev) => {
      const map = { ...(prev.customVillageWards ?? {}) };
      const existing = map[cleanV] ?? [];
      if (!existing.some((w) => w.toLowerCase() === cleanW.toLowerCase())) {
        map[cleanV] = [...existing, cleanW];
      }
      const managedWards = prev.managedLists?.villageWards?.[cleanV];
      const nextManagedWards = managedWards
        ? managedWards.some((w) => w.toLowerCase() === cleanW.toLowerCase())
          ? managedWards
          : [...managedWards, cleanW]
        : undefined;
      return {
        ...prev,
        customVillageWards: map,
        managedLists: nextManagedWards
          ? {
              ...(prev.managedLists ?? {}),
              villageWards: {
                ...(prev.managedLists?.villageWards ?? {}),
                [cleanV]: nextManagedWards,
              },
            }
          : prev.managedLists,
      };
    });
  };

  // Custom Banks
  const addCustomBank = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setData((prev) => {
      const existing = prev.customBanks ?? [];
      const nextCustom = existing.some((t) => t.toLowerCase() === clean.toLowerCase())
        ? existing
        : [...existing, clean];
      const managed = prev.managedLists?.banks;
      const nextManaged = managed
        ? managed.some((t) => t.toLowerCase() === clean.toLowerCase())
          ? managed
          : [...managed, clean]
        : undefined;
      return {
        ...prev,
        customBanks: nextCustom,
        managedLists: nextManaged
          ? { ...(prev.managedLists ?? {}), banks: nextManaged }
          : prev.managedLists,
      };
    });
  };

  // Edit / Rename / Delete Dropdown Options
  const saveManagedList = (
    key: ManagedListKey,
    nextItems: string[],
    renames: Array<{ from: string; to: string }> = []
  ) => {
    setData((prev) => {
      const renameValue = (val?: string) => {
        if (!val) return val;
        let current = val;
        for (const r of renames) {
          if (current === r.from) current = r.to;
        }
        return current;
      };

      const projects = prev.projects.map((p) => {
        if (key === 'workTypes') return { ...p, workType: renameValue(p.workType) ?? p.workType };
        if (key === 'schemes') return { ...p, scheme: renameValue(p.scheme) ?? p.scheme };
        if (key === 'gramSabhas') return { ...p, gramSabha: renameValue(p.gramSabha) ?? p.gramSabha };
        if (key === 'villages') return { ...p, village: renameValue(p.village) };
        return p;
      });

      const workers = prev.workers.map((w) => {
        if (key === 'workerRoles') return { ...w, role: renameValue(w.role) ?? w.role };
        if (key === 'banks') return { ...w, bankName: renameValue(w.bankName) };
        if (key === 'villages') {
          const nextV = renameValue(w.village);
          return {
            ...w,
            village: nextV,
            villageOrWard:
              nextV && w.ward ? `${nextV} (${w.ward})` : nextV || w.ward || w.villageOrWard,
          };
        }
        return w;
      });

      const vendors = (prev.vendors ?? []).map((v) => {
        if (key === 'vendorTypes') return { ...v, vendorType: renameValue(v.vendorType) ?? v.vendorType };
        if (key === 'banks') return { ...v, bankName: renameValue(v.bankName) };
        if (key === 'villages') {
          const nextV = renameValue(v.village);
          return {
            ...v,
            village: nextV,
            villageOrWard:
              nextV && v.ward ? `${nextV} (${v.ward})` : nextV || v.ward || v.villageOrWard,
          };
        }
        return v;
      });

      const assignments =
        key === 'workerRoles'
          ? prev.assignments.map((a) => ({ ...a, role: renameValue(a.role) ?? a.role }))
          : prev.assignments;

      return {
        ...prev,
        projects,
        workers,
        vendors,
        assignments,
        managedLists: {
          ...(prev.managedLists ?? {}),
          [key]: nextItems,
        },
      };
    });
  };

  const saveVillageWardsList = (
    village: string,
    nextWards: string[],
    renames: Array<{ from: string; to: string }> = []
  ) => {
    const cleanV = village.trim();
    if (!cleanV) return;
    setData((prev) => {
      const renameWard = (val?: string) => {
        if (!val) return val;
        let current = val;
        for (const r of renames) {
          if (current === r.from) current = r.to;
        }
        return current;
      };

      const projects = prev.projects.map((p) =>
        p.village === cleanV ? { ...p, ward: renameWard(p.ward) ?? p.ward } : p
      );
      const workers = prev.workers.map((w) => {
        if (w.village !== cleanV) return w;
        const nextW = renameWard(w.ward);
        return {
          ...w,
          ward: nextW,
          villageOrWard: w.village && nextW ? `${w.village} (${nextW})` : w.villageOrWard,
        };
      });
      const vendors = (prev.vendors ?? []).map((v) => {
        if (v.village !== cleanV) return v;
        const nextW = renameWard(v.ward);
        return {
          ...v,
          ward: nextW,
          villageOrWard: v.village && nextW ? `${v.village} (${nextW})` : v.villageOrWard,
        };
      });

      return {
        ...prev,
        projects,
        workers,
        vendors,
        managedLists: {
          ...(prev.managedLists ?? {}),
          villageWards: {
            ...(prev.managedLists?.villageWards ?? {}),
            [cleanV]: nextWards,
          },
        },
      };
    });
  };

  // Work Plan (Year-wise VB-GRAM-G & SFC/XV/XVI Finance Commission)
  const importWorkPlanItems = (
    items: Array<Omit<WorkPlanItem, 'id' | 'createdAt'>>,
    mode: 'upsert' | 'replaceScope',
    program: WorkPlanProgram,
    planningYearScope?: string
  ): WorkPlanItem[] => {
    if (items.length === 0) return [];
    const now = new Date().toISOString();
    const created: WorkPlanItem[] = items.map((item) => ({
      ...item,
      id: generateId('wp'),
      createdAt: now,
    }));

    setData((prev) => {
      const existing = prev.workPlans ?? [];
      let baseList: WorkPlanItem[];

      if (mode === 'replaceScope') {
        const targetYears = new Set(
          planningYearScope
            ? [planningYearScope.trim().toLowerCase()]
            : created.map((c) => c.planningYear.trim().toLowerCase())
        );
        baseList = existing.filter(
          (w) =>
            !(
              w.program === program &&
              targetYears.has(w.planningYear.trim().toLowerCase())
            )
        );
      } else {
        const incomingKeys = new Set(
          created.map(
            (c) =>
              `${c.program}::${c.planningYear.trim().toLowerCase()}::${c.activityCode.trim().toLowerCase()}`
          )
        );
        baseList = existing.filter(
          (w) =>
            !incomingKeys.has(
              `${w.program}::${w.planningYear.trim().toLowerCase()}::${w.activityCode.trim().toLowerCase()}`
            )
        );
      }

      const mergeUnique = (arr: string[] | undefined, vals: string[]) => {
        const list = [...(arr ?? [])];
        const seen = new Set(list.map((v) => v.toLowerCase()));
        for (const val of vals) {
          const clean = val.trim();
          if (clean && !seen.has(clean.toLowerCase())) {
            seen.add(clean.toLowerCase());
            list.push(clean);
          }
        }
        return list;
      };

      const nextCustomWards = { ...(prev.customVillageWards ?? {}) };
      const nextManagedWards = prev.managedLists?.villageWards
        ? { ...prev.managedLists.villageWards }
        : undefined;

      for (const wp of created) {
        if (wp.village && wp.ward) {
          nextCustomWards[wp.village] = mergeUnique(nextCustomWards[wp.village], [wp.ward]);
          if (nextManagedWards && Array.isArray(nextManagedWards[wp.village])) {
            nextManagedWards[wp.village] = mergeUnique(nextManagedWards[wp.village], [wp.ward]);
          }
        }
      }

      const nextManaged = prev.managedLists
        ? {
            ...prev.managedLists,
            ...(Array.isArray(prev.managedLists.schemes)
              ? {
                  schemes: mergeUnique(
                    prev.managedLists.schemes,
                    created.map((c) => c.schemeName)
                  ),
                }
              : {}),
            ...(Array.isArray(prev.managedLists.gramSabhas)
              ? {
                  gramSabhas: mergeUnique(
                    prev.managedLists.gramSabhas,
                    created.map((c) => c.gramSabha)
                  ),
                }
              : {}),
            ...(Array.isArray(prev.managedLists.workTypes)
              ? {
                  workTypes: mergeUnique(
                    prev.managedLists.workTypes,
                    created.map((c) => c.sector)
                  ),
                }
              : {}),
            ...(Array.isArray(prev.managedLists.villages)
              ? {
                  villages: mergeUnique(
                    prev.managedLists.villages,
                    created.map((c) => c.village)
                  ),
                }
              : {}),
            ...(nextManagedWards ? { villageWards: nextManagedWards } : {}),
          }
        : undefined;

      return {
        ...prev,
        workPlans: [...created, ...baseList],
        customWorkTypes: mergeUnique(
          prev.customWorkTypes,
          created.map((c) => c.sector)
        ),
        customSchemes: mergeUnique(
          prev.customSchemes,
          created.map((c) => c.schemeName)
        ),
        customGramSabhas: mergeUnique(
          prev.customGramSabhas,
          created.map((c) => c.gramSabha)
        ),
        customVillages: mergeUnique(
          prev.customVillages,
          created.map((c) => c.village)
        ),
        customVillageWards: nextCustomWards,
        managedLists: nextManaged,
      };
    });

    return created;
  };

  const deleteWorkPlanItem = (id: string) => {
    setData((prev) => ({
      ...prev,
      workPlans: (prev.workPlans ?? []).filter((w) => w.id !== id),
    }));
  };

  const clearWorkPlanByFilter = (program: WorkPlanProgram, planningYear?: string) => {
    setData((prev) => ({
      ...prev,
      workPlans: (prev.workPlans ?? []).filter((w) => {
        if (w.program !== program) return true;
        if (planningYear && planningYear !== 'ALL') {
          return w.planningYear !== planningYear;
        }
        return false;
      }),
    }));
  };

  const updatePortalSetup = (next: PortalSetupSettings) => {
    const clean = normalizePortalSetup(next);
    setData((prev) => ({ ...prev, portalSetup: clean }));
  };

  // RBAC: Roles & Users
  const upsertRole = (role: AppRole) => {
    setData((prev) => {
      const normalized = normalizeRolesAndUsers(prev.roles, prev.users);
      const exists = normalized.roles.some((r) => r.id === role.id);
      const nextRoles = exists
        ? normalized.roles.map((r) => (r.id === role.id ? role : r))
        : [...normalized.roles, role];
      const finalRbac = normalizeRolesAndUsers(nextRoles, normalized.users);
      return { ...prev, roles: finalRbac.roles, users: finalRbac.users };
    });
  };

  const deleteRole = (roleId: string) => {
    if (roleId === SUPER_ADMIN_ROLE_ID) return;
    setData((prev) => {
      const normalized = normalizeRolesAndUsers(prev.roles, prev.users);
      const nextRoles = normalized.roles.filter((r) => r.id !== roleId);
      const fallbackRoleId = nextRoles[0]?.id ?? SUPER_ADMIN_ROLE_ID;
      const nextUsers = normalized.users.map((u) =>
        u.roleId === roleId ? { ...u, roleId: fallbackRoleId } : u
      );
      const finalRbac = normalizeRolesAndUsers(nextRoles, nextUsers);
      return { ...prev, roles: finalRbac.roles, users: finalRbac.users };
    });
  };

  const upsertUser = (user: AppUser) => {
    setData((prev) => {
      const normalized = normalizeRolesAndUsers(prev.roles, prev.users);
      const exists = normalized.users.some((u) => u.id === user.id);
      const nextUsers = exists
        ? normalized.users.map((u) => (u.id === user.id ? user : u))
        : [...normalized.users, user];
      const finalRbac = normalizeRolesAndUsers(normalized.roles, nextUsers);
      return { ...prev, roles: finalRbac.roles, users: finalRbac.users };
    });
  };

  const deleteUser = (userId: string) => {
    if (userId === SUPER_ADMIN_USER_ID) return;
    setData((prev) => {
      const normalized = normalizeRolesAndUsers(prev.roles, prev.users);
      const nextUsers = normalized.users.filter((u) => u.id !== userId);
      const finalRbac = normalizeRolesAndUsers(normalized.roles, nextUsers);
      return { ...prev, roles: finalRbac.roles, users: finalRbac.users };
    });
  };

  // Assets Register CRUD
  const addAsset = (input: Omit<GramAsset, 'id' | 'createdAt'>): GramAsset => {
    const created: GramAsset = {
      ...input,
      id: generateId('ast'),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      assets: [created, ...(prev.assets ?? [])],
    }));
    return created;
  };

  const updateAsset = (id: string, patch: Partial<GramAsset>) => {
    setData((prev) => ({
      ...prev,
      assets: (prev.assets ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const deleteAsset = (id: string) => {
    setData((prev) => ({
      ...prev,
      assets: (prev.assets ?? []).filter((a) => a.id !== id),
    }));
  };

  // Backup / Reset
  const importData = (incoming: DigiGramData) => {
    replaceAndForceCloud(normalizeData(incoming));
  };

  const resetToDemo = () => {
    replaceAndForceCloud(
      normalizeData({
        ...SEED_DATA,
        portalSetup: data.portalSetup,
        roles: data.roles,
        users: data.users,
      })
    );
  };

  const clearAllData = () => {
    replaceAndForceCloud(
      normalizeData({
        projects: [],
        workPlans: [],
        assets: [],
        workers: [],
        vendors: [],
        assignments: [],
        attendance: [],
        workerPayments: [],
        expenses: [],
        dailyLogs: [],
        customWorkTypes: [],
        customSchemes: [],
        customGramSabhas: [],
        customVillages: [],
        customVillageWards: {},
        customBanks: [],
        managedLists: undefined,
        portalSetup: data.portalSetup,
        roles: data.roles,
        users: data.users,
      })
    );
  };

  return {
    data,
    syncInfo,
    syncNow,
    resolveConflictUseCloud,
    resolveConflictPushLocal,
    addProject,
    addProjectsBulk,
    updateProject,
    deleteProject,
    addWorker,
    importVbWorkersBulk,
    updateVbGramWageRates,
    updateWorker,
    deleteWorker,
    addVendor,
    updateVendor,
    deleteVendor,
    assignWorkerToProject,
    updateProjectAssignment,
    unassignWorkerFromProject,
    markAttendance,
    removeAttendance,
    addWorkerPayment,
    deleteWorkerPayment,
    addExpense,
    updateExpense,
    deleteExpense,
    addDailyLog,
    deleteDailyLog,
    addCustomWorkType,
    addCustomScheme,
    addCustomGramSabha,
    addCustomVillage,
    addCustomVillageWard,
    addCustomBank,
    saveManagedList,
    saveVillageWardsList,
    importWorkPlanItems,
    deleteWorkPlanItem,
    clearWorkPlanByFilter,
    updatePortalSetup,
    upsertRole,
    deleteRole,
    upsertUser,
    deleteUser,
    addAsset,
    updateAsset,
    deleteAsset,
    importData,
    resetToDemo,
    clearAllData,
  };
}
