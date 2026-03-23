import React, { useState } from 'react';
import {
    ScatterChart, Scatter, BarChart, Bar, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend,
    ResponsiveContainer, ReferenceLine, Cell,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import PeriodSelector from '../components/PeriodSelector';
import { useData } from '../context/DataContext';

const LINE_COLORS = ['#2563EB', '#059669', '#D97706', '#DC2626', '#0D9488', '#EA580C', '#0891B2', '#65A30D'];
function utilColor(u) { return u > 100 ? '#DC2626' : u > 80 ? '#D97706' : '#059669'; }

export default function CapacityPlanning() {
    const { helpers } = useData();
    const [period, setPeriod] = useState(1);

    const scatterData = helpers.capacityVsDemandScatter(period);
    const bottlenecks = helpers.capacityBottlenecks(period);
    const trends = helpers.capacityTrends();
    const avgUtil = scatterData.length ? +(scatterData.reduce((s, d) => s + d.utilization, 0) / scatterData.length).toFixed(1) : 0;

    const buckets = [0, 20, 40, 60, 80, 100, 120, 140];
    const histogram = buckets.slice(0, -1).map((b, i) => {
        const next = buckets[i + 1];
        return { range: `${b}-${next}%`, count: scatterData.filter(d => d.utilization >= b && d.utilization < next).length, mid: (b + next) / 2 };
    });

    const maxVal = Math.max(...scatterData.map(d => d.capacity), ...scatterData.map(d => d.demand), 1);

    return (
        <div>
            <div className="page-header">
                <h1>Capacity Planning</h1>
                <p>Production capacity utilization and bottleneck analysis</p>
            </div>
            <PeriodSelector selected={period} onChange={setPeriod} />

            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <MetricCard icon="📊" label="Avg Utilization" value={`${avgUtil}%`} delta={avgUtil > 80 ? 'High' : 'Optimal'} deltaType={avgUtil > 90 ? 'negative' : 'positive'} color="amber" />
                <MetricCard icon="⚠️" label="Bottleneck IUs" value={bottlenecks.length} color="red" />
                <MetricCard icon="📈" label="IUs w/ >5% Change" value={trends.length} color="blue" />
                <MetricCard icon="🏭" label="IUs Tracked" value={scatterData.length} color="green" />
            </div>

            <div className="charts-grid">
                <ChartCard title={`Capacity vs Demand — Period ${period}`}>
                    <ResponsiveContainer width="100%" height={400}>
                        <ScatterChart margin={{ top: 20, right: 20, left: 20, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="capacity" name="Capacity" tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 11 }} />
                            <YAxis dataKey="demand" name="Demand" tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 11 }} />
                            <Tooltip content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const d = payload[0].payload;
                                return (<div style={{ background: '#fff', padding: '10px 14px', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,0.06)', fontSize: 13 }}>
                                    <div style={{ fontWeight: 600 }}>{d.iuCode}</div>
                                    <div>Capacity: {d.capacity.toLocaleString()}</div>
                                    <div>Demand: {d.demand.toLocaleString()}</div>
                                    <div style={{ color: utilColor(d.utilization) }}>Utilization: {d.utilization}%</div>
                                </div>);
                            }} />
                            <ReferenceLine segment={[{ x: 0, y: 0 }, { x: maxVal, y: maxVal }]} stroke="#94A3B8" strokeDasharray="6 4" />
                            <Scatter data={scatterData} fill="#2563EB">
                                {scatterData.map((d, i) => <Cell key={i} fill={utilColor(d.utilization)} />)}
                            </Scatter>
                        </ScatterChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title={`Utilization Distribution — Period ${period}`}>
                    <ResponsiveContainer width="100%" height={400}>
                        <BarChart data={histogram} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                            <Tooltip />
                            <Bar dataKey="count" name="IU Count" radius={[3, 3, 0, 0]}>
                                {histogram.map((d, i) => <Cell key={i} fill={d.mid > 100 ? '#DC2626' : d.mid > 80 ? '#D97706' : '#059669'} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {bottlenecks.length > 0 ? (
                <ChartCard title={`Capacity Bottlenecks — Period ${period}`}>
                    <ResponsiveContainer width="100%" height={340}>
                        <BarChart data={bottlenecks.slice(0, 10)} margin={{ top: 10, right: 20, left: 20, bottom: 60 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="iuCode" angle={-45} textAnchor="end" tick={{ fontSize: 11 }} />
                            <YAxis tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 12 }} />
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`, 'Gap']} />
                            <Bar dataKey="gap" name="Shortfall" fill="#DC2626" radius={[3, 3, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>
            ) : (
                <div className="chart-card" style={{ padding: '2rem', textAlign: 'center' }}>
                    <span style={{ fontSize: '1.5rem' }}>✅</span>
                    <p style={{ marginTop: '0.5rem', color: '#059669', fontWeight: 600 }}>No bottlenecks for Period {period}</p>
                </div>
            )}

            {trends.length > 0 && (
                <ChartCard title="Capacity Trends — Significant Changes (>5%)">
                    <ResponsiveContainer width="100%" height={380}>
                        <LineChart margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="period" type="category" allowDuplicatedCategory={false} tick={{ fontSize: 13 }} />
                            <YAxis tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 12 }} />
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                            <Legend />
                            {trends.map((t, i) => (
                                <Line key={t.iuCode} data={t.periods} dataKey="capacity" name={`${t.iuCode} (${t.changePct > 0 ? '+' : ''}${t.changePct}%)`}
                                    stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
                            ))}
                        </LineChart>
                    </ResponsiveContainer>
                </ChartCard>
            )}
        </div>
    );
}
