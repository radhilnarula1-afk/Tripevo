import { NextResponse } from 'next/server';

const ALLOWED_OSM_VALUES = new Set([
  'city',
  'town',
  'village',
  'hamlet',
  'island',
  'islet',
  'archipelago',
  'state',
  'province',
  'region',
  'country',
  'municipality',
  'borough',
  'suburb',
  'quarter',
  'resort',
  'national_park',
  'protected_area',
  'peak',
  'valley',
  'beach',
  'bay',
  'lake',
  'attraction',
  'viewpoint',
]);

const RANK_SCORE: Record<string, number> = {
  city: 100,
  country: 95,
  island: 90,
  town: 85,
  state: 80,
  province: 80,
  region: 75,
  national_park: 75,
  resort: 72,
  village: 70,
  beach: 68,
  valley: 65,
  peak: 65,
  municipality: 60,
  suburb: 55,
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    // Query Photon (OpenStreetMap-based worldwide prefix autocomplete, free & no API key needed)
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=14&lang=en`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) {
      return NextResponse.json({ results: [] });
    }

    const data = await res.json();
    const features = Array.isArray(data?.features) ? data.features : [];
    const qLower = q.toLowerCase();

    const seen = new Set<string>();
    const scored: { label: string; sub: string; lat?: number; lon?: number; score: number }[] = [];

    for (const f of features) {
      const p = f?.properties || {};
      const name = p.name;
      if (!name) continue;

      const osmVal = String(p.osm_value || p.type || '').toLowerCase();
      if (osmVal && !ALLOWED_OSM_VALUES.has(osmVal) && p.osm_key !== 'place' && p.osm_key !== 'tourism') {
        continue;
      }

      const regionParts = [p.state, p.country].filter(
        (v: any) => typeof v === 'string' && v.trim() && v.trim().toLowerCase() !== String(name).toLowerCase()
      );
      const label = regionParts.length > 0 ? `${name}, ${regionParts.join(', ')}` : String(name);
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : null;
      const lon = coords && typeof coords[0] === 'number' ? coords[0] : undefined;
      const lat = coords && typeof coords[1] === 'number' ? coords[1] : undefined;

      const nameLower = String(name).toLowerCase();
      const prefixBonus = nameLower.startsWith(qLower) ? 1000 : nameLower.includes(qLower) ? 300 : 0;
      const typeScore = RANK_SCORE[osmVal] ?? 40;

      const typeLabel = osmVal ? osmVal.replace(/_/g, ' ') : 'destination';

      scored.push({
        label,
        sub: `${typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1)}${p.country ? ` • ${p.country}` : ''}`,
        lat,
        lon,
        score: prefixBonus + typeScore,
      });
    }

    scored.sort((a, b) => b.score - a.score);

    return NextResponse.json({
      results: scored.slice(0, 8).map(({ label, sub, lat, lon }) => ({ label, sub, lat, lon })),
    });
  } catch (_) {
    return NextResponse.json({ results: [] });
  }
}
