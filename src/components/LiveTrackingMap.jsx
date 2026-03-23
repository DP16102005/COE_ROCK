import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { MapContainer, TileLayer, Polyline, Popup, CircleMarker, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
    getHeading,
    interpolateAlongRoute,
    splitRouteAtProgress,
    fetchAllRoutes,
} from '../data/routeUtils';

// ---- SVG Icons ----
const TRUCK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>`;
const TRAIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>`;

function getTransportSvg(mode) {
    if (mode === 'RAIL') return TRAIN_SVG;
    return TRUCK_SVG;
}

import { TRANSPORT_COLORS } from '../constants/theme';

function getTransportColor(mode) {
    return TRANSPORT_COLORS[mode] || '#94A3B8';
}

function getTransportGlow(mode) {
    if (mode === 'RAIL') return 'rgba(37,99,235,0.35)';
    return 'rgba(220,38,38,0.35)';
}

// ---- Animated Vehicle Markers ----
function AnimatedTrucks({ shipments, speed, isPlaying, routeCache, selectedId, onSelectShipment }) {
    const map = useMap();
    const markersRef = useRef({});
    const animFrameRef = useRef(null);
    const progressRef = useRef({});

    // Initialize progress
    useEffect(() => {
        shipments.forEach(s => {
            if (progressRef.current[s.id] === undefined) {
                progressRef.current[s.id] = s.progress;
            }
        });
    }, [shipments]);

    // Create / update markers
    useEffect(() => {
        // Remove stale markers
        Object.keys(markersRef.current).forEach(id => {
            if (!shipments.find(s => s.id === id)) {
                map.removeLayer(markersRef.current[id]);
                delete markersRef.current[id];
                delete progressRef.current[id];
            }
        });

        shipments.forEach(s => {
            let wp = routeCache[s.id];
            if (!wp) wp = [[s.from.lat, s.from.lon], [s.to.lat, s.to.lon]];
            if (wp.length < 2) return;

            const p = progressRef.current[s.id] || s.progress;
            const { position } = interpolateAlongRoute(wp, p);
            const color = getTransportColor(s.transport);
            const isSelected = s.id === selectedId;

            const nearP = Math.min(p + 0.02, 1);
            const { position: nextPos } = interpolateAlongRoute(wp, nearP);
            const heading = getHeading(position, nextPos);

            const iconHtml = `<div class="vehicle-marker ${isSelected ? 'selected' : ''}" style="
                color:${color};
                border-color:${color};
                transform:rotate(${heading - 90}deg);
                box-shadow: 0 2px 10px ${getTransportGlow(s.transport)};
            ">${getTransportSvg(s.transport)}</div>`;

            const icon = L.divIcon({
                className: 'vehicle-marker-icon',
                html: iconHtml,
                iconSize: [32, 32],
                iconAnchor: [16, 16],
            });

            if (!markersRef.current[s.id]) {
                const marker = L.marker([position[0], position[1]], { icon, zIndexOffset: isSelected ? 1000 : 0 }).addTo(map);
                marker.on('click', () => onSelectShipment(s.id));
                markersRef.current[s.id] = marker;
            } else {
                markersRef.current[s.id].setLatLng([position[0], position[1]]);
                markersRef.current[s.id].setIcon(icon);
                markersRef.current[s.id].setZIndexOffset(isSelected ? 1000 : 0);
            }
        });
    }, [shipments, map, routeCache, selectedId, onSelectShipment]);

    // Animation loop
    useEffect(() => {
        if (!isPlaying) {
            if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
            return;
        }

        let lastTime = performance.now();
        const tick = (now) => {
            const dt = (now - lastTime) / 1000;
            lastTime = now;

            shipments.forEach(s => {
                let wp = routeCache[s.id];
                if (!wp) wp = [[s.from.lat, s.from.lon], [s.to.lat, s.to.lon]];
                if (wp.length < 2) return;

                let p = progressRef.current[s.id] || 0;
                p += dt * 0.015 * speed;
                if (p > 1) p = 0;
                progressRef.current[s.id] = p;

                const { position } = interpolateAlongRoute(wp, p);
                if (markersRef.current[s.id]) {
                    markersRef.current[s.id].setLatLng([position[0], position[1]]);

                    const nearP = Math.min(p + 0.02, 1);
                    const { position: nextPos } = interpolateAlongRoute(wp, nearP);
                    const heading = getHeading(position, nextPos);
                    const color = getTransportColor(s.transport);
                    const isSelected = s.id === selectedId;

                    const icon = L.divIcon({
                        className: 'vehicle-marker-icon',
                        html: `<div class="vehicle-marker ${isSelected ? 'selected' : ''}" style="
                            color:${color};
                            border-color:${color};
                            transform:rotate(${heading - 90}deg);
                            box-shadow: 0 2px 10px ${getTransportGlow(s.transport)};
                        ">${getTransportSvg(s.transport)}</div>`,
                        iconSize: [32, 32],
                        iconAnchor: [16, 16],
                    });
                    markersRef.current[s.id].setIcon(icon);
                }
            });

            animFrameRef.current = requestAnimationFrame(tick);
        };

        animFrameRef.current = requestAnimationFrame(tick);
        return () => { if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current); };
    }, [isPlaying, speed, shipments, routeCache, selectedId]);

    // Cleanup
    useEffect(() => {
        return () => {
            Object.values(markersRef.current).forEach(m => map.removeLayer(m));
            markersRef.current = {};
        };
    }, [map]);

    return null;
}

// ---- Map auto-fit on selection ----
function FitToSelection({ selectedShipment, routeCache }) {
    const map = useMap();

    useEffect(() => {
        if (!selectedShipment) return;
        const wp = routeCache[selectedShipment.id];
        if (!wp || wp.length < 2) return;

        const bounds = L.latLngBounds(wp.map(p => [p[0], p[1]]));
        map.fitBounds(bounds, { padding: [60, 60], maxZoom: 8, duration: 0.5 });
    }, [selectedShipment, routeCache, map]);

    return null;
}

// ---- Loading Indicator ----
function LoadingOverlay({ loading, total, loaded }) {
    if (!loading) return null;
    return (
        <div className="route-loading-overlay">
            <div className="route-loading-content">
                <div className="route-loading-spinner" />
                <div className="route-loading-text">
                    Fetching road directions...
                </div>
                <div className="route-loading-progress">
                    {loaded} / {total} routes
                </div>
            </div>
        </div>
    );
}

// ---- Main Map Component ----
export default function LiveTrackingMap({ shipments, speed, isPlaying, selectedId, onSelectShipment }) {
    const [routeCache, setRouteCache] = useState({});
    const [loading, setLoading] = useState(false);
    const [loadedCount, setLoadedCount] = useState(0);
    const fetchedRef = useRef(new Set());

    // Clear fetch tracker if shipments change fundamentally (e.g. on CSV upload)
    useEffect(() => {
        fetchedRef.current.clear();
        setRouteCache({});
    }, [shipments.length, shipments[0]?.fromCode]);

    // Fetch real routes from OSRM when shipments change
    useEffect(() => {
        const unfetched = shipments.filter(s => !fetchedRef.current.has(s.id));
        if (unfetched.length === 0) return;

        let cancelled = false;
        setLoading(true);
        setLoadedCount(0);

        fetchAllRoutes(unfetched, (count) => {
            if (!cancelled) setLoadedCount(count);
        }).then(routes => {
            if (cancelled) return;
            unfetched.forEach(s => fetchedRef.current.add(s.id));
            setRouteCache(prev => ({ ...prev, ...routes }));
            setLoading(false);
        }).catch(err => {
            if (cancelled) return;
            console.error('Route fetching error:', err);
            setLoading(false);
        });

        return () => { cancelled = true; };
    }, [shipments]);

    const selectedShipment = useMemo(() => shipments.find(s => s.id === selectedId), [shipments, selectedId]);

    return (
        <div className="tracking-map" style={{ position: 'relative' }}>
            <LoadingOverlay loading={loading} total={shipments.length} loaded={loadedCount} />
            <MapContainer
                center={[22.5, 78.9]}
                zoom={5}
                style={{ width: '100%', height: '100%' }}
                scrollWheelZoom={true}
            >
                <TileLayer
                    attribution='&copy; <a href="https://carto.com/">CARTO</a>'
                    url={import.meta.env.VITE_CARTO_TILE_URL || "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"}
                />

                {/* Route polylines — completed + remaining */}
                {shipments.map(s => {
                    // Use OSRM route if available, otherwise fallback to simple curve
                    let wp = routeCache[s.id];
                    if (!wp) {
                        // Very simple straight line while waiting
                        wp = [[s.from.lat, s.from.lon], [s.to.lat, s.to.lon]];
                    }

                    if (wp.length < 2) return null;
                    const color = getTransportColor(s.transport);
                    const isSelected = s.id === selectedId;
                    const { completed, remaining } = splitRouteAtProgress(wp, s.progress);

                    return (
                        <React.Fragment key={`route-${s.id}`}>
                            {/* Glow underlay for selected */}
                            {isSelected && (
                                <Polyline
                                    positions={wp}
                                    pathOptions={{
                                        color: color,
                                        weight: 8,
                                        opacity: 0.2,
                                        lineCap: 'round',
                                        lineJoin: 'round',
                                    }}
                                    eventHandlers={{ click: () => onSelectShipment(s.id) }}
                                />
                            )}
                            {/* Completed portion — solid */}
                            <Polyline
                                positions={completed}
                                pathOptions={{
                                    color: color,
                                    weight: isSelected ? 4 : 3,
                                    opacity: isSelected ? 0.9 : 0.7,
                                    lineCap: 'round',
                                    lineJoin: 'round',
                                }}
                                eventHandlers={{ click: () => onSelectShipment(s.id) }}
                            />
                            {/* Remaining portion — dashed */}
                            <Polyline
                                positions={remaining}
                                pathOptions={{
                                    color: color,
                                    weight: isSelected ? 3 : 2,
                                    opacity: isSelected ? 0.5 : 0.25,
                                    dashArray: '8 6',
                                    lineCap: 'round',
                                    lineJoin: 'round',
                                }}
                                eventHandlers={{ click: () => onSelectShipment(s.id) }}
                            />
                        </React.Fragment>
                    );
                })}

                {/* Origin markers */}
                {shipments.map(s => (
                    <CircleMarker
                        key={`from-${s.id}`}
                        center={[s.from.lat, s.from.lon]}
                        radius={s.id === selectedId ? 7 : 5}
                        pathOptions={{
                            color: '#0F172A',
                            fillColor: '#0F172A',
                            fillOpacity: 0.8,
                            weight: s.id === selectedId ? 3 : 2,
                            className: s.id === selectedId ? 'pulse-marker' : '',
                        }}
                        eventHandlers={{ click: () => onSelectShipment(s.id) }}
                    >
                        <Popup>
                            <div style={{ fontFamily: 'Inter,sans-serif', minWidth: 120 }}>
                                <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 2 }}>📍 Origin</div>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{s.fromCode}</div>
                                <div style={{ fontSize: 11, color: '#64748B' }}>{s.from.name}</div>
                            </div>
                        </Popup>
                    </CircleMarker>
                ))}

                {/* Destination markers */}
                {shipments.map(s => (
                    <CircleMarker
                        key={`to-${s.id}`}
                        center={[s.to.lat, s.to.lon]}
                        radius={s.id === selectedId ? 7 : 5}
                        pathOptions={{
                            color: '#059669',
                            fillColor: '#059669',
                            fillOpacity: 0.8,
                            weight: s.id === selectedId ? 3 : 2,
                            className: s.id === selectedId ? 'pulse-marker-green' : '',
                        }}
                        eventHandlers={{ click: () => onSelectShipment(s.id) }}
                    >
                        <Popup>
                            <div style={{ fontFamily: 'Inter,sans-serif', minWidth: 120 }}>
                                <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 2 }}>🏁 Destination</div>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>{s.toCode}</div>
                                <div style={{ fontSize: 11, color: '#64748B' }}>{s.to.name}</div>
                            </div>
                        </Popup>
                    </CircleMarker>
                ))}

                {/* Animated vehicle markers */}
                <AnimatedTrucks
                    shipments={shipments}
                    speed={speed}
                    isPlaying={isPlaying}
                    routeCache={routeCache}
                    selectedId={selectedId}
                    onSelectShipment={onSelectShipment}
                />

                {/* Auto-fit on selection */}
                <FitToSelection selectedShipment={selectedShipment} routeCache={routeCache} />
            </MapContainer>
        </div>
    );
}
