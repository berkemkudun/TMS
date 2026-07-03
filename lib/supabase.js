import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gngruahuxigzpjzswheg.supabase.co',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_Jx-txLaW3bU20w1vp8dYIQ_VAVoII_4'
);

export const USERS = ['MBB', 'ADY', 'BK', 'ECP'];
export const BUCKET = 'photos';

// Tekne bölümleri — kısaltma + tam ad
export const DECKS = [
  { code: 'MD', name: 'Main Deck (Ana Güverte)' },
  { code: 'LD', name: 'Lower Deck (Alt Güverte)' },
  { code: 'UD', name: 'Upper Deck (Üst Güverte)' },
  { code: 'FLYDECK', name: 'Flydeck' },
  { code: 'SUNDECK', name: 'Sundeck' },
  { code: 'BRIDGE', name: 'Bridge (Köprüüstü)' },
  { code: 'ER', name: 'Engine Room (Makine Dairesi)' },
  { code: 'GALLEY', name: 'Galley (Mutfak)' },
  { code: 'CREW', name: 'Crew Area (Mürettebat)' },
  { code: 'FOREDECK', name: 'Foredeck (Baş Güverte)' },
  { code: 'AFTDECK', name: 'Aft Deck (Kıç Güverte)' },
  { code: 'LAZARETTE', name: 'Lazarette' },
  { code: 'EXT', name: 'Exterior (Dış Cephe / Gövde)' },
];
export const deckName = (code) => DECKS.find((d) => d.code === code)?.name || code;
