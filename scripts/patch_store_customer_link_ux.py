#!/usr/bin/env python3
"""Apply store UX fixes connected to customer experience."""
from pathlib import Path

def patch_use_store():
    p = Path("src/hooks/useStore.ts")
    t = p.read_text()
    if "seen.has(s.id)" in t:
        print("useStore already")
        return
    old = "    const list = (data ?? []) as StoreRow[];\n    setStores(list);\n"
    new = """    const raw = (data ?? []) as StoreRow[];
    const seen = new Set<string>();
    const list = raw.filter((s) => {
      if (!s?.id || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
    setStores(list);
"""
    if old not in t:
        print("useStore miss")
        return
    t = t.replace(old, new, 1)
    if "pause_until" not in t:
        t = t.replace("| 'status_override'\n", "| 'status_override'\n        | 'pause_until'\n", 1)
    p.write_text(t)
    print("useStore ok")

def patch_order_queue():
    p = Path("src/components/store/OrderQueue.tsx")
    t = p.read_text()
    old_adv = """      toast.success('Ενημερώθηκε', {
        action: {
          label: 'Αναίρεση',
"""
    new_adv = """      try { stopOrderAlertLoop(); } catch { /* ignore */ }
      toast.success('Ενημερώθηκε', {
        action: {
          label: 'Αναίρεση',
"""
    if old_adv in t and "try { stopOrderAlertLoop(); } catch { /* ignore */ }\n      toast.success('Ενημερώθηκε'" not in t:
        t = t.replace(old_adv, new_adv, 1)
        print("stop sound ok")
    else:
        print("stop sound skip")
    old_notes = """            {order.notes && (
              <div className=\"text-[12px] text-muted-foreground bg-muted/50 rounded-md px-2 py-1.5\">
                \U0001f4dd {order.notes}
              </div>
            )}
"""
    # notes may use emoji - try simpler
    if "\U0001f4dd {order.notes}" in t or "order.notes}" in t:
        import re
        t2, n = re.subn(
            r"\{order\.notes && \([\s\S]*?\{order\.notes\}[\s\S]*?\)\}",
            """{order.notes && (
              <div className=\"text-[12px] text-foreground bg-amber-500/10 border border-amber-500/30 rounded-md px-2.5 py-2\">
                <p className=\"text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-0.5\">Επιλογές πελάτη / σημειώσεις</p>
                <p className=\"whitespace-pre-wrap font-medium leading-snug\">{order.notes}</p>
              </div>
            )}""",
            t,
            count=1,
        )
        if n:
            t = t2
            print("notes ok")
        else:
            print("notes miss")
    old_items = """              {items.map((item: any) => (
                <div key={item.id} className=\"flex justify-between gap-2 text-[12px]\">
                  <span className=\"text-foreground\">
                    <span className=\"font-semibold tabular-nums\">{item.quantity}×</span> {item.name}
                  </span>
"""
    new_items = """              {items.map((item: any) => (
                <div key={item.id} className=\"flex justify-between gap-2 text-[12px]\">
                  <span className=\"text-foreground min-w-0\">
                    <span className=\"font-semibold tabular-nums\">{item.quantity}×</span>{' '}
                    <span className=\"font-semibold\">{String(item.name ?? '').split(/[·|\\n]/)[0]?.trim() || item.name}</span>
                    {String(item.name ?? '').includes('·') || String(item.name ?? '').includes('|') ? (
                      <span className=\"block text-[11px] text-primary font-medium mt-0.5 pl-4\">
                        {String(item.name).split(/[·|]/).slice(1).join(' · ').trim() || null}
                      </span>
                    ) : null}
                  </span>
"""
    if old_items in t:
        t = t.replace(old_items, new_items, 1)
        print("items ok")
    else:
        print("items skip")
    p.write_text(t)

def patch_sidebar():
    p = Path("src/pages/StoreApp.tsx")
    t = p.read_text()
    old = """                <div className=\"px-4 pt-4 pb-3 border-b border-border\">
                  <div className=\"flex items-center gap-2.5 mb-1\">
                    <Logo className=\"h-8 w-8\" />
                    <div className=\"min-w-0\">
                      <p className=\"text-[11px] font-bold tracking-wider text-primary uppercase\">Fresh2GO Partner</p>
                      <p className=\"text-[11px] text-muted-foreground truncate flex items-center gap-1 mt-0.5\">
                        <StoreIcon className=\"h-3 w-3 shrink-0\" />
                        {store.address || 'Κατάστημα'}
                      </p>
                    </div>
                  </div>
                </div>
"""
    new = """                <div className=\"px-4 pt-4 pb-3 border-b border-border\">
                  <div className=\"flex items-center gap-2.5 mb-1\">
                    <Logo className=\"h-8 w-8 shrink-0\" />
                    <div className=\"min-w-0\">
                      <p className=\"text-[13px] font-heading font-extrabold text-foreground truncate leading-tight\">
                        {store.name || 'Κατάστημα'}
                      </p>
                      <p className=\"text-[10px] text-muted-foreground truncate mt-0.5\">
                        {store.address || 'Fresh2GO Partner'}
                      </p>
                    </div>
                  </div>
                </div>
"""
    if old in t:
        p.write_text(t.replace(old, new, 1))
        print("sidebar ok")
    else:
        print("sidebar skip")

def patch_openness():
    p = Path("src/components/store/StoreOpennessToggle.tsx")
    t = p.read_text()
    old = "return 'Δεν έχει ανοίξει σήμερα. Πάτα τον διακόπτη για να δεχτείς παραγγελίες';"
    new = "return 'Ακολουθεί ωράριο · μετά το κλείσιμο δεν δέχεται παραγγελίες αυτόματα';"
    if old in t:
        p.write_text(t.replace(old, new, 1))
        print("openness ok")
    else:
        print("openness skip")

if __name__ == "__main__":
    patch_use_store()
    patch_order_queue()
    patch_sidebar()
    patch_openness()
    print("STORE_CUSTOMER_LINK_OK")
