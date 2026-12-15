#!/usr/bin/env python3
"""Gate store order chimes when store is closed. Idempotent."""
from pathlib import Path

def patch_notifications():
    p = Path('src/lib/notifications.ts')
    t = p.read_text()
    if 'setStoreAlertsAllowed' in t:
        print('notifications already')
        return
    gate = '''
/** When false, store is closed — do not ring or show order notifications. */
let storeAlertsAllowed = true;
export function setStoreAlertsAllowed(allowed: boolean) {
  storeAlertsAllowed = allowed;
  if (!allowed) {
    try { stopOrderAlertLoop(); } catch { /* ignore */ }
  }
}
export function getStoreAlertsAllowed() {
  return storeAlertsAllowed;
}

'''
    t = t.replace(
        'export function startOrderAlertLoop(opts?: { maxRepeats?: number | null }) {',
        gate + 'export function startOrderAlertLoop(opts?: { maxRepeats?: number | null }) {\n  if (!storeAlertsAllowed) return;',
    )
    t = t.replace(
        'export function showOrderNotification(orderId: string, itemCount: number) {',
        'export function showOrderNotification(orderId: string, itemCount: number) {\n  if (!storeAlertsAllowed) return;',
    )
    p.write_text(t)
    print('notifications patched')

def patch_store_app():
    p = Path('src/pages/StoreApp.tsx')
    t = p.read_text()
    if 'setStoreAlertsAllowed' in t:
        print('storeapp already')
        return
    t = t.replace(
        "import { requestNotificationPermission, installAudioUnlock, unlockAudio, startStoreKeepAlive } from '@/lib/notifications';",
        "import { requestNotificationPermission, installAudioUnlock, unlockAudio, startStoreKeepAlive, setStoreAlertsAllowed } from '@/lib/notifications';",
    )
    needle = """  const { orders, loading: ordersLoading, updateStatus, pendingIds } = useStoreOrders(\n    store?.id ?? null,\n    { suppressSound: false },\n  );\n\n  useEffect(() => {\n    setLastUpdated(Date.now());\n  }, [orders]);\n"""
    inject = """  const { orders, loading: ordersLoading, updateStatus, pendingIds } = useStoreOrders(\n    store?.id ?? null,\n    { suppressSound: false },\n  );\n\n  // Closed / outside hours → no order chime or OS notification\n  useEffect(() => {\n    if (!store) {\n      setStoreAlertsAllowed(false);\n      return;\n    }\n    const compute = () =>\n      store.is_active !== false &&\n      isStoreOpenNow(\n        store.opening_hours,\n        store.holiday_dates,\n        store.status_override,\n        new Date(),\n        (store as { pause_until?: string | null }).pause_until,\n      );\n    setStoreAlertsAllowed(compute());\n    const id = window.setInterval(() => setStoreAlertsAllowed(compute()), 30_000);\n    return () => window.clearInterval(id);\n  }, [\n    store?.id,\n    store?.is_active,\n    store?.status_override,\n    store?.opening_hours,\n    store?.holiday_dates,\n    (store as { pause_until?: string | null } | null)?.pause_until,\n  ]);\n\n  useEffect(() => {\n    setLastUpdated(Date.now());\n  }, [orders]);\n"""
    if needle not in t:
        print('storeapp needle miss')
        return
    p.write_text(t.replace(needle, inject))
    print('storeapp patched')

if __name__ == '__main__':
    patch_notifications()
    patch_store_app()
