/**
 * Map & OpenStreetMap Configuration for KampusKash Explore
 * 
 * Centralized, configurable settings for Leaflet tiles, Overpass API mirrors,
 * search locations, and caching thresholds.
 */

// Supported campus map categories (coffee and food only)
export const MAP_CATEGORIES = [
  { id: 'Coffee/Cafe', label: 'Coffee/Cafe', color: '#8B5CF6' },
  { id: 'Restaurant', label: 'Restaurant', color: '#EF4444' },
  { id: 'Mamak', label: 'Mamak', color: '#F59E0B' }
];

// Toggle for live interactive Leaflet / OpenStreetMap map vs static fallback
export const USE_STATIC_MAP = false;

// CARTO Basemaps API Key (Configurable via environment variable VITE_CARTO_API_KEY)
const envCartoKey = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_CARTO_API_KEY)
  || (typeof process !== 'undefined' && process.env && process.env.VITE_CARTO_API_KEY)
  || '';

export const CARTO_API_KEY = envCartoKey;
export const USE_CARTO_SPLIT_TILES = Boolean(CARTO_API_KEY);

// Dark map base layer + crisp white labels strategy:
// - When VITE_CARTO_API_KEY is configured: CARTO dark_nolabels base + inverted light_only_labels overlay
//   (CARTO dark_all renders local street names in dark/black text; splitting labels produces pure #FFFFFF / #E4E4E7 labels).
// - When no CARTO API key is configured: OpenStreetMap raster tiles (zoom 0-19) in a dark Onyx tile pane
//   so streets, areas, and countries render crisp white without "API KEY REQUIRED" watermarks.
export const TILE_LAYER_FALLBACK = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_LAYER_URL = CARTO_API_KEY
  ? `https://{s}.basemaps.cartocdn.com/rastertiles/dark_nolabels/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`
  : TILE_LAYER_FALLBACK;
export const TILE_LABELS_URL = CARTO_API_KEY
  ? `https://{s}.basemaps.cartocdn.com/rastertiles/light_only_labels/{z}/{x}/{y}{r}.png?key=${CARTO_API_KEY}`
  : null;
export const TILE_ATTRIBUTION = CARTO_API_KEY
  ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>'
  : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

// Configurable Overpass API endpoints for real merchant discovery
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
];

// Default search radius: ~5 kilometers
export const DEFAULT_SEARCH_RADIUS_METERS = 5000;

// Client cache TTL for Overpass responses: 1 hour in ms
export const OVERPASS_CACHE_TTL_MS = 60 * 60 * 1000;

// Pre-configured student hubs and campus location presets
export const LOCATION_PRESETS = [
  {
    id: 'ipoh-center',
    name: 'Ipoh Old Town & Center',
    area: 'Old Town',
    latitude: 4.5975,
    longitude: 101.0901,
    zoom: 14,
    description: 'Heritage cafes, colonial shophouses, and central study spots'
  },
  {
    id: 'ipoh-greentown',
    name: 'Greentown Business & Campus',
    area: 'Greentown',
    latitude: 4.5988,
    longitude: 101.0935,
    zoom: 14,
    description: 'Commercial eateries, coffee spots, and modern restaurants'
  },
  {
    id: 'ipoh-canning',
    name: 'Canning Garden & Stadium',
    area: 'Canning Garden',
    latitude: 4.6050,
    longitude: 101.1150,
    zoom: 14,
    description: 'Neighborhood coffee bars, local restaurants, and cozy study cafes'
  },
  {
    id: 'ipoh-meru',
    name: 'Meru Raya Student Hub',
    area: 'Meru Raya',
    latitude: 4.6642,
    longitude: 101.0745,
    zoom: 13,
    description: 'Bus terminal dining, fast food, and spacious student workspaces'
  },
  {
    id: 'perak-utp',
    name: 'UTP / Seri Iskandar / Tronoh',
    area: 'Seri Iskandar',
    latitude: 4.3857,
    longitude: 100.9786,
    zoom: 13,
    description: 'Campus cafes, student restaurants, and local mamaks'
  }
];

export const DEFAULT_LOCATION = LOCATION_PRESETS[0];
