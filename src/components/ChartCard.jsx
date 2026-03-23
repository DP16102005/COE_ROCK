import React from 'react';

export default function ChartCard({ title, children, controls }) {
    return (
        <div className="chart-card">
            <div className="chart-card-header">
                <h3>{title}</h3>
                {controls && <div>{controls}</div>}
            </div>
            <div className="chart-card-body">
                {children}
            </div>
        </div>
    );
}
