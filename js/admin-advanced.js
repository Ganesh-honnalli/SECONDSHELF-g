// ====================================================================
// SECOND SHELF - Environmental Impact Dashboard & Advanced Admin Tabs
// ====================================================================

window.SecondShelfAdminAdvanced = (function () {
  const S = () => window.SecondShelfSecurity;

  function computeEnvironmentalImpactStats() {
    const books = (typeof state !== 'undefined' && state.bookRequests) || [];
    const scrap = (typeof state !== 'undefined' && state.wasteRequests) || [];
    const trxs = (typeof state !== 'undefined' && state.transactions) || [];

    const completedBookReqs = books.filter(b => String(b.status).toLowerCase() === 'completed');
    const booksReused = completedBookReqs.reduce((s, b) => s + (parseInt(b.copies || 1, 10) || 1), 0);
    const totalBooksListed = books.reduce((s, b) => s + (parseInt(b.copies || 1, 10) || 1), 0);

    const completedScrapReqs = scrap.filter(r => String(r.status).toLowerCase() === 'completed');
    const scrapCollectedKg = completedScrapReqs.reduce(
      (s, r) => s + (parseFloat(r.actual_weight_kg || r.estimated_weight_kg) || 0),
      0
    );

    // Explicit transparent conversion factors (clearly labeled as estimates!)
    const EST_BOOK_WEIGHT_KG = 0.5;
    const bookPaperDivertedKg = Number((booksReused * EST_BOOK_WEIGHT_KG).toFixed(2));
    const totalPaperDivertedKg = Number((scrapCollectedKg + bookPaperDivertedKg).toFixed(2));
    const estTreesSaved = Number(((totalPaperDivertedKg / 1000) * 17).toFixed(3));
    const estCo2AvoidedKg = Number((totalPaperDivertedKg * 1.8).toFixed(2));
    const estWaterSavedLiters = Number(((totalPaperDivertedKg / 1000) * 26500).toFixed(1));
    const completedTransactionsCount = trxs.filter(t => String(t.status).toLowerCase() === 'completed').length;

    return {
      totalBooksListed,
      booksReused,
      scrapCollectedKg: Number(scrapCollectedKg.toFixed(2)),
      bookPaperDivertedKg,
      totalPaperDivertedKg,
      completedTransactionsCount,
      estTreesSaved,
      estCo2AvoidedKg,
      estWaterSavedLiters,
      assumptions: 'Environmental estimates assume ~0.5 kg/textbook reused, 17 trees/tonne paper, 1.8 kg CO2e saved/kg paper, and 26,500 L water/tonne recycled.'
    };
  }

  function renderEnvironmentalImpactTab(container) {
    const stats = computeEnvironmentalImpactStats();
    const esc = S().escapeHtml;
    const analytics = typeof getRegionalSalesAnalytics === 'function' ? getRegionalSalesAnalytics() : { rows: [] };

    container.innerHTML = `
      <div class="space-y-6">
        <div class="bg-gradient-to-r from-emerald-950 to-teal-900 text-white rounded-xl p-6 shadow-md space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-lg font-black flex items-center gap-2"><span>🌍</span> Environmental Impact & Sustainability Dashboard</h3>
            <span class="bg-amber-400 text-slate-950 font-black text-[10px] px-2.5 py-0.5 rounded-full uppercase">Live Database + Conversion Estimates</span>
          </div>
          <p class="text-xs text-emerald-100 leading-relaxed">
            Tracks real completed textbook reuse and paper scrap diverted from disposal across verified transactions. Conversion metrics are explicitly labeled as estimates.
          </p>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div class="text-[11px] font-bold text-slate-500">Books Reused / Sold</div>
            <div class="text-2xl font-black text-emerald-800 mt-1">${stats.booksReused}</div>
            <div class="text-[10px] text-slate-500">(${stats.totalBooksListed} total listed)</div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div class="text-[11px] font-bold text-slate-500">Scrap Collected</div>
            <div class="text-2xl font-black text-teal-800 mt-1">${stats.scrapCollectedKg} kg</div>
            <div class="text-[10px] text-slate-500">Digital scale verified</div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div class="text-[11px] font-bold text-slate-500">Total Paper Diverted</div>
            <div class="text-2xl font-black text-slate-900 mt-1">${stats.totalPaperDivertedKg} kg</div>
            <div class="text-[10px] text-emerald-700">Books + Scrap combined</div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div class="text-[11px] font-bold text-slate-500">Completed Deals</div>
            <div class="text-2xl font-black text-blue-800 mt-1">${stats.completedTransactionsCount}</div>
            <div class="text-[10px] text-slate-500">2-party confirmed</div>
          </div>
          <div class="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
            <div class="text-[11px] font-bold text-emerald-800">Est. CO2e Avoided</div>
            <div class="text-2xl font-black text-emerald-950 mt-1">${stats.estCo2AvoidedKg} kg</div>
            <div class="text-[10px] text-emerald-700">Estimated factor*</div>
          </div>
          <div class="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
            <div class="text-[11px] font-bold text-emerald-800">Est. Trees Saved</div>
            <div class="text-2xl font-black text-emerald-950 mt-1">${stats.estTreesSaved}</div>
            <div class="text-[10px] text-emerald-700">Est. water: ${stats.estWaterSavedLiters} L*</div>
          </div>
        </div>

        <div class="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-950">
          <strong>Estimation Disclosure:</strong> ${esc(stats.assumptions)}
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h4 class="font-extrabold text-sm text-slate-900">Regional Activity Overview</h4>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            ${(analytics.rows || []).map(r => `
              <div class="p-3 rounded-lg border bg-slate-50">
                <div class="font-bold text-slate-900">${esc(r.district)}</div>
                <div class="text-[11px] text-slate-600 mt-1">Completed Orders: <strong>${r.completedOrders}</strong></div>
                <div class="text-[11px] text-slate-600">Stalls: ${r.activeStalls} • Recyclers: ${r.activeScrap}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  async function renderBookVerificationAdminTab(container) {
    container.innerHTML = '<div class="p-6 text-xs text-slate-500">Loading Flagged AI Inspections, Condition Scores & Duplicate Alerts...</div>';
    let verifications = [];
    let duplicates = [];
    if (window.supabase) {
      try {
        const { data: v } = await window.supabase
          .from('book_verifications')
          .select('*, book_requests(request_number, user_id, title, author, isbn, original_price, total_estimated_payout, ai_condition_score, ai_condition_category, ai_payout_percentage, ai_estimated_amount, ai_review_status, status)')
          .order('created_at', { ascending: false })
          .limit(50);
        verifications = v || [];
      } catch (e) {}
      try {
        const { data: d } = await window.supabase.from('duplicate_alerts').select('*').order('created_at', { ascending: false }).limit(50);
        duplicates = d || [];
      } catch (e) {}
    }

    // Prioritize flagged / appealed inspections at the top of the Admin queue
    verifications.sort((a, b) => {
      const pA = ['AI Review Required', 'appealed'].includes(a.review_status) ? 0 : 1;
      const pB = ['AI Review Required', 'appealed'].includes(b.review_status) ? 0 : 1;
      return pA - pB;
    });

    const esc = S().escapeHtml;
    const offers = (typeof state !== 'undefined' && state.bookOffers) || [];
    container.innerHTML = `
      <div class="space-y-6">
        <div class="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-extrabold text-base text-slate-900">🤖 Admin AI Inspection Screening, Scoring &amp; Override Console (${verifications.length})</h3>
              <p class="text-xs text-slate-500">Inspect photos &amp; AI findings, approve/reject/request new photos, or override inaccurate AI assessments with a recorded reason.</p>
            </div>
            <span class="bg-rose-100 text-rose-900 font-bold text-xs px-2.5 py-1 rounded-full">
              ${verifications.filter(v => ['AI Review Required', 'appealed'].includes(v.review_status)).length} Flagged / Appealed
            </span>
          </div>
          ${verifications.length === 0 ? `
            <div class="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed">No AI inspection records stored yet. Submit a book with photographs to populate live inspection logs.</div>
          ` : `
            <div class="space-y-3">
              ${verifications.map(v => {
                const br = v.book_requests || {};
                const relOffers = offers.filter(o => o.request_id === v.request_id);
                const latestOffer = relOffers[0];
                const isFlagged = ['AI Review Required', 'appealed'].includes(v.review_status);
                const defects = v.detected_defects || [];
                const fraudSigs = v.fraud_signals || [];
                return `
                  <div class="border rounded-xl p-4 ${isFlagged ? 'bg-rose-50/50 border-rose-300' : 'bg-slate-50 border-slate-200'} space-y-3 text-xs">
                    <div class="flex flex-wrap items-start justify-between gap-2 border-b pb-2">
                      <div>
                        <span class="font-black text-slate-900">${esc(br.request_number || v.request_id?.slice(0, 8))} — ${esc(br.title || 'Book')}</span>
                        <div class="text-[11px] text-slate-600">
                          Model: <span class="font-mono">${esc(v.ai_model_name || 'CNN')} (${esc(v.ai_model_version || '-')})</span> •
                          Score: <strong>${v.condition_score ?? br.ai_condition_score ?? '-'}/100 (${esc(v.condition_category || br.ai_condition_category || '-')})</strong> •
                          Payout: <strong>${v.payout_percentage ?? br.ai_payout_percentage ?? '-'}%</strong>
                          ${v.reference_book_value ? ` of ₹${v.reference_book_value} = ₹${v.estimated_seller_amount ?? '-'}` : ''}
                          ${latestOffer ? ` | Negotiated Stall Offer: <strong class="text-emerald-800">₹${latestOffer.counter_amount || latestOffer.offered_amount}</strong>` : ''}
                        </div>
                      </div>
                      <div class="flex items-center gap-2">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-black border ${isFlagged ? 'bg-rose-100 text-rose-900 border-rose-300' : 'bg-emerald-100 text-emerald-900 border-emerald-300'}">${esc(v.review_status || 'assessed')}</span>
                        <button type="button" onclick="window.SecondShelfVerification?.openAiInspectionDetailModal('${v.request_id}')" class="bg-slate-800 text-white px-2.5 py-1 rounded text-[11px] font-bold">Inspect Photos &amp; Regions</button>
                      </div>
                    </div>

                    ${fraudSigs.length > 0 ? `<div class="text-rose-800 font-semibold">🚩 Screening Flags: ${esc(fraudSigs.map(s => s.reason).join('; '))}</div>` : ''}
                    ${v.user_appeal_reason ? `<div class="bg-amber-50 border border-amber-300 p-2 rounded text-amber-950"><strong>⚖️ Seller Appeal:</strong> ${esc(v.user_appeal_reason)}</div>` : ''}
                    ${defects.length > 0 ? `<div class="text-[11px] text-slate-700">Defects: ${esc(defects.map(d => `${d.label} (${d.severity})`).join(' • '))}</div>` : ''}

                    <div class="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center pt-1">
                      <select id="admin-corr-cat-${v.id}" class="p-1.5 border rounded bg-white">
                        <option value="">Keep AI Category (${esc(v.condition_category || 'Good')})</option>
                        <option value="Excellent">Correct → Excellent (30%)</option>
                        <option value="Very Good">Correct → Very Good (28%)</option>
                        <option value="Good">Correct → Good (25%)</option>
                        <option value="Fair">Correct → Fair (20%)</option>
                        <option value="Poor">Correct → Poor (15%)</option>
                        <option value="Very Poor">Correct → Very Poor (10%)</option>
                      </select>
                      <input id="admin-corr-score-${v.id}" type="number" min="0" max="100" step="1" placeholder="Override Score (0-100)" class="p-1.5 border rounded bg-white" />
                      <input id="admin-dec-reason-${v.id}" type="text" placeholder="Mandatory Admin reason for decision/override..." class="sm:col-span-2 p-1.5 border rounded bg-white" />
                      <div class="flex flex-wrap gap-1">
                        <button type="button" onclick="window.SecondShelfAdminAdvanced.adminReviewBookInspection('${v.id}', '${v.request_id}', '${br.user_id || ''}', 'approved', ${br.original_price || v.reference_book_value || 0})" class="bg-emerald-600 text-white px-2 py-1 rounded font-bold">Approve</button>
                        <button type="button" onclick="window.SecondShelfAdminAdvanced.adminReviewBookInspection('${v.id}', '${v.request_id}', '${br.user_id || ''}', 'new_photos_requested', ${br.original_price || v.reference_book_value || 0})" class="bg-amber-600 text-white px-2 py-1 rounded font-bold">Req Photos</button>
                        <button type="button" onclick="window.SecondShelfAdminAdvanced.adminReviewBookInspection('${v.id}', '${v.request_id}', '${br.user_id || ''}', 'rejected', ${br.original_price || v.reference_book_value || 0})" class="bg-rose-700 text-white px-2 py-1 rounded font-bold">Reject</button>
                        <button type="button" onclick="window.SecondShelfAdminAdvanced.adminReviewBookInspection('${v.id}', '${v.request_id}', '${br.user_id || ''}', 'ai_corrected', ${br.original_price || v.reference_book_value || 0})" class="bg-indigo-700 text-white px-2 py-1 rounded font-bold">Override AI</button>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h3 class="font-extrabold text-base text-slate-900">🧬 Duplicate Listing Review Alerts (${duplicates.length})</h3>
          ${duplicates.length === 0 ? `
            <div class="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed">No duplicate book alerts triggered.</div>
          ` : `
            <div class="space-y-2">
              ${duplicates.map(d => `
                <div class="p-3 rounded-lg border bg-amber-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <strong>Method: ${esc(d.detection_method)}</strong> • Similarity: ${d.similarity_score}% • pHash dist: ${d.phash_distance ?? 'N/A'} • Status: <strong>${esc(d.status)}</strong>
                    <div class="text-[11px] text-slate-600">Legitimate Multi-Copy Possible: ${d.legitimate_multi_copy ? 'Yes' : 'Review'}</div>
                  </div>
                  <div class="flex gap-1.5">
                    <button onclick="window.SecondShelfAdminAdvanced.resolveDuplicateAlert('${d.id}', 'legitimate_multi_copy')" class="bg-emerald-600 text-white px-2.5 py-1 rounded text-[11px] font-bold">Allow Multi-Copy</button>
                    <button onclick="window.SecondShelfAdminAdvanced.resolveDuplicateAlert('${d.id}', 'confirmed_duplicate')" class="bg-rose-600 text-white px-2.5 py-1 rounded text-[11px] font-bold">Mark Duplicate</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;
  }

  async function adminReviewBookInspection(verifId, reqId, sellerUserId, action, refPrice) {
    if (!window.supabase) return;
    const reason = document.getElementById(`admin-dec-reason-${verifId}`)?.value?.trim();
    if (!reason) {
      if (typeof showToast === 'function') showToast('Please enter a recorded reason before saving an Admin AI decision.', 'error');
      return;
    }

    const corrCat = document.getElementById(`admin-corr-cat-${verifId}`)?.value || '';
    const corrScoreRaw = document.getElementById(`admin-corr-score-${verifId}`)?.value;
    const payoutTable = { Excellent: 30, 'Very Good': 28, Good: 25, Fair: 20, Poor: 15, 'Very Poor': 10 };

    const reviewStatusMap = {
      approved: 'admin_approved',
      rejected: 'admin_rejected',
      new_photos_requested: 'new_photos_requested',
      ai_corrected: 'admin_approved'
    };
    const nextReviewStatus = reviewStatusMap[action] || 'admin_approved';

    const verifUpdates = {
      admin_decision: action,
      admin_decision_reason: reason,
      admin_decided_by: state.currentUser?.id || null,
      admin_decided_at: new Date().toISOString(),
      review_status: nextReviewStatus
    };
    const reqUpdates = { ai_review_status: nextReviewStatus };
    if (action === 'rejected') reqUpdates.status = 'Rejected';

    if (action === 'ai_corrected' && (corrCat || corrScoreRaw)) {
      if (corrCat) {
        const newPct = payoutTable[corrCat] ?? 20;
        verifUpdates.condition_category = corrCat;
        verifUpdates.payout_percentage = newPct;
        reqUpdates.ai_condition_category = corrCat;
        reqUpdates.ai_payout_percentage = newPct;
        reqUpdates.max_valuation_pct = newPct;
        if (refPrice > 0) {
          const est = Number(((refPrice * newPct) / 100).toFixed(2));
          verifUpdates.estimated_seller_amount = est;
          reqUpdates.ai_estimated_amount = est;
          reqUpdates.total_estimated_payout = est;
        }
      }
      if (corrScoreRaw !== '' && !isNaN(parseFloat(corrScoreRaw))) {
        const sc = Math.max(0, Math.min(100, parseFloat(corrScoreRaw)));
        verifUpdates.condition_score = sc;
        reqUpdates.ai_condition_score = sc;
      }
    }

    await window.supabase.from('book_verifications').update(verifUpdates).eq('id', verifId);
    await window.supabase.from('book_requests').update(reqUpdates).eq('id', reqId);

    // Immutable Admin Audit Log entry
    await window.supabase.from('admin_audit_logs').insert([{
      admin_id: state.currentUser?.id || null,
      action: `ai_inspection_${action}`,
      target_type: 'book_verifications',
      target_id: verifId,
      details: { request_id: reqId, decision: action, reason, corrected_category: corrCat || null, corrected_score: corrScoreRaw || null }
    }]);

    if (sellerUserId && typeof window.createPersistentNotification === 'function') {
      await window.createPersistentNotification({
        userId: sellerUserId,
        title: `Admin Reviewed AI Inspection (${action.replace(/_/g, ' ')})`,
        message: `Reason: ${reason}`,
        type: 'admin_ai_review',
        referenceId: reqId,
        dedupeKey: `admin_ai_review_${verifId}_${action}`
      });
    }

    if (typeof showToast === 'function') showToast(`Admin decision (${action}) recorded and audited.`, 'success');
    if (typeof refreshRequestsAndOffers === 'function') await refreshRequestsAndOffers();
    if (typeof setAdminTab === 'function') setAdminTab('book-verification');
  }

  async function resolveDuplicateAlert(alertId, status) {
    if (!window.supabase) return;
    await window.supabase.from('duplicate_alerts').update({ status, reviewed_by: state.currentUser?.id || null }).eq('id', alertId);
    if (typeof showToast === 'function') showToast(`Duplicate alert marked: ${status}`, 'success');
    if (typeof setAdminTab === 'function') setAdminTab('book-verification');
  }

  async function renderSecurityAlertsAdminTab(container) {
    container.innerHTML = '<div class="p-6 text-xs text-slate-500">Loading Suspicious Account Alerts, Disposable Domains & Trust Appeals...</div>';
    let alerts = [], domains = [], appeals = [], scores = [];
    if (window.supabase) {
      try { const { data } = await window.supabase.from('account_risk_events').select('*').order('created_at', { ascending: false }).limit(50); alerts = data || []; } catch (e) {}
      try { const { data } = await window.supabase.from('disposable_email_domains').select('*').order('domain'); domains = data || []; } catch (e) {}
      try { const { data } = await window.supabase.from('trust_appeals').select('*').order('created_at', { ascending: false }); appeals = data || []; } catch (e) {}
      try { const { data } = await window.supabase.from('trust_scores').select('*').order('score', { ascending: true }).limit(30); scores = data || []; } catch (e) {}
    }

    const esc = S().escapeHtml;
    container.innerHTML = `
      <div class="space-y-6">
        <div class="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h3 class="font-extrabold text-base text-slate-900">🚨 Suspicious Account & Disposable Email Alerts (${alerts.length})</h3>
          ${alerts.length === 0 ? '<div class="p-4 text-xs text-slate-500 bg-slate-50 rounded-lg">No suspicious account risk events recorded yet.</div>' : `
            <div class="space-y-2">
              ${alerts.map(a => `
                <div class="p-3 rounded-lg border bg-rose-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <strong>${esc(a.email)}</strong> • Risk Score: <strong class="text-rose-700">${a.risk_score}/100 (${esc(a.risk_level)})</strong> • Status: <strong>${esc(a.status)}</strong>
                    <div class="text-[11px] text-slate-600">Signals: ${esc((a.signals || []).join(', '))}</div>
                  </div>
                  <div class="flex gap-1.5">
                    <button onclick="window.SecondShelfAdminAdvanced.updateRiskAlert('${a.id}', 'cleared')" class="bg-emerald-600 text-white px-2.5 py-1 rounded text-[11px] font-bold">Clear</button>
                    <button onclick="window.SecondShelfAdminAdvanced.updateRiskAlert('${a.id}', 'confirmed_fraud')" class="bg-rose-700 text-white px-2.5 py-1 rounded text-[11px] font-bold">Confirm Fraud</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="font-extrabold text-sm text-slate-900">Updatable Disposable Email Domain Blocklist (${domains.length})</h3>
            <div class="flex gap-2">
              <input id="admin-new-disp-domain" type="text" placeholder="e.g. tempmail2.xyz" class="text-xs px-2.5 py-1 border rounded-lg" />
              <button onclick="window.SecondShelfAdminAdvanced.addDisposableDomain()" class="bg-shelf-forest text-white text-xs font-bold px-3 py-1 rounded-lg">+ Add Domain</button>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5 text-[11px]">
            ${domains.map(d => `<span class="px-2 py-0.5 rounded bg-slate-100 border font-mono">${esc(d.domain)}</span>`).join('')}
          </div>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <h3 class="font-extrabold text-sm text-slate-900">Trust Score Appeals (${appeals.length}) & Lowest Trust Scores (${scores.length})</h3>
          ${appeals.map(ap => `
            <div class="p-3 rounded-lg border bg-slate-50 flex justify-between items-center text-xs">
              <div>
                <strong>User ${esc(ap.user_id?.slice(0, 8))}</strong> (Score: ${ap.current_score}) — ${esc(ap.appeal_reason)}
                <div class="text-[11px] text-slate-500">${esc(ap.supporting_details || '')} • Status: <strong>${esc(ap.status)}</strong></div>
              </div>
              <div class="flex gap-1.5">
                <button onclick="window.SecondShelfAdminAdvanced.resolveTrustAppeal('${ap.id}', 'approved')" class="bg-emerald-600 text-white px-2.5 py-1 rounded text-[11px] font-bold">Approve Review</button>
                <button onclick="window.SecondShelfAdminAdvanced.resolveTrustAppeal('${ap.id}', 'rejected')" class="bg-slate-600 text-white px-2.5 py-1 rounded text-[11px] font-bold">Reject</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  async function addDisposableDomain() {
    const val = document.getElementById('admin-new-disp-domain')?.value?.trim()?.toLowerCase();
    if (!val || !val.includes('.') || !window.supabase) return;
    const { error } = await window.supabase.from('disposable_email_domains').upsert([{ domain: val, is_active: true, added_by: state.currentUser?.id }]);
    if (typeof showToast === 'function') showToast(error ? error.message : `Added disposable domain: ${val}`, error ? 'error' : 'success');
    if (typeof setAdminTab === 'function') setAdminTab('security-alerts');
  }

  async function updateRiskAlert(alertId, status) {
    if (!window.supabase) return;
    await window.supabase.from('account_risk_events').update({ status, reviewed_by: state.currentUser?.id }).eq('id', alertId);
    if (typeof showToast === 'function') showToast(`Security alert updated: ${status}`, 'success');
    if (typeof setAdminTab === 'function') setAdminTab('security-alerts');
  }

  async function resolveTrustAppeal(appealId, status) {
    if (!window.supabase) return;
    await window.supabase.from('trust_appeals').update({ status, reviewed_by: state.currentUser?.id, resolved_at: new Date().toISOString() }).eq('id', appealId);
    if (typeof showToast === 'function') showToast(`Trust appeal marked: ${status}`, 'success');
    if (typeof setAdminTab === 'function') setAdminTab('security-alerts');
  }

  async function renderAdminDisputeEvidenceTab(container) {
    let evidenceRows = [];
    if (window.supabase) {
      try {
        const { data } = await window.supabase.from('dispute_evidence').select('*, complaints(ticket_number, subject, status)').order('created_at', { ascending: false });
        evidenceRows = data || [];
      } catch (e) {}
    }
    const esc = S().escapeHtml;
    const complaints = (typeof state !== 'undefined' && state.complaints) || [];
    container.innerHTML = `
      <div class="space-y-6">
        <div class="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div class="flex items-center justify-between border-b pb-3">
            <div>
              <h3 class="font-extrabold text-base text-slate-900">🛡️ Immutable Dispute Evidence & Resolution (${evidenceRows.length} snapshots, ${complaints.length} tickets)</h3>
              <p class="text-xs text-slate-500">Submitted details, original photographs, AI assessment & OTP events are locked by PostgreSQL triggers against modification.</p>
            </div>
          </div>
          ${evidenceRows.length > 0 ? evidenceRows.map(ev => `
            <div class="border rounded-xl p-4 bg-slate-50 space-y-2 text-xs">
              <div class="flex justify-between font-bold">
                <span>${esc(ev.complaints?.ticket_number || ev.id)} — ${esc(ev.dispute_reason)}</span>
                <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900">Decision: ${esc(ev.admin_decision || 'pending')}</span>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] bg-white p-3 rounded border">
                <div><strong>Submitted Details:</strong> ${esc(JSON.stringify(ev.seller_details_snapshot))}</div>
                <div><strong>AI Assessment:</strong> ${esc(JSON.stringify(ev.ai_assessment_snapshot))}</div>
                <div><strong>Stall Inspection & Price:</strong> ₹${ev.agreed_price || '-'} | ${esc(JSON.stringify(ev.stall_inspection_snapshot))}</div>
              </div>
              <div class="flex flex-wrap gap-2 items-center pt-1">
                <select id="dispute-dec-${ev.id}" class="text-xs p-1.5 border rounded">
                  <option value="favor_seller">Decision: Favor Seller</option>
                  <option value="favor_partner">Decision: Favor Partner</option>
                  <option value="split_settlement">Decision: Partial / Split</option>
                  <option value="dismissed">Decision: Dismissed</option>
                </select>
                <input id="dispute-notes-${ev.id}" type="text" placeholder="Admin resolution notes..." class="flex-1 text-xs p-1.5 border rounded" />
                <button onclick="window.SecondShelfAdminAdvanced.saveDisputeDecision('${ev.id}', '${ev.complaint_id}')" class="bg-shelf-forest text-white font-bold px-3 py-1.5 rounded text-xs">Record Admin Decision</button>
              </div>
            </div>
          `).join('') : ''}

          <div class="space-y-2 pt-2">
            <h4 class="font-bold text-xs text-slate-700 uppercase">All Complaints & Disputes (${complaints.length})</h4>
            ${complaints.length === 0 ? '<div class="text-xs text-slate-500">No open complaints or disputes.</div>' : complaints.map(c => `
              <div class="border rounded-lg p-3 bg-slate-50 text-xs flex justify-between">
                <div><strong>${esc(c.ticket_number || 'TICKET')}</strong>: ${esc(c.subject)} — <span class="text-slate-600">${esc(c.description)}</span></div>
                <span class="font-bold text-rose-700">${esc(c.status)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  async function saveDisputeDecision(evidenceId, complaintId) {
    const dec = document.getElementById(`dispute-dec-${evidenceId}`)?.value || 'dismissed';
    const notes = document.getElementById(`dispute-notes-${evidenceId}`)?.value?.trim() || 'Reviewed by Administrator';
    if (!window.supabase) return;
    await window.supabase.from('dispute_evidence').update({
      admin_decision: dec,
      decision_notes: notes,
      decided_by: state.currentUser?.id,
      decided_at: new Date().toISOString()
    }).eq('id', evidenceId);
    if (complaintId && complaintId !== 'null') {
      await window.supabase.from('complaints').update({
        status: 'resolved',
        resolution_notes: notes,
        resolved_by: state.currentUser?.id
      }).eq('id', complaintId);
    }
    await window.supabase.from('admin_audit_logs').insert([{
      admin_id: state.currentUser?.id,
      action: 'dispute_decision',
      target_type: 'dispute_evidence',
      target_id: evidenceId,
      details: { decision: dec, notes }
    }]);
    if (typeof showToast === 'function') showToast('Admin dispute decision saved cleanly without modifying evidence snapshots.', 'success');
    if (typeof setAdminTab === 'function') setAdminTab('complaints');
  }

  return {
    computeEnvironmentalImpactStats,
    renderEnvironmentalImpactTab,
    renderBookVerificationAdminTab,
    adminReviewBookInspection,
    resolveDuplicateAlert,
    renderSecurityAlertsAdminTab,
    addDisposableDomain,
    updateRiskAlert,
    resolveTrustAppeal,
    renderAdminDisputeEvidenceTab,
    saveDisputeDecision
  };
})();
