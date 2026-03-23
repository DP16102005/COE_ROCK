// ============================================
// MOCK DATA — Clinker Supply Chain
// Mirrors the 8 Excel sheets from the Streamlit app
// ============================================

// ---------- India Coordinates ----------
export const indiaCoordinates = {
    IU_001: { lat: 28.6139, lon: 77.2090, name: 'Delhi Plant' },
    IU_002: { lat: 19.0760, lon: 72.8777, name: 'Mumbai Plant' },
    IU_003: { lat: 12.9716, lon: 77.5946, name: 'Bangalore Plant' },
    IU_004: { lat: 13.0827, lon: 80.2707, name: 'Chennai Plant' },
    IU_005: { lat: 22.5726, lon: 88.3639, name: 'Kolkata Plant' },
    IU_006: { lat: 26.8467, lon: 80.9462, name: 'Lucknow Plant' },
    IU_007: { lat: 23.0225, lon: 72.5714, name: 'Ahmedabad Plant' },
    IU_008: { lat: 30.7333, lon: 76.7794, name: 'Chandigarh Plant' },
    IU_009: { lat: 26.9124, lon: 75.7873, name: 'Jaipur Plant' },
    IU_010: { lat: 18.5204, lon: 73.8567, name: 'Pune Plant' },
    GU_001: { lat: 28.7041, lon: 77.1025, name: 'Delhi GU' },
    GU_002: { lat: 19.2183, lon: 72.9781, name: 'Mumbai GU' },
    GU_003: { lat: 12.9716, lon: 77.5946, name: 'Bangalore GU' },
    GU_004: { lat: 13.0827, lon: 80.2707, name: 'Chennai GU' },
    GU_005: { lat: 22.5726, lon: 88.3639, name: 'Kolkata GU' },
    GU_006: { lat: 26.8467, lon: 80.9462, name: 'Lucknow GU' },
    GU_007: { lat: 23.0225, lon: 72.5714, name: 'Ahmedabad GU' },
    GU_008: { lat: 30.7333, lon: 76.7794, name: 'Chandigarh GU' },
    GU_009: { lat: 26.9124, lon: 75.7873, name: 'Jaipur GU' },
    GU_010: { lat: 18.5204, lon: 73.8567, name: 'Pune GU' },
    GU_011: { lat: 17.3850, lon: 78.4867, name: 'Hyderabad GU' },
    GU_012: { lat: 15.2993, lon: 74.1240, name: 'Goa GU' },
    GU_013: { lat: 25.5941, lon: 85.1376, name: 'Patna GU' },
    GU_014: { lat: 31.6330, lon: 74.8723, name: 'Amritsar GU' },
    GU_015: { lat: 30.0668, lon: 79.0193, name: 'Dehradun GU' },
    GU_016: { lat: 21.1458, lon: 79.0882, name: 'Nagpur GU' },
    GU_017: { lat: 26.1445, lon: 91.7362, name: 'Guwahati GU' },
    GU_018: { lat: 22.2587, lon: 71.1924, name: 'Bhavnagar GU' },
    GU_019: { lat: 23.2599, lon: 77.4126, name: 'Bhopal GU' },
    GU_020: { lat: 26.4499, lon: 80.3319, name: 'Kanpur GU' },
    GU_021: { lat: 22.3072, lon: 73.1812, name: 'Vadodara GU' },
    GU_022: { lat: 9.9312, lon: 76.2673, name: 'Kochi GU' },
    GU_023: { lat: 11.0168, lon: 76.9558, name: 'Coimbatore GU' },
    GU_024: { lat: 15.8497, lon: 74.4977, name: 'Belgaum GU' },
    GU_025: { lat: 19.9975, lon: 73.7898, name: 'Nashik GU' },
};

// ---------- IU/GU Type ----------
const iuCodes = ['IU_001', 'IU_002', 'IU_003', 'IU_004', 'IU_005', 'IU_006', 'IU_007', 'IU_008', 'IU_009', 'IU_010'];
const guCodes = ['GU_001', 'GU_002', 'GU_003', 'GU_004', 'GU_005', 'GU_006', 'GU_007', 'GU_008', 'GU_009', 'GU_010',
    'GU_011', 'GU_012', 'GU_013', 'GU_014', 'GU_015', 'GU_016', 'GU_017', 'GU_018', 'GU_019', 'GU_020',
    'GU_021', 'GU_022', 'GU_023', 'GU_024', 'GU_025'];

export const iuguType = [
    ...iuCodes.map(code => ({ iuguCode: code, plantType: 'IU' })),
    ...guCodes.map(code => ({ iuguCode: code, plantType: 'GU' })),
];

// ---------- Seeded Random ----------
function seededRandom(seed) {
    let s = seed;
    return () => {
        s = (s * 16807 + 0) % 2147483647;
        return (s - 1) / 2147483646;
    };
}
const rand = seededRandom(42);
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const randFloat = (min, max) => +(rand() * (max - min) + min).toFixed(2);

// ---------- Clinker Demand ----------
export const clinkerDemand = [];
const allCodes = [...iuCodes, ...guCodes];
for (const code of allCodes) {
    for (let t = 1; t <= 3; t++) {
        const baseDemand = code.startsWith('IU') ? randInt(80000, 350000) : randInt(30000, 200000);
        const seasonalFactor = t === 2 ? 1.15 : t === 3 ? 0.92 : 1.0;
        clinkerDemand.push({
            iuguCode: code,
            timePeriod: t,
            demand: Math.round(baseDemand * seasonalFactor),
        });
    }
}

// ---------- Clinker Capacity ----------
export const clinkerCapacity = [];
for (const iu of iuCodes) {
    const baseCapacity = randInt(200000, 600000);
    for (let t = 1; t <= 3; t++) {
        const growth = 1 + (t - 1) * randFloat(-0.05, 0.08);
        clinkerCapacity.push({
            iuCode: iu,
            timePeriod: t,
            capacity: Math.round(baseCapacity * growth),
        });
    }
}

// ---------- Production Cost ----------
export const productionCost = [];
for (const iu of iuCodes) {
    const baseCost = randFloat(800, 2500);
    for (let t = 1; t <= 3; t++) {
        const inflation = 1 + (t - 1) * 0.03;
        productionCost.push({
            iuCode: iu,
            timePeriod: t,
            productionCost: +(baseCost * inflation).toFixed(2),
        });
    }
}

// ---------- Logistics IU→GU ----------
const transportCodes = ['ROAD', 'RAIL'];
export const logisticsIUGU = [];
for (const iu of iuCodes) {
    // Each IU ships to 5-8 random GUs
    const numRoutes = randInt(5, 8);
    const shuffledGUs = [...guCodes].sort(() => rand() - 0.5).slice(0, numRoutes);
    for (const gu of shuffledGUs) {
        for (let t = 1; t <= 3; t++) {
            logisticsIUGU.push({
                fromIuCode: iu,
                toIuguCode: gu,
                timePeriod: t,
                transportCode: transportCodes[randInt(0, 1)],
                freightCost: randFloat(200, 3500),
                handlingCost: randFloat(50, 500),
            });
        }
    }
}

// ---------- IU/GU Constraints ----------
export const iuguConstraint = [];
for (const iu of iuCodes) {
    for (const gu of guCodes.slice(0, randInt(3, 6))) {
        for (let t = 1; t <= 3; t++) {
            iuguConstraint.push({
                iuCode: iu,
                guCode: gu,
                timePeriod: t,
                minQty: randInt(0, 5000),
                maxQty: randInt(50000, 200000),
            });
        }
    }
}

// ---------- Opening Stock ----------
export const iuguOpeningStock = [];
for (const code of allCodes) {
    for (let t = 1; t <= 3; t++) {
        iuguOpeningStock.push({
            iuguCode: code,
            timePeriod: t,
            openingStock: randInt(5000, 80000),
        });
    }
}

// ---------- Closing Stock ----------
export const iuguClosingStock = [];
for (const code of allCodes) {
    for (let t = 1; t <= 3; t++) {
        iuguClosingStock.push({
            iuguCode: code,
            timePeriod: t,
            closingStock: randInt(3000, 70000),
        });
    }
}

// ---------- Regional Mapping ----------
export const regions = {
    North: ['IU_001', 'IU_008', 'GU_001', 'GU_008', 'GU_014', 'GU_015'],
    South: ['IU_003', 'IU_004', 'GU_003', 'GU_004', 'GU_022', 'GU_023', 'GU_024'],
    East: ['IU_005', 'GU_005', 'GU_013', 'GU_017'],
    West: ['IU_002', 'IU_007', 'IU_010', 'GU_002', 'GU_007', 'GU_009', 'GU_018', 'GU_021', 'GU_025'],
    Central: ['IU_006', 'IU_009', 'GU_006', 'GU_010', 'GU_011', 'GU_012', 'GU_016', 'GU_019', 'GU_020'],
};

// ---------- Helper: aggregate by time period ----------
export function demandByPeriod() {
    const map = {};
    clinkerDemand.forEach(d => {
        if (!map[d.timePeriod]) map[d.timePeriod] = 0;
        map[d.timePeriod] += d.demand;
    });
    return [1, 2, 3].map(t => ({ period: `Period ${t}`, demand: map[t] || 0 }));
}

export function capacityByPeriod() {
    const map = {};
    clinkerCapacity.forEach(d => {
        if (!map[d.timePeriod]) map[d.timePeriod] = 0;
        map[d.timePeriod] += d.capacity;
    });
    return [1, 2, 3].map(t => ({ period: `Period ${t}`, capacity: map[t] || 0 }));
}

export function demandVsCapacityByPeriod() {
    const dMap = {}, cMap = {};
    clinkerDemand.forEach(d => { dMap[d.timePeriod] = (dMap[d.timePeriod] || 0) + d.demand; });
    clinkerCapacity.forEach(d => { cMap[d.timePeriod] = (cMap[d.timePeriod] || 0) + d.capacity; });
    return [1, 2, 3].map(t => ({
        period: `Period ${t}`,
        demand: dMap[t] || 0,
        capacity: cMap[t] || 0,
        utilization: cMap[t] ? +((dMap[t] / cMap[t]) * 100).toFixed(1) : 0,
    }));
}

export function totalDemand() {
    return clinkerDemand.reduce((s, d) => s + d.demand, 0);
}

export function totalCapacity() {
    return clinkerCapacity.reduce((s, d) => s + d.capacity, 0);
}

export function avgProductionCost() {
    const costs = productionCost.map(c => c.productionCost);
    return +(costs.reduce((s, c) => s + c, 0) / costs.length).toFixed(2);
}

export function avgFreightCost() {
    const costs = logisticsIUGU.map(l => l.freightCost);
    return +(costs.reduce((s, c) => s + c, 0) / costs.length).toFixed(2);
}

export function topIUsByCapacity(n = 5) {
    const map = {};
    clinkerCapacity.forEach(d => { map[d.iuCode] = (map[d.iuCode] || 0) + d.capacity; });
    return Object.entries(map)
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(([code, capacity]) => ({ code, capacity }));
}

export function topDemandLocations(period, n = 10) {
    return clinkerDemand
        .filter(d => d.timePeriod === period)
        .sort((a, b) => b.demand - a.demand)
        .slice(0, n);
}

export function demandByPlantType(period) {
    let iuDemand = 0, guDemand = 0;
    clinkerDemand
        .filter(d => d.timePeriod === period)
        .forEach(d => {
            if (d.iuguCode.startsWith('IU')) iuDemand += d.demand;
            else guDemand += d.demand;
        });
    return [
        { name: 'IU (Production)', value: iuDemand },
        { name: 'GU (Grinding)', value: guDemand },
    ];
}

export function demandTrends(topN = 10) {
    const totals = {};
    clinkerDemand.forEach(d => { totals[d.iuguCode] = (totals[d.iuguCode] || 0) + d.demand; });
    const topCodes = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, topN).map(e => e[0]);
    return topCodes.map(code => ({
        code,
        data: [1, 2, 3].map(t => {
            const entry = clinkerDemand.find(d => d.iuguCode === code && d.timePeriod === t);
            return { period: `P${t}`, demand: entry ? entry.demand : 0 };
        }),
    }));
}

export function demandHeatmapData(topN = 20) {
    const totals = {};
    clinkerDemand.forEach(d => { totals[d.iuguCode] = (totals[d.iuguCode] || 0) + d.demand; });
    const topCodes = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, topN).map(e => e[0]);
    return topCodes.map(code => {
        const row = { code };
        for (let t = 1; t <= 3; t++) {
            const entry = clinkerDemand.find(d => d.iuguCode === code && d.timePeriod === t);
            row[`P${t}`] = entry ? entry.demand : 0;
        }
        return row;
    });
}

export function capacityVsDemandScatter(period) {
    return iuCodes.map(iu => {
        const cap = clinkerCapacity.find(c => c.iuCode === iu && c.timePeriod === period);
        const dem = clinkerDemand.find(d => d.iuguCode === iu && d.timePeriod === period);
        const capacity = cap ? cap.capacity : 0;
        const demand = dem ? dem.demand : 0;
        const utilization = capacity ? +((demand / capacity) * 100).toFixed(1) : 0;
        return { iuCode: iu, capacity, demand, utilization };
    });
}

export function capacityBottlenecks(period) {
    return capacityVsDemandScatter(period)
        .map(d => ({ ...d, gap: d.demand - d.capacity }))
        .filter(d => d.gap > 0)
        .sort((a, b) => b.gap - a.gap);
}

export function capacityTrends() {
    return iuCodes.map(iu => {
        const periods = [1, 2, 3].map(t => {
            const c = clinkerCapacity.find(x => x.iuCode === iu && x.timePeriod === t);
            return { period: `P${t}`, capacity: c ? c.capacity : 0 };
        });
        const p1 = periods[0].capacity, p3 = periods[2].capacity;
        const changePct = p1 ? +(((p3 - p1) / p1) * 100).toFixed(1) : 0;
        return { iuCode: iu, periods, changePct };
    }).filter(d => Math.abs(d.changePct) > 5);
}

export function topLogisticsRoutes(period, n = 10) {
    return logisticsIUGU
        .filter(l => l.timePeriod === period)
        .map(l => ({ ...l, totalCost: +(l.freightCost + l.handlingCost).toFixed(2) }))
        .sort((a, b) => b.totalCost - a.totalCost)
        .slice(0, n);
}

export function transportModeAnalysis(period) {
    const map = {};
    logisticsIUGU
        .filter(l => l.timePeriod === period)
        .forEach(l => {
            if (!map[l.transportCode]) map[l.transportCode] = { cost: 0, count: 0 };
            map[l.transportCode].cost += l.freightCost + l.handlingCost;
            map[l.transportCode].count += 1;
        });
    return Object.entries(map).map(([code, v]) => ({
        name: code,
        totalCost: +v.cost.toFixed(2),
        routeCount: v.count,
    }));
}

export function logisticsRouteLines(period, n = 20) {
    return logisticsIUGU
        .filter(l => l.timePeriod === period)
        .map(l => ({ ...l, totalCost: l.freightCost + l.handlingCost }))
        .sort((a, b) => b.totalCost - a.totalCost)
        .slice(0, n)
        .filter(l => indiaCoordinates[l.fromIuCode] && indiaCoordinates[l.toIuguCode])
        .map(l => ({
            from: indiaCoordinates[l.fromIuCode],
            to: indiaCoordinates[l.toIuguCode],
            fromCode: l.fromIuCode,
            toCode: l.toIuguCode,
            cost: +l.totalCost.toFixed(2),
            transport: l.transportCode,
        }));
}

export function performanceScorecard() {
    return iuCodes.map(iu => {
        const caps = clinkerCapacity.filter(c => c.iuCode === iu);
        const dems = clinkerDemand.filter(d => d.iuguCode === iu);
        const costs = productionCost.filter(c => c.iuCode === iu);
        const avgCap = caps.reduce((s, c) => s + c.capacity, 0) / (caps.length || 1);
        const avgDem = dems.reduce((s, d) => s + d.demand, 0) / (dems.length || 1);
        const avgCost = costs.reduce((s, c) => s + c.productionCost, 0) / (costs.length || 1);
        const utilization = avgCap ? +((avgDem / avgCap) * 100).toFixed(1) : 0;
        return { iuCode: iu, capacity: Math.round(avgCap), demand: Math.round(avgDem), utilization, costPerUnit: +avgCost.toFixed(2) };
    }).filter(d => d.demand > 0);
}

export function performanceTrends() {
    return [1, 2, 3].map(t => {
        const periodDemand = clinkerDemand.filter(d => d.timePeriod === t).reduce((s, d) => s + d.demand, 0);
        const periodCapacity = clinkerCapacity.filter(c => c.timePeriod === t).reduce((s, c) => s + c.capacity, 0);
        const periodCost = productionCost.filter(c => c.timePeriod === t);
        const avgCost = periodCost.reduce((s, c) => s + c.productionCost, 0) / (periodCost.length || 1);
        const utilization = periodCapacity ? +((periodDemand / periodCapacity) * 100).toFixed(1) : 0;
        return { period: `Period ${t}`, utilization, avgCost: +avgCost.toFixed(2), demand: periodDemand };
    });
}

export function regionalAnalysis() {
    return Object.entries(regions).map(([regionName, plants]) => {
        const regionDemand = clinkerDemand
            .filter(d => plants.includes(d.iuguCode))
            .reduce((s, d) => s + d.demand, 0);
        const regionCapacity = clinkerCapacity
            .filter(c => plants.includes(c.iuCode))
            .reduce((s, c) => s + c.capacity, 0);
        const utilization = regionCapacity ? +((regionDemand / regionCapacity) * 100).toFixed(1) : 0;
        return {
            region: regionName,
            demand: regionDemand,
            capacity: regionCapacity,
            utilization,
            plantCount: plants.length,
        };
    });
}
