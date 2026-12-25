import { useState } from 'react';
import { ImageDown, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

// Photos for items that had none (same Wolt photos, copied into our storage too).
const FILL = [
  { item_id: '6083c03e-0646-49c6-9dc8-e337c1da9c4f', url: 'https://imageproxy.wolt.com/assets/6aa917783dafd31f4e87262b' },
  { item_id: '525b7e22-a975-4cd3-8cb8-ef658f058287', url: 'https://wolt-menu-images-cdn.wolt.com/menu-images/62679cda8ce11489f62cc0ea/36703c4a-1829-11ef-933c-9eebfdfdeed7_1omi8uupzvcak8psvkfrwiai16o6r5ozv.jpg' },
  { item_id: 'bc0e1f3b-2377-46aa-a2d3-f2974865fa3f', url: 'https://imageproxy.wolt.com/assets/690328deb6c62ee7dd11443d' },
  { item_id: '07a3b38c-b5a1-4885-b8e1-35513b34ff95', url: 'https://imageproxy.wolt.com/assets/690328e0b6c62ee7dd11443e' },
  { item_id: '623931ce-0d02-4490-8f81-4c1e925ed188', url: 'https://imageproxy.wolt.com/assets/6aff28950f84637c71716913' },
  { item_id: 'f67fb64e-444f-46b3-8ac2-9d28229592f1', url: 'https://imageproxy.wolt.com/assets/6904c939a917603c057b1e53' },
];

/** Copies menu photos hosted on Wolt into Fresh2GO storage (admin only). */
export default function ImportMenuPhotos() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      const { data, error } = await supabase.functions.invoke('import-menu-images', { body: { fill: FILL, stores: true } });
      if (error) throw error;
      const failed = Array.isArray(data?.failed) ? data.failed.length : 0;
      const msg = `Αντιγράφηκαν ${data?.copied ?? 0} από ${data?.found ?? 0} φωτογραφίες${failed ? ` · ${failed} απέτυχαν` : ''}`;
      setResult(msg);
      if (failed) toast.warning(msg);
      else toast.success(msg);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Αποτυχία';
      setResult(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-border/60">
      <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="font-semibold">Φωτογραφίες μενού στο Fresh2GO</p>
          <p className="text-sm text-muted-foreground">
            Αντιγράφει όσες φωτογραφίες πιάτων φορτώνονται από τη Wolt στον δικό μας αποθηκευτικό χώρο.
          </p>
          {result && <p className="text-sm mt-1">{result}</p>}
        </div>
        <Button onClick={run} disabled={busy} className="shrink-0">
          {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImageDown className="h-4 w-4 mr-2" />}
          Αντιγραφή φωτογραφιών
        </Button>
      </CardContent>
    </Card>
  );
}
