import { useState } from 'react';
import { Moon, X, Search, Plus, CheckSquare, Square, Image as ImageIcon, Trash2, Loader2, Pencil } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useMenuItems } from '@/hooks/useMenuItems';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ALLERGENS } from '@/lib/allergens';
import { shrinkPhoto } from '@/lib/shrink-photo';
import ItemModifiersEditor from './ItemModifiersEditor';
import { AllergenReview } from './AllergenReview';

function isOfferItem(item: { name?: string | null; category?: string | null; description?: string | null }) {
  const blob = `${item.name ?? ''} ${item.category ?? ''} ${item.description ?? ''}`.toLowerCase();
  return /προσφορ|offer|1\s*\+\s*1|2\s*\+\s*1|έκπτωσ|discount/.test(blob);
}

interface MenuControlProps {
  storeId: string;
}

const ACCEPT = 'image/png,image/jpeg,image/webp';
const MAX_BYTES = 25 * 1024 * 1024; // before shrinking

export function MenuControl({ storeId }: MenuControlProps) {
  const { items: allItems, loading, toggleAvailable, toggleSnooze, bulkSetSnooze, bulkSetAvailable, addItem, updateItem, updateItemImage, patchLocal, removePending, refetch } = useMenuItems(storeId);
  const statusOf = (i: unknown) => (i as { approval_status?: string }).approval_status ?? 'approved';
  const items = allItems.filter((i) => statusOf(i) === 'approved');
  const waiting = allItems.filter((i) => statusOf(i) !== 'approved');
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('Όλα');
  const [addOpen, setAddOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [newItem, setNewItem] = useState({ name: '', price: '', category: '', description: '' });
  const [imageBusyId, setImageBusyId] = useState<string | null>(null);
  const [edit, setEdit] = useState<null | {
    id: string; name: string; price: string; category: string; description: string;
    allergens: string[]; allergensTouched: boolean; is_vegan: boolean; is_vegetarian: boolean; is_gluten_free: boolean; spicy_level: number;
  }>(null);
  const [editBusy, setEditBusy] = useState(false);
  // The confirmation date arrives with a database change: until then keep the old behaviour.
  const allergensReady = items.length > 0 && 'allergens_confirmed_at' in items[0];

  const [newPhoto, setNewPhoto] = useState<{ url: string; preview: string } | null>(null);
  const [adding, setAdding] = useState(false);

  /** Shrinks and stores a photo in this store's own folder; returns its address. */
  const storePhoto = async (name: string, file: File): Promise<string | null> => {
    if (!ACCEPT.split(',').includes(file.type)) {
      toast.error('Επιτρέπονται μόνο PNG / JPEG / WebP');
      return null;
    }
    if (file.size > MAX_BYTES) {
      toast.error('Η φωτογραφία είναι πολύ μεγάλη (πάνω από 25 MB)');
      return null;
    }
    setImageBusyId(name);
    let photo: Blob;
    try {
      photo = await shrinkPhoto(file);
    } catch {
      setImageBusyId(null);
      toast.error('Δεν μπόρεσα να ανοίξω αυτή τη φωτογραφία. Δοκίμασε άλλη.');
      return null;
    }
    const path = `${storeId}/${name}-${Date.now()}.jpg`; // a new name each time, so phones never show the old one
    const { error: upErr } = await supabase.storage
      .from('item-images')
      .upload(path, photo, { cacheControl: '31536000', upsert: false, contentType: 'image/jpeg' });
    setImageBusyId(null);
    if (upErr) {
      toast.error('Η φωτογραφία δεν ανέβηκε: ' + upErr.message);
      return null;
    }
    return supabase.storage.from('item-images').getPublicUrl(path).data.publicUrl;
  };

  const uploadItemImage = async (itemId: string, file: File) => {
    const url = await storePhoto(itemId, file);
    if (url && (await updateItemImage(itemId, url))) {
      toast.success('Η φωτογραφία αποθηκεύτηκε');
      void refetch();
    }
  };

  const openEdit = (item: (typeof allItems)[number]) => setEdit({
      id: item.id,
      name: item.name ?? '',
      price: String(item.price ?? ''),
      category: item.category ?? '',
      description: item.description ?? '',
      allergens: ((item as any).allergens ?? []) as string[],
      allergensTouched: false,
      is_vegan: !!(item as any).is_vegan,
      is_vegetarian: !!(item as any).is_vegetarian,
      is_gluten_free: !!(item as any).is_gluten_free,
      spicy_level: Number((item as any).spicy_level ?? 0),
    });

  const toggleSelected = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const runBulk = async (fn: () => Promise<void>) => {
    await fn();
    exitSelectMode();
  };

  const handleAdd = async () => {
    if (!newItem.name || !newItem.price || !newItem.category) return;
    setAdding(true);
    const ok = await addItem({
      name: newItem.name.trim(),
      price: parseFloat(newItem.price),
      category: newItem.category.trim(),
      description: newItem.description.trim() || undefined,
      ...(newPhoto ? { image_url: newPhoto.url } : {}),
    });
    setAdding(false);
    if (!ok) return;
    setNewPhoto(null);
    setNewItem({ name: '', price: '', category: '', description: '' });
    setAddOpen(false);
  };

  const filtered = items.filter(item => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (item.name ?? '').toLowerCase().includes(q) ||
      (item.category ?? '').toLowerCase().includes(q) ||
      (item.description ?? '').toLowerCase().includes(q)
    );
  });

  const allCategories = [
    ...(items.some(isOfferItem) ? ['Προσφορές'] : []),
    ...[...new Set(items.filter(i => !isOfferItem(i)).map(i => i.category ?? 'Χωρίς Κατηγορία'))],
  ];
  const categories = [
    ...(filtered.some(isOfferItem) ? ['Προσφορές'] : []),
    ...[...new Set(filtered.filter(i => !isOfferItem(i)).map(i => i.category ?? 'Χωρίς Κατηγορία'))],
  ];
  const visibleCategories = activeCategory === 'Όλα'
    ? categories
    : categories.filter((c) => c === activeCategory);
  const countFor = (cat: string) =>
    cat === 'Προσφορές'
      ? items.filter(isOfferItem).length
      : items.filter((i) => !isOfferItem(i) && (i.category ?? 'Χωρίς Κατηγορία') === cat).length;

  if (loading) {
    return (
      <div className="text-center py-16">
        <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-muted-foreground font-heading">Φόρτωση μενού...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-orange-500/40 bg-orange-500/10 px-3 py-3 space-y-1.5">
        <p className="font-heading font-extrabold text-sm text-foreground">Διαχείριση μενού</p>
        <p className="text-[12px] text-foreground/90 leading-snug">
          Για <strong>custom κρέπα / burger / πίτσα</strong>: δημιούργησε το προϊόν → πάτα το κουμπί{' '}
          <span className="inline-flex items-center gap-1 rounded-md border border-orange-500/50 bg-white px-1.5 py-0.5 text-[11px] font-extrabold text-orange-700">
            Υλικά
          </span>{' '}
          δίπλα στο προϊόν → πρόσθεσε ομάδες (Βάση, Γέμιση, Σάλτσες) ή πάτα πρότυπο «Custom κρέπα».
        </p>
        <p className="text-[11px] text-muted-foreground">
          Ο πελάτης επιλέγει υλικά όταν το βάζει στο καλάθι.
        </p>
      </div>
      {allergensReady && <AllergenReview items={items.filter((i) => i.is_available !== false)} onSaved={patchLocal} />}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Αναζήτηση προϊόντων..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button
          variant="outline"
          className="font-heading flex-shrink-0"
          onClick={() => {
            const payload = JSON.stringify(items, null, 2);
            const blob = new Blob([payload], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `menu-backup-${storeId}.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Backup
        </Button>
        <Button
          variant={selectMode ? 'default' : 'outline'}
          onClick={() => selectMode ? exitSelectMode() : setSelectMode(true)}
          className="font-heading flex-shrink-0"
        >
          {selectMode ? <CheckSquare className="h-4 w-4 mr-1" /> : <Square className="h-4 w-4 mr-1" />}
          <span className="hidden sm:inline">{selectMode ? 'Άκυρο' : 'Επιλογή'}</span>
        </Button>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button className="gradient-primary text-primary-foreground shadow-primary flex-shrink-0">
              <Plus className="h-4 w-4 mr-1" />
              Νέο πιάτο
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-heading">Νέο πιάτο</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label className="font-heading">Όνομα</Label>
                <Input value={newItem.name} onChange={e => setNewItem(p => ({ ...p, name: e.target.value }))} placeholder="Όνομα προϊόντος" maxLength={100} />
              </div>
              <div>
                <Label className="font-heading">Τιμή</Label>
                <Input type="number" step="0.01" min="0" value={newItem.price} onChange={e => setNewItem(p => ({ ...p, price: e.target.value }))} placeholder="0.00" />
              </div>
              <div>
                <Label className="font-heading">Κατηγορία</Label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {allCategories.filter((c) => c !== 'Προσφορές').map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewItem((p) => ({ ...p, category: c }))}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-heading font-bold border ${
                        newItem.category === c ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted/50 border-border'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <Input value={newItem.category} onChange={e => setNewItem(p => ({ ...p, category: e.target.value }))} placeholder="Διάλεξε ή γράψε νέα, π.χ. Πίτσα" maxLength={50} />
              </div>
              <div>
                <Label className="font-heading">Περιγραφή (προαιρετικό)</Label>
                <Input value={newItem.description} onChange={e => setNewItem(p => ({ ...p, description: e.target.value }))} placeholder="Σύντομη περιγραφή" maxLength={200} />
              </div>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-border p-2">
                {newPhoto ? (
                  <img src={newPhoto.preview} alt="" className="h-14 w-14 rounded-md object-cover" />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-md bg-muted">
                    {imageBusyId === 'new' ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImageIcon className="h-5 w-5 text-muted-foreground" />}
                  </span>
                )}
                <span className="font-heading text-sm font-semibold">{newPhoto ? 'Άλλαξε φωτογραφία' : 'Πρόσθεσε φωτογραφία'}</span>
                <input
                  type="file"
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    const url = await storePhoto('new', file);
                    if (url) setNewPhoto({ url, preview: URL.createObjectURL(file) });
                  }}
                />
              </label>
              <p className="text-[12px] text-muted-foreground rounded-lg bg-muted/60 px-2.5 py-2">
                Το πιάτο εμφανίζεται στους πελάτες αφού το εγκρίνει το Fresh2GO. Για μεγέθη ή υλικά πάτα <strong>Υλικά</strong> μετά την προσθήκη.
              </p>
              <Button onClick={handleAdd} className="w-full gradient-primary text-primary-foreground font-heading" disabled={adding || !!imageBusyId || !newItem.name.trim() || !newItem.price || !newItem.category.trim()}>
                Αποστολή για έγκριση
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {waiting.length > 0 && (
        <section className="space-y-2">
          <h3 className="font-heading text-sm font-semibold">Νέα πιάτα που δεν φαίνονται ακόμα στους πελάτες</h3>
          {waiting.map((item) => {
            const rejected = statusOf(item) === 'rejected';
            const note = (item as { approval_note?: string | null }).approval_note;
            return (
              <Card key={item.id} className={rejected ? 'border-destructive/50' : 'border-amber-400/60'}>
                <CardContent className="flex flex-wrap items-center gap-3 p-3">
                  <label className="relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md bg-muted" title="Φωτογραφία">
                    {imageBusyId === item.id ? <Loader2 className="h-5 w-5 animate-spin" /> : item.image_url ? (
                      <img src={item.image_url} alt="" className="h-full w-full object-cover" />
                    ) : <ImageIcon className="h-5 w-5 text-muted-foreground" />}
                    <input type="file" accept={ACCEPT} className="sr-only" aria-label={`Φωτογραφία για ${item.name}`}
                      onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void uploadItemImage(item.id, file); }} />
                  </label>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="font-heading font-semibold">{item.name}</p>
                    <p className="text-sm text-muted-foreground">€{Number(item.price).toFixed(2)} · {item.category}</p>
                    <p className={`text-xs font-semibold ${rejected ? 'text-destructive' : 'text-amber-700'}`}>
                      {rejected ? `Δεν εγκρίθηκε${note ? `: ${note}` : ''}. Διόρθωσέ το και θα σταλεί ξανά.` : 'Περιμένει έγκριση από το Fresh2GO'}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-2">
                    <ItemModifiersEditor menuItemId={item.id} itemName={item.name} />
                    <button type="button" aria-label={`Επεξεργασία ${item.name}`} onClick={() => openEdit(item)}
                      className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted"><Pencil className="h-4 w-4" /></button>
                    <button type="button" aria-label={`Διαγραφή ${item.name}`}
                      onClick={() => { if (window.confirm(`Να διαγραφεί το «${item.name}»;`)) void removePending(item.id); }}
                      className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}

      {allCategories.length > 0 && (
        <div className="sticky top-0 z-20 -mx-1 px-1 py-2 bg-background/95 backdrop-blur">
          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
            <button
              type="button"
              onClick={() => setActiveCategory('Όλα')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-heading font-bold border ${
                activeCategory === 'Όλα' ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted/50 border-border'
              }`}
            >
              Όλα · {items.length}
            </button>
            {allCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-heading font-bold border ${
                  activeCategory === cat ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted/50 border-border'
                }`}
              >
                {cat} · {countFor(cat)}
              </button>
            ))}
          </div>
        </div>
      )}

      {selectMode && (
        <div className="sticky top-16 z-10 flex flex-wrap items-center gap-2 p-3 rounded-xl bg-primary/5 border border-primary/30">
          <span className="text-sm font-heading font-semibold">{selectedIds.size} επιλεγμένα</span>
          <div className="flex flex-wrap gap-2 ml-auto">
            <Button size="sm" variant="outline" onClick={() => setSelectedIds(new Set(filtered.map(i => i.id)))}>
              Όλα
            </Button>
            <Button size="sm" variant="outline" disabled={selectedIds.size === 0}
              onClick={() => runBulk(() => bulkSetSnooze(Array.from(selectedIds), true))}>
              <Moon className="h-3.5 w-3.5 mr-1" /> Παύση
            </Button>
            <Button size="sm" variant="outline" disabled={selectedIds.size === 0}
              onClick={() => runBulk(() => bulkSetSnooze(Array.from(selectedIds), false))}>
              Επανενεργοποίηση
            </Button>
            <Button size="sm" variant="destructive" disabled={selectedIds.size === 0}
              onClick={() => runBulk(() => bulkSetAvailable(Array.from(selectedIds), false))}>
              <X className="h-3.5 w-3.5 mr-1" /> Εξαντλήθηκαν
            </Button>
            <Button size="sm" disabled={selectedIds.size === 0}
              onClick={() => runBulk(() => bulkSetAvailable(Array.from(selectedIds), true))}>
              Διαθέσιμα
            </Button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="text-center py-16">
          <p className="font-heading text-foreground">Δεν υπάρχουν προϊόντα</p>
          <p className="text-sm text-muted-foreground mt-1">Προσθέστε το πρώτο σας προϊόν για να ξεκινήσετε</p>
        </div>
      ) : (
        visibleCategories.map(category => (
          <div key={category}>
            <h3 className="font-heading font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-2">
              {category}
            </h3>
            <div className="space-y-2">
              {(category === 'Προσφορές' ? filtered.filter(isOfferItem) : filtered.filter(i => !isOfferItem(i) && (i.category ?? 'Χωρίς Κατηγορία') === category)).map(item => (
                <Card key={item.id} className={`shadow-[var(--shadow-sm)] ${
                  !item.is_available ? 'opacity-50' : item.is_snoozed ? 'border-warning/40' : ''
                } ${selectMode && selectedIds.has(item.id) ? 'ring-2 ring-primary' : ''}`}>
                  <CardContent className="p-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
                    {selectMode && (
                      <Checkbox
                        checked={selectedIds.has(item.id)}
                        onCheckedChange={() => toggleSelected(item.id)}
                        className="flex-shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 basis-[60%]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-heading font-semibold text-foreground truncate">{item.name || "Χωρίς όνομα"}</span>
                        {item.is_snoozed && (
                          <Badge variant="outline" className="text-warning border-warning/30 text-xs">
                            <Moon className="h-3 w-3 mr-1" />
                            Παύση
                          </Badge>
                        )}
                        {!item.is_available && (
                          <span className="text-[10px] font-bold text-destructive">Εξαντλήθηκε σήμερα</span>
                        )}
                      </div>
                      <span className="text-sm text-muted-foreground">€{Number(item.price).toFixed(2)}</span>
                      {item.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{item.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
                      {item.is_available && (
                        <button
                          onClick={() => toggleSnooze(item.id)}
                          className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors ${
                            item.is_snoozed
                              ? 'bg-warning/10 text-warning'
                              : 'bg-muted text-muted-foreground hover:text-warning'
                          }`}
                          title="Παύση προϊόντος"
                          aria-label="Παύση"
                        >
                          <Moon className="h-4 w-4" />
                        </button>
                      )}
                      <ItemModifiersEditor menuItemId={item.id} itemName={item.name} />
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="h-9 w-9 rounded-lg flex items-center justify-center bg-muted text-muted-foreground hover:text-primary"
                        title="Επεξεργασία"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <Switch
                        checked={item.is_available ?? true}
                        aria-label="Διαθέσιμο"
                        onCheckedChange={() => toggleAvailable(item.id)}
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">Επεξεργασία προϊόντος</DialogTitle>
          </DialogHeader>
          {edit && (
            <div className="space-y-3">
              <div>
                <Label className="font-heading">Όνομα</Label>
                <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="font-heading">Τιμή (€)</Label>
                  <Input type="number" step="0.01" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} />
                </div>
                <div>
                  <Label className="font-heading">Κατηγορία</Label>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {allCategories.filter((c) => c !== 'Προσφορές').map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setEdit({ ...edit, category: c })}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-heading font-bold border ${
                          edit.category === c ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted/50 border-border'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <Input value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} />
                </div>
              </div>
              <div>
                <Label className="font-heading">Περιγραφή</Label>
                <Input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
              </div>
              <div>
                <Label className="font-heading">Αλλεργιογόνα (το βλέπει ο πελάτης)</Label>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {ALLERGENS.map(([key, label]) => {
                    const on = edit.allergens.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setEdit({ ...edit, allergensTouched: true, allergens: on ? edit.allergens.filter((a) => a !== key) : [...edit.allergens, key] })}
                        className={`rounded-full px-2.5 py-1 text-[12px] font-heading font-semibold border ${
                          on ? 'bg-amber-500 text-white border-amber-500' : 'bg-muted/50 border-border'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                  {allergensReady && (
                    <button
                      type="button"
                      onClick={() => setEdit({ ...edit, allergensTouched: true, allergens: [] })}
                      className={`rounded-full px-2.5 py-1 text-[12px] font-heading font-semibold border ${
                        edit.allergensTouched && edit.allergens.length === 0 ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-muted/50 border-border'
                      }`}
                    >
                      Κανένα
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([['is_vegetarian', '🥗 Χορτοφαγικό'], ['is_vegan', '🌱 Vegan'], ['is_gluten_free', '🌾 Χωρίς γλουτένη']] as const).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEdit({ ...edit, [k]: !edit[k] })}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-heading font-semibold border ${
                      edit[k] ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-muted/50 border-border'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setEdit({ ...edit, spicy_level: (edit.spicy_level + 1) % 4 })}
                  className={`rounded-full px-2.5 py-1 text-[12px] font-heading font-semibold border ${
                    edit.spicy_level > 0 ? 'bg-rose-600 text-white border-rose-600' : 'bg-muted/50 border-border'
                  }`}
                >
                  {edit.spicy_level > 0 ? '🌶'.repeat(edit.spicy_level) + ' Καυτερό' : '🌶 Καυτερό;'}
                </button>
              </div>
              <Button
                className="w-full"
                disabled={editBusy}
                onClick={async () => {
                  if (!edit.name.trim() || edit.price === '') return;
                  setEditBusy(true);
                  const ok = await updateItem(edit.id, {
                    name: edit.name.trim(),
                    price: parseFloat(edit.price),
                    category: edit.category.trim() || 'Χωρίς Κατηγορία',
                    description: edit.description.trim() || null,
                    // Untouched allergens stay as they are: an empty list must mean "none", not "not filled in".
                    ...(edit.allergensTouched
                      ? { allergens: edit.allergens, ...(allergensReady ? { allergens_confirmed_at: new Date().toISOString() } : {}) }
                      : {}),
                    is_vegan: edit.is_vegan,
                    is_vegetarian: edit.is_vegetarian || edit.is_vegan,
                    is_gluten_free: edit.is_gluten_free,
                    spicy_level: edit.spicy_level,
                  });
                  setEditBusy(false);
                  if (ok) { setEdit(null); void refetch(); }
                }}
              >
                Αποθήκευση
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}