import React, { useState } from 'react';
import {
    BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import PeriodSelector from '../components/PeriodSelector';
import { useData } from '../context/DataContext';

const PIE_COLORS = ['#2563EB', '#059669'];
const LINE_COLORS = ['#2563EB', '#059669', '#D97706', '#DC2626', '#0D9488', '#EA580C', '#0891B2', '#65A30D', '#C026D3', '#4F46E5'];
const HEAT = ['#E2E8F0', '#A7F3D0', '#6EE7B7', '#059669', '#064E3B'];

function heatColor(val, min, max) {
    const pct = max === min ? 0 : (val - min) / (max - min);
    return HEAT[Math.min(Math.floor(pct * HEAT.length), HEAT.length - 1)];
}

export default function DemandAnalysis() {
    const { helpers, data } = useData();
    const [period, setPeriod] = useState(1);

    const topLocations = helpers.topDemandLocations(period, 10);
    const typeData = helpers.demandByPlantType(period);
    const trends = helpers.demandTrends(8);
    const heatmap = helpers.demandHeatmapData(15);

    const allVals = heatmap.flatMap(r => [r.P1, r.P2, r.P3].filter(Boolean));
    const heatMin = Math.min(...(allVals.length ? allVals : [0]));
    const heatMax = Math.max(...(allVals.length ? allVals : [1]));

    const periodDemand = data.demand.filter(d => d.timePeriod === period).reduce((s, d) => s + d.demand, 0);
    const totalType = typeData[0].value + typeData[1].value;

    return (
        <div>
            <div className="page-header">
                <h1>Demand Analysis</h1>
                <p>Demand patterns across plants and time periods</p>
            </div>

            <PeriodSelector selected={period} onChange={setPeriod} />

            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <MetricCard icon="📦" label={`Period ${period} Demand`} value={`${(periodDemand / 1e6).toFixed(2)}M`} color="blue" />
                <MetricCard icon="🏗️" label="Top Location" value={topLocations[0]?.iuguCode || '—'} color="green" />
                <MetricCard icon="📊" label="IU / GU Split" value={totalType ? `${((typeData[0].value / totalType) * 100).toFixed(0)}% / ${((typeData[1].value / totalType) * 100).toFixed(0)}%` : '—'} color="amber" />
            </div>

            <div className="charts-grid">
                <ChartCard title={`Top 10 Demand Locations — Period ${period}`}>
                    <ResponsiveContainer width="100%" height={350}>
                        <BarChart data={topLocations} margin={{ top: 10, right: 20, left: 20, bottom: 60 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="iuguCode" angle={-45} textAnchor="end" tick={{ fontSize: 11 }} />
                            <YAxis tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 12 }} />
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`, 'Demand']} />
                            <Bar dataKey="demand" fill="#2563EB" radius={[3, 3, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title={`Demand by Plant Type — Period ${period}`}>
                    <ResponsiveContainer width="100%" height={350}>
                        <PieChart>
                            <Pie data={typeData} cx="50%" cy="50%" innerRadius={75} outerRadius={125}
                                paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                                {typeData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                            </Pie>
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            <ChartCard title="Demand Trends — Top Locations">
                <ResponsiveContainer width="100%" height={380}>
                    <LineChart margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="period" type="category" allowDuplicatedCategory={false} tick={{ fontSize: 13 }} />
                        <YAxis tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 12 }} />
                        <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                        <Legend />
                        {trends.map((t, i) => (
                            <Line key={t.code} data={t.data} dataKey="demand" name={t.code}
                                stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Demand Heatmap">
                <div style={{ overflowX: 'auto' }}>
                    <table className="data-table" style={{ minWidth: 460 }}>
                        <thead>
                            <tr>
                                <th>Location</th>
                                <th style={{ textAlign: 'center' }}>Period 1</th>
                                <th style={{ textAlign: 'center' }}>Period 2</th>
                                <th style={{ textAlign: 'center' }}>Period 3</th>
                            </tr>
                        </thead>
                        <tbody>
                            {heatmap.map(row => (
                                <tr key={row.code}>
                                    <td style={{ fontWeight: 600 }}>{row.code}</td>
                                    {['P1', 'P2', 'P3'].map(p => row[p] !== undefined ? (
                                        <td key={p} style={{
                                            textAlign: 'center', fontWeight: 500,
                                            background: heatColor(row[p], heatMin, heatMax),
                                            color: row[p] > (heatMax - heatMin) * 0.6 + heatMin ? '#fff' : '#0F172A',
                                        }}>{(row[p] / 1000).toFixed(0)}K</td>
                                    ) : <td key={p} style={{ textAlign: 'center' }}>—</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </ChartCard>
        </div>
    );
}
