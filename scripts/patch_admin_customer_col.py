#!/usr/bin/env python3
from pathlib import Path

def main():
    p = Path("src/components/admin/AdminOverview.tsx")
    t = p.read_text()
    if "Πελάτης" in t and "profileNames" in t:
        print("admin already")
        return
    t = t.replace(
        "profiles.forEach(p => m.set(p.user_id, p.full_name || p.user_id.slice(0, 6)));",
        "profiles.forEach(p => m.set(p.user_id, [p.full_name, p.email, p.phone].filter(Boolean).join(' · ') || p.user_id.slice(0, 8)));",
    )
    t = t.replace("const driverNames = useMemo", "const profileNames = useMemo")
    t = t.replace("driverNames.get(o.driver_id)", "profileNames.get(o.driver_id)")
    t = t.replace(
        "(driverNames.get(o.driver_id) ?? '').toLowerCase().includes(f)",
        "(profileNames.get(o.driver_id) ?? '').toLowerCase().includes(f) || (profileNames.get(o.customer_id) ?? '').toLowerCase().includes(f) || (o.customer_id ?? '').toLowerCase().includes(f)",
    )
    t = t.replace("[orders, filter, sort, driverNames]", "[orders, filter, sort, profileNames]")
    t = t.replace(
        "                { k: 'id', l: 'Order ID' },\n                { k: 'store_id', l: 'Κατάστημα' },",
        "                { k: 'id', l: 'Order ID' },\n                { k: 'customer', l: 'Πελάτης' },\n                { k: 'store_id', l: 'Κατάστημα' },",
    )
    old = (
        '                <td className="px-3 py-2 font-mono text-[11.5px] font-bold text-foreground">{formatOrderNumber(o)}</td>\n'
        '                <td className="px-3 py-2 text-muted-foreground">{o.store_id?.slice(0, 6) ?? \'—\'}</td>\n'
    )
    new = (
        '                <td className="px-3 py-2 font-mono text-[11.5px] font-bold text-foreground">{formatOrderNumber(o)}</td>\n'
        '                <td className="px-3 py-2 text-[11.5px] max-w-[160px] truncate" title={profileNames.get(o.customer_id) ?? o.customer_id ?? \'\'}\n'
        '                  {profileNames.get(o.customer_id) || (o.customer_name ?? o.customer_phone ?? (o.customer_id ? o.customer_id.slice(0, 8) : \'—\'))}\n'
        '                </td>\n'
        '                <td className="px-3 py-2 text-muted-foreground">{o.store_id?.slice(0, 6) ?? \'—\'}</td>\n'
    )
    if old in t:
        t = t.replace(old, new, 1)
        print("customer cell")
    t = t.replace("colSpan={7}", "colSpan={8}")
    p.write_text(t)
    print("ADMIN_OK")

if __name__ == "__main__":
    main()
