// ====================================================================
// SECOND SHELF - Multi-Image, Live Camera, OCR, ISBN, AI Condition & Duplicate UI
// ====================================================================

window.SecondShelfVerification = (function () {
  const S = () => window.SecondShelfSecurity;
  let activeCameraStream = null;
  let targetSlotForCamera = null;
  const liveCapturedBlobs = {}; // slot -> { file, isLiveCamera: true }
  let lastVerificationReport = null;

  function getAiServiceUrl() {
    return localStorage.getItem('SECOND_SHELF_AI_URL') || 'http://127.0.0.1:8001';
  }

  async function uploadToStorageBucket(bucketName, userId, file, label) {
    if (!window.supabase || !file) return null;
    try {
      const ext = (file.name && file.name.split('.').pop()) || 'jpg';
      const path = `${userId}/${Date.now()}_${label}.${ext}`;
      const { error } = await window.supabase.storage
        .from(bucketName)
        .upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type || 'image/jpeg' });
      if (error) {
        console.warn(`Storage bucket upload fallback (${bucketName}):`, error.message);
        return null;
      }
      const { data: pub } = window.supabase.storage.from(bucketName).getPublicUrl(path);
      return pub?.publicUrl || null;
    } catch (e) {
      return null;
    }
  }

  async function runBrowserTesseractOcr(dataUrl) {
    if (typeof window.Tesseract === 'undefined' || !window.Tesseract.recognize) {
      return { text: '', engine: 'tesseract_unavailable', confidence: 0 };
    }
    try {
      const res = await window.Tesseract.recognize(dataUrl, 'eng');
      return {
        text: (res?.data?.text || '').trim(),
        engine: 'tesseract_js_browser',
        confidence: Number((res?.data?.confidence || 0).toFixed(2))
      };
    } catch (e) {
      return { text: '', engine: 'tesseract_error', confidence: 0 };
    }
  }

  function gatherSubmissionImageSlots() {
    const form = document.getElementById('form-submit-book');
    if (!form) return [];
    const slotDefs = [
      { inputName: 'book_photo_front', label: 'front_cover' },
      { inputName: 'book_photo_back', label: 'back_cover' },
      { inputName: 'book_photo_inside', label: 'inside_page' },
      { inputName: 'book_photo_isbn', label: 'isbn_barcode' },
      { inputName: 'book_photo_spine', label: 'book_spine' }
    ];
    const items = [];
    for (const def of slotDefs) {
      if (liveCapturedBlobs[def.label]?.file) {
        items.push({ label: def.label, file: liveCapturedBlobs[def.label].file, is_live_camera: true });
      } else {
        const inp = form.querySelector(`[name="${def.inputName}"]`);
        if (inp?.files?.[0]) {
          items.push({ label: def.label, file: inp.files[0], is_live_camera: false });
        }
      }
    }
    return items;
  }

  async function openLiveCameraCapture(slotLabel) {
    targetSlotForCamera = slotLabel;
    const modal = document.getElementById('modal-live-camera');
    const video = document.getElementById('live-camera-video');
    const errEl = document.getElementById('live-camera-error');
    const titleEl = document.getElementById('live-camera-slot-label');
    if (titleEl) titleEl.textContent = slotLabel.replace(/_/g, ' ').toUpperCase();
    if (errEl) errEl.classList.add('hidden');
    if (modal) modal.classList.remove('hidden');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (errEl) {
        errEl.textContent = 'Camera capture requires HTTPS and browser mediaDevices support. Please upload an image file instead.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    try {
      activeCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (video) {
        video.srcObject = activeCameraStream;
        await video.play();
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = 'Camera permission denied or unavailable: ' + err.message;
        errEl.classList.remove('hidden');
      }
    }
  }

  function stopLiveCamera() {
    if (activeCameraStream) {
      activeCameraStream.getTracks().forEach(t => t.stop());
      activeCameraStream = null;
    }
    document.getElementById('modal-live-camera')?.classList.add('hidden');
  }

  async function captureLiveCameraFrame() {
    const video = document.getElementById('live-camera-video');
    if (!video || !targetSlotForCamera) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.9));
    if (!blob) return;
    const file = new File([blob], `live_${targetSlotForCamera}_${Date.now()}.jpg`, { type: 'image/jpeg' });
    liveCapturedBlobs[targetSlotForCamera] = { file, isLiveCamera: true };

    const badge = document.getElementById(`cam-badge-${targetSlotForCamera}`);
    if (badge) {
      badge.textContent = 'Live Camera Captured (Evidence Only)';
      badge.classList.remove('hidden');
    }
    stopLiveCamera();
    if (typeof showToast === 'function') {
      showToast(`Captured ${targetSlotForCamera.replace(/_/g, ' ')} via live camera (supporting evidence).`, 'success');
    }
    runFullBookVerificationPreview();
  }

  function buildExplainableValuation(mrp, condition, aiGrade, edition, title, copies = 1) {
    const rules = (typeof state !== 'undefined' && state.valuationRules) || { 'Like New': 30, 'Good': 30, 'Used': 20, 'Old or Damaged': 15 };
    const gradeMap = { A: 'Like New', B: 'Good', C: 'Used', D: 'Old or Damaged' };
    const effectiveCond = gradeMap[aiGrade] || condition || 'Good';
    const capPct = Number(rules[effectiveCond] ?? 20);
    let editionAdj = 0;
    let editionNote = 'Standard edition weighting (0%)';
    if (edition && /\b(1st|2nd|old|19\d\d|200\d|201[0-5])\b/i.test(edition)) {
      editionAdj = -3;
      editionNote = 'Older edition adjustment (-3% of MRP)';
    }
    const maxAllowed = Number(((mrp * (capPct / 100)) * copies).toFixed(2));
    const effectivePct = Math.max(5, Math.min(capPct, capPct + editionAdj));
    const suggested = Number(((mrp * (effectivePct / 100)) * copies).toFixed(2));
    const minEst = Number(Math.max(10, suggested * 0.80).toFixed(2));

    const comparableCount = ((typeof state !== 'undefined' && state.bookRequests) || []).filter(b =>
      b.title && title && S().stringSimilarity(b.title, title) >= 65
    ).length;

    return {
      original_price: mrp,
      copies,
      effective_condition: effectiveCond,
      admin_cap_pct: capPct,
      suggested_resale_amount: suggested,
      estimated_range_min: minEst,
      estimated_range_max: maxAllowed,
      comparable_count: comparableCount,
      explanation: [
        `Admin Rule Cap (${effectiveCond}): up to ${capPct}% of ₹${mrp} × ${copies} copy/copies = ₹${maxAllowed.toFixed(2)}.`,
        editionNote,
        comparableCount > 0
          ? `${comparableCount} comparable marketplace listing(s) observed for demand benchmark.`
          : 'No prior comparable listings; calculated directly from admin valuation rules.'
      ]
    };
  }

  async function runFullBookVerificationPreview() {
    const form = document.getElementById('form-submit-book');
    const reportPanel = document.getElementById('book-verification-report-panel');
    if (!form || !reportPanel) return null;

    reportPanel.classList.remove('hidden');
    reportPanel.innerHTML = '<div class="text-xs text-emerald-800 font-bold animate-pulse p-3">Running ISBN checksum, OCR extraction, image quality, perceptual hash & AI checks...</div>';

    const title = form.querySelector('[name="item_title"]')?.value?.trim() || '';
    const author = form.querySelector('[name="item_author"]')?.value?.trim() || '';
    const edition = form.querySelector('[name="item_edition"]')?.value?.trim() || '';
    const isbn = form.querySelector('[name="item_isbn"]')?.value?.trim() || '';
    const mrp = parseFloat(form.querySelector('[name="item_price"]')?.value) || 0;
    const condition = form.querySelector('[name="item_condition"]')?.value || 'Good';
    const copies = parseInt(form.querySelector('[name="item_copies"]')?.value || '1', 10) || 1;

    const slots = gatherSubmissionImageSlots();
    const analyzedImages = [];
    for (const sl of slots) {
      const a = await S().analyzeFileInBrowser(sl.file, sl.label);
      a.is_live_camera = sl.is_live_camera;
      analyzedImages.push(a);
    }

    // Detect within-submission repeated images
    const withinDupWarnings = [];
    for (let i = 0; i < analyzedImages.length; i++) {
      for (let j = i + 1; j < analyzedImages.length; j++) {
        const a = analyzedImages[i], b = analyzedImages[j];
        if (a.sha256 && a.sha256 === b.sha256) {
          withinDupWarnings.push(`Identical file uploaded for '${a.label}' and '${b.label}'`);
        } else {
          const d = S().hammingHexDistance(a.phash, b.phash);
          if (d !== null && d <= 4) {
            withinDupWarnings.push(`Near-duplicate photos detected between '${a.label}' and '${b.label}' (hash dist=${d})`);
          }
        }
      }
    }

    // Attempt Python AI Microservice (/api/ai/verify-book or 127.0.0.1:8001/verify-book)
    let aiResponse = null;
    const existingListings = ((typeof state !== 'undefined' && state.bookRequests) || []).slice(0, 60).map(r => ({
      id: r.id,
      request_number: r.request_number,
      user_id: r.user_id,
      title: r.title,
      edition: r.publisher_edition || r.edition,
      isbn: r.isbn,
      copies: r.copies || 1,
      phashes: (r.book_images || []).map(i => i.phash).filter(Boolean),
      sha256s: (r.book_images || []).map(i => i.sha256_hash).filter(Boolean)
    }));

    // Optional browser OCR on ISBN/front cover before calling Python
    let clientOcrText = '';
    let clientOcrEngine = 'none';
    const ocrCandidate = analyzedImages.find(i => i.label === 'isbn_barcode') || analyzedImages.find(i => i.label === 'front_cover');
    if (ocrCandidate && typeof window.Tesseract !== 'undefined') {
      const oRes = await runBrowserTesseractOcr(ocrCandidate.dataUrl);
      clientOcrText = oRes.text;
      clientOcrEngine = oRes.engine;
    }

    const payload = {
      title,
      author,
      isbn,
      edition,
      ocr_text: clientOcrText || null,
      original_price: mrp,
      copies,
      user_id: typeof state !== 'undefined' && state.currentUser ? state.currentUser.id : null,
      images: analyzedImages.map(a => ({ label: a.label, base64_image: a.dataUrl, is_live_camera: a.is_live_camera })),
      existing_listings: existingListings
    };

    for (const endpoint of ['/api/ai/verify-book', `${getAiServiceUrl()}/verify-book`]) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          aiResponse = await res.json();
          break;
        }
      } catch (e) {}
    }

    // Pure-client fallback if Python AI microservice is not running locally (e.g. GitHub Pages static demo)
    if (!aiResponse) {
      const isbnCheck = S().validateIsbn(isbn);
      const ocrIsbns = S().extractIsbnsFromText(clientOcrText);
      const bestOcrIsbn = ocrIsbns[0] || null;
      const meta = S().extractBookMetadataFromOcr(clientOcrText);
      const titleSim = meta.title ? S().stringSimilarity(title, meta.title) : (clientOcrText ? S().stringSimilarity(title, clientOcrText) : 0);
      const authorSim = meta.author ? S().stringSimilarity(author, meta.author) : 0;

      const mismatches = [];
      const missingFields = [];
      if (!isbnCheck.cleaned && !bestOcrIsbn) missingFields.push('ISBN missing');
      else if (isbnCheck.cleaned && !isbnCheck.valid) mismatches.push(isbnCheck.reason);
      if (bestOcrIsbn?.valid && isbnCheck.valid && bestOcrIsbn.isbn13 !== isbnCheck.isbn13) {
        mismatches.push(`OCR ISBN (${bestOcrIsbn.isbn13}) disagrees with entered ISBN (${isbnCheck.isbn13})`);
      }
      if (!clientOcrText) missingFields.push('OCR text unavailable (manual human review required)');
      else if (titleSim < 45) mismatches.push(`Title similarity low (${titleSim}%)`);
      if (!edition) missingFields.push('Publisher/Edition missing');

      const effectiveValidIsbn = Boolean(isbnCheck.valid || bestOcrIsbn?.valid);
      let vStatus = 'needs_manual_review';
      if (mismatches.length > 0) vStatus = 'mismatch_detected';
      else if (effectiveValidIsbn && clientOcrText && titleSim >= 65 && missingFields.length === 0) vStatus = 'verified';

      const dupMatches = [];
      for (const prev of existingListings) {
        const reasons = [];
        let bestDist = null;
        for (const cur of analyzedImages) {
          for (const pph of prev.phashes || []) {
            const d = S().hammingHexDistance(cur.phash, pph);
            if (d !== null && (bestDist === null || d < bestDist)) bestDist = d;
          }
          if (cur.sha256 && (prev.sha256s || []).includes(cur.sha256)) reasons.push('identical_image_sha256');
        }
        if (bestDist !== null && bestDist <= 6) reasons.push(`similar_dhash(dist=${bestDist})`);
        const s13 = isbnCheck.isbn13 || isbnCheck.cleaned;
        const p13 = S().validateIsbn(prev.isbn).isbn13 || S().cleanIsbn(prev.isbn);
        const sameIsbn = Boolean(s13 && p13 && s13 === p13);
        if (sameIsbn) reasons.push('matching_isbn');
        const tSim = S().stringSimilarity(title, prev.title);
        if (tSim >= 85) reasons.push(`similar_title(${tSim}%)`);
        if (reasons.length > 0) {
          dupMatches.push({
            matched_request_id: prev.id,
            matched_request_number: prev.request_number,
            same_isbn: sameIsbn,
            title_similarity: tSim,
            phash_distance: bestDist,
            reasons,
            legitimate_multi_copy_possible: sameIsbn && !reasons.includes('identical_image_sha256')
          });
        }
      }

      aiResponse = {
        identity_verification: {
          verification_status: vStatus,
          confidence: vStatus === 'verified' ? 88 : vStatus === 'mismatch_detected' ? 32 : 55,
          manual_review_required: vStatus !== 'verified',
          isbn: isbnCheck.cleaned ? isbnCheck : (bestOcrIsbn || isbnCheck),
          ocr_extracted_isbn: bestOcrIsbn,
          ocr_engine: clientOcrEngine,
          ocr_text_preview: clientOcrText.slice(0, 400),
          extracted_metadata: meta,
          similarity: { title_similarity: titleSim, author_similarity: authorSim },
          mismatches,
          missing_fields: missingFields,
          policy_note: 'ISBN checksum alone never marks verified; OCR/metadata comparison & human review apply.'
        },
        condition_assessment: {
          model_available: false,
          predicted_grade: null,
          predicted_label: 'AI Service Offline (Start ai-service/app.py for CNN assessment)',
          confidence: 0,
          detected_issues: ['Browser fallback cannot run PyTorch CNN; book stall physical inspection applies.'],
          limitations: ['AI model evaluates uploaded visible surfaces only and cannot inspect unphotographed pages.'],
          human_override_allowed: true
        },
        image_quality: {
          per_image: analyzedImages,
          within_submission_warnings: withinDupWarnings,
          live_camera_count: analyzedImages.filter(i => i.is_live_camera).length,
          live_camera_note: 'Live camera capture provides supporting evidence only and does not prove ownership.'
        },
        duplicate_detection: {
          is_potential_duplicate: dupMatches.length > 0,
          auto_rejected: false,
          matches: dupMatches
        }
      };
    }

    const valuation = buildExplainableValuation(
      mrp || 500,
      condition,
      aiResponse.condition_assessment?.predicted_grade,
      edition,
      title,
      copies
    );

    lastVerificationReport = {
      ...aiResponse,
      analyzedImages,
      valuation
    };

    renderVerificationReportCard(reportPanel, lastVerificationReport);
    return lastVerificationReport;
  }

  function renderVerificationReportCard(container, rep) {
    const idv = rep.identity_verification || {};
    const cond = rep.condition_assessment || {};
    const qual = rep.image_quality || {};
    const dup = rep.duplicate_detection || {};
    const val = rep.valuation || {};
    const esc = S().escapeHtml;

    const statusColors = {
      verified: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      needs_manual_review: 'bg-amber-100 text-amber-900 border-amber-300',
      mismatch_detected: 'bg-rose-100 text-rose-900 border-rose-300'
    };
    const badgeCls = statusColors[idv.verification_status] || statusColors.needs_manual_review;
    const allQualWarnings = [
      ...(qual.within_submission_warnings || []),
      ...((qual.per_image || []).flatMap(q => q.warnings || []))
    ];

    container.innerHTML = `
      <div class="bg-slate-50 border border-slate-300 rounded-xl p-4 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
          <div class="font-extrabold text-slate-900 flex items-center gap-1.5">
            <span>🔍</span> Book Verification, AI Condition & Smart Valuation Report
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badgeCls}">
            ${esc((idv.verification_status || 'needs_manual_review').replace(/_/g, ' ').toUpperCase())} (${idv.confidence || 0}%)
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <!-- ISBN & Identity -->
          <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5">
            <div class="font-bold text-slate-800">1. ISBN & Metadata Check</div>
            <div>ISBN: <strong>${esc(idv.isbn?.cleaned || 'Not provided')}</strong>
              ${idv.isbn?.valid ? '<span class="text-emerald-700 font-bold ml-1">✓ Checksum Valid</span>' : '<span class="text-rose-700 font-bold ml-1">✗ Invalid / Missing</span>'}
            </div>
            <div>OCR Engine: <span class="font-mono text-[11px]">${esc(idv.ocr_engine || 'none')}</span></div>
            <div>Title Similarity: <strong>${idv.similarity?.title_similarity ?? 0}%</strong> | Author Similarity: <strong>${idv.similarity?.author_similarity ?? 0}%</strong></div>
            ${(idv.mismatches || []).length > 0 ? `<div class="text-rose-700 font-semibold">⚠ Mismatches: ${esc(idv.mismatches.join('; '))}</div>` : ''}
            ${(idv.missing_fields || []).length > 0 ? `<div class="text-amber-800">Missing / Uncertain: ${esc(idv.missing_fields.join('; '))}</div>` : ''}
            <div class="text-[10px] text-slate-500 italic">${esc(idv.policy_note || '')}</div>
          </div>

          <!-- AI Condition CNN -->
          <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5">
            <div class="font-bold text-slate-800">2. AI Visual Condition Prediction</div>
            <div>Predicted Grade: <strong>${esc(cond.predicted_label || 'Awaiting AI')}</strong>
              ${cond.confidence ? `<span class="text-emerald-800 font-bold ml-1">(${cond.confidence}%)</span>` : ''}
            </div>
            <div>Detected Issues: <span class="text-slate-700">${esc((cond.detected_issues || []).join('; '))}</span></div>
            <div class="text-[10px] text-amber-800 bg-amber-50 p-1.5 rounded border border-amber-200">
              ${esc((cond.limitations || []).join(' '))}
            </div>
          </div>
        </div>

        <!-- Quality & Live Camera Evidence -->
        <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
          <div class="font-bold text-slate-800">3. Image Quality & Hash Analysis (${(qual.per_image || []).length} photos, ${qual.live_camera_count || 0} live camera)</div>
          ${allQualWarnings.length > 0
            ? `<div class="text-amber-800 font-medium">⚠ ${esc(allQualWarnings.join(' | '))}</div>`
            : '<div class="text-emerald-700 font-semibold">✓ Resolution, focus sharpness, and lighting checks passed.</div>'}
          <div class="text-[10px] text-slate-500">${esc(qual.live_camera_note || '')}</div>
        </div>

        <!-- Duplicate Detection -->
        ${dup.is_potential_duplicate ? `
          <div class="bg-amber-50 p-3 rounded-lg border border-amber-300 space-y-1 text-amber-950">
            <div class="font-bold">4. Duplicate Alert Flagged (${dup.matches.length} potential match(es) — Not Auto-Rejected)</div>
            <div class="text-[11px]">${esc(dup.matches.map(m => `${m.matched_request_number || 'Listing'}: ${m.reasons.join(', ')}${m.legitimate_multi_copy_possible ? ' [Possible legitimate extra copy]' : ''}`).join(' | '))}</div>
          </div>
        ` : ''}

        <!-- Explainable Valuation -->
        <div class="bg-emerald-50 p-3 rounded-lg border border-emerald-200 space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-bold text-emerald-950">5. Explainable Smart Valuation Estimate</span>
            <span class="font-black text-emerald-900">Suggested: ₹${val.suggested_resale_amount} (Range: ₹${val.estimated_range_min} – ₹${val.estimated_range_max})</span>
          </div>
          <ul class="list-disc pl-4 text-[11px] text-emerald-900 space-y-0.5">
            ${(val.explanation || []).map(line => `<li>${esc(line)}</li>`).join('')}
          </ul>
        </div>

        ${idv.manual_review_required ? `
          <label class="flex items-center gap-2 bg-white p-2.5 rounded-lg border border-amber-300 cursor-pointer">
            <input type="checkbox" id="book-manual-review-confirm" checked class="rounded text-emerald-700" />
            <span class="text-[11px] text-slate-800 font-semibold">
              OCR / Metadata requires human verification — I confirm the typed details match the book and submit for Stall / Admin review.
            </span>
          </label>
        ` : ''}
      </div>
    `;
  }

  function openStallInspectionModal(reqId) {
    const req = (typeof state !== 'undefined' && state.bookRequests || []).find(b => b.id === reqId);
    if (!req) return;
    document.getElementById('inspect-req-id').value = reqId;
    document.getElementById('inspect-book-title').textContent = `${req.title} (${req.request_number})`;
    document.getElementById('inspect-ai-summary').textContent = req.ai_condition_grade
      ? `AI Grade ${req.ai_condition_grade} (${req.ai_condition_label || ''}) — ${req.ai_condition_confidence || 0}% confidence. Issues: ${(req.ai_detected_issues || []).join(', ')}`
      : `Seller declared: ${req.book_condition} (No AI grade attached)`;
    document.getElementById('inspect-final-condition').value = req.stall_final_condition || req.book_condition || 'Good';
    document.getElementById('inspect-notes').value = req.stall_inspection_notes || '';
    document.getElementById('modal-stall-inspect')?.classList.remove('hidden');
  }

  async function submitStallInspection(event) {
    if (event) event.preventDefault();
    const reqId = document.getElementById('inspect-req-id')?.value;
    const finalCond = document.getElementById('inspect-final-condition')?.value || 'Good';
    const notes = document.getElementById('inspect-notes')?.value?.trim() || 'Physical stall inspection recorded.';
    if (!reqId || !window.supabase) return;

    const req = (state.bookRequests || []).find(b => b.id === reqId);
    const gradeMap = { A: 'Like New', B: 'Good', C: 'Used', D: 'Old or Damaged' };
    const overrodeAi = Boolean(req?.ai_condition_grade && gradeMap[req.ai_condition_grade] !== finalCond);

    await window.supabase.from('book_requests').update({
      stall_final_condition: finalCond,
      stall_inspection_notes: notes,
      stall_overrode_ai: overrodeAi,
      status: 'Under Inspection'
    }).eq('id', reqId);

    // Record separate human inspection alongside AI prediction in book_verifications
    await window.supabase.from('book_verifications').update({
      human_override_condition: finalCond,
      human_inspector_id: state.currentUser?.id || null,
      human_inspection_notes: notes,
      human_inspected_at: new Date().toISOString()
    }).eq('request_id', reqId);

    document.getElementById('modal-stall-inspect')?.classList.add('hidden');
    if (typeof showToast === 'function') showToast(`Physical inspection saved (${finalCond}).`, 'success');
    if (typeof refreshRequestsAndOffers === 'function') await refreshRequestsAndOffers();
  }

  function getLastReport() {
    return lastVerificationReport;
  }

  function resetCapturedState() {
    Object.keys(liveCapturedBlobs).forEach(k => delete liveCapturedBlobs[k]);
    lastVerificationReport = null;
    document.querySelectorAll('[id^="cam-badge-"]').forEach(el => el.classList.add('hidden'));
    const rp = document.getElementById('book-verification-report-panel');
    if (rp) {
      rp.innerHTML = '';
      rp.classList.add('hidden');
    }
  }

  return {
    gatherSubmissionImageSlots,
    openLiveCameraCapture,
    stopLiveCamera,
    captureLiveCameraFrame,
    runFullBookVerificationPreview,
    uploadToStorageBucket,
    buildExplainableValuation,
    openStallInspectionModal,
    submitStallInspection,
    getLastReport,
    resetCapturedState
  };
})();
