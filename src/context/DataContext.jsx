import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import * as XLSX from 'xlsx';
import * as mock from '../data/mockData';

const DataContext = createContext(null);

// Column mapping: lowercase + trimmed keys from Excel → our camelCase keys
function normalizeRows(rows) {
    return rows.map(row => {
        const out = {};
        Object.keys(row).forEach(k => {
            out[k.trim()] = row[k];
        });
        return out;
    });
}

function mapDemand(rows) {
    return normalizeRows(rows).map(r => ({
        iuguCode: r['IUGU CODE'] || r['iugu code'] || r['IUGU_CODE'] || '',
        timePeriod: Number(r['TIME PERIOD'] || r['time period'] || r['TIME_PERIOD'] || 1),
        demand: Number(r['DEMAND'] || r['demand'] || 0),
    }));
}
function mapCapacity(rows) {
    return normalizeRows(rows).map(r => ({
        iuCode: r['IU CODE'] || r['iu code'] || r['IU_CODE'] || '',
        timePeriod: Number(r['TIME PERIOD'] || r['time period'] || 1),
        capacity: Number(r['CAPACITY'] || r['capacity'] || 0),
    }));
}
function mapProductionCost(rows) {
    return normalizeRows(rows).map(r => ({
        iuCode: r['IU CODE'] || r['iu code'] || '',
        timePeriod: Number(r['TIME PERIOD'] || r['time period'] || 1),
        productionCost: Number(r['PRODUCTION COST'] || r['production cost'] || 0),
    }));
}
function mapLogistics(rows) {
    return normalizeRows(rows).map(r => ({
        fromIuCode: r['FROM IU CODE'] || r['from iu code'] || '',
        toIuguCode: r['TO IUGU CODE'] || r['to iugu code'] || '',
        timePeriod: Number(r['TIME PERIOD'] || r['time period'] || 1),
        transportCode: r['TRANSPORT CODE'] || r['transport code'] || 'ROAD',
        freightCost: Number(r['FREIGHT COST'] || r['freight cost'] || 0),
        handlingCost: Number(r['HANDLING COST'] || r['handling cost'] || 0),
    }));
}
function mapType(rows) {
    return normalizeRows(rows).map(r => ({
        iuguCode: r['IUGU CODE'] || r['iugu code'] || '',
        plantType: r['PLANT TYPE'] || r['plant type'] || '',
    }));
}
function mapOpeningStock(rows) {
    return normalizeRows(rows).map(r => ({
        iuguCode: r['IUGU CODE'] || r['iugu code'] || '',
        timePeriod: Number(r['TIME PERIOD'] || r['time period'] || 1),
        openingStock: Number(r['OPENING STOCK'] || r['opening stock'] || 0),
    }));
}
function mapClosingStock(rows) {
    return normalizeRows(rows).map(r => ({
        iuguCode: r['IUGU CODE'] || r['iugu code'] || '',
        timePeriod: Number(r['TIME PERIOD'] || r['time period'] || 1),
        closingStock: Number(r['CLOSING STOCK'] || r['closing stock'] || 0),
    }));
}
function mapConstraints(rows) {
    return normalizeRows(rows).map(r => ({
        iuCode: r['IU CODE'] || r['iu code'] || '',
        guCode: r['GU CODE'] || r['gu code'] || '',
        timePeriod: Number(r['TIME PERIOD'] || r['time period'] || 1),
        minQty: Number(r['MIN QTY'] || r['min qty'] || 0),
        maxQty: Number(r['MAX QTY'] || r['max qty'] || 0),
    }));
}

const SHEET_MAP = {
    clinkerdemand: 'demand',
    clinkercapacity: 'capacity',
    productioncost: 'productionCost',
    logisticsiu: 'logistics',
    logisticiugu: 'logistics',
    logisticsiugu: 'logistics',
    iuguconstraint: 'constraints',
    iuguopeningstock: 'openingStock',
    iuguclosingstock: 'closingStock',
    iugutype: 'plantType',
};

function matchSheet(name) {
    const key = name.toLowerCase().replace(/[\s_\-]/g, '');
    for (const pattern in SHEET_MAP) {
        if (key.includes(pattern)) return SHEET_MAP[pattern];
    }
    return null;
}

export function DataProvider({ children }) {
    const [data, setData] = useState({
        demand: mock.clinkerDemand,
        capacity: mock.clinkerCapacity,
        productionCost: mock.productionCost,
        logistics: mock.logisticsIUGU,
        constraints: mock.iuguConstraint,
        openingStock: mock.iuguOpeningStock,
        closingStock: mock.iuguClosingStock,
        plantType: mock.iuguType,
    });
    const [uploadStatus, setUploadStatus] = useState('mock'); // 'mock' | 'loading' | 'loaded' | 'error'
    const [fileName, setFileName] = useState('');

    // Deterministic coordinate generator for unknown codes
    const getCoords = useCallback((code) => {
        if (mock.indiaCoordinates[code]) return mock.indiaCoordinates[code];

        // Generate random stable coordinates within India bounds
        // Lat: 10 to 32, Lon: 70 to 90 (India mainland)
        let seed = 0;
        for (let i = 0; i < code.length; i++) seed += code.charCodeAt(i);

        const seededRand = (s) => {
            const x = Math.sin(s) * 10000;
            return x - Math.floor(x);
        };

        const lat = 10 + seededRand(seed) * 22;
        const lon = 70 + seededRand(seed + 1) * 20;

        return {
            lat: +lat.toFixed(4),
            lon: +lon.toFixed(4),
            name: `${code} (Generated)`
        };
    }, []);

    const uploadFile = useCallback(async (file) => {
        setUploadStatus('loading');
        try {
            const buffer = await file.arrayBuffer();
            const wb = XLSX.read(buffer, { type: 'array' });

            const parsed = {};
            for (const sheetName of wb.SheetNames) {
                const category = matchSheet(sheetName);
                if (!category) continue;
                const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName]);
                switch (category) {
                    case 'demand': parsed.demand = mapDemand(rows); break;
                    case 'capacity': parsed.capacity = mapCapacity(rows); break;
                    case 'productionCost': parsed.productionCost = mapProductionCost(rows); break;
                    case 'logistics': parsed.logistics = mapLogistics(rows); break;
                    case 'constraints': parsed.constraints = mapConstraints(rows); break;
                    case 'openingStock': parsed.openingStock = mapOpeningStock(rows); break;
                    case 'closingStock': parsed.closingStock = mapClosingStock(rows); break;
                    case 'plantType': parsed.plantType = mapType(rows); break;
                }
            }

            setData(prev => ({ ...prev, ...parsed }));
            setFileName(file.name);
            setUploadStatus('loaded');
        } catch (err) {
            console.error('File parse error:', err);
            setUploadStatus('error');
        }
    }, []);

    const resetToMock = useCallback(() => {
        setData({
            demand: mock.clinkerDemand,
            capacity: mock.clinkerCapacity,
            productionCost: mock.productionCost,
            logistics: mock.logisticsIUGU,
            constraints: mock.iuguConstraint,
            openingStock: mock.iuguOpeningStock,
            closingStock: mock.iuguClosingStock,
            plantType: mock.iuguType,
        });
        setUploadStatus('mock');
        setFileName('');
    }, []);

    // Computed helpers that use current data
    const helpers = useMemo(() => ({
        totalDemand: () => data.demand.reduce((s, d) => s + d.demand, 0),
        totalCapacity: () => data.capacity.reduce((s, c) => s + c.capacity, 0),
        avgProductionCost: () => {
            const c = data.productionCost;
            return c.length ? +(c.reduce((s, x) => s + x.productionCost, 0) / c.length).toFixed(2) : 0;
        },
        avgFreightCost: () => {
            const l = data.logistics;
            return l.length ? +(l.reduce((s, x) => s + x.freightCost, 0) / l.length).toFixed(2) : 0;
        },
        iuCount: () => data.plantType.filter(p => p.plantType === 'IU').length,
        guCount: () => data.plantType.filter(p => p.plantType === 'GU').length,
        demandVsCapacityByPeriod: () => {
            const dMap = {}, cMap = {};
            data.demand.forEach(d => { dMap[d.timePeriod] = (dMap[d.timePeriod] || 0) + d.demand; });
            data.capacity.forEach(c => { cMap[c.timePeriod] = (cMap[c.timePeriod] || 0) + c.capacity; });
            const periods = [...new Set([...Object.keys(dMap), ...Object.keys(cMap)])].sort();
            return periods.map(t => ({
                period: `Period ${t}`,
                demand: dMap[t] || 0,
                capacity: cMap[t] || 0,
                utilization: cMap[t] ? +((dMap[t] / cMap[t]) * 100).toFixed(1) : 0,
            }));
        },
        topIUsByCapacity: (n = 5) => {
            const map = {};
            data.capacity.forEach(c => { map[c.iuCode] = (map[c.iuCode] || 0) + c.capacity; });
            return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n).map(([code, capacity]) => ({ code, capacity }));
        },
        topDemandLocations: (period, n = 10) => {
            return data.demand.filter(d => d.timePeriod === period).sort((a, b) => b.demand - a.demand).slice(0, n);
        },
        demandByPlantType: (period) => {
            let iu = 0, gu = 0;
            data.demand.filter(d => d.timePeriod === period).forEach(d => {
                if (d.iuguCode.startsWith('IU')) iu += d.demand; else gu += d.demand;
            });
            return [{ name: 'IU (Production)', value: iu }, { name: 'GU (Grinding)', value: gu }];
        },
        demandTrends: (topN = 8) => {
            const totals = {};
            data.demand.forEach(d => { totals[d.iuguCode] = (totals[d.iuguCode] || 0) + d.demand; });
            const topCodes = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, topN).map(e => e[0]);
            const periods = [...new Set(data.demand.map(d => d.timePeriod))].sort();
            return topCodes.map(code => ({
                code,
                data: periods.map(t => {
                    const e = data.demand.find(d => d.iuguCode === code && d.timePeriod === t);
                    return { period: `P${t}`, demand: e ? e.demand : 0 };
                }),
            }));
        },
        demandHeatmapData: (topN = 15) => {
            const totals = {};
            data.demand.forEach(d => { totals[d.iuguCode] = (totals[d.iuguCode] || 0) + d.demand; });
            const topCodes = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, topN).map(e => e[0]);
            const periods = [...new Set(data.demand.map(d => d.timePeriod))].sort();
            return topCodes.map(code => {
                const row = { code };
                periods.forEach(t => {
                    const e = data.demand.find(d => d.iuguCode === code && d.timePeriod === t);
                    row[`P${t}`] = e ? e.demand : 0;
                });
                return row;
            });
        },
        capacityVsDemandScatter: (period) => {
            const iuCodes = [...new Set(data.capacity.map(c => c.iuCode))];
            return iuCodes.map(iu => {
                const cap = data.capacity.find(c => c.iuCode === iu && c.timePeriod === period);
                const dem = data.demand.find(d => d.iuguCode === iu && d.timePeriod === period);
                const capacity = cap ? cap.capacity : 0;
                const demand = dem ? dem.demand : 0;
                return { iuCode: iu, capacity, demand, utilization: capacity ? +((demand / capacity) * 100).toFixed(1) : 0 };
            });
        },
        capacityBottlenecks: (period) => {
            return helpers.capacityVsDemandScatter(period).map(d => ({ ...d, gap: d.demand - d.capacity })).filter(d => d.gap > 0).sort((a, b) => b.gap - a.gap);
        },
        capacityTrends: () => {
            const iuCodes = [...new Set(data.capacity.map(c => c.iuCode))];
            const periods = [...new Set(data.capacity.map(c => c.timePeriod))].sort();
            return iuCodes.map(iu => {
                const pData = periods.map(t => {
                    const c = data.capacity.find(x => x.iuCode === iu && x.timePeriod === t);
                    return { period: `P${t}`, capacity: c ? c.capacity : 0 };
                });
                const first = pData[0]?.capacity || 0;
                const last = pData[pData.length - 1]?.capacity || 0;
                const changePct = first ? +(((last - first) / first) * 100).toFixed(1) : 0;
                return { iuCode: iu, periods: pData, changePct };
            }).filter(d => Math.abs(d.changePct) > 5);
        },
        topLogisticsRoutes: (period, n = 10) => {
            return data.logistics.filter(l => l.timePeriod === period).map(l => ({ ...l, totalCost: +(l.freightCost + l.handlingCost).toFixed(2) })).sort((a, b) => b.totalCost - a.totalCost).slice(0, n);
        },
        transportModeAnalysis: (period) => {
            const map = {};
            data.logistics.filter(l => l.timePeriod === period).forEach(l => {
                if (!map[l.transportCode]) map[l.transportCode] = { cost: 0, count: 0 };
                map[l.transportCode].cost += l.freightCost + l.handlingCost;
                map[l.transportCode].count += 1;
            });
            return Object.entries(map).map(([name, v]) => ({ name, totalCost: +v.cost.toFixed(2), routeCount: v.count }));
        },
        logisticsRouteLines: (period, n = 20) => {
            return data.logistics.filter(l => l.timePeriod === period).map(l => ({ ...l, totalCost: l.freightCost + l.handlingCost })).sort((a, b) => b.totalCost - a.totalCost).slice(0, n)
                .filter(l => mock.indiaCoordinates[l.fromIuCode] && mock.indiaCoordinates[l.toIuguCode])
                .map(l => ({
                    from: mock.indiaCoordinates[l.fromIuCode], to: mock.indiaCoordinates[l.toIuguCode],
                    fromCode: l.fromIuCode, toCode: l.toIuguCode,
                    cost: +l.totalCost.toFixed(2), transport: l.transportCode,
                }));
        },
        performanceScorecard: () => {
            const iuCodes = [...new Set(data.capacity.map(c => c.iuCode))];
            return iuCodes.map(iu => {
                const caps = data.capacity.filter(c => c.iuCode === iu);
                const dems = data.demand.filter(d => d.iuguCode === iu);
                const costs = data.productionCost.filter(c => c.iuCode === iu);
                const avgCap = caps.reduce((s, c) => s + c.capacity, 0) / (caps.length || 1);
                const avgDem = dems.reduce((s, d) => s + d.demand, 0) / (dems.length || 1);
                const avgCost = costs.reduce((s, c) => s + c.productionCost, 0) / (costs.length || 1);
                return { iuCode: iu, capacity: Math.round(avgCap), demand: Math.round(avgDem), utilization: avgCap ? +((avgDem / avgCap) * 100).toFixed(1) : 0, costPerUnit: +avgCost.toFixed(2) };
            }).filter(d => d.demand > 0);
        },
        performanceTrends: () => {
            const periods = [...new Set(data.demand.map(d => d.timePeriod))].sort();
            return periods.map(t => {
                const pDem = data.demand.filter(d => d.timePeriod === t).reduce((s, d) => s + d.demand, 0);
                const pCap = data.capacity.filter(c => c.timePeriod === t).reduce((s, c) => s + c.capacity, 0);
                const pCosts = data.productionCost.filter(c => c.timePeriod === t);
                const avgCost = pCosts.length ? +(pCosts.reduce((s, c) => s + c.productionCost, 0) / pCosts.length).toFixed(2) : 0;
                return { period: `Period ${t}`, utilization: pCap ? +((pDem / pCap) * 100).toFixed(1) : 0, avgCost, demand: pDem };
            });
        },
        regionalAnalysis: () => mock.regionalAnalysis(),
        activeShipments: () => {
            const period1 = data.logistics.filter(l => l.timePeriod === 1);
            const vehiclePrefixes = ['MH', 'DL', 'KA', 'TN', 'GJ', 'RJ', 'UP', 'WB', 'AP', 'PB'];
            return period1.map((l, i) => {
                // Deterministic pseudo-random based on index
                const seed = ((i + 1) * 16807) % 2147483647;
                const pseudoRand = (seed - 1) / 2147483646;
                const pseudoRand2 = (((seed * 16807) % 2147483647) - 1) / 2147483646;
                const pseudoRand3 = ((((seed * 16807) % 2147483647) * 16807) % 2147483647 - 1) / 2147483646;
                const prefix = vehiclePrefixes[i % vehiclePrefixes.length];
                const num = String(Math.floor(pseudoRand3 * 9000) + 1000);

                return {
                    id: `SHP-${String(i + 1).padStart(4, '0')}`,
                    fromCode: l.fromIuCode,
                    toCode: l.toIuguCode,
                    from: getCoords(l.fromIuCode),
                    to: getCoords(l.toIuguCode),
                    transport: l.transportCode,
                    freightCost: l.freightCost,
                    progress: +(pseudoRand * 0.85 + 0.05).toFixed(3),
                    eta: `${Math.floor(pseudoRand2 * 46) + 2}h`,
                    status: pseudoRand2 > 0.15 ? 'on-time' : 'delayed',
                    vehicleNumber: `${prefix}-${String(Math.floor(pseudoRand2 * 90) + 10)}-${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + ((i * 7) % 26))}-${num}`,
                    weight: Math.floor(pseudoRand3 * 35 + 10),
                };
            });
        },
    }), [data, getCoords]);

    return (
        <DataContext.Provider value={{
            data,
            helpers,
            uploadFile,
            resetToMock,
            uploadStatus,
            fileName,
            coordinates: mock.indiaCoordinates // Note: components can still call getCoords if needed
        }}>
            {children}
        </DataContext.Provider>
    );
}

export function useData() {
    const ctx = useContext(DataContext);
    if (!ctx) throw new Error('useData must be used within DataProvider');
    return ctx;
}
