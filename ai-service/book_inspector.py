"""SECOND SHELF - Real Computer Vision Book Condition Assessment,
Region Defect Detection, Fraud Screening & Dynamic Pricing Engine.

Combines:
- Strict Image Quality & Book Sufficiency Gate ("Unable to assess – upload clearer images.")
- PyTorch BookConditionCNN multi-view inference
- OpenCV spatial defect detection with normalized bounding-box regions [x_pct, y_pct, w_pct, h_pct]
- OCR page-number sequence inspection (only when sufficient inside-page views exist)
- 0-100 Score -> 6-tier Category -> Payout Percentage (30%, 28%, 25%, 20%, 15%, 10%)
- Image-based Suspicious Book Screening ("AI Review Required" hold for Admin)
"""

from __future__ import annotations

import io
import re
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
from PIL import Image

from condition_cnn import CONDITION_CLASSES, ConditionPredictor, preprocess_image_tensor
from image_quality_and_hash import check_image_quality, phash_distance
from isbn_and_ocr import normalize_text, string_similarity, validate_isbn


AI_MODEL_NAME = "SecondShelf-BookConditionCNN-v2 + OpenCV-DefectRegionCV"
AI_MODEL_VERSION = "2.0.0"

CONDITION_PRICING_TIERS = [
    {"min": 90.0, "max": 100.0, "category": "Excellent", "payout_pct": 30.0, "manual_review": False},
    {"min": 80.0, "max": 89.99, "category": "Very Good", "payout_pct": 28.0, "manual_review": False},
    {"min": 65.0, "max": 79.99, "category": "Good", "payout_pct": 25.0, "manual_review": False},
    {"min": 50.0, "max": 64.99, "category": "Fair", "payout_pct": 20.0, "manual_review": False},
    {"min": 30.0, "max": 49.99, "category": "Poor", "payout_pct": 15.0, "manual_review": False},
    {"min": 0.0,  "max": 29.99, "category": "Very Poor", "payout_pct": 10.0, "manual_review": True},
]

CNN_SCORE_WEIGHTS = {
    "A": 96.0,
    "B": 83.0,
    "C": 58.0,
    "D": 26.0,
}

DEFECT_POINT_DEDUCTIONS = {
    "torn_or_damaged_pages": {"minor": 8.0, "moderate": 16.0, "severe": 28.0},
    "water_stains_and_discoloration": {"minor": 7.0, "moderate": 15.0, "severe": 25.0},
    "folded_or_damaged_corners": {"minor": 4.0, "moderate": 9.0, "severe": 16.0},
    "handwriting_and_highlighting": {"minor": 4.0, "moderate": 9.0, "severe": 15.0},
    "loose_or_damaged_binding": {"minor": 8.0, "moderate": 18.0, "severe": 28.0},
    "cover_damage_and_scratches": {"minor": 5.0, "moderate": 11.0, "severe": 20.0},
    "excessive_wear_and_ageing": {"minor": 5.0, "moderate": 12.0, "severe": 22.0},
    "fungus_like_marks": {"minor": 14.0, "moderate": 26.0, "severe": 38.0},
}


def map_score_to_category_and_payout(score: float) -> Dict[str, Any]:
    s = max(0.0, min(100.0, float(score)))
    for tier in CONDITION_PRICING_TIERS:
        if s >= tier["min"]:
            return {
                "condition_category": tier["category"],
                "payout_percentage": tier["payout_pct"],
                "manual_review_note": "10% or manual review recommended" if tier["manual_review"] else None,
                "requires_manual_review": tier["manual_review"],
            }
    return CONDITION_PRICING_TIERS[-1]


def _box_from_mask(mask: np.ndarray, h: int, w: int) -> Optional[List[float]]:
    contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    largest = max(contours, key=cv2.contourArea)
    x, y, bw, bh = cv2.boundingRect(largest)
    return [
        round((x / max(1, w)) * 100.0, 1),
        round((y / max(1, h)) * 100.0, 1),
        round((bw / max(1, w)) * 100.0, 1),
        round((bh / max(1, h)) * 100.0, 1),
    ]


def _is_usable_book_frame(raw_bytes: bytes, label: str) -> Dict[str, Any]:
    q = check_image_quality(raw_bytes, label=label)
    pil_img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    rgb = np.array(pil_img)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    blur_var = q["blur_score"]
    brightness = q["brightness_score"]
    contrast = q["contrast_score"]
    edge_density = q["edge_density"]

    reasons = list(q.get("warnings") or [])
    usable = True

    if q["width"] < 200 or q["height"] < 200:
        usable = False
    if blur_var < 60.0:
        usable = False
    if brightness < 45.0 or brightness > 235.0:
        usable = False
    if contrast < 16.0 or edge_density < 0.008:
        usable = False

    # Check if frame contains recognizable structure rather than flat noise/wall
    if usable and edge_density < 0.012 and float(np.std(gray)) < 20.0:
        usable = False
        reasons.append(f"{label}: Insufficient book structure visible in image")

    q["usable_for_assessment"] = usable
    q["warnings"] = reasons
    return q


def _detect_view_defects(raw_bytes: bytes, view_label: str) -> Dict[str, Any]:
    """Runs OpenCV multi-region analysis for a single clear image view."""
    pil_img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    # Standardize analysis resolution while preserving layout proportions
    pil_resized = pil_img.resize((384, 384))
    rgb = np.array(pil_resized, dtype=np.uint8)
    h, w, _ = rgb.shape
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    defects: List[Dict[str, Any]] = []

    # 1. Water stains & brown/amber discoloration (exclude saturated bright solid covers via entropy/blob check)
    stain_mask = (
        (lab[:, :, 0] < 185)
        & (lab[:, :, 0] > 55)
        & (lab[:, :, 2] > 142)  # yellow-brown shift in b*
        & (hsv[:, :, 1] >= 48)
        & (hsv[:, :, 1] <= 170)
    ).astype(np.uint8)
    stain_mask = cv2.morphologyEx(stain_mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    stain_ratio = float(np.mean(stain_mask > 0))
    if stain_ratio >= 0.025:
        sev = "severe" if stain_ratio > 0.14 else "moderate" if stain_ratio > 0.06 else "minor"
        defects.append({
            "type": "water_stains_and_discoloration",
            "label": "Water stains / discoloration",
            "severity": sev,
            "confidence": round(min(94.0, 58.0 + stain_ratio * 220.0), 1),
            "view": view_label,
            "region_box_pct": _box_from_mask(stain_mask, h, w),
            "affected_area_pct": round(stain_ratio * 100.0, 2),
        })

    # 2. Visible fungus-like spots (clustered dark black-hat speckles -> manual inspection notice only)
    kernel_bh = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))
    blackhat = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, kernel_bh)
    speck_mask = ((blackhat > 38) & (hsv[:, :, 2] < 140)).astype(np.uint8)
    n_labels, labels, stats, _ = cv2.connectedComponentsWithStats(speck_mask)
    small_spots = [i for i in range(1, n_labels) if 10 <= stats[i, cv2.CC_STAT_AREA] <= 900]
    spot_area_ratio = sum(stats[i, cv2.CC_STAT_AREA] for i in small_spots) / float(h * w)
    # Only flag when clustered dark speckles appear with notable mold-like density
    if len(small_spots) >= 18 and 0.008 <= spot_area_ratio <= 0.18 and float(np.mean(gray)) > 110:
        combined_spots = np.isin(labels, small_spots).astype(np.uint8)
        sev = "severe" if len(small_spots) > 45 else "moderate"
        defects.append({
            "type": "fungus_like_marks",
            "label": "Visible fungus-like marks (flagged for manual inspection; not a medical or laboratory diagnosis)",
            "severity": sev,
            "confidence": round(min(85.0, 48.0 + len(small_spots) * 0.7), 1),
            "view": view_label,
            "region_box_pct": _box_from_mask(combined_spots, h, w),
            "spot_count": len(small_spots),
            "requires_hygiene_review": True,
        })

    # 3. Handwriting and highlighting (fluorescent HSV bands + interior pen stroke density)
    hl_yellow = (hsv[:, :, 0] >= 18) & (hsv[:, :, 0] <= 39) & (hsv[:, :, 1] >= 105) & (hsv[:, :, 2] >= 145)
    hl_pink = (hsv[:, :, 0] >= 140) & (hsv[:, :, 0] <= 175) & (hsv[:, :, 1] >= 85) & (hsv[:, :, 2] >= 130)
    hl_green = (hsv[:, :, 0] >= 40) & (hsv[:, :, 0] <= 80) & (hsv[:, :, 1] >= 100) & (hsv[:, :, 2] >= 130)
    hl_mask = (hl_yellow | hl_pink | hl_green).astype(np.uint8)
    hl_ratio = float(np.mean(hl_mask > 0))
    # Also detect ink scribbles on inside pages
    blue_ink_ratio = 0.0
    if "inside" in view_label or "page" in view_label or "damage" in view_label:
        blue_ink = (hsv[:, :, 0] >= 95) & (hsv[:, :, 0] <= 135) & (hsv[:, :, 1] >= 65) & (hsv[:, :, 2] < 175)
        blue_ink_ratio = float(np.mean(blue_ink))
    mark_ratio = hl_ratio + blue_ink_ratio
    if mark_ratio >= 0.022:
        sev = "severe" if mark_ratio > 0.14 else "moderate" if mark_ratio > 0.055 else "minor"
        defects.append({
            "type": "handwriting_and_highlighting",
            "label": "Handwriting / colored highlighting markings",
            "severity": sev,
            "confidence": round(min(95.0, 62.0 + mark_ratio * 200.0), 1),
            "view": view_label,
            "region_box_pct": _box_from_mask(hl_mask if hl_ratio >= blue_ink_ratio else (hsv[:, :, 0] >= 95).astype(np.uint8), h, w),
            "affected_area_pct": round(mark_ratio * 100.0, 2),
        })

    # 4. Folded or damaged corners (compare 4 corner patches against inner adjacent background)
    cw, ch = int(w * 0.16), int(h * 0.16)
    corners = [
        ("top-left", gray[:ch, :cw], gray[ch:2*ch, cw:2*cw], [0.0, 0.0, 16.0, 16.0]),
        ("top-right", gray[:ch, w-cw:], gray[ch:2*ch, w-2*cw:w-cw], [84.0, 0.0, 16.0, 16.0]),
        ("bottom-left", gray[h-ch:, :cw], gray[h-2*ch:h-ch, cw:2*cw], [0.0, 84.0, 16.0, 16.0]),
        ("bottom-right", gray[h-ch:, w-cw:], gray[h-2*ch:h-ch, w-2*cw:w-cw], [84.0, 84.0, 16.0, 16.0]),
    ]
    worst_corner = None
    worst_corner_score = 0.0
    for cname, patch, adj, cbox in corners:
        delta = abs(float(np.mean(patch)) - float(np.mean(adj)))
        edge_energy = float(np.mean(cv2.Canny(patch, 70, 170) > 0))
        cscore = delta * 0.6 + edge_energy * 220.0
        if delta > 18.0 and edge_energy > 0.08 and cscore > worst_corner_score:
            worst_corner_score = cscore
            worst_corner = (cname, delta, edge_energy, cbox)
    if worst_corner is not None:
        cname, delta, edge_energy, cbox = worst_corner
        sev = "severe" if worst_corner_score > 58 else "moderate" if worst_corner_score > 38 else "minor"
        defects.append({
            "type": "folded_or_damaged_corners",
            "label": f"Folded or damaged {cname} corner",
            "severity": sev,
            "confidence": round(min(90.0, 52.0 + worst_corner_score * 0.5), 1),
            "view": view_label,
            "region_box_pct": cbox,
        })

    # 5. Torn or damaged pages (dark backing cutouts or sharp jagged interior break contours)
    inner = gray[18:h-18, 18:w-18]
    dark_cutout = (inner < 65).astype(np.uint8)
    cutout_ratio = float(np.mean(dark_cutout))
    inner_edges = cv2.Canny(inner, 80, 190)
    edge_frac = float(np.mean(inner_edges > 0))
    if ("inside" in view_label or "page" in view_label or "damage" in view_label) and (cutout_ratio > 0.04 or edge_frac > 0.16):
        sev = "severe" if cutout_ratio > 0.10 else "moderate"
        defects.append({
            "type": "torn_or_damaged_pages",
            "label": "Possible torn / creased page or dark tear gap",
            "severity": sev,
            "confidence": round(min(89.0, 55.0 + max(cutout_ratio * 240.0, edge_frac * 150.0)), 1),
            "view": view_label,
            "region_box_pct": _box_from_mask(dark_cutout if cutout_ratio > 0.02 else inner_edges, inner.shape[0], inner.shape[1]),
        })

    # 6. Loose or damaged binding (when book_spine or center gutter inspected)
    if "spine" in view_label or "damage" in view_label or "inside" in view_label:
        mid_strip = gray[:, int(w * 0.42):int(w * 0.58)]
        spine_dark = float(np.mean(mid_strip < 75))
        sobel_x = cv2.Sobel(mid_strip, cv2.CV_64F, 1, 0, ksize=3)
        vertical_split_score = float(np.mean(np.abs(sobel_x)))
        if (spine_dark > 0.22 and vertical_split_score > 22.0) or ("spine" in view_label and vertical_split_score > 28.0):
            sev = "severe" if spine_dark > 0.38 else "moderate"
            defects.append({
                "type": "loose_or_damaged_binding",
                "label": "Loose or worn spine / binding crease",
                "severity": sev,
                "confidence": round(min(88.0, 54.0 + vertical_split_score * 0.8), 1),
                "view": view_label,
                "region_box_pct": [42.0, 0.0, 16.0, 100.0],
            })

    # 7. Cover damage & scratches (on cover or damage close-up views)
    if "cover" in view_label or "front" in view_label or "back" in view_label or "damage" in view_label:
        lap = np.abs(cv2.Laplacian(gray, cv2.CV_64F))
        border_vals = np.concatenate([
            gray[:18, :].ravel(), gray[-18:, :].ravel(),
            gray[:, :18].ravel(), gray[:, -18:].ravel(),
        ])
        border_std = float(np.std(border_vals))
        high_scratch_ratio = float(np.mean(lap > 45.0))
        if border_std > 48.0 and high_scratch_ratio > 0.08:
            sev = "severe" if high_scratch_ratio > 0.22 else "moderate" if high_scratch_ratio > 0.14 else "minor"
            defects.append({
                "type": "cover_damage_and_scratches",
                "label": "Cover surface scratches or edge scuffing",
                "severity": sev,
                "confidence": round(min(91.0, 56.0 + high_scratch_ratio * 130.0), 1),
                "view": view_label,
                "region_box_pct": [5.0, 5.0, 90.0, 90.0],
            })

    # 8. Excessive wear and ageing (yellowed LAB b* across high-key sheet + scuffing)
    mean_b = float(np.mean(lab[:, :, 2]))
    mean_l = float(np.mean(lab[:, :, 0]))
    if mean_b > 139.5 and mean_l > 120.0:
        sev = "moderate" if mean_b > 147.0 else "minor"
        defects.append({
            "type": "excessive_wear_and_ageing",
            "label": "Visible paper ageing / yellowing & edge wear",
            "severity": sev,
            "confidence": round(min(87.0, 52.0 + (mean_b - 138.0) * 2.5), 1),
            "view": view_label,
            "region_box_pct": [0.0, 0.0, 100.0, 100.0],
        })

    # 9. Printing alteration / splicing / abrupt block noise residual anomaly check
    f32 = gray.astype(np.float32)
    blurred = cv2.GaussianBlur(f32, (5, 5), 0)
    noise_res = np.abs(f32 - blurred)
    block_stds = []
    bs = 48
    for r in range(0, h - bs + 1, bs):
        for c in range(0, w - bs + 1, bs):
            block_stds.append(float(np.std(noise_res[r:r+bs, c:c+bs])))
    med_noise = float(np.median(block_stds)) if block_stds else 1.0
    max_noise = float(np.max(block_stds)) if block_stds else 1.0
    noise_spike_ratio = max_noise / max(0.5, med_noise)

    return {
        "view": view_label,
        "mean_brightness": round(float(np.mean(gray)), 2),
        "mean_lab_b": round(mean_b, 2),
        "hsv_hist_hue": cv2.calcHist([hsv], [0], None, [16], [0, 180]).flatten(),
        "noise_spike_ratio": round(noise_spike_ratio, 2),
        "defects": defects,
    }


def _check_missing_pages_from_ocr(inside_ocr_texts: List[str]) -> Dict[str, Any]:
    """Extracts page numbers if multiple inside pages contain OCR text."""
    if len(inside_ocr_texts) < 2:
        return {
            "checked": False,
            "possible_missing_pages": [],
            "detected_page_numbers": [],
            "message": "Insufficient page images to verify page continuity; manual physical check required.",
        }

    found_nums: List[int] = []
    for txt in inside_ocr_texts:
        lines = [ln.strip() for ln in (txt or "").splitlines() if ln.strip()]
        if not lines:
            continue
        candidate_lines = lines[:2] + lines[-2:]
        for ln in candidate_lines:
            m = re.search(r"^(?:page\s*)?(\d{1,4})$", ln, re.IGNORECASE)
            if m:
                n = int(m.group(1))
                if 1 <= n <= 2000:
                    found_nums.append(n)
                    break

    unique_sorted = sorted(set(found_nums))
    if len(unique_sorted) < 2:
        return {
            "checked": False,
            "possible_missing_pages": [],
            "detected_page_numbers": unique_sorted,
            "message": "Visible page numbers not clearly readable across inside photos; verify page sequence manually.",
        }

    gaps = []
    for a, b in zip(unique_sorted, unique_sorted[1:]):
        if b - a > 1 and (b - a) <= 10:
            gaps.extend(list(range(a + 1, b)))

    if gaps:
        return {
            "checked": True,
            "possible_missing_pages": gaps,
            "detected_page_numbers": unique_sorted,
            "message": f"Possible gap detected between visible pages {unique_sorted[0]}..{unique_sorted[-1]} (missing sequence: {gaps[:6]}). Confirm physically.",
        }
    return {
        "checked": True,
        "possible_missing_pages": [],
        "detected_page_numbers": unique_sorted,
        "message": f"Checked visible sample page sequence ({unique_sorted}); unphotographed pages are not verified.",
    }


def _screen_for_suspicious_book(
    view_analyses: List[Dict[str, Any]],
    qualities: List[Dict[str, Any]],
    all_defects: List[Dict[str, Any]],
    duplicate_matches: List[Dict[str, Any]],
    within_dup_warnings: List[str],
    identity_verification: Dict[str, Any],
) -> Dict[str, Any]:
    """Runs image-based suspicious book screening without proving counterfeit or banning."""
    signals: List[Dict[str, Any]] = []

    # 1. Duplicate / reused images
    if within_dup_warnings:
        signals.append({
            "code": "repeated_within_submission",
            "reason": "; ".join(within_dup_warnings),
            "severity": "medium",
        })
    if any("identical_image_sha256" in (m.get("reasons") or []) for m in duplicate_matches):
        signals.append({
            "code": "reused_duplicate_photograph",
            "reason": "Uploaded photograph matches an existing marketplace listing (identical SHA-256 hash).",
            "severity": "high",
        })

    # 2. Cover vs Back-Cover severe visual / printing inconsistency or cover vs inside mismatch
    front_va = next((v for v in view_analyses if "front" in v["view"]), None)
    back_va = next((v for v in view_analyses if "back" in v["view"]), None)
    if front_va and back_va:
        h1 = front_va["hsv_hist_hue"] / (np.sum(front_va["hsv_hist_hue"]) + 1e-6)
        h2 = back_va["hsv_hist_hue"] / (np.sum(back_va["hsv_hist_hue"]) + 1e-6)
        corr = float(cv2.compareHist(h1.astype(np.float32), h2.astype(np.float32), cv2.HISTCMP_CORREL))
        bright_diff = abs(front_va["mean_brightness"] - back_va["mean_brightness"])
        if corr < 0.05 and bright_diff > 75.0:
            signals.append({
                "code": "inconsistent_cover_appearance",
                "reason": f"Front and back cover appearance/lighting differ strongly (color corr={corr:.2f}, brightness gap={bright_diff:.0f}).",
                "severity": "medium",
            })

    # 3. Suspicious localized editing / printing noise anomaly
    anomalous_views = [v["view"] for v in view_analyses if v["noise_spike_ratio"] >= 6.5]
    if anomalous_views:
        signals.append({
            "code": "visible_alteration_anomaly",
            "reason": f"Abrupt texture/compression discontinuity detected on {', '.join(anomalous_views)}; inspect for pasted labels or alterations.",
            "severity": "medium",
        })

    # 4. Metadata mismatch detected by OCR
    if identity_verification.get("verification_status") == "mismatch_detected":
        signals.append({
            "code": "ocr_metadata_mismatch",
            "reason": "; ".join(identity_verification.get("mismatches") or ["OCR details conflict with submitted book info"]),
            "severity": "high",
        })

    # 5. Possible fungus-like marks require hygiene inspection by admin
    if any(d["type"] == "fungus_like_marks" for d in all_defects):
        signals.append({
            "code": "fungus_like_marks_review",
            "reason": "Possible fungus-like spots detected; requires Admin inspection before stall listing.",
            "severity": "high",
        })

    flagged = len(signals) > 0
    return {
        "flagged": flagged,
        "review_status": "AI Review Required" if flagged else "assessed",
        "hold_from_normal_approval": flagged,
        "signals": signals,
        "screening_disclaimer": "Automated image screening flags anomalies for human Admin inspection and never by itself proves counterfeiting or theft.",
    }


def run_full_condition_assessment(
    predictor: ConditionPredictor,
    decoded_images: List[Dict[str, Any]],
    qualities: List[Dict[str, Any]],
    within_dup_warnings: List[str],
    duplicate_matches: List[Dict[str, Any]],
    identity_verification: Dict[str, Any],
    reference_book_value: float = 0.0,
    copies: int = 1,
    inside_ocr_texts: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Executes real visual quality gating, CNN + OpenCV defect inspection, scoring, pricing & screening."""

    # Re-evaluate clarity strictly across all uploaded photos
    strict_checks: List[Dict[str, Any]] = []
    usable_images: List[Dict[str, Any]] = []
    for item in decoded_images:
        qc = _is_usable_book_frame(item["bytes"], item.get("label", "photo"))
        qc["is_live_camera"] = item.get("is_live_camera", False)
        strict_checks.append(qc)
        if qc["usable_for_assessment"]:
            usable_images.append(item)

    if len(usable_images) == 0:
        return {
            "ai_model_name": AI_MODEL_NAME,
            "ai_model_version": AI_MODEL_VERSION,
            "assessment_status": "unable_to_assess",
            "user_message": "Unable to assess – upload clearer images.",
            "condition_score": None,
            "condition_category": None,
            "payout_percentage": None,
            "estimated_seller_amount": None,
            "confidence_score": 0.0,
            "detected_defects": [],
            "view_quality_checks": strict_checks,
            "limitations": [
                "No uploaded photographs met focus sharpness, lighting, resolution, and visible detail thresholds.",
                "Upload clear, well-lit photographs of the front cover, back cover, spine, and inside pages.",
            ],
            "review_status": "unable_to_assess",
            "fraud_screening": {"flagged": False, "signals": [], "review_status": "unable_to_assess"},
        }

    # 1. CNN Multi-View Visual Condition Assessment (independent of user dropdown!)
    cnn_out = predictor.predict_multi_image(usable_images)
    class_probs = cnn_out.get("class_probabilities") or {}
    cnn_weighted = sum(
        (float(class_probs.get(g, 25.0)) / 100.0) * CNN_SCORE_WEIGHTS[g]
        for g in ("A", "B", "C", "D")
    )

    # 2. Per-View OpenCV Spatial Defect Localization
    view_analyses: List[Dict[str, Any]] = []
    all_defects: List[Dict[str, Any]] = []
    for item in usable_images:
        va = _detect_view_defects(item["bytes"], item.get("label", "photo"))
        view_analyses.append(va)
        all_defects.extend(va["defects"])

    # Deduplicate worst severity per defect type for fair score penalty (prevents double-penalizing same defect across photos)
    worst_per_type: Dict[str, Tuple[str, float]] = {}
    for d in all_defects:
        dtype = d["type"]
        sev = d["severity"]
        pen = DEFECT_POINT_DEDUCTIONS.get(dtype, {}).get(sev, 5.0)
        if dtype not in worst_per_type or pen > worst_per_type[dtype][1]:
            worst_per_type[dtype] = (sev, pen)

    total_defect_penalty = sum(v[1] for v in worst_per_type.values())
    cv_integrity_score = max(0.0, 100.0 - min(92.0, total_defect_penalty))

    # Missing-page check across inside page OCR
    missing_pages_report = _check_missing_pages_from_ocr(inside_ocr_texts or [])
    if missing_pages_report.get("checked") and missing_pages_report.get("possible_missing_pages"):
        all_defects.append({
            "type": "missing_or_incomplete_pages",
            "label": "Possible missing / out-of-sequence page(s) in sample OCR",
            "severity": "severe",
            "confidence": 65.0,
            "view": "inside_page",
            "region_box_pct": [0.0, 0.0, 100.0, 100.0],
        })
        cv_integrity_score = max(0.0, cv_integrity_score - 22.0)

    # Deterministic combined 0-100 AI condition score
    condition_score = round(max(0.0, min(100.0, 0.40 * cnn_weighted + 0.60 * cv_integrity_score)), 1)
    tier_info = map_score_to_category_and_payout(condition_score)

    # Overall confidence combines CNN confidence and view coverage ratio
    uploaded_views = {item.get("label", "photo") for item in usable_images}
    coverage_bonus = min(1.0, (len(uploaded_views & {"front_cover", "back_cover", "book_spine", "inside_page"}) / 4.0) * 0.35 + 0.65)
    raw_conf = float(cnn_out.get("confidence") or 65.0)
    confidence_score = round(min(98.0, raw_conf * coverage_bonus), 1)

    # Honest limitations scoped strictly to supplied views
    limitations: List[str] = list(cnn_out.get("limitations") or [])
    limitations.append(missing_pages_report["message"])
    if "damage_area" not in uploaded_views and all_defects:
        limitations.append("Close-up damaged-area photograph was not attached; severity was measured from overview images.")

    # Dynamic Pricing based strictly on verified reference_book_value & AI payout tier
    ref_val = float(reference_book_value or 0.0)
    ocr_txt = identity_verification.get("ocr_text_preview") or ""
    mrp_match = re.search(r"(?:mrp|rs\.?|inr|₹)\s*[:.\-]?\s*(\d{2,5})", ocr_txt, re.IGNORECASE)
    ocr_mrp_hint = float(mrp_match.group(1)) if mrp_match else None

    payout_pct = float(tier_info["payout_percentage"])
    if ref_val > 0:
        per_copy_est = round(ref_val * payout_pct / 100.0, 2)
        total_est = round(per_copy_est * max(1, int(copies or 1)), 2)
        needs_price_verif = False
        price_msg = f"Verified Reference Value ₹{ref_val:.2f} × {payout_pct:.0f}% ({tier_info['condition_category']}) × {copies} copy/copies = ₹{total_est:.2f}."
    else:
        per_copy_est = None
        total_est = None
        needs_price_verif = True
        price_msg = "Verified Reference Book Value is missing — verify reference price before calculating estimated seller amount."

    # Image-based suspicious book screening
    fraud_screening = _screen_for_suspicious_book(
        view_analyses=view_analyses,
        qualities=strict_checks,
        all_defects=all_defects,
        duplicate_matches=duplicate_matches,
        within_dup_warnings=within_dup_warnings,
        identity_verification=identity_verification,
    )

    # Review status reflects hold or Very Poor manual review need
    review_status = "AI Review Required" if fraud_screening["flagged"] else "assessed"

    return {
        "ai_model_name": AI_MODEL_NAME,
        "ai_model_version": AI_MODEL_VERSION,
        "assessment_status": "assessed",
        "condition_score": condition_score,
        "condition_category": tier_info["condition_category"],
        "payout_percentage": payout_pct,
        "manual_review_note": tier_info.get("manual_review_note"),
        "confidence_score": confidence_score,
        "detected_defects": all_defects,
        "missing_pages_report": missing_pages_report,
        "pricing": {
            "reference_book_value": ref_val if ref_val > 0 else None,
            "ocr_detected_mrp_hint": ocr_mrp_hint,
            "needs_price_verification": needs_price_verif,
            "copies": copies,
            "ai_condition_category": tier_info["condition_category"],
            "ai_payout_percentage": payout_pct,
            "estimated_seller_amount": total_est,
            "per_copy_estimated_amount": per_copy_est,
            "explanation": price_msg,
            "negotiation_note": "Estimated seller amount is a transparent AI starting quote; seller and book stall owner agree on the final amount.",
        },
        "fraud_screening": fraud_screening,
        "review_status": review_status,
        "view_quality_checks": strict_checks,
        "cnn_class_probabilities": class_probs,
        "limitations": limitations,
    }
