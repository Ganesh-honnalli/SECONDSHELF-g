"""SECOND SHELF - Real Image Condition Scoring, Defect Localization,
Dynamic Pricing (30/28/25/20/15/10%), Fraud Screening & Scrap CNN Tests.
"""

from __future__ import annotations

import base64
import io
import json
import random
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ai-service"))

import app as ai_app_module  # noqa: E402
from book_inspector import map_score_to_category_and_payout  # noqa: E402
from dataset_builder import _render_synthetic_book_image  # noqa: E402
from train_scrap_cnn import _render_scrap_image  # noqa: E402


def encode_pil_b64(img: Image.Image) -> str:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")


def make_clean_book_photo(seed: int = 101) -> Image.Image:
    # Upscaled clean crisp textbook photograph with distinct printed layout
    arr = _render_synthetic_book_image("A_Very_Good", random.Random(seed), np.random.default_rng(seed), size=(256, 256))
    return Image.fromarray(arr)


def make_damaged_book_photo(seed: int = 202) -> Image.Image:
    arr = _render_synthetic_book_image("D_Damaged", random.Random(seed), np.random.default_rng(seed), size=(256, 256))
    # Add prominent water blotch & yellow highlighter marks
    cv2.circle(arr, (128, 130), 42, (130, 95, 55), -1)
    cv2.rectangle(arr, (40, 180), (190, 200), (255, 240, 60), -1)
    return Image.fromarray(arr)


def make_fungus_speckled_page() -> Image.Image:
    img = Image.new("RGB", (320, 320), (235, 232, 220))
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 300, 300], outline=(40, 40, 40), width=2)
    for y in range(45, 260, 24):
        draw.line([(40, y), (260, y)], fill=(60, 60, 60), width=2)
    rng = random.Random(77)
    for _ in range(42):
        cx = rng.randint(50, 270)
        cy = rng.randint(50, 270)
        r = rng.randint(3, 6)
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(42, 36, 30))
    return img


def main() -> None:
    results = {"passed": [], "failed": [], "observed": {}}

    def check(name: str, cond: bool, detail: str) -> None:
        if cond:
            results["passed"].append({"test": name, "detail": detail})
            print(f"[PASS] {name}: {detail}", flush=True)
        else:
            results["failed"].append({"test": name, "detail": detail})
            print(f"[FAIL] {name}: {detail}", flush=True)

    # 1. Exact 6-tier Condition Category & Payout % mapping verification
    tier_checks = [
        (95, "Excellent", 30.0),
        (84, "Very Good", 28.0),
        (72, "Good", 25.0),
        (56, "Fair", 20.0),
        (40, "Poor", 15.0),
        (18, "Very Poor", 10.0),
    ]
    for sc, exp_cat, exp_pct in tier_checks:
        mapped = map_score_to_category_and_payout(sc)
        check(
            f"6-Tier Score Mapping ({sc})",
            mapped["condition_category"] == exp_cat and mapped["payout_percentage"] == exp_pct,
            f"score={sc} -> {mapped['condition_category']} ({mapped['payout_percentage']}%)",
        )

    # 2. Good/Clean vs Damaged Book Image Condition & Dynamic Pricing Separation
    clean_front = make_clean_book_photo(101)
    clean_back = make_clean_book_photo(102)
    dmg_front = make_damaged_book_photo(202)
    dmg_inside = make_damaged_book_photo(203)

    clean_req = ai_app_module.VerifyBookRequest(
        title="Data Structures",
        author="S. Lipschutz",
        isbn="9780070701984",
        edition="2nd Edition",
        ocr_text="Data Structures by S. Lipschutz 2nd Edition ISBN 9780070701984",
        original_price=1000.0,
        copies=1,
        images=[
            ai_app_module.ImageInput(label="front_cover", base64_image=encode_pil_b64(clean_front)),
            ai_app_module.ImageInput(label="back_cover", base64_image=encode_pil_b64(clean_back)),
        ],
    )
    dmg_req = ai_app_module.VerifyBookRequest(
        title="Data Structures",
        author="S. Lipschutz",
        isbn="9780070701984",
        edition="2nd Edition",
        ocr_text="Data Structures by S. Lipschutz 2nd Edition ISBN 9780070701984",
        original_price=1000.0,
        copies=1,
        images=[
            ai_app_module.ImageInput(label="front_cover", base64_image=encode_pil_b64(dmg_front)),
            ai_app_module.ImageInput(label="inside_page", base64_image=encode_pil_b64(dmg_inside)),
        ],
    )

    clean_out = ai_app_module.assess_book_condition_endpoint(clean_req)["ai_inspection"]
    dmg_out = ai_app_module.assess_book_condition_endpoint(dmg_req)["ai_inspection"]
    results["observed"]["clean_book"] = {
        "score": clean_out["condition_score"],
        "category": clean_out["condition_category"],
        "payout_pct": clean_out["payout_percentage"],
        "est_amount": clean_out["pricing"]["estimated_seller_amount"],
        "defects_count": len(clean_out["detected_defects"]),
    }
    results["observed"]["damaged_book"] = {
        "score": dmg_out["condition_score"],
        "category": dmg_out["condition_category"],
        "payout_pct": dmg_out["payout_percentage"],
        "est_amount": dmg_out["pricing"]["estimated_seller_amount"],
        "defects": [d["type"] for d in dmg_out["detected_defects"]],
    }

    check(
        "Good/Clean Book Scores Higher & Earns Higher Payout Than Damaged Book",
        clean_out["assessment_status"] == "assessed"
        and dmg_out["assessment_status"] == "assessed"
        and clean_out["condition_score"] > dmg_out["condition_score"]
        and clean_out["payout_percentage"] > dmg_out["payout_percentage"]
        and clean_out["pricing"]["estimated_seller_amount"] > dmg_out["pricing"]["estimated_seller_amount"]
        and len(dmg_out["detected_defects"]) >= 1,
        f"clean={clean_out['condition_score']} ({clean_out['condition_category']}, Rs {clean_out['pricing']['estimated_seller_amount']}) vs damaged={dmg_out['condition_score']} ({dmg_out['condition_category']}, Rs {dmg_out['pricing']['estimated_seller_amount']})",
    )

    # 3. Blurry / Dark Image Rejected -> "Unable to assess – upload clearer images."
    blurry_photo = clean_front.resize((300, 300)).filter(ImageFilter.GaussianBlur(radius=7))
    blurry_out = ai_app_module.assess_book_condition_endpoint(
        ai_app_module.VerifyBookRequest(
            title="Test", author="Author", ocr_text="Test", original_price=500,
            images=[ai_app_module.ImageInput(label="front_cover", base64_image=encode_pil_b64(blurry_photo))],
        )
    )["ai_inspection"]
    check(
        "Blurry Photo Never Invents Score & Requests Clearer Images",
        blurry_out["assessment_status"] == "unable_to_assess"
        and blurry_out["condition_score"] is None
        and blurry_out["payout_percentage"] is None
        and "Unable to assess" in blurry_out["user_message"],
        blurry_out["user_message"],
    )

    # 4. Consistency Across Different Views/Lighting of Same Book
    variant_front = ImageEnhance.Brightness(clean_front).enhance(1.06).crop((8, 8, 248, 248)).resize((256, 256))
    variant_out = ai_app_module.assess_book_condition_endpoint(
        ai_app_module.VerifyBookRequest(
            title="Data Structures", author="S. Lipschutz", ocr_text="Data Structures", original_price=1000,
            images=[ai_app_module.ImageInput(label="front_cover", base64_image=encode_pil_b64(variant_front))],
        )
    )["ai_inspection"]
    diff_score = abs((clean_out["condition_score"] or 0) - (variant_out["condition_score"] or 0))
    results["observed"]["consistency_score_delta"] = round(diff_score, 2)
    check(
        "Different Photos of Same Book Remain Consistent (<= 15 pts delta)",
        variant_out["assessment_status"] == "assessed" and diff_score <= 15.0,
        f"original={clean_out['condition_score']} vs cropped_lit={variant_out['condition_score']} (delta={diff_score:.2f})",
    )

    # 5. Missing Reference Book Value Requests Price Verification Before Calculating Payout
    noprice_out = ai_app_module.assess_book_condition_endpoint(
        ai_app_module.VerifyBookRequest(
            title="Algorithms", author="CLRS", ocr_text="Algorithms CLRS MRP Rs. 850", original_price=0,
            images=[ai_app_module.ImageInput(label="front_cover", base64_image=encode_pil_b64(clean_front))],
        )
    )["ai_inspection"]
    check(
        "Missing Reference Value Requests Verification Without Inventing Payout",
        noprice_out["pricing"]["needs_price_verification"] is True
        and noprice_out["pricing"]["estimated_seller_amount"] is None
        and noprice_out["pricing"]["ocr_detected_mrp_hint"] == 850.0,
        f"needs_price_verif={noprice_out['pricing']['needs_price_verification']}, ocr_hint={noprice_out['pricing']['ocr_detected_mrp_hint']}",
    )

    # 6. Missing Page Sequence Gap Check + Inside Page OCR
    mp_out = ai_app_module.assess_book_condition_endpoint(
        ai_app_module.VerifyBookRequest(
            title="Calculus", author="Grewal", ocr_text="Calculus", original_price=600,
            images=[
                ai_app_module.ImageInput(label="front_cover", base64_image=encode_pil_b64(clean_front)),
                ai_app_module.ImageInput(label="inside_page", base64_image=encode_pil_b64(clean_back), ocr_text="Chapter 2\nPage 14"),
                ai_app_module.ImageInput(label="inside_page", base64_image=encode_pil_b64(clean_front), ocr_text="Chapter 2\nPage 17"),
            ],
        )
    )["ai_inspection"]
    check(
        "Missing Page Sequence Gap Flagged (Pages 15, 16)",
        mp_out["missing_pages_report"]["checked"] is True
        and 15 in mp_out["missing_pages_report"]["possible_missing_pages"],
        mp_out["missing_pages_report"]["message"],
    )

    # 7. Fungus-Like Marks & Duplicate Photo Held as "AI Review Required"
    fungus_img = make_fungus_speckled_page()
    fungus_out = ai_app_module.assess_book_condition_endpoint(
        ai_app_module.VerifyBookRequest(
            title="Old Biology", author="Author", ocr_text="Old Biology", original_price=400,
            images=[ai_app_module.ImageInput(label="inside_page", base64_image=encode_pil_b64(fungus_img))],
        )
    )["ai_inspection"]
    has_fungus_label = any("not a medical or laboratory diagnosis" in d["label"] for d in fungus_out["detected_defects"])
    check(
        "Fungus-Like Spots Trigger AI Review Required With Non-Medical Disclaimer",
        fungus_out["review_status"] == "AI Review Required" and has_fungus_label,
        f"review_status={fungus_out['review_status']}, signals={[s['code'] for s in fungus_out['fraud_screening']['signals']]}",
    )

    # 8. Separate Raddi Scrap Classifier Test (5 Classes)
    scrap_preds = []
    rng = random.Random(88)
    np_rng = np.random.default_rng(88)
    expected_scrap = ["Newspaper", "Books and Notebooks", "Cardboard", "Waste Paper", "Mixed Paper"]
    for idx in range(5):
        arr = _render_scrap_image(idx, rng, np_rng)
        res_sc = ai_app_module.classify_scrap_endpoint(
            ai_app_module.ScrapClassifyRequest(base64_image=encode_pil_b64(Image.fromarray(arr)))
        )
        scrap_preds.append((expected_scrap[idx], res_sc["predicted_category"], res_sc["confidence"]))
    scrap_hits = sum(1 for exp, pred, _ in scrap_preds if exp == pred)
    results["observed"]["scrap_5class_samples"] = scrap_preds
    check(
        "Separate Raddi Material CNN Classifies Newspaper/Books/Cardboard/Waste/Mixed",
        scrap_hits >= 4,
        f"hits={scrap_hits}/5 | preds={scrap_preds}",
    )

    out_file = ROOT / "tests" / "ai_condition_pricing_results.json"
    out_file.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"\nSaved {out_file} | PASSED={len(results['passed'])}, FAILED={len(results['failed'])}")
    if results["failed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
