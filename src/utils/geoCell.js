/**
 * Client copy of the crawler's geo grid (functions-explore/src/geoCell.js).
 * Keep CELL_DEGREES identical on both sides: approved deal suggestions are
 * looked up by this key.
 */

export const CELL_DEGREES = 0.03;

export function getCellKey(lat, lon) {
  return `${Math.floor(lat / CELL_DEGREES)}_${Math.floor(lon / CELL_DEGREES)}`;
}
