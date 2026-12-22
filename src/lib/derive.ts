import type { AppState, Incident, Severity } from './types';
import { DEVICES, READINESS, READINESS_GROUPS, SYMPTOMS } from './data';
import { evaluateObligations } from './hipaa';

export function severityFromSymptoms(symptomIds: string[]): Severity {
  if (!symptomIds.length || symptomIds.includes('none')) return symptomIds.length ? 'low' : 'unknown';
  if (symptomIds.includes('ransom-note') || symptomIds.includes('encrypted-files')) return 'critical';
  const score = symptomIds.reduce(
    (sum, id) => sum + (SYMPTOMS.find((symptom) => symptom.id === id)?.weight || 0),
    0,
  );
  if (score >= 8) return 'high';
  if (score >= 4) return 'moderate';
  return 'low';
}

export function severityLabel(severity: Severity): { label: string; tone: 'danger' | 'warn' | 'info' | 'muted' } {
  switch (severity) {
    case 'critical':
      return { label: 'Critical', tone: 'danger' };
    case 'high':
      return { label: 'High', tone: 'danger' };
    case 'moderate':
      return { label: 'Moderate', tone: 'warn' };
    case 'low':
      return { label: 'Low', tone: 'info' };
    default:
      return { label: 'Unassessed', tone: 'muted' };
  }
}

export function deviceStats(incident: Incident) {
  let isolated = 0;
  let na = 0;
  let help = 0;
  let criticalOpen = 0;
  let criticalTotal = 0;
  for (const device of DEVICES) {
    const state = incident.devices[device.id]?.status || 'untouched';
    if (state === 'isolated') isolated += 1;
    if (state === 'na') na += 1;
    if (state === 'help') help += 1;
    if (device.critical) {
      criticalTotal += 1;
      if (state !== 'isolated' && state !== 'na') criticalOpen += 1;
    }
  }
  const relevant = DEVICES.length - na;
  return {
    isolated,
    na,
    help,
    relevant,
    criticalOpen,
    criticalTotal,
    progress: relevant > 0 ? isolated / relevant : 0,
  };
}

export function firstStats(incident: Incident) {
  const total = 8;
  const done = Object.values(incident.first).filter(Boolean).length;
  return { done, total, progress: done / total };
}

export function nextFirstStep(incident: Incident): string | null {
  const order = ['freeze', 'cut-cord', 'backups', 'page', 'network', 'paper', 'report', 'evidence'];
  return order.find((id) => !incident.first[id]) || null;
}

export function readinessStats(readiness: Record<string, boolean>) {
  const byGroup: Record<string, { earned: number; total: number; met: number; count: number }> = {};
  for (const group of READINESS_GROUPS) byGroup[group] = { earned: 0, total: 0, met: 0, count: 0 };
  let earned = 0;
  let total = 0;
  let met = 0;
  for (const item of READINESS) {
    const bucket = byGroup[item.group] || { earned: 0, total: 0, met: 0, count: 0 };
    bucket.total += item.weight;
    bucket.count += 1;
    total += item.weight;
    if (readiness[item.id]) {
      bucket.earned += item.weight;
      bucket.met += 1;
      earned += item.weight;
      met += 1;
    }
    byGroup[item.group] = bucket;
  }
  return {
    earned,
    total,
    met,
    count: READINESS.length,
    percent: total ? earned / total : 0,
    byGroup,
  };
}

export function topGaps(readiness: Record<string, boolean>, limit = 3) {
  return READINESS.filter((item) => !readiness[item.id])
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit);
}

export function readinessGrade(percent: number): { label: string; tone: 'danger' | 'warn' | 'info' | 'safe' } {
  if (percent >= 0.85) return { label: 'Resilient', tone: 'safe' };
  if (percent >= 0.65) return { label: 'Prepared', tone: 'info' };
  if (percent >= 0.4) return { label: 'Developing', tone: 'warn' };
  return { label: 'Fragile', tone: 'danger' };
}

export function recoveryStats(incident: Incident, phases: Array<{ items: Array<{ id: string }> }>) {
  const total = phases.reduce((sum, phase) => sum + phase.items.length, 0);
  const done = phases.reduce(
    (sum, phase) => sum + phase.items.filter((item) => incident.recovery[item.id]).length,
    0,
  );
  return { done, total, progress: total ? done / total : 0 };
}

export function notificationSnapshot(state: AppState) {
  const obligations = evaluateObligations(state.notice);
  const urgent = obligations
    .filter((o) => o.state === 'due' || o.state === 'overdue')
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999))[0];
  const overdue = obligations.some((o) => o.state === 'overdue');
  return { obligations, next: urgent, overdue };
}

export function notificationCount(state: AppState): number {
  const { obligations } = notificationSnapshot(state);
  return obligations.filter((o) => o.state === 'met').length;
}

export function ageFromDob(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const month = now.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}
