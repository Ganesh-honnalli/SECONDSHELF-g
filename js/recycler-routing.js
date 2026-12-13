// ====================================================================
// SECOND SHELF - Smart Recycler Matching & Dijkstra Road-Graph Optimization
// ====================================================================

window.SecondShelfRouting = (function () {
  const S = () => window.SecondShelfSecurity;
  let routeMapInstance = null;

  // Karnataka weighted road-network graph (approximate road distances, NOT straight-line Euclidean distance)
  const ROAD_NODES = {
    hubli_central: { name: 'Hubli Central Depot / Vidyanagar', city: 'Hubli', lat: 15.3647, lon: 75.1240 },
    hubli_keshwapur: { name: 'Keshwapur Junction', city: 'Hubli', lat: 15.3715, lon: 75.1480 },
    hubli_gokul: { name: 'Gokul Road / Industrial Hub', city: 'Hubli', lat: 15.3522, lon: 75.0890 },
    dharwad_sdm: { name: 'SDM Campus / Sattur Corridor', city: 'Dharwad', lat: 15.4125, lon: 75.0522 },
    dharwad_town: { name: 'Dharwad Jubilee Circle', city: 'Dharwad', lat: 15.4589, lon: 75.0078 },
    belagavi: { name: 'Belagavi Tilakwadi', city: 'Belagavi', lat: 15.8497, lon: 74.4977 },
    davanagere: { name: 'Davanagere PB Road', city: 'Davanagere', lat: 14.4644, lon: 75.9218 },
    shivamogga: { name: 'Shivamogga Bus Stand', city: 'Shivamogga', lat: 13.9299, lon: 75.5681 },
    tumakuru: { name: 'Tumakuru BH Road', city: 'Tumakuru', lat: 13.3392, lon: 77.1015 },
    bengaluru_malleshwaram: { name: 'Malleshwaram / RVCE', city: 'Bengaluru', lat: 12.9968, lon: 77.5712 },
    bengaluru_majestic: { name: 'Bengaluru Majestic / Chickpet', city: 'Bengaluru', lat: 12.9767, lon: 77.5713 },
    bengaluru_jayanagar: { name: 'Jayanagar 4th Block', city: 'Bengaluru', lat: 12.9299, lon: 77.5838 },
    bengaluru_koramangala: { name: 'Koramangala', city: 'Bengaluru', lat: 12.9352, lon: 77.6245 },
    bengaluru_whitefield: { name: 'Whitefield', city: 'Bengaluru', lat: 12.9698, lon: 77.7500 },
    mysuru: { name: 'Mysuru Saraswathipuram', city: 'Mysuru', lat: 12.2958, lon: 76.6394 },
    mangaluru: { name: 'Mangaluru Hampankatta', city: 'Mangaluru', lat: 12.9141, lon: 74.8560 }
  };

  const ROAD_EDGES = [
    ['hubli_central', 'hubli_keshwapur', 4.2, 12, 'Keshwapur Main Rd'],
    ['hubli_central', 'hubli_gokul', 5.8, 15, 'Gokul Rd'],
    ['hubli_keshwapur', 'hubli_gokul', 8.9, 22, 'Ring Rd Bypass'],
    ['hubli_central', 'dharwad_sdm', 11.4, 20, 'PB Rd NH-48 Service'],
    ['hubli_gokul', 'dharwad_sdm', 9.7, 18, 'Airport Bypass Link'],
    ['dharwad_sdm', 'dharwad_town', 9.8, 19, 'PB Road NH-48'],
    ['dharwad_town', 'belagavi', 77.5, 85, 'NH-48 Highway'],
    ['hubli_central', 'davanagere', 142.0, 145, 'NH-48'],
    ['davanagere', 'shivamogga', 93.0, 110, 'SH-57 via Honnali'],
    ['davanagere', 'tumakuru', 191.0, 190, 'NH-48'],
    ['shivamogga', 'tumakuru', 206.0, 230, 'NH-69 / NH-206'],
    ['shivamogga', 'mangaluru', 195.0, 270, 'NH-169 Agumbe Ghat Rd'],
    ['tumakuru', 'bengaluru_malleshwaram', 66.0, 75, 'NH-48 Tumakuru Rd'],
    ['bengaluru_malleshwaram', 'bengaluru_majestic', 5.2, 18, 'Sampige Rd'],
    ['bengaluru_majestic', 'bengaluru_jayanagar', 6.8, 24, 'KR Rd / South End'],
    ['bengaluru_majestic', 'bengaluru_koramangala', 9.1, 30, 'Hosur Rd'],
    ['bengaluru_jayanagar', 'bengaluru_koramangala', 6.2, 20, 'Bannerghatta Rd'],
    ['bengaluru_koramangala', 'bengaluru_whitefield', 15.4, 48, 'Outer Ring Rd'],
    ['bengaluru_majestic', 'bengaluru_whitefield', 19.2, 55, 'Old Madras Rd'],
    ['bengaluru_jayanagar', 'mysuru', 138.0, 135, 'NH-275 Expressway'],
    ['mysuru', 'mangaluru', 254.0, 320, 'NH-275 via Madikeri']
  ];

  function getHubCoordsForCity(cityOrPin) {
    const q = String(cityOrPin || '').toLowerCase();
    for (const [id, n] of Object.entries(ROAD_NODES)) {
      if (q.includes(n.city.toLowerCase()) || q.includes(n.name.toLowerCase().split(' ')[0])) {
        return { nodeId: id, ...n };
      }
    }
    if (q.startsWith('560')) return { nodeId: 'bengaluru_jayanagar', ...ROAD_NODES.bengaluru_jayanagar };
    if (q.startsWith('570')) return { nodeId: 'mysuru', ...ROAD_NODES.mysuru };
    if (q.startsWith('575')) return { nodeId: 'mangaluru', ...ROAD_NODES.mangaluru };
    if (q.startsWith('590')) return { nodeId: 'belagavi', ...ROAD_NODES.belagavi };
    return { nodeId: 'hubli_central', ...ROAD_NODES.hubli_central };
  }

  function runDijkstraOnRoadGraph(startId, targetId, blockedPairs = new Set()) {
    const t0 = performance.now();
    const adj = {};
    Object.keys(ROAD_NODES).forEach(k => { adj[k] = []; });
    ROAD_EDGES.forEach(([u, v, km, min, road]) => {
      adj[u].push({ to: v, km, min, road });
      adj[v].push({ to: u, km, min, road });
    });

    const dist = {};
    const mins = {};
    const prev = {};
    Object.keys(ROAD_NODES).forEach(k => {
      dist[k] = Infinity;
      mins[k] = Infinity;
      prev[k] = null;
    });
    dist[startId] = 0;
    mins[startId] = 0;
    const unvisited = new Set(Object.keys(ROAD_NODES));

    while (unvisited.size > 0) {
      let u = null;
      let best = Infinity;
      unvisited.forEach(k => {
        if (dist[k] < best) { best = dist[k]; u = k; }
      });
      if (u === null || u === targetId || best === Infinity) break;
      unvisited.delete(u);

      for (const edge of adj[u]) {
        const key1 = `${u}|${edge.to}`, key2 = `${edge.to}|${u}`;
        if (blockedPairs.has(key1) || blockedPairs.has(key2)) continue;
        const alt = dist[u] + edge.km;
        if (alt < dist[edge.to]) {
          dist[edge.to] = alt;
          mins[edge.to] = mins[u] + edge.min;
          prev[edge.to] = { node: u, road: edge.road, km: edge.km, min: edge.min };
        }
      }
    }

    if (dist[targetId] === Infinity) {
      return { reachable: false, distance_km: null, duration_min: null, path_nodes: [], segments: [] };
    }

    const pathIds = [];
    const segments = [];
    let cur = targetId;
    while (cur) {
      pathIds.unshift(cur);
      const p = prev[cur];
      if (p) {
        segments.unshift({
          from: p.node,
          from_name: ROAD_NODES[p.node].name,
          to: cur,
          to_name: ROAD_NODES[cur].name,
          road: p.road,
          distance_km: p.km,
          duration_min: p.min
        });
        cur = p.node;
      } else {
        cur = null;
      }
    }

    return {
      reachable: true,
      distance_km: Number(dist[targetId].toFixed(2)),
      duration_min: Number(mins[targetId].toFixed(1)),
      path_nodes: pathIds.map(id => ({ id, ...ROAD_NODES[id] })),
      segments,
      execution_time_ms: Number((performance.now() - t0).toFixed(3))
    };
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = d => (d * Math.PI) / 180;
    const R = 6371.0;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function rankRecyclersLocal(pickupCityOrPin, estimatedWeightKg, paperType) {
    const owners = ((typeof state !== 'undefined' && state.scrapOwners) || []).filter(
      o => (o.approval_status || '').toLowerCase() === 'approved' && o.is_available !== false
    );
    const origin = getHubCoordsForCity(pickupCityOrPin);
    const weight = parseFloat(estimatedWeightKg) || 0;
    if (weight < 10) return [];

    const ranked = [];
    for (const o of owners) {
      const maxCap = parseFloat(o.max_daily_capacity_kg ?? 500);
      const curLoad = parseFloat(o.current_load_kg ?? 0);
      const remCap = Math.max(0, maxCap - curLoad);
      if (remCap < weight) continue; // Cannot handle requested quantity

      if (paperType && Array.isArray(o.supported_paper_types) && o.supported_paper_types.length > 0 && !o.supported_paper_types.includes(paperType)) {
        continue;
      }

      const loc = typeof getBusinessLocation === 'function' ? getBusinessLocation(o) : { city: o.city || o.base_area || 'Hubli' };
      const ownerNode = getHubCoordsForCity(loc.city);
      const radiusKm = parseFloat(o.service_radius_km ?? 35);
      const distKm = typeof calculateDistance === 'function'
        ? calculateDistance(origin.lat, origin.lon, ownerNode.lat, ownerNode.lon)
        : haversineKm(origin.lat, origin.lon, ownerNode.lat, ownerNode.lon);

      // Eligible if within configured radius or matching district/city
      const sameCity = loc.city.toLowerCase() === origin.city.toLowerCase();
      if (!sameCity && distKm > radiusKm) continue;

      const perfScore = 80; // Default provisional performance when trust score isn't hydrated
      const distScore = Math.max(0, 45 * (1 - distKm / Math.max(1, radiusKm)));
      const capScore = Math.min(25, (remCap / Math.max(1, maxCap)) * 25);
      const perfWeighted = (perfScore / 100) * 30;
      const matchScore = Number((distScore + capScore + perfWeighted).toFixed(2));

      ranked.push({
        scrap_owner_id: o.id,
        user_id: o.user_id,
        business_name: o.business_name,
        city: loc.city,
        distance_km: Number(distKm.toFixed(1)),
        remaining_capacity_kg: remCap,
        service_radius_km: radiusKm,
        match_score: matchScore
      });
    }
    ranked.sort((a, b) => b.match_score - a.match_score);
    return ranked;
  }

  async function renderMatchedRecyclersPreview() {
    const host = document.getElementById('smart-recycler-match-preview');
    if (!host) return;
    const weight = parseFloat(document.getElementById('raddi-weight-input')?.value) || 0;
    const paperType = document.getElementById('raddi-paper-type')?.value || '';
    const pin = document.getElementById('raddi-pickup-pin')?.value || '';
    const addr = document.getElementById('raddi-pickup-address')?.value || '';
    const city = (typeof state !== 'undefined' && state.currentLocation?.city) || 'Hubli';

    if (weight < 10) {
      host.innerHTML = '<div class="text-xs text-rose-700 font-semibold">Enter ≥ 10 kg to match eligible recyclers.</div>';
      return;
    }

    const matches = rankRecyclersLocal(`${city} ${addr} ${pin}`, weight, paperType);
    const esc = S().escapeHtml;
    if (matches.length === 0) {
      host.innerHTML = '<div class="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-lg border border-amber-200">No approved recyclers currently cover this area & capacity automatically; request will remain open in the verified pool.</div>';
      return;
    }

    host.innerHTML = `
      <div class="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-2 text-xs">
        <div class="font-bold text-emerald-950">Smart Recycler Match (${matches.length} eligible depot(s) ranked by distance, capacity & performance)</div>
        ${matches.slice(0, 3).map((m, idx) => `
          <div class="bg-white p-2 rounded border border-emerald-200 flex items-center justify-between">
            <div>
              <strong>#${idx + 1} ${esc(m.business_name)}</strong> (${esc(m.city)})
              <div class="text-[10px] text-slate-500">Est. Distance: ${m.distance_km} km • Spare Capacity: ${m.remaining_capacity_kg} kg</div>
            </div>
            <span class="bg-emerald-100 text-emerald-900 font-black px-2 py-0.5 rounded">Score ${m.match_score}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  async function runAndRenderDijkstraRoute() {
    const startId = document.getElementById('route-origin-node')?.value || 'hubli_central';
    const targetId = document.getElementById('route-target-node')?.value || 'dharwad_town';
    const useOsrm = Boolean(document.getElementById('route-use-osrm')?.checked);
    const outBox = document.getElementById('dijkstra-route-output');
    if (!outBox) return;

    let result = null;
    try {
      const origin = ROAD_NODES[startId];
      const stop = ROAD_NODES[targetId];
      const aiUrl = localStorage.getItem('SECOND_SHELF_AI_URL') || 'http://127.0.0.1:8001';
      for (const ep of ['/api/ai/optimize-route', `${aiUrl}/optimize-route`]) {
        try {
          const r = await fetch(ep, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              origin_node_id: startId,
              origin_lat: origin.lat,
              origin_lon: origin.lon,
              stops: [{ node_id: targetId, lat: stop.lat, lon: stop.lon }],
              use_osrm: useOsrm
            })
          });
          if (r.ok) { result = await r.json(); break; }
        } catch (e) {}
      }
    } catch (e) {}

    if (!result) {
      const res = runDijkstraOnRoadGraph(startId, targetId);
      let alt = null;
      if (res.segments?.length > 0) {
        const s0 = res.segments[0];
        const aRes = runDijkstraOnRoadGraph(startId, targetId, new Set([`${s0.from}|${s0.to}`]));
        if (aRes.reachable) alt = { label: `Alternative avoiding ${s0.road}`, ...aRes };
      }
      result = {
        algorithm: 'dijkstra_road_graph',
        routing_source: 'karnataka_weighted_road_graph',
        disclaimer: 'Dijkstra computes shortest road-graph path between nodes; multi-stop collection planning is a separate VRP/TSP layer.',
        ordered_legs: [{ from: startId, to: targetId, ...res }],
        alternative_routes: alt ? [alt] : [],
        total_distance_km: res.distance_km || 0,
        estimated_duration_min: res.duration_min || 0,
        execution_time_ms: res.execution_time_ms || 0
      };
    }

    const leg = result.ordered_legs?.[0] || {};
    const esc = S().escapeHtml;
    outBox.innerHTML = `
      <div class="space-y-3 text-xs">
        <div class="grid grid-cols-3 gap-2">
          <div class="bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
            <div class="text-[10px] text-emerald-700 font-bold">SHORTEST ROAD DISTANCE</div>
            <div class="text-lg font-black text-emerald-950">${result.total_distance_km} km</div>
          </div>
          <div class="bg-blue-50 p-2.5 rounded-lg border border-blue-200">
            <div class="text-[10px] text-blue-700 font-bold">EST. TRAVEL TIME</div>
            <div class="text-lg font-black text-blue-950">${result.estimated_duration_min} min</div>
          </div>
          <div class="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
            <div class="text-[10px] text-slate-600 font-bold">DIJKSTRA EXEC TIME</div>
            <div class="text-lg font-black text-slate-900">${result.execution_time_ms} ms</div>
          </div>
        </div>

        <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
          <div class="font-bold text-slate-800">Road Path (${(leg.path_nodes || []).length} nodes • Source: ${esc(result.routing_source)})</div>
          ${(leg.segments || []).map((s, i) => `
            <div class="text-[11px] text-slate-700">${i + 1}. <strong>${esc(s.from_name)}</strong> → <strong>${esc(s.to_name)}</strong> via <em>${esc(s.road)}</em> (${s.distance_km} km, ${s.duration_min} min)</div>
          `).join('')}
        </div>

        ${(result.alternative_routes || []).length > 0 ? `
          <div class="bg-amber-50 p-2.5 rounded-lg border border-amber-200 text-[11px] text-amber-950">
            <strong>Comparison:</strong> ${esc(result.alternative_routes[0].label)} — ${result.alternative_routes[0].distance_km} km (${result.alternative_routes[0].duration_min} min)
          </div>
        ` : ''}

        ${result.osrm_road_verification ? `
          <div class="bg-indigo-50 p-2.5 rounded-lg border border-indigo-200 text-[11px] text-indigo-950">
            <strong>OSRM Live OpenStreetMap Road Route:</strong> ${result.osrm_road_verification.road_distance_km} km (${result.osrm_road_verification.road_duration_min} min)
          </div>
        ` : ''}

        <div class="text-[10px] text-slate-500 italic">${esc(result.disclaimer || '')}</div>
      </div>
    `;

    // Render interactive Leaflet map if Leaflet loaded
    if (typeof L !== 'undefined' && document.getElementById('dijkstra-leaflet-map')) {
      const mapEl = document.getElementById('dijkstra-leaflet-map');
      mapEl.classList.remove('hidden');
      if (routeMapInstance) {
        routeMapInstance.remove();
        routeMapInstance = null;
      }
      const nodes = leg.path_nodes || [ROAD_NODES[startId], ROAD_NODES[targetId]];
      routeMapInstance = L.map('dijkstra-leaflet-map').setView([nodes[0].lat, nodes[0].lon], 9);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(routeMapInstance);
      const latlngs = nodes.map(n => [n.lat, n.lon]);
      L.polyline(latlngs, { color: '#1b4332', weight: 4 }).addTo(routeMapInstance);
      if (result.osrm_road_verification?.geometry?.coordinates) {
        const osrmCoords = result.osrm_road_verification.geometry.coordinates.map(c => [c[1], c[0]]);
        L.polyline(osrmCoords, { color: '#2563eb', weight: 3, dashArray: '6, 6' }).addTo(routeMapInstance);
      }
      nodes.forEach((n, idx) => {
        L.marker([n.lat, n.lon]).addTo(routeMapInstance).bindPopup(`Stop ${idx + 1}: ${esc(n.name)}`);
      });
      routeMapInstance.fitBounds(L.latLngBounds(latlngs).pad(0.2));
    }

    // Persist selected route in collection_routes when scrap owner is logged in
    if (window.supabase && typeof state !== 'undefined' && state.currentUser) {
      const scrap = (state.scrapOwners || []).find(s => s.user_id === state.currentUser.id);
      if (scrap) {
        window.supabase.from('collection_routes').insert([{
          scrap_owner_id: scrap.id,
          algorithm: 'dijkstra',
          routing_source: result.routing_source,
          origin_label: ROAD_NODES[startId].name,
          origin_node: ROAD_NODES[startId],
          destination_nodes: [ROAD_NODES[targetId]],
          ordered_path: leg.segments || [],
          alternative_routes: result.alternative_routes || [],
          total_distance_km: result.total_distance_km || 0,
          estimated_duration_min: result.estimated_duration_min || 0,
          execution_time_ms: result.execution_time_ms || 0
        }]).then(() => {});
      }
    }
  }

  return {
    ROAD_NODES,
    runDijkstraOnRoadGraph,
    rankRecyclersLocal,
    renderMatchedRecyclersPreview,
    runAndRenderDijkstraRoute
  };
})();
