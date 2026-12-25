export function matchesOperatorScope(
  order: { operatorId?: string | null },
  activeOperatorId: string,
  scope: 'all' | 'mine'
): boolean {
  if (scope === 'mine') return order.operatorId === activeOperatorId;
  return true;
}