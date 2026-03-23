import React from 'react';
import {
    BarChart, Bar, PieChart, Pie, Cell,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import MapView from '../components/MapView';
import { useData } from '../context/DataContext';

const REGION_COLORS = ['#2563EB', '#059669', '#D97706', '#DC2626', '#0D9488', '#EA580C', '#0891B2', '#4F46E5'];

export default function GeographicAnalysis() {
    const { helpers, coordinates } = useData();

    const regional = helpers.regionalAnalysis();
    const routeLines = helpers.logisticsRouteLines(1, 25);

    const totalRegions = regional.length;
    const maxDemandRegion = regional.reduce((a, b) => (a.demand > b.demand ? a : b), { region: '—', demand: 0 });
    const avgRegionUtil = regional.length ? +(regional.reduce((s, r) => s + (r.capacity ? (r.demand / r.capacity) * 100 : 0), 0) / regional.length).toFixed(1) : 0;
    const totalPlants = regional.reduce((s, r) => s + r.plants, 0);

    // Map circles for IU/GU
    const iuCircles = Object.entries(coordinates)
        .filter(([code]) => code.startsWith('IU'))
        .map(([code, c]) => ({
            lat: c.lat, lon: c.lon,
            radius: Math.max(5, Math.min(18, 5 + Math.random() * 13)),
            color: '#2563EB', fillColor: '#2563EB', fillOpacity: 0.4,
            name: c.name, details: `${code} (IU)`,
        }));
    const guCircles = Object.entries(coordinates)
        .filter(([code]) => code.startsWith('GU'))
        .map(([code, c]) => ({
            lat: c.lat, lon: c.lon,
            radius: Math.max(4, Math.min(14, 4 + Math.random() * 10)),
            color: '#059669', fillColor: '#059669', fillOpacity: 0.4,
            name: c.name, details: `${code} (GU)`,
        }));

    const polylines = routeLines.map(r => ({
        positions: [[r.from.lat, r.from.lon], [r.to.lat, r.to.lon]],
        color: r.transport === 'RAIL' ? '#2563EB' : '#DC2626',
        weight: 1.5, opacity: 0.3,
    }));

    // Regional charts
    const demandCapData = regional.map(r => ({
        region: r.region.length > 8 ? r.region.slice(0, 8) + '…' : r.region,
        demand: r.demand, capacity: r.capacity,
    }));

    return (
        <div>
            <div className="page-header">
                <h1>Geographic Analysis</h1>
                <p>Regional distribution, plant mapping, and logistics network</p>
            </div>

            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <MetricCard icon="🌍" label="Regions" value={totalRegions} color="blue" />
                <MetricCard icon="🏆" label="Highest Demand" value={maxDemandRegion.region} color="green" />
                <MetricCard icon="📊" label="Avg Regional Util" value={`${avgRegionUtil}%`} color="amber" />
                <MetricCard icon="🏗️" label="Total Plants" value={totalPlants} color="teal" />
            </div>

            <h2 className="section-title">Supply Chain Network Map</h2>
            <div className="map-section">
                <MapView circles={[...iuCircles, ...guCircles]} polylines={polylines} height={500} />
                <div className="legend-card">
                    <h3>Map Legend</h3>
                    <div className="legend-item"><span className="legend-dot blue"></span> IU Plants (by capacity)</div>
                    <div className="legend-item"><span className="legend-dot green"></span> GU Plants (by demand)</div>
                    <div style={{ margin: '0.75rem 0', borderTop: '1px solid #e2e8f0' }} />
                    <h3>Transport Routes</h3>
                    <div className="legend-item"><span className="legend-dot red"></span> Road</div>
                    <div className="legend-item"><span className="legend-dot blue"></span> Rail</div>

                </div>
            </div>

            <div className="charts-grid">
                <ChartCard title="Regional Demand vs Capacity">
                    <ResponsiveContainer width="100%" height={380}>
                        <BarChart data={demandCapData} margin={{ top: 10, right: 20, left: 20, bottom: 60 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="region" angle={-30} textAnchor="end" tick={{ fontSize: 11 }} />
                            <YAxis tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 12 }} />
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                            <Legend />
                            <Bar dataKey="demand" name="Demand" fill="#2563EB" radius={[3, 3, 0, 0]} />
                            <Bar dataKey="capacity" name="Capacity" fill="#059669" radius={[3, 3, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>

                <ChartCard title="Demand Distribution by Region">
                    <ResponsiveContainer width="100%" height={380}>
                        <PieChart>
                            <Pie data={regional.map(r => ({ name: r.region, value: r.demand }))} cx="50%" cy="50%"
                                innerRadius={75} outerRadius={130} paddingAngle={2} dataKey="value"
                                label={({ name, percent }) => percent > 0.04 ? `${name.slice(0, 8)} ${(percent * 100).toFixed(0)}%` : ''}>
                                {regional.map((_, i) => <Cell key={i} fill={REGION_COLORS[i % REGION_COLORS.length]} />)}
                            </Pie>
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            <ChartCard title="Regional Performance Metrics">
                <ResponsiveContainer width="100%" height={350}>
                    <BarChart data={regional.map(r => ({
                        region: r.region.length > 8 ? r.region.slice(0, 8) + '…' : r.region,
                        utilization: r.capacity ? +((r.demand / r.capacity) * 100).toFixed(1) : 0,
                        plants: r.plants,
                    }))} margin={{ top: 10, right: 20, left: 20, bottom: 60 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="region" angle={-30} textAnchor="end" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="utilization" name="Utilization %" fill="#0D9488" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="plants" name="Plant Count" fill="#D97706" radius={[3, 3, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </ChartCard>
        </div>
    );
}
