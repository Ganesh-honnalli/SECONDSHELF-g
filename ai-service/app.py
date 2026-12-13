"""SECOND SHELF - Python AI, Computer Vision, Verification & Dijkstra Routing Service."""

from __future__ import annotations

import base64
import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from condition_cnn import ConditionPredictor
from book_inspector import run_full_condition_assessment
from scrap_classifier import ScrapMaterialPredictor
from dijkstra_routing import (
    ROAD_GRAPH_NODES,
    dijkstra_shortest_path,
    haversine_km,
    map_coordinate_to_nearest_node,
    optimize_collection_route,
)
from image_quality_and_hash import (
    check_image_quality,
    detect_within_submission_duplicates,
    phash_distance,
)
from isbn_and_ocr import normalize_text, string_similarity, validate_isbn, verify_book_identity


BASE_DIR = Path(__file__).parent
MODELS_DIR = BASE_DIR / "models"
PREDICTOR = ConditionPredictor(
    weights_path=MODELS_DIR / "book_condition_cnn.pt",
    metrics_path=MODELS_DIR / "evaluation_metrics.json",
)
SCRAP_PREDICTOR = ScrapMaterialPredictor(
    weights_path=MODELS_DIR / "scrap_material_cnn.pt",
)

app = FastAPI(title="SECOND SHELF AI & Verification Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def decode_b64_image(data_url_or_b64: str) -> bytes:
    raw = data_url_or_b64.split(",", 1)[1] if "," in data_url_or_b64 else data_url_or_b64
    return base64.b64decode(raw)


class ImageInput(BaseModel):
    label: str = "front_cover"
    base64_image: str
    is_live_camera: bool = False
    ocr_text: Optional[str] = None


class VerifyBookRequest(BaseModel):
    title: str
    author: str
    isbn: Optional[str] = None
    edition: Optional[str] = None
    ocr_text: Optional[str] = None
    original_price: float = 0.0
    copies: int = 1
    user_id: Optional[str] = None
    images: List[ImageInput] = []
    existing_listings: List[Dict[str, Any]] = []
    known_metadata: Optional[Dict[str, str]] = None
    inside_ocr_texts: List[str] = []


class ScrapClassifyRequest(BaseModel):
    base64_image: str


class RouteOptimizeRequest(BaseModel):
    origin_lat: float = 15.3647
    origin_lon: float = 75.1240
    origin_node_id: Optional[str] = None
    stops: List[Dict[str, Any]] = []
    use_osrm: bool = False


@app.get("/health")
def health() -> Dict[str, Any]:
    metrics = {}
    metrics_file = MODELS_DIR / "evaluation_metrics.json"
    if metrics_file.exists():
        try:
            metrics = json.loads(metrics_file.read_text(encoding="utf-8"))
        except Exception:
            metrics = {}
    return {
        "status": "ok",
        "cnn_loaded": PREDICTOR.model_loaded,
        "scrap_cnn_loaded": SCRAP_PREDICTOR.model_loaded,
        "model_test_accuracy": metrics.get("test_accuracy"),
        "dataset_type": metrics.get("dataset_type"),
    }


@app.get("/metrics")
def get_model_metrics() -> Dict[str, Any]:
    metrics_file = MODELS_DIR / "evaluation_metrics.json"
    if not metrics_file.exists():
        return {"available": False, "message": "Model evaluation metrics file not found."}
    return {"available": True, **json.loads(metrics_file.read_text(encoding="utf-8"))}


@app.post("/verify-book")
def verify_book_pipeline(req: VerifyBookRequest) -> Dict[str, Any]:
    decoded_images: List[Dict[str, Any]] = []
    qualities: List[Dict[str, Any]] = []
    img_bytes_list: List[bytes] = []

    for idx, img in enumerate(req.images):
        try:
            raw = decode_b64_image(img.base64_image)
            q = check_image_quality(raw, label=img.label or f"photo_{idx+1}")
            q["is_live_camera"] = img.is_live_camera
            qualities.append(q)
            decoded_images.append({"label": img.label, "bytes": raw, **q})
            img_bytes_list.append(raw)
        except Exception as exc:
            qualities.append({
                "label": img.label,
                "quality_status": "rejected",
                "warnings": [f"Invalid image data: {exc}"],
            })

    within_warnings = detect_within_submission_duplicates(qualities)

    # 1. ISBN + OCR + Metadata verification
    identity = verify_book_identity(
        submitted_title=req.title,
        submitted_author=req.author,
        submitted_isbn=req.isbn,
        submitted_edition=req.edition,
        ocr_text=req.ocr_text,
        image_bytes_list=img_bytes_list,
        known_metadata=req.known_metadata,
    )

    # 2. CNN condition classification (only if images supplied)
    if decoded_images:
        condition_res = PREDICTOR.predict_multi_image(decoded_images)
    else:
        condition_res = {
            "model_available": PREDICTOR.model_loaded,
            "predicted_grade": None,
            "confidence": 0.0,
            "detected_issues": ["No photographs uploaded for CV condition inspection."],
            "limitations": ["No photographs supplied; condition cannot be analyzed."],
            "human_override_allowed": True,
        }

    # 3. Duplicate detection across previous listings (pHash + ISBN + Title/Edition)
    duplicate_matches = []
    submitted_isbn13 = identity["isbn"].get("isbn13") or identity["isbn"].get("cleaned")
    submitted_title_norm = normalize_text(req.title)

    for prev in req.existing_listings:
        reasons = []
        best_phash_dist = None

        for cur_q in qualities:
            for prev_ph in prev.get("phashes", []) or []:
                d = phash_distance(cur_q.get("phash"), prev_ph)
                if d is not None and (best_phash_dist is None or d < best_phash_dist):
                    best_phash_dist = d
            if cur_q.get("sha256") and cur_q["sha256"] in (prev.get("sha256s", []) or []):
                reasons.append("identical_image_sha256")

        if best_phash_dist is not None and best_phash_dist <= 8:
            reasons.append(f"similar_image_phash(dist={best_phash_dist})")

        prev_isbn = validate_isbn(prev.get("isbn")).get("isbn13") or validate_isbn(prev.get("isbn")).get("cleaned")
        same_isbn = bool(submitted_isbn13 and prev_isbn and submitted_isbn13 == prev_isbn)
        if same_isbn:
            reasons.append("matching_isbn")

        t_sim = string_similarity(submitted_title_norm, prev.get("title"))
        e_sim = string_similarity(req.edition, prev.get("edition")) if (req.edition and prev.get("edition")) else 100.0
        if t_sim >= 82.0 and e_sim >= 60.0:
            reasons.append(f"title_edition_similarity({t_sim:.1f}%)")

        if reasons:
            same_seller = bool(req.user_id and prev.get("user_id") == req.user_id)
            prev_copies = int(prev.get("copies") or 1)
            # Legitimate multiple-copy rule: if ISBN matches without identical image reuse, flag review rather than rejecting
            likely_multi_copy = same_isbn and ("identical_image_sha256" not in reasons) and (req.copies > 1 or prev_copies >= 1) and not same_seller
            duplicate_matches.append({
                "matched_request_id": prev.get("id"),
                "matched_request_number": prev.get("request_number"),
                "same_seller": same_seller,
                "same_isbn": same_isbn,
                "title_similarity": t_sim,
                "phash_distance": best_phash_dist,
                "reasons": reasons,
                "legitimate_multi_copy_possible": likely_multi_copy,
                "recommended_action": "allow_with_admin_notice" if likely_multi_copy else "admin_duplicate_review",
            })

    # 4. Real Image-Based Condition Scoring (0-100), Region Defects, 6-Tier Dynamic Pricing & Fraud Screening
    collected_inside_ocrs = list(req.inside_ocr_texts or [])
    for im in req.images:
        if "inside" in (im.label or "") and im.ocr_text:
            collected_inside_ocrs.append(im.ocr_text)

    ai_inspection = run_full_condition_assessment(
        predictor=PREDICTOR,
        decoded_images=decoded_images,
        qualities=qualities,
        within_dup_warnings=within_warnings,
        duplicate_matches=duplicate_matches,
        identity_verification=identity,
        reference_book_value=req.original_price,
        copies=req.copies,
        inside_ocr_texts=collected_inside_ocrs,
    )

    if ai_inspection.get("assessment_status") == "unable_to_assess":
        condition_res = {
            "model_available": PREDICTOR.model_loaded,
            "assessment_status": "unable_to_assess",
            "predicted_grade": None,
            "predicted_label": "Unable to assess – upload clearer images.",
            "confidence": 0.0,
            "detected_issues": ["Uploaded photographs did not meet blur, brightness, resolution, or book visibility thresholds."],
            "limitations": ai_inspection.get("limitations", []),
            "human_override_allowed": True,
        }

    return {
        "identity_verification": identity,
        "condition_assessment": condition_res,
        "ai_inspection": ai_inspection,
        "image_quality": {
            "per_image": qualities,
            "within_submission_warnings": within_warnings,
            "live_camera_count": sum(1 for q in qualities if q.get("is_live_camera")),
            "live_camera_note": "Live camera capture provides supporting submission evidence only and does not prove legal ownership.",
        },
        "duplicate_detection": {
            "is_potential_duplicate": len(duplicate_matches) > 0,
            "auto_rejected": False,
            "matches": duplicate_matches,
        },
    }


@app.post("/assess-book-condition")
def assess_book_condition_endpoint(req: VerifyBookRequest) -> Dict[str, Any]:
    return verify_book_pipeline(req)


@app.post("/classify-scrap")
def classify_scrap_endpoint(req: ScrapClassifyRequest) -> Dict[str, Any]:
    raw = decode_b64_image(req.base64_image)
    return SCRAP_PREDICTOR.classify(raw)


@app.post("/optimize-route")
def optimize_route_endpoint(req: RouteOptimizeRequest) -> Dict[str, Any]:
    start_node = req.origin_node_id if req.origin_node_id in ROAD_GRAPH_NODES else map_coordinate_to_nearest_node(req.origin_lat, req.origin_lon)
    stop_nodes = []
    for s in req.stops:
        nid = s.get("node_id")
        if nid and nid in ROAD_GRAPH_NODES:
            stop_nodes.append(nid)
        elif s.get("lat") is not None and s.get("lon") is not None:
            stop_nodes.append(map_coordinate_to_nearest_node(float(s["lat"]), float(s["lon"])))

    graph_result = optimize_collection_route(start_node, stop_nodes)

    # Optional OSRM public road-network lookup when explicitly requested & reachable
    if req.use_osrm and req.stops:
        try:
            coords = [f"{req.origin_lon},{req.origin_lat}"] + [
                f"{float(s['lon'])},{float(s['lat'])}" for s in req.stops if s.get("lat") is not None and s.get("lon") is not None
            ]
            if len(coords) >= 2:
                osrm_url = f"https://router.project-osrm.org/route/v1/driving/{';'.join(coords)}?overview=full&geometries=geojson&steps=false"
                r = httpx.get(osrm_url, timeout=6.0)
                if r.status_code == 200:
                    data = r.json()
                    if data.get("code") == "Ok" and data.get("routes"):
                        rt = data["routes"][0]
                        graph_result["osrm_road_verification"] = {
                            "source": "osrm_openstreetmap_driving",
                            "road_distance_km": round(rt["distance"] / 1000.0, 2),
                            "road_duration_min": round(rt["duration"] / 60.0, 1),
                            "geometry": rt.get("geometry"),
                        }
        except Exception:
            pass

    return graph_result


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8001)
