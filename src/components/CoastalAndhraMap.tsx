import { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type {
  DepotMarker,
  DistrictOverview,
  RecommendedRoute,
  RoadSegment,
  ShelterMarker,
} from '../types/aegis';

interface CoastalAndhraMapProps {
  districts: DistrictOverview[];
  depots?: DepotMarker[];
  shelters?: ShelterMarker[];
  roads?: RoadSegment[];
  recommendedRoutes?: RecommendedRoute[];
  highlightedRouteId?: string | null;
  focusDistrict?: string | null;
  heightClass?: string;
}

const ANDHRA_PRADESH_CENTER: [number, number] = [16.35, 81.15];
const ANDHRA_PRADESH_DEFAULT_ZOOM = 7;

const SEVERITY_COLORS: Record<string, string> = {
  Critical: '#B84A42',
  High: '#C86A2B',
  Moderate: '#C58A37',
  Low: '#2D6A4F',
};

function isValidCoord(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function escapeHtml(text: string | number): string {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function CoastalAndhraMap({
  districts,
  depots = [],
  shelters = [],
  roads = [],
  recommendedRoutes = [],
  highlightedRouteId = null,
  focusDistrict = null,
  heightClass = 'h-[460px]',
}: CoastalAndhraMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasFittedBoundsRef = useRef(false);

  const [showDistricts, setShowDistricts] = useState(true);
  const [showShelters, setShowShelters] = useState(true);
  const [showDepots, setShowDepots] = useState(true);
  const [showOperationalRoads, setShowOperationalRoads] = useState(true);
  const [showBlockedRoads, setShowBlockedRoads] = useState(true);
  const [showDamagedRoads, setShowDamagedRoads] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [tileErrorCount, setTileErrorCount] = useState(0);
  const [tilesLoadedCount, setTilesLoadedCount] = useState(0);

  const blockedCount = roads.filter((r) => r.road_condition === 'Blocked').length;
  const damagedCount = roads.filter(
    (r) => r.road_condition === 'Damaged' || r.road_condition === 'Waterlogged',
  ).length;
  const operationalRoadsCount = roads.filter((r) => r.road_condition === 'Operational').length;

  const fitMapToLocations = useCallback(
    (animate = true) => {
      const map = mapRef.current;
      if (!map) return;

      const points: [number, number][] = [];
      districts.forEach((d) => {
        if (isValidCoord(d.latitude, d.longitude)) points.push([d.latitude, d.longitude]);
      });
      shelters.forEach((s) => {
        if (isValidCoord(s.latitude, s.longitude)) points.push([s.latitude, s.longitude]);
      });
      depots.forEach((dep) => {
        if (isValidCoord(dep.latitude, dep.longitude)) points.push([dep.latitude, dep.longitude]);
      });
      roads.forEach((rd) => {
        if (isValidCoord(rd.start_coords[0], rd.start_coords[1])) points.push(rd.start_coords);
        if (isValidCoord(rd.end_coords[0], rd.end_coords[1])) points.push(rd.end_coords);
      });
      recommendedRoutes.forEach((rt) => {
        rt.coordinates?.forEach((pt) => {
          if (isValidCoord(pt[0], pt[1])) points.push(pt);
        });
      });

      if (points.length >= 2) {
        const bounds = L.latLngBounds(points);
        map.fitBounds(bounds, {
          padding: [36, 36],
          maxZoom: 9,
          animate,
        });
      } else {
        map.setView(ANDHRA_PRADESH_CENTER, ANDHRA_PRADESH_DEFAULT_ZOOM, { animate });
      }
    },
    [districts, shelters, depots, roads, recommendedRoutes],
  );

  // Initialize Leaflet map with standard OpenStreetMap raster tiles (no API key required)
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: ANDHRA_PRADESH_CENTER,
      zoom: ANDHRA_PRADESH_DEFAULT_ZOOM,
      minZoom: 5,
      maxZoom: 18,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    // Dedicated panes for strict, readable visual hierarchy over OSM basemap
    map.createPane('roadPane').style.zIndex = '410';
    map.createPane('corridorPane').style.zIndex = '420';
    map.createPane('districtPane').style.zIndex = '430';
    map.createPane('depotPane').style.zIndex = '440';
    map.createPane('shelterPane').style.zIndex = '450';

    const osmTiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      subdomains: ['a', 'b', 'c'],
      maxZoom: 19,
      crossOrigin: true,
    });

    osmTiles.on('tileload', () => {
      setTilesLoadedCount((c) => c + 1);
      setTileErrorCount(0);
    });

    osmTiles.on('tileerror', () => {
      setTileErrorCount((c) => c + 1);
    });

    osmTiles.addTo(map);
    tileLayerRef.current = osmTiles;
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const invalidateTimer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 120);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(container);

    return () => {
      window.clearTimeout(invalidateTimer);
      resizeObserver.disconnect();
      osmTiles.off('tileload');
      osmTiles.off('tileerror');
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
      hasFittedBoundsRef.current = false;
    };
  }, []);

  // Pan/zoom cleanly when a specific district is focused from Evacuation Planning controls
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!focusDistrict || focusDistrict === 'All') {
      if (hasFittedBoundsRef.current) {
        fitMapToLocations(true);
      }
      return;
    }
    const target = districts.find((d) => d.district === focusDistrict);
    if (target && isValidCoord(target.latitude, target.longitude)) {
      map.setView([target.latitude, target.longitude], 9, { animate: true });
    }
  }, [focusDistrict, districts, fitMapToLocations]);

  // Render map overlays in deterministic pane order
  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    // 1. Road Network, Blocked Roads, and Damaged/Flooded Roads Layers
    roads.forEach((rd) => {
      if (
        !isValidCoord(rd.start_coords[0], rd.start_coords[1]) ||
        !isValidCoord(rd.end_coords[0], rd.end_coords[1])
      ) {
        return;
      }
      const isBlocked = rd.road_condition === 'Blocked';
      const isDamaged =
        rd.road_condition === 'Damaged' || rd.road_condition === 'Waterlogged';
      const isOperational = !isBlocked && !isDamaged;

      if (isBlocked && !showBlockedRoads) return;
      if (isDamaged && !showDamagedRoads) return;
      if (isOperational && !showOperationalRoads) return;

      const color = isBlocked ? '#B84A42' : isDamaged ? '#C58A37' : '#64716D';
      const weight = isBlocked ? 3.5 : isDamaged ? 3 : 2;
      const dashArray = isBlocked ? '7 6' : isDamaged ? '5 5' : undefined;

      const poly = L.polyline([rd.start_coords, rd.end_coords], {
        pane: 'roadPane',
        color,
        weight,
        opacity: isBlocked ? 0.92 : isDamaged ? 0.88 : 0.55,
        dashArray,
      });
      poly.bindPopup(
        `<div>
          <div style="font-weight:600;color:#202A28;margin-bottom:4px;">${escapeHtml(rd.corridor_name)} (${escapeHtml(rd.road_id)})</div>
          <div>Segment: ${escapeHtml(rd.start_location)} &rarr; ${escapeHtml(rd.end_location)}</div>
          <div>Condition: <strong style="color:${color};">${escapeHtml(rd.road_condition)}</strong></div>
          <div>Flood Depth: ${escapeHtml(rd.flood_depth_m)} m &middot; Distance: ${escapeHtml(rd.distance_km)} km</div>
          <div>Est. Travel Time: ${escapeHtml(rd.estimated_travel_time_min)} min</div>
          <div style="margin-top:4px;font-size:11px;color:#64716D;">Synthetic demonstration road condition</div>
        </div>`,
      );
      poly.addTo(group);
    });

    // 2. QAOA Safe Evacuation Corridors Layer
    if (showRoutes) {
      recommendedRoutes.forEach((rt) => {
        const validCoords = (rt.coordinates ?? []).filter((pt) => isValidCoord(pt[0], pt[1]));
        if (validCoords.length < 2) return;
        const isSelected =
          highlightedRouteId === rt.route_id ||
          (focusDistrict && focusDistrict !== 'All' && rt.district === focusDistrict);

        L.polyline(validCoords, {
          pane: 'corridorPane',
          color: '#FFFFFF',
          weight: isSelected ? 8 : 6.5,
          opacity: (highlightedRouteId || (focusDistrict && focusDistrict !== 'All')) && !isSelected ? 0.25 : 0.78,
          interactive: false,
        }).addTo(group);

        const poly = L.polyline(validCoords, {
          pane: 'corridorPane',
          color: isSelected ? '#173D35' : '#31877D',
          weight: isSelected ? 5.5 : 4,
          opacity: (highlightedRouteId || (focusDistrict && focusDistrict !== 'All')) && !isSelected ? 0.35 : 0.95,
        });
        poly.bindPopup(
          `<div>
            <div style="font-weight:700;color:#173D35;margin-bottom:4px;">QAOA Safe Corridor: ${escapeHtml(rt.origin)} &rarr; ${escapeHtml(rt.destination_hub)}</div>
            <div>Path: ${escapeHtml(rt.via_nodes)}</div>
            <div>Distance: ${escapeHtml(rt.total_distance_km)} km &middot; Travel: ${escapeHtml(rt.estimated_travel_time_min)} min</div>
            <div>Risk Score: <strong>${escapeHtml(rt.route_risk_score)} / 100</strong> (${escapeHtml(rt.safety_status)})</div>
            <div>Max Flood Depth: ${escapeHtml(rt.max_flood_depth_m)} m</div>
          </div>`,
        );
        poly.addTo(group);
      });
    }

    // 3. Affected Districts Layer
    if (showDistricts) {
      districts.forEach((d) => {
        if (!isValidCoord(d.latitude, d.longitude)) return;
        const color = SEVERITY_COLORS[d.severity_level] || '#31877D';
        const isFocused = focusDistrict === d.district;
        const radius = Math.max(9, Math.min(18, 8 + d.affected_population / 5200)) + (isFocused ? 3 : 0);
        const marker = L.circleMarker([d.latitude, d.longitude], {
          pane: 'districtPane',
          radius,
          color,
          weight: isFocused ? 3 : 2,
          fillColor: color,
          fillOpacity: isFocused ? 0.45 : 0.32,
        });
        marker.bindPopup(
          `<div>
            <div style="font-weight:700;color:#202A28;margin-bottom:4px;">${escapeHtml(d.district)} District</div>
            <div>Risk Level: <strong style="color:${color};">${escapeHtml(d.severity_level)}</strong> (${escapeHtml(d.composite_severity_score)}/100)</div>
            <div>Affected Population: <strong>${d.affected_population.toLocaleString()}</strong></div>
            <div>Rainfall: ${escapeHtml(d.rainfall_mm)} mm &middot; Wind: ${escapeHtml(d.wind_speed_kmph)} km/h</div>
            <div>Flood Depth: ${escapeHtml(d.flood_depth_m)} m &middot; Est. Response: ${escapeHtml(d.estimated_response_time_min)} min</div>
            <div style="margin-top:4px;font-size:11px;color:#64716D;">Lat ${d.latitude.toFixed(4)}&deg; N, Lon ${d.longitude.toFixed(4)}&deg; E</div>
          </div>`,
        );
        marker.addTo(group);
      });
    }

    // 4. Relief Distribution Depots Layer
    if (showDepots) {
      depots.forEach((dep) => {
        if (!isValidCoord(dep.latitude, dep.longitude)) return;
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:12px;height:12px;background:#173D35;border:2px solid #F7F7F2;border-radius:2px;box-shadow:0 1px 3px rgba(0,0,0,0.38);"></div>`,
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        });
        const marker = L.marker([dep.latitude, dep.longitude], {
          pane: 'depotPane',
          icon,
        });
        marker.bindPopup(
          `<div>
            <div style="font-weight:600;color:#173D35;margin-bottom:4px;">${escapeHtml(dep.storage_location)}</div>
            <div>Hub City: ${escapeHtml(dep.depot_city)}</div>
            <div>Operational Inventory Lines: ${escapeHtml(dep.operational_lines)} / ${escapeHtml(dep.resource_lines)}</div>
            <div style="margin-top:4px;font-size:11px;color:#64716D;">Lat ${dep.latitude.toFixed(4)}&deg; N, Lon ${dep.longitude.toFixed(4)}&deg; E &middot; Synthetic demo hub</div>
          </div>`,
        );
        marker.addTo(group);
      });
    }

    // 5. Emergency Shelters Layer
    if (showShelters) {
      shelters.forEach((s) => {
        if (!isValidCoord(s.latitude, s.longitude)) return;
        const fill =
          s.accessibility_status === 'Operational'
            ? '#31877D'
            : s.accessibility_status === 'Restricted'
              ? '#C58A37'
              : '#B84A42';
        const occupied = Math.max(0, s.total_capacity - s.available_capacity);
        const marker = L.circleMarker([s.latitude, s.longitude], {
          pane: 'shelterPane',
          radius: 6,
          color: '#FFFFFF',
          weight: 2,
          fillColor: fill,
          fillOpacity: 0.96,
        });
        marker.bindPopup(
          `<div style="min-width:220px;">
            <div style="font-weight:700;color:#202A28;margin-bottom:4px;">${escapeHtml(s.shelter_name)}</div>
            <div>Shelter ID: <strong>${escapeHtml(s.shelter_id)}</strong> &middot; District: ${escapeHtml(s.district)}</div>
            <div>Available Capacity: <strong>${s.available_capacity.toLocaleString()}</strong> / ${s.total_capacity.toLocaleString()}</div>
            <div>Current Occupancy: ${occupied.toLocaleString()} persons</div>
            <div>Safety Rating: <strong>${escapeHtml(s.safety_rating)} / 10</strong></div>
            <div>Operational Status: <strong style="color:${fill};">${escapeHtml(s.accessibility_status)}</strong></div>
            <div style="margin-top:4px;font-size:11px;color:#64716D;font-family:monospace;">Lat ${s.latitude.toFixed(4)}&deg; N, Lon ${s.longitude.toFixed(4)}&deg; E</div>
            <div style="margin-top:2px;font-size:10px;color:#64716D;">Synthetic demonstration shelter record</div>
          </div>`,
        );
        marker.addTo(group);
      });
    }

    if (
      !hasFittedBoundsRef.current &&
      (districts.length > 0 || shelters.length > 0 || roads.length > 0)
    ) {
      hasFittedBoundsRef.current = true;
      fitMapToLocations(false);
    }
  }, [
    districts,
    depots,
    shelters,
    roads,
    recommendedRoutes,
    highlightedRouteId,
    focusDistrict,
    showDistricts,
    showShelters,
    showDepots,
    showOperationalRoads,
    showBlockedRoads,
    showDamagedRoads,
    showRoutes,
    fitMapToLocations,
  ]);

  const handleRetryTiles = () => {
    setTileErrorCount(0);
    tileLayerRef.current?.redraw();
    mapRef.current?.invalidateSize({ animate: false });
  };

  const showTileFailureBanner = tileErrorCount >= 4 && tilesLoadedCount === 0;

  return (
    <div className="overflow-hidden rounded-md border border-[#D9DFD8] bg-white">
      {/* Compact Layer Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEEE9] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-medium text-[#64716D]">Layers:</span>
          <button
            type="button"
            onClick={() => setShowDistricts((v) => !v)}
            className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
              showDistricts
                ? 'bg-[#173D35] text-white'
                : 'bg-[#ECEEE9] text-[#64716D] hover:bg-[#DFE4DD]'
            }`}
          >
            Affected Districts ({districts.length})
          </button>
          {shelters.length > 0 && (
            <button
              type="button"
              onClick={() => setShowShelters((v) => !v)}
              className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                showShelters
                  ? 'bg-[#31877D] text-white'
                  : 'bg-[#ECEEE9] text-[#64716D] hover:bg-[#DFE4DD]'
              }`}
            >
              Emergency Shelters ({shelters.length})
            </button>
          )}
          {roads.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowOperationalRoads((v) => !v)}
                className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                  showOperationalRoads
                    ? 'bg-[#64716D] text-white'
                    : 'bg-[#ECEEE9] text-[#64716D] hover:bg-[#DFE4DD]'
                }`}
              >
                Road Network ({operationalRoadsCount})
              </button>
              <button
                type="button"
                onClick={() => setShowBlockedRoads((v) => !v)}
                className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                  showBlockedRoads
                    ? 'bg-[#B84A42] text-white'
                    : 'bg-[#ECEEE9] text-[#64716D] hover:bg-[#DFE4DD]'
                }`}
              >
                Blocked Roads ({blockedCount})
              </button>
              <button
                type="button"
                onClick={() => setShowDamagedRoads((v) => !v)}
                className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                  showDamagedRoads
                    ? 'bg-[#C58A37] text-white'
                    : 'bg-[#ECEEE9] text-[#64716D] hover:bg-[#DFE4DD]'
                }`}
              >
                Damaged / Flooded ({damagedCount})
              </button>
            </>
          )}
          {recommendedRoutes.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRoutes((v) => !v)}
              className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                showRoutes
                  ? 'bg-[#31877D] text-white'
                  : 'bg-[#ECEEE9] text-[#64716D] hover:bg-[#DFE4DD]'
              }`}
            >
              QAOA Safe Corridors ({recommendedRoutes.length})
            </button>
          )}
          {depots.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDepots((v) => !v)}
              className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                showDepots
                  ? 'bg-[#202A28] text-white'
                  : 'bg-[#ECEEE9] text-[#64716D] hover:bg-[#DFE4DD]'
              }`}
            >
              Depots ({depots.length})
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => fitMapToLocations(true)}
          className="rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-1 text-[11px] font-medium text-[#202A28] hover:bg-[#ECEEE9] whitespace-nowrap"
        >
          Fit Andhra Pradesh
        </button>
      </div>

      {/* Leaflet Map Canvas + Tile Error Fallback */}
      <div className="relative">
        <div ref={containerRef} className={`w-full min-h-[420px] ${heightClass}`} />
        {showTileFailureBanner && (
          <div
            role="alert"
            className="absolute inset-x-4 top-4 z-[500] flex flex-wrap items-center justify-between gap-3 rounded border border-[#E5B8B4] bg-[#FDF4F3]/95 px-4 py-3 text-xs text-[#8F342E] shadow-sm"
          >
            <div>
              <p className="font-semibold">OpenStreetMap basemap tiles could not be loaded.</p>
              <p className="mt-0.5">
                Verify network access to tile.openstreetmap.org. Operational DSSAP overlays remain active.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRetryTiles}
              className="rounded bg-[#B84A42] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#9C3B34] whitespace-nowrap"
            >
              Retry Tiles
            </button>
          </div>
        )}
      </div>

      {/* Legend & Synthetic Demonstration Notice Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEEE9] bg-[#F7F7F2] px-4 py-2 text-[11px] text-[#64716D]">
        <div className="flex flex-wrap items-center gap-3">
          <span>Red dashed: Blocked road</span>
          <span aria-hidden="true">&middot;</span>
          <span>Amber dashed: Damaged/flooded road</span>
          <span aria-hidden="true">&middot;</span>
          <span>Teal solid: QAOA safe corridor</span>
          <span aria-hidden="true">&middot;</span>
          <span>Teal dot: Operational shelter</span>
        </div>
        <span>
          Basemap: &copy; OpenStreetMap contributors &middot; Overlays use synthetic Andhra Pradesh demonstration coordinates
        </span>
      </div>
    </div>
  );
}
