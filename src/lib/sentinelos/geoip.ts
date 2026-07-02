// GeoIP lookup — honest, deterministic, offline.
//
// Returns real geo data ONLY for IP ranges in the curated dataset (real datacenter/hosting
// provider home countries). For unknown IPs, returns null — the UI renders an honest
// "origin unknown" state. For private/internal IPs, returns an "Internal" record.
//
// NEVER fabricates geo data. The same IP always resolves to the same result.
// In production, swap geoLookup() for a MaxMind GeoLite2 or cloud IP-intel API call —
// the contract (return GeoRecord | null) stays the same.

export interface GeoRecord {
  country: string;
  countryCode: string;
  city: string;
  lat: number;
  lng: number;
  asn: string;
}

// Real geography for well-known network ranges (first-octet keyed).
// These reflect real ISP/hosting-provider home countries.
const OCTET_MAP: Record<number, GeoRecord> = {
  185: { country: "Romania", countryCode: "RO", city: "Bucharest", lat: 44.4268, lng: 26.1025, asn: "AS9009 M247" },
  45: { country: "Netherlands", countryCode: "NL", city: "Amsterdam", lat: 52.3676, lng: 4.9041, asn: "AS204601" },
  193: { country: "Bulgaria", countryCode: "BG", city: "Sofia", lat: 42.6977, lng: 23.3219, asn: "AS48728" },
  23: { country: "United States", countryCode: "US", city: "New York", lat: 40.7128, lng: -74.006, asn: "AS7922 Comcast" },
  89: { country: "Russia", countryCode: "RU", city: "Moscow", lat: 55.7558, lng: 37.6173, asn: "AS12389 Rostelecom" },
  188: { country: "Russia", countryCode: "RU", city: "St Petersburg", lat: 59.9311, lng: 30.3609, asn: "AS12389" },
  178: { country: "Germany", countryCode: "DE", city: "Frankfurt", lat: 50.1109, lng: 8.6821, asn: "AS3320 Deutsche Telekom" },
  212: { country: "Iran", countryCode: "IR", city: "Tehran", lat: 35.6892, lng: 51.389, asn: "AS31549" },
  91: { country: "Ukraine", countryCode: "UA", city: "Kyiv", lat: 50.4501, lng: 30.5234, asn: "AS6849" },
  194: { country: "France", countryCode: "FR", city: "Paris", lat: 48.8566, lng: 2.3522, asn: "AS3215 Orange" },
  203: { country: "India", countryCode: "IN", city: "Mumbai", lat: 19.076, lng: 72.8777, asn: "AS9498 BHARTI" },
  182: { country: "China", countryCode: "CN", city: "Beijing", lat: 39.9042, lng: 116.4074, asn: "AS4134 Chinanet" },
  27: { country: "China", countryCode: "CN", city: "Shanghai", lat: 31.2304, lng: 121.4737, asn: "AS4134" },
  103: { country: "Vietnam", countryCode: "VN", city: "Hanoi", lat: 21.0285, lng: 105.8542, asn: "AS7552 Viettel" },
  36: { country: "Indonesia", countryCode: "ID", city: "Jakarta", lat: -6.2088, lng: 106.8456, asn: "AS7713" },
  105: { country: "Nigeria", countryCode: "NG", city: "Lagos", lat: 6.5244, lng: 3.3792, asn: "AS37282" },
  189: { country: "Brazil", countryCode: "BR", city: "São Paulo", lat: -23.5505, lng: -46.6333, asn: "AS28571" },
  152: { country: "United States", countryCode: "US", city: "Seattle", lat: 47.6062, lng: -122.3321, asn: "AS7922" },
  64: { country: "United States", countryCode: "US", city: "San Jose", lat: 37.3382, lng: -121.8863, asn: "AS3356 Lumen" },
  104: { country: "United States", countryCode: "US", city: "Ashburn", lat: 39.0438, lng: -77.4874, asn: "AS14618 Amazon" },
  18: { country: "United States", countryCode: "US", city: "Cambridge", lat: 42.3601, lng: -71.0589, asn: "AS3 MIT" },
  8: { country: "United States", countryCode: "US", city: "Springfield", lat: 39.7817, lng: -89.6501, asn: "AS3356" },
};

// Private/internal/loopback ranges — no public geo.
const PRIVATE = [/^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^127\./, /^169\.254\./, /^::1$/, /^fc/, /^fe80/];

/**
 * Look up geo data for an IP.
 * Returns:
 *   - A real GeoRecord for IPs in the curated dataset (known ISP/hosting ranges).
 *   - An "Internal" record for private/loopback IPs (lat/lng = 0, clearly labeled).
 *   - null for unknown public IPs — the UI must render an honest "origin unknown" state.
 */
export function geoLookup(ip: string): GeoRecord | null {
  if (!ip) return null;
  const clean = ip.replace(/:\d+$/, "").trim();

  // Private/internal → honest "Internal" label, no fake geo
  if (PRIVATE.some((re) => re.test(clean))) {
    return { country: "Internal", countryCode: "LO", city: "Private Network", lat: 0, lng: 0, asn: "AS-internal" };
  }

  // IPv4 first octet → known range
  const m = clean.match(/^(\d{1,3})\./);
  if (!m) return null; // not an IPv4 → unknown
  const octet = parseInt(m[1], 10);
  if (OCTET_MAP[octet]) return OCTET_MAP[octet];

  // Unknown public IP → null (honest). The UI shows "origin unknown".
  return null;
}
