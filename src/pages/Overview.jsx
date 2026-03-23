import React from 'react';
import {
    BarChart, Bar, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, ResponsiveContainer, ComposedChart,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import MapView from '../components/MapView';
import { blueIcon, greenIcon } from '../components/MapView';
import { useData } from '../context/DataContext';

export default function Overview() {
    const { helpers, coordinates } = useData();

    const td = helpers.totalDemand();
    const tc = helpers.totalCapacity();
    const utilization = tc ? ((td / tc) * 100).toFixed(1) : 0;
    const avgProd = helpers.avgProductionCost();
    const avgFreight = helpers.avgFreightCost();
    const iuCount = helpers.iuCount();
    const guCount = helpers.guCount();
    const periodData = helpers.demandVsCapacityByPeriod();
    const topIUs = helpers.topIUsByCapacity(5);

    const markers = Object.entries(coordinates).map(([code, coord]) => ({
        lat: coord.lat,
        lon: coord.lon,
        name: coord.name,
        icon: code.startsWith('IU') ? blueIcon : greenIcon,
        details: `${code} · ${code.startsWith('IU') ? 'Production Unit' : 'Grinding Unit'}`,
    }));

    return (
        <div>
            <div className="page-header">
                <h1>Overview Dashboard</h1>
                <p>Clinker supply chain performance at a glance</p>
            </div>

            <div className="metrics-grid">
                <MetricCard icon="📦" label="Total Demand" value={`${(td / 1e6).toFixed(1)}M`} color="blue" />
                <MetricCard icon="🏭" label="Total Capacity" value={`${(tc / 1e6).toFixed(1)}M`} color="green" />
                <MetricCard icon="📊" label="Utilization" value={`${utilization}%`}
                    delta={utilization > 80 ? 'High load' : 'Optimal'} deltaType={utilization > 90 ? 'negative' : 'positive'} color="amber" />
                <MetricCard icon="💰" label="Avg Production Cost" value={`₹${avgProd.toLocaleString()}`} color="teal" />
                <MetricCard icon="🏗️" label="IU Plants" value={iuCount} color="blue" />
                <MetricCard icon="⚙️" label="GU Plants" value={guCount} color="green" />
                <MetricCard icon="🚛" label="Avg Freight Cost" value={`₹${avgFreight.toLocaleString()}`} color="red" />
            </div>

            <ChartCard title="Demand vs Capacity & Utilization by Period">
                <ResponsiveContainer width="100%" height={380}>
                    <ComposedChart data={periodData} margin={{ top: 10, right: 30, left: 20, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="period" tick={{ fontSize: 13 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} />
                        <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fontSize: 12 }} tickFormatter={v => `${v}%`} />
                        <Tooltip formatter={(val, name) => name === 'Utilization' ? [`${val}%`, name] : [`${(val / 1e6).toFixed(2)}M`, name]} />
                        <Legend />
                        <Bar yAxisId="left" dataKey="demand" name="Demand" fill="#2563EB" radius={[3, 3, 0, 0]} barSize={45} />
                        <Bar yAxisId="left" dataKey="capacity" name="Capacity" fill="#059669" radius={[3, 3, 0, 0]} barSize={45} />
                        <Line yAxisId="right" dataKey="utilization" name="Utilization" stroke="#D97706" strokeWidth={2.5} dot={{ r: 4, fill: '#D97706' }} />
                    </ComposedChart>
                </ResponsiveContainer>
            </ChartCard>

            <h2 className="section-title" style={{ marginTop: '1.5rem' }}>Plant Locations</h2>
            <div className="map-section">
                <MapView markers={markers} height={480} />
                <div>
                    <div className="legend-card">
                        <h3>Legend</h3>
                        <div className="legend-item"><span className="legend-dot blue"></span> IU Plants (Production)</div>
                        <div className="legend-item"><span className="legend-dot green"></span> GU Plants (Grinding)</div>
                        <div className="top-items-list">
                            <h4>Top IUs by Capacity</h4>
                            {topIUs.map(iu => (
                                <div className="top-item" key={iu.code}>
                                    <span className="item-code">{iu.code}</span>
                                    <span className="item-value">{(iu.capacity / 1000).toFixed(0)}K</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
