import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { DistrictOverview } from '../types/aegis';

interface HeroAndhraMapProps {
  districts: DistrictOverview[];
}

interface CorridorNode {
  name: string;
  lat: number;
  lon: number;
  kind: 'coastal' | 'inland';
}

const COASTAL_CORRIDOR_NODES: CorridorNode[] = [
  { name: 'Srikakulam', lat: 18.2949, lon: 83.8938, kind: 'coastal' },
  { name: 'Visakhapatnam', lat: 17.6868, lon: 83.2185, kind: 'coastal' },
  { name: 'Kakinada', lat: 16.9891, lon: 82.2475, kind: 'coastal' },
  { name: 'Rajahmundry', lat: 17.0005, lon: 81.804, kind: 'inland' },
  { name: 'Amalapuram', lat: 16.5787, lon: 82.0061, kind: 'coastal' },
  { name: 'Eluru', lat: 16.7107, lon: 81.0952, kind: 'inland' },
  { name: 'Vijayawada', lat: 16.5062, lon: 80.648, kind: 'inland' },
  { name: 'Machilipatnam', lat: 16.1875, lon: 81.1389, kind: 'coastal' },
  { name: 'Guntur', lat: 16.3067, lon: 80.4365, kind: 'inland' },
  { name: 'Bapatla', lat: 15.9044, lon: 80.4675, kind: 'coastal' },
  { name: 'Ongole', lat: 15.5057, lon: 80.0499, kind: 'coastal' },
  { name: 'Nellore', lat: 14.4426, lon: 79.9865, kind: 'coastal' },
];

const SAFE_CORRIDORS: [number, number][][] = [
  [
    [18.2949, 83.8938],
    [17.6868, 83.2185],
    [16.9891, 82.2475],
    [17.0005, 81.804],
  ],
  [
    [16.5787, 82.0061],
    [17.0005, 81.804],
    [16.7107, 81.0952],
    [16.5062, 80.648],
  ],
  [
    [16.1875, 81.1389],
    [16.5062, 80.648],
    [16.3067, 80.4365],
  ],
  [
    [15.9044, 80.4675],
    [16.3067, 80.4365],
  ],
  [
    [14.4426, 79.9865],
    [15.5057, 80.0499],
    [16.3067, 80.4365],
  ],
];

const COASTAL_HAZARD_BELT: [number, number][] = [
  [16.9891, 82.2475],
  [16.5787, 82.0061],
  [16.1875, 81.1389],
  [15.9044, 80.4675],
];

const SEVERITY_COLORS: Record<string, string> = {
  Critical: '#B84A42',
  High: '#C86A2B',
  Moderate: '#C58A37',
  Low: '#2D6A4F',
};

function escapeHtml(value: string | number): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function HeroAndhraMap({ districts }: HeroAndhraMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [16.35, 81.65],
      zoom: 6,
      minZoom: 5,
      maxZoom: 13,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      subdomains: ['a', 'b', 'c'],
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const bounds = L.latLngBounds(
      COASTAL_CORRIDOR_NODES.map((n) => [n.lat, n.lon] as [number, number]),
    );
    map.fitBounds(bounds, { padding: [26, 26], maxZoom: 7 });

    const rafId = requestAnimationFrame(() => {
      map.invalidateSize();
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;

    group.clearLayers();

    // Draw safe inland evacuation corridor polylines
    SAFE_CORRIDORS.forEach((coords) => {
      L.polyline(coords, {
        color: '#173D35',
        weight: 2.5,
        opacity: 0.8,
      }).addTo(group);
    });

    // Draw coastal surge/hazard belt
    L.polyline(COASTAL_HAZARD_BELT, {
      color: '#C58A37',
      weight: 3,
      dashArray: '6 5',
      opacity: 0.9,
    }).addTo(group);

    // Build quick lookup from backend district data if available
    const districtMap = new Map<string, DistrictOverview>();
    districts.forEach((d) => {
      districtMap.set(d.district.toLowerCase(), d);
    });

    // Render backend affected districts if loaded, otherwise default corridor hubs
    if (districts.length > 0) {
      districts.forEach((d) => {
        if (!Number.isFinite(d.latitude) || !Number.isFinite(d.longitude)) return;
        const fill = SEVERITY_COLORS[d.severity_level] ?? '#31877D';
        const marker = L.circleMarker([d.latitude, d.longitude], {
          radius: d.severity_level === 'Critical' ? 8 : 6.5,
          color: '#FFFFFF',
          weight: 2,
          fillColor: fill,
          fillOpacity: 0.92,
        });
        marker.bindPopup(
          `<div style="font-family:Public Sans,sans-serif;min-width:170px;font-size:12px;">
            <strong style="color:#173D35;">${escapeHtml(d.district)}</strong>
            <div style="margin-top:4px;color:#4E5C58;">
              Severity: <strong style="color:${fill};">${escapeHtml(d.severity_level)}</strong><br/>
              Exposed Pop.: ${escapeHtml(d.affected_population.toLocaleString())}<br/>
              Rainfall: ${escapeHtml(d.rainfall_mm)} mm · Wind: ${escapeHtml(d.wind_speed_kmph)} km/h
            </div>
          </div>`,
        );
        marker.bindTooltip(d.district, { direction: 'top', offset: [0, -6] });
        marker.addTo(group);
      });
    } else {
      COASTAL_CORRIDOR_NODES.forEach((node) => {
        const isCoastal = node.kind === 'coastal';
        const marker = L.circleMarker([node.lat, node.lon], {
          radius: isCoastal ? 6.5 : 5,
          color: '#FFFFFF',
          weight: 2,
          fillColor: isCoastal ? '#C58A37' : '#173D35',
          fillOpacity: 0.92,
        });
        marker.bindTooltip(node.name, { direction: 'top', offset: [0, -5] });
        marker.bindPopup(
          `<div style="font-family:Public Sans,sans-serif;font-size:12px;">
            <strong style="color:#173D35;">${escapeHtml(node.name)}</strong>
            <div style="margin-top:2px;color:#64716D;">${isCoastal ? 'Coastal Monitoring Zone' : 'Inland Evacuation Hub'}</div>
          </div>`,
        );
        marker.addTo(group);
      });
    }
  }, [districts]);

  return (
    <div className="relative isolate z-0 my-3 h-[340px] w-full overflow-hidden rounded border border-[#255449] bg-[#ECEEE9]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive OpenStreetMap of Coastal Andhra Pradesh districts and evacuation corridors"
      />
    </div>
  );
}
