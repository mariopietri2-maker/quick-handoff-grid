#!/usr/bin/env python3
"""Store must not hear unpaid card orders (status=pending)."""
from pathlib import Path

def main():
    p = Path("src/hooks/useOrders.ts")
    t = p.read_text()
    t = t.replace(
        ".in('status', ['pending', 'placed', 'accepted', 'preparing', 'ready'])",
        ".in('status', ['placed', 'accepted', 'preparing', 'ready'])",
    )
    t = t.replace(
        "useRef(new Set(['pending', 'placed', 'accepted', 'preparing', 'ready']));",
        "useRef(new Set(['placed', 'accepted', 'preparing', 'ready']));",
    )
    if "insertedStatus === 'pending'" not in t:
        old = """          if (payload.eventType === 'INSERT') {
            scheduleRefetch();
            burstCount.current += 1;
            if (burstToastTimer.current) clearTimeout(burstToastTimer.current);
            burstToastTimer.current = setTimeout(() => {
              const n = burstCount.current;
              burstCount.current = 0;
              if (n === 1) toast.info('Νέα παραγγελία!');
              else if (n > 1) toast.info(`${n} νέες παραγγελίες`);
            }, 600);
            const newId = (payload.new as any)?.id as string | undefined;
            if (newId) setPendingIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
            try {
              if (!suppressSoundRef.current) {
                startOrderAlertLoop({ maxRepeats: null });
              }
              if (newId) showOrderNotification(newId, 0);
            } catch {}
"""
        new = """          if (payload.eventType === 'INSERT') {
            const inserted = payload.new as any;
            const insertedStatus = String(inserted?.status ?? '');
            if (insertedStatus === 'pending') {
              return;
            }
            scheduleRefetch();
            if (insertedStatus === 'placed') {
              burstCount.current += 1;
              if (burstToastTimer.current) clearTimeout(burstToastTimer.current);
              burstToastTimer.current = setTimeout(() => {
                const n = burstCount.current;
                burstCount.current = 0;
                if (n === 1) toast.info('Νέα παραγγελία!');
                else if (n > 1) toast.info(`${n} νέες παραγγελίες`);
              }, 600);
              const newId = inserted?.id as string | undefined;
              if (newId) setPendingIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
              try {
                if (!suppressSoundRef.current) {
                  startOrderAlertLoop({ maxRepeats: null });
                }
                if (newId) showOrderNotification(newId, 0);
              } catch {}
            }
"""
        if old in t:
            t = t.replace(old, new, 1)
            print("insert gate ok")
        else:
            print("insert miss")
    if "String(prev?.status ?? '') === 'pending'" not in t:
        old_u = """          } else if (payload.eventType === 'UPDATE') {
            const row = payload.new as any;
            if (row?.status && !ACTIVE_STATUSES.current.has(row.status)) {
"""
        new_u = """          } else if (payload.eventType === 'UPDATE') {
            const row = payload.new as any;
            const prev = payload.old as any;
            if (String(prev?.status ?? '') === 'pending' && String(row?.status ?? '') === 'placed') {
              scheduleRefetch();
              burstCount.current += 1;
              if (burstToastTimer.current) clearTimeout(burstToastTimer.current);
              burstToastTimer.current = setTimeout(() => {
                const n = burstCount.current;
                burstCount.current = 0;
                if (n === 1) toast.info('Νέα παραγγελία!');
                else if (n > 1) toast.info(`${n} νέες παραγγελίες`);
              }, 600);
              const newId = row?.id as string | undefined;
              if (newId) setPendingIds((p) => (p.includes(newId) ? p : [...p, newId]));
              try {
                if (!suppressSoundRef.current) startOrderAlertLoop({ maxRepeats: null });
                if (newId) showOrderNotification(newId, 0);
              } catch {}
              return;
            }
            if (row?.status && !ACTIVE_STATUSES.current.has(row.status)) {
"""
        if old_u in t:
            t = t.replace(old_u, new_u, 1)
            print("update gate ok")
        else:
            print("update miss")
    p.write_text(t)
    print("PENDING_ALERT_OK")

if __name__ == "__main__":
    main()
