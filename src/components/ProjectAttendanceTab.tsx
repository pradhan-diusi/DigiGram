import React, { useMemo, useState } from 'react';
import { Calendar, CheckCheck, IndianRupee, LayoutGrid, Table2, UserPlus } from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  DigiGramData,
  NmmsAttendanceStatus,
  Project,
  ProjectAssignment,
  VbGramWageRates,
  Worker,
} from '../types';
import { formatDateIN, formatINR, getTodayISO } from '../utils/format';
import { sanitizeIntegerInput } from '../utils/validation';
import { getVbGramWageRates, getVbGramWorkerWage, isVbGramProject } from '../utils/workers';
import { VbWageRatesModal } from './VbWageRatesModal';
import { Badge, Modal } from './ui/Primitives';

interface ProjectAttendanceTabProps {
  project: Project;
  data: DigiGramData;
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
  onRemoveAttendance: (id: string) => void;
  onGoToTeam: () => void;
  onUpdateVbGramWageRates?: (
    rates: VbGramWageRates,
    options?: { syncExistingAttendance?: boolean }
  ) => void;
}

export const ProjectAttendanceTab: React.FC<ProjectAttendanceTabProps> = ({
  project,
  data,
  onMarkAttendance,
  onRemoveAttendance,
  onGoToTeam,
  onUpdateVbGramWageRates,
}) => {
  const isVbProject = useMemo(
    () => isVbGramProject(project, data.workPlans ?? []),
    [project, data.workPlans]
  );
  const vbRates = useMemo(() => getVbGramWageRates(data), [data]);

  const [haziriDate, setHaziriDate] = useState(getTodayISO());
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [wageModalOpen, setWageModalOpen] = useState(false);

  const [otModalTarget, setOtModalTarget] = useState<{
    worker: Worker;
    assignment: ProjectAssignment;
    existing?: AttendanceRecord;
  } | null>(null);
  const [otWage, setOtWage] = useState(450);
  const [otBonus, setOtBonus] = useState(150);
  const [otNote, setOtNote] = useState('');

  const workerMap = useMemo(() => new Map(data.workers.map((w) => [w.id, w])), [data.workers]);

  const assignedMembers = useMemo(
    () =>
      data.assignments
        .filter((a) => a.projectId === project.id)
        .map((assignment) => {
          const worker = workerMap.get(assignment.workerId);
          return worker ? { assignment, worker } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [data.assignments, project.id, workerMap]
  );

  const getEffectiveWage = (worker: Worker, assignment: ProjectAssignment): number => {
    if (isVbProject) {
      const rateFromMaster = getVbGramWorkerWage(data, worker.vbWorkerType ?? assignment.role);
      return rateFromMaster > 0 ? rateFromMaster : assignment.dailyWage;
    }
    return assignment.dailyWage;
  };

  const dayAttendanceMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const a of data.attendance) {
      if (a.projectId === project.id && a.date === haziriDate) {
        map.set(a.workerId, a);
      }
    }
    return map;
  }, [data.attendance, project.id, haziriDate]);

  const daySummary = useMemo(() => {
    let present = 0;
    let half = 0;
    let absent = 0;
    let nmmsMarked = 0;
    let nmmsNotMarked = 0;
    let totalWage = 0;
    dayAttendanceMap.forEach((rec) => {
      if (rec.status === 'Present' || rec.status === 'Full' || rec.status === 'Overtime') {
        present += 1;
      } else if (rec.status === 'Half') {
        half += 1;
      } else if (rec.status === 'Absent') {
        absent += 1;
      }
      if (rec.nmmsStatus === 'Marked') nmmsMarked += 1;
      else nmmsNotMarked += 1;
      totalWage += rec.computedWage;
    });
    return { present, half, absent, nmmsMarked, nmmsNotMarked, totalWage };
  }, [dayAttendanceMap]);

  const handleQuickMark = (
    worker: Worker,
    assignment: ProjectAssignment,
    status: AttendanceStatus
  ) => {
    const existing = dayAttendanceMap.get(worker.id);
    const rate = getEffectiveWage(worker, assignment);
    onMarkAttendance({
      projectId: project.id,
      workerId: worker.id,
      date: haziriDate,
      status,
      dailyWageApplied: isVbProject ? rate : (existing?.dailyWageApplied ?? rate),
      overtimeBonus: status === 'Overtime' ? existing?.overtimeBonus || 150 : 0,
      taskNote: existing?.taskNote ?? '',
      nmmsStatus: isVbProject ? (existing?.nmmsStatus ?? 'Not Marked') : existing?.nmmsStatus,
      nmmsMarkedDate: existing?.nmmsMarkedDate,
    });
  };

  const handleNmmsStatusChange = (
    worker: Worker,
    assignment: ProjectAssignment,
    nextNmmsStatus: NmmsAttendanceStatus
  ) => {
    const existing = dayAttendanceMap.get(worker.id);
    const rate = getEffectiveWage(worker, assignment);
    onMarkAttendance({
      projectId: project.id,
      workerId: worker.id,
      date: haziriDate,
      status: existing?.status ?? 'Present',
      dailyWageApplied: rate,
      overtimeBonus: existing?.overtimeBonus ?? 0,
      taskNote: existing?.taskNote ?? '',
      nmmsStatus: nextNmmsStatus,
      nmmsMarkedDate:
        nextNmmsStatus === 'Marked' ? existing?.nmmsMarkedDate || haziriDate : '',
    });
  };

  const handleNmmsDateChange = (
    worker: Worker,
    assignment: ProjectAssignment,
    nextDate: string
  ) => {
    const existing = dayAttendanceMap.get(worker.id);
    const rate = getEffectiveWage(worker, assignment);
    onMarkAttendance({
      projectId: project.id,
      workerId: worker.id,
      date: haziriDate,
      status: existing?.status ?? 'Present',
      dailyWageApplied: rate,
      overtimeBonus: existing?.overtimeBonus ?? 0,
      taskNote: existing?.taskNote ?? '',
      nmmsStatus: 'Marked',
      nmmsMarkedDate: nextDate,
    });
  };

  const openOtDialog = (worker: Worker, assignment: ProjectAssignment) => {
    const existing = dayAttendanceMap.get(worker.id);
    setOtModalTarget({ worker, assignment, existing });
    setOtWage(existing?.dailyWageApplied ?? assignment.dailyWage);
    setOtBonus(existing?.overtimeBonus ?? 150);
    setOtNote(existing?.taskNote ?? '');
  };

  const handleSaveOt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otModalTarget) return;
    onMarkAttendance({
      projectId: project.id,
      workerId: otModalTarget.worker.id,
      date: haziriDate,
      status: otBonus > 0 ? 'Overtime' : 'Full',
      dailyWageApplied: otWage,
      overtimeBonus: otBonus,
      taskNote: otNote,
    });
    setOtModalTarget(null);
  };

  const isVbPresent = (rec?: AttendanceRecord) =>
    Boolean(rec && (rec.status === 'Present' || rec.status === 'Full' || rec.status === 'Overtime'));

  const vbRatesUnset = vbRates.skilledWage === 0 && vbRates.unskilledWage === 0;

  return (
    <div className="space-y-4">
      {/* Date & Summary Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isVbProject ? 'VB-GRAM-G Attendance & NMMS Register' : 'Daily Haziri Register'} (
              {assignedMembers.length} Assigned Workers)
            </h3>
            <p className="text-xs text-slate-500">
              {isVbProject
                ? `Mark Present / Absent and NMMS Attendance Status (with NMMS marked date) for ${project.code}`
                : `Mark Full, Half, Absent or Overtime for workers assigned to ${project.code}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="hidden md:inline-flex rounded-xl bg-slate-200/70 p-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === 'table' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" /> Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === 'cards' ? 'bg-white text-orange-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Cards
              </button>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="date"
                value={haziriDate}
                onChange={(e) => setHaziriDate(e.target.value)}
                className="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              />
              <button
                type="button"
                onClick={() => setHaziriDate(getTodayISO())}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 shrink-0"
              >
                Today
              </button>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              {assignedMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    for (const { assignment, worker } of assignedMembers) {
                      const existing = dayAttendanceMap.get(worker.id);
                      if (!existing) {
                        onMarkAttendance({
                          projectId: project.id,
                          workerId: worker.id,
                          date: haziriDate,
                          status: isVbProject ? 'Present' : 'Full',
                          dailyWageApplied: getEffectiveWage(worker, assignment),
                          overtimeBonus: 0,
                          taskNote: '',
                          ...(isVbProject ? { nmmsStatus: 'Not Marked' as const } : {}),
                        });
                      }
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  title={
                    isVbProject
                      ? 'Mark all unmarked workers as Present'
                      : 'Mark all unmarked workers as Full Day'
                  }
                >
                  <CheckCheck className="w-3.5 h-3.5" />{' '}
                  {isVbProject ? 'Mark All Present' : 'Mark All Full'}
                </button>
              )}
              <button
                type="button"
                onClick={onGoToTeam}
                className="inline-flex items-center justify-center gap-1 px-3 py-2.5 sm:py-2 rounded-xl bg-orange-50 text-orange-700 hover:bg-orange-100 text-xs font-bold"
              >
                <UserPlus className="w-3.5 h-3.5" /> Manage Team
              </button>
            </div>
          </div>
        </div>

        {/* VB-GRAM-G Skilled / Unskilled Labour Wage Rate Bar */}
        {isVbProject && (
          <div
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl px-3 py-2.5 border text-xs ${
              vbRatesUnset
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-orange-50/70 border-orange-200 text-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-bold inline-flex items-center gap-1 text-orange-800">
                <IndianRupee className="w-3.5 h-3.5" />
                VB-GRAM-G Labour Wage Rates:
              </span>
              <span>
                Skilled:{' '}
                <strong className="text-slate-900">{formatINR(vbRates.skilledWage)}/day</strong>
              </span>
              <span>
                Unskilled:{' '}
                <strong className="text-slate-900">{formatINR(vbRates.unskilledWage)}/day</strong>
              </span>
              {vbRatesUnset && (
                <span className="text-[11px] font-semibold text-amber-800">
                  (Set Skilled &amp; Unskilled rates to auto-calculate daily wages)
                </span>
              )}
            </div>
            {onUpdateVbGramWageRates && (
              <button
                type="button"
                onClick={() => setWageModalOpen(true)}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs shrink-0"
              >
                {vbRatesUnset ? 'Set Wage Rates' : 'Edit Wage Rates'}
              </button>
            )}
          </div>
        )}

        {isVbProject ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
            <div className="bg-emerald-50 rounded-xl px-3 py-2">
              <span className="text-[11px] text-emerald-700 font-medium block">Present</span>
              <span className="text-sm sm:text-base font-bold text-emerald-900">
                {daySummary.present} Workers
              </span>
            </div>
            <div className="bg-rose-50 rounded-xl px-3 py-2">
              <span className="text-[11px] text-rose-700 font-medium block">Absent</span>
              <span className="text-sm sm:text-base font-bold text-rose-900">
                {daySummary.absent} Workers
              </span>
            </div>
            <div className="bg-indigo-50 rounded-xl px-3 py-2">
              <span className="text-[11px] text-indigo-700 font-medium block">
                NMMS Attendance Status
              </span>
              <span className="text-xs sm:text-sm font-bold text-indigo-900">
                {daySummary.nmmsMarked} Marked • {daySummary.nmmsNotMarked} Not Marked
              </span>
            </div>
            <div className="bg-slate-900 text-white rounded-xl px-3 py-2">
              <span className="text-[11px] text-slate-300 font-medium block">
                {formatDateIN(haziriDate)} Cost
              </span>
              <span className="text-sm sm:text-base font-bold">
                {formatINR(daySummary.totalWage)}
              </span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
            <div className="bg-emerald-50 rounded-xl px-3 py-2">
              <span className="text-[11px] text-emerald-700 font-medium block">Full / OT</span>
              <span className="text-sm sm:text-base font-bold text-emerald-900">
                {daySummary.present} Workers
              </span>
            </div>
            <div className="bg-amber-50 rounded-xl px-3 py-2">
              <span className="text-[11px] text-amber-700 font-medium block">Half Day</span>
              <span className="text-sm sm:text-base font-bold text-amber-900">
                {daySummary.half} Workers
              </span>
            </div>
            <div className="bg-slate-900 text-white rounded-xl px-3 py-2">
              <span className="text-[11px] text-slate-300 font-medium block">
                {formatDateIN(haziriDate)} Cost
              </span>
              <span className="text-sm sm:text-base font-bold">
                {formatINR(daySummary.totalWage)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Attendance Table or Cards */}
      {assignedMembers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No workers assigned to this project yet.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            First assign workers from the Master Database in the &quot;Workers (Team)&quot; tab.
          </p>
          <button
            type="button"
            onClick={onGoToTeam}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold"
          >
            <UserPlus className="w-4 h-4" /> Go to Team &amp; Assign Workers
          </button>
        </div>
      ) : (
        <>
          {viewMode === 'table' && (
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-orange-50/70 border-b border-orange-100 text-slate-700">
                      <th className="py-3 px-3 font-bold">#</th>
                      <th className="py-3 px-3 font-bold">Worker Name</th>
                      <th className="py-3 px-3 font-bold">
                        {isVbProject ? 'Category' : 'Role'}
                      </th>
                      <th className="py-3 px-3 font-bold text-right">Rate/Day</th>
                      <th className="py-3 px-3 font-bold text-center">
                        {isVbProject
                          ? `Attendance (${formatDateIN(haziriDate)})`
                          : `Mark Attendance (${formatDateIN(haziriDate)})`}
                      </th>
                      {isVbProject && (
                        <th className="py-3 px-3 font-bold">NMMS Attendance Status</th>
                      )}
                      <th className="py-3 px-3 font-bold">Work Note</th>
                      <th className="py-3 px-3 font-bold text-right">Day Pay</th>
                      <th className="py-3 px-3 font-bold text-right">Clear</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assignedMembers.map(({ assignment, worker }, idx) => {
                      const rec = dayAttendanceMap.get(worker.id);
                      const effectiveRate = getEffectiveWage(worker, assignment);
                      const nmmsStatus: NmmsAttendanceStatus =
                        rec?.nmmsStatus === 'Marked' ? 'Marked' : 'Not Marked';
                      const categoryLabel = isVbProject
                        ? (worker.vbWorkerType ?? assignment.role)
                        : assignment.role;
                      return (
                        <tr
                          key={assignment.id}
                          className={`transition-colors ${
                            rec
                              ? rec.status === 'Absent'
                                ? 'bg-rose-50/30'
                                : 'bg-emerald-50/20'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-2.5 px-3 text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{worker.name}</div>
                            {isVbProject && worker.jobCardNumber && (
                              <div className="text-[11px] font-mono text-slate-500">
                                {worker.jobCardNumber}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <Badge tone={categoryLabel === 'Skilled' ? 'indigo' : 'sky'}>
                              {categoryLabel}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                            {formatINR(effectiveRate)}
                          </td>
                          <td className="py-2 px-3">
                            {isVbProject ? (
                              <div className="flex items-center justify-center gap-1.5 min-w-[165px]">
                                <button
                                  type="button"
                                  onClick={() => handleQuickMark(worker, assignment, 'Present')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                    isVbPresent(rec)
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                                  }`}
                                >
                                  Present
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickMark(worker, assignment, 'Absent')}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                    rec?.status === 'Absent'
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                                  }`}
                                >
                                  Absent
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1 min-w-[260px]">
                                <button
                                  type="button"
                                  onClick={() => handleQuickMark(worker, assignment, 'Full')}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                    rec?.status === 'Full'
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                                  }`}
                                >
                                  Full
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickMark(worker, assignment, 'Half')}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                    rec?.status === 'Half'
                                      ? 'bg-amber-500 text-white border-amber-500'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                                  }`}
                                >
                                  Half
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleQuickMark(worker, assignment, 'Absent')}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                    rec?.status === 'Absent'
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                                  }`}
                                >
                                  Absent
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openOtDialog(worker, assignment)}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                    rec?.status === 'Overtime'
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                                  }`}
                                >
                                  OT
                                </button>
                              </div>
                            )}
                          </td>

                          {isVbProject && (
                            <td className="py-2 px-3 min-w-[235px]">
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleNmmsStatusChange(worker, assignment, 'Marked')
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                      rec && nmmsStatus === 'Marked'
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                                    }`}
                                  >
                                    Marked
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleNmmsStatusChange(worker, assignment, 'Not Marked')
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                      rec && nmmsStatus === 'Not Marked'
                                        ? 'bg-amber-500 text-white border-amber-500'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                                    }`}
                                  >
                                    Not Marked
                                  </button>
                                </div>
                                {rec && nmmsStatus === 'Marked' && (
                                  <div className="flex items-center gap-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                    <input
                                      type="date"
                                      value={rec.nmmsMarkedDate || haziriDate}
                                      onChange={(e) =>
                                        handleNmmsDateChange(worker, assignment, e.target.value)
                                      }
                                      title="NMMS App Attendance Marked Date"
                                      className="px-2 py-1 rounded-lg border border-indigo-300 text-xs bg-white font-semibold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                                    />
                                  </div>
                                )}
                              </div>
                            </td>
                          )}

                          <td className="py-2 px-3 min-w-[140px]">
                            <input
                              type="text"
                              value={rec?.taskNote ?? ''}
                              placeholder={rec ? 'Add note...' : 'Mark status first'}
                              disabled={!rec}
                              onChange={(e) => {
                                if (!rec) return;
                                onMarkAttendance({
                                  projectId: project.id,
                                  workerId: worker.id,
                                  date: haziriDate,
                                  status: rec.status,
                                  dailyWageApplied: isVbProject ? effectiveRate : rec.dailyWageApplied,
                                  overtimeBonus: rec.overtimeBonus,
                                  taskNote: e.target.value,
                                  nmmsStatus: rec.nmmsStatus,
                                  nmmsMarkedDate: rec.nmmsMarkedDate,
                                });
                              }}
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs bg-white disabled:bg-slate-50 disabled:text-slate-400"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                            {rec ? (
                              <span
                                className={
                                  rec.status === 'Absent' ? 'text-rose-600' : 'text-emerald-700'
                                }
                              >
                                {formatINR(rec.computedWage)}
                              </span>
                            ) : (
                              <span className="text-slate-400 font-normal text-xs">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {rec && (
                              <button
                                type="button"
                                onClick={() => onRemoveAttendance(rec.id)}
                                className="text-[11px] font-semibold text-slate-400 hover:text-rose-600"
                              >
                                Clear
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Mobile & Cards View */}
          <div
            className={
              viewMode === 'table'
                ? 'grid grid-cols-1 gap-3 md:hidden'
                : 'grid grid-cols-1 md:grid-cols-2 gap-3'
            }
          >
            {assignedMembers.map(({ assignment, worker }) => {
              const rec = dayAttendanceMap.get(worker.id);
              const effectiveRate = getEffectiveWage(worker, assignment);
              const nmmsStatus: NmmsAttendanceStatus =
                rec?.nmmsStatus === 'Marked' ? 'Marked' : 'Not Marked';
              const categoryLabel = isVbProject
                ? (worker.vbWorkerType ?? assignment.role)
                : assignment.role;
              return (
                <div
                  key={assignment.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs transition-all space-y-3 ${
                    rec
                      ? rec.status === 'Absent'
                        ? 'border-rose-200 bg-rose-50/20'
                        : 'border-emerald-300 bg-emerald-50/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                          {worker.name}
                        </h4>
                        <Badge tone={categoryLabel === 'Skilled' ? 'indigo' : 'sky'}>
                          {categoryLabel}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {isVbProject && worker.jobCardNumber && (
                          <>
                            <span className="font-mono text-slate-700 font-semibold">
                              {worker.jobCardNumber}
                            </span>
                            {' • '}
                          </>
                        )}
                        Rate: <b className="text-slate-800">{formatINR(effectiveRate)}/day</b>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {rec ? (
                        <div>
                          <span
                            className={`text-sm font-bold ${
                              rec.status === 'Absent' ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {formatINR(rec.computedWage)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveAttendance(rec.id)}
                            className="block ml-auto text-[11px] text-slate-400 hover:text-rose-600 mt-0.5"
                          >
                            Clear
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-medium">Not Marked</span>
                      )}
                    </div>
                  </div>

                  {isVbProject ? (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickMark(worker, assignment, 'Present')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                            isVbPresent(rec)
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                          }`}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickMark(worker, assignment, 'Absent')}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                            rec?.status === 'Absent'
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                          }`}
                        >
                          Absent
                        </button>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-bold text-slate-700">
                            NMMS Attendance Status
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleNmmsStatusChange(worker, assignment, 'Marked')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                rec && nmmsStatus === 'Marked'
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                              }`}
                            >
                              Marked
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleNmmsStatusChange(worker, assignment, 'Not Marked')
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                rec && nmmsStatus === 'Not Marked'
                                  ? 'bg-amber-500 text-white border-amber-500'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                              }`}
                            >
                              Not Marked
                            </button>
                          </div>
                        </div>

                        {rec && nmmsStatus === 'Marked' && (
                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
                            <label className="text-[11px] font-semibold text-indigo-800 inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              NMMS Marked Date:
                            </label>
                            <input
                              type="date"
                              value={rec.nmmsMarkedDate || haziriDate}
                              onChange={(e) =>
                                handleNmmsDateChange(worker, assignment, e.target.value)
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-indigo-300 text-xs bg-white font-semibold text-slate-800"
                            />
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleQuickMark(worker, assignment, 'Full')}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                          rec?.status === 'Full'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                        }`}
                      >
                        Full
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickMark(worker, assignment, 'Half')}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                          rec?.status === 'Half'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
                        }`}
                      >
                        Half
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickMark(worker, assignment, 'Absent')}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                          rec?.status === 'Absent'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
                        }`}
                      >
                        Absent
                      </button>
                      <button
                        type="button"
                        onClick={() => openOtDialog(worker, assignment)}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                          rec?.status === 'Overtime'
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'
                        }`}
                      >
                        OT / Edit
                      </button>
                    </div>
                  )}

                  {rec && (
                    <input
                      type="text"
                      value={rec.taskNote ?? ''}
                      placeholder="Add work note (optional)..."
                      onChange={(e) => {
                        onMarkAttendance({
                          projectId: project.id,
                          workerId: worker.id,
                          date: haziriDate,
                          status: rec.status,
                          dailyWageApplied: isVbProject ? effectiveRate : rec.dailyWageApplied,
                          overtimeBonus: rec.overtimeBonus,
                          taskNote: e.target.value,
                          nmmsStatus: rec.nmmsStatus,
                          nmmsMarkedDate: rec.nmmsMarkedDate,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-orange-500 outline-none"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* OT / Custom Wage Modal (Regular Projects) */}
      <Modal
        open={Boolean(otModalTarget)}
        onClose={() => setOtModalTarget(null)}
        title={otModalTarget ? `Attendance Details — ${otModalTarget.worker.name}` : ''}
        subtitle={`${formatDateIN(haziriDate)} • Customize wage, overtime bonus or task note`}
      >
        {otModalTarget && (
          <form onSubmit={handleSaveOt} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Day Wage Rate (₹)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otWage || ''}
                  onChange={(e) => {
                    const clean = sanitizeIntegerInput(e.target.value);
                    setOtWage(clean === '' ? 0 : Number(clean));
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Overtime Bonus (₹)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otBonus || ''}
                  onChange={(e) => {
                    const clean = sanitizeIntegerInput(e.target.value);
                    setOtBonus(clean === '' ? 0 : Number(clean));
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Task Note</label>
              <input
                type="text"
                value={otNote}
                onChange={(e) => setOtNote(e.target.value)}
                placeholder="e.g., Concrete pouring late evening"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex justify-between items-center text-sm">
              <span className="font-medium text-emerald-900">Computed Day Pay</span>
              <span className="font-bold text-emerald-800 text-base">
                {formatINR(otWage + otBonus)}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOtModalTarget(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                Save Haziri
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* VB-GRAM-G Wage Rates Modal */}
      {onUpdateVbGramWageRates && (
        <VbWageRatesModal
          open={wageModalOpen}
          onClose={() => setWageModalOpen(false)}
          currentRates={vbRates}
          onSave={onUpdateVbGramWageRates}
        />
      )}
    </div>
  );
};
