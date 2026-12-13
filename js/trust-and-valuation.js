// ====================================================================
// SECOND SHELF - User/Owner Trust Score Engine, Appeals & Admin Valuation Rules
// ====================================================================

window.SecondShelfTrust = (function () {
  const S = () => window.SecondShelfSecurity;

  async function computeOrFetchTrustScore(userId) {
    if (!userId) return null;
    if (window.supabase) {
      try {
        const { data, error } = await window.supabase.rpc('recompute_user_trust_score', { p_user_id: userId });
        if (!error && data) return data;
      } catch (e) {}
      try {
        const { data: row } = await window.supabase.from('trust_scores').select('*').eq('user_id', userId).maybeSingle();
        if (row) return row;
      } catch (e) {}
    }

    // Deterministic client fallback using existing rule weights (max 100, zero penalty for no history)
    const user = (typeof state !== 'undefined' && state.currentUser?.id === userId) ? state.currentUser : null;
    const isVerified = Boolean(user?.is_verified);
    const hasPhone = Boolean(user?.phone && String(user.phone).trim().length >= 10);
    const completedTx = ((typeof state !== 'undefined' && state.transactions) || []).filter(
      t => (t.user_id === userId || t.partner_user_id === userId) && String(t.status).toLowerCase() === 'completed'
    ).length;
    const cancels = ((typeof state !== 'undefined' && state.bookRequests) || []).filter(
      b => b.user_id === userId && String(b.status).toLowerCase() === 'cancelled'
    ).length;
    const confirmedDisputes = ((typeof state !== 'undefined' && state.complaints) || []).filter(
      c => c.against_user_id === userId && ['resolved', 'confirmed'].includes(String(c.status).toLowerCase())
    ).length;

    const emailPts = isVerified ? 25 : 0;
    const phonePts = hasPhone ? 15 : 0;
    const txPts = Math.min(40, 20 + completedTx * 4); // Neutral 20 pts with zero history
    const consistencyPts = 20;
    const disputePen = confirmedDisputes * 12;
    const cancelPen = cancels > 2 ? (cancels - 2) * 5 : 0;
    const score = Math.max(0, Math.min(100, emailPts + phonePts + txPts + consistencyPts - disputePen - cancelPen));

    return {
      user_id: userId,
      score,
      verified_email_pts: emailPts,
      verified_phone_pts: phonePts,
      completed_tx_pts: txPts,
      consistency_pts: consistencyPts,
      confirmed_dispute_penalty: disputePen,
      cancellation_penalty: cancelPen,
      confirmed_fraud_penalty: 0,
      status: score >= 85 ? 'excellent' : score >= 65 ? 'good' : score >= 40 ? 'caution' : 'restricted',
      risk_indicators: isVerified ? [] : ['Email verification pending'],
      score_reasons: [
        { factor: 'Verified Email (+25 max)', points: emailPts },
        { factor: 'Phone Verification (+15 max)', points: phonePts },
        { factor: 'Transactions (20 neutral + 4/order, max 40)', points: txPts },
        { factor: 'Submitted Info Consistency (+20 max)', points: consistencyPts },
        { factor: 'Confirmed Disputes', points: -disputePen },
        { factor: 'Repeated Cancellations (>2)', points: -cancelPen }
      ]
    };
  }

  function renderTrustScoreWidgetHtml(ts, showAppealBtn = true) {
    if (!ts) return '';
    const esc = S().escapeHtml;
    const badgeColor =
      ts.status === 'excellent' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
      ts.status === 'good' ? 'bg-blue-100 text-blue-900 border-blue-300' :
      ts.status === 'caution' ? 'bg-amber-100 text-amber-900 border-amber-300' :
      'bg-rose-100 text-rose-900 border-rose-300';

    return `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
          <div>
            <h4 class="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
              <span>🛡️</span> Account Trust & Fraud Protection Score
            </h4>
            <p class="text-[11px] text-slate-500">Transparent weighted scoring (max 100). New users with zero history receive zero penalty.</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-2xl font-black text-slate-900">${Number(ts.score).toFixed(0)}<span class="text-xs font-bold text-slate-400">/100</span></span>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${badgeColor}">${esc(ts.status)}</span>
            ${showAppealBtn ? `
              <button onclick="window.SecondShelfTrust.openAppealModal()" class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-1 rounded text-[11px] border">
                Request Review / Appeal
              </button>
            ` : ''}
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
          ${(ts.score_reasons || []).map(r => `
            <div class="p-2 rounded-lg border border-slate-200 bg-slate-50">
              <div class="text-slate-500 truncate" title="${esc(r.factor)}">${esc(r.factor)}</div>
              <div class="font-black mt-0.5 ${Number(r.points) < 0 ? 'text-rose-700' : 'text-emerald-800'}">
                ${Number(r.points) > 0 ? '+' : ''}${r.points}
              </div>
            </div>
          `).join('')}
        </div>

        ${(ts.risk_indicators || []).length > 0 ? `
          <div class="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            <strong>Risk Indicators:</strong> ${esc(ts.risk_indicators.join(' • '))}
          </div>
        ` : ''}
      </div>
    `;
  }

  async function mountDashboardTrustWidget(containerId, userId) {
    const host = document.getElementById(containerId);
    if (!host || !userId) return;
    const ts = await computeOrFetchTrustScore(userId);
    host.innerHTML = renderTrustScoreWidgetHtml(ts, true);
  }

  function openAppealModal() {
    document.getElementById('modal-trust-appeal')?.classList.remove('hidden');
  }

  async function submitTrustAppeal(event) {
    if (event) event.preventDefault();
    const reason = document.getElementById('trust-appeal-reason')?.value?.trim();
    const details = document.getElementById('trust-appeal-details')?.value?.trim();
    if (!reason || !window.supabase || !state?.currentUser) return;

    const ts = await computeOrFetchTrustScore(state.currentUser.id);
    const { error } = await window.supabase.from('trust_appeals').insert([{
      user_id: state.currentUser.id,
      current_score: ts?.score ?? 75,
      appeal_reason: reason,
      supporting_details: details || ''
    }]);

    document.getElementById('modal-trust-appeal')?.classList.add('hidden');
    if (typeof showToast === 'function') {
      showToast(error ? error.message : 'Trust score appeal submitted to Administrator.', error ? 'error' : 'success');
    }
  }

  async function saveValuationRulePercentage(conditionName, pct) {
    const val = parseFloat(pct);
    if (isNaN(val) || val <= 0 || val > 100) {
      if (typeof showToast === 'function') showToast('Percentage must be between 1 and 100.', 'error');
      return;
    }
    if (window.supabase) {
      const { error } = await window.supabase
        .from('valuation_rules')
        .update({ max_percentage: val, updated_at: new Date().toISOString() })
        .eq('condition_name', conditionName);
      if (error) {
        if (typeof showToast === 'function') showToast('Admin RLS error updating rule: ' + error.message, 'error');
        return;
      }
    }
    if (typeof state !== 'undefined' && state.valuationRules) {
      state.valuationRules[conditionName] = val;
    }
    if (typeof showToast === 'function') showToast(`Valuation rule updated: ${conditionName} max ${val}%`, 'success');
  }

  return {
    computeOrFetchTrustScore,
    renderTrustScoreWidgetHtml,
    mountDashboardTrustWidget,
    openAppealModal,
    submitTrustAppeal,
    saveValuationRulePercentage
  };
})();
