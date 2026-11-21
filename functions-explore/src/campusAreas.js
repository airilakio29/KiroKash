/**
 * Student areas pre-crawled by the scheduled job so most searches hit the cache.
 * Coordinates are approximate campus/town centres; each crawl covers roughly a
 * 9 km square around its grid cell, so ±1 km accuracy is enough.
 * Add an area here to keep it warm (cost: ~25 Geoapify credits per refresh).
 */
export const CAMPUS_AREAS = [
  // Perak (matches the app's location presets)
  { name: 'Ipoh Old Town', latitude: 4.5975, longitude: 101.0901 },
  { name: 'Ipoh Canning Garden', latitude: 4.6050, longitude: 101.1150 },
  { name: 'Ipoh Meru Raya', latitude: 4.6642, longitude: 101.0745 },
  { name: 'UTP / Seri Iskandar', latitude: 4.3857, longitude: 100.9786 },
  { name: 'UTAR Kampar', latitude: 4.3394, longitude: 101.1430 },
  { name: 'UPSI Tanjung Malim', latitude: 3.6853, longitude: 101.5244 },
  // Klang Valley
  { name: 'UM / Bangsar', latitude: 3.1209, longitude: 101.6538 },
  { name: 'KL City Centre', latitude: 3.1466, longitude: 101.7110 },
  { name: 'UIAM Gombak', latitude: 3.2524, longitude: 101.7346 },
  { name: 'UPM Serdang', latitude: 2.9996, longitude: 101.7072 },
  { name: 'UKM Bangi', latitude: 2.9285, longitude: 101.7820 },
  { name: 'UNITEN Kajang', latitude: 2.9733, longitude: 101.7280 },
  { name: 'APU Bukit Jalil', latitude: 3.0553, longitude: 101.7005 },
  { name: 'Sunway / Monash / Taylor\'s', latitude: 3.0660, longitude: 101.6080 },
  { name: 'UiTM Shah Alam', latitude: 3.0698, longitude: 101.4990 },
  { name: 'UiTM Puncak Alam', latitude: 3.2210, longitude: 101.4570 },
  { name: 'MMU Cyberjaya', latitude: 2.9276, longitude: 101.6413 },
  { name: 'USIM Nilai', latitude: 2.8430, longitude: 101.7820 },
  // Northern
  { name: 'USM Penang', latitude: 5.3559, longitude: 100.3025 },
  { name: 'UUM Sintok', latitude: 6.4570, longitude: 100.5057 },
  { name: 'UniMAP Arau', latitude: 6.4600, longitude: 100.3540 },
  // East coast
  { name: 'UMT Kuala Terengganu', latitude: 5.4096, longitude: 103.0880 },
  { name: 'UMK Kota Bharu', latitude: 6.1650, longitude: 102.2860 },
  { name: 'UMPSA Gambang', latitude: 3.7230, longitude: 103.1230 },
  // Southern
  { name: 'UTeM Melaka', latitude: 2.3130, longitude: 102.3180 },
  { name: 'UTHM Batu Pahat', latitude: 1.8580, longitude: 103.0860 },
  { name: 'UTM Skudai', latitude: 1.5590, longitude: 103.6380 },
  // East Malaysia
  { name: 'UNIMAS Kota Samarahan', latitude: 1.4650, longitude: 110.4290 },
  { name: 'UMS Kota Kinabalu', latitude: 6.0330, longitude: 116.1230 }
];
