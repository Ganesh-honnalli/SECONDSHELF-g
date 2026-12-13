"""SECOND SHELF - OCR, ISBN-10/13 Validation & Book Metadata Matching."""

from __future__ import annotations

import base64
import difflib
import os
import platform
import re
import subprocess
import tempfile
from typing import Any, Dict, List, Optional, Tuple


DISPOSABLE_ISBN_PLACEHOLDERS = {"0000000000", "1234567890", "9780000000000"}


def clean_isbn(raw: Optional[str]) -> str:
    if not raw:
        return ""
    return re.sub(r"[^0-9Xx]", "", str(raw)).upper()


def validate_isbn10(code: str) -> bool:
    code = clean_isbn(code)
    if len(code) != 10 or code in DISPOSABLE_ISBN_PLACEHOLDERS:
        return False
    total = 0
    for idx, ch in enumerate(code):
        if idx == 9 and ch == "X":
            val = 10
        elif ch.isdigit():
            val = int(ch)
        else:
            return False
        total += (10 - idx) * val
    return total % 11 == 0


def validate_isbn13(code: str) -> bool:
    code = clean_isbn(code)
    if len(code) != 13 or not code.isdigit() or code in DISPOSABLE_ISBN_PLACEHOLDERS:
        return False
    if not (code.startswith("978") or code.startswith("979")):
        return False
    total = 0
    for idx in range(12):
        digit = int(code[idx])
        total += digit * (1 if idx % 2 == 0 else 3)
    check = (10 - (total % 10)) % 10
    return check == int(code[12])


def isbn10_to_13(isbn10: str) -> Optional[str]:
    code = clean_isbn(isbn10)
    if not validate_isbn10(code):
        return None
    core = "978" + code[:9]
    total = sum(int(ch) * (1 if i % 2 == 0 else 3) for i, ch in enumerate(core))
    check = (10 - (total % 10)) % 10
    return core + str(check)


def isbn13_to_10(isbn13: str) -> Optional[str]:
    code = clean_isbn(isbn13)
    if not validate_isbn13(code) or not code.startswith("978"):
        return None
    core = code[3:12]
    total = sum((10 - i) * int(ch) for i, ch in enumerate(core))
    rem = (11 - (total % 11)) % 11
    return core + ("X" if rem == 10 else str(rem))


def validate_isbn(raw: Optional[str]) -> Dict[str, Any]:
    cleaned = clean_isbn(raw)
    if not cleaned:
        return {"valid": False, "format": None, "cleaned": "", "isbn10": None, "isbn13": None, "reason": "Empty ISBN"}

    if len(cleaned) == 10:
        ok = validate_isbn10(cleaned)
        return {
            "valid": ok,
            "format": "ISBN-10",
            "cleaned": cleaned,
            "isbn10": cleaned if ok else None,
            "isbn13": isbn10_to_13(cleaned) if ok else None,
            "reason": "Valid ISBN-10 checksum" if ok else "Invalid ISBN-10 mod-11 checksum",
        }
    if len(cleaned) == 13:
        ok = validate_isbn13(cleaned)
        return {
            "valid": ok,
            "format": "ISBN-13",
            "cleaned": cleaned,
            "isbn10": isbn13_to_10(cleaned) if ok else None,
            "isbn13": cleaned if ok else None,
            "reason": "Valid ISBN-13 checksum" if ok else "Invalid ISBN-13 mod-10 checksum",
        }
    return {
        "valid": False,
        "format": f"invalid_length_{len(cleaned)}",
        "cleaned": cleaned,
        "isbn10": None,
        "isbn13": None,
        "reason": f"ISBN must be 10 or 13 characters (got {len(cleaned)})",
    }


def extract_isbns_from_text(text: str) -> List[Dict[str, Any]]:
    if not text:
        return []
    candidates: List[str] = []
    patterns = [
        r"(?:ISBN(?:-1[03])?[:\s]*)([0-9Xx][0-9\-\sXx]{8,17}[0-9Xx])",
        r"\b(97[89][-\s]?(?:[0-9][-\s]?){9}[0-9])\b",
        r"\b((?:[0-9][-\s]?){9}[0-9Xx])\b",
    ]
    for pat in patterns:
        for match in re.findall(pat, text, flags=re.IGNORECASE):
            cleaned = clean_isbn(match)
            if len(cleaned) in (10, 13) and cleaned not in candidates:
                candidates.append(cleaned)

    validated = [validate_isbn(c) for c in candidates]
    # Prefer checksum-valid ISBNs first
    validated.sort(key=lambda item: (1 if item["valid"] else 0, len(item["cleaned"])), reverse=True)
    return validated


def run_windows_ocr_on_bytes(image_bytes: bytes) -> Tuple[str, str]:
    """Run native Windows WinRT OCR when running on Windows without external OCR installs."""
    if platform.system() != "Windows":
        return "", "unavailable_non_windows"

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".png") as tmp:
            tmp.write(image_bytes)
            tmp_path = tmp.name

        escaped = tmp_path.replace("'", "''")
        ps_script = "\n".join([
            "$ErrorActionPreference = 'Stop'",
            "$ProgressPreference = 'SilentlyContinue'",
            "Add-Type -AssemblyName System.Runtime.WindowsRuntime",
            "[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null",
            "[Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null",
            "[Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null",
            "[Windows.Graphics.Imaging.BitmapAlphaMode, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null",
            "[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null",
            "[Windows.Globalization.Language, Windows.Globalization, ContentType=WindowsRuntime] | Out-Null",
            "$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]",
            "Function Await($WinRtTask, $ResultType) { $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask)); $netTask.Wait(-1) | Out-Null; $netTask.Result }",
            f"$fs = [System.IO.File]::OpenRead('{escaped}')",
            "$stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($fs)",
            "$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])",
            "$rawBmp = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])",
            "$bitmap = [Windows.Graphics.Imaging.SoftwareBitmap]::Convert($rawBmp, [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied)",
            "$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()",
            "if ($null -eq $engine) { $lang0 = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Select-Object -First 1; if ($lang0) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang0) } }",
            "if ($null -eq $engine) { throw 'No Windows OCR language pack available' }",
            "$res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])",
            "$fs.Dispose()",
            "Write-Output $res.Text",
        ])
        encoded_cmd = base64.b64encode(ps_script.encode("utf-16le")).decode("ascii")
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded_cmd],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            timeout=20,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return proc.stdout.strip(), "windows_media_ocr"
        if proc.stderr.strip():
            return "", f"windows_ocr_error:{proc.stderr.strip()[-400:]}"
        return "", "windows_ocr_empty"
    except Exception as exc:
        return "", f"ocr_error:{exc}"
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


def normalize_text(text: Optional[str]) -> str:
    if not text:
        return ""
    s = re.sub(r"[^a-z0-9\s]", " ", str(text).lower())
    return re.sub(r"\s+", " ", s).strip()


def string_similarity(a: Optional[str], b: Optional[str]) -> float:
    na, nb = normalize_text(a), normalize_text(b)
    if not na or not nb:
        return 0.0
    seq = difflib.SequenceMatcher(None, na, nb).ratio()
    tok_a, tok_b = set(na.split()), set(nb.split())
    jaccard = len(tok_a & tok_b) / max(1, len(tok_a | tok_b))
    containment = len(tok_a & tok_b) / max(1, min(len(tok_a), len(tok_b)))
    return round(min(1.0, 0.45 * seq + 0.30 * jaccard + 0.25 * containment) * 100.0, 2)


def extract_metadata_from_ocr(ocr_text: str) -> Dict[str, Optional[str]]:
    if not ocr_text:
        return {"title": None, "author": None, "publisher": None, "edition": None}

    lines = [ln.strip() for ln in ocr_text.splitlines() if ln.strip()]
    joined = " ".join(lines)

    # Edition extraction (e.g., "44th Edition", "3rd Ed", "2024 Edition")
    edition = None
    ed_match = re.search(r"\b(\d+(?:st|nd|rd|th)?\s+edition|\d+(?:st|nd|rd|th)?\s+ed\.?|revised edition|international edition)\b", joined, re.I)
    if ed_match:
        edition = ed_match.group(1).strip()

    # Author heuristics ("by <Name>" or "Author: <Name>")
    author = None
    au_match = re.search(r"(?:author\s*[:\-]\s*|\bby\s+)([A-Z][a-zA-Z.\s]{2,45})", ocr_text)
    if au_match:
        author = au_match.group(1).strip().split("\n")[0]

    # Publisher heuristics
    publisher = None
    pub_match = re.search(
        r"(?:publisher\s*[:\-]\s*|published by\s+)([A-Za-z0-9\s.&]{3,50})|"
        r"\b(McGraw\s*Hill|Pearson|Oxford|Cambridge|Wiley|Springer|Khanna|S\.?\s*Chand|O'Reilly|PHI|Tata McGraw|Prentice Hall|Arihant|NCERT)\b",
        joined,
        re.I,
    )
    if pub_match:
        publisher = (pub_match.group(1) or pub_match.group(2) or "").strip()

    # Title heuristic: first non-ISBN informative line
    title = None
    for ln in lines:
        if len(ln) >= 4 and not re.search(r"isbn|price|rs\.?|edition|copyright", ln, re.I):
            title = ln[:120]
            break

    return {"title": title, "author": author, "publisher": publisher, "edition": edition}


def verify_book_identity(
    submitted_title: str,
    submitted_author: str,
    submitted_isbn: Optional[str] = None,
    submitted_edition: Optional[str] = None,
    ocr_text: Optional[str] = None,
    image_bytes_list: Optional[List[bytes]] = None,
    known_metadata: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """Complete ISBN + OCR + metadata comparison; never marks verified solely from ISBN."""
    engine = "provided_ocr_text"
    combined_ocr = (ocr_text or "").strip()

    if not combined_ocr and image_bytes_list:
        parts = []
        used_engine = "none"
        for img_bytes in image_bytes_list[:3]:
            txt, eng = run_windows_ocr_on_bytes(img_bytes)
            used_engine = eng
            if txt:
                parts.append(txt)
        combined_ocr = "\n".join(parts).strip()
        engine = used_engine

    submitted_isbn_res = validate_isbn(submitted_isbn)
    ocr_isbns = extract_isbns_from_text(combined_ocr)
    best_ocr_isbn = ocr_isbns[0] if ocr_isbns else None

    extracted_meta = extract_metadata_from_ocr(combined_ocr)
    # Reference metadata can come from OCR text and/or known catalog entry
    ref_title = (known_metadata or {}).get("title") or extracted_meta["title"]
    ref_author = (known_metadata or {}).get("author") or extracted_meta["author"]
    ref_edition = (known_metadata or {}).get("edition") or extracted_meta["edition"]
    ref_publisher = (known_metadata or {}).get("publisher") or extracted_meta["publisher"]

    norm_ocr = normalize_text(combined_ocr)
    title_sim = string_similarity(submitted_title, ref_title) if ref_title else 0.0
    if not title_sim and norm_ocr and normalize_text(submitted_title):
        # Token hit ratio inside full OCR block
        sub_toks = set(normalize_text(submitted_title).split())
        ocr_toks = set(norm_ocr.split())
        if sub_toks:
            title_sim = round((len(sub_toks & ocr_toks) / len(sub_toks)) * 100.0, 2)

    author_sim = string_similarity(submitted_author, ref_author) if ref_author else 0.0
    if not author_sim and norm_ocr and normalize_text(submitted_author):
        sub_toks = set(normalize_text(submitted_author).split())
        ocr_toks = set(norm_ocr.split())
        if sub_toks:
            author_sim = round((len(sub_toks & ocr_toks) / len(sub_toks)) * 100.0, 2)

    mismatches: List[str] = []
    missing_fields: List[str] = []

    if not submitted_isbn_res["cleaned"] and not best_ocr_isbn:
        missing_fields.append("ISBN missing from both form input and OCR extraction")
    elif submitted_isbn_res["cleaned"] and not submitted_isbn_res["valid"]:
        mismatches.append(f"Submitted ISBN invalid checksum ({submitted_isbn_res['reason']})")

    if best_ocr_isbn and submitted_isbn_res["valid"]:
        s13 = submitted_isbn_res.get("isbn13")
        o13 = best_ocr_isbn.get("isbn13")
        if s13 and o13 and s13 != o13:
            mismatches.append(f"OCR ISBN ({o13}) does not match submitted ISBN ({s13})")

    if not combined_ocr:
        missing_fields.append("No legible text extracted via OCR (manual human review required)")
    else:
        if title_sim < 45.0:
            mismatches.append(f"Title mismatch or unreadable in OCR (similarity: {title_sim}%)")
        if normalize_text(submitted_author) and author_sim < 40.0 and ref_author:
            mismatches.append(f"Author mismatch against reference/OCR (similarity: {author_sim}%)")

    if submitted_edition and ref_edition:
        ed_sim = string_similarity(submitted_edition, ref_edition)
        if ed_sim < 45.0:
            mismatches.append(f"Edition mismatch (submitted '{submitted_edition}' vs detected '{ref_edition}')")
    elif not submitted_edition:
        missing_fields.append("Publisher/Edition not specified")

    # Never mark verified solely because ISBN checksum is valid!
    effective_isbn_valid = bool(submitted_isbn_res["valid"] or (best_ocr_isbn and best_ocr_isbn["valid"]))
    if mismatches:
        status = "mismatch_detected"
    elif effective_isbn_valid and combined_ocr and title_sim >= 65.0 and len(missing_fields) == 0:
        status = "verified"
    else:
        status = "needs_manual_review"

    confidence = 20.0
    if effective_isbn_valid:
        confidence += 25.0
    if combined_ocr:
        confidence += 15.0 + min(25.0, title_sim * 0.25) + min(15.0, author_sim * 0.15)
    confidence = round(max(5.0, min(98.0, confidence - len(mismatches) * 20.0)), 2)

    return {
        "verification_status": status,
        "confidence": confidence,
        "manual_review_required": status != "verified",
        "isbn": submitted_isbn_res if submitted_isbn_res["cleaned"] else (best_ocr_isbn or submitted_isbn_res),
        "ocr_extracted_isbn": best_ocr_isbn,
        "ocr_engine": engine,
        "ocr_text_preview": combined_ocr[:500],
        "extracted_metadata": {
            "title": ref_title,
            "author": ref_author,
            "publisher": ref_publisher,
            "edition": ref_edition,
        },
        "similarity": {
            "title_similarity": title_sim,
            "author_similarity": author_sim,
        },
        "mismatches": mismatches,
        "missing_fields": missing_fields,
        "policy_note": "ISBN checksum validity alone never grants verified status; title/OCR/metadata and human review are enforced.",
    }
