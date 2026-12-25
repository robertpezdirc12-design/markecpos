export function formatWaitLabel(addedAt: string, now: Date): string {
  const waitedMin = Math.max(
    0,
    Math.round((now.getTime() - new Date(addedAt).getTime()) / 60000)
  );
  const added = new Date(addedAt).toLocaleString('sl-SI');

  if (waitedMin > 120) {
    return `Čaka višje kot 120 min (od ${added}) — podatek star, preverite`;
  }
  if (waitedMin > 60) {
    return `Čaka ${waitedMin} min (od ${added}) — podatek star, preverite`;
  }
  return `Čaka ${waitedMin} min`;
}