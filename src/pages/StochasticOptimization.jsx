import React, { useState, useMemo } from 'react';
import {
    BarChart, Bar, ComposedChart, Line, AreaChart, Area,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell,
    PieChart, Pie, ScatterChart, Scatter, ZAxis,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import {
    parseCSVData, computeUnitStats, generateDemandScenarios, SCENARIOS,
    getForecastModelMetrics, getFeatureImportance, getLightGBMConfig,
    getPredictionAccuracy, getSamplePredictions, getRegionalAccuracy,
    getOptimizationModelParams,
} from '../data/scenarioGenerator';
import {
    runStochasticOptimization, getAllocationTable, getInventoryTrajectory,
    getCostSensitivity, getTopRoutes, getProductionUtilization, getRiskMetrics,
} from '../data/optimizationEngine';

// Embed CSV data inline (first load uses generated scenarios from mock stats)
function generateMockUnitStats() {
    const units = [];
    const regions = ['Central', 'East', 'West', 'North', 'South'];
    for (const region of regions) {
        for (let i = 1; i <= 3; i++) {
            units.push({ id: `GU_${region}_${i}`, region, type: 'GU' });
        }
        for (let i = 1; i <= 3; i++) {
            units.push({ id: `IU_${region}_${i}`, region, type: 'IU' });
        }
    }
    const stats = {};
    const rng = (seed) => {
        let s = seed;
        return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    };
    const r = rng(42);
    units.forEach(u => {
        const baseMean = u.type === 'IU' ? 600000 + r() * 400000 : 400000 + r() * 600000;
        stats[u.id] = {
            mean: Math.round(baseMean),
            std: Math.round(baseMean * (0.15 + r() * 0.1)),
            monthlyMeans: Array.from({ length: 12 }, (_, m) => Math.round(baseMean * [1.08, 1.12, 1.15, 1.05, 0.95, 0.72, 0.65, 0.68, 0.82, 1.02, 1.10, 1.15][m])),
            recentMean: Math.round(baseMean * (1.1 + r() * 0.2)),
            region: u.region,
            unitType: u.type,
            trendFactor: 1.1 + r() * 0.2,
        };
    });
    return stats;
}

const COST_COLORS = {
    production: '#3B82F6',
    transport: '#F59E0B',
    holding: '#10B981',
    shortage: '#EF4444',
};

const MODE_COLORS = { ROAD: '#EF4444', RAIL: '#3B82F6' };

export default function StochasticOptimization() {
    const [selectedPeriod, setSelectedPeriod] = useState(0);
    const [selectedScenario, setSelectedScenario] = useState('base');
    const [numPeriods] = useState(3);

    // Generate optimization results
    const optimResult = useMemo(() => {
        const stats = generateMockUnitStats();
        const scenarioDemands = generateDemandScenarios(stats, numPeriods, 0);
        return runStochasticOptimization(scenarioDemands, numPeriods);
    }, [numPeriods]);

    const costSensitivity = useMemo(() => getCostSensitivity(optimResult), [optimResult]);
    const allocTable = useMemo(() => getAllocationTable(optimResult, selectedScenario, selectedPeriod), [optimResult, selectedScenario, selectedPeriod]);
    const invTrajectory = useMemo(() => getInventoryTrajectory(optimResult, selectedScenario), [optimResult, selectedScenario]);
    const topRoutes = useMemo(() => getTopRoutes(optimResult, selectedScenario, 12), [optimResult, selectedScenario]);
    const prodUtil = useMemo(() => getProductionUtilization(optimResult, selectedScenario), [optimResult, selectedScenario]);
    const riskMetrics = useMemo(() => getRiskMetrics(optimResult), [optimResult]);

    // Real ML model data
    const forecastModels = getForecastModelMetrics();
    const featureImportance = getFeatureImportance();
    const lgbConfig = getLightGBMConfig();
    const predictionAccuracy = getPredictionAccuracy();
    const samplePredictions = getSamplePredictions();
    const regionalAccuracy = getRegionalAccuracy();
    const optimParams = getOptimizationModelParams();
    const primaryModel = forecastModels.find(m => m.isPrimary);

    const scenarioInfo = SCENARIOS.find(s => s.id === selectedScenario) || SCENARIOS[1];
    const currentCosts = optimResult.scenarioResults[selectedScenario]?.costs || {};

    // Cost breakdown pie data
    const costPieData = [
        { name: 'Production', value: currentCosts.production || 0, color: COST_COLORS.production },
        { name: 'Transport', value: currentCosts.transport || 0, color: COST_COLORS.transport },
        { name: 'Holding', value: currentCosts.holding || 0, color: COST_COLORS.holding },
        { name: 'Shortage Penalty', value: currentCosts.shortage || 0, color: COST_COLORS.shortage },
    ].filter(d => d.value > 0);

    // Actual vs Predicted scatter data
    const scatterData = samplePredictions.map(p => ({
        actual: Math.round(p.actual / 1000),
        predicted: Math.round(p.predicted / 1000),
        unitId: p.unitId,
        error: p.error,
    }));

    // Bar data for per-unit MAPE
    const unitMapeData = predictionAccuracy
        .sort((a, b) => a.mape - b.mape)
        .map(p => ({
            unit: p.unitId.replace('GU_', 'G·').replace('IU_', 'I·').replace('_', ' '),
            mape: p.mape,
            region: p.region,
        }));

    return (
        <div>
            <div className="page-header">
                <h1>🎯 Stochastic Optimization</h1>
                <p>Multi-period clinker allocation minimizing expected logistics cost under demand uncertainty</p>
            </div>

            {/* Scenario + Period Selector */}
            <div className="optim-controls">
                <div className="scenario-selector">
                    <span className="control-label">Scenario:</span>
                    {SCENARIOS.map(s => (
                        <button
                            key={s.id}
                            className={`scenario-btn ${selectedScenario === s.id ? 'active' : ''}`}
                            style={{ '--scenario-color': s.color }}
                            onClick={() => setSelectedScenario(s.id)}
                        >
                            {s.name} ({(s.probability * 100).toFixed(0)}%)
                        </button>
                    ))}
                </div>
                <div className="period-selector-inline">
                    <span className="control-label">Period:</span>
                    {Array.from({ length: numPeriods }, (_, i) => (
                        <button
                            key={i}
                            className={`period-btn ${selectedPeriod === i ? 'active' : ''}`}
                            onClick={() => setSelectedPeriod(i)}
                        >
                            Period {i + 1}
                        </button>
                    ))}
                </div>
            </div>

            {/* KPI Metrics */}
            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <MetricCard
                    icon="💰" label="Expected Total Cost"
                    value={`₹${(optimResult.expectedCost / 1e9).toFixed(2)}B`}
                    color="amber"
                />
                <MetricCard
                    icon="📉" label="Stochastic Benefit"
                    value={`₹${(Math.abs(optimResult.stochasticBenefit) / 1e6).toFixed(1)}M`}
                    delta={optimResult.stochasticBenefit > 0 ? 'savings vs deterministic' : 'additional cost'}
                    deltaType={optimResult.stochasticBenefit > 0 ? 'positive' : 'negative'}
                    color="green"
                />
                <MetricCard
                    icon="⚠️" label="Value-at-Risk (95%)"
                    value={`₹${(optimResult.var95 / 1e9).toFixed(2)}B`}
                    color="red"
                />
                <MetricCard
                    icon="📊" label="Cost Std Dev"
                    value={`₹${(riskMetrics.standardDeviation / 1e6).toFixed(1)}M`}
                    delta={`CV: ${riskMetrics.coefficientOfVariation}%`}
                    color="blue"
                />
            </div>

            {/* Cost Sensitivity + Cost Breakdown */}
            <div className="charts-grid">
                <ChartCard title="Cost Across Scenarios">
                    <ResponsiveContainer width="100%" height={350}>
                        <BarChart data={costSensitivity} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="scenario" tick={{ fontSize: 12 }} />
                            <YAxis tickFormatter={v => `₹${(v / 1e9).toFixed(1)}B`} tick={{ fontSize: 11 }} />
                            <Tooltip formatter={v => [`₹${(v / 1e6).toFixed(0)}M`]} />
                            <Legend />
                            <Bar dataKey="production" name="Production" fill={COST_COLORS.production} stackId="cost" />
                            <Bar dataKey="transport" name="Transport" fill={COST_COLORS.transport} stackId="cost" />
                            <Bar dataKey="holding" name="Holding" fill={COST_COLORS.holding} stackId="cost" />
                            {costSensitivity.some(d => d.shortage > 0) &&
                                <Bar dataKey="shortage" name="Shortage" fill={COST_COLORS.shortage} stackId="cost" />
                            }
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title={`Cost Breakdown — ${scenarioInfo.name}`}>
                    <ResponsiveContainer width="100%" height={350}>
                        <PieChart>
                            <Pie
                                data={costPieData}
                                cx="50%" cy="50%"
                                innerRadius={70} outerRadius={120}
                                paddingAngle={3} dataKey="value"
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            >
                                {costPieData.map((d, i) => <Cell key={i} fill={d.color} />)}
                            </Pie>
                            <Tooltip formatter={v => [`₹${(v / 1e6).toFixed(1)}M`]} />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {/* Top Routes + Production Utilization */}
            <div className="charts-grid">
                <ChartCard title={`Top Shipment Routes — ${scenarioInfo.name}`}>
                    <ResponsiveContainer width="100%" height={380}>
                        <BarChart data={topRoutes} margin={{ top: 10, right: 20, left: 20, bottom: 70 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="label" angle={-45} textAnchor="end" tick={{ fontSize: 10 }} />
                            <YAxis tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 11 }} />
                            <Tooltip formatter={(v, name) => [name === 'totalQty' ? `${v.toLocaleString()} MT` : `₹${v.toLocaleString()}`]} />
                            <Legend />
                            <Bar dataKey="totalQty" name="Volume (MT)" radius={[3, 3, 0, 0]}>
                                {topRoutes.map((r, i) => <Cell key={i} fill={MODE_COLORS[r.mode] || '#6366F1'} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="IU Production Utilization">
                    <ResponsiveContainer width="100%" height={380}>
                        <BarChart data={prodUtil} layout="vertical" margin={{ top: 10, right: 30, left: 60, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis type="number" domain={[0, 100]} tickFormatter={v => `${v}%`} tick={{ fontSize: 11 }} />
                            <YAxis type="category" dataKey="iuCode" tick={{ fontSize: 11 }} width={55} />
                            <Tooltip formatter={v => [`${v}%`]} />
                            <Bar dataKey="utilization" name="Utilization %" radius={[0, 3, 3, 0]}>
                                {prodUtil.map((d, i) => (
                                    <Cell key={i} fill={d.utilization > 85 ? '#EF4444' : d.utilization > 60 ? '#F59E0B' : '#10B981'} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {/* Inventory Trajectory */}
            <ChartCard title={`Aggregate Inventory Trajectory — ${scenarioInfo.name}`}>
                <ResponsiveContainer width="100%" height={350}>
                    <ComposedChart data={invTrajectory} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                        <YAxis tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={v => [`${(v / 1000).toFixed(0)}K MT`]} />
                        <Legend />
                        <Area type="monotone" dataKey="maxStock" name="Max Capacity" stroke="none" fill="#DBEAFE" fillOpacity={0.4} />
                        <Area type="monotone" dataKey="safetyStock" name="Safety Stock" stroke="none" fill="#FEE2E2" fillOpacity={0.5} />
                        <Line type="monotone" dataKey="inventory" name="Inventory Level" stroke="#3B82F6" strokeWidth={3} dot={{ r: 5 }} />
                    </ComposedChart>
                </ResponsiveContainer>
            </ChartCard>

            {/* ======== ML MODEL INTEGRATION — REAL LIGHTGBM RESULTS ======== */}
            <h2 className="section-title">📈 ML Forecast Integration — LightGBM</h2>

            {/* Primary Model KPIs */}
            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <MetricCard
                    icon="🎯" label="Model MAPE"
                    value={`${primaryModel.mape}%`}
                    delta="Very Good (< 10%)"
                    deltaType="positive"
                    color="green"
                />
                <MetricCard
                    icon="📐" label="R² Score"
                    value={primaryModel.r2.toFixed(3)}
                    delta="88.8% variance explained"
                    deltaType="positive"
                    color="blue"
                />
                <MetricCard
                    icon="📏" label="RMSE"
                    value={`${(primaryModel.rmse / 1000).toFixed(0)}K`}
                    delta={`MAE: ${(primaryModel.mae / 1000).toFixed(0)}K tons`}
                    color="amber"
                />
                <MetricCard
                    icon="🌳" label="Best Iteration"
                    value={`${lgbConfig.best_iteration}/${lgbConfig.n_estimators}`}
                    delta={`Early-stopped (patience: ${lgbConfig.early_stopping_rounds})`}
                    color="green"
                />
            </div>

            <div className="charts-grid">
                {/* Model Comparison Cards */}
                <ChartCard title="Forecast Model Comparison">
                    <div className="model-metrics-grid">
                        {forecastModels.filter(m => m.mape !== null).map((m, i) => (
                            <div key={i} className={`model-metric-card ${m.isPrimary ? 'primary' : ''}`}>
                                <div className="model-name">
                                    {m.model}
                                    {m.isPrimary && <span className="primary-badge">PRIMARY</span>}
                                </div>
                                <div className="model-stats">
                                    <div><span className="stat-label">MAPE</span><span className="stat-value">{m.mape}%</span></div>
                                    <div><span className="stat-label">RMSE</span><span className="stat-value">{(m.rmse / 1000).toFixed(0)}K</span></div>
                                    <div><span className="stat-label">MAE</span><span className="stat-value">{(m.mae / 1000).toFixed(0)}K</span></div>
                                    {m.r2 !== null && <div><span className="stat-label">R²</span><span className="stat-value">{m.r2}</span></div>}
                                </div>
                                <div className="model-desc">{m.description}</div>
                            </div>
                        ))}
                    </div>
                </ChartCard>

                {/* Feature Importance — Real 19 Features */}
                <ChartCard title="LightGBM Feature Importance (19 features, 54 trees)">
                    <ResponsiveContainer width="100%" height={450}>
                        <BarChart data={featureImportance} layout="vertical" margin={{ top: 10, right: 30, left: 140, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis type="number" domain={[0, 0.20]} tickFormatter={v => `${(v * 100).toFixed(0)}%`} tick={{ fontSize: 11 }} />
                            <YAxis type="category" dataKey="feature" tick={{ fontSize: 10 }} width={130} />
                            <Tooltip content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const d = payload[0].payload;
                                return (
                                    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
                                        <div style={{ fontWeight: 600 }}>{d.feature}</div>
                                        <div>Importance: {(d.importance * 100).toFixed(1)}%</div>
                                        <div>Raw splits: {d.rawSplits}</div>
                                    </div>
                                );
                            }} />
                            <Bar dataKey="importance" name="Relative Importance" radius={[0, 3, 3, 0]}>
                                {featureImportance.map((d, i) => (
                                    <Cell key={i} fill={i < 3 ? '#0D9488' : i < 7 ? '#14B8A6' : i < 11 ? '#5EEAD4' : '#A7F3D0'} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {/* Actual vs Predicted + Per-Unit MAPE */}
            <div className="charts-grid">
                <ChartCard title="Actual vs Predicted — March 2025 (30 units)">
                    <ResponsiveContainer width="100%" height={380}>
                        <ScatterChart margin={{ top: 10, right: 20, left: 20, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis type="number" dataKey="actual" name="Actual" tick={{ fontSize: 11 }}
                                tickFormatter={v => `${v}K`} label={{ value: 'Actual (K tons)', position: 'bottom', fontSize: 11 }} />
                            <YAxis type="number" dataKey="predicted" name="Predicted" tick={{ fontSize: 11 }}
                                tickFormatter={v => `${v}K`} label={{ value: 'Predicted (K tons)', angle: -90, position: 'insideLeft', fontSize: 11 }} />
                            <Tooltip content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const d = payload[0].payload;
                                return (
                                    <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 12px', fontSize: 12 }}>
                                        <div style={{ fontWeight: 600 }}>{d.unitId}</div>
                                        <div>Actual: {d.actual}K tons</div>
                                        <div>Predicted: {d.predicted}K tons</div>
                                        <div>Error: {d.error > 0 ? '+' : ''}{d.error.toFixed(1)}%</div>
                                    </div>
                                );
                            }} />
                            <Scatter data={scatterData} fill="#0D9488">
                                {scatterData.map((d, i) => (
                                    <Cell key={i} fill={Math.abs(d.error) < 5 ? '#10B981' : Math.abs(d.error) < 10 ? '#F59E0B' : '#EF4444'} />
                                ))}
                            </Scatter>
                            {/* Perfect prediction line (diagonal) */}
                            <Line type="linear" dataKey="actual" data={[{ actual: 600, predicted: 600 }, { actual: 2100, predicted: 2100 }]}
                                stroke="#94A3B8" strokeDasharray="5 5" strokeWidth={1} dot={false} legendType="none" />
                        </ScatterChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Regional Forecast Accuracy">
                    <div className="model-metrics-grid">
                        {regionalAccuracy.map((r, i) => (
                            <div key={i} className="model-metric-card">
                                <div className="model-name">{r.region} Region</div>
                                <div className="model-stats">
                                    <div><span className="stat-label">Avg MAPE</span><span className="stat-value">{r.avgMAPE}%</span></div>
                                    <div><span className="stat-label">Units</span><span className="stat-value">{r.unitCount}</span></div>
                                </div>
                                <div className="model-desc">
                                    Best: {r.bestUnit} · Worst: {r.worstUnit}
                                </div>
                            </div>
                        ))}
                    </div>
                    {/* Model Hyperparameters */}
                    <div style={{ marginTop: '16px', padding: '12px 16px', background: 'var(--teal-subtle)', borderRadius: '8px', fontSize: '12px' }}>
                        <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--teal-dark)' }}>Model Config</div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px 16px', color: 'var(--text-secondary)' }}>
                            <span>lr: {lgbConfig.learning_rate}</span>
                            <span>leaves: {lgbConfig.num_leaves}</span>
                            <span>depth: {lgbConfig.max_depth}</span>
                            <span>subsample: {lgbConfig.subsample}</span>
                            <span>colsample: {lgbConfig.colsample_bytree}</span>
                            <span>train: {lgbConfig.train_samples.toLocaleString()}</span>
                            <span>test: {lgbConfig.test_samples.toLocaleString()}</span>
                            <span>features: {lgbConfig.total_features}</span>
                            <span>split: {lgbConfig.split_date}</span>
                        </div>
                    </div>
                </ChartCard>
            </div>

            {/* Allocation Plan Table */}
            <ChartCard title={`Allocation Plan — ${scenarioInfo.name}, Period ${selectedPeriod + 1}`}>
                <div className="optim-table-wrapper">
                    <table className="optim-table">
                        <thead>
                            <tr>
                                <th>From (IU)</th>
                                <th>To (GU)</th>
                                <th>Quantity (MT)</th>
                                <th>Mode</th>
                                <th>Transport Cost</th>
                                <th>Production Cost</th>
                                <th>Total Cost</th>
                                <th>Unit Cost</th>
                            </tr>
                        </thead>
                        <tbody>
                            {allocTable.slice(0, 20).map((row, i) => (
                                <tr key={i}>
                                    <td className="code-cell">{row.from}</td>
                                    <td className="code-cell">{row.to}</td>
                                    <td className="num-cell">{row.quantity.toLocaleString()}</td>
                                    <td>
                                        <span className={`mode-badge ${row.mode.toLowerCase()}`}>
                                            {row.mode}
                                        </span>
                                    </td>
                                    <td className="num-cell">₹{row.transportCost.toLocaleString()}</td>
                                    <td className="num-cell">₹{row.productionCost.toLocaleString()}</td>
                                    <td className="num-cell total">₹{row.totalCost.toLocaleString()}</td>
                                    <td className="num-cell">₹{row.unitCost.toLocaleString()}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {allocTable.length > 20 && (
                        <div className="table-footer">Showing top 20 of {allocTable.length} allocations</div>
                    )}
                </div>
            </ChartCard>

            {/* Risk Summary */}
            <ChartCard title="Risk Analysis Summary">
                <div className="risk-grid">
                    <div className="risk-card">
                        <div className="risk-icon">📊</div>
                        <div className="risk-label">Expected Cost</div>
                        <div className="risk-value">₹{(riskMetrics.expectedCost / 1e9).toFixed(2)}B</div>
                    </div>
                    <div className="risk-card">
                        <div className="risk-icon">📈</div>
                        <div className="risk-label">Best Case</div>
                        <div className="risk-value best">₹{(riskMetrics.bestCase / 1e9).toFixed(2)}B</div>
                    </div>
                    <div className="risk-card">
                        <div className="risk-icon">📉</div>
                        <div className="risk-label">Worst Case</div>
                        <div className="risk-value worst">₹{(riskMetrics.worstCase / 1e9).toFixed(2)}B</div>
                    </div>
                    <div className="risk-card">
                        <div className="risk-icon">🎯</div>
                        <div className="risk-label">Cost Range</div>
                        <div className="risk-value">₹{(riskMetrics.range / 1e6).toFixed(0)}M</div>
                    </div>
                    <div className="risk-card">
                        <div className="risk-icon">⚡</div>
                        <div className="risk-label">VaR (95%)</div>
                        <div className="risk-value worst">₹{(riskMetrics.valueAtRisk95 / 1e9).toFixed(2)}B</div>
                    </div>
                    <div className="risk-card">
                        <div className="risk-icon">🛡️</div>
                        <div className="risk-label">CVaR</div>
                        <div className="risk-value">₹{(riskMetrics.conditionalVaR / 1e9).toFixed(2)}B</div>
                    </div>
                </div>
            </ChartCard>
        </div>
    );
}
