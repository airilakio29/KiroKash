import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  getCafes,
  getExplorePlaces,
  getVouchers,
  calculateDistanceKm,
  filterAndSortCafes,
  evaluateBudgetFit,
  isExcludedMapPlace,
  resolveMapCategory,
  ALLOWED_MAP_CATEGORIES,
  IPOH_CENTER
} from '../src/services/exploreService.js';
import {
  buildOverpassQuery,
  normalizeOsmElement,
  VERIFIED_OSM_FALLBACK_DATA
} from '../src/services/osmOverpassService.js';
import {
  LOCATION_PRESETS,
  DEFAULT_LOCATION,
  OVERPASS_ENDPOINTS,
  TILE_LAYER_URL,
  TILE_LAYER_FALLBACK,
  MAP_CATEGORIES
} from '../src/config/mapConfig.js';
import { buildCellOverpassQuery, compactElement } from '../functions-explore/src/placesCrawler.js';
import { GEOAPIFY_CATEGORIES, featureToElement } from '../functions-explore/src/geoapify.js';
import { isAllowedCrawledElement } from '../functions-explore/src/exploreHandlers.js';
import {
  startLocationWatch,
  formatLocationErrorMessage,
  queryGeolocationPermission,
  isSecureGeolocationContext,
  LOCATION_DENIED_MESSAGE
} from '../src/hooks/useUserLocation.js';
import fs from 'node:fs';

describe('Explore Service & Cafe Logic', () => {
  it('should fetch at least 12 cafes asynchronously with all required fields', async () => {
    const cafes = await getCafes();
    assert.ok(cafes.length >= 12, 'Must have at least 12 cafes');

    for (const cafe of cafes) {
      assert.ok(cafe.id, 'Cafe must have id');
      assert.ok(cafe.name, 'Cafe must have name');
      assert.ok(cafe.area, 'Cafe must have area');
      assert.ok(typeof cafe.latitude === 'number', 'Latitude must be number');
      assert.ok(typeof cafe.longitude === 'number', 'Longitude must be number');
      assert.ok(cafe.shortDescription, 'Must have shortDescription');
      assert.ok(cafe.category, 'Must have category');
      assert.ok(cafe.minBudget > 0, 'minBudget must be > 0');
      assert.ok(cafe.maxBudget >= cafe.minBudget, 'maxBudget >= minBudget');
      assert.ok(['budget', 'mid', 'premium'].includes(cafe.priceTier), 'priceTier valid');
      assert.ok(typeof cafe.rating === 'number', 'Rating must be number');
      assert.ok(cafe.openingHours, 'Must have openingHours');
      assert.ok(typeof cafe.hasWifi === 'boolean', 'hasWifi must be boolean');
      assert.ok(typeof cafe.hasStudySeating === 'boolean', 'hasStudySeating must be boolean');
      assert.ok(typeof cafe.xPercent === 'number' && cafe.xPercent >= 0 && cafe.xPercent <= 100, 'xPercent must be 0-100');
      assert.ok(typeof cafe.yPercent === 'number' && cafe.yPercent >= 0 && cafe.yPercent <= 100, 'yPercent must be 0-100');
    }
  });

  it('should fetch at least 8 vouchers linked to cafes with all required fields', async () => {
    const vouchers = await getVouchers();
    assert.ok(vouchers.length >= 8, 'Must have at least 8 vouchers');

    for (const voucher of vouchers) {
      assert.ok(voucher.id, 'Voucher must have id');
      assert.ok(voucher.cafeId, 'Voucher must have cafeId');
      assert.ok(voucher.title, 'Voucher must have title');
      assert.ok(voucher.discountType, 'Must have discountType');
      assert.ok(voucher.discountValue, 'Must have discountValue');
      assert.ok(voucher.code, 'Must have code');
      assert.ok(voucher.expiryDate, 'Must have expiryDate');
      assert.ok(voucher.terms, 'Must have terms');
      assert.ok(['active', 'expiring_soon', 'expired'].includes(voucher.status), 'status valid');
    }
  });

  it('should calculate realistic distance in km within Ipoh', () => {
    // Distance from center to Old Town cafe (~1-2km)
    const dist = calculateDistanceKm(IPOH_CENTER.latitude, IPOH_CENTER.longitude, 4.5968, 101.0776);
    assert.ok(dist >= 0 && dist < 15, `Distance ${dist}km is reasonable for Ipoh`);
  });

  it('should filter cafes by search query correctly', async () => {
    const cafes = await getCafes();
    const vouchers = await getVouchers();

    const filtered = filterAndSortCafes(cafes, { searchQuery: 'Old Town' }, vouchers);
    assert.ok(filtered.length > 0, 'Should find Old Town cafes');
    for (const c of filtered) {
      const match = c.name.includes('Old Town') || c.area === 'Old Town' || c.shortDescription.includes('Old Town');
      assert.ok(match, 'Cafe should match Old Town query');
    }
  });

  it('should filter cafes by budget preset and study friendly', async () => {
    const cafes = await getCafes();
    const vouchers = await getVouchers();

    const under10 = filterAndSortCafes(cafes, { budgetPreset: 'under10' }, vouchers);
    for (const c of under10) {
      assert.ok(c.minBudget <= 10, 'Min budget should be <= 10');
    }

    const studyOnly = filterAndSortCafes(cafes, { studyFriendly: true }, vouchers);
    for (const c of studyOnly) {
      assert.ok(c.hasWifi && c.hasStudySeating, 'Must have wifi and study seating');
    }
  });

  it('should evaluate budget suitability accurately against remaining food budget', () => {
    const cafe = { minBudget: 10, maxBudget: 20 };

    // Case 1: No food budget set
    const noBudget = evaluateBudgetFit(cafe, { hasBudget: false });
    assert.equal(noBudget.status, 'no_budget');

    // Case 2: Fits completely (remaining >= maxBudget)
    const fits = evaluateBudgetFit(cafe, { hasBudget: true, remaining: 50 });
    assert.equal(fits.status, 'fits');

    // Case 3: Tight (minBudget <= remaining < maxBudget)
    const tight = evaluateBudgetFit(cafe, { hasBudget: true, remaining: 15 });
    assert.equal(tight.status, 'tight');

    // Case 4: Over budget (remaining < minBudget)
    const over = evaluateBudgetFit(cafe, { hasBudget: true, remaining: 5 });
    assert.equal(over.status, 'over');

    // Case 5: OpenStreetMap venue with unlisted budget
    const osmCafe = { minBudget: null, maxBudget: null };
    const unlisted = evaluateBudgetFit(osmCafe, { hasBudget: true, remaining: 25 });
    assert.equal(unlisted.status, 'unspecified');
    assert.equal(unlisted.label, 'Budget not listed');
  });

  describe('Real OpenStreetMap Integration & Overpass API', () => {
    it('should configure valid OpenStreetMap tile and Overpass endpoints', () => {
      assert.ok(TILE_LAYER_URL.includes('{z}/{x}/{y}'), 'Must have standard tile template');
      assert.ok(TILE_LAYER_FALLBACK.includes('tile.openstreetmap.org'), 'Must provide fallback OpenStreetMap tile layer');
      const mapCfgSrc = fs.readFileSync(new URL('../src/config/mapConfig.js', import.meta.url), 'utf8');
      const cssSrc = fs.readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
      assert.ok(mapCfgSrc.includes('dark_nolabels') && mapCfgSrc.includes('light_only_labels'), 'CARTO dark mode must separate base from light_only_labels so street labels are white');
      assert.ok(cssSrc.includes('.explore-map-labels-pane') && cssSrc.includes('.explore-map-osm-dark-pane'), 'Dark map panes must render white labels over Onyx #09090B');
      assert.ok(OVERPASS_ENDPOINTS.length >= 2, 'Must have at least 2 fallback Overpass endpoints');
      assert.ok(LOCATION_PRESETS.length >= 4, 'Must include location presets');
      assert.ok(DEFAULT_LOCATION.latitude && DEFAULT_LOCATION.longitude, 'Default location set');
    });

    it('should build an Overpass QL query covering coffee and food venues only (no convenience stores)', () => {
      const q = buildOverpassQuery(4.5975, 101.0901, 5000);
      assert.ok(q.includes('amenity"="cafe"'), 'Must query cafes');
      assert.ok(q.includes('amenity"="restaurant"'), 'Must query restaurants');
      assert.ok(q.includes('amenity"="fast_food"'), 'Must query fast-food eateries');
      assert.ok(q.includes('amenity"="food_court"'), 'Must query food courts');
      assert.ok(!q.includes('convenience'), 'Must NOT query convenience stores');
      assert.ok(!q.includes('supermarket'), 'Must NOT query supermarkets');
      assert.ok(q.includes('out center 60 tags;'), 'Must query center coordinates and tags');
    });

    it('should normalize raw OpenStreetMap elements into Coffee/Cafe, Restaurant, or Mamak and hide convenience stores', () => {
      const rawNode = {
        type: 'node',
        id: 10066724691,
        lat: 4.5936701,
        lon: 101.0846702,
        tags: {
          name: 'Ipoh Bean Bar',
          amenity: 'cafe',
          cuisine: 'coffee_shop',
          internet_access: 'wlan',
          'addr:street': 'Jalan Yau Tet Shin',
          'addr:city': 'Ipoh'
        }
      };

      const normalized = normalizeOsmElement(rawNode, 4.5975, 101.0901);
      assert.ok(normalized, 'Should normalize element');
      assert.equal(normalized.id, 'osm-node-10066724691');
      assert.equal(normalized.name, 'Ipoh Bean Bar');
      assert.equal(normalized.category, 'Coffee/Cafe');
      assert.equal(normalized.hasWifi, true);
      assert.equal(normalized.source, 'openstreetmap');
      assert.equal(normalized.isPartner, false);
      // Data integrity constraints:
      assert.equal(normalized.rating, null, 'Must NOT invent fake rating');
      assert.equal(normalized.minBudget, null, 'Must NOT invent fake min budget');
      assert.equal(normalized.maxBudget, null, 'Must NOT invent fake max budget');
      assert.ok(normalized.distanceKm >= 0, 'Must calculate real distance');

      // Mamak detection
      const mamakNode = {
        type: 'node',
        id: 10066724692,
        lat: 4.599,
        lon: 101.094,
        tags: {
          name: 'Restoran Nasi Kandar Pelita',
          amenity: 'restaurant',
          cuisine: 'indian_muslim'
        }
      };
      const normalizedMamak = normalizeOsmElement(mamakNode, 4.5975, 101.0901);
      assert.equal(normalizedMamak.category, 'Mamak');

      // Convenience store must be dropped (returns null)
      const convNode = {
        type: 'node',
        id: 10066724693,
        lat: 4.599,
        lon: 101.094,
        tags: {
          name: '7-Eleven',
          shop: 'convenience'
        }
      };
      assert.equal(normalizeOsmElement(convNode, 4.5975, 101.0901), null, 'Convenience stores must be hidden');
    });

    it('should restrict map categories to Coffee/Cafe, Restaurant, Mamak and hide legacy convenience stores without crashing', () => {
      assert.deepEqual(ALLOWED_MAP_CATEGORIES, ['Coffee/Cafe', 'Restaurant', 'Mamak']);
      assert.deepEqual(MAP_CATEGORIES.map((c) => c.id), ['Coffee/Cafe', 'Restaurant', 'Mamak']);

      const mixedPlaces = [
        { id: '1', name: 'Bean Bar', category: 'Coffee/Cafe', latitude: 4.59, longitude: 101.08 },
        { id: '2', name: 'Village Kitchen', category: 'Restaurant', latitude: 4.59, longitude: 101.08 },
        { id: '3', name: 'Restoran Pelita Mamak', category: 'Mamak', latitude: 4.59, longitude: 101.08 },
        { id: '4', name: '7-Eleven Campus', category: 'Convenience Store', latitude: 4.59, longitude: 101.08 },
        { id: '5', name: 'FamilyMart', category: 'Convenience Store', tags: { shop: 'convenience' }, latitude: 4.59, longitude: 101.08 },
        { id: '6', name: 'Lotus Hypermarket', category: 'Supermarket', tags: { shop: 'supermarket' }, latitude: 4.59, longitude: 101.08 },
        { id: '7', name: 'Sweet Snow Dessert', category: 'Dessert', tags: { amenity: 'ice_cream' }, latitude: 4.59, longitude: 101.08 },
        { id: '8', name: 'Golden Pastry Shop', category: 'Bakery', tags: { shop: 'bakery' }, latitude: 4.59, longitude: 101.08 },
        null,
        {}
      ];

      assert.equal(isExcludedMapPlace(mixedPlaces[3]), true);
      assert.equal(resolveMapCategory(mixedPlaces[3]), null);
      assert.equal(isExcludedMapPlace(mixedPlaces[5]), true, 'Supermarket must be excluded');
      assert.equal(resolveMapCategory(mixedPlaces[5]), null, 'Supermarket must resolve to null');
      assert.equal(isExcludedMapPlace(mixedPlaces[6]), true, 'Dessert must be excluded');
      assert.equal(resolveMapCategory(mixedPlaces[6]), null, 'Dessert must resolve to null');
      assert.equal(isExcludedMapPlace(mixedPlaces[7]), true, 'Bakery must be excluded');
      assert.equal(resolveMapCategory(mixedPlaces[7]), null, 'Bakery must resolve to null');

      const defaultAll = filterAndSortCafes(mixedPlaces, { category: 'all' });
      assert.equal(defaultAll.length, 3, 'Default view must show all 3 allowed categories and hide convenience/supermarket/dessert/invalid entries');
      assert.deepEqual(defaultAll.map((p) => p.category).sort(), ['Coffee/Cafe', 'Mamak', 'Restaurant']);

      const onlyCoffee = filterAndSortCafes(mixedPlaces, { category: 'Coffee/Cafe' });
      assert.equal(onlyCoffee.length, 1);
      assert.equal(onlyCoffee[0].name, 'Bean Bar');

      const onlyRestaurant = filterAndSortCafes(mixedPlaces, { category: 'Restaurant' });
      assert.equal(onlyRestaurant.length, 1);
      assert.equal(onlyRestaurant[0].name, 'Village Kitchen');

      const onlyMamak = filterAndSortCafes(mixedPlaces, { category: 'Mamak' });
      assert.equal(onlyMamak.length, 1);
      assert.equal(onlyMamak[0].name, 'Restoran Pelita Mamak');

      // Backend crawler queries & guards exclude convenience stores, supermarkets, and dessert-only spots
      const cellQ = buildCellOverpassQuery({ south: 4.5, west: 101.0, north: 4.6, east: 101.1 });
      assert.ok(!cellQ.includes('convenience') && !cellQ.includes('supermarket') && !cellQ.includes('ice_cream'), 'Crawler Overpass query must exclude convenience, supermarket, and ice_cream');
      assert.ok(!GEOAPIFY_CATEGORIES.some((c) => c.includes('convenience') || c.includes('supermarket') || c.includes('ice_cream') || c.includes('dessert')), 'Geoapify categories must exclude convenience/supermarket/dessert');
      assert.equal(compactElement({ type: 'node', id: 1, lat: 4.5, lon: 101.0, tags: { name: '7E', shop: 'convenience' } }), null);
      assert.equal(compactElement({ type: 'node', id: 2, lat: 4.5, lon: 101.0, tags: { name: 'Tesco', shop: 'supermarket' } }), null);
      assert.equal(compactElement({ type: 'node', id: 3, lat: 4.5, lon: 101.0, tags: { name: 'Gelato Lab', amenity: 'cafe', cuisine: 'dessert;ice_cream' } }), null);
      assert.equal(isAllowedCrawledElement({ type: 'node', id: 1, lat: 4.5, lon: 101.0, tags: { name: '7E', shop: 'convenience' } }), false);
      assert.equal(isAllowedCrawledElement({ type: 'node', id: 2, lat: 4.5, lon: 101.0, tags: { name: 'Dessert House', amenity: 'cafe', cuisine: 'dessert' } }), false);
      assert.equal(featureToElement({ properties: { name: 'FamilyMart', categories: ['commercial.convenience'], lat: 4.5, lon: 101.0, datasource: { raw: { osm_type: 'n', osm_id: 99, shop: 'convenience' } } } }), null);
      assert.equal(featureToElement({ properties: { name: 'Baskin', categories: ['catering.cafe', 'catering.cafe.dessert'], lat: 4.5, lon: 101.0, datasource: { raw: { osm_type: 'n', osm_id: 100, amenity: 'cafe' } } } }), null);
      assert.equal(featureToElement({ properties: { name: 'Giant', categories: ['commercial.supermarket'], lat: 4.5, lon: 101.0, datasource: { raw: { osm_type: 'n', osm_id: 101, shop: 'supermarket' } } } }), null);
      assert.equal(normalizeOsmElement({ type: 'node', id: 102, lat: 4.5, lon: 101.0, tags: { name: 'Ice Cream Parlour', amenity: 'ice_cream' } }, 4.59, 101.09), null);
    });

    it('should fetch combined places distinguishing partners from OpenStreetMap businesses', async () => {
      const places = await getExplorePlaces();
      assert.ok(places.length >= 15, 'Combined places must include partner and OSM businesses');

      const partnerPlaces = places.filter((p) => p.isPartner);
      const osmPlaces = places.filter((p) => !p.isPartner && p.source === 'openstreetmap');

      assert.ok(partnerPlaces.length > 0, 'Must contain verified partner venues');
      assert.ok(osmPlaces.length > 0, 'Must contain real OpenStreetMap community venues');

      // Vouchers are only linked to verified partner venues, never automatically given to ordinary OSM places
      const vouchers = await getVouchers();
      const voucherCafeIds = new Set(vouchers.map((v) => v.cafeId));
      for (const osm of osmPlaces) {
        assert.ok(!voucherCafeIds.has(osm.id), 'Ordinary OSM places must not be given vouchers');
      }
    });

    it('should have authentic verified OpenStreetMap fallback places with accurate coordinates', () => {
      assert.ok(VERIFIED_OSM_FALLBACK_DATA.length >= 10, 'Must have at least 10 verified fallback places');
      for (const place of VERIFIED_OSM_FALLBACK_DATA) {
        assert.ok(place.osmId, 'Must have authentic OSM ID');
        assert.equal(place.source, 'openstreetmap');
        assert.equal(place.isPartner, false);
        assert.equal(place.rating, null);
        assert.equal(place.minBudget, null);
        assert.ok(place.latitude > 4.0 && place.latitude < 5.0, 'Must be in Perak region');
        assert.ok(place.longitude > 100.5 && place.longitude < 101.5, 'Must be in Perak region');
      }
    });

    it('should watch user location with enableHighAccuracy, clear watch on leave, and render blue dot + accuracy circle', () => {
      let capturedOptions = null;
      let clearedWatchId = null;
      let receivedPosition = null;
      const fakeGeo = {
        watchPosition(success, _error, opts) {
          capturedOptions = opts;
          success({
            coords: { latitude: 4.3857, longitude: 100.9786, accuracy: 18 },
            timestamp: 1700000000000
          });
          return 42;
        },
        clearWatch(id) {
          clearedWatchId = id;
        }
      };

      const stopWatch = startLocationWatch({
        geolocation: fakeGeo,
        onPosition: (pos) => { receivedPosition = pos; },
        onError: () => {}
      });

      assert.equal(capturedOptions?.enableHighAccuracy, true, 'Must watch with enableHighAccuracy: true');
      assert.deepEqual(receivedPosition, {
        latitude: 4.3857,
        longitude: 100.9786,
        accuracy: 18,
        heading: null,
        timestamp: 1700000000000
      });

      stopWatch();
      assert.equal(clearedWatchId, 42, 'Must call clearWatch with the active watchId when leaving the map');

      // Permission denied & unavailable produce the exact friendly dismissible toast message
      assert.equal(formatLocationErrorMessage({ code: 1 }), LOCATION_DENIED_MESSAGE);
      assert.equal(formatLocationErrorMessage({ code: 2 }), LOCATION_DENIED_MESSAGE);
      assert.equal(LOCATION_DENIED_MESSAGE, 'Turn on location to see where you are.');

      // Secure context helper allows HTTPS and localhost, rejects plain HTTP
      assert.equal(isSecureGeolocationContext({ location: { protocol: 'https:', hostname: 'kampuskash.vercel.app' } }), true);
      assert.equal(isSecureGeolocationContext({ location: { protocol: 'http:', hostname: 'localhost' } }), true);
      assert.equal(isSecureGeolocationContext({ isSecureContext: false, location: { protocol: 'http:', hostname: 'example.com' } }), false);

      // Verify ExploreMap & CSS define map-ready watch, userLocationPane above pins, 14px #3B82F6 dot,
      // pulsing scale(1->2.5) halo, accuracy circle, once-only first-fix center, and round Locate Me button
      const mapSrc = fs.readFileSync(new URL('../src/components/explore/ExploreMap.jsx', import.meta.url), 'utf8');
      const hookSrc = fs.readFileSync(new URL('../src/hooks/useUserLocation.js', import.meta.url), 'utf8');
      const cssSrc = fs.readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
      assert.ok(hookSrc.includes("permissions.query({ name: 'geolocation' })"), 'Must query geolocation permission where supported');
      assert.ok(mapSrc.includes('useUserLocation({ enabled: isMapReady })'), 'Must start watchPosition only after map loads');
      assert.ok(mapSrc.includes("createPane('userLocationPane')"), 'Blue dot must render in a dedicated pane above place pins');
      assert.ok(mapSrc.includes('hasCenteredOnUserRef'), 'Must center on user only once on first fix');
      assert.ok(mapSrc.includes('L.circle(latLng'), 'ExploreMap must draw GPS accuracy circle');
      assert.ok(mapSrc.includes('Locate Me'), 'ExploreMap must include Locate Me button');
      assert.ok(cssSrc.includes('width: 14px;') && cssSrc.includes('height: 14px;'), 'User dot must be 14px');
      assert.ok(cssSrc.includes('background: #3B82F6;'), 'User dot must be #3B82F6');
      assert.ok(cssSrc.includes('border: 2px solid #FFFFFF;'), 'User dot must have white 2px border');
      assert.ok(cssSrc.includes('rgba(59, 130, 246, 0.25)') && cssSrc.includes('scale(2.5)'), 'Pulsing halo must animate scale 1 to 2.5');
      assert.ok(cssSrc.includes('.map-locate-fab') && cssSrc.includes('background: #18181B;') && cssSrc.includes('color: #7C3AED;'), 'Round Locate Me FAB must use #18181B background and #7C3AED icon');
    });

    it('should handle navigator.permissions.query states (granted / prompt / denied)', async () => {
      const granted = await queryGeolocationPermission({ query: async () => ({ state: 'granted' }) });
      assert.equal(granted.state, 'granted');
      const denied = await queryGeolocationPermission({ query: async () => ({ state: 'denied' }) });
      assert.equal(denied.state, 'denied');
      const unsupported = await queryGeolocationPermission(null);
      assert.equal(unsupported.state, 'unsupported');
    });
  });
});
