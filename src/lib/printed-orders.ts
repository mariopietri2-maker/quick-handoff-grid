// Orders this device has already printed, so a page reload does not print them again.
const KEY = 'store_printed_orders';
const MAX = 200;

export function loadPrinted(): Set<string> {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.map(String) : []);
  } catch {
    return new Set();
  }
}

export function savePrinted(ids: Set<string>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids].slice(-MAX)));
  } catch {
    /* storage unavailable */
  }
}
