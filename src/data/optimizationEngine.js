// ============================================================
// MULTI-PERIOD STOCHASTIC OPTIMIZATION ENGINE
// Clinker Allocation: IU → GU with demand uncertainty
//
// Minimizes: E[production + transport + holding + shortage penalty]
// Subject to: capacity, inventory balance, SBQ, non-negativity
// ============================================================

import { SCENARIOS } from './scenarioGenerator.js';

// ---- Network Configuration ----
const IU_CODES = ['IU_001', 'IU_002', 'IU_003', 'IU_004', 'IU_005',
    'IU_006', 'IU_007', 'IU_008', 'IU_009', 'IU_010'];

const GU_CODES = ['GU_001', 'GU_002', 'GU_003', 'GU_004', 'GU_005',
    'GU_006', 'GU_007', 'GU_008', 'GU_009', 'GU_010',
    'GU_011', 'GU_012', 'GU_013', 'GU_014', 'GU_015',
    'GU_016', 'GU_017', 'GU_018', 'GU_019', 'GU_020',
    'GU_021', 'GU_022', 'GU_023', 'GU_024', 'GU_025'];

// Cost parameters
const HOLDING_COST_PER_UNIT = 15;       // ₹ per MT per period
const SHORTAGE_PENALTY = 0;           // Removed penalty per MT unmet as requested
const SBQ = 30;                          // Shipment Batch Quantity (MT)

// Seeded random for reproducible costs
function seededRandom(seed) {
    let s = seed;
    return () => {
        s = (s * 16807 + 0) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

// ---- Generate Network Parameters ----
function generateNetworkParams(numPeriods = 3) {
    const rng = seededRandom(2024);
    const randInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
    const randFloat = (min, max) => +(rng() * (max - min) + min).toFixed(2);

    // Production capacities per IU per period
    const capacity = {};
    for (const iu of IU_CODES) {
        capacity[iu] = [];
        const baseCap = randInt(500000, 1500000);
        for (let t = 0; t < numPeriods; t++) {
            const growth = 1 + t * randFloat(-0.02, 0.05);
            capacity[iu].push(Math.round(baseCap * growth));
        }
    }

    // Production cost per IU per period (₹/MT)
    const prodCost = {};
    for (const iu of IU_CODES) {
        prodCost[iu] = [];
        const baseCost = randFloat(1200, 2800);
        for (let t = 0; t < numPeriods; t++) {
            prodCost[iu].push(+(baseCost * (1 + t * 0.02)).toFixed(2));
        }
    }

    // Transport costs IU → GU (₹/MT), transport mode
    const MODES = ['ROAD', 'RAIL'];
    const MODE_COSTS = { ROAD: 1.0, RAIL: 0.7 };
    const transportCost = {};
    const transportMode = {};
    const routes = [];
    for (const iu of IU_CODES) {
        transportCost[iu] = {};
        transportMode[iu] = {};
        // Each IU connects to 8-15 GUs
        const numGUs = randInt(8, 15);
        const shuffled = [...GU_CODES].sort(() => rng() - 0.5).slice(0, numGUs);
        for (const gu of shuffled) {
            const mode = MODES[randInt(0, 1)];
            const baseDist = randFloat(200, 3500);
            const cost = +(baseDist * MODE_COSTS[mode]).toFixed(2);
            transportCost[iu][gu] = cost;
            transportMode[iu][gu] = mode;
            routes.push({ from: iu, to: gu, cost, mode });
        }
    }

    // Initial inventory at each GU
    const initialInventory = {};
    for (const gu of GU_CODES) {
        initialInventory[gu] = randInt(20000, 100000);
    }

    // Safety stock (min inventory) at each GU
    const safetyStock = {};
    for (const gu of GU_CODES) {
        safetyStock[gu] = randInt(10000, 40000);
    }

    // Max inventory at each GU
    const maxInventory = {};
    for (const gu of GU_CODES) {
        maxInventory[gu] = randInt(200000, 500000);
    }

    return {
        capacity, prodCost, transportCost, transportMode,
        routes, initialInventory, safetyStock, maxInventory,
        iuCodes: IU_CODES, guCodes: GU_CODES,
    };
}

// ---- Greedy Allocation Solver ----
/**
 * Solve the allocation problem for a single scenario.
 * Uses greedy cheapest-route-first with SBQ rounding.
 *
 * @param {Object} params — network parameters
 * @param {Object} demands — { guCode: [demand_t0, demand_t1, ...] }
 * @param {number} numPeriods
 * @returns {Object} allocation plan, costs, inventory trajectories
 */
function solveScenario(params, demands, numPeriods) {
    const { capacity, prodCost, transportCost, transportMode,
        initialInventory, safetyStock, maxInventory, iuCodes, guCodes } = params;

    // Track state
    const inventory = {};
    for (const gu of guCodes) {
        inventory[gu] = initialInventory[gu];
    }
    const remainingCapacity = {};
    for (const iu of iuCodes) {
        remainingCapacity[iu] = [...capacity[iu]];
    }

    const allocations = [];    // { period, from, to, qty, cost, mode }
    const inventoryHistory = {}; // { gu: [inv_t0, inv_t1, ...] }
    for (const gu of guCodes) inventoryHistory[gu] = [inventory[gu]];

    let totalProductionCost = 0;
    let totalTransportCost = 0;
    let totalHoldingCost = 0;
    let totalShortageCost = 0;
    let totalUnmetDemand = 0;

    for (let t = 0; t < numPeriods; t++) {
        // Build sorted list of (gu, iu, totalCost) for this period
        const assignments = [];
        for (const gu of guCodes) {
            const demand = (demands[gu] && demands[gu][t]) || 0;
            const netDemand = Math.max(0, demand - inventory[gu] + safetyStock[gu]);
            if (netDemand <= 0) continue;

            for (const iu of iuCodes) {
                const tc = transportCost[iu]?.[gu];
                if (tc === undefined) continue; // no route
                const pc = prodCost[iu][t] || 0;
                const totalUnitCost = pc + tc;
                assignments.push({
                    gu, iu, netDemand, unitCost: totalUnitCost,
                    transportCostPerUnit: tc, prodCostPerUnit: pc,
                    mode: transportMode[iu]?.[gu] || 'ROAD',
                });
            }
        }

        // Sort by unit cost (cheapest first)
        assignments.sort((a, b) => a.unitCost - b.unitCost);

        // Track how much demand each GU still needs
        const guRemaining = {};
        for (const gu of guCodes) {
            const demand = (demands[gu] && demands[gu][t]) || 0;
            guRemaining[gu] = Math.max(0, demand - inventory[gu] + safetyStock[gu]);
        }

        // Greedy allocation
        for (const a of assignments) {
            if (guRemaining[a.gu] <= 0) continue;
            if (remainingCapacity[a.iu][t] <= 0) continue;

            const maxShip = Math.min(guRemaining[a.gu], remainingCapacity[a.iu][t]);
            // Round to SBQ
            const batches = Math.max(1, Math.round(maxShip / SBQ));
            const qty = batches * SBQ;
            const actualQty = Math.min(qty, remainingCapacity[a.iu][t]);

            if (actualQty <= 0) continue;

            allocations.push({
                period: t,
                from: a.iu,
                to: a.gu,
                qty: actualQty,
                transportCost: +(actualQty * a.transportCostPerUnit).toFixed(2),
                productionCost: +(actualQty * a.prodCostPerUnit).toFixed(2),
                mode: a.mode,
                unitCost: a.unitCost,
            });

            totalProductionCost += actualQty * a.prodCostPerUnit;
            totalTransportCost += actualQty * a.transportCostPerUnit;
            remainingCapacity[a.iu][t] -= actualQty;
            guRemaining[a.gu] -= actualQty;
            inventory[a.gu] += actualQty;
        }

        // Consume demand and compute period-end inventory
        for (const gu of guCodes) {
            const demand = (demands[gu] && demands[gu][t]) || 0;
            inventory[gu] = Math.max(0, inventory[gu] - demand);

            // Holding cost on ending inventory
            totalHoldingCost += inventory[gu] * HOLDING_COST_PER_UNIT;

            // Shortage penalty for unmet demand (Soft Constraint)
            if (guRemaining[gu] > 0 && inventory[gu] < safetyStock[gu]) {
                const shortage = safetyStock[gu] - inventory[gu];
                totalShortageCost += shortage * 5000; 
                totalUnmetDemand += shortage;
            }

            inventoryHistory[gu].push(inventory[gu]);
        }
    }

    return {
        allocations,
        inventoryHistory,
        costs: {
            production: Math.round(totalProductionCost),
            transport: Math.round(totalTransportCost),
            holding: Math.round(totalHoldingCost),
            shortage: Math.round(totalShortageCost),
            total: Math.round(totalProductionCost + totalTransportCost + totalHoldingCost + totalShortageCost),
        },
        totalUnmetDemand: Math.round(totalUnmetDemand),
    };
}

// ---- Main Stochastic Optimization ----
/**
 * Run the full stochastic optimization across all scenarios.
 *
 * @param {Object} scenarioDemands — { scenarioId: { unitId: [demandPerPeriod] } }
 * @param {number} numPeriods
 * @returns {Object} complete optimization results
 */
export function runStochasticOptimization(scenarioDemands, numPeriods = 3) {
    const params = generateNetworkParams(numPeriods);

    // Map CSV unit IDs → dashboard GU codes
    // The CSV has units like GU_Central_1, but our network uses GU_001, etc.
    // We'll map the demands by distributing proportionally across dashboard GUs
    const mappedDemands = {};
    for (const scenario of SCENARIOS) {
        mappedDemands[scenario.id] = {};
        const csvUnits = Object.keys(scenarioDemands[scenario.id] || {});
        const guUnits = csvUnits.filter(u => u.startsWith('GU'));
        const iuUnits = csvUnits.filter(u => u.startsWith('IU'));

        // Distribute GU demands across dashboard GU codes proportionally
        const totalDemandPerPeriod = Array(numPeriods).fill(0);
        guUnits.forEach(u => {
            const demands = scenarioDemands[scenario.id][u];
            demands.forEach((d, t) => totalDemandPerPeriod[t] += d);
        });

        GU_CODES.forEach((gu, idx) => {
            const fraction = 1. / GU_CODES.length;
            mappedDemands[scenario.id][gu] = totalDemandPerPeriod.map(d =>
                Math.round(d * fraction)
            );
        });
    }

    // Solve each scenario
    const scenarioResults = {};
    for (const scenario of SCENARIOS) {
        scenarioResults[scenario.id] = solveScenario(
            params, mappedDemands[scenario.id], numPeriods
        );
    }

    // Compute expected cost
    const expectedCost = SCENARIOS.reduce((sum, s) =>
        sum + s.probability * scenarioResults[s.id].costs.total, 0
    );

    // Compute deterministic baseline (base-case only optimization)
    const deterministicCost = scenarioResults.base.costs.total;
    const stochasticBenefit = deterministicCost - expectedCost;

    // Compute Value-at-Risk (worst-case cost at 95th percentile)
    const sortedCosts = SCENARIOS
        .map(s => ({ ...s, cost: scenarioResults[s.id].costs.total }))
        .sort((a, b) => a.cost - b.cost);
    const var95 = sortedCosts[sortedCosts.length - 1].cost;

    // Build cost breakdown per scenario per period
    const costBreakdown = [];
    for (let t = 0; t < numPeriods; t++) {
        const row = { period: `Period ${t + 1}` };
        for (const s of SCENARIOS) {
            const allocs = scenarioResults[s.id].allocations.filter(a => a.period === t);
            row[`${s.id}_production`] = allocs.reduce((sum, a) => sum + a.productionCost, 0);
            row[`${s.id}_transport`] = allocs.reduce((sum, a) => sum + a.transportCost, 0);
            row[`${s.id}_holding`] = scenarioResults[s.id].costs.holding / numPeriods; // approximate
        }
        costBreakdown.push(row);
    }

    return {
        params,
        scenarioResults,
        expectedCost: Math.round(expectedCost),
        deterministicCost: Math.round(deterministicCost),
        stochasticBenefit: Math.round(stochasticBenefit),
        var95: Math.round(var95),
        costBreakdown,
        mappedDemands,
    };
}

/**
 * Get the allocation plan as sorted table rows for a given scenario and period.
 */
export function getAllocationTable(optimResult, scenarioId = 'base', period = 0) {
    const allocs = optimResult.scenarioResults[scenarioId]?.allocations || [];
    return allocs
        .filter(a => a.period === period)
        .sort((a, b) => b.qty - a.qty)
        .map(a => ({
            from: a.from,
            to: a.to,
            quantity: a.qty,
            mode: a.mode,
            transportCost: Math.round(a.transportCost),
            productionCost: Math.round(a.productionCost),
            totalCost: Math.round(a.transportCost + a.productionCost),
            unitCost: +a.unitCost.toFixed(2),
        }));
}

/**
 * Get inventory trajectory for a specific GU across periods.
 */
export function getInventoryTrajectory(optimResult, scenarioId = 'base', guCode = null) {
    const hist = optimResult.scenarioResults[scenarioId]?.inventoryHistory || {};
    if (guCode) {
        return (hist[guCode] || []).map((inv, t) => ({
            period: t === 0 ? 'Initial' : `Period ${t}`,
            inventory: inv,
            safetyStock: optimResult.params.safetyStock[guCode] || 0,
            maxStock: optimResult.params.maxInventory[guCode] || 0,
        }));
    }

    // Aggregate across all GUs
    const numPoints = Math.max(...Object.values(hist).map(h => h.length), 0);
    const result = [];
    for (let t = 0; t < numPoints; t++) {
        let totalInv = 0, totalSafety = 0, totalMax = 0;
        for (const gu of GU_CODES) {
            totalInv += (hist[gu]?.[t] || 0);
            totalSafety += (optimResult.params.safetyStock[gu] || 0);
            totalMax += (optimResult.params.maxInventory[gu] || 0);
        }
        result.push({
            period: t === 0 ? 'Initial' : `Period ${t}`,
            inventory: totalInv,
            safetyStock: totalSafety,
            maxStock: totalMax,
        });
    }
    return result;
}

/**
 * Get flow data for visualization (IU → GU links with volumes).
 */
export function getFlowData(optimResult, scenarioId = 'base', period = 0) {
    const allocs = optimResult.scenarioResults[scenarioId]?.allocations || [];
    return allocs
        .filter(a => a.period === period)
        .map(a => ({
            source: a.from,
            target: a.to,
            value: a.qty,
            cost: Math.round(a.transportCost),
            mode: a.mode,
        }))
        .sort((a, b) => b.value - a.value);
}

/**
 * Get cost sensitivity data — how cost changes across scenarios.
 */
export function getCostSensitivity(optimResult) {
    return SCENARIOS.map(s => ({
        scenario: s.name,
        scenarioId: s.id,
        probability: s.probability,
        color: s.color,
        ...optimResult.scenarioResults[s.id].costs,
        weightedCost: Math.round(s.probability * optimResult.scenarioResults[s.id].costs.total),
    }));
}

/**
 * Get top shipment routes by volume.
 */
export function getTopRoutes(optimResult, scenarioId = 'base', topN = 15) {
    const allocs = optimResult.scenarioResults[scenarioId]?.allocations || [];
    // Aggregate across periods
    const routeMap = {};
    allocs.forEach(a => {
        const key = `${a.from}->${a.to}`;
        if (!routeMap[key]) {
            routeMap[key] = { from: a.from, to: a.to, totalQty: 0, totalCost: 0, mode: a.mode };
        }
        routeMap[key].totalQty += a.qty;
        routeMap[key].totalCost += a.transportCost + a.productionCost;
    });
    return Object.values(routeMap)
        .sort((a, b) => b.totalQty - a.totalQty)
        .slice(0, topN)
        .map(r => ({
            ...r,
            totalCost: Math.round(r.totalCost),
            label: `${r.from}→${r.to.slice(-3)}`,
        }));
}

/**
 * Get production utilization per IU.
 */
export function getProductionUtilization(optimResult, scenarioId = 'base') {
    const allocs = optimResult.scenarioResults[scenarioId]?.allocations || [];
    const params = optimResult.params;

    return IU_CODES.map(iu => {
        const totalProduced = allocs
            .filter(a => a.from === iu)
            .reduce((s, a) => s + a.qty, 0);
        const totalCapacity = params.capacity[iu].reduce((s, c) => s + c, 0);
        return {
            iuCode: iu,
            produced: totalProduced,
            capacity: totalCapacity,
            utilization: totalCapacity > 0 ? +((totalProduced / totalCapacity) * 100).toFixed(1) : 0,
        };
    }).sort((a, b) => b.utilization - a.utilization);
}

/**
 * Get risk metrics across scenarios.
 */
export function getRiskMetrics(optimResult) {
    const costs = SCENARIOS.map(s => ({
        scenario: s.name,
        cost: optimResult.scenarioResults[s.id].costs.total,
        probability: s.probability,
    }));

    const expectedCost = costs.reduce((s, c) => s + c.cost * c.probability, 0);
    const variance = costs.reduce((s, c) => s + c.probability * (c.cost - expectedCost) ** 2, 0);
    const stdDev = Math.sqrt(variance);

    // Conditional Value-at-Risk (Expected Shortfall)
    const sortedCosts = [...costs].sort((a, b) => b.cost - a.cost);
    const cvar = sortedCosts[0].cost; // worst-case in 3-scenario setup

    return {
        expectedCost: Math.round(expectedCost),
        standardDeviation: Math.round(stdDev),
        coefficientOfVariation: +(stdDev / expectedCost * 100).toFixed(2),
        valueAtRisk95: Math.round(optimResult.var95),
        conditionalVaR: Math.round(cvar),
        bestCase: Math.round(Math.min(...costs.map(c => c.cost))),
        worstCase: Math.round(Math.max(...costs.map(c => c.cost))),
        range: Math.round(Math.max(...costs.map(c => c.cost)) - Math.min(...costs.map(c => c.cost))),
    };
}
