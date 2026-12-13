"""SECOND SHELF - Separate Raddi / Paper Scrap Material Classification CNN.

Strictly classifies uploaded scrap photos into:
  1. Newspaper
  2. Books and Notebooks
  3. Cardboard
  4. Waste Paper
  5. Mixed Paper

IMPORTANT: Never predicts weight and never uses textbook condition pricing.
"""

from __future__ import annotations

import io
from pathlib import Path
from typing import Any, Dict

import numpy as np
import torch
import torch.nn as nn
from PIL import Image


SCRAP_CLASSES = [
    "Newspaper",
    "Books and Notebooks",
    "Cardboard",
    "Waste Paper",
    "Mixed Paper",
]

SCRAP_CLASS_FOLDERS = [
    "0_Newspaper",
    "1_Books_Notebooks",
    "2_Cardboard",
    "3_Waste_Paper",
    "4_Mixed_Paper",
]


class ScrapMaterialCNN(nn.Module):
    def __init__(self, num_classes: int = 5) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 16, kernel_size=3, padding=1),
            nn.BatchNorm2d(16),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),
            nn.Conv2d(16, 32, kernel_size=3, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2),
            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.AdaptiveAvgPool2d((1, 1)),
        )
        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Linear(64, 32),
            nn.ReLU(inplace=True),
            nn.Linear(32, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.classifier(self.features(x))


class ScrapMaterialPredictor:
    def __init__(self, weights_path: Path) -> None:
        self.weights_path = weights_path
        self.model: ScrapMaterialCNN | None = None
        self.model_loaded = False
        if weights_path.exists():
            m = ScrapMaterialCNN(num_classes=len(SCRAP_CLASSES))
            m.load_state_dict(torch.load(weights_path, map_location="cpu", weights_only=True))
            m.eval()
            self.model = m
            self.model_loaded = True

    def classify(self, image_bytes: bytes) -> Dict[str, Any]:
        if not self.model_loaded or self.model is None:
            return {
                "model_available": False,
                "predicted_category": None,
                "confidence": 0.0,
                "message": "Scrap classifier weights not found. Run train_scrap_cnn.py first.",
            }
        pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((128, 128))
        arr = np.asarray(pil_img, dtype=np.float32) / 255.0
        tensor = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0)
        with torch.no_grad():
            probs = torch.softmax(self.model(tensor), dim=1).squeeze(0).numpy()
        best_idx = int(np.argmax(probs))
        candidates = sorted(
            [
                {"category": SCRAP_CLASSES[i], "confidence": round(float(probs[i]) * 100.0, 2)}
                for i in range(len(SCRAP_CLASSES))
            ],
            key=lambda x: x["confidence"],
            reverse=True,
        )
        return {
            "model_available": True,
            "model_name": "SecondShelf-ScrapMaterialCNN-v1",
            "predicted_category": SCRAP_CLASSES[best_idx],
            "confidence": round(float(probs[best_idx]) * 100.0, 2),
            "candidates": candidates,
            "weight_warning": "AI classifies visible material only; calibrated scale weighing (>= 10 kg) is required upon pickup.",
        }
