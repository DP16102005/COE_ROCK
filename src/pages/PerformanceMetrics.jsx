import React, { useState } from 'react';
import {
    ScatterChart, Scatter, ComposedChart, Bar, Line, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import { useData } from '../context/DataContext';

function quadColor(u, c) { return u >= 80 && c <= 500 ? '#059669' : u >= 80 ? '#D97706' : c <= 500 ? '#2563EB' : '#DC2626'; }

export default function PerformanceMetrics() {
    const { helpers } = useData();
    const [sortCol, setSortCol] = useState('utilization');
    const [sortDir, setSortDir] = useState('desc');

    const scorecard = helpers.performanceScorecard();
    const trendData = helpers.performanceTrends();

    const avgUtil = scorecard.length ? +(scorecard.reduce((s, d) => s + d.utilization, 0) / scorecard.length).toFixed(1) : 0;
    const avgCpu = scorecard.length ? +(scorecard.reduce((s, d) => s + d.costPerUnit, 0) / scorecard.length).toFixed(0) : 0;
    const best = scorecard.filter(d => d.utilization >= 80 && d.costPerUnit <= 500);
    const worst = scorecard.filter(d => d.utilization < 80 && d.costPerUnit > 500);

    const sorted = [...scorecard].sort((a, b) => sortDir === 'asc' ? a[sortCol] - b[sortCol] : b[sortCol] - a[sortCol]);

    const toggleSort = (col) => {
        if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setSortCol(col); setSortDir('desc'); }
    };

    return (
        <div>
            <div className="page-header">
                <h1>Performance Metrics</h1>
                <p>IU performance scoring, trends, and benchmarking</p>
            </div>

            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <MetricCard icon="📊" label="Avg Utilization" value={`${avgUtil}%`} color="amber" />
                <MetricCard icon="💰" label="Avg Cost/Unit" value={`₹${avgCpu}`} color="blue" />
                <MetricCard icon="✅" label="Best Performers" value={best.length} color="green" />
                <MetricCard icon="⚠️" label="Needs Attention" value={worst.length} color="red" />
            </div>

            <div className="charts-grid">
                <ChartCard title="Performance Matrix — Utilization vs Cost">
                    <ResponsiveContainer width="100%" height={420}>
                        <ScatterChart margin={{ top: 20, right: 20, left: 20, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="utilization" name="Utilization" unit="%" domain={[0, 140]} tick={{ fontSize: 11 }} />
                            <YAxis dataKey="costPerUnit" name="Cost/Unit" tickFormatter={v => `₹${v}`} tick={{ fontSize: 11 }} />
                            <Tooltip content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const d = payload[0].payload;
                                return (<div style={{ background: '#fff', padding: '10px', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 13, boxShadow: '0 4px 12px rgba(0,0,0,0.06)' }}>
                                    <div style={{ fontWeight: 700 }}>{d.iuCode}</div>
                                    <div>Util: {d.utilization}%</div>
                                    <div>Cost/Unit: ₹{d.costPerUnit.toFixed(0)}</div>
                                </div>);
                            }} />
                            <Scatter data={scorecard}>
                                {scorecard.map((d, i) => <Cell key={i} fill={quadColor(d.utilization, d.costPerUnit)} />)}
                            </Scatter>
                        </ScatterChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Performance Trends Over Time">
                    <ResponsiveContainer width="100%" height={420}>
                        <ComposedChart data={trendData} margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="period" tick={{ fontSize: 13 }} />
                            <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 12 }} tickFormatter={v => `${v}%`} />
                            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} tickFormatter={v => `₹${v}`} />
                            <Tooltip />
                            <Legend />
                            <Bar yAxisId="left" dataKey="utilization" name="Utilization %" fill="#0D9488" radius={[3, 3, 0, 0]} barSize={40} />
                            <Line yAxisId="right" dataKey="avgCost" name="Avg Cost" stroke="#D97706" strokeWidth={2.5} dot={{ r: 4, fill: '#D97706' }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            <ChartCard title="IU Performance Scorecard">
                <div style={{ overflowX: 'auto', maxHeight: 480 }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>IU Code</th>
                                <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('capacity')}>
                                    Capacity {sortCol === 'capacity' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                                </th>
                                <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('demand')}>
                                    Demand {sortCol === 'demand' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                                </th>
                                <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('utilization')}>
                                    Utilization {sortCol === 'utilization' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                                </th>
                                <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('costPerUnit')}>
                                    Cost/Unit {sortCol === 'costPerUnit' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                                </th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sorted.slice(0, 20).map(d => (
                                <tr key={d.iuCode}>
                                    <td style={{ fontWeight: 600 }}>{d.iuCode}</td>
                                    <td>{d.capacity.toLocaleString()}</td>
                                    <td>{d.demand.toLocaleString()}</td>
                                    <td style={{ fontWeight: 600, color: d.utilization > 100 ? '#DC2626' : d.utilization > 80 ? '#D97706' : '#059669' }}>
                                        {d.utilization}%
                                    </td>
                                    <td>₹{d.costPerUnit.toFixed(0)}</td>
                                    <td>
                                        <span className={`badge ${d.utilization >= 80 && d.costPerUnit <= 500 ? 'success' : d.utilization < 60 || d.costPerUnit > 700 ? 'danger' : 'warning'}`}>
                                            {d.utilization >= 80 && d.costPerUnit <= 500 ? 'Optimal' : d.utilization < 60 || d.costPerUnit > 700 ? 'Critical' : 'Review'}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </ChartCard>
        </div>
    );
}
