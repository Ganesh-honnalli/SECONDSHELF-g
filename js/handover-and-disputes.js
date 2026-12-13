// ====================================================================
// SECOND SHELF - OTP-Based Book Handover & Immutable Dispute Evidence
// ====================================================================

window.SecondShelfHandover = (function () {
  const S = () => window.SecondShelfSecurity;

  async function callHandoverOtpRpcOrEdge(action, transactionId, extra = {}) {
    if (!window.supabase) return { success: false, error: 'Database unavailable' };

    // 1. Try Supabase RPC directly (works cleanly on static GitHub Pages & local)
    try {
      let rpcName = '';
      const params = { p_transaction_id: transactionId };
      if (action === 'generate') {
        rpcName = 'generate_handover_otp';
        params.p_ttl_minutes = extra.ttl_minutes || 15;
      } else if (action === 'verify_owner') {
        rpcName = 'verify_handover_otp_by_owner';
        params.p_otp = extra.otp || '';
      } else if (action === 'confirm_seller') {
        rpcName = 'confirm_handover_by_seller';
      }
      const { data, error } = await window.supabase.rpc(rpcName, params);
      if (!error && data) return data;
    } catch (e) {}

    // 2. Fallback to Edge Function handover-otp
    try {
      const { data, error } = await window.supabase.functions.invoke('handover-otp', {
        body: { action, transaction_id: transactionId, ...extra }
      });
      if (!error && data) return data;
    } catch (e) {}

    // 3. Fallback to authenticated local server endpoint (/api/handover-otp) if running locally
    try {
      const { data: { session } } = await window.supabase.auth.getSession();
      const res = await fetch('/api/handover-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {})
        },
        body: JSON.stringify({ action, transaction_id: transactionId, ...extra })
      });
      if (res.ok) return await res.json();
    } catch (e) {}

    return { success: false, error: 'OTP RPC/Edge Function unavailable. Apply migration 20261213_04_otp_handover_and_disputes.sql first.' };
  }

  function findTransactionForBookRequest(reqIdOrTrxId) {
    return ((typeof state !== 'undefined' && state.transactions) || []).find(
      t => t.id === reqIdOrTrxId || t.request_id === reqIdOrTrxId
    );
  }

  async function sellerGenerateHandoverOtp(reqIdOrTrxId) {
    const trx = findTransactionForBookRequest(reqIdOrTrxId);
    if (!trx) {
      if (typeof showToast === 'function') showToast('Accepted transaction record not found yet. Please refresh.', 'error');
      return;
    }
    const res = await callHandoverOtpRpcOrEdge('generate', trx.id, { ttl_minutes: 15 });
    if (!res?.success) {
      if (typeof showToast === 'function') showToast(res?.error || 'Could not generate handover OTP.', 'error');
      return;
    }

    const codeEl = document.getElementById('seller-otp-code-display');
    const expEl = document.getElementById('seller-otp-expiry-display');
    const trxEl = document.getElementById('seller-otp-trx-id');
    if (codeEl) codeEl.textContent = res.otp;
    if (expEl) expEl.textContent = `Valid until ${new Date(res.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Single-use, max 5 tries)`;
    if (trxEl) trxEl.value = trx.id;
    document.getElementById('modal-seller-handover-otp')?.classList.remove('hidden');

    if (typeof showToast === 'function') showToast('Handover OTP generated! Share it with the stall owner only during physical handover.', 'success');
    if (typeof refreshRequestsAndOffers === 'function') await refreshRequestsAndOffers();
  }

  function openOwnerOtpVerifyModal(reqIdOrTrxId) {
    const trx = findTransactionForBookRequest(reqIdOrTrxId);
    if (!trx) {
      if (typeof showToast === 'function') showToast('Transaction record not found. Refresh and retry.', 'error');
      return;
    }
    document.getElementById('owner-verify-otp-trx-id').value = trx.id;
    document.getElementById('owner-verify-otp-input').value = '';
    const errBox = document.getElementById('owner-otp-error-box');
    if (errBox) errBox.classList.add('hidden');
    document.getElementById('modal-owner-verify-otp')?.classList.remove('hidden');
  }

  async function submitOwnerOtpVerification(event) {
    if (event) event.preventDefault();
    const trxId = document.getElementById('owner-verify-otp-trx-id')?.value;
    const otp = document.getElementById('owner-verify-otp-input')?.value?.trim();
    const errBox = document.getElementById('owner-otp-error-box');
    if (errBox) errBox.classList.add('hidden');

    const res = await callHandoverOtpRpcOrEdge('verify_owner', trxId, { otp });
    if (!res?.success) {
      if (errBox) {
        errBox.textContent = res?.error || 'OTP verification failed.';
        errBox.classList.remove('hidden');
      }
      return;
    }

    document.getElementById('modal-owner-verify-otp')?.classList.add('hidden');
    if (typeof showToast === 'function') showToast(res.message || 'Handover OTP verified! Waiting for seller handover confirmation.', 'success');
    if (typeof refreshRequestsAndOffers === 'function') await refreshRequestsAndOffers();
  }

  async function sellerConfirmPhysicalHandover(reqIdOrTrxId) {
    const trx = findTransactionForBookRequest(reqIdOrTrxId);
    if (!trx) return;
    const res = await callHandoverOtpRpcOrEdge('confirm_seller', trx.id);
    if (!res?.success) {
      if (typeof showToast === 'function') showToast(res?.error || 'Book stall must verify the handover OTP first.', 'warning');
      return;
    }
    if (typeof showToast === 'function') showToast('Physical handover confirmed by both parties! Proceed to payment confirmation.', 'success');
    if (typeof refreshRequestsAndOffers === 'function') await refreshRequestsAndOffers();
  }

  async function captureImmutableDisputeEvidence(complaintId, refNum, disputeReason) {
    if (!window.supabase || !complaintId) return;
    const allBooks = (typeof state !== 'undefined' && state.bookRequests) || [];
    const allScrap = (typeof state !== 'undefined' && state.wasteRequests) || [];
    const allTrx = (typeof state !== 'undefined' && state.transactions) || [];

    const trx = allTrx.find(t => t.id === refNum || t.transaction_number === refNum || t.request_id === refNum);
    const reqId = trx?.request_id || refNum;
    const bookReq = allBooks.find(b => b.id === reqId || b.request_number === refNum);
    const scrapReq = allScrap.find(r => r.id === reqId || r.request_number === refNum);
    const reqType = bookReq ? 'book' : 'scrap';
    const targetReq = bookReq || scrapReq;
    if (!targetReq) return;

    const photos = (targetReq.book_images || targetReq.scrap_images || []).map(p => ({
      image_url: p.image_url,
      image_type: p.image_type || 'photo',
      is_live_camera: Boolean(p.is_live_camera),
      sha256_hash: p.sha256_hash || null
    }));

    let otpEvents = [];
    if (trx?.id) {
      try {
        const { data } = await window.supabase.from('handover_events').select('*').eq('transaction_id', trx.id);
        otpEvents = data || [];
      } catch (e) {}
    }

    await window.supabase.from('dispute_evidence').insert([{
      complaint_id: complaintId,
      transaction_id: trx?.id || null,
      request_type: reqType,
      request_id: targetReq.id,
      seller_details_snapshot: {
        request_number: targetReq.request_number,
        title: targetReq.title || targetReq.paper_type,
        author: targetReq.author || null,
        isbn: targetReq.isbn || null,
        original_price: targetReq.original_price || null,
        declared_condition: targetReq.book_condition || null,
        estimated_weight_kg: targetReq.estimated_weight_kg || null
      },
      original_photos_snapshot: photos,
      ai_assessment_snapshot: {
        ai_condition_grade: targetReq.ai_condition_grade || null,
        ai_condition_confidence: targetReq.ai_condition_confidence || null,
        ai_detected_issues: targetReq.ai_detected_issues || []
      },
      stall_inspection_snapshot: {
        stall_final_condition: targetReq.stall_final_condition || null,
        stall_inspection_notes: targetReq.stall_inspection_notes || null,
        stall_overrode_ai: Boolean(targetReq.stall_overrode_ai)
      },
      agreed_price: trx?.agreed_amount || targetReq.total_estimated_payout || targetReq.final_amount || null,
      handover_status: targetReq.status,
      otp_audit_snapshot: otpEvents,
      dispute_reason: disputeReason
    }]);
  }

  return {
    sellerGenerateHandoverOtp,
    openOwnerOtpVerifyModal,
    submitOwnerOtpVerification,
    sellerConfirmPhysicalHandover,
    captureImmutableDisputeEvidence
  };
})();
