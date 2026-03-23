import React, { useState, useMemo, useCallback } from 'react';
import LiveTrackingMap from '../components/LiveTrackingMap';
import { useData } from '../context/DataContext';

function TransportBadge({ mode }) {
    const m = mode || 'ROAD';
    const labels = { ROAD: '🚛 Road', RAIL: '🚂 Rail' };
    return (
        <span className={`mode-badge ${m.toLowerCase()}`}>
            {labels[m] || m}
        </span>
    );
}

function StatusBadge({ status }) {
    const isOnTime = status === 'on-time';
    return (
        <span className={`badge ${isOnTime ? 'success' : 'danger'}`}>
            {isOnTime ? '✓ On Time' : '⚠ Delayed'}
        </span>
    );
}

export default function LiveTracking() {
    const { helpers } = useData();
    const [speed, setSpeed] = useState(1);
    const [isPlaying, setIsPlaying] = useState(true);
    const [transportFilter, setTransportFilter] = useState('ALL');
    const [selectedId, setSelectedId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');

    const allShipments = useMemo(() => helpers.activeShipments(), [helpers]);

    const shipments = useMemo(() => {
        let filtered = allShipments;
        if (transportFilter !== 'ALL') {
            filtered = filtered.filter(s => s.transport === transportFilter);
        }
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            filtered = filtered.filter(s =>
                s.id.toLowerCase().includes(q) ||
                s.from.name.toLowerCase().includes(q) ||
                s.to.name.toLowerCase().includes(q) ||
                s.fromCode.toLowerCase().includes(q) ||
                s.toCode.toLowerCase().includes(q) ||
                (s.vehicleNumber && s.vehicleNumber.toLowerCase().includes(q))
            );
        }
        return filtered;
    }, [allShipments, transportFilter, searchQuery]);

    const selectedShipment = useMemo(() => shipments.find(s => s.id === selectedId), [shipments, selectedId]);

    const onTime = shipments.filter(s => s.status === 'on-time').length;
    const delayed = shipments.filter(s => s.status === 'delayed').length;

    const handleSelectShipment = useCallback((id) => {
        setSelectedId(prev => prev === id ? null : id);
    }, []);

    return (
        <div className="tracking-page">
            <div className="page-header" style={{ marginBottom: '0.75rem' }}>
                <h1>📡 Live Shipment Tracking</h1>
                <p>Real-time view of clinker shipments across the supply network</p>
            </div>

            {/* Stats */}
            <div className="tracking-stats">
                <div className="tracking-stat">
                    <div>
                        <div className="stat-value">{shipments.length}</div>
                        <div className="stat-label">Active Shipments</div>
                    </div>
                </div>
                <div className="tracking-stat">
                    <div>
                        <div className="stat-value" style={{ color: '#059669' }}>{onTime}</div>
                        <div className="stat-label">On Time</div>
                    </div>
                </div>
                <div className="tracking-stat">
                    <div>
                        <div className="stat-value" style={{ color: '#DC2626' }}>{delayed}</div>
                        <div className="stat-label">Delayed</div>
                    </div>
                </div>
                <div className="tracking-stat">
                    <div>
                        <div className="stat-value">{shipments.length > 0 ? `${Math.round(onTime / shipments.length * 100)}%` : '—'}</div>
                        <div className="stat-label">On-Time Rate</div>
                    </div>
                </div>
            </div>

            {/* Controls */}
            <div className="tracking-controls">
                <button
                    className={`play-btn ${!isPlaying ? 'paused' : ''}`}
                    onClick={() => setIsPlaying(p => !p)}
                >
                    {isPlaying ? '⏸ Pause' : '▶ Play'}
                </button>

                <div className="speed-controls">
                    <span style={{ fontSize: '0.8125rem', color: '#64748B', marginRight: 4 }}>Speed:</span>
                    {[1, 2, 5].map(s => (
                        <button key={s} className={`speed-btn ${speed === s ? 'active' : ''}`} onClick={() => setSpeed(s)}>
                            {s}x
                        </button>
                    ))}
                </div>

                <select className="filter-select" value={transportFilter} onChange={e => setTransportFilter(e.target.value)}>
                    <option value="ALL">All Modes</option>
                    <option value="ROAD">🚛 Road</option>
                    <option value="RAIL">🚂 Rail</option>
                </select>

                <div className="tracking-search">
                    <input
                        type="text"
                        className="tracking-search-input"
                        placeholder="🔍 Search shipments..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            {/* Map + Panel Layout */}
            <div className="tracking-body">
                {/* Shipment List Sidebar */}
                <div className="shipment-list">
                    <div className="shipment-list-header">
                        <h3>Shipments ({shipments.length})</h3>
                    </div>
                    <div className="shipment-list-scroll">
                        {shipments.map(s => (
                            <div
                                key={s.id}
                                className={`shipment-list-item ${s.id === selectedId ? 'selected' : ''}`}
                                onClick={() => handleSelectShipment(s.id)}
                            >
                                <div className="shipment-item-header">
                                    <span className="shipment-item-id">{s.id}</span>
                                    <StatusBadge status={s.status} />
                                </div>
                                <div className="shipment-item-route">
                                    <span className="route-from">{s.fromCode}</span>
                                    <span className="route-arrow">→</span>
                                    <span className="route-to">{s.toCode}</span>
                                </div>
                                <div className="shipment-item-meta">
                                    <TransportBadge mode={s.transport} />
                                    <span className="shipment-eta">ETA: {s.eta}</span>
                                </div>
                                {/* Progress bar */}
                                <div className="shipment-progress-bar">
                                    <div
                                        className="shipment-progress-fill"
                                        style={{
                                            width: `${Math.round(s.progress * 100)}%`,
                                            background: s.status === 'on-time'
                                                ? 'linear-gradient(90deg, #059669, #10B981)'
                                                : 'linear-gradient(90deg, #DC2626, #F87171)',
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Map */}
                <div className="tracking-map-wrapper">
                    <LiveTrackingMap
                        shipments={shipments}
                        speed={speed}
                        isPlaying={isPlaying}
                        selectedId={selectedId}
                        onSelectShipment={handleSelectShipment}
                    />
                </div>

                {/* Detail Panel */}
                {selectedShipment && (
                    <div className="shipment-detail-panel">
                        <div className="detail-panel-header">
                            <h3>{selectedShipment.id}</h3>
                            <button className="detail-close-btn" onClick={() => setSelectedId(null)}>✕</button>
                        </div>

                        <div className="detail-panel-body">
                            {/* Route Section */}
                            <div className="detail-route-section">
                                <div className="detail-route-point">
                                    <div className="route-dot origin-dot" />
                                    <div>
                                        <div className="route-label">Origin</div>
                                        <div className="route-name">{selectedShipment.from.name}</div>
                                        <div className="route-code">{selectedShipment.fromCode}</div>
                                    </div>
                                </div>
                                <div className="route-connector" />
                                <div className="detail-route-point">
                                    <div className="route-dot dest-dot" />
                                    <div>
                                        <div className="route-label">Destination</div>
                                        <div className="route-name">{selectedShipment.to.name}</div>
                                        <div className="route-code">{selectedShipment.toCode}</div>
                                    </div>
                                </div>
                            </div>

                            {/* Progress */}
                            <div className="detail-progress-section">
                                <div className="detail-progress-header">
                                    <span>Trip Progress</span>
                                    <span className="detail-progress-pct">{Math.round(selectedShipment.progress * 100)}%</span>
                                </div>
                                <div className="detail-progress-bar">
                                    <div
                                        className="detail-progress-fill"
                                        style={{
                                            width: `${Math.round(selectedShipment.progress * 100)}%`,
                                            background: selectedShipment.status === 'on-time'
                                                ? 'linear-gradient(90deg, #059669, #34D399)'
                                                : 'linear-gradient(90deg, #DC2626, #F87171)',
                                        }}
                                    />
                                </div>
                            </div>

                            {/* Details Grid */}
                            <div className="detail-info-grid">
                                <div className="detail-info-item">
                                    <div className="detail-info-label">Transport</div>
                                    <div className="detail-info-value"><TransportBadge mode={selectedShipment.transport} /></div>
                                </div>
                                <div className="detail-info-item">
                                    <div className="detail-info-label">Status</div>
                                    <div className="detail-info-value"><StatusBadge status={selectedShipment.status} /></div>
                                </div>
                                <div className="detail-info-item">
                                    <div className="detail-info-label">ETA</div>
                                    <div className="detail-info-value" style={{ fontWeight: 700, fontSize: '1rem' }}>
                                        ⏱ {selectedShipment.eta}
                                    </div>
                                </div>
                                <div className="detail-info-item">
                                    <div className="detail-info-label">Freight Cost</div>
                                    <div className="detail-info-value" style={{ fontWeight: 700, color: '#0F172A' }}>
                                        ₹{selectedShipment.freightCost.toFixed(0)}
                                    </div>
                                </div>
                                {selectedShipment.vehicleNumber && (
                                    <div className="detail-info-item">
                                        <div className="detail-info-label">Vehicle</div>
                                        <div className="detail-info-value" style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: '0.8rem' }}>
                                            {selectedShipment.vehicleNumber}
                                        </div>
                                    </div>
                                )}
                                {selectedShipment.weight && (
                                    <div className="detail-info-item">
                                        <div className="detail-info-label">Weight</div>
                                        <div className="detail-info-value" style={{ fontWeight: 600 }}>
                                            {selectedShipment.weight} tons
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
