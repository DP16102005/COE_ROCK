import React from 'react';

export default function MetricCard({ icon, label, value, delta, deltaType, color = 'teal' }) {
    return (
        <div className={`metric-card ${color}`}>
            <div className="metric-icon">{icon}</div>
            <div className="metric-label">{label}</div>
            <div className="metric-value">{value}</div>
            {delta && (
                <div className={`metric-delta ${deltaType === 'positive' ? 'positive' : deltaType === 'negative' ? 'negative' : ''}`}>
                    {deltaType === 'positive' ? '↑' : deltaType === 'negative' ? '↓' : '→'} {delta}
                </div>
            )}
        </div>
    );
}
