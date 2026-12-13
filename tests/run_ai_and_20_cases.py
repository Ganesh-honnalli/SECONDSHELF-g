"""SECOND SHELF - Automated AI, CV, OCR, Hashing, Duplicate & Dijkstra Evaluation Suite."""

from __future__ import annotations

import asyncio
import base64
import io
import json
import sys
import time
from pathlib import Path

import httpx
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ai-service"))

import random
import numpy as np
import app as ai_app_module  # noqa: E402
from dataset_builder import _render_synthetic_book_image  # noqa: E402
from train_cnn import BookConditionFolderDataset  # noqa: E402
from dijkstra_routing import dijkstra_shortest_path, optimize_collection_route  # noqa: E402
from image_quality_and_hash import check_image_quality, phash_distance  # noqa: E402
from isbn_and_ocr import run_windows_ocr_on_bytes, validate_isbn  # noqa: E402

import torch  # noqa: E402
from sklearn.metrics import classification_report, confusion_matrix  # noqa: E402
from torch.utils.data import DataLoader  # noqa: E402


def make_synthetic_book_image(cls_folder: str, seed: int) -> Image.Image:
    arr = _render_synthetic_book_image(cls_folder, random.Random(seed), np.random.default_rng(seed))
    return Image.fromarray(arr).resize((256, 256), Image.Resampling.BICUBIC)


def img_to_b64(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def make_ocr_test_cover(title: str, author: str, isbn: str, edition: str) -> bytes:
    img = Image.new("RGB", (900, 600), (248, 250, 252))
    draw = ImageDraw.Draw(img)
    try:
        font_lg = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 34)
        font_md = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 26)
    except Exception:
        font_lg = ImageFont.load_default()
        font_md = ImageFont.load_default()

    draw.rectangle([40, 40, 860, 560], outline=(15, 23, 42), width=4)
    draw.text((70, 90), title, fill=(15, 23, 42), font=font_lg)
    draw.text((70, 175), f"Author: {author}", fill=(30, 41, 59), font=font_md)
    draw.text((70, 245), f"Edition: {edition}", fill=(30, 41, 59), font=font_md)
    draw.text((70, 330), f"ISBN {isbn}", fill=(15, 23, 42), font=font_lg)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


class DirectResp:
    def __init__(self, data, status_code=200):
        self.status_code = status_code
        self._data = data

    def json(self):
        return self._data


class DirectFastApiRouterClient:
    def get(self, url: str):
        if url == "/health":
            return DirectResp(ai_app_module.health())
        if url == "/metrics":
            return DirectResp(ai_app_module.get_model_metrics())
        raise ValueError(f"Unknown GET route {url}")

    def post(self, url: str, json: dict):
        if url == "/verify-book":
            req = ai_app_module.VerifyBookRequest(**json)
            return DirectResp(ai_app_module.verify_book_pipeline(req))
        if url == "/optimize-route":
            req = ai_app_module.RouteOptimizeRequest(**json)
            return DirectResp(ai_app_module.optimize_route_endpoint(req))
        raise ValueError(f"Unknown POST route {url}")


def main() -> None:
    print("[INFO] Starting SECOND SHELF AI Evaluation Suite...", flush=True)
    client = DirectFastApiRouterClient()
    results = {"passed": [], "failed": [], "metrics": {}}

    def check(name: str, cond: bool, detail: str = "") -> None:
        if cond:
            results["passed"].append({"test": name, "detail": detail})
            print(f"[PASS] {name}: {detail}")
        else:
            results["failed"].append({"test": name, "detail": detail})
            print(f"[FAIL] {name}: {detail}")

    # Test 0: Health endpoint
    r_health = client.get("/health")
    h_json = r_health.json()
    check("AI Service /health & CNN Loaded", r_health.status_code == 200 and h_json.get("cnn_loaded") is True, str(h_json))

    # Case 1 & 2: Valid ISBN-10, Valid ISBN-13, Invalid Checksum ISBN
    v13 = validate_isbn("978-0-13-468599-1")
    v10 = validate_isbn("81-7409-195-5")
    vinv = validate_isbn("978-0-13-468599-9")
    # Also test ISBN checksum alone NEVER marks verified without OCR/metadata
    check("TC01 Valid ISBN-13 & ISBN-10->13 Checksum", v13["valid"] and v10["valid"] and v10["isbn13"] == "9788174091956", str(v10))
    check("TC02 Invalid ISBN Checksum Rejected", not vinv["valid"], vinv.get("reason", ""))

    isbn_only_res = client.post("/verify-book", json={
        "title": "Higher Engineering Mathematics",
        "author": "B.S. Grewal",
        "isbn": "978-0-13-468599-1",
        "edition": "44th Edition",
        "images": []
    }).json()
    check(
        "TC01b Valid ISBN Alone Does NOT Auto-Verify",
        isbn_only_res["identity_verification"]["verification_status"] != "verified"
        and isbn_only_res["identity_verification"]["manual_review_required"] is True,
        f"status={isbn_only_res['identity_verification']['verification_status']}"
    )

    # Case 3: OCR extraction failure (blank white photo) -> needs manual review
    blank_img = Image.new("RGB", (400, 400), (255, 255, 255))
    blank_res = client.post("/verify-book", json={
        "title": "Operating System Concepts",
        "author": "Silberschatz",
        "isbn": "9781119800361",
        "edition": "10th Edition",
        "images": [{"label": "front_cover", "base64_image": img_to_b64(blank_img), "is_live_camera": False}]
    }).json()
    check(
        "TC03 OCR Extraction Failure -> Manual Review",
        blank_res["identity_verification"]["verification_status"] == "needs_manual_review"
        and blank_res["identity_verification"]["manual_review_required"] is True,
        f"warnings={blank_res['image_quality']['per_image'][0]['warnings']}"
    )

    # Measure real Windows OCR accuracy on 3 clear synthetic cover images
    ocr_samples = [
        ("Higher Engineering Mathematics", "B.S. Grewal", "9780134685991", "44th Edition"),
        ("Introduction to Algorithms", "Thomas Cormen", "9780262033848", "3rd Edition"),
        ("Clean Code", "Robert Martin", "9780132350884", "1st Edition"),
    ]
    ocr_exact_isbn_hits = 0
    ocr_title_sims = []
    ocr_start = time.perf_counter()
    for t, a, i_code, ed in ocr_samples:
        png = make_ocr_test_cover(t, a, i_code, ed)
        txt, eng = run_windows_ocr_on_bytes(png)
        vr = client.post("/verify-book", json={
            "title": t, "author": a, "isbn": i_code, "edition": ed, "ocr_text": txt,
            "images": [{"label": "front_cover", "base64_image": "data:image/png;base64," + base64.b64encode(png).decode("ascii")}]
        }).json()
        idv = vr["identity_verification"]
        if idv.get("ocr_extracted_isbn") and idv["ocr_extracted_isbn"].get("isbn13") == i_code:
            ocr_exact_isbn_hits += 1
        ocr_title_sims.append(idv["similarity"]["title_similarity"])
    ocr_ms = round((time.perf_counter() - ocr_start) * 1000, 1)
    results["metrics"]["ocr_isbn_hit_rate"] = f"{ocr_exact_isbn_hits}/{len(ocr_samples)}"
    results["metrics"]["ocr_mean_title_similarity_pct"] = round(sum(ocr_title_sims) / len(ocr_title_sims), 2)
    results["metrics"]["ocr_3_book_total_ms"] = ocr_ms
    check(
        "TC01c Windows Native OCR Extracts ISBN & High Title Similarity",
        ocr_exact_isbn_hits >= 2 and results["metrics"]["ocr_mean_title_similarity_pct"] >= 60.0,
        f"hits={ocr_exact_isbn_hits}/3, avg_title_sim={results['metrics']['ocr_mean_title_similarity_pct']}%"
    )

    # Case 4: Incorrect book edition / metadata mismatch
    mismatch_res = client.post("/verify-book", json={
        "title": "Higher Engineering Mathematics",
        "author": "B.S. Grewal",
        "isbn": "9780134685991",
        "edition": "44th Edition",
        "ocr_text": "Clean Code by Robert Martin 1st Edition ISBN 9780132350884",
        "images": []
    }).json()
    check(
        "TC04 Metadata & Edition Mismatch Flagged",
        mismatch_res["identity_verification"]["verification_status"] == "mismatch_detected"
        and len(mismatch_res["identity_verification"]["mismatches"]) >= 1,
        str(mismatch_res["identity_verification"]["mismatches"])
    )

    # Case 5: Clear vs Damaged vs Blurry vs Dark photo quality + CNN limitations
    clear_A = make_synthetic_book_image("A_Very_Good", seed=9991)
    damaged_D = make_synthetic_book_image("D_Damaged", seed=9992)
    blurry_img = clear_A.resize((300, 300)).filter(ImageFilter.GaussianBlur(radius=6))
    dark_img = Image.new("RGB", (300, 300), (15, 15, 18))

    res_A = client.post("/verify-book", json={
        "title": "Book A", "author": "Author A", "ocr_text": "Book A",
        "images": [{"label": "front_cover", "base64_image": img_to_b64(clear_A)}]
    }).json()
    res_D = client.post("/verify-book", json={
        "title": "Book D", "author": "Author D", "ocr_text": "Book D",
        "images": [
            {"label": "front_cover", "base64_image": img_to_b64(damaged_D)},
            {"label": "inside_page", "base64_image": img_to_b64(blurry_img)},
            {"label": "book_spine", "base64_image": img_to_b64(dark_img)}
        ]
    }).json()
    q_blur = res_D["image_quality"]["per_image"][1]
    q_dark = res_D["image_quality"]["per_image"][2]
    check(
        "TC05 Clear/Damaged CNN Inference + Blurry/Dark Quality Warnings + AI Limitations",
        res_A["condition_assessment"]["predicted_grade"] in ("A", "B", "C", "D")
        and res_D["condition_assessment"]["predicted_grade"] == "D"
        and q_blur["quality_status"] in ("warning", "rejected")
        and q_dark["quality_status"] in ("warning", "rejected")
        and any("blurry" in w.lower() for w in q_blur["warnings"])
        and any("dark" in w.lower() for w in q_dark["warnings"])
        and len(res_D["condition_assessment"]["limitations"]) >= 1,
        f"clear->{res_A['condition_assessment']['predicted_grade']}, damaged->{res_D['condition_assessment']['predicted_grade']}, blur={q_blur['blur_score']} ({q_blur['quality_status']}), dark={q_dark['brightness_score']} ({q_dark['quality_status']})"
    )

    # Case 6 & 7: Duplicate photo pHash upload vs Legitimate multiple copies of same ISBN
    q_ref = check_image_quality(base64.b64decode(img_to_b64(clear_A).split(",")[1]))
    dup_res = client.post("/verify-book", json={
        "title": "Operating Systems",
        "author": "Silberschatz",
        "isbn": "9781119800361",
        "ocr_text": "Operating Systems",
        "copies": 1,
        "user_id": "seller-A",
        "images": [{"label": "front_cover", "base64_image": img_to_b64(clear_A)}],
        "existing_listings": [{
            "id": "prev-1", "request_number": "BOK-2026-1001", "user_id": "seller-A",
            "title": "Operating Systems", "isbn": "9781119800361", "copies": 1,
            "phashes": [q_ref["phash"]], "sha256s": [q_ref["sha256"]]
        }]
    }).json()
    multi_copy_res = client.post("/verify-book", json={
        "title": "Operating Systems",
        "author": "Silberschatz",
        "isbn": "9781119800361",
        "ocr_text": "Operating Systems",
        "copies": 4,
        "user_id": "seller-B",
        "images": [{"label": "front_cover", "base64_image": img_to_b64(damaged_D)}],
        "existing_listings": [{
            "id": "prev-1", "request_number": "BOK-2026-1001", "user_id": "seller-A",
            "title": "Operating Systems", "isbn": "9781119800361", "copies": 2,
            "phashes": [q_ref["phash"]], "sha256s": [q_ref["sha256"]]
        }]
    }).json()
    check(
        "TC06 Duplicate Image SHA-256 + pHash Flagged",
        dup_res["duplicate_detection"]["is_potential_duplicate"] is True
        and "identical_image_sha256" in dup_res["duplicate_detection"]["matches"][0]["reasons"],
        str(dup_res["duplicate_detection"]["matches"][0]["reasons"])
    )
    check(
        "TC07 Multiple Legitimate Copies of Same ISBN NOT Auto-Rejected",
        multi_copy_res["duplicate_detection"]["auto_rejected"] is False
        and multi_copy_res["duplicate_detection"]["matches"][0]["legitimate_multi_copy_possible"] is True,
        multi_copy_res["duplicate_detection"]["matches"][0]["recommended_action"]
    )

    # Case 18: Dijkstra shortest-path runtime & distance benchmark
    t0 = time.perf_counter()
    rt_hubli_dwd = dijkstra_shortest_path("hubli_central", "dharwad_town")
    rt_hubli_blr = dijkstra_shortest_path("hubli_central", "bengaluru_jayanagar")
    rt_api = client.post("/optimize-route", json={
        "origin_node_id": "hubli_central",
        "stops": [{"node_id": "dharwad_town"}, {"node_id": "bengaluru_jayanagar"}],
        "use_osrm": False
    }).json()
    dijk_ms = round((time.perf_counter() - t0) * 1000, 3)
    results["metrics"]["dijkstra_hubli_dharwad_km"] = rt_hubli_dwd["distance_km"]
    results["metrics"]["dijkstra_hubli_bengaluru_km"] = rt_hubli_blr["distance_km"]
    results["metrics"]["dijkstra_multi_leg_exec_ms"] = rt_api["execution_time_ms"]
    check(
        "TC18 Dijkstra Shortest Path & Node-vs-VRP Disclaimer",
        rt_hubli_dwd["reachable"] and rt_hubli_dwd["distance_km"] == 21.2
        and rt_hubli_blr["reachable"] and rt_hubli_blr["distance_km"] == 411.0
        and "VRP" in rt_api.get("disclaimer", ""),
        f"Hubli->Dharwad={rt_hubli_dwd['distance_km']}km, Hubli->Bengaluru={rt_hubli_blr['distance_km']}km, exec={rt_api['execution_time_ms']}ms"
    )

    # Live re-evaluation of trained PyTorch CNN checkpoint on disjoint dataset/test
    test_dir = ROOT / "ai-service" / "dataset" / "test"
    test_ds = BookConditionFolderDataset(test_dir, image_size=128)
    loader = DataLoader(test_ds, batch_size=16, shuffle=False)
    model = ai_app_module.PREDICTOR.model
    model.eval()
    y_true, y_pred = [], []
    with torch.no_grad():
        for xb, yb in loader:
            preds = model(xb).argmax(dim=1).tolist()
            y_true.extend(yb.tolist())
            y_pred.extend(preds)
    acc = sum(1 for a, b in zip(y_true, y_pred) if a == b) / max(1, len(y_true))
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1, 2, 3]).tolist()
    rep = classification_report(y_true, y_pred, labels=[0, 1, 2, 3], target_names=["A", "B", "C", "D"], output_dict=True, zero_division=0)
    results["metrics"]["cnn_test_samples"] = len(y_true)
    results["metrics"]["cnn_test_accuracy"] = round(acc, 4)
    results["metrics"]["cnn_confusion_matrix"] = cm
    results["metrics"]["cnn_classification_report"] = {k: rep[k] for k in ["A", "B", "C", "D", "macro avg"]}
    check("ML Benchmark Live Evaluation on Disjoint Test Split", len(y_true) == 60 and acc >= 0.7, f"test_acc={acc:.4f}, cm={cm}")

    out_path = ROOT / "tests" / "ai_eval_results.json"
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"\nSaved {out_path} | PASSED={len(results['passed'])}, FAILED={len(results['failed'])}")
    if results["failed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
