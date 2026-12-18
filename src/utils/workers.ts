import type { DigiGramData, Project, VbGramWageRates, VbGramWorkerType, Worker, WorkPlanItem } from '../types';

export function isVbGramWorker(worker: Worker): boolean {
  return worker.workerCategory === 'vb-gram-g';
}

export function isEkycDone(status?: string): boolean {
  return status === 'Done' || status === 'eKYC Done';
}

export function getVbGramWageRates(data: DigiGramData): VbGramWageRates {
  return {
    skilledWage: Math.max(0, Number(data.vbGramWageRates?.skilledWage ?? 0)),
    unskilledWage: Math.max(0, Number(data.vbGramWageRates?.unskilledWage ?? 0)),
  };
}

export function getVbGramWorkerWage(
  data: DigiGramData,
  workerType?: VbGramWorkerType | string
): number {
  const rates = getVbGramWageRates(data);
  return workerType === 'Skilled' ? rates.skilledWage : rates.unskilledWage;
}

/**
 * Returns true when a project originates from a VB-GRAM-G Work Plan or scheme.
 */
export function isVbGramProject(project: Project, workPlans: WorkPlanItem[] = []): boolean {
  if (project.workPlanId) {
    const linked = workPlans.find((wp) => wp.id === project.workPlanId);
    if (linked) return linked.program === 'VB-GRAM-G';
  }
  const schemeLower = (project.scheme || '').toLowerCase();
  return (
    schemeLower.includes('vb-gram') ||
    schemeLower.includes('vb_gram') ||
    schemeLower.includes('vb-g ram') ||
    schemeLower.includes('vb gram')
  );
}
