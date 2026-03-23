// ============================================
// Route Utilities — Real Road Routes via OSRM
// ============================================

/**
 * Convert degrees to radians
 */
function toRad(deg) { return deg * Math.PI / 180; }
function toDeg(rad) { return rad * 180 / Math.PI; }

/**
 * Haversine distance between two lat/lon points in km
 */
export function haversineDistance(p1, p2) {
    const R = 6371;
    const dLat = toRad(p2.lat - p1.lat);
    const dLon = toRad(p2.lon - p1.lon);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(p1.lat)) * Math.cos(toRad(p2.lat)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Calculate heading (bearing) from point p1 to p2 in degrees
 * @param {Array} p1 - [lat, lon]
 * @param {Array} p2 - [lat, lon]
 * @returns {number} heading in degrees (0 = north, 90 = east)
 */
export function getHeading(p1, p2) {
    const lat1 = toRad(p1[0]), lon1 = toRad(p1[1]);
    const lat2 = toRad(p2[0]), lon2 = toRad(p2[1]);
    const dLon = lon2 - lon1;
    const y = Math.sin(dLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) -
        Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Compute cumulative distances along a waypoint array
 */
function cumulativeDistances(waypoints) {
    const dists = [0];
    for (let i = 1; i < waypoints.length; i++) {
        const d = haversineDistance(
            { lat: waypoints[i - 1][0], lon: waypoints[i - 1][1] },
            { lat: waypoints[i][0], lon: waypoints[i][1] }
        );
        dists.push(dists[i - 1] + d);
    }
    return dists;
}

/**
 * Interpolate a position along a waypoint array at progress t (0–1).
 */
export function interpolateAlongRoute(waypoints, t) {
    if (waypoints.length < 2) return { position: waypoints[0] || [0, 0], segmentIndex: 0 };

    const clampedT = Math.max(0, Math.min(1, t));
    const dists = cumulativeDistances(waypoints);
    const totalDist = dists[dists.length - 1];
    const targetDist = clampedT * totalDist;

    let segIdx = 0;
    for (let i = 1; i < dists.length; i++) {
        if (dists[i] >= targetDist) {
            segIdx = i - 1;
            break;
        }
        segIdx = i - 1;
    }

    const segStart = dists[segIdx];
    const segEnd = dists[segIdx + 1] || segStart;
    const segLen = segEnd - segStart;
    const segT = segLen > 0 ? (targetDist - segStart) / segLen : 0;

    const p1 = waypoints[segIdx];
    const p2 = waypoints[segIdx + 1] || p1;

    return {
        position: [
            p1[0] + (p2[0] - p1[0]) * segT,
            p1[1] + (p2[1] - p1[1]) * segT,
        ],
        segmentIndex: segIdx,
    };
}

/**
 * Split waypoints into completed and remaining portions at progress t
 */
export function splitRouteAtProgress(waypoints, t) {
    const { position, segmentIndex } = interpolateAlongRoute(waypoints, t);
    const completed = [...waypoints.slice(0, segmentIndex + 1), position];
    const remaining = [position, ...waypoints.slice(segmentIndex + 1)];
    return { completed, remaining };
}

// ---- OSRM Routing ----

// In-memory route cache to avoid re-fetching
const routeCache = new Map();

/**
 * Simplify a polyline by keeping every Nth point (to reduce rendering load)
 */
function simplifyRoute(coords, maxPoints = 80) {
    if (coords.length <= maxPoints) return coords;
    const step = Math.ceil(coords.length / maxPoints);
    const result = [];
    for (let i = 0; i < coords.length; i += step) {
        result.push(coords[i]);
    }
    // Always include the last point
    if (result[result.length - 1] !== coords[coords.length - 1]) {
        result.push(coords[coords.length - 1]);
    }
    return result;
}

/**
 * Generate a fallback route that stays on land within India.
 * Instead of simple perpendicular offsets (which can cross the ocean),
 * intermediate points are pulled toward India's geographic center.
 */
function generateFallbackRoute(from, to, seed = 42) {
    const numPoints = 12;
    let s = seed;
    const rand = () => { s = (s * 16807 + 0) % 2147483647; return (s - 1) / 2147483646; };

    // India's approximate geographic center
    const CENTER_LAT = 23.5;
    const CENTER_LON = 80.0;

    // Determine how much to pull toward center based on coastal proximity
    // If the midpoint of the route is far from center, pull more toward land
    const midLat = (from.lat + to.lat) / 2;
    const midLon = (from.lon + to.lon) / 2;
    const distFromCenter = Math.sqrt((midLat - CENTER_LAT) ** 2 + (midLon - CENTER_LON) ** 2);
    // Pull factor: stronger for routes near coasts (far from center)
    const pullFactor = Math.min(0.35, distFromCenter * 0.03);

    const points = [[from.lat, from.lon]];
    for (let i = 1; i <= numPoints; i++) {
        const t = i / (numPoints + 1);
        let lat = from.lat + (to.lat - from.lat) * t;
        let lon = from.lon + (to.lon - from.lon) * t;

        // Pull toward India's center (bell-shaped: strongest at midpoint)
        const bell = Math.sin(t * Math.PI);
        lat += (CENTER_LAT - lat) * pullFactor * bell;
        lon += (CENTER_LON - lon) * pullFactor * bell;

        // Add small random jitter for natural look
        const jitter = (rand() - 0.5) * 0.3 * bell;
        lat += jitter;
        lon += jitter * 0.7;

        // Clamp to India's land bounds
        lat = Math.max(8.5, Math.min(35, lat));
        lon = Math.max(68, Math.min(97, lon));

        points.push([lat, lon]);
    }
    points.push([to.lat, to.lon]);
    return points;
}

/**
 * Fetch a real road route from the OSRM demo server.
 * Falls back to a curved line if the request fails.
 * 
 * @param {Object} from - { lat, lon }
 * @param {Object} to   - { lat, lon }
 * @param {number} seed - fallback seed
 * @returns {Promise<Array<[number, number]>>} array of [lat, lon] pairs
 */
export async function fetchRoute(from, to, seed = 42) {
    const cacheKey = `${from.lat.toFixed(4)},${from.lon.toFixed(4)}-${to.lat.toFixed(4)},${to.lon.toFixed(4)}`;

    if (routeCache.has(cacheKey)) {
        return routeCache.get(cacheKey);
    }

    try {
        // OSRM expects lon,lat order
        const baseUrl = import.meta.env.VITE_OSRM_URL || 'https://router.project-osrm.org/route/v1/driving';
        const url = `${baseUrl}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;

        // Add a 5-second timeout to avoid hanging forever
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const response = await fetch(url, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (!response.ok) throw new Error(`OSRM returned ${response.status}`);

        const data = await response.json();
        if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
            throw new Error('No route found');
        }

        // GeoJSON coordinates are [lon, lat], we need [lat, lon]
        const coords = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
        const simplified = simplifyRoute(coords, 80);

        routeCache.set(cacheKey, simplified);
        return simplified;
    } catch (err) {
        console.warn(`OSRM route failed for ${cacheKey}, using fallback:`, err.message);
        const fallback = generateFallbackRoute(from, to, seed);
        routeCache.set(cacheKey, fallback);
        return fallback;
    }
}

/**
 * Fetch routes for all shipments. Returns a map of shipmentId → waypoints.
 * Requests are batched with delays to respect OSRM rate limits.
 * 
 * @param {Array} shipments - array of shipment objects with from/to
 * @returns {Promise<Object>} map of id → [[lat,lon], ...]
 */
export async function fetchAllRoutes(shipments, onProgress) {
    const results = {};
    const batchSize = 5; // fetch 5 at a time to respect rate limits

    for (let i = 0; i < shipments.length; i += batchSize) {
        const batch = shipments.slice(i, i + batchSize);
        const promises = batch.map((s, idx) =>
            fetchRoute(s.from, s.to, i + idx + 17).then(route => {
                results[s.id] = route;
            })
        );
        await Promise.all(promises);

        // Report progress after each batch
        if (onProgress) onProgress(Math.min(i + batchSize, shipments.length));

        // Small delay between batches to avoid rate limiting
        if (i + batchSize < shipments.length) {
            await new Promise(resolve => setTimeout(resolve, 200));
        }
    }

    return results;
}
