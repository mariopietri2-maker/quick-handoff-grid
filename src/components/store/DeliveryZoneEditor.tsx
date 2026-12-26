import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useMapboxToken } from '@/hooks/useMapboxToken';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Loader2, Lock, MapPinned, Pencil, Circle as CircleIcon, Undo2, Trash2, Save } from 'lucide-react';
import { toast } from 'sonner';

type LngLat = [number, number];
type Mode = 'radius' | 'area';

const STORE_MAX_KM = 7;
const ADMIN_MAX_KM = 15;

function circleRing(lng: number, lat: number, km: number, n = 64): LngLat[] {
  const out: LngLat[] = [];
  const d = km / 6371;
  const la = (lat * Math.PI) / 180;
  const lo = (lng * Math.PI) / 180;
  for (let i = 0; i <= n; i++) {
    const b = (i / n) * 2 * Math.PI;
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    out.push([(lo2 * 180) / Math.PI, (la2 * 180) / Math.PI]);
  }
  return out;
}

function kmBetween(a: LngLat, b: LngLat) {
  const R = 6371, toR = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toR, dLng = (b[0] - a[0]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toR) * Math.cos(b[1] * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * «Περιοχή διανομής»: the store chooses how far it delivers — a simple km slider, or an area drawn
 * by tapping points on the map. Admin can edit any store, go up to 15 km, and lock it.
 */
export default function DeliveryZoneEditor({ storeId, admin = false }: { storeId: string; admin?: boolean }) {
  const qc = useQueryClient();
  const { token } = useMapboxToken();
  const { data: store, isLoading } = useQuery({
    queryKey: ['store-zone', storeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stores')
        .select('id, name, latitude, longitude, delivery_radius_km, delivery_area, delivery_zone_locked')
        .eq('id', storeId)
        .single();
      if (error) throw error;
      return data as any;
    },
  });

  const [mode, setMode] = useState<Mode>('radius');
  const [km, setKm] = useState(5);
  const [pts, setPts] = useState<LngLat[]>([]);
  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const mapDiv = useRef<HTMLDivElement | null>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const modeRef = useRef<Mode>('radius');
  modeRef.current = mode;

  const center = useMemo<LngLat | null>(
    () => (store?.latitude && store?.longitude ? [Number(store.longitude), Number(store.latitude)] : null),
    [store?.latitude, store?.longitude],
  );
  const maxKm = admin ? ADMIN_MAX_KM : STORE_MAX_KM;
  const canEdit = admin || !store?.delivery_zone_locked;

  // load saved zone
  useEffect(() => {
    if (!store) return;
    setKm(Math.min(Number(store.delivery_radius_km ?? 7), admin ? ADMIN_MAX_KM : STORE_MAX_KM));
    const ring = store.delivery_area?.coordinates?.[0] as LngLat[] | undefined;
    if (ring && ring.length >= 4) {
      setPts(ring.slice(0, -1));
      setMode('area');
    } else {
      setPts([]);
      setMode('radius');
    }
    setLocked(!!store.delivery_zone_locked);
    setDirty(false);
  }, [store, admin]);

  // build the map once
  useEffect(() => {
    if (!token || !center || !mapDiv.current || map.current) return;
    mapboxgl.accessToken = token;
    const m = new mapboxgl.Map({
      container: mapDiv.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center,
      zoom: 12,
      attributionControl: false,
    });
    map.current = m;
    m.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    new mapboxgl.Marker({ color: '#EA580C' }).setLngLat(center).addTo(m);
    m.on('load', () => {
      m.addSource('zone', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'zone-fill', type: 'fill', source: 'zone', paint: { 'fill-color': '#EA580C', 'fill-opacity': 0.18 } });
      m.addLayer({ id: 'zone-line', type: 'line', source: 'zone', paint: { 'line-color': '#EA580C', 'line-width': 2.5 } });
      m.addSource('pts', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      m.addLayer({ id: 'pts', type: 'circle', source: 'pts', paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-color': '#EA580C', 'circle-stroke-width': 3 } });
      setMapReady(true);
    });
    m.on('click', (e) => {
      if (modeRef.current !== 'area') return;
      setPts((p) => [...p, [e.lngLat.lng, e.lngLat.lat]]);
      setDirty(true);
    });
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, center?.[0], center?.[1]]);

  // redraw zone
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady || !center) return;
    const zone = m.getSource('zone') as mapboxgl.GeoJSONSource | undefined;
    const dots = m.getSource('pts') as mapboxgl.GeoJSONSource | undefined;
    if (!zone || !dots) return;
    if (mode === 'radius') {
      zone.setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [circleRing(center[0], center[1], km)] } });
      dots.setData({ type: 'FeatureCollection', features: [] });
    } else {
      zone.setData(
        pts.length >= 3
          ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]]] } }
          : pts.length === 2
            ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }
            : { type: 'FeatureCollection', features: [] },
      );
      dots.setData({ type: 'FeatureCollection', features: pts.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } })) });
    }
    m.getCanvas().style.cursor = mode === 'area' && canEdit ? 'crosshair' : '';
  }, [mode, km, pts, mapReady, center, canEdit]);

  // fit the map to the radius when it changes
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady || !center || mode !== 'radius') return;
    const ring = circleRing(center[0], center[1], km, 16);
    const b = new mapboxgl.LngLatBounds(ring[0], ring[0]);
    ring.forEach((p) => b.extend(p));
    m.fitBounds(b, { padding: 30, duration: 300 });
  }, [km, mode, mapReady, center]);

  const tooFar = !admin && center && mode === 'area' && pts.some((p) => kmBetween(center, p) > STORE_MAX_KM);

  const save = useCallback(async () => {
    if (mode === 'area' && pts.length < 3) { toast.error('Πάτα τουλάχιστον 3 σημεία στον χάρτη'); return; }
    if (tooFar) { toast.error(`Η περιοχή δεν μπορεί να ξεπερνά τα ${STORE_MAX_KM} km από το κατάστημα`); return; }
    setSaving(true);
    const area = mode === 'area' ? { type: 'Polygon', coordinates: [[...pts, pts[0]]] } : null;
    const { error } = await supabase.rpc('store_set_delivery_zone' as any, {
      p_store_id: storeId,
      p_radius_km: km,
      p_area: area,
      p_locked: admin ? locked : null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Η περιοχή διανομής αποθηκεύτηκε');
    setDirty(false);
    qc.invalidateQueries({ queryKey: ['store-zone', storeId] });
    qc.invalidateQueries({ queryKey: ['admin-stores'] });
  }, [mode, pts, tooFar, km, admin, locked, storeId, qc]);

  if (isLoading) return <Card className="p-4"><Loader2 className="h-4 w-4 animate-spin" /></Card>;

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold flex items-center gap-2"><MapPinned className="h-4 w-4 text-orange-600" /> Περιοχή διανομής</h3>
          <p className="text-xs text-muted-foreground">Μέχρι πού κάνεις διανομή. Οι πελάτες εκτός περιοχής δεν μπορούν να παραγγείλουν.</p>
        </div>
        {store?.delivery_zone_locked && !admin && (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-[11px] font-medium"><Lock className="h-3 w-3" /> Από Fresh2GO</span>
        )}
      </div>

      {!center ? (
        <p className="text-sm text-amber-700">Το κατάστημα δεν έχει τοποθεσία στον χάρτη. Επικοινώνησε με τη Fresh2GO.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={mode === 'radius' ? 'default' : 'outline'} disabled={!canEdit} onClick={() => { setMode('radius'); setDirty(true); }}>
              <CircleIcon className="h-4 w-4 mr-1.5" /> Απόσταση (km)
            </Button>
            <Button type="button" variant={mode === 'area' ? 'default' : 'outline'} disabled={!canEdit} onClick={() => { setMode('area'); setDirty(true); }}>
              <Pencil className="h-4 w-4 mr-1.5" /> Σχεδίασε περιοχή
            </Button>
          </div>

          {mode === 'radius' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span>Διανομή έως</span>
                <span className="text-lg font-extrabold text-orange-600 tabular-nums">{km.toFixed(1).replace('.', ',')} km</span>
              </div>
              <Slider value={[km]} min={0.5} max={maxKm} step={0.5} disabled={!canEdit} onValueChange={(v) => { setKm(v[0]); setDirty(true); }} />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">Πάτα πάνω στον χάρτη γύρω από την περιοχή που εξυπηρετείς ({pts.length} σημεία).</p>
              <div className="flex gap-1">
                <Button type="button" size="sm" variant="outline" disabled={!canEdit || !pts.length} onClick={() => { setPts((p) => p.slice(0, -1)); setDirty(true); }}><Undo2 className="h-4 w-4" /></Button>
                <Button type="button" size="sm" variant="outline" disabled={!canEdit || !pts.length} onClick={() => { setPts([]); setDirty(true); }}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          )}

          <div ref={mapDiv} className="h-72 w-full overflow-hidden rounded-xl border" />
          {!token && <p className="text-xs text-muted-foreground">Φόρτωση χάρτη…</p>}
          {tooFar && <p className="text-xs text-red-600">Κάποιο σημείο είναι πάνω από {STORE_MAX_KM} km από το κατάστημα.</p>}

          {admin && (
            <label className="flex items-center justify-between rounded-lg border p-2.5 text-sm">
              <span className="flex items-center gap-2"><Lock className="h-4 w-4" /> Κλείδωμα (το κατάστημα δεν μπορεί να το αλλάξει)</span>
              <Switch checked={locked} onCheckedChange={(v) => { setLocked(v); setDirty(true); }} />
            </label>
          )}

          {canEdit && (
            <Button type="button" className="w-full bg-orange-600 hover:bg-orange-700" disabled={saving || !dirty} onClick={save}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />} Αποθήκευση περιοχής
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
