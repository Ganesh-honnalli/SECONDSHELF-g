"""SECOND SHELF - Multi-Image Quality Checks, Perceptual Hashing & Duplicate Detection."""

from __future__ import annotations

import hashlib
import io
from typing import Any, Dict, List, Optional, Tuple

import cv2
import imagehash
import numpy as np
from PIL import Image


def decode_image(image_bytes: bytes) -> Tuple[Image.Image, np.ndarray]:
    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    np_img = np.array(pil_img)
    return pil_img, np_img


def compute_hashes(pil_img: Image.Image, image_bytes: bytes) -> Dict[str, str]:
    sha = hashlib.sha256(image_bytes).hexdigest()
    ph = str(imagehash.phash(pil_img))
    dh = str(imagehash.dhash(pil_img))
    return {"sha256": sha, "phash": ph, "dhash": dh}


def phash_distance(hash_a: Optional[str], hash_b: Optional[str]) -> Optional[int]:
    if not hash_a or not hash_b:
        return None
    try:
        return int(imagehash.hex_to_hash(hash_a) - imagehash.hex_to_hash(hash_b))
    except Exception:
        return None


def check_image_quality(image_bytes: bytes, label: str = "photo") -> Dict[str, Any]:
    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    rgb = np.array(pil_img)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    h, w = gray.shape

    blur_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(np.mean(gray))
    contrast = float(np.std(gray))
    edges = cv2.Canny(gray, 50, 150)
    edge_density = float(np.count_nonzero(edges)) / max(1, edges.size)

    warnings: List[str] = []
    status = "passed"

    if w < 200 or h < 200:
        warnings.append(f"{label}: Resolution too low ({w}x{h}); upload a clearer complete view")
        status = "rejected"
    if blur_var < 60.0:
        warnings.append(f"{label}: Image appears blurry (Laplacian variance={blur_var:.1f} < 60)")
        if status == "passed":
            status = "warning"
    if brightness < 45.0:
        warnings.append(f"{label}: Insufficient lighting / too dark (brightness={brightness:.1f})")
        if status == "passed":
            status = "warning"
    elif brightness > 235.0:
        warnings.append(f"{label}: Overexposed glare (brightness={brightness:.1f})")
        if status == "passed":
            status = "warning"
    if contrast < 16.0 or edge_density < 0.008:
        warnings.append(f"{label}: Incomplete or blank frame detected (low contrast/edges)")
        status = "rejected"

    hashes = compute_hashes(pil_img, image_bytes)
    return {
        "label": label,
        "width": w,
        "height": h,
        "blur_score": round(blur_var, 2),
        "brightness_score": round(brightness, 2),
        "contrast_score": round(contrast, 2),
        "edge_density": round(edge_density, 4),
        "quality_status": status,
        "warnings": warnings,
        **hashes,
    }


def detect_within_submission_duplicates(qualities: List[Dict[str, Any]]) -> List[str]:
    warnings: List[str] = []
    for i in range(len(qualities)):
        for j in range(i + 1, len(qualities)):
            a, b = qualities[i], qualities[j]
            if a.get("sha256") == b.get("sha256"):
                warnings.append(f"Repeated exact image uploaded for '{a['label']}' and '{b['label']}'")
            else:
                dist = phash_distance(a.get("phash"), b.get("phash"))
                if dist is not None and dist <= 4:
                    warnings.append(f"Near-identical photos uploaded for '{a['label']}' and '{b['label']}' (pHash dist={dist})")
    return warnings
