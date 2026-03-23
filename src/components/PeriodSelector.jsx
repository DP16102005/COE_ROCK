import React from 'react';

export default function PeriodSelector({ selected, onChange }) {
    return (
        <div className="period-selector">
            <label>Time Period:</label>
            {[1, 2, 3].map(p => (
                <button
                    key={p}
                    className={`period-btn ${selected === p ? 'active' : ''}`}
                    onClick={() => onChange(p)}
                >
                    Period {p}
                </button>
            ))}
        </div>
    );
}
