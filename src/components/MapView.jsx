import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix default marker icons in Leaflet + Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Custom colored marker icons
function createIcon(color) {
    return new L.DivIcon({
        className: '',
        html: `<div style="
      width:14px; height:14px;
      background:${color};
      border:2.5px solid white;
      border-radius:50%;
      box-shadow:0 2px 6px rgba(0,0,0,0.3);
    "></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
        popupAnchor: [0, -10],
    });
}

export const blueIcon = createIcon('#3B82F6');
export const greenIcon = createIcon('#10B981');
export const redIcon = createIcon('#EF4444');
export const orangeIcon = createIcon('#F59E0B');

export default function MapView({
    center = [20.5937, 78.9629],
    zoom = 5,
    markers = [],
    circles = [],
    polylines = [],
    height = 500,
}) {
    return (
        <div className="map-container" style={{ height }}>
            <MapContainer
                center={center}
                zoom={zoom}
                style={{ width: '100%', height: '100%' }}
                scrollWheelZoom={true}
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {markers.map((m, i) => (
                    <Marker key={`marker-${i}`} position={[m.lat, m.lon]} icon={m.icon || blueIcon}>
                        <Popup>
                            <strong>{m.name}</strong>
                            {m.details && <div style={{ marginTop: 4, fontSize: 12 }}>{m.details}</div>}
                        </Popup>
                    </Marker>
                ))}

                {circles.map((c, i) => (
                    <CircleMarker
                        key={`circle-${i}`}
                        center={[c.lat, c.lon]}
                        radius={c.radius || 8}
                        pathOptions={{
                            color: c.color || '#3B82F6',
                            fillColor: c.color || '#3B82F6',
                            fillOpacity: 0.6,
                            weight: 2,
                        }}
                    >
                        <Popup>
                            <strong>{c.name}</strong>
                            {c.details && <div style={{ marginTop: 4, fontSize: 12 }}>{c.details}</div>}
                        </Popup>
                    </CircleMarker>
                ))}

                {polylines.map((pl, i) => {
                    const pos = pl.positions
                        ? pl.positions
                        : [[pl.from.lat, pl.from.lon], [pl.to.lat, pl.to.lon]];
                    return (
                        <Polyline
                            key={`line-${i}`}
                            positions={pos}
                            pathOptions={{
                                color: pl.color || '#EF4444',
                                weight: pl.weight || 2,
                                opacity: pl.opacity || 0.6,
                                dashArray: pl.dashed ? '8 4' : undefined,
                            }}
                        >
                            {pl.popup && <Popup>{pl.popup}</Popup>}
                        </Polyline>
                    );
                })}
            </MapContainer>
        </div>
    );
}
