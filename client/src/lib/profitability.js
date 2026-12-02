const COST_FIELDS = ['materials', 'labour', 'equipment', 'logistics', 'tenderFee', 'other'];
const MAX_AMOUNT = 999_999_999_999_999;

export function calculateProfitability(revenue, costs) {
  const numericRevenue = Number(revenue);
  const values = COST_FIELDS.map((field) => Number(costs[field] || 0));
  if (!Number.isFinite(numericRevenue) || numericRevenue < 0 || numericRevenue > MAX_AMOUNT
    || values.some((value) => !Number.isFinite(value) || value < 0 || value > MAX_AMOUNT)) {
    return null;
  }

  const totalCosts = values.reduce((total, cost) => total + cost, 0);
  if (!Number.isFinite(totalCosts)) return null;
  const netProfit = numericRevenue - totalCosts;
  return {
    totalCosts,
    netProfit,
    margin: numericRevenue > 0 ? (netProfit / numericRevenue) * 100 : null,
  };
}
