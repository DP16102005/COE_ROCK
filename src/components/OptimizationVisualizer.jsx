import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { indiaCoordinates } from '../data/mockData';
import { REGION_COLORS } from '../constants/theme';

// Custom pulsing icon for IUs
const iuIcon = L.divIcon({
    className: 'custom-div-icon',
    html: "<div style='background-color:#3b82f6; width:12px; height:12px; border-radius:50%; border:2px solid white; box-shadow: 0 0 10px #3b82f6;'></div>",
    iconSize: [12, 12],
    iconAnchor: [6, 6]
});

export default function OptimizationVisualizer({ flows, inventory, currentPeriod, narrativeStep }) {
    const [animationFrame, setAnimationFrame] = useState(0);

    // Animation loop
    useEffect(() => {
        let frame;
        const animate = () => {
            setAnimationFrame(prev => (prev + 0.5) % 100);
            frame = requestAnimationFrame(animate);
        };
        frame = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(frame);
    }, []);

    const center = [22.5937, 82.9629]; 
    const isStep = (s) => narrativeStep === s;

    return (
        <MapContainer center={center} zoom={5} style={{ height: '100%', width: '100%', background: '#020617' }} zoomControl={false}>
            <TileLayer
                attribution='&copy; CARTO'
                url={import.meta.env.VITE_CARTO_TILE_URL || "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"}
            />

            {/* Only show flows if in optimization or summary step */}
            {(isStep('optimization') || isStep('summary')) && flows.map((flow, idx) => {
                const fromCoords = indiaCoordinates[flow.source];
                const toCoords = indiaCoordinates[flow.target];
                if (!fromCoords || !toCoords) return null;

                const positions = [[fromCoords.lat, fromCoords.lon], [toCoords.lat, toCoords.lon]];
                const progress = animationFrame / 100;
                const partLat = fromCoords.lat + (toCoords.lat - fromCoords.lat) * progress;
                const partLon = fromCoords.lon + (toCoords.lon - fromCoords.lon) * progress;

                // Only show top 15 labels to avoid mess
                const showLabel = idx < 12 && isStep('optimization');

                return (
                    <React.Fragment key={idx}>
                        <Polyline positions={positions} pathOptions={{ 
                            color: flow.mode === 'RAIL' ? '#3b82f6' : '#ef4444', 
                            weight: Math.max(1, flow.value / 12000), opacity: 0.15, dashArray: '5, 10' 
                        }} />
                        <CircleMarker center={[partLat, partLon]} radius={Math.max(3, flow.value / 12000)} pathOptions={{ 
                            fillColor: flow.mode === 'RAIL' ? '#60a5fa' : '#f87171', color: 'white', weight: 1, fillOpacity: 0.8 
                        }} />
                        {showLabel && (
                            <Marker position={[partLat, partLon]} icon={L.divIcon({
                                className: 'flow-label',
                                html: `<div style="background: #1e293b; color: white; padding: 1px 4px; border-radius: 4px; font-size: 9px; border: 1px solid #3b82f6;">${Math.round(flow.value/1000)}k MT</div>`,
                                iconAnchor: [-10, 0]
                            })} />
                        )}
                    </React.Fragment>
                );
            })}

            {/* Render Nodes with Step-based Visibility */}
            {Object.entries(indiaCoordinates).map(([code, coords]) => {
                const isIU = code.startsWith('IU');
                const isShortage = !isIU && inventory[code]?.[currentPeriod] < 20000;
                
                // Dim logic
                let opacity = 0.8;
                if (isStep('shortage') && !isShortage) opacity = 0.2;
                if (isStep('demand') && isIU) opacity = 0.3;

                return (
                    <CircleMarker 
                        key={code}
                        center={[coords.lat, coords.lon]}
                        radius={isIU ? 7 : 5}
                        className={isShortage && (isStep('shortage') || isStep('summary')) ? 'shortage-blink' : ''}
                        pathOptions={{
                            fillColor: isIU ? '#2563eb' : (isShortage && isStep('shortage') ? '#ef4444' : '#059669'),
                            color: 'white', weight: 2, fillOpacity: opacity
                        }}
                    >
                        <Popup><strong>{code}</strong></Popup>
                    </CircleMarker>
                );
            })}
        </MapContainer>
    );
}
