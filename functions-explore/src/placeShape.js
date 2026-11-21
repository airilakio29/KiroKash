/**
 * Shared shape of a crawled place: { type, id, lat, lon, tags }.
 * Only tags the client reads are kept, so each cell document stays well under 1 MiB.
 */

export const MAX_PLACES_PER_CELL = 500;

export const KEPT_TAGS = [
  'name', 'name:en', 'name:ms', 'brand', 'operator',
  'amenity', 'shop', 'cuisine',
  'study', 'workspace', 'internet_access', 'internet_access:fee', 'wifi',
  'halal', 'diet:halal', 'opening_hours',
  'addr:housenumber', 'addr:street', 'addr:suburb', 'addr:district',
  'addr:city', 'addr:postcode', 'addr:state'
];
