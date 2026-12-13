"""SECOND SHELF - Road-Network Graph & Dijkstra's Shortest Path Route Optimizer."""

from __future__ import annotations

import heapq
import math
import time
from typing import Any, Dict, List, Optional, Tuple


# Representative Karnataka Road Network Graph (City Hubs & Hubli/Bengaluru Corridors)
# Edge weights represent approximate road distance (km) and typical speed-derived time (minutes),
# NOT straight-line Euclidean distance.
ROAD_GRAPH_NODES: Dict[str, Dict[str, Any]] = {
    "hubli_central": {"name": "Hubli Central Depot / Vidyanagar", "city": "Hubli", "lat": 15.3647, "lon": 75.1240},
    "hubli_keshwapur": {"name": "Keshwapur Junction", "city": "Hubli", "lat": 15.3715, "lon": 75.1480},
    "hubli_gokul": {"name": "Gokul Road / Industrial Hub", "city": "Hubli", "lat": 15.3522, "lon": 75.0890},
    "dharwad_town": {"name": "Dharwad Jubilee Circle", "city": "Dharwad", "lat": 15.4589, "lon": 75.0078},
    "dharwad_sdm": {"name": "SDM Campus / Sattur Corridor", "city": "Dharwad", "lat": 15.4125, "lon": 75.0522},
    "belagavi": {"name": "Belagavi Tilakwadi", "city": "Belagavi", "lat": 15.8497, "lon": 74.4977},
    "davanagere": {"name": "Davanagere PB Road", "city": "Davanagere", "lat": 14.4644, "lon": 75.9218},
    "shivamogga": {"name": "Shivamogga Bus Stand", "city": "Shivamogga", "lat": 13.9299, "lon": 75.5681},
    "tumakuru": {"name": "Tumakuru BH Road", "city": "Tumakuru", "lat": 13.3392, "lon": 77.1015},
    "bengaluru_majestic": {"name": "Bengaluru Majestic / Chickpet", "city": "Bengaluru", "lat": 12.9767, "lon": 77.5713},
    "bengaluru_jayanagar": {"name": "Jayanagar 4th Block", "city": "Bengaluru", "lat": 12.9299, "lon": 77.5838},
    "bengaluru_malleshwaram": {"name": "Malleshwaram / RVCE", "city": "Bengaluru", "lat": 12.9968, "lon": 77.5712},
    "bengaluru_koramangala": {"name": "Koramangala", "city": "Bengaluru", "lat": 12.9352, "lon": 77.6245},
    "bengaluru_whitefield": {"name": "Whitefield", "city": "Bengaluru", "lat": 12.9698, "lon": 77.7500},
    "mysuru": {"name": "Mysuru Ring Road / Saraswathipuram", "city": "Mysuru", "lat": 12.2958, "lon": 76.6394},
    "mangaluru": {"name": "Mangaluru Hampankatta", "city": "Mangaluru", "lat": 12.9141, "lon": 74.8560},
}

# Undirected weighted road edges: (u, v, road_distance_km, est_minutes, road_label)
ROAD_EDGES: List[Tuple[str, str, float, float, str]] = [
    ("hubli_central", "hubli_keshwapur", 4.2, 12.0, "Keshwapur Main Rd"),
    ("hubli_central", "hubli_gokul", 5.8, 15.0, "Gokul Rd"),
    ("hubli_keshwapur", "hubli_gokul", 8.9, 22.0, "Ring Rd Bypass"),
    ("hubli_central", "dharwad_sdm", 11.4, 20.0, "PB Rd NH-48 Service"),
    ("hubli_gokul", "dharwad_sdm", 9.7, 18.0, "Airport Bypass Link"),
    ("dharwad_sdm", "dharwad_town", 9.8, 19.0, "PB Road NH-48"),
    ("dharwad_town", "belagavi", 77.5, 85.0, "NH-48 Mumbai-Bengaluru Hwy"),
    ("hubli_central", "davanagere", 142.0, 145.0, "NH-48"),
    ("davanagere", "shivamogga", 93.0, 110.0, "SH-57 via Honnali"),
    ("davanagere", "tumakuru", 191.0, 190.0, "NH-48"),
    ("shivamogga", "tumakuru", 206.0, 230.0, "NH-69 / NH-206"),
    ("shivamogga", "mangaluru", 195.0, 270.0, "NH-169 Agumbe Ghat Rd"),
    ("tumakuru", "bengaluru_malleshwaram", 66.0, 75.0, "NH-48 Tumakuru Rd"),
    ("bengaluru_malleshwaram", "bengaluru_majestic", 5.2, 18.0, "Sampige Rd"),
    ("bengaluru_majestic", "bengaluru_jayanagar", 6.8, 24.0, "KR Rd / South End"),
    ("bengaluru_majestic", "bengaluru_koramangala", 9.1, 30.0, "Hosur Rd / Lalbagh"),
    ("bengaluru_jayanagar", "bengaluru_koramangala", 6.2, 20.0, "Bannerghatta / Diary Circle"),
    ("bengaluru_koramangala", "bengaluru_whitefield", 15.4, 48.0, "Outer Ring Rd / Marathahalli"),
    ("bengaluru_majestic", "bengaluru_whitefield", 19.2, 55.0, "Old Madras Rd"),
    ("bengaluru_jayanagar", "mysuru", 138.0, 135.0, "NH-275 Mysuru Expressway"),
    ("mysuru", "mangaluru", 254.0, 320.0, "NH-275 via Madikeri"),
]


def build_adjacency() -> Dict[str, List[Tuple[str, float, float, str]]]:
    adj: Dict[str, List[Tuple[str, float, float, str]]] = {k: [] for k in ROAD_GRAPH_NODES}
    for u, v, dist, mins, label in ROAD_EDGES:
        adj[u].append((v, dist, mins, label))
        adj[v].append((u, dist, mins, label))
    return adj


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    return r * (2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)))


def map_coordinate_to_nearest_node(lat: float, lon: float) -> str:
    best_id = "hubli_central"
    best_d = float("inf")
    for nid, info in ROAD_GRAPH_NODES.items():
        d = haversine_km(lat, lon, info["lat"], info["lon"])
        if d < best_d:
            best_d = d
            best_id = nid
    return best_id


def dijkstra_shortest_path(
    start_id: str,
    target_id: str,
    blocked_edges: Optional[set] = None,
) -> Dict[str, Any]:
    """True Dijkstra priority-queue shortest path over the weighted road graph."""
    t0 = time.perf_counter()
    adj = build_adjacency()
    if start_id not in adj or target_id not in adj:
        raise ValueError(f"Unknown graph node: start={start_id}, target={target_id}")

    dist: Dict[str, float] = {n: float("inf") for n in adj}
    mins: Dict[str, float] = {n: float("inf") for n in adj}
    prev: Dict[str, Optional[str]] = {n: None for n in adj}
    prev_road: Dict[str, str] = {}
    dist[start_id] = 0.0
    mins[start_id] = 0.0

    pq: List[Tuple[float, str]] = [(0.0, start_id)]
    visited = set()

    while pq:
        d, u = heapq.heappop(pq)
        if u in visited:
            continue
        visited.add(u)
        if u == target_id:
            break
        for v, w_km, w_min, road_name in adj[u]:
            if blocked_edges and ((u, v) in blocked_edges or (v, u) in blocked_edges):
                continue
            nd = d + w_km
            if nd < dist[v]:
                dist[v] = nd
                mins[v] = mins[u] + w_min
                prev[v] = u
                prev_road[v] = road_name
                heapq.heappush(pq, (nd, v))

    if dist[target_id] == float("inf"):
        return {"reachable": False, "path": [], "distance_km": None, "duration_min": None}

    path_ids: List[str] = []
    segments: List[Dict[str, Any]] = []
    cur: Optional[str] = target_id
    while cur is not None:
        path_ids.append(cur)
        cur = prev[cur]
    path_ids.reverse()

    for idx in range(len(path_ids) - 1):
        u, v = path_ids[idx], path_ids[idx + 1]
        for nbr, w_km, w_min, road_name in adj[u]:
            if nbr == v:
                segments.append({
                    "from": u,
                    "from_name": ROAD_GRAPH_NODES[u]["name"],
                    "to": v,
                    "to_name": ROAD_GRAPH_NODES[v]["name"],
                    "road": road_name,
                    "distance_km": w_km,
                    "duration_min": w_min,
                })
                break

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
    return {
        "reachable": True,
        "path_nodes": [
            {"id": nid, **ROAD_GRAPH_NODES[nid]} for nid in path_ids
        ],
        "segments": segments,
        "distance_km": round(dist[target_id], 2),
        "duration_min": round(mins[target_id], 1),
        "execution_time_ms": elapsed_ms,
    }


def optimize_collection_route(start_id: str, stop_ids: List[str]) -> Dict[str, Any]:
    """Computes pairwise shortest road paths with Dijkstra and constructs multi-stop order."""
    t0 = time.perf_counter()
    unique_stops = [s for i, s in enumerate(stop_ids) if s in ROAD_GRAPH_NODES and s != start_id and s not in stop_ids[:i]]

    if not unique_stops:
        return {
            "algorithm": "dijkstra",
            "routing_source": "karnataka_weighted_road_graph",
            "note": "No valid destination stops supplied.",
            "ordered_stops": [],
            "total_distance_km": 0.0,
            "estimated_duration_min": 0.0,
        }

    # Greedy nearest-next over true Dijkstra road shortest paths
    remaining = list(unique_stops)
    current = start_id
    ordered_legs = []
    total_km = 0.0
    total_min = 0.0

    while remaining:
        best_next = None
        best_res = None
        for cand in remaining:
            res = dijkstra_shortest_path(current, cand)
            if res["reachable"] and (best_res is None or res["distance_km"] < best_res["distance_km"]):
                best_next = cand
                best_res = res
        if best_next is None or best_res is None:
            break
        ordered_legs.append({
            "from": current,
            "to": best_next,
            **best_res,
        })
        total_km += best_res["distance_km"]
        total_min += best_res["duration_min"]
        remaining.remove(best_next)
        current = best_next

    # Also compute an alternative route to first stop by blocking its shortest first edge (for comparison)
    alternatives = []
    if ordered_legs and ordered_legs[0]["segments"]:
        first_seg = ordered_legs[0]["segments"][0]
        alt = dijkstra_shortest_path(
            start_id,
            ordered_legs[0]["to"],
            blocked_edges={(first_seg["from"], first_seg["to"])},
        )
        if alt["reachable"]:
            alternatives.append({
                "label": f"Alternative avoiding {first_seg['road']}",
                "to": ordered_legs[0]["to"],
                "distance_km": alt["distance_km"],
                "duration_min": alt["duration_min"],
                "segments": alt["segments"],
                "path_nodes": alt["path_nodes"],
            })

    total_ms = round((time.perf_counter() - t0) * 1000.0, 3)
    return {
        "algorithm": "dijkstra_road_graph",
        "routing_source": "karnataka_weighted_road_graph",
        "disclaimer": (
            "Dijkstra's algorithm finds exact shortest paths between road-graph nodes. "
            "For multiple collection stops, stop ordering uses nearest-neighbor heuristic over Dijkstra road distances "
            "(full multi-stop optimization is an NP-hard VRP/TSP problem)."
        ),
        "origin": {"id": start_id, **ROAD_GRAPH_NODES[start_id]},
        "ordered_legs": ordered_legs,
        "alternative_routes": alternatives,
        "total_distance_km": round(total_km, 2),
        "estimated_duration_min": round(total_min, 1),
        "execution_time_ms": total_ms,
    }
