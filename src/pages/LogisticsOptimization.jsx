import React, { useState } from 'react';
import {
    BarChart, Bar, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import PeriodSelector from '../components/PeriodSelector';
import MapView from '../components/MapView';
import { useData } from '../context/DataContext';

const MODE_COLORS = { ROAD: '#DC2626', RAIL: '#2563EB' };
const PIE_COLORS = Object.values(MODE_COLORS);

export default function LogisticsOptimization() {
    const { helpers, data, coordinates } = useData();
    const [period, setPeriod] = useState(1);

    const topRoutes = helpers.topLogisticsRoutes(period, 10);
    const modeData = helpers.transportModeAnalysis(period);
    const routeLines = helpers.logisticsRouteLines(period, 20);

    const periodLogistics = data.logistics.filter(l => l.timePeriod === period);
    const totalCost = periodLogistics.reduce((s, l) => s + l.freightCost + l.handlingCost, 0);
    const avgCost = periodLogistics.length ? +(totalCost / periodLogistics.length).toFixed(0) : 0;

    const polylines = routeLines.map((r, i) => ({
        positions: [[r.from.lat, r.from.lon], [r.to.lat, r.to.lon]],
        color: MODE_COLORS[r.transport] || '#94A3B8',
        weight: 2.5,
        popup: `${r.fromCode} → ${r.toCode}\nCost: ₹${r.cost.toLocaleString()}\nMode: ${r.transport}`,
    }));

    const mapMarkers = Object.entries(coordinates)
        .filter(([code]) => routeLines.some(r => r.fromCode === code || r.toCode === code))
        .map(([code, c]) => ({
            lat: c.lat, lon: c.lon, name: c.name,
            details: code,
        }));

    return (
        <div>
            <div className="page-header">
                <h1>Logistics Optimization</h1>
                <p>Freight costs, routes, and transport mode analysis</p>
            </div>
            <PeriodSelector selected={period} onChange={setPeriod} />

            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <MetricCard icon="💰" label="Total Freight Cost" value={`₹${(totalCost / 1e6).toFixed(2)}M`} color="amber" />
                <MetricCard icon="📊" label="Avg Route Cost" value={`₹${avgCost.toLocaleString()}`} color="blue" />
                <MetricCard icon="🚛" label="Active Routes" value={periodLogistics.length} color="green" />
            </div>

            <ChartCard title={`Top Logistics Routes — Period ${period}`}>
                <ResponsiveContainer width="100%" height={380}>
                    <BarChart data={topRoutes} margin={{ top: 10, right: 20, left: 20, bottom: 70 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="fromIuCode" tickFormatter={(v, i) => `${v} → ${topRoutes[i]?.toIuguCode.slice(-3) || ''}`}
                            angle={-45} textAnchor="end" tick={{ fontSize: 10 }} />
                        <YAxis tickFormatter={v => `₹${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 12 }} />
                        <Tooltip formatter={v => [`₹${Number(v).toLocaleString()}`, 'Total Cost']} />
                        <Bar dataKey="totalCost" name="Total Cost" fill="#D97706" radius={[3, 3, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </ChartCard>

            <div className="charts-grid">
                <ChartCard title="Cost by Transport Mode">
                    <ResponsiveContainer width="100%" height={350}>
                        <PieChart>
                            <Pie data={modeData} cx="50%" cy="50%" innerRadius={75} outerRadius={125}
                                paddingAngle={3} dataKey="totalCost"
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                                {modeData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                            </Pie>
                            <Tooltip formatter={v => [`₹${Number(v).toLocaleString()}`]} />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Route Count by Mode">
                    <ResponsiveContainer width="100%" height={350}>
                        <BarChart data={modeData} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="name" tick={{ fontSize: 13 }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                            <Tooltip />
                            <Bar dataKey="routeCount" name="Routes" radius={[3, 3, 0, 0]}>
                                {modeData.map((d, i) => <Cell key={i} fill={MODE_COLORS[d.name] || PIE_COLORS[i]} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            <h2 className="section-title">Logistics Network Map</h2>
            <div className="map-section">
                <MapView polylines={polylines} circles={mapMarkers.map(m => ({
                    lat: m.lat, lon: m.lon, radius: 6,
                    color: m.details.startsWith('IU') ? '#0F172A' : '#059669',
                    fillColor: m.details.startsWith('IU') ? '#0F172A' : '#059669',
                    name: m.name, details: m.details,
                }))} height={440} />
                <div className="legend-card">
                    <h3>Transport Modes</h3>
                    <div className="legend-item"><span className="legend-dot red"></span> Road</div>
                    <div className="legend-item"><span className="legend-dot blue"></span> Rail</div>

                    <div style={{ margin: '1rem 0', borderTop: '1px solid #e2e8f0' }} />
                    <h3>Legend</h3>
                    <div className="legend-item"><span className="legend-dot" style={{ background: '#0F172A' }}></span> IU Plants</div>
                    <div className="legend-item"><span className="legend-dot green"></span> GU Plants</div>
                </div>
            </div>
        </div>
    );
}
