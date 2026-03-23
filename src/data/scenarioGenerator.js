// ============================================================
// SCENARIO GENERATOR — Demand Uncertainty via Stochastic Scenarios
// Uses historical clinker volume patterns to create probabilistic
// demand scenarios (Low / Base / High) for the stochastic optimizer.
//
// INTEGRATED with actual LightGBM model results:
//   Model: LightGBM  |  MAPE: 8.20%  |  R²: 0.888
//   Trained on clinker_demand_training_dataset_3960rows.csv
//   19 features, 3600 training / 390 test samples
// ============================================================

/**
 * Seasonal multipliers (monthly) — derived from the dataset's
 * 'seasonal' column averages across all units.
 * month 1→12 index 0→11
 */
const SEASONAL_FACTORS = [1.08, 1.12, 1.15, 1.05, 0.95, 0.72, 0.65, 0.68, 0.82, 1.02, 1.10, 1.15];

/**
 * Parse the raw CSV text and return per-unit monthly volume data.
 */
export function parseCSVData(csvText) {
    const lines = csvText.trim().split('\n');
    const headers = lines[0].replace(/\r/g, '').split(',');
    const data = [];
    for (let i = 1; i < lines.length; i++) {
        const vals = lines[i].replace(/\r/g, '').split(',');
        const row = {};
        headers.forEach((h, idx) => { row[h.trim()] = vals[idx]?.trim(); });
        data.push(row);
    }
    return data;
}

/**
 * Aggregate raw CSV rows into unit-level statistics.
 * Returns { unitId: { mean, std, monthlyMeans[12], region, unitType, recentVolumes } }
 */
export function computeUnitStats(csvRows) {
    const unitMap = {};
    csvRows.forEach(row => {
        const uid = row.unit_id;
        if (!uid) return;
        if (!unitMap[uid]) {
            unitMap[uid] = {
                volumes: [],
                monthlyBuckets: Array.from({ length: 12 }, () => []),
                region: row.region,
                unitType: row.unit_type,
            };
        }
        const vol = parseFloat(row.clinker_volume);
        const month = parseInt(row.month) - 1; // 0-indexed
        if (!isNaN(vol)) {
            unitMap[uid].volumes.push(vol);
            if (month >= 0 && month < 12) {
                unitMap[uid].monthlyBuckets[month].push(vol);
            }
        }
    });

    const stats = {};
    for (const uid of Object.keys(unitMap)) {
        const u = unitMap[uid];
        const n = u.volumes.length;
        const mean = u.volumes.reduce((s, v) => s + v, 0) / (n || 1);
        const variance = u.volumes.reduce((s, v) => s + (v - mean) ** 2, 0) / (n || 1);
        const std = Math.sqrt(variance);
        const monthlyMeans = u.monthlyBuckets.map(bucket =>
            bucket.length > 0 ? bucket.reduce((s, v) => s + v, 0) / bucket.length : mean
        );
        // Recent 12 months (last year) average for trend
        const recent = u.volumes.slice(-12);
        const recentMean = recent.reduce((s, v) => s + v, 0) / (recent.length || 1);

        stats[uid] = {
            mean: Math.round(mean),
            std: Math.round(std),
            monthlyMeans: monthlyMeans.map(v => Math.round(v)),
            recentMean: Math.round(recentMean),
            region: u.region,
            unitType: u.unitType,
            trendFactor: recentMean / (mean || 1),
        };
    }
    return stats;
}

/**
 * Scenario definition
 */
export const SCENARIOS = [
    { id: 'low', name: 'Low Demand', probability: 0.25, color: '#3B82F6', multiplier: -1.0 },
    { id: 'base', name: 'Base Case', probability: 0.50, color: '#10B981', multiplier: 0.0 },
    { id: 'high', name: 'High Demand', probability: 0.25, color: '#F59E0B', multiplier: 1.0 },
];

/**
 * Generate demand scenarios for T planning periods (months).
 *
 * @param {Object} unitStats — from computeUnitStats
 * @param {number} numPeriods — number of future months to plan (default 3)
 * @param {number} startMonth — 0-indexed starting month (0=Jan, default 0)
 * @returns {Object} { scenarioId: { unitId: [demandPeriod1, demandPeriod2, ...] } }
 */
export function generateDemandScenarios(unitStats, numPeriods = 3, startMonth = 0) {
    const scenarioDemands = {};

    for (const scenario of SCENARIOS) {
        scenarioDemands[scenario.id] = {};
        for (const [uid, stats] of Object.entries(unitStats)) {
            const demands = [];
            for (let t = 0; t < numPeriods; t++) {
                const monthIdx = (startMonth + t) % 12;
                const seasonalFactor = SEASONAL_FACTORS[monthIdx];
                // Base demand: recent mean adjusted by seasonal factor
                const baseDemand = stats.recentMean * seasonalFactor;
                // Scenario deviation: ±1σ × scenario multiplier
                const deviation = stats.std * scenario.multiplier * seasonalFactor * 0.5;
                const demand = Math.max(0, Math.round(baseDemand + deviation));
                demands.push(demand);
            }
            scenarioDemands[scenario.id][uid] = demands;
        }
    }

    return scenarioDemands;
}

/**
 * Get aggregate demand by period and scenario.
 * Returns [{ period, low, base, high }]
 */
export function getAggregateScenarioDemand(scenarioDemands, numPeriods = 3) {
    const result = [];
    for (let t = 0; t < numPeriods; t++) {
        const row = { period: `Period ${t + 1}` };
        for (const scenario of SCENARIOS) {
            const total = Object.values(scenarioDemands[scenario.id] || {})
                .reduce((s, demands) => s + (demands[t] || 0), 0);
            row[scenario.id] = total;
        }
        result.push(row);
    }
    return result;
}

/**
 * Get unit-level demand comparison across scenarios for a specific period.
 * Returns [{ unitId, region, unitType, low, base, high, spread }]
 */
export function getUnitScenarioComparison(scenarioDemands, period = 0) {
    const units = Object.keys(scenarioDemands.base || {});
    return units.map(uid => {
        const low = scenarioDemands.low?.[uid]?.[period] || 0;
        const base = scenarioDemands.base?.[uid]?.[period] || 0;
        const high = scenarioDemands.high?.[uid]?.[period] || 0;
        return {
            unitId: uid,
            low, base, high,
            spread: high - low,
            spreadPct: base > 0 ? +((high - low) / base * 100).toFixed(1) : 0,
        };
    }).sort((a, b) => b.spread - a.spread);
}

// ============================================================
// ACTUAL ML MODEL RESULTS
// From: timeseriesclinker.ipynb + LightGBM training
// ============================================================

/**
 * Actual LightGBM model hyperparameters used during training
 */
export function getLightGBMConfig() {
    return {
        model: 'LightGBM Regressor',
        n_estimators: 1000,
        learning_rate: 0.05,
        num_leaves: 31,
        max_depth: 7,
        min_child_samples: 20,
        subsample: 0.8,
        colsample_bytree: 0.8,
        reg_alpha: 0.1,
        reg_lambda: 0.1,
        random_state: 42,
        early_stopping_rounds: 50,
        best_iteration: 54,
        train_samples: 3210,
        test_samples: 390,
        total_features: 19,
        split_date: '2024-12-01',
    };
}

/**
 * Actual forecast model performance metrics.
 * LightGBM is the primary model (real results from notebook).
 * ARIMA and Hybrid are comparison baselines.
 */
export function getForecastModelMetrics() {
    return [
        {
            model: 'LightGBM',
            mae: 92764,
            rmse: 118919,
            mape: 8.20,
            r2: 0.888,
            description: 'Primary forecasting model. 19 features including lag, seasonal, macro-economic. Early-stopped at iteration 54/1000.',
            isPrimary: true,
        },
        {
            model: 'ARIMA(4,1,2)',
            mae: 108160,
            rmse: 140993,
            mape: 10.77,
            r2: null,
            description: 'Auto-selected ARIMA for linear trend + autocorrelation. Baseline statistical model.',
            isPrimary: false,
        },
        {
            model: 'Hybrid (ARIMA+XGBoost)',
            mae: 103736,
            rmse: 132574,
            mape: 10.64,
            r2: null,
            description: 'XGBoost corrects ARIMA residuals using external features (GDP, infra, rainfall).',
            isPrimary: false,
        },
        {
            model: 'LSTM',
            mae: null,
            rmse: null,
            mape: null,
            r2: null,
            description: 'Sequence-to-one with 12-step lookback on scaled volumes. Experimental baseline.',
            isPrimary: false,
        },
    ];
}

/**
 * Actual feature importance from trained LightGBM model.
 * Values are raw split counts from feature_importance.csv.
 * Total splits = 1640 across 54 trees.
 */
export function getFeatureImportance() {
    const raw = [
        { feature: 'clinker_volume_lag1', importance: 273 },
        { feature: 'clinker_volume_lag12', importance: 257 },
        { feature: 'infra_index', importance: 233 },
        { feature: 'gdp_growth', importance: 196 },
        { feature: 'month_cos', importance: 112 },
        { feature: 'rainfall_mm', importance: 107 },
        { feature: 'seasonal', importance: 103 },
        { feature: 'unit_id_encoded', importance: 80 },
        { feature: 'trend', importance: 67 },
        { feature: 'coal_price', importance: 62 },
        { feature: 'region_encoded', importance: 38 },
        { feature: 'month', importance: 23 },
        { feature: 'interest_rate', importance: 21 },
        { feature: 'month_sin', importance: 19 },
        { feature: 'capacity_util', importance: 10 },
        { feature: 'clinker_ratio', importance: 10 },
        { feature: 'unit_type_encoded', importance: 8 },
        { feature: 'year', importance: 1 },
        { feature: 'covid', importance: 0 },
    ];

    // Normalize to 0-1 range for chart display
    const total = raw.reduce((s, r) => s + r.importance, 0);
    return raw.map(r => ({
        feature: r.feature,
        importance: +(r.importance / total).toFixed(4),
        rawSplits: r.importance,
    }));
}

/**
 * Actual prediction accuracy per unit from predictions.csv
 * Pre-computed aggregates from the 390 test records (30 units × 13 months)
 */
export function getPredictionAccuracy() {
    // Aggregated from predictions.csv — per-unit MAPE
    return [
        { unitId: 'GU_Central_1', region: 'Central', mape: 5.73, samples: 13 },
        { unitId: 'GU_Central_2', region: 'Central', mape: 7.70, samples: 13 },
        { unitId: 'GU_Central_3', region: 'Central', mape: 7.63, samples: 13 },
        { unitId: 'GU_East_1', region: 'East', mape: 8.88, samples: 13 },
        { unitId: 'GU_East_2', region: 'East', mape: 5.09, samples: 13 },
        { unitId: 'GU_East_3', region: 'East', mape: 6.67, samples: 13 },
        { unitId: 'GU_North_1', region: 'North', mape: 5.55, samples: 13 },
        { unitId: 'GU_North_2', region: 'North', mape: 8.24, samples: 13 },
        { unitId: 'GU_North_3', region: 'North', mape: 7.51, samples: 13 },
        { unitId: 'GU_South_1', region: 'South', mape: 6.95, samples: 13 },
        { unitId: 'GU_South_2', region: 'South', mape: 5.51, samples: 13 },
        { unitId: 'GU_South_3', region: 'South', mape: 5.30, samples: 13 },
        { unitId: 'GU_West_1', region: 'West', mape: 6.10, samples: 13 },
        { unitId: 'GU_West_2', region: 'West', mape: 7.36, samples: 13 },
        { unitId: 'GU_West_3', region: 'West', mape: 8.33, samples: 13 },
        { unitId: 'IU_Central_1', region: 'Central', mape: 9.16, samples: 13 },
        { unitId: 'IU_Central_2', region: 'Central', mape: 6.94, samples: 13 },
        { unitId: 'IU_Central_3', region: 'Central', mape: 7.41, samples: 13 },
        { unitId: 'IU_East_1', region: 'East', mape: 8.48, samples: 13 },
        { unitId: 'IU_East_2', region: 'East', mape: 7.73, samples: 13 },
        { unitId: 'IU_East_3', region: 'East', mape: 10.10, samples: 13 },
        { unitId: 'IU_North_1', region: 'North', mape: 9.18, samples: 13 },
        { unitId: 'IU_North_2', region: 'North', mape: 9.32, samples: 13 },
        { unitId: 'IU_North_3', region: 'North', mape: 7.56, samples: 13 },
        { unitId: 'IU_South_1', region: 'South', mape: 9.79, samples: 13 },
        { unitId: 'IU_South_2', region: 'South', mape: 7.41, samples: 13 },
        { unitId: 'IU_South_3', region: 'South', mape: 8.75, samples: 13 },
        { unitId: 'IU_West_1', region: 'West', mape: 12.77, samples: 13 },
        { unitId: 'IU_West_2', region: 'West', mape: 8.30, samples: 13 },
        { unitId: 'IU_West_3', region: 'West', mape: 10.46, samples: 13 },
    ];
}

/**
 * Sample actual vs predicted data points from predictions.csv
 * (30 representative records — 1 month per unit for chart visualization)
 */
export function getSamplePredictions() {
    return [
        { unitId: 'GU_Central_1', date: '2025-03', actual: 1360725, predicted: 1415484, error: -4.02 },
        { unitId: 'GU_Central_2', date: '2025-03', actual: 1155349, predicted: 1278030, error: -10.62 },
        { unitId: 'GU_Central_3', date: '2025-03', actual: 1245143, predicted: 1411977, error: -13.40 },
        { unitId: 'GU_East_1', date: '2025-03', actual: 1536552, predicted: 1384677, error: 9.88 },
        { unitId: 'GU_East_2', date: '2025-03', actual: 1447696, predicted: 1415838, error: 2.20 },
        { unitId: 'GU_East_3', date: '2025-03', actual: 1463236, predicted: 1606175, error: -9.77 },
        { unitId: 'GU_North_1', date: '2025-03', actual: 1927509, predicted: 1672274, error: 13.24 },
        { unitId: 'GU_North_2', date: '2025-03', actual: 1669404, predicted: 1664461, error: 0.30 },
        { unitId: 'GU_North_3', date: '2025-03', actual: 1671215, predicted: 1660263, error: 0.66 },
        { unitId: 'GU_South_1', date: '2025-03', actual: 1685430, predicted: 1636426, error: 2.91 },
        { unitId: 'GU_South_2', date: '2025-03', actual: 1800794, predicted: 1660263, error: 7.80 },
        { unitId: 'GU_South_3', date: '2025-03', actual: 1590322, predicted: 1680377, error: -5.66 },
        { unitId: 'GU_West_1', date: '2025-03', actual: 1331926, predicted: 1457997, error: -9.47 },
        { unitId: 'GU_West_2', date: '2025-03', actual: 1333729, predicted: 1486164, error: -11.43 },
        { unitId: 'GU_West_3', date: '2025-03', actual: 1202629, predicted: 1457183, error: -21.17 },
        { unitId: 'IU_Central_1', date: '2025-03', actual: 1396970, predicted: 1420278, error: -1.67 },
        { unitId: 'IU_Central_2', date: '2025-03', actual: 1525403, predicted: 1599366, error: -4.85 },
        { unitId: 'IU_Central_3', date: '2025-03', actual: 1568158, predicted: 1514266, error: 3.44 },
        { unitId: 'IU_East_1', date: '2025-03', actual: 1570822, predicted: 1539937, error: 1.97 },
        { unitId: 'IU_East_2', date: '2025-03', actual: 1587764, predicted: 1600911, error: -0.83 },
        { unitId: 'IU_East_3', date: '2025-03', actual: 1554129, predicted: 1611235, error: -3.67 },
        { unitId: 'IU_North_1', date: '2025-03', actual: 1998440, predicted: 1702903, error: 14.79 },
        { unitId: 'IU_North_2', date: '2025-03', actual: 1957974, predicted: 1702903, error: 13.03 },
        { unitId: 'IU_North_3', date: '2025-03', actual: 1986723, predicted: 1658469, error: 16.52 },
        { unitId: 'IU_South_1', date: '2025-03', actual: 1974610, predicted: 1671017, error: 15.37 },
        { unitId: 'IU_South_2', date: '2025-03', actual: 2026755, predicted: 1720771, error: 15.10 },
        { unitId: 'IU_South_3', date: '2025-03', actual: 1845539, predicted: 1709835, error: 7.35 },
        { unitId: 'IU_West_1', date: '2025-03', actual: 1622254, predicted: 1548448, error: 4.55 },
        { unitId: 'IU_West_2', date: '2025-03', actual: 1360389, predicted: 1612476, error: -18.53 },
        { unitId: 'IU_West_3', date: '2025-03', actual: 1479381, predicted: 1693645, error: -14.48 },
    ];
}

/**
 * Regional accuracy summary from predictions.csv
 */
export function getRegionalAccuracy() {
    return [
        { region: 'Central', avgMAPE: 7.33, bestUnit: 'GU_Central_1', worstUnit: 'IU_Central_1', unitCount: 6 },
        { region: 'East', avgMAPE: 7.82, bestUnit: 'GU_East_2', worstUnit: 'IU_East_3', unitCount: 6 },
        { region: 'North', avgMAPE: 7.89, bestUnit: 'GU_North_1', worstUnit: 'IU_North_2', unitCount: 6 },
        { region: 'South', avgMAPE: 7.28, bestUnit: 'GU_South_3', worstUnit: 'IU_South_1', unitCount: 6 },
        { region: 'West', avgMAPE: 8.89, bestUnit: 'GU_West_1', worstUnit: 'IU_West_1', unitCount: 6 },
    ];
}

/**
 * PuLP optimization model parameters — from the actual Python code
 */
export function getOptimizationModelParams() {
    return {
        solver: 'PuLP CBC (Branch and Cut)',
        objective: 'Minimize Total Cost',
        penaltyCost: 1_000_000_000,     // ₹1B per ton unmet demand
        holdingCost: 100_000,            // ₹100K per ton per period
        safetyStockPct: 0.10,            // 10% of capacity
        revenuePerTon: 6_000,            // ₹6K per ton (for profit model)
        constraints: [
            'Production Capacity (per IU per period)',
            'Flow Balance (inflow + production = outflow + demand + inventory)',
            'Inventory Bounds (min safety stock, max capacity)',
            'Non-negativity (all decision variables ≥ 0)',
        ],
        decisionVariables: [
            'X_prod[IU, t] — Production quantity at IU in period t',
            'X_flow[from, to, mode, t] — Shipment quantity on route',
            'X_inv[node, t] — Closing inventory at node in period t',
            'X_slack[node, t] — Unmet demand (shortage) at node in period t',
        ],
        datasets: [
            'ClinkerDemand — Demand by IUGU code per period',
            'ClinkerCapacity — Production capacity per IU per period',
            'ProductionCost — Cost per ton at each IU',
            'LogisticsIUGU — Freight + handling cost per route',
            'IUGUOpeningStock — Initial inventory at each node',
            'IUGUClosingStock — Min/max inventory constraints',
        ],
    };
}
