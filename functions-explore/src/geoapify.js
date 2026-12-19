/**
 * Geoapify Places API source (fast, OpenStreetMap-based).
 * Free plan: 3,000 credits/day; 1 credit per 20 places, so one 500-place area
 * costs 25 credits. Requires attribution ("Powered by Geoapify") in the app.
 *
 * Features are converted to the same compact element shape the Overpass
 * crawler produces ({ type, id, lat, lon, tags }), so the client is unchanged.
 */

import { KEPT_TAGS, MAX_PLACES_PER_CELL } from './placeShape.js';

const GEOAPIFY_URL = 'https://api.geoapify.com/v2/places';

export const GEOAPIFY_CATEGORIES = [
  'catering.restaurant',
  'catering.cafe',
  'catering.fast_food',
  'catering.food_court'
];

const FOOD_AMENITIES = new Set(['cafe', 'restaurant', 'fast_food', 'food_court']);
const EXCLUDED_SHOPS = new Set([
  'convenience',
  'supermarket',
  'general',
  'department_store',
  'kiosk',
  'mall',
  'bakery',
  'pastry',
  'confectionery',
  'ice_cream',
  'chocolate'
]);
const EXCLUDED_GEOAPIFY_CATEGORIES = [
  'commercial.supermarket',
  'commercial.convenience',
  'commercial.food_and_drink.bakery',
  'commercial.food_and_drink.ice_cream_and_dessert',
  'catering.ice_cream',
  'catering.cafe.dessert',
  'catering.cafe.ice_cream',
  'catering.cafe.donut',
  'catering.cafe.crepe',
  'catering.cafe.waffle',
  'catering.cafe.cake'
];
const EXCLUDED_CUISINE_ONLY_RE = /^(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya)(;(\s)*(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya))*$/i;

const OSM_TYPES = { n: 'node', w: 'way', r: 'relation', node: 'node', way: 'way', relation: 'relation' };

/** Maps Geoapify categories to the OSM amenity tag the client understands (coffee and food only). */
export function categoryToOsmTag(categories = []) {
  const has = (prefix) => categories.some((c) => c === prefix || c.startsWith(`${prefix}.`));
  if (has('catering.restaurant')) return { amenity: 'restaurant' };
  if (has('catering.fast_food')) return { amenity: 'fast_food' };
  if (has('catering.food_court')) return { amenity: 'food_court' };
  if (has('catering.cafe')) return { amenity: 'cafe' };
  return {};
}

/** Converts one GeoJSON feature to a compact element, or null if unusable. */
export function featureToElement(feature) {
  const p = feature?.properties || {};
  const raw = p.datasource?.raw || {};
  const osmType = OSM_TYPES[String(raw.osm_type || '').toLowerCase()];
  const osmId = Number(raw.osm_id);
  const lat = Number(p.lat ?? feature?.geometry?.coordinates?.[1]);
  const lon = Number(p.lon ?? feature?.geometry?.coordinates?.[0]);
  // Skip anything without an OpenStreetMap id: the app links each place to OSM.
  if (!osmType || !Number.isFinite(osmId) || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  // Skip excluded Geoapify categories (supermarkets, convenience stores, dessert/ice-cream/bakery shops)
  const rawCats = Array.isArray(p.categories) ? p.categories : [];
  if (
    rawCats.some((c) =>
      EXCLUDED_GEOAPIFY_CATEGORIES.some((ex) => c === ex || c.startsWith(`${ex}.`))
    )
  ) {
    return null;
  }

  const merged = {
    ...categoryToOsmTag(p.categories),
    ...raw,
    name: raw.name || p.name,
    'addr:housenumber': raw['addr:housenumber'] || p.housenumber,
    'addr:street': raw['addr:street'] || p.street,
    'addr:suburb': raw['addr:suburb'] || p.suburb,
    'addr:district': raw['addr:district'] || p.district,
    'addr:city': raw['addr:city'] || p.city,
    'addr:postcode': raw['addr:postcode'] || p.postcode,
    'addr:state': raw['addr:state'] || p.state,
    opening_hours: raw.opening_hours || p.opening_hours,
    cuisine: raw.cuisine || p.catering?.cuisine
  };
  if (p.catering?.diet?.halal === true && !merged['diet:halal']) merged['diet:halal'] = 'yes';
  if (p.facilities?.internet_access === true && !merged.internet_access) merged.internet_access = 'yes';

  const tags = {};
  for (const key of KEPT_TAGS) {
    const value = merged[key];
    if (typeof value === 'string' && value.trim()) tags[key] = value.trim().slice(0, 160);
  }
  if (!tags.name && !tags['name:en'] && !tags['name:ms'] && !tags.brand) return null;
  // Coffee and food venues only (strictly exclude convenience stores, supermarkets, and dessert-only shops).
  const shop = (tags.shop || '').toLowerCase();
  const amenity = (tags.amenity || '').toLowerCase();
  const cuisine = (tags.cuisine || '').trim().toLowerCase();
  if (EXCLUDED_SHOPS.has(shop) || !FOOD_AMENITIES.has(amenity)) return null;
  if (cuisine && EXCLUDED_CUISINE_ONLY_RE.test(cuisine)) return null;

  return {
    type: osmType,
    id: osmId,
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    tags
  };
}

/**
 * Fetches up to 500 food places inside the box, nearest to the centre first.
 * Throws on any HTTP error (quota used up, bad key) so the caller can fall back.
 */
export async function fetchGeoapifyPlaces({
  apiKey,
  latitude,
  longitude,
  box,
  fetchImpl = globalThis.fetch,
  timeoutMs = 12000
}) {
  if (!apiKey) throw new Error('Geoapify key not configured');
  const params = new URLSearchParams({
    categories: GEOAPIFY_CATEGORIES.join(','),
    filter: `rect:${box.west},${box.south},${box.east},${box.north}`,
    bias: `proximity:${longitude},${latitude}`,
    limit: String(MAX_PLACES_PER_CELL),
    lang: 'en',
    apiKey
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${GEOAPIFY_URL}?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`Geoapify HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json.features)) throw new Error('Geoapify returned no features');
    const seen = new Set();
    const elements = [];
    for (const feature of json.features) {
      const el = featureToElement(feature);
      if (!el) continue;
      const key = `${el.type}/${el.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      elements.push(el);
    }
    return elements;
  } finally {
    clearTimeout(timer);
  }
}
