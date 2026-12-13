"""SECOND SHELF - PyTorch CNN for Used-Book Condition Classification & Visual Defect Cues."""

from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np
import torch
import torch.nn as nn
from PIL import Image


CONDITION_CLASSES = [
    {"grade": "A", "label": "A - Very Good", "marketplace_condition": "Like New"},
    {"grade": "B", "label": "B - Good", "marketplace_condition": "Good"},
    {"grade": "C", "label": "C - Average", "marketplace_condition": "Used"},
    {"grade": "D", "label": "D - Damaged", "marketplace_condition": "Old or Damaged"},
]

CLASS_FOLDERS = ["A_Very_Good", "B_Good", "C_Average", "D_Damaged"]


class BookConditionCNN(nn.Module):
    def __init__(self, num_classes: int = 4) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 24, kernel_size=3, padding=1),
            nn.BatchNorm2d(24),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),  # 64x64

            nn.Conv2d(24, 48, kernel_size=3, padding=1),
            nn.BatchNorm2d(48),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),  # 32x32

            nn.Conv2d(48, 96, kernel_size=3, padding=1),
            nn.BatchNorm2d(96),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),  # 16x16

            nn.Conv2d(96, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.AdaptiveAvgPool2d((1, 1)),
        )
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Dropout(0.20),
            nn.Linear(128, 64),
            nn.ReLU(inplace=True),
            nn.Linear(64, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.classifier(self.features(x))


def preprocess_image_tensor(image_bytes: bytes, image_size: int = 128) -> torch.Tensor:
    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((image_size, image_size))
    arr = np.asarray(pil_img, dtype=np.float32) / 255.0
    tensor = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0)
    return tensor


def extract_visual_issue_cues(image_bytes: bytes) -> List[str]:
    """Extracts interpretable visual cues observed strictly in the uploaded frame."""
    pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((128, 128))
    rgb = np.asarray(pil_img, dtype=np.uint8)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    issues: List[str] = []

    # Yellow/pink highlighter saturation spikes
    high_sat_yellow_pink = np.mean(
        ((hsv[:, :, 1] > 110) & ((hsv[:, :, 0] >= 18) & (hsv[:, :, 0] <= 38) | (hsv[:, :, 0] >= 140)))
    )
    if high_sat_yellow_pink > 0.03:
        issues.append("Visible highlighting or colored markings on visible surface")

    # Brown/dark blotches (possible water stain or heavy dirt)
    brown_mask = (hsv[:, :, 0] >= 8) & (hsv[:, :, 0] <= 24) & (hsv[:, :, 1] > 60) & (hsv[:, :, 2] < 165)
    if np.mean(brown_mask) > 0.05:
        issues.append("Possible water stain, foxing, or discoloration on visible area")

    # High edge wear near borders/spine
    border = np.concatenate([
        gray[:10, :].ravel(), gray[-10:, :].ravel(),
        gray[:, :10].ravel(), gray[:, -10:].ravel(),
    ])
    if float(np.std(border)) > 48.0:
        issues.append("Visible edge/corner or spine wear")

    # High dark ink density / scribbles
    edges = cv2.Canny(gray, 90, 200)
    if float(np.mean(edges > 0)) > 0.14:
        issues.append("Heavy surface creases, scribbles, or torn-edge contrast")

    if not issues:
        issues.append("No severe surface wear detected in visible area")
    return issues


class ConditionPredictor:
    def __init__(self, weights_path: Path, metrics_path: Path | None = None) -> None:
        self.weights_path = weights_path
        self.metrics_path = metrics_path
        self.model: BookConditionCNN | None = None
        self.model_loaded = False
        self.load()

    def load(self) -> None:
        if self.weights_path.exists():
            model = BookConditionCNN(num_classes=len(CONDITION_CLASSES))
            state_dict = torch.load(self.weights_path, map_location="cpu", weights_only=True)
            model.load_state_dict(state_dict)
            model.eval()
            self.model = model
            self.model_loaded = True

    def predict_multi_image(self, images: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Aggregates CNN logits across multiple submitted views (front, back, spine, inside)."""
        if not self.model_loaded or self.model is None:
            return {
                "model_available": False,
                "error": "Trained CNN model weights not found. Run train_cnn.py first.",
                "manual_review_required": True,
            }

        probs_list: List[np.ndarray] = []
        per_image: List[Dict[str, Any]] = []
        all_issues: List[str] = []

        with torch.no_grad():
            for item in images:
                label = item.get("label", "photo")
                img_bytes = item["bytes"]
                tensor = preprocess_image_tensor(img_bytes)
                logits = self.model(tensor)
                probs = torch.softmax(logits, dim=1).squeeze(0).numpy()
                probs_list.append(probs)
                pred_idx = int(np.argmax(probs))
                cues = extract_visual_issue_cues(img_bytes)
                for c in cues:
                    if c not in all_issues:
                        all_issues.append(c)
                per_image.append({
                    "view": label,
                    "predicted_grade": CONDITION_CLASSES[pred_idx]["grade"],
                    "confidence": round(float(probs[pred_idx]) * 100.0, 2),
                    "visual_issues": cues,
                })

        avg_probs = np.mean(np.stack(probs_list, axis=0), axis=0)
        best_idx = int(np.argmax(avg_probs))
        best = CONDITION_CLASSES[best_idx]

        # Honest limitation notice strictly scoped to photographed views
        uploaded_views = {item.get("label", "photo") for item in images}
        limitations = [
            "AI condition assessment applies only to the photographed surfaces (" + ", ".join(sorted(uploaded_views)) + ").",
            "Missing pages or hidden internal damage not visible in uploaded photos cannot be detected by CV.",
        ]
        if "inside_page" not in uploaded_views:
            limitations.append("No inside page photograph was supplied; internal writing/tearing cannot be evaluated.")
        if "book_spine" not in uploaded_views:
            limitations.append("No spine photograph was supplied; binding integrity cannot be evaluated.")

        return {
            "model_available": True,
            "predicted_grade": best["grade"],
            "predicted_label": best["label"],
            "marketplace_condition": best["marketplace_condition"],
            "confidence": round(float(avg_probs[best_idx]) * 100.0, 2),
            "class_probabilities": {
                CONDITION_CLASSES[i]["grade"]: round(float(avg_probs[i]) * 100.0, 2)
                for i in range(len(CONDITION_CLASSES))
            },
            "detected_issues": all_issues,
            "per_image": per_image,
            "limitations": limitations,
            "human_override_allowed": True,
        }
