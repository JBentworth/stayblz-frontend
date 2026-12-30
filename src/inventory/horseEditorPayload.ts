/** Backend inventory writes reject blank age and saddlecloth; unknown values go as 0. */
export function inventoryNumber(value: unknown): number {
  if (value === "" || value == null) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function withInventoryNumbers<T extends Record<string, unknown>>(
  values: T,
): T & { age: number; saddlecloth: number } {
  return {
    ...values,
    age: inventoryNumber(values.age),
    saddlecloth: inventoryNumber(values.saddlecloth),
  };
}
