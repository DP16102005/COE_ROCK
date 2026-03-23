import React, { useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { useData } from '../context/DataContext';

const navItems = [
    { to: '/', icon: '📊', label: 'Overview' },
    { to: '/demand', icon: '📈', label: 'Demand Analysis' },
    { to: '/capacity', icon: '🏭', label: 'Capacity Planning' },
    { to: '/logistics', icon: '🚛', label: 'Logistics' },
    { to: '/tracking', icon: '📡', label: 'Live Tracking', live: true },
    { to: '/performance', icon: '⚡', label: 'Performance' },
    { to: '/inventory', icon: '📦', label: 'Inventory' },
    { to: '/geography', icon: '🗺️', label: 'Geography' },
    { to: '/optimization', icon: '🎯', label: 'Optimization', highlight: true },
    { to: '/scenarios', icon: '🔮', label: 'Scenario Analysis', highlight: true },
    { to: '/simulation', icon: '📡', label: 'Digital Twin Simulation', highlight: true },
];

export default function Sidebar() {
    const { uploadFile, resetToMock, uploadStatus, fileName } = useData();
    const fileRef = useRef(null);

    const handleFile = (e) => {
        const file = e.target.files?.[0];
        if (file) uploadFile(file);
    };

    return (
        <nav className="sidebar">
            <div className="sidebar-logo">
                <div className="logo-icon">C</div>
                <div>
                    <h2>Clinker SCM</h2>
                    <span>Supply Chain Ops</span>
                </div>
            </div>

            <div className="sidebar-nav">
                <div className="sidebar-section-label">Navigation</div>
                {navItems.map(item => (
                    <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                    >
                        <span className="link-icon">{item.icon}</span>
                        <span>{item.label}</span>
                        {item.live && <span className="live-dot"></span>}
                    </NavLink>
                ))}
            </div>

            <div className="sidebar-upload">
                <div className="sidebar-section-label" style={{ padding: '0 0 8px' }}>Data Source</div>
                <div
                    className={`upload-zone ${uploadStatus === 'loaded' ? 'loaded' : ''}`}
                    onClick={() => fileRef.current?.click()}
                >
                    <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} />
                    {uploadStatus === 'loaded' ? (
                        <>
                            <div className="upload-icon">✅</div>
                            <p style={{ fontWeight: 600 }}>{fileName}</p>
                            <p style={{ marginTop: 4, fontSize: '0.625rem', cursor: 'pointer' }}
                                onClick={(e) => { e.stopPropagation(); resetToMock(); }}>
                                Reset to demo data
                            </p>
                        </>
                    ) : uploadStatus === 'loading' ? (
                        <>
                            <div className="upload-icon">⏳</div>
                            <p>Parsing file...</p>
                        </>
                    ) : (
                        <>
                            <div className="upload-icon">📄</div>
                            <p>Drop Excel/CSV here<br />or click to browse</p>
                        </>
                    )}
                </div>
            </div>

            <div className="sidebar-user">
                <div className="user-avatar">SC</div>
                <div className="user-info">
                    <h4>Supply Chain Ops</h4>
                    <p>Administrator</p>
                </div>
            </div>
        </nav>
    );
}
