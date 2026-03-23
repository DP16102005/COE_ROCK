import React, { useState, useMemo } from 'react';
import {
    BarChart, Bar, LineChart, Line, AreaChart, Area, RadarChart, Radar,
    PolarGrid, PolarAngleAxis, PolarRadiusAxis,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import {
    generateDemandScenarios, SCENARIOS, getAggregateScenarioDemand,
    getUnitScenarioComparison, getOptimizationModelParams,
} from '../data/scenarioGenerator';
import {
    runStochasticOptimization, getInventoryTrajectory,
    getCostSensitivity, getRiskMetrics,
} from '../data/optimizationEngine';

// Generate stats for scenario analysis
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
            monthlyMeans: Array.from({ length: 12 }, (_, m) =>
                Math.round(baseMean * [1.08, 1.12, 1.15, 1.05, 0.95, 0.72, 0.65, 0.68, 0.82, 1.02, 1.10, 1.15][m])
            ),
            recentMean: Math.round(baseMean * (1.1 + r() * 0.2)),
            region: u.region,
            unitType: u.type,
            trendFactor: 1.1 + r() * 0.2,
        };
    });
    return stats;
}

const REGION_COLORS = {
    Central: '#8B5CF6',
    East: '#3B82F6',
    West: '#F59E0B',
    North: '#10B981',
    South: '#EF4444',
};

export default function ScenarioAnalysis() {
    const [selectedPeriod, setSelectedPeriod] = useState(0);
    const [compareMode, setCompareMode] = useState('demand'); // 'demand' | 'cost' | 'inventory'
    const numPeriods = 3;

    // Compute all scenario data
    const { stats, scenarioDemands, optimResult, aggDemand, unitComparison } = useMemo(() => {
        const stats = generateMockUnitStats();
        const scenarioDemands = generateDemandScenarios(stats, numPeriods, 0);
        const optimResult = runStochasticOptimization(scenarioDemands, numPeriods);
        const aggDemand = getAggregateScenarioDemand(scenarioDemands, numPeriods);
        const unitComparison = getUnitScenarioComparison(scenarioDemands, selectedPeriod);
        return { stats, scenarioDemands, optimResult, aggDemand, unitComparison };
    }, [numPeriods, selectedPeriod]);

    const costSensitivity = useMemo(() => getCostSensitivity(optimResult), [optimResult]);
    const riskMetrics = useMemo(() => getRiskMetrics(optimResult), [optimResult]);

    // Inventory trajectories per scenario
    const invTrajectories = useMemo(() => {
        const data = [];
        const baseInv = getInventoryTrajectory(optimResult, 'base');
        baseInv.forEach((pt, i) => {
            const row = { period: pt.period, safetyStock: pt.safetyStock };
            for (const s of SCENARIOS) {
                const inv = getInventoryTrajectory(optimResult, s.id);
                row[s.id] = inv[i]?.inventory || 0;
            }
            data.push(row);
        });
        return data;
    }, [optimResult]);

    // Regional demand breakdown
    const regionalDemand = useMemo(() => {
        const regions = ['Central', 'East', 'West', 'North', 'South'];
        return regions.map(region => {
            const row = { region };
            for (const s of SCENARIOS) {
                const units = Object.entries(scenarioDemands[s.id])
                    .filter(([uid]) => uid.includes(region));
                row[s.id] = units.reduce((sum, [, demands]) => sum + (demands[selectedPeriod] || 0), 0);
            }
            return row;
        });
    }, [scenarioDemands, selectedPeriod]);

    // Radar data for scenario comparison
    const radarData = useMemo(() => {
        const metrics = ['Total Cost', 'Production', 'Transport', 'Holding', 'Shortage'];
        return metrics.map(metric => {
            const row = { metric };
            for (const s of SCENARIOS) {
                const costs = optimResult.scenarioResults[s.id]?.costs || {};
                switch (metric) {
                    case 'Total Cost': row[s.id] = costs.total / 1e9; break;
                    case 'Production': row[s.id] = costs.production / 1e9; break;
                    case 'Transport': row[s.id] = costs.transport / 1e9; break;
                    case 'Holding': row[s.id] = costs.holding / 1e6; break;
                    case 'Shortage': row[s.id] = costs.shortage / 1e6; break;
                    default: row[s.id] = 0;
                }
            }
            return row;
        });
    }, [optimResult]);

    // Top uncertain units (highest demand spread)
    const topUncertainUnits = unitComparison.slice(0, 10);

    return (
        <div>
            <div className="page-header">
                <h1>📊 Scenario Analysis</h1>
                <p>Compare demand scenarios, cost sensitivity, and inventory trajectories under uncertainty</p>
            </div>

            {/* Period Selector */}
            <div className="optim-controls">
                <div className="period-selector-inline">
                    <span className="control-label">Planning Period:</span>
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
                <div className="scenario-selector">
                    <span className="control-label">Compare:</span>
                    {['demand', 'cost', 'inventory'].map(mode => (
                        <button
                            key={mode}
                            className={`period-btn ${compareMode === mode ? 'active' : ''}`}
                            onClick={() => setCompareMode(mode)}
                        >
                            {mode.charAt(0).toUpperCase() + mode.slice(1)}
                        </button>
                    ))}
                </div>
            </div>

            {/* Overview Metrics */}
            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <MetricCard
                    icon="📈" label="High Demand Risk"
                    value={`₹${(optimResult.scenarioResults.high?.costs.total / 1e9).toFixed(2)}B`}
                    delta="25% probability"
                    deltaType="negative"
                    color="amber"
                />
                <MetricCard
                    icon="✅" label="Base Case Cost"
                    value={`₹${(optimResult.scenarioResults.base?.costs.total / 1e9).toFixed(2)}B`}
                    delta="50% probability"
                    color="green"
                />
                <MetricCard
                    icon="📉" label="Low Demand Cost"
                    value={`₹${(optimResult.scenarioResults.low?.costs.total / 1e9).toFixed(2)}B`}
                    delta="25% probability"
                    deltaType="positive"
                    color="blue"
                />
                <MetricCard
                    icon="🎯" label="Cost Variability"
                    value={`${riskMetrics.coefficientOfVariation}%`}
                    delta={`Range: ₹${(riskMetrics.range / 1e6).toFixed(0)}M`}
                    color="red"
                />
            </div>

            {/* Main Comparison Charts */}
            <div className="charts-grid">
                <ChartCard title="Aggregate Demand by Scenario">
                    <ResponsiveContainer width="100%" height={350}>
                        <BarChart data={aggDemand} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                            <YAxis tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 11 }} />
                            <Tooltip formatter={v => [`${(v / 1e6).toFixed(2)}M MT`]} />
                            <Legend />
                            {SCENARIOS.map(s => (
                                <Bar key={s.id} dataKey={s.id} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} />
                            ))}
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Regional Demand Spread">
                    <ResponsiveContainer width="100%" height={350}>
                        <BarChart data={regionalDemand} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="region" tick={{ fontSize: 12 }} />
                            <YAxis tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 11 }} />
                            <Tooltip formatter={v => [`${(v / 1e6).toFixed(2)}M MT`]} />
                            <Legend />
                            {SCENARIOS.map(s => (
                                <Bar key={s.id} dataKey={s.id} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} />
                            ))}
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {/* Inventory Trajectories + Cost Radar */}
            <div className="charts-grid">
                <ChartCard title="Inventory Trajectories (All Scenarios)">
                    <ResponsiveContainer width="100%" height={350}>
                        <LineChart data={invTrajectories} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                            <YAxis tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 11 }} />
                            <Tooltip formatter={v => [`${(v / 1e6).toFixed(2)}M MT`]} />
                            <Legend />
                            {SCENARIOS.map(s => (
                                <Line key={s.id} type="monotone" dataKey={s.id} name={s.name}
                                    stroke={s.color} strokeWidth={2.5} dot={{ r: 4 }} />
                            ))}
                            <Line type="monotone" dataKey="safetyStock" name="Safety Stock"
                                stroke="#EF4444" strokeWidth={1.5} strokeDasharray="5 5" dot={false} />
                        </LineChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Cost Component Comparison (Radar)">
                    <ResponsiveContainer width="100%" height={350}>
                        <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                            <PolarGrid />
                            <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11 }} />
                            <PolarRadiusAxis tick={{ fontSize: 9 }} />
                            {SCENARIOS.map(s => (
                                <Radar key={s.id} name={s.name} dataKey={s.id}
                                    stroke={s.color} fill={s.color} fillOpacity={0.15} strokeWidth={2} />
                            ))}
                            <Legend />
                            <Tooltip />
                        </RadarChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {/* Most Uncertain Units */}
            <ChartCard title={`Top 10 Most Uncertain Units — Period ${selectedPeriod + 1}`}>
                <ResponsiveContainer width="100%" height={400}>
                    <BarChart data={topUncertainUnits} layout="vertical" margin={{ top: 10, right: 30, left: 100, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis type="number" tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="unitId" tick={{ fontSize: 10 }} width={90} />
                        <Tooltip formatter={v => [`${v.toLocaleString()} MT`]} />
                        <Legend />
                        <Bar dataKey="low" name="Low Scenario" fill={SCENARIOS[0].color} />
                        <Bar dataKey="base" name="Base Case" fill={SCENARIOS[1].color} />
                        <Bar dataKey="high" name="High Scenario" fill={SCENARIOS[2].color} />
                    </BarChart>
                </ResponsiveContainer>
            </ChartCard>

            {/* Scenario Cost Waterfall Table */}
            <ChartCard title="Scenario Cost Comparison Table">
                <div className="optim-table-wrapper">
                    <table className="optim-table scenario-table">
                        <thead>
                            <tr>
                                <th>Metric</th>
                                {SCENARIOS.map(s => (
                                    <th key={s.id} style={{ color: s.color }}>{s.name}</th>
                                ))}
                                <th>Spread</th>
                            </tr>
                        </thead>
                        <tbody>
                            {[
                                { label: 'Total Cost', key: 'total', fmt: v => `₹${(v / 1e9).toFixed(3)}B` },
                                { label: 'Production Cost', key: 'production', fmt: v => `₹${(v / 1e6).toFixed(0)}M` },
                                { label: 'Transport Cost', key: 'transport', fmt: v => `₹${(v / 1e6).toFixed(0)}M` },
                                { label: 'Holding Cost', key: 'holding', fmt: v => `₹${(v / 1e6).toFixed(0)}M` },
                                { label: 'Shortage Cost', key: 'shortage', fmt: v => `₹${(v / 1e3).toFixed(0)}K` },
                            ].map(({ label, key, fmt }) => {
                                const vals = SCENARIOS.map(s => optimResult.scenarioResults[s.id]?.costs?.[key] || 0);
                                const spread = Math.max(...vals) - Math.min(...vals);
                                return (
                                    <tr key={key}>
                                        <td className="label-cell">{label}</td>
                                        {vals.map((v, i) => (
                                            <td key={i} className="num-cell">{fmt(v)}</td>
                                        ))}
                                        <td className="num-cell spread">{fmt(spread)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </ChartCard>

            {/* Mathematical Formulation — Real PuLP Model */}
            <ChartCard title="📐 Optimization Model Formulation (PuLP CBC Solver)">
                <div className="formulation-card">
                    <div className="formulation-section">
                        <h4>Objective Function</h4>
                        <div className="formula">
                            min E[Cost] = Σ<sub>s</sub> π<sub>s</sub> × [ Σ<sub>i,t</sub> c<sub>i,t</sub>·X_prod<sub>i,t</sub> + Σ<sub>i,j,m,t</sub> τ<sub>ij,m</sub>·X_flow<sub>ij,m,t</sub> + Σ<sub>n,t</sub> h·X_inv<sub>n,t</sub> + Σ<sub>n,t</sub> ψ·X_slack<sub>n,t</sub> ]
                        </div>
                    </div>
                    <div className="formulation-grid">
                        <div className="formulation-section">
                            <h4>Decision Variables (PuLP)</h4>
                            <ul>
                                {getOptimizationModelParams().decisionVariables.map((v, i) => (
                                    <li key={i}><strong>{v.split('—')[0].trim()}</strong> — {v.split('—')[1]?.trim()}</li>
                                ))}
                            </ul>
                        </div>
                        <div className="formulation-section">
                            <h4>Constraints</h4>
                            <ul>
                                {getOptimizationModelParams().constraints.map((c, i) => (
                                    <li key={i}>{c}</li>
                                ))}
                            </ul>
                        </div>
                    </div>
                    <div className="formulation-section">
                        <h4>Model Parameters (from Python PuLP code)</h4>
                        <div className="params-grid">
                            <span>Solver: <strong>PuLP CBC</strong></span>
                            <span>h = Holding cost (<strong>₹{(getOptimizationModelParams().holdingCost).toLocaleString()}/ton/period</strong>)</span>
                            <span>ψ = Shortage penalty (<strong>₹{(getOptimizationModelParams().penaltyCost / 1e9).toFixed(0)}B/ton</strong>)</span>
                            <span>Safety Stock = <strong>{(getOptimizationModelParams().safetyStockPct * 100).toFixed(0)}% of capacity</strong></span>
                            <span>Revenue = <strong>₹{(getOptimizationModelParams().revenuePerTon).toLocaleString()}/ton</strong></span>
                            <span>Datasets: <strong>{getOptimizationModelParams().datasets.length} sheets</strong></span>
                        </div>
                    </div>
                </div>
            </ChartCard>
        </div>
    );
}
