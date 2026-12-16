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

  const AI_TIER_PAYOUT_MAP = {
    Excellent: 30,
    'Very Good': 28,
    Good: 25,
    Fair: 20,
    Poor: 15,
    'Very Poor': 10
  };
  let lastScrapClassification = null;

  function gatherSubmissionImageSlots() {
    const form = document.getElementById('form-submit-book');
    if (!form) return [];
    const slotDefs = [
      { inputName: 'book_photo_front', label: 'front_cover', multi: false },
      { inputName: 'book_photo_back', label: 'back_cover', multi: false },
      { inputName: 'book_photo_spine', label: 'book_spine', multi: false },
      { inputName: 'book_photo_inside', label: 'inside_page', multi: true },
      { inputName: 'book_photo_damage', label: 'damage_area', multi: false },
      { inputName: 'book_photo_isbn', label: 'isbn_barcode', multi: false }
    ];
    const items = [];
    for (const def of slotDefs) {
      if (liveCapturedBlobs[def.label]?.file) {
        items.push({ label: def.label, file: liveCapturedBlobs[def.label].file, is_live_camera: true });
      } else {
        const inp = form.querySelector(`[name="${def.inputName}"]`);
        if (inp?.files && inp.files.length > 0) {
          const filesList = def.multi ? Array.from(inp.files).slice(0, 4) : [inp.files[0]];
          filesList.forEach(f => items.push({ label: def.label, file: f, is_live_camera: false }));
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

    // Browser OCR on ISBN/front cover + optional multi-page inside pages (for page-sequence gap detection)
    let clientOcrText = '';
    let clientOcrEngine = 'none';
    const ocrCandidate = analyzedImages.find(i => i.label === 'isbn_barcode') || analyzedImages.find(i => i.label === 'front_cover');
    if (ocrCandidate && typeof window.Tesseract !== 'undefined') {
      const oRes = await runBrowserTesseractOcr(ocrCandidate.dataUrl);
      clientOcrText = oRes.text;
      clientOcrEngine = oRes.engine;
    }

    const insideImages = analyzedImages.filter(i => i.label === 'inside_page').slice(0, 3);
    const insideOcrTexts = [];
    if (typeof window.Tesseract !== 'undefined') {
      for (const inImg of insideImages) {
        const r = await runBrowserTesseractOcr(inImg.dataUrl);
        if (r.text) {
          inImg.ocr_text = r.text;
          insideOcrTexts.push(r.text);
        }
      }
    }

    const payload = {
      title,
      author,
      isbn,
      edition,
      ocr_text: clientOcrText || null,
      inside_ocr_texts: insideOcrTexts,
      original_price: mrp,
      copies,
      user_id: typeof state !== 'undefined' && state.currentUser ? state.currentUser.id : null,
      images: analyzedImages.map(a => ({
        label: a.label,
        base64_image: a.dataUrl,
        is_live_camera: a.is_live_camera,
        ocr_text: a.ocr_text || null
      })),
      existing_listings: existingListings
    };

    for (const endpoint of ['/api/ai/assess-book-condition', `${getAiServiceUrl()}/assess-book-condition`]) {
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

    // Try authenticated Supabase Edge Function proxy if local Python AI endpoint wasn't reachable
    if (!aiResponse && window.supabase) {
      try {
        const { data: efData, error: efErr } = await window.supabase.functions.invoke('ai-condition-assessment', {
          body: payload
        });
        if (!efErr && efData?.ai_inspection) {
          aiResponse = efData;
        }
      } catch (e) {}
    }

    // If real Python AI backend & Edge Function are unavailable, DO NOT invent/mock an AI condition score!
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
          predicted_label: 'AI Vision Backend Offline — Start ai-service/app.py or set SECOND_SHELF_AI_URL',
          confidence: 0,
          detected_issues: ['AI Condition Assessment requires the Python Computer Vision service (never simulated in browser).'],
          limitations: ['AI model evaluates uploaded visible surfaces only and cannot inspect unphotographed pages.'],
          human_override_allowed: true
        },
        ai_inspection: {
          ai_model_name: 'Unavailable (Python AI Service Offline)',
          ai_model_version: 'offline',
          assessment_status: 'service_unavailable',
          user_message: 'Python AI computer vision service is not reachable from this browser session. Start ai-service/app.py locally or configure AI_SERVICE_URL / SECOND_SHELF_AI_URL.',
          condition_score: null,
          condition_category: null,
          payout_percentage: null,
          confidence_score: 0,
          detected_defects: [],
          pricing: {
            reference_book_value: mrp > 0 ? mrp : null,
            needs_price_verification: !(mrp > 0),
            estimated_seller_amount: null,
            explanation: 'Waiting for AI vision inspection (condition score cannot be invented without AI inference).'
          },
          fraud_screening: { flagged: dupMatches.length > 0, review_status: dupMatches.length > 0 ? 'AI Review Required' : 'pending', signals: [] },
          review_status: dupMatches.length > 0 ? 'AI Review Required' : 'pending',
          limitations: ['AI computer vision model not reached; manual stall inspection applies.']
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

    const insp = aiResponse.ai_inspection || {};
    const valuation = insp.assessment_status === 'assessed'
      ? {
          original_price: insp.pricing?.reference_book_value || mrp,
          copies,
          effective_condition: insp.condition_category,
          admin_cap_pct: insp.payout_percentage,
          suggested_resale_amount: insp.pricing?.estimated_seller_amount ?? null,
          estimated_range_min: insp.pricing?.estimated_seller_amount ? Number((insp.pricing.estimated_seller_amount * 0.9).toFixed(2)) : null,
          estimated_range_max: insp.pricing?.estimated_seller_amount ?? null,
          explanation: [
            `AI Condition Score: ${insp.condition_score}/100 (${insp.condition_category}) → Payout Tier: ${insp.payout_percentage}%.`,
            insp.pricing?.explanation || '',
            insp.pricing?.negotiation_note || 'Final agreed amount is settled between seller and book stall owner.'
          ]
        }
      : buildExplainableValuation(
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
    const insp = rep.ai_inspection || {};
    const qual = rep.image_quality || {};
    const dup = rep.duplicate_detection || {};
    const val = rep.valuation || {};
    const esc = S().escapeHtml;

    if (insp.assessment_status === 'unable_to_assess') {
      const failDetails = (insp.view_quality_checks || []).flatMap(q => q.warnings || []);
      container.innerHTML = `
        <div class="bg-rose-50 border-2 border-rose-300 rounded-xl p-4 space-y-2 text-xs text-rose-950">
          <div class="font-black text-sm flex items-center gap-2">
            <span>⛔</span> ${esc(insp.user_message || 'Unable to assess – upload clearer images.')}
          </div>
          <p class="text-[11px] text-rose-800">No condition score or payout estimate was invented because the uploaded photographs failed quality or visibility checks:</p>
          <ul class="list-disc pl-4 text-[11px] text-rose-900 space-y-0.5">
            ${failDetails.map(w => `<li>${esc(w)}</li>`).join('')}
          </ul>
        </div>
      `;
      return;
    }

    const statusColors = {
      assessed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      'AI Review Required': 'bg-rose-100 text-rose-900 border-rose-300',
      service_unavailable: 'bg-amber-100 text-amber-900 border-amber-300'
    };
    const badgeCls = statusColors[insp.review_status] || statusColors.service_unavailable;
    const allQualWarnings = [
      ...(qual.within_submission_warnings || []),
      ...((qual.per_image || []).flatMap(q => q.warnings || []))
    ];
    const defects = insp.detected_defects || [];
    const fraudSignals = insp.fraud_screening?.signals || [];

    container.innerHTML = `
      <div class="bg-slate-50 border border-slate-300 rounded-xl p-4 space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
          <div>
            <div class="font-extrabold text-slate-900 flex items-center gap-1.5">
              <span>🤖</span> AI Image-Based Book Condition &amp; Dynamic Pricing Report
            </div>
            <div class="text-[10px] text-slate-500 font-mono">${esc(insp.ai_model_name || '')} ${insp.ai_model_version ? 'v' + esc(insp.ai_model_version) : ''}</div>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black border ${badgeCls}">
            ${esc((insp.review_status || 'pending').toUpperCase())}
          </span>
        </div>

        ${insp.assessment_status === 'service_unavailable' ? `
          <div class="bg-amber-50 border border-amber-300 p-3 rounded-lg text-amber-950 text-[11px]">
            <strong>Python Computer Vision Service Not Reached:</strong> ${esc(insp.user_message)}
          </div>
        ` : `
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div class="bg-white p-2.5 rounded-lg border">
              <div class="text-[10px] font-bold text-slate-500">CONDITION SCORE</div>
              <div class="text-xl font-black text-slate-900">${insp.condition_score ?? '-'}<span class="text-xs text-slate-400">/100</span></div>
            </div>
            <div class="bg-white p-2.5 rounded-lg border">
              <div class="text-[10px] font-bold text-slate-500">AI CONDITION TIER</div>
              <div class="text-base font-black text-emerald-800">${esc(insp.condition_category || '-')}</div>
            </div>
            <div class="bg-white p-2.5 rounded-lg border">
              <div class="text-[10px] font-bold text-slate-500">PAYOUT % RULE</div>
              <div class="text-base font-black text-indigo-800">${insp.payout_percentage ?? '-'}% of Ref Value</div>
              ${insp.manual_review_note ? `<div class="text-[9px] text-rose-700 font-bold">${esc(insp.manual_review_note)}</div>` : ''}
            </div>
            <div class="bg-white p-2.5 rounded-lg border">
              <div class="text-[10px] font-bold text-slate-500">AI CONFIDENCE</div>
              <div class="text-base font-black text-slate-900">${insp.confidence_score ?? 0}%</div>
            </div>
          </div>
        `}

        ${fraudSignals.length > 0 ? `
          <div class="bg-rose-50 border border-rose-300 p-3 rounded-lg text-rose-950 space-y-1">
            <div class="font-bold">⚠️ Listing Held as "AI Review Required" (Pending Admin Inspection)</div>
            <ul class="list-disc pl-4 text-[11px]">
              ${fraudSignals.map(f => `<li>${esc(f.reason)}</li>`).join('')}
            </ul>
            <div class="text-[10px] text-rose-800 italic">${esc(insp.fraud_screening?.screening_disclaimer || '')}</div>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <!-- Detected Visual Defects & Regions -->
          <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5">
            <div class="font-bold text-slate-800">1. Detected Defects &amp; Image Regions (${defects.length})</div>
            ${defects.length === 0
              ? '<div class="text-emerald-700 text-[11px]">✓ No severe physical defects detected in visible photographs.</div>'
              : `<ul class="list-disc pl-4 text-[11px] space-y-0.5 text-slate-700">
                  ${defects.map(d => `<li><strong>${esc(d.label)}</strong> [${esc(d.severity)} • ${d.confidence}%] on <em>${esc(d.view)}</em>${d.region_box_pct ? ` (box: ${d.region_box_pct.join(',')}%)` : ''}</li>`).join('')}
                </ul>`}
            <div class="text-[10px] text-amber-800 bg-amber-50 p-1.5 rounded border border-amber-200">
              <strong>Limitations:</strong> ${esc((insp.limitations || []).join(' '))}
            </div>
          </div>

          <!-- ISBN & Identity -->
          <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1.5">
            <div class="font-bold text-slate-800">2. ISBN &amp; Metadata Check</div>
            <div>ISBN: <strong>${esc(idv.isbn?.cleaned || 'Not provided')}</strong>
              ${idv.isbn?.valid ? '<span class="text-emerald-700 font-bold ml-1">✓ Checksum Valid</span>' : '<span class="text-rose-700 font-bold ml-1">✗ Invalid / Missing</span>'}
            </div>
            <div>Title Similarity: <strong>${idv.similarity?.title_similarity ?? 0}%</strong> | Author Similarity: <strong>${idv.similarity?.author_similarity ?? 0}%</strong></div>
            ${(idv.mismatches || []).length > 0 ? `<div class="text-rose-700 font-semibold">⚠ Mismatches: ${esc(idv.mismatches.join('; '))}</div>` : ''}
            ${(idv.missing_fields || []).length > 0 ? `<div class="text-amber-800">Missing / Uncertain: ${esc(idv.missing_fields.join('; '))}</div>` : ''}
          </div>
        </div>

        <!-- Quality & Live Camera Evidence -->
        <div class="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
          <div class="font-bold text-slate-800">3. Image Quality &amp; Hash Analysis (${(qual.per_image || []).length} photos, ${qual.live_camera_count || 0} live camera)</div>
          ${allQualWarnings.length > 0
            ? `<div class="text-amber-800 font-medium">⚠ ${esc(allQualWarnings.join(' | '))}</div>`
            : '<div class="text-emerald-700 font-semibold">✓ Resolution, sharpness, and lighting checks passed.</div>'}
        </div>

        ${dup.is_potential_duplicate ? `
          <div class="bg-amber-50 p-3 rounded-lg border border-amber-300 space-y-1 text-amber-950">
            <div class="font-bold">4. Duplicate / Multi-Copy Review Alert (${dup.matches.length} match(es))</div>
            <div class="text-[11px]">${esc(dup.matches.map(m => `${m.matched_request_number || 'Listing'}: ${m.reasons.join(', ')}`).join(' | '))}</div>
          </div>
        ` : ''}

        <!-- Dynamic AI Pricing -->
        <div class="bg-emerald-50 p-3 rounded-lg border border-emerald-200 space-y-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-emerald-950">5. Dynamic AI Price Estimate</span>
            ${insp.pricing?.needs_price_verification
              ? '<span class="font-black text-amber-800">Verify Reference Book Value to compute ₹ payout</span>'
              : `<span class="font-black text-emerald-900">Estimated Seller Payout: ${val.suggested_resale_amount != null ? '₹' + val.suggested_resale_amount : 'Awaiting AI Assessment'}</span>`}
          </div>
          ${insp.pricing?.ocr_detected_mrp_hint ? `<div class="text-[10px] text-slate-600">OCR saw printed price hint: ₹${insp.pricing.ocr_detected_mrp_hint} (seller confirmation required).</div>` : ''}
          <ul class="list-disc pl-4 text-[11px] text-emerald-900 space-y-0.5">
            ${(val.explanation || []).filter(Boolean).map(line => `<li>${esc(line)}</li>`).join('')}
          </ul>
        </div>
      </div>
    `;
  }

  async function classifyUploadedScrapPhoto() {
    const inp = document.getElementById('raddi-photo-input');
    const panel = document.getElementById('scrap-ai-classification-panel');
    if (!inp?.files?.[0] || !panel) return;
    panel.classList.remove('hidden');
    panel.innerHTML = '<div class="text-xs text-slate-600 p-2">Running AI Scrap Material Classifier (category only, never estimates weight)...</div>';
    const analyzed = await S().analyzeFileInBrowser(inp.files[0], 'scrap_photo');
    let resData = null;
    for (const ep of ['/api/ai/classify-scrap', `${getAiServiceUrl()}/classify-scrap`]) {
      try {
        const r = await fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ base64_image: analyzed.dataUrl })
        });
        if (r.ok) { resData = await r.json(); break; }
      } catch (e) {}
    }
    const esc = S().escapeHtml;
    if (!resData || !resData.model_available) {
      lastScrapClassification = null;
      panel.innerHTML = '<div class="text-xs bg-amber-50 border border-amber-200 p-2.5 rounded-lg text-amber-900">AI Scrap Material Classifier is offline locally; select your paper category manually above.</div>';
      return;
    }
    lastScrapClassification = resData;
    panel.innerHTML = `
      <div class="bg-emerald-50 border border-emerald-300 rounded-lg p-3 text-xs space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span><strong>AI Material Prediction:</strong> ${esc(resData.predicted_category)} (${resData.confidence}% confidence)</span>
          <select id="scrap-ai-manual-override" class="p-1 border rounded text-[11px] bg-white">
            <option value="">Accept AI Prediction</option>
            <option value="Newspaper">Override: Newspaper</option>
            <option value="Books and Notebooks">Override: Books and Notebooks</option>
            <option value="Cardboard">Override: Cardboard</option>
            <option value="Waste Paper">Override: Waste Paper</option>
            <option value="Mixed Paper">Override: Mixed Paper</option>
          </select>
        </div>
        <div class="text-[10px] text-amber-900 font-semibold">${esc(resData.weight_warning)}</div>
      </div>
    `;
  }

  function getLastScrapClassification() {
    const override = document.getElementById('scrap-ai-manual-override')?.value || null;
    if (!lastScrapClassification) return null;
    return { ...lastScrapClassification, manual_override: override };
  }

  async function acceptOrDisputeAiEstimate(reqId, action) {
    if (!window.supabase || !reqId) return;
    let reason = null;
    if (action === 'disputed') {
      reason = prompt('Why are you disputing this AI price/condition estimate? (e.g., actual book condition is better):');
      if (!reason || !reason.trim()) return;
    }
    await window.supabase.from('book_requests').update({
      price_dispute_status: action,
      price_dispute_reason: reason ? reason.trim() : null
    }).eq('id', reqId);
    if (action === 'disputed' && typeof window.createPersistentNotification === 'function') {
      await window.createPersistentNotification({
        userId: MASTER_ADMIN_ID,
        title: '⚖️ Seller Disputed AI Condition / Price Estimate',
        message: `Book ID ${reqId.slice(0, 8)} estimate disputed by seller: ${reason.trim()}`,
        type: 'ai_dispute',
        referenceId: reqId,
        dedupeKey: `ai_dispute_${reqId}`
      });
    }
    if (typeof showToast === 'function') showToast(action === 'accepted' ? 'AI estimate confirmed! Approved book stalls can make offers.' : 'AI estimate dispute recorded for Stall & Admin review.', 'success');
    if (typeof refreshRequestsAndOffers === 'function') await refreshRequestsAndOffers();
    if (typeof openCurrentRoleDashboard === 'function') openCurrentRoleDashboard();
  }

  async function submitSellerAiFlagAppeal(reqId) {
    const reason = prompt('Explain why this "AI Review Required" flag is incorrect and provide verification context:');
    if (!reason || !reason.trim() || !window.supabase) return;
    await window.supabase.from('book_verifications').update({
      review_status: 'appealed',
      user_appeal_reason: reason.trim(),
      user_appealed_at: new Date().toISOString()
    }).eq('request_id', reqId);
    await window.supabase.from('book_requests').update({ ai_review_status: 'appealed' }).eq('id', reqId);
    if (typeof window.createPersistentNotification === 'function') {
      await window.createPersistentNotification({
        userId: MASTER_ADMIN_ID,
        title: '⚖️ Seller Appealed AI Screening Flag',
        message: `Listing ${reqId.slice(0, 8)} appeal submitted: ${reason.trim()}`,
        type: 'ai_appeal',
        referenceId: reqId,
        dedupeKey: `ai_appeal_${reqId}`
      });
    }
    if (typeof showToast === 'function') showToast('Appeal submitted to Administrator for review.', 'success');
    if (typeof refreshRequestsAndOffers === 'function') await refreshRequestsAndOffers();
    if (typeof openCurrentRoleDashboard === 'function') openCurrentRoleDashboard();
  }

  async function openAiInspectionDetailModal(reqId) {
    const body = document.getElementById('modal-ai-inspection-detail-body');
    const modal = document.getElementById('modal-ai-inspection-detail');
    if (!body || !modal) return;
    modal.classList.remove('hidden');
    body.innerHTML = '<div class="p-4 text-xs text-slate-500">Loading AI inspection report and image region overlays...</div>';

    const req = ((typeof state !== 'undefined' && state.bookRequests) || []).find(b => b.id === reqId);
    let verif = null;
    if (window.supabase) {
      const { data } = await window.supabase.from('book_verifications').select('*').eq('request_id', reqId).maybeSingle();
      verif = data;
    }
    const esc = S().escapeHtml;
    const defects = verif?.detected_defects || [];
    const imgs = (req?.book_images || []);
    const score = verif?.condition_score ?? req?.ai_condition_score;
    const cat = verif?.condition_category ?? req?.ai_condition_category;
    const payoutPct = verif?.payout_percentage ?? req?.ai_payout_percentage;
    const estAmt = verif?.estimated_seller_amount ?? req?.ai_estimated_amount ?? req?.total_estimated_payout;
    const fraudSigs = verif?.fraud_signals || [];

    body.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div class="bg-slate-50 p-2.5 rounded-lg border"><div class="text-[10px] text-slate-500">SCORE</div><div class="text-lg font-black">${score ?? '-'} / 100</div></div>
        <div class="bg-slate-50 p-2.5 rounded-lg border"><div class="text-[10px] text-slate-500">CATEGORY</div><div class="text-sm font-black text-emerald-800">${esc(cat || req?.book_condition || '-')}</div></div>
        <div class="bg-slate-50 p-2.5 rounded-lg border"><div class="text-[10px] text-slate-500">PAYOUT % RULE</div><div class="text-sm font-black text-indigo-800">${payoutPct ?? req?.max_valuation_pct ?? '-'}%</div></div>
        <div class="bg-slate-50 p-2.5 rounded-lg border"><div class="text-[10px] text-slate-500">EST. SELLER AMT</div><div class="text-sm font-black text-amber-700">${estAmt != null ? '₹' + estAmt : 'Verify Ref Value'}</div></div>
      </div>

      ${fraudSigs.length > 0 ? `
        <div class="bg-rose-50 border border-rose-300 p-3 rounded-lg text-rose-950">
          <strong>Suspicious Screening Flags:</strong> ${esc(fraudSigs.map(s => s.reason).join('; '))}
        </div>
      ` : ''}

      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
        ${imgs.length === 0 ? '<div class="col-span-full text-slate-500">No photographs attached.</div>' : imgs.map(im => {
          const viewDefects = defects.filter(d => d.view === im.image_type && Array.isArray(d.region_box_pct));
          return `
            <div class="border rounded-lg p-2 bg-slate-50 space-y-1">
              <div class="text-[10px] font-bold uppercase text-slate-600">${esc(im.image_type)}${im.is_live_camera ? ' • Live Cam' : ''}</div>
              <div class="relative w-full h-36 bg-slate-200 rounded overflow-hidden">
                <img src="${im.image_url}" alt="${esc(im.image_type)}" class="w-full h-full object-contain" />
                ${viewDefects.map(vd => {
                  const [x, y, w, h] = vd.region_box_pct;
                  return `<div title="${esc(vd.label)} (${vd.severity})" style="position:absolute;left:${x}%;top:${y}%;width:${w}%;height:${h}%;border:2px solid #e11d48;background:rgba(225,29,72,0.12);pointer-events:auto;"></div>`;
                }).join('')}
              </div>
              ${viewDefects.length > 0 ? `<div class="text-[10px] text-rose-700 font-semibold">${esc(viewDefects.map(d => d.label).join(', '))}</div>` : '<div class="text-[10px] text-emerald-700">No overlay boxes flagged</div>'}
            </div>
          `;
        }).join('')}
      </div>

      <div class="bg-white border rounded-lg p-3 space-y-1">
        <div class="font-bold text-slate-800">Detailed Defect &amp; Limitation Breakdown</div>
        ${defects.length === 0 ? '<div class="text-emerald-700">No significant visible defects detected.</div>' : `<ul class="list-disc pl-4 space-y-0.5">${defects.map(d => `<li><strong>${esc(d.label)}</strong> — Severity: ${esc(d.severity)} (${d.confidence}% conf) on ${esc(d.view)}</li>`).join('')}</ul>`}
        ${verif?.admin_decision ? `<div class="mt-2 p-2 rounded bg-blue-50 text-blue-900"><strong>Admin Decision (${esc(verif.admin_decision)}):</strong> ${esc(verif.admin_decision_reason || '')}</div>` : ''}
      </div>
    `;
  }

  function openStallInspectionModal(reqId) {
    const req = (typeof state !== 'undefined' && state.bookRequests || []).find(b => b.id === reqId);
    if (!req) return;
    document.getElementById('inspect-req-id').value = reqId;
    document.getElementById('inspect-book-title').textContent = `${req.title} (${req.request_number})`;
    document.getElementById('inspect-ai-summary').textContent = req.ai_condition_category
      ? `AI Condition: ${req.ai_condition_category} (${req.ai_condition_score ?? '-'}/100 • Payout ${req.ai_payout_percentage ?? '-'}% = ₹${req.ai_estimated_amount ?? '-'}) — ${req.ai_confidence_score ?? req.ai_condition_confidence ?? 0}% confidence. Issues: ${(req.ai_detected_issues || []).join(', ') || 'None'}`
      : req.ai_condition_grade
        ? `AI Grade ${req.ai_condition_grade} (${req.ai_condition_label || ''}) — ${req.ai_condition_confidence || 0}% confidence. Issues: ${(req.ai_detected_issues || []).join(', ')}`
        : `Seller note: ${req.book_condition} (No AI score attached yet)`;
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
    lastScrapClassification = null;
    document.querySelectorAll('[id^="cam-badge-"]').forEach(el => el.classList.add('hidden'));
    const rp = document.getElementById('book-verification-report-panel');
    if (rp) {
      rp.innerHTML = '';
      rp.classList.add('hidden');
    }
    const sp = document.getElementById('scrap-ai-classification-panel');
    if (sp) {
      sp.innerHTML = '';
      sp.classList.add('hidden');
    }
  }

  return {
    AI_TIER_PAYOUT_MAP,
    gatherSubmissionImageSlots,
    openLiveCameraCapture,
    stopLiveCamera,
    captureLiveCameraFrame,
    runFullBookVerificationPreview,
    classifyUploadedScrapPhoto,
    getLastScrapClassification,
    acceptOrDisputeAiEstimate,
    submitSellerAiFlagAppeal,
    openAiInspectionDetailModal,
    uploadToStorageBucket,
    buildExplainableValuation,
    openStallInspectionModal,
    submitStallInspection,
    getLastReport,
    resetCapturedState
  };
})();
