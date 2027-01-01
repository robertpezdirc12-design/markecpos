export function formatWaitLabel(addedAt: string, now: Date): string {
  const addedMs = new Date(addedAt).getTime();
  if (!Number.isFinite(addedMs) || !Number.isFinite(now.getTime())) {
    return 'Čas čakanja ni znan';
  }
  const waitedMin = Math.max(0, Math.round((now.getTime() - addedMs) / 60000));
  const added = new Date(addedMs).toLocaleString('sl-SI');

  if (waitedMin > 120) {
    return `Čaka višje kot 120 min (od ${added}) — podatek star, preverite`;
  }
  if (waitedMin > 60) {
    return `Čaka ${waitedMin} min (od ${added}) — podatek star, preverite`;
  }
  return `Čaka ${waitedMin} min`;
}