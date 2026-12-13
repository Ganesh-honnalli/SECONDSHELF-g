"""SECOND SHELF - Train & Evaluate BookConditionCNN on Train / Val / Test Splits."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Dict, List, Tuple

import torch
import torch.nn as nn
from PIL import Image
from sklearn.metrics import classification_report, confusion_matrix
from torch.utils.data import DataLoader, Dataset
import numpy as np

from condition_cnn import BookConditionCNN, CLASS_FOLDERS, CONDITION_CLASSES
from dataset_builder import build_dataset


class BookConditionFolderDataset(Dataset):
    def __init__(self, split_dir: Path, image_size: int = 128) -> None:
        self.samples: List[Tuple[Path, int]] = []
        self.image_size = image_size
        for idx, cls_folder in enumerate(CLASS_FOLDERS):
            cdir = split_dir / cls_folder
            if not cdir.exists():
                continue
            for p in sorted(cdir.iterdir()):
                if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}:
                    self.samples.append((p, idx))

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, index: int) -> Tuple[torch.Tensor, int]:
        path, label = self.samples[index]
        img = Image.open(path).convert("RGB").resize((self.image_size, self.image_size))
        arr = np.asarray(img, dtype=np.float32) / 255.0
        return torch.from_numpy(arr).permute(2, 0, 1), label


def train_and_evaluate(
    base_dir: Path = Path(__file__).parent,
    epochs: int = 12,
    batch_size: int = 16,
    lr: float = 1e-3,
) -> Dict:
    dataset_dir = base_dir / "dataset"
    models_dir = base_dir / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    if not (dataset_dir / "train").exists():
        build_dataset(dataset_dir)

    train_ds = BookConditionFolderDataset(dataset_dir / "train")
    val_ds = BookConditionFolderDataset(dataset_dir / "val")
    test_ds = BookConditionFolderDataset(dataset_dir / "test")

    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False)
    test_loader = DataLoader(test_ds, batch_size=batch_size, shuffle=False)

    torch.manual_seed(42)
    model = BookConditionCNN(num_classes=len(CLASS_FOLDERS))
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)

    best_val_acc = -1.0
    best_weights_path = models_dir / "book_condition_cnn.pt"
    history = []
    t0 = time.perf_counter()

    for epoch in range(1, epochs + 1):
        model.train()
        train_loss, train_correct, train_total = 0.0, 0, 0
        for x, y in train_loader:
            optimizer.zero_grad()
            out = model(x)
            loss = criterion(out, y)
            loss.backward()
            optimizer.step()
            train_loss += loss.item() * x.size(0)
            train_correct += (out.argmax(dim=1) == y).sum().item()
            train_total += x.size(0)

        model.eval()
        val_correct, val_total = 0, 0
        with torch.no_grad():
            for x, y in val_loader:
                out = model(x)
                val_correct += (out.argmax(dim=1) == y).sum().item()
                val_total += x.size(0)

        train_acc = train_correct / max(1, train_total)
        val_acc = val_correct / max(1, val_total)
        history.append({
            "epoch": epoch,
            "train_loss": round(train_loss / max(1, train_total), 4),
            "train_accuracy": round(train_acc, 4),
            "val_accuracy": round(val_acc, 4),
        })
        if val_acc >= best_val_acc:
            best_val_acc = val_acc
            torch.save(model.state_dict(), best_weights_path)

    # Load best checkpoint and evaluate strictly on held-out TEST set
    model.load_state_dict(torch.load(best_weights_path, map_location="cpu", weights_only=True))
    model.eval()
    y_true, y_pred = [], []
    with torch.no_grad():
        for x, y in test_loader:
            preds = model(x).argmax(dim=1)
            y_true.extend(y.tolist())
            y_pred.extend(preds.tolist())

    cm = confusion_matrix(y_true, y_pred, labels=list(range(len(CLASS_FOLDERS))))
    report = classification_report(
        y_true,
        y_pred,
        labels=list(range(len(CLASS_FOLDERS))),
        target_names=[c["grade"] for c in CONDITION_CLASSES],
        output_dict=True,
        zero_division=0,
    )
    elapsed_s = round(time.perf_counter() - t0, 2)

    manifest = {}
    manifest_file = dataset_dir / "manifest.json"
    if manifest_file.exists():
        manifest = json.loads(manifest_file.read_text(encoding="utf-8"))

    metrics = {
        "model_architecture": "BookConditionCNN (4-layer Conv2d + BatchNorm + AdaptiveAvgPool + MLP)",
        "dataset_type": manifest.get("dataset_type", "unknown"),
        "dataset_note": manifest.get("note", ""),
        "splits": {"train": len(train_ds), "val": len(val_ds), "test": len(test_ds)},
        "epochs": epochs,
        "training_time_sec": elapsed_s,
        "best_val_accuracy": round(best_val_acc, 4),
        "test_accuracy": round(float(report.get("accuracy", 0.0)), 4),
        "classification_report": report,
        "confusion_matrix": {
            "labels": [c["grade"] for c in CONDITION_CLASSES],
            "matrix": cm.tolist(),
        },
        "history": history,
    }

    metrics_path = models_dir / "evaluation_metrics.json"
    metrics_path.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    result = train_and_evaluate()
    print(json.dumps(result, indent=2))
