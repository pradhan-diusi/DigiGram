import type {
  AttendanceRecord,
  DigiGramData,
  Expense,
  ExpenseCategory,
  Project,
  Worker,
  WorkerPayment,
} from '../types';

export interface ProjectFinancialSummary {
  project: Project;
  budget: number;
  laborCost: number;
  laborPaid: number;
  laborPending: number;
  materialCost: number;
  dhulaiCost: number;
  transportCost: number;
  otherExpenseCost: number;
  totalExpensesNonLabor: number;
  expensePaid: number;
  expensePending: number;
  totalRunningCost: number;
  totalPaidOut: number;
  totalPendingDues: number;
  remainingBudget: number;
  varianceAmount: number; // positive = under budget (saved), negative = over budget (overrun)
  budgetUsedPct: number;
  varianceStatus: 'safe' | 'warning' | 'critical' | 'overbudget';
  categoryTotals: Record<ExpenseCategory | 'Labor', number>;
}

export interface WorkerProjectLedger {
  worker: Worker;
  projectId: string;
  fullDays: number;
  halfDays: number;
  overtimeDays: number;
  absentDays: number;
  totalEquivalentDays: number;
  totalEarned: number;
  totalPaid: number;
  balanceDue: number;
  status: 'Paid' | 'Partial' | 'Pending' | 'Advance' | 'No Dues';
}

export function computeProjectSummary(
  project: Project,
  data: DigiGramData
): ProjectFinancialSummary {
  const projAttendance = data.attendance.filter((a) => a.projectId === project.id);
  const projWorkerPayments = data.workerPayments.filter((p) => p.projectId === project.id);
  const projExpenses = data.expenses.filter((e) => e.projectId === project.id);

  const laborCost = projAttendance.reduce((sum, a) => sum + a.computedWage, 0);
  const laborPaid = projWorkerPayments.reduce((sum, p) => sum + p.amount, 0);
  const laborPending = Math.max(0, laborCost - laborPaid);

  const categoryTotals: Record<ExpenseCategory | 'Labor', number> = {
    Labor: laborCost,
    Material: 0,
    Dhulai: 0,
    Transportation: 0,
    'Machine / Equipment': 0,
    'Contractor / Mistri': 0,
    'Safai Supplies': 0,
    'Misc / Other': 0,
  };

  let expensePaid = 0;
  let totalExpensesNonLabor = 0;

  for (const exp of projExpenses) {
    categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.totalAmount;
    totalExpensesNonLabor += exp.totalAmount;
    expensePaid += exp.paidAmount;
  }

  const expensePending = Math.max(0, totalExpensesNonLabor - expensePaid);
  const totalRunningCost = laborCost + totalExpensesNonLabor;
  const totalPaidOut = laborPaid + expensePaid;
  const totalPendingDues = laborPending + expensePending;

  const budget = project.sanctionedBudget || 0;
  const remainingBudget = budget - totalRunningCost;
  const varianceAmount = remainingBudget;
  const budgetUsedPct = budget > 0 ? (totalRunningCost / budget) * 100 : 0;

  let varianceStatus: ProjectFinancialSummary['varianceStatus'] = 'safe';
  if (budgetUsedPct > 100) {
    varianceStatus = 'overbudget';
  } else if (budgetUsedPct >= 90) {
    varianceStatus = 'critical';
  } else if (budgetUsedPct >= 75) {
    varianceStatus = 'warning';
  }

  const otherExpenseCost =
    categoryTotals['Machine / Equipment'] +
    categoryTotals['Contractor / Mistri'] +
    categoryTotals['Safai Supplies'] +
    categoryTotals['Misc / Other'];

  return {
    project,
    budget,
    laborCost,
    laborPaid,
    laborPending,
    materialCost: categoryTotals.Material,
    dhulaiCost: categoryTotals.Dhulai,
    transportCost: categoryTotals.Transportation,
    otherExpenseCost,
    totalExpensesNonLabor,
    expensePaid,
    expensePending,
    totalRunningCost,
    totalPaidOut,
    totalPendingDues,
    remainingBudget,
    varianceAmount,
    budgetUsedPct,
    varianceStatus,
    categoryTotals,
  };
}

export function computeWorkerLedger(
  worker: Worker,
  projectId: string | 'ALL',
  attendance: AttendanceRecord[],
  workerPayments: WorkerPayment[]
): WorkerProjectLedger {
  const att = attendance.filter(
    (a) => a.workerId === worker.id && (projectId === 'ALL' || a.projectId === projectId)
  );
  const pays = workerPayments.filter(
    (p) => p.workerId === worker.id && (projectId === 'ALL' || p.projectId === projectId)
  );

  let fullDays = 0;
  let halfDays = 0;
  let overtimeDays = 0;
  let absentDays = 0;
  let totalEquivalentDays = 0;
  let totalEarned = 0;

  for (const a of att) {
    if (a.status === 'Full' || a.status === 'Present') fullDays += 1;
    else if (a.status === 'Half') halfDays += 1;
    else if (a.status === 'Overtime') overtimeDays += 1;
    else absentDays += 1;
    totalEquivalentDays += a.multiplier;
    totalEarned += a.computedWage;
  }

  const totalPaid = pays.reduce((sum, p) => sum + p.amount, 0);
  const balanceDue = totalEarned - totalPaid;

  let status: WorkerProjectLedger['status'] = 'No Dues';
  if (totalEarned === 0 && totalPaid === 0) {
    status = 'No Dues';
  } else if (totalPaid > totalEarned) {
    status = 'Advance';
  } else if (balanceDue <= 0) {
    status = 'Paid';
  } else if (totalPaid > 0) {
    status = 'Partial';
  } else {
    status = 'Pending';
  }

  return {
    worker,
    projectId,
    fullDays,
    halfDays,
    overtimeDays,
    absentDays,
    totalEquivalentDays,
    totalEarned,
    totalPaid,
    balanceDue,
    status,
  };
}

export interface DayWiseCostRow {
  date: string;
  laborCost: number;
  workersPresent: number;
  materialCost: number;
  dhulaiTransportCost: number;
  otherCost: number;
  totalDayCost: number;
  expenses: Expense[];
  attendanceCount: number;
}

export function computeDayWiseBreakdown(
  projectId: string | 'ALL',
  data: DigiGramData
): DayWiseCostRow[] {
  const dateMap = new Map<string, DayWiseCostRow>();

  const ensureDate = (date: string): DayWiseCostRow => {
    let row = dateMap.get(date);
    if (!row) {
      row = {
        date,
        laborCost: 0,
        workersPresent: 0,
        materialCost: 0,
        dhulaiTransportCost: 0,
        otherCost: 0,
        totalDayCost: 0,
        expenses: [],
        attendanceCount: 0,
      };
      dateMap.set(date, row);
    }
    return row;
  };

  for (const att of data.attendance) {
    if (projectId !== 'ALL' && att.projectId !== projectId) continue;
    if (att.status === 'Absent' && att.computedWage === 0) continue;
    const row = ensureDate(att.date);
    row.laborCost += att.computedWage;
    row.workersPresent += att.multiplier > 0 ? 1 : 0;
    row.attendanceCount += 1;
    row.totalDayCost += att.computedWage;
  }

  for (const exp of data.expenses) {
    if (projectId !== 'ALL' && exp.projectId !== projectId) continue;
    const row = ensureDate(exp.date);
    row.expenses.push(exp);
    if (exp.category === 'Material') {
      row.materialCost += exp.totalAmount;
    } else if (exp.category === 'Dhulai' || exp.category === 'Transportation') {
      row.dhulaiTransportCost += exp.totalAmount;
    } else {
      row.otherCost += exp.totalAmount;
    }
    row.totalDayCost += exp.totalAmount;
  }

  return Array.from(dateMap.values()).sort((a, b) => b.date.localeCompare(a.date));
}
