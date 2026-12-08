import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, IndianRupee, Receipt, Users, Wallet } from 'lucide-react';
import type { DigiGramData, Expense, PaymentMode, PaymentStatus, WorkerPayment } from '../types';
import { computeWorkerLedger } from '../utils/calculations';
import { formatDateIN, formatINR, getTodayISO } from '../utils/format';
import { sanitizeIntegerInput } from '../utils/validation';
import { Badge, Modal, StatCard } from './ui/Primitives';

interface PaymentsViewProps {
  data: DigiGramData;
  selectedProjectId: string | 'ALL';
  onUpdateExpense: (id: string, patch: Partial<Expense>) => void;
  onAddWorkerPayment: (p: Omit<WorkerPayment, 'id'>) => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  data,
  selectedProjectId,
  onUpdateExpense,
  onAddWorkerPayment,
}) => {
  const [filter, setFilter] = useState<'dues' | 'paid'>('dues');

  // Expense settlement modal
  const [settlingExp, setSettlingExp] = useState<Expense | null>(null);
  const [expPayAmount, setExpPayAmount] = useState(0);
  const [expPayMode, setExpPayMode] = useState<PaymentMode>('UPI');
  const [expPayDate, setExpPayDate] = useState(getTodayISO());

  // Worker settlement modal
  const [settlingWorker, setSettlingWorker] = useState<{
    workerId: string;
    workerName: string;
    projectId: string;
    due: number;
  } | null>(null);
  const [wrkPayAmount, setWrkPayAmount] = useState(0);
  const [wrkPayMode, setWrkPayMode] = useState<Exclude<PaymentMode, 'Credit / Udhar'>>('Cash');
  const [wrkPayDate, setWrkPayDate] = useState(getTodayISO());
  const [wrkPayRef, setWrkPayRef] = useState('');

  const projectMap = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  const scopedExpenses = useMemo(
    () =>
      data.expenses.filter(
        (e) => selectedProjectId === 'ALL' || e.projectId === selectedProjectId
      ),
    [data.expenses, selectedProjectId]
  );

  const dueExpenses = useMemo(
    () =>
      scopedExpenses
        .filter((e) => e.totalAmount - e.paidAmount > 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [scopedExpenses]
  );

  const paidExpenses = useMemo(
    () =>
      scopedExpenses
        .filter((e) => e.totalAmount - e.paidAmount <= 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [scopedExpenses]
  );

  const workerLedgers = useMemo(
    () =>
      data.workers.map((w) =>
        computeWorkerLedger(w, selectedProjectId, data.attendance, data.workerPayments)
      ),
    [data.workers, selectedProjectId, data.attendance, data.workerPayments]
  );

  const dueWorkers = workerLedgers.filter((l) => l.balanceDue > 0);

  const stats = useMemo(() => {
    const vendorPending = dueExpenses.reduce(
      (sum, e) => sum + Math.max(0, e.totalAmount - e.paidAmount),
      0
    );
    const workerPending = dueWorkers.reduce((sum, l) => sum + l.balanceDue, 0);
    const vendorPaid = scopedExpenses.reduce((sum, e) => sum + e.paidAmount, 0);
    const workerPaid = data.workerPayments
      .filter((p) => selectedProjectId === 'ALL' || p.projectId === selectedProjectId)
      .reduce((sum, p) => sum + p.amount, 0);
    return {
      vendorPending,
      workerPending,
      totalPending: vendorPending + workerPending,
      totalPaid: vendorPaid + workerPaid,
    };
  }, [dueExpenses, dueWorkers, scopedExpenses, data.workerPayments, selectedProjectId]);

  const openSettleExpense = (exp: Expense) => {
    setSettlingExp(exp);
    setExpPayAmount(Math.max(0, exp.totalAmount - exp.paidAmount));
    setExpPayMode('UPI');
    setExpPayDate(getTodayISO());
  };

  const handleSettleExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingExp) return;
    const nextPaid = Math.min(settlingExp.totalAmount, settlingExp.paidAmount + Math.max(0, expPayAmount));
    const nextStatus: PaymentStatus =
      nextPaid >= settlingExp.totalAmount ? 'Paid' : nextPaid > 0 ? 'Partial' : 'Pending';
    onUpdateExpense(settlingExp.id, {
      paidAmount: nextPaid,
      paymentStatus: nextStatus,
      paymentMode: expPayMode,
      paidDate: expPayDate,
    });
    setSettlingExp(null);
  };

  const openSettleWorker = (workerId: string, workerName: string, due: number) => {
    const pid =
      selectedProjectId !== 'ALL'
        ? selectedProjectId
        : data.workers.find((w) => w.id === workerId)?.assignedProjectIds[0] ??
          data.projects[0]?.id ??
          '';
    setSettlingWorker({ workerId, workerName, projectId: pid, due });
    setWrkPayAmount(due);
    setWrkPayMode('Cash');
    setWrkPayDate(getTodayISO());
    setWrkPayRef('');
  };

  const handleSettleWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settlingWorker || !settlingWorker.projectId || wrkPayAmount <= 0) return;
    onAddWorkerPayment({
      projectId: settlingWorker.projectId,
      workerId: settlingWorker.workerId,
      date: wrkPayDate,
      amount: wrkPayAmount,
      paymentType: wrkPayAmount >= settlingWorker.due ? 'Final Settlement' : 'Wage Payout',
      mode: wrkPayMode,
      referenceNo: wrkPayRef,
      notes: 'Settled from Payments & Dues',
    });
    setSettlingWorker(null);
  };

  const recentWorkerPayments = useMemo(() => {
    const workerMap = new Map(data.workers.map((w) => [w.id, w]));
    return data.workerPayments
      .filter((p) => selectedProjectId === 'ALL' || p.projectId === selectedProjectId)
      .map((p) => ({ ...p, workerName: workerMap.get(p.workerId)?.name ?? 'Worker' }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.workerPayments, data.workers, selectedProjectId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Payment Status & Pending Dues (Baaki Khata)
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Update bill payment status (Paid / Partial / Pending) & clear worker wage balances
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 self-start">
          <button
            type="button"
            onClick={() => setFilter('dues')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'dues' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Pending / Partial Dues ({dueExpenses.length + dueWorkers.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('paid')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === 'paid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Paid History
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Total Pending Dues"
          value={formatINR(stats.totalPending)}
          sub="Vendors + Workers"
          icon={<Clock className="w-5 h-5" />}
          tone={stats.totalPending > 0 ? 'rose' : 'emerald'}
        />
        <StatCard
          label="Vendor / Transport Bills Due"
          value={formatINR(stats.vendorPending)}
          sub={`${dueExpenses.length} unpaid/partial bill(s)`}
          icon={<Receipt className="w-5 h-5" />}
          tone="amber"
        />
        <StatCard
          label="Worker Wages Due"
          value={formatINR(stats.workerPending)}
          sub={`${dueWorkers.length} worker(s) pending`}
          icon={<Users className="w-5 h-5" />}
          tone="amber"
        />
        <StatCard
          label="Total Paid Out"
          value={formatINR(stats.totalPaid)}
          sub="Verified payouts"
          icon={<CheckCircle2 className="w-5 h-5" />}
          tone="emerald"
        />
      </div>

      {filter === 'dues' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Vendor / Expense Dues */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Pending Vendor & Transport Bills
              </h3>
              <Badge tone="amber">{dueExpenses.length} Bills</Badge>
            </div>

            {dueExpenses.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                All material, dhulai & transport bills are paid!
              </p>
            ) : (
              <div className="space-y-2.5">
                {dueExpenses.map((exp) => {
                  const due = Math.max(0, exp.totalAmount - exp.paidAmount);
                  const proj = projectMap.get(exp.projectId);
                  return (
                    <div
                      key={exp.id}
                      className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge tone={exp.paymentStatus === 'Partial' ? 'amber' : 'rose'}>
                            {exp.paymentStatus}
                          </Badge>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {formatDateIN(exp.date)}
                          </span>
                          {proj && (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              {proj.code}
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-slate-900 text-sm mt-1 truncate">
                          {exp.description}
                        </p>
                        <p className="text-xs text-slate-500">
                          {exp.vendorName || 'Vendor'} • Total {formatINR(exp.totalAmount)} (Paid{' '}
                          {formatINR(exp.paidAmount)})
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-rose-600">{formatINR(due)}</p>
                        <button
                          type="button"
                          onClick={() => openSettleExpense(exp)}
                          className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                        >
                          <IndianRupee className="w-3 h-3" /> Update
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Worker Wage Dues */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Pending Worker Wages (Mazdoori Baaki)
              </h3>
              <Badge tone="amber">{dueWorkers.length} Workers</Badge>
            </div>

            {dueWorkers.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No pending worker wages! Every worker hisaab is settled.
              </p>
            ) : (
              <div className="space-y-2.5">
                {dueWorkers.map((l) => (
                  <div
                    key={l.worker.id}
                    className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900 text-sm">{l.worker.name}</span>
                        <Badge tone="indigo">{l.worker.role}</Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {l.totalEquivalentDays} days • Earned {formatINR(l.totalEarned)} • Paid{' '}
                        {formatINR(l.totalPaid)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-rose-600">{formatINR(l.balanceDue)}</p>
                      <button
                        type="button"
                        onClick={() => openSettleWorker(l.worker.id, l.worker.name, l.balanceDue)}
                        className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                      >
                        <Wallet className="w-3 h-3" /> Pay Wage
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Paid History */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              Paid Bills ({paidExpenses.length})
            </h3>
            {paidExpenses.map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2.5 rounded-xl"
              >
                <div className="min-w-0 pr-2">
                  <p className="font-bold text-slate-800 truncate">{e.description}</p>
                  <p className="text-slate-500">
                    {formatDateIN(e.paidDate || e.date)} • {e.vendorName || 'Local'} • {e.paymentMode}
                  </p>
                </div>
                <span className="font-bold text-emerald-700 shrink-0">
                  {formatINR(e.paidAmount)}
                </span>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">
              Worker Wage Payouts ({recentWorkerPayments.length})
            </h3>
            {recentWorkerPayments.map((wp) => (
              <div
                key={wp.id}
                className="flex items-center justify-between text-xs bg-emerald-50/50 px-3 py-2.5 rounded-xl"
              >
                <div className="min-w-0 pr-2">
                  <p className="font-bold text-slate-800">{wp.workerName}</p>
                  <p className="text-slate-500">
                    {formatDateIN(wp.date)} • {wp.paymentType} • {wp.mode}
                  </p>
                </div>
                <span className="font-bold text-emerald-700 shrink-0">{formatINR(wp.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Settle Expense Modal */}
      <Modal
        open={Boolean(settlingExp)}
        onClose={() => setSettlingExp(null)}
        title="Update Bill Payment Status"
        subtitle={settlingExp ? settlingExp.description : ''}
      >
        {settlingExp && (
          <form onSubmit={handleSettleExpense} className="space-y-4">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between text-sm">
              <span>Remaining Balance:</span>
              <span className="font-bold text-rose-600">
                {formatINR(Math.max(0, settlingExp.totalAmount - settlingExp.paidAmount))}
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Paying Amount (₹)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={expPayAmount || ''}
                onChange={(e) => {
                  const clean = sanitizeIntegerInput(e.target.value);
                  setExpPayAmount(clean === '' ? 0 : Number(clean));
                }}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-orange-400 text-base font-bold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
                <select
                  value={expPayMode}
                  onChange={(e) => setExpPayMode(e.target.value as PaymentMode)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="PFMS">PFMS</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={expPayDate}
                  onChange={(e) => setExpPayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettlingExp(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                Save Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Settle Worker Modal */}
      <Modal
        open={Boolean(settlingWorker)}
        onClose={() => setSettlingWorker(null)}
        title={settlingWorker ? `Settle Wage — ${settlingWorker.workerName}` : ''}
      >
        {settlingWorker && (
          <form onSubmit={handleSettleWorker} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Project</label>
                <select
                  value={settlingWorker.projectId}
                  onChange={(e) =>
                    setSettlingWorker({ ...settlingWorker, projectId: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {data.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={wrkPayAmount || ''}
                  onChange={(e) => {
                    const clean = sanitizeIntegerInput(e.target.value);
                    setWrkPayAmount(clean === '' ? 0 : Number(clean));
                  }}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-xl border border-orange-400 text-base font-bold"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
                <select
                  value={wrkPayMode}
                  onChange={(e) =>
                    setWrkPayMode(e.target.value as Exclude<PaymentMode, 'Credit / Udhar'>)
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="PFMS">PFMS</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={wrkPayDate}
                  onChange={(e) => setWrkPayDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ref #</label>
                <input
                  type="text"
                  value={wrkPayRef}
                  onChange={(e) => setWrkPayRef(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettlingWorker(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-orange-600 hover:bg-orange-700 text-white"
              >
                Confirm Wage Payout
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
