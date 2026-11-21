/**
 * Geo grid used to share crawl results between users.
 *
 * The world is split into square cells of CELL_DEGREES. Every user whose search
 * point falls in the same cell shares one cached Overpass crawl, so each area is
 * crawled at most once per cache TTL no matter how many people open Explore.
 *
 * Keep in sync with src/utils/geoCell.js (the client computes the same key when
 * a user suggests a deal for a place).
 */

export const CELL_DEGREES = 0.03; // ~3.3 km north-south
// Each crawl covers the cell plus this margin on every side (~2.8 km), so a user
// anywhere in the cell gets at least ~2.8 km of coverage in every direction.
export const CELL_CRAWL_MARGIN_DEGREES = 0.025;

export function isValidCoordinate(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function cellIndex(lat, lon) {
  return {
    row: Math.floor(lat / CELL_DEGREES),
    col: Math.floor(lon / CELL_DEGREES)
  };
}

export function cellKeyFromIndex(row, col) {
  return `${row}_${col}`;
}

export function getCellKey(lat, lon) {
  const { row, col } = cellIndex(lat, lon);
  return cellKeyFromIndex(row, col);
}

export function getCellCenter(lat, lon) {
  const { row, col } = cellIndex(lat, lon);
  return {
    latitude: Number(((row + 0.5) * CELL_DEGREES).toFixed(6)),
    longitude: Number(((col + 0.5) * CELL_DEGREES).toFixed(6))
  };
}

/** Bounding box crawled for the cell: { south, west, north, east }. */
export function getCellCrawlBox(lat, lon, margin = CELL_CRAWL_MARGIN_DEGREES) {
  const { row, col } = cellIndex(lat, lon);
  const round = (v) => Number(v.toFixed(5));
  return {
    south: round(Math.max(-90, row * CELL_DEGREES - margin)),
    west: round(Math.max(-180, col * CELL_DEGREES - margin)),
    north: round(Math.min(90, (row + 1) * CELL_DEGREES + margin)),
    east: round(Math.min(180, (col + 1) * CELL_DEGREES + margin))
  };
}

/** The cell containing the point plus its 8 neighbours. */
export function getNeighbourCellKeys(lat, lon) {
  const { row, col } = cellIndex(lat, lon);
  const keys = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      keys.push(cellKeyFromIndex(row + dr, col + dc));
    }
  }
  return keys;
}

export function distanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
