"""SECOND SHELF - Labelled Book Condition Image Dataset Builder.

Builds separate train, validation, and test datasets for 4 condition classes:
  A_Very_Good (mapped to 'Like New')
  B_Good      (mapped to 'Good')
  C_Average   (mapped to 'Used')
  D_Damaged   (mapped to 'Old or Damaged')

Supports ingesting real user photographs placed under a custom source folder,
or generating an explicit synthetic benchmark dataset with non-overlapping seeds
and visual degradation patterns across train / val / test splits.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import shutil
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np


CLASSES = ["A_Very_Good", "B_Good", "C_Average", "D_Damaged"]

SPLIT_COUNTS = {
    "train": 160,  # 40 per class -> 160 train images
    "val": 40,     # 10 per class -> 40 val images
    "test": 60,    # 15 per class -> 60 held-out test images
}


def _render_synthetic_book_image(
    cls_name: str,
    rng: random.Random,
    np_rng: np.random.Generator,
    size: Tuple[int, int] = (128, 128),
) -> np.ndarray:
    h, w = size
    # Warm/paper or cover background palette per instance
    bg_choices = [
        (242, 238, 226),  # off-white page / light cover
        (36, 78, 56),     # dark forest cover
        (45, 82, 128),    # navy textbook cover
        (215, 224, 210),  # light sage textbook
        (185, 68, 52),    # burgundy academic cover
    ]
    base_rgb = bg_choices[rng.randrange(len(bg_choices))]
    img = np.zeros((h, w, 3), dtype=np.uint8)
    img[:, :] = base_rgb

    # Subtle paper texture noise
    noise = np_rng.normal(0, 4.0, (h, w, 3))
    img = np.clip(img.astype(np.float32) + noise, 0, 255).astype(np.uint8)

    # Draw book boundary & printed title/text lines
    margin = rng.randint(6, 12)
    cv2.rectangle(img, (margin, margin), (w - margin, h - margin), (25, 25, 25), 1)
    text_color = (245, 245, 240) if sum(base_rgb) < 360 else (35, 42, 52)
    for y in range(margin + 14, margin + 44, 10):
        x2 = rng.randint(w // 2, w - margin - 12)
        cv2.line(img, (margin + 10, y), (x2, y), text_color, rng.randint(2, 3))
    for y in range(margin + 56, h - margin - 14, 9):
        if rng.random() > 0.25:
            cv2.line(img, (margin + 12, y), (w - margin - 14, y), text_color, 1)

    if cls_name == "A_Very_Good":
        # Clean binding, crisp edges, minimal subtle shelf lighting gradient
        pass

    elif cls_name == "B_Good":
        # Minor corner crease + faint pencil/edge scuffing
        corner = margin
        pts = np.array([[w - corner, corner], [w - corner - 14, corner], [w - corner, corner + 14]], np.int32)
        cv2.fillPoly(img, [pts], (210, 200, 175))
        for _ in range(rng.randint(2, 4)):
            x1, y1 = rng.randint(margin, w - margin), rng.randint(margin, h - margin)
            cv2.line(img, (x1, y1), (min(w - 1, x1 + rng.randint(6, 18)), y1), (130, 130, 125), 1)

    elif cls_name == "C_Average":
        # Highlighted yellow/pink strips, heavier edge/spine wear, folded corner, age yellowing
        yellow_tint = np.full_like(img, (225, 208, 165), dtype=np.float32)
        img = np.clip(img.astype(np.float32) * 0.78 + yellow_tint * 0.22, 0, 255).astype(np.uint8)
        for _ in range(rng.randint(4, 7)):
            hx = rng.randint(margin + 8, w - 45)
            hy = rng.randint(margin + 45, h - margin - 12)
            hl_col = (255, 240, 70) if rng.random() > 0.35 else (255, 165, 210)
            cv2.rectangle(img, (hx, hy), (hx + rng.randint(20, 42), hy + 5), hl_col, -1)
        # Spine scuffing strip on left
        cv2.rectangle(img, (margin, margin), (margin + 6, h - margin), (160, 145, 120), -1)

    elif cls_name == "D_Damaged":
        # Severe water stains, dark blotches, torn jagged corner/patch, heavy scribble marks
        for _ in range(rng.randint(3, 6)):
            cx, cy = rng.randint(20, w - 20), rng.randint(20, h - 20)
            rad = rng.randint(12, 26)
            overlay = img.copy()
            cv2.circle(overlay, (cx, cy), rad, (122, 92, 58), -1)
            img = cv2.addWeighted(overlay, 0.55, img, 0.45, 0)
        # Jagged tear cutout (exposed backing board)
        tear_pts = np.array([
            [w - 28, h - 2],
            [w - 2, h - 2],
            [w - 2, h - 34],
            [w - 14, h - 22],
            [w - 22, h - 10],
        ], np.int32)
        cv2.fillPoly(img, [tear_pts], (92, 74, 52))
        # Dark pen scribbles / spine split line
        cv2.line(img, (margin + 2, margin), (margin + 7, h - margin), (45, 25, 18), 3)
        for _ in range(rng.randint(5, 9)):
            x1, y1 = rng.randint(15, w - 15), rng.randint(15, h - 15)
            x2, y2 = rng.randint(15, w - 15), rng.randint(15, h - 15)
            cv2.line(img, (x1, y1), (x2, y2), (30, 35, 140), 2)

    # Mild brightness/contrast jitter independent per split
    alpha = rng.uniform(0.90, 1.10)
    beta = rng.uniform(-10, 10)
    img = np.clip(img.astype(np.float32) * alpha + beta, 0, 255).astype(np.uint8)
    return img


def build_dataset(output_dir: Path, real_source_dir: Path | None = None) -> Dict[str, Dict[str, int]]:
    output_dir.mkdir(parents=True, exist_ok=True)
    summary: Dict[str, Dict[str, int]] = {}

    if real_source_dir and real_source_dir.exists():
        # Split real labelled images deterministically (70% train / 15% val / 15% test)
        rng = random.Random(2026)
        for split in ("train", "val", "test"):
            summary[split] = {c: 0 for c in CLASSES}
            for c in CLASSES:
                (output_dir / split / c).mkdir(parents=True, exist_ok=True)
        for cls_name in CLASSES:
            cls_dir = real_source_dir / cls_name
            if not cls_dir.exists():
                continue
            files = sorted([p for p in cls_dir.iterdir() if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}])
            rng.shuffle(files)
            n = len(files)
            n_train = max(1, int(n * 0.70))
            n_val = max(1, int(n * 0.15)) if n >= 3 else 0
            splits = {
                "train": files[:n_train],
                "val": files[n_train : n_train + n_val],
                "test": files[n_train + n_val :],
            }
            for split, items in splits.items():
                for src in items:
                    shutil.copy2(src, output_dir / split / cls_name / src.name)
                    summary[split][cls_name] += 1
        manifest = {"dataset_type": "real_labelled_photos", "splits": summary}
    else:
        split_seeds = {"train": 1001, "val": 2002, "test": 3003}
        for split, total in SPLIT_COUNTS.items():
            summary[split] = {}
            per_cls = total // len(CLASSES)
            rng = random.Random(split_seeds[split])
            np_rng = np.random.default_rng(split_seeds[split])
            for cls_name in CLASSES:
                cls_dir = output_dir / split / cls_name
                cls_dir.mkdir(parents=True, exist_ok=True)
                for idx in range(per_cls):
                    rgb = _render_synthetic_book_image(cls_name, rng, np_rng)
                    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
                    cv2.imwrite(str(cls_dir / f"{cls_name.lower()}_{split}_{idx:03d}.png"), bgr)
                summary[split][cls_name] = per_cls
        manifest = {
            "dataset_type": "synthetic_controlled_benchmark",
            "note": "Generated with disjoint split seeds for train/val/test pipeline verification; drop real labelled photos into dataset_raw/<class> and run with --real-source-dir to retrain on real photographs.",
            "splits": summary,
        }

    with open(output_dir / "manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).parent / "dataset")
    parser.add_argument("--real-source-dir", type=Path, default=None)
    args = parser.parse_args()
    res = build_dataset(args.output_dir, args.real_source_dir)
    print(json.dumps(res, indent=2))
