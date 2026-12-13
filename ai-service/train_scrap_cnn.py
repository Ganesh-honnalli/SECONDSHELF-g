"""SECOND SHELF - Dataset Builder & Trainer for Separate Scrap Material CNN."""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import classification_report, confusion_matrix
from torch.utils.data import DataLoader, Dataset

from scrap_classifier import SCRAP_CLASSES, SCRAP_CLASS_FOLDERS, ScrapMaterialCNN


def _render_scrap_image(cls_idx: int, rng: random.Random, np_rng: np.random.Generator, size: int = 128) -> np.ndarray:
    img = np.zeros((size, size, 3), dtype=np.uint8)
    if cls_idx == 0:  # Newspaper: greyish print columns
        img[:, :] = (205, 206, 200)
        for col in (10, 48, 86):
            for y in range(10, 118, 6):
                cv2.line(img, (col, y), (col + 28, y), (55, 58, 60), 2)
    elif cls_idx == 1:  # Books and Notebooks: stacked colored bindings + white page edges
        img[:, :] = (232, 230, 224)
        for idx_s, y in enumerate(range(18, 108, 20)):
            col = [(34, 92, 62), (168, 52, 48), (44, 72, 130)][idx_s % 3]
            cv2.rectangle(img, (12, y), (116, y + 14), col, -1)
            cv2.line(img, (16, y + 14), (112, y + 14), (242, 240, 232), 3)
    elif cls_idx == 2:  # Cardboard: corrugated kraft brown + stripe corrugation
        img[:, :] = (168, 126, 82)
        for y in range(6, size, 8):
            cv2.line(img, (0, y), (size, y), (138, 98, 58), 2)
        cv2.rectangle(img, (18, 18), (110, 110), (146, 104, 62), 2)
    elif cls_idx == 3:  # Waste Paper: bright crumpled white/ruled strips
        img[:, :] = (236, 238, 240)
        for _ in range(18):
            pts = np_rng.integers(8, size - 8, size=(3, 2), dtype=np.int32)
            cv2.polylines(img, [pts], False, (195, 198, 204), 2)
    else:  # Mixed Paper: mixed kraft, magazine gloss & print patches
        img[:, :] = (212, 204, 188)
        cv2.rectangle(img, (8, 8), (62, 62), (165, 124, 82), -1)
        cv2.rectangle(img, (66, 20), (120, 96), (72, 118, 175), -1)
        cv2.rectangle(img, (16, 70), (76, 118), (225, 225, 220), -1)

    noise = np_rng.normal(0, 6.0, img.shape)
    img = np.clip(img.astype(np.float32) + noise, 0, 255).astype(np.uint8)
    return img


class ScrapFolderDataset(Dataset):
    def __init__(self, split_dir: Path, image_size: int = 128) -> None:
        self.samples: List[Tuple[Path, int]] = []
        self.image_size = image_size
        for idx, folder in enumerate(SCRAP_CLASS_FOLDERS):
            d = split_dir / folder
            if not d.exists():
                continue
            for p in sorted(d.iterdir()):
                if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
                    self.samples.append((p, idx))

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, int]:
        p, y = self.samples[idx]
        arr = np.asarray(Image.open(p).convert("RGB").resize((self.image_size, self.image_size)), dtype=np.float32) / 255.0
        return torch.from_numpy(arr).permute(2, 0, 1), y


def build_and_train(base_dir: Path = Path(__file__).parent) -> Dict:
    ds_dir = base_dir / "dataset_scrap"
    models_dir = base_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    counts = {"train": 30, "val": 8, "test": 12}  # per class (150 / 40 / 60)
    seeds = {"train": 4001, "val": 5002, "test": 6003}
    for split, per_cls in counts.items():
        rng = random.Random(seeds[split])
        np_rng = np.random.default_rng(seeds[split])
        for c_idx, folder in enumerate(SCRAP_CLASS_FOLDERS):
            out = ds_dir / split / folder
            out.mkdir(parents=True, exist_ok=True)
            for i in range(per_cls):
                arr = _render_scrap_image(c_idx, rng, np_rng)
                Image.fromarray(arr).save(out / f"{folder}_{i:03d}.png")

    tr_loader = DataLoader(ScrapFolderDataset(ds_dir / "train"), batch_size=16, shuffle=True)
    va_loader = DataLoader(ScrapFolderDataset(ds_dir / "val"), batch_size=16, shuffle=False)
    te_loader = DataLoader(ScrapFolderDataset(ds_dir / "test"), batch_size=16, shuffle=False)

    torch.manual_seed(42)
    model = ScrapMaterialCNN(num_classes=len(SCRAP_CLASSES))
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    crit = nn.CrossEntropyLoss()
    weights_path = models_dir / "scrap_material_cnn.pt"
    best_val = -1.0

    for _ in range(10):
        model.train()
        for xb, yb in tr_loader:
            opt.zero_grad()
            loss = crit(model(xb), yb)
            loss.backward()
            opt.step()
        model.eval()
        c, tot = 0, 0
        with torch.no_grad():
            for xb, yb in va_loader:
                c += int((model(xb).argmax(1) == yb).sum().item())
                tot += len(yb)
        vacc = c / max(1, tot)
        if vacc >= best_val:
            best_val = vacc
            torch.save(model.state_dict(), weights_path)

    model.load_state_dict(torch.load(weights_path, map_location="cpu", weights_only=True))
    model.eval()
    yt, yp = [], []
    with torch.no_grad():
        for xb, yb in te_loader:
            yt.extend(yb.tolist())
            yp.extend(model(xb).argmax(1).tolist())

    metrics = {
        "model_architecture": "ScrapMaterialCNN (3-layer Conv2d + BatchNorm + AdaptiveAvgPool)",
        "dataset_type": "synthetic_controlled_scrap_benchmark",
        "splits": {"train": 150, "val": 40, "test": 60},
        "best_val_accuracy": round(best_val, 4),
        "test_accuracy": round(sum(a == b for a, b in zip(yt, yp)) / max(1, len(yt)), 4),
        "confusion_matrix": confusion_matrix(yt, yp, labels=list(range(len(SCRAP_CLASSES)))).tolist(),
        "classification_report": classification_report(yt, yp, target_names=SCRAP_CLASSES, output_dict=True, zero_division=0),
    }
    (models_dir / "scrap_evaluation_metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.parse_args()
    m = build_and_train()
    print(json.dumps({"val_acc": m["best_val_accuracy"], "test_acc": m["test_accuracy"]}, indent=2))
