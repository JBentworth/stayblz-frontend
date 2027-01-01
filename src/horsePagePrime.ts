/**
 * public/boot.js can start public horse share, history, and claim-value reads
 * while the app files are still downloading. The first matching GET reuses that answer.
 */
type HorsePrimeHolder = {
  __stayblzHorseGets?: Record<string, Promise<unknown>>;
};

function holder(): HorsePrimeHolder {
  return window as unknown as HorsePrimeHolder;
}

export function takePrimedHorseGet(path: string): Promise<unknown> | null {
  if (typeof window === "undefined") return null;
  const bag = holder();
  const pending = bag.__stayblzHorseGets?.[path];
  if (!pending) return null;
  delete bag.__stayblzHorseGets![path];
  return pending.then((body) => (body == null ? Promise.reject(new Error("primed horse get missed")) : body));
}
