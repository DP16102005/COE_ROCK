import React, { useState } from 'react';
import {
    BarChart, Bar, ComposedChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell,
} from 'recharts';
import MetricCard from '../components/MetricCard';
import ChartCard from '../components/ChartCard';
import PeriodSelector from '../components/PeriodSelector';
import { useData } from '../context/DataContext';

export default function InventoryAnalysis() {
    const { data } = useData();
    const [period, setPeriod] = useState(1);

    const openingData = data.openingStock.filter(d => d.timePeriod === period);
    const closingData = data.closingStock.filter(d => d.timePeriod === period);

    // Merge opening + closing by code
    const stockMap = {};
    openingData.forEach(d => {
        stockMap[d.iuguCode] = { code: d.iuguCode, opening: d.openingStock, closing: 0, type: d.iuguCode.startsWith('IU') ? 'IU' : 'GU' };
    });
    closingData.forEach(d => {
        if (stockMap[d.iuguCode]) stockMap[d.iuguCode].closing = d.closingStock;
        else stockMap[d.iuguCode] = { code: d.iuguCode, opening: 0, closing: d.closingStock, type: d.iuguCode.startsWith('IU') ? 'IU' : 'GU' };
    });
    const stockData = Object.values(stockMap).map(d => ({
        ...d,
        change: d.closing - d.opening,
        turnover: d.opening > 0 ? +((d.opening - d.closing) / d.opening * 100).toFixed(1) : 0,
    }));

    // Aggregate
    const totalOpening = stockData.reduce((s, d) => s + d.opening, 0);
    const totalClosing = stockData.reduce((s, d) => s + d.closing, 0);
    const avgTurnover = stockData.length ? +(stockData.reduce((s, d) => s + d.turnover, 0) / stockData.length).toFixed(1) : 0;
    const lowStock = stockData.filter(d => d.closing < 10000);

    // Top 15 by opening stock for chart
    const top15 = [...stockData].sort((a, b) => b.opening - a.opening).slice(0, 15);

    // Stock by type
    const iuOpening = stockData.filter(d => d.type === 'IU').reduce((s, d) => s + d.opening, 0);
    const guOpening = stockData.filter(d => d.type === 'GU').reduce((s, d) => s + d.opening, 0);
    const iuClosing = stockData.filter(d => d.type === 'IU').reduce((s, d) => s + d.closing, 0);
    const guClosing = stockData.filter(d => d.type === 'GU').reduce((s, d) => s + d.closing, 0);
    const typeData = [
        { name: 'IU Plants', opening: iuOpening, closing: iuClosing },
        { name: 'GU Plants', opening: guOpening, closing: guClosing },
    ];

    // Stock trend across periods
    const trendData = [1, 2, 3].map(t => {
        const op = data.openingStock.filter(d => d.timePeriod === t).reduce((s, d) => s + d.openingStock, 0);
        const cl = data.closingStock.filter(d => d.timePeriod === t).reduce((s, d) => s + d.closingStock, 0);
        return { period: `Period ${t}`, opening: op, closing: cl, netChange: cl - op };
    });

    return (
        <div>
            <div className="page-header">
                <h1>📦 Inventory Analysis</h1>
                <p>Opening and closing stock levels, turnover rates, and safety stock indicators</p>
            </div>

            <PeriodSelector selected={period} onChange={setPeriod} />

            <div className="metrics-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <MetricCard icon="📥" label="Total Opening Stock" value={`${(totalOpening / 1e3).toFixed(0)}K`} color="blue" />
                <MetricCard icon="📤" label="Total Closing Stock" value={`${(totalClosing / 1e3).toFixed(0)}K`} color="green" />
                <MetricCard icon="🔄" label="Avg Turnover" value={`${avgTurnover}%`}
                    delta={avgTurnover > 20 ? 'High' : 'Normal'} deltaType={avgTurnover > 20 ? 'positive' : 'positive'} color="teal" />
                <MetricCard icon="⚠️" label="Low Stock Alerts" value={lowStock.length}
                    delta={lowStock.length > 0 ? `${lowStock.length} locations` : 'None'} deltaType={lowStock.length > 0 ? 'negative' : 'positive'} color="red" />
            </div>

            {/* Opening vs Closing by Plant */}
            <ChartCard title={`Opening vs Closing Stock — Top 15 Plants (Period ${period})`}>
                <ResponsiveContainer width="100%" height={400}>
                    <BarChart data={top15} margin={{ top: 10, right: 20, left: 20, bottom: 70 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="code" angle={-45} textAnchor="end" tick={{ fontSize: 10 }} />
                        <YAxis tickFormatter={v => `${(v / 1000).toFixed(0)}K`} tick={{ fontSize: 12 }} />
                        <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                        <Legend />
                        <Bar dataKey="opening" name="Opening Stock" fill="#2563EB" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="closing" name="Closing Stock" fill="#0D9488" radius={[3, 3, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </ChartCard>

            <div className="charts-grid">
                {/* Stock by Type */}
                <ChartCard title="Stock Levels by Plant Type">
                    <ResponsiveContainer width="100%" height={350}>
                        <BarChart data={typeData} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="name" tick={{ fontSize: 13 }} />
                            <YAxis tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 12 }} />
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                            <Legend />
                            <Bar dataKey="opening" name="Opening" fill="#2563EB" radius={[3, 3, 0, 0]} />
                            <Bar dataKey="closing" name="Closing" fill="#0D9488" radius={[3, 3, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </ChartCard>

                {/* Stock Trend */}
                <ChartCard title="Stock Trend Across Periods">
                    <ResponsiveContainer width="100%" height={350}>
                        <ComposedChart data={trendData} margin={{ top: 10, right: 20, left: 20, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                            <XAxis dataKey="period" tick={{ fontSize: 13 }} />
                            <YAxis tickFormatter={v => `${(v / 1e6).toFixed(1)}M`} tick={{ fontSize: 12 }} />
                            <Tooltip formatter={v => [`${Number(v).toLocaleString()} units`]} />
                            <Legend />
                            <Bar dataKey="opening" name="Opening Stock" fill="#2563EB" radius={[3, 3, 0, 0]} />
                            <Bar dataKey="closing" name="Closing Stock" fill="#0D9488" radius={[3, 3, 0, 0]} />
                            <Line dataKey="netChange" name="Net Change" stroke="#D97706" strokeWidth={2} dot={{ r: 4 }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </ChartCard>
            </div>

            {/* Low Stock Table */}
            {lowStock.length > 0 && (
                <ChartCard title="⚠️ Low Stock Alerts (Closing Stock < 10,000)">
                    <div style={{ overflowX: 'auto' }}>
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Plant Code</th>
                                    <th>Type</th>
                                    <th style={{ textAlign: 'right' }}>Opening</th>
                                    <th style={{ textAlign: 'right' }}>Closing</th>
                                    <th style={{ textAlign: 'right' }}>Change</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {lowStock.sort((a, b) => a.closing - b.closing).map(d => (
                                    <tr key={d.code}>
                                        <td style={{ fontWeight: 600 }}>{d.code}</td>
                                        <td><span className={`badge ${d.type === 'IU' ? 'info' : 'success'}`}>{d.type}</span></td>
                                        <td style={{ textAlign: 'right' }}>{d.opening.toLocaleString()}</td>
                                        <td style={{ textAlign: 'right' }}>{d.closing.toLocaleString()}</td>
                                        <td style={{ textAlign: 'right', color: d.change < 0 ? '#DC2626' : '#059669', fontWeight: 600 }}>
                                            {d.change > 0 ? '+' : ''}{d.change.toLocaleString()}
                                        </td>
                                        <td><span className="badge danger">Low Stock</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </ChartCard>
            )}
        </div>
    );
}
