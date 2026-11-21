/**
 * Location search via OpenStreetMap Nominatim.
 * Usage policy: at most 1 request per second, no autocomplete (search on
 * submit only), attribution shown in the UI.
 */

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
let lastRequestAt = 0;

export async function searchLocation(queryText) {
  const q = String(queryText || '').trim();
  if (q.length < 2) throw new Error('Type at least 2 characters.');

  const wait = lastRequestAt + 1100 - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();

  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: '1',
    addressdetails: '1',
    'accept-language': 'en'
  });
  const res = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) throw new Error('Location search is unavailable right now.');
  const results = await res.json();
  const hit = Array.isArray(results) ? results[0] : null;
  if (!hit) throw new Error(`No place found for "${q}".`);

  const address = hit.address || {};
  const area =
    address.suburb || address.neighbourhood || address.quarter || address.city_district ||
    address.town || address.city || address.village || address.county || address.state || q;
  const shortName = String(hit.display_name || q).split(',').slice(0, 2).join(',').trim();

  return {
    id: 'custom',
    name: shortName,
    area,
    latitude: Number(hit.lat),
    longitude: Number(hit.lon),
    zoom: 15
  };
}
