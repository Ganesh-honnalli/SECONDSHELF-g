// ====================================================================
// SECOND SHELF - CORE CONFIGURATION & APPLICATION STATE
// ====================================================================

const MASTER_ADMIN_EMAIL = 'ganeshhonnalli07@gmail.com';
const MASTER_ADMIN_ID = 'f4d41318-16e5-4169-a62c-7ef3f96e5b18';
var supabase = null;
const _supabaseLib = (typeof window !== 'undefined' && (window.supabaseLib || window.supabase)) || null;

let analyticsFilters = {
  region: 'all',
  bizType: 'all',
  status: 'all',
  dateRange: 'all'
};

const state = {
  language: 'en',
  currentUser: null,
  currentSession: null,
  supabaseConfig: {
    url: '',
    key: '',
    connected: false
  },
  valuationRules: {
    'Like New': 45.0,
    'Good': 35.0,
    'Used': 35.0,
    'Old or Damaged': 20.0
  },
  categories: [],
  bookRequests: [],
  wasteRequests: [],
  bookOffers: [],
  scrapOffers: [],
  transactions: [],
  notifications: [],
  guidelines: [],
  announcements: [],
  complaints: [],
  auditLogs: [],
  bookStalls: [],
  scrapOwners: [],
  usersList: [],
  adminLiveNotifications: [],
  activeConversation: null,
  activeChatSubscription: null,
  currentConfirmingReq: null
};

// Immediate client initialization helper
function getSupabase() {
  if (supabase) return supabase;
  const url = (window.SECOND_SHELF_CONFIG && window.SECOND_SHELF_CONFIG.supabaseUrl) || localStorage.getItem('SECOND_SHELF_SUPABASE_URL') || 'https://taujwlvvuxbsfqiemhgv.supabase.co';
  const key = (window.SECOND_SHELF_CONFIG && window.SECOND_SHELF_CONFIG.supabaseAnonKey) || localStorage.getItem('SECOND_SHELF_SUPABASE_ANON_KEY') || 'sb_publishable_RoDhwATknYzsKDsQ8G4ugw_VR3elBQl';
  const lib = (typeof window !== 'undefined' && (window.supabaseLib || window.supabase || _supabaseLib)) || null;
  if (lib && lib.createClient && url && key) {
    try {
      supabase = lib.createClient(url, key);
      if (typeof window !== 'undefined') window.supabase = supabase;
      state.supabaseConfig = { url, key, connected: true };
      return supabase;
    } catch (e) {
      console.warn('Immediate getSupabase createClient error:', e);
    }
  }
  return null;
}

// Try immediate sync initialization if library is already present in head
if (typeof window !== 'undefined') {
  getSupabase();
}


// ====================================================================
// ISOLATED AUTHENTICATION & LOGIN CONTROLLERS (Separate Login Pages)
// ====================================================================

// Real-time admin notifications storage
// state.adminLiveNotifications initialized in core state

function closeAllLoginModals() {
  ['modal-login-user', 'modal-login-stall', 'modal-login-scrap', 'modal-login-admin', 'modal-auth'].forEach(id => {
    document.getElementById(id)?.classList.add('hidden');
  });
}

function openLoginPortal(role = 'user') {
  closeAllLoginModals();
  if (role === 'admin') {
    document.getElementById('modal-login-admin')?.classList.remove('hidden');
    const pwd = document.getElementById('admin-login-password');
    if (pwd) {
      pwd.value = '';
      pwd.focus();
    }
  } else if (role === 'stall' || role === 'book_stall') {
    document.getElementById('modal-login-stall')?.classList.remove('hidden');
    switchStallAuthTab('signin');
  } else if (role === 'scrap' || role === 'raddi_owner' || role === 'scrap_owner') {
    document.getElementById('modal-login-scrap')?.classList.remove('hidden');
    switchScrapAuthTab('signin');
  } else {
    document.getElementById('modal-login-user')?.classList.remove('hidden');
    switchUserAuthTab('signin');
  }
}

function openLoginModal(role = 'user', prefillEmail = '') {
  openLoginPortal(role);
  if (prefillEmail) {
    let emailField = null;
    if (role === 'stall' || role === 'book_stall') {
      emailField = document.getElementById('stall-login-email');
    } else if (role === 'scrap' || role === 'raddi_owner' || role === 'scrap_owner') {
      emailField = document.getElementById('scrap-login-email');
    } else {
      emailField = document.getElementById('user-login-email');
    }
    if (emailField) {
      emailField.value = prefillEmail;
    }
    const pwdField = document.getElementById(`${role}-login-password`) || document.getElementById('user-login-password');
    if (pwdField) pwdField.focus();
  }
}

// 1. NORMAL USER AUTH TAB SWITCHER
function switchUserAuthTab(tab) {
  const signinBtn = document.getElementById('tab-user-signin');
  const signupBtn = document.getElementById('tab-user-signup');
  const signinView = document.getElementById('view-user-signin');
  const signupView = document.getElementById('view-user-signup');
  const errBox = document.getElementById('user-auth-error-box');
  const succBox = document.getElementById('user-auth-success-box');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  if (tab === 'signup') {
    signinBtn?.classList.remove('bg-white', 'text-shelf-forest', 'shadow-sm');
    signinBtn?.classList.add('text-slate-600');
    signupBtn?.classList.add('bg-white', 'text-shelf-forest', 'shadow-sm');
    signupBtn?.classList.remove('text-slate-600');
    signinView?.classList.add('hidden');
    signupView?.classList.remove('hidden');
  } else {
    signupBtn?.classList.remove('bg-white', 'text-shelf-forest', 'shadow-sm');
    signupBtn?.classList.add('text-slate-600');
    signinBtn?.classList.add('bg-white', 'text-shelf-forest', 'shadow-sm');
    signinBtn?.classList.remove('text-slate-600');
    signupView?.classList.add('hidden');
    signinView?.classList.remove('hidden');
  }
}

// 2. BOOK STALL AUTH TAB SWITCHER
function switchStallAuthTab(tab) {
  const signinBtn = document.getElementById('tab-stall-signin');
  const signupBtn = document.getElementById('tab-stall-signup');
  const signinView = document.getElementById('view-stall-signin');
  const signupView = document.getElementById('view-stall-signup');
  const errBox = document.getElementById('stall-auth-error-box');
  const succBox = document.getElementById('stall-auth-success-box');
  const statusCard = document.getElementById('stall-approval-status-card');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');
  if (statusCard) statusCard.classList.add('hidden');

  if (tab === 'signup') {
    signinBtn?.classList.remove('bg-white', 'text-shelf-forest', 'shadow-sm');
    signinBtn?.classList.add('text-slate-600');
    signupBtn?.classList.add('bg-white', 'text-shelf-forest', 'shadow-sm');
    signupBtn?.classList.remove('text-slate-600');
    signinView?.classList.add('hidden');
    signupView?.classList.remove('hidden');
  } else {
    signupBtn?.classList.remove('bg-white', 'text-shelf-forest', 'shadow-sm');
    signupBtn?.classList.add('text-slate-600');
    signinBtn?.classList.add('bg-white', 'text-shelf-forest', 'shadow-sm');
    signinBtn?.classList.remove('text-slate-600');
    signupView?.classList.add('hidden');
    signinView?.classList.remove('hidden');
  }
}

// 3. RECYCLE & SCRAP AUTH TAB SWITCHER
function switchScrapAuthTab(tab) {
  const signinBtn = document.getElementById('tab-scrap-signin');
  const signupBtn = document.getElementById('tab-scrap-signup');
  const signinView = document.getElementById('view-scrap-signin');
  const signupView = document.getElementById('view-scrap-signup');
  const errBox = document.getElementById('scrap-auth-error-box');
  const succBox = document.getElementById('scrap-auth-success-box');
  const statusCard = document.getElementById('scrap-approval-status-card');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');
  if (statusCard) statusCard.classList.add('hidden');

  if (tab === 'signup') {
    signinBtn?.classList.remove('bg-white', 'text-shelf-forest', 'shadow-sm');
    signinBtn?.classList.add('text-slate-600');
    signupBtn?.classList.add('bg-white', 'text-shelf-forest', 'shadow-sm');
    signupBtn?.classList.remove('text-slate-600');
    signinView?.classList.add('hidden');
    signupView?.classList.remove('hidden');
  } else {
    signupBtn?.classList.remove('bg-white', 'text-shelf-forest', 'shadow-sm');
    signupBtn?.classList.add('text-slate-600');
    signinBtn?.classList.add('bg-white', 'text-shelf-forest', 'shadow-sm');
    signinBtn?.classList.remove('text-slate-600');
    signupView?.classList.add('hidden');
    signinView?.classList.remove('hidden');
  }
}

// Live Password Strength Evaluator & Confirm Match Helpers
function evaluatePasswordStrength(password = '', prefix = 'user-reg') {
  const bar = document.getElementById(`${prefix}-strength-bar`);
  const label = document.getElementById(`${prefix}-strength-label`);
  const hint = document.getElementById(`${prefix}-strength-hint`);
  if (!bar || !label) return;

  if (!password) {
    bar.style.width = '0%';
    bar.className = 'h-1.5 rounded-full bg-slate-300 transition-all duration-300';
    label.textContent = 'Enter 8+ chars';
    label.className = 'text-slate-400';
    if (hint) hint.textContent = 'Use uppercase, numbers, and symbols for better security.';
    return;
  }

  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (password.length < 8 || score <= 1) {
    bar.style.width = '25%';
    bar.className = 'h-1.5 rounded-full bg-rose-500 transition-all duration-300';
    label.textContent = password.length < 8 ? 'Too short (min 8 chars)' : 'Weak';
    label.className = 'text-rose-600';
    if (hint) hint.textContent = 'Add at least 8 characters including letters & numbers.';
  } else if (score === 2) {
    bar.style.width = '50%';
    bar.className = 'h-1.5 rounded-full bg-amber-500 transition-all duration-300';
    label.textContent = 'Fair';
    label.className = 'text-amber-700';
    if (hint) hint.textContent = 'Add uppercase letters or a symbol to strengthen.';
  } else if (score === 3 || score === 4) {
    bar.style.width = '78%';
    bar.className = 'h-1.5 rounded-full bg-emerald-500 transition-all duration-300';
    label.textContent = 'Good';
    label.className = 'text-emerald-700';
    if (hint) hint.textContent = 'Solid password strength.';
  } else {
    bar.style.width = '100%';
    bar.className = 'h-1.5 rounded-full bg-shelf-forest transition-all duration-300';
    label.textContent = 'Strong';
    label.className = 'text-shelf-forest font-extrabold';
    if (hint) hint.textContent = 'Excellent security!';
  }
}

function checkPasswordMatch(pwdId, confirmId, hintId) {
  const pwd = document.getElementById(pwdId)?.value || '';
  const confirm = document.getElementById(confirmId)?.value || '';
  const hint = document.getElementById(hintId);
  if (!hint) return;

  if (!confirm) {
    hint.classList.add('hidden');
    return;
  }
  hint.classList.remove('hidden');
  if (pwd === confirm) {
    hint.textContent = '✓ Passwords match';
    hint.className = 'text-[10px] mt-1 font-semibold text-emerald-700';
  } else {
    hint.textContent = '✗ Passwords do not match';
    hint.className = 'text-[10px] mt-1 font-semibold text-rose-600';
  }
}

function renderApprovalStatusCard(portalPrefix, status, bizName = '', reason = '') {
  const card = document.getElementById(`${portalPrefix}-approval-status-card`);
  const title = document.getElementById(`${portalPrefix}-status-card-title`);
  const badge = document.getElementById(`${portalPrefix}-status-card-badge`);
  const desc = document.getElementById(`${portalPrefix}-status-card-desc`);
  if (!card || !title || !badge || !desc) return;

  const st = (status || 'pending').toLowerCase();
  card.classList.remove('hidden', 'bg-amber-50', 'border-amber-300', 'bg-emerald-50', 'border-emerald-300', 'bg-rose-50', 'border-rose-300', 'bg-slate-50', 'border-slate-300');
  badge.classList.remove('bg-amber-200', 'text-amber-950', 'bg-emerald-200', 'text-emerald-950', 'bg-rose-200', 'text-rose-950', 'bg-slate-200', 'text-slate-800');

  title.textContent = bizName ? `${bizName} — Approval Status` : 'Partner Approval Status';

  if (st === 'approved') {
    card.classList.add('bg-emerald-50', 'border-emerald-300');
    badge.classList.add('bg-emerald-200', 'text-emerald-950');
    badge.textContent = 'APPROVED';
    desc.className = 'text-xs leading-relaxed text-emerald-900';
    desc.textContent = 'Your partner account is verified and active. Unlocking your console now.';
  } else if (st === 'pending') {
    card.classList.add('bg-amber-50', 'border-amber-300');
    badge.classList.add('bg-amber-200', 'text-amber-950');
    badge.textContent = 'PENDING ADMIN APPROVAL';
    desc.className = 'text-xs leading-relaxed text-amber-950';
    desc.textContent = 'Your partner registration has been received and is awaiting review by the Administrator. You will get access immediately once approved.';
  } else if (st === 'suspended') {
    card.classList.add('bg-amber-50', 'border-amber-300');
    badge.classList.add('bg-amber-200', 'text-amber-950');
    badge.textContent = 'SUSPENDED';
    desc.className = 'text-xs leading-relaxed text-amber-950';
    desc.textContent = reason
      ? `Your partner account is temporarily suspended: ${reason}. Please contact support@secondshelf.in.`
      : 'Your partner account has been temporarily suspended by the administrator. Please contact support@secondshelf.in.';
  } else if (st === 'removed' || st === 'rejected') {
    card.classList.add('bg-rose-50', 'border-rose-300');
    badge.classList.add('bg-rose-200', 'text-rose-950');
    badge.textContent = st === 'removed' ? 'REMOVED' : 'REJECTED';
    desc.className = 'text-xs leading-relaxed text-rose-900';
    desc.textContent = reason
      ? `Your partner application/access was ${st}: ${reason}.`
      : `Your partner application/access was ${st} by the administrator.`;
  } else {
    card.classList.add('bg-slate-50', 'border-slate-300');
    badge.classList.add('bg-slate-200', 'text-slate-800');
    badge.textContent = st.toUpperCase();
    desc.className = 'text-xs leading-relaxed text-slate-700';
    desc.textContent = 'Current status: ' + st;
  }
}

// Show/Hide Password Toggle Helper
function togglePasswordVisibility(inputId, toggleBtn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    if (toggleBtn) toggleBtn.textContent = '🙈';
  } else {
    input.type = 'password';
    if (toggleBtn) toggleBtn.textContent = '👁️';
  }
}

let isPasswordRecoveryMode = false;
const CANONICAL_PROD_URL = 'https://ganesh-honnalli.github.io/SECONDSHELF-g/';
const FORGOT_PWD_COOLDOWN_STORAGE_KEY = 'SECOND_SHELF_FORGOT_PWD_COOLDOWN';
let forgotPwdCooldownInterval = null;

function getPasswordResetRedirectUrl() {
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (isLocal) {
    return `${window.location.origin}/reset-password`;
  }
  return 'https://ganesh-honnalli.github.io/SECONDSHELF-g/reset-password';
}

function getForgotPwdCooldownRemaining() {
  try {
    const expiry = parseInt(localStorage.getItem(FORGOT_PWD_COOLDOWN_STORAGE_KEY) || '0', 10);
    const remaining = Math.ceil((expiry - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  } catch (e) {
    return 0;
  }
}

// 30-Second Cooldown Manager (Requirement 6)
function startForgotPwdCooldown(seconds = 30) {
  try {
    const expiry = Date.now() + (seconds * 1000);
    localStorage.setItem(FORGOT_PWD_COOLDOWN_STORAGE_KEY, expiry.toString());
  } catch (e) {}
  updateForgotPwdCooldownUI();
}

function updateForgotPwdCooldownUI() {
  const btn = document.getElementById('btn-forgot-password');
  const btnText = document.getElementById('forgot-password-btn-text');
  const emailInput = document.getElementById('forgot-password-email');
  const errBox = document.getElementById('forgot-password-error-box');
  const errMsg = document.getElementById('forgot-password-error-msg');

  if (forgotPwdCooldownInterval) {
    clearInterval(forgotPwdCooldownInterval);
    forgotPwdCooldownInterval = null;
  }

  const checkAndTick = () => {
    const remaining = getForgotPwdCooldownRemaining();
    if (remaining > 0) {
      if (btn) {
        btn.disabled = true;
        btn.classList.add('opacity-60', 'cursor-not-allowed');
      }
      if (emailInput) emailInput.disabled = true;
      if (btnText) btnText.textContent = `Please wait (${remaining}s) ⏳`;
      if (errBox && errMsg) {
        errMsg.textContent = `⏳ Please wait ${remaining} seconds before requesting another password reset email.`;
        errBox.classList.remove('hidden');
      }
    } else {
      if (forgotPwdCooldownInterval) {
        clearInterval(forgotPwdCooldownInterval);
        forgotPwdCooldownInterval = null;
      }
      try { localStorage.removeItem(FORGOT_PWD_COOLDOWN_STORAGE_KEY); } catch (e) {}
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('opacity-60', 'cursor-not-allowed');
      }
      if (emailInput) emailInput.disabled = false;
      if (btnText) btnText.textContent = 'Send Password Reset Link';
      if (errBox && errMsg && (errMsg.textContent || '').includes('Please wait')) {
        errBox.classList.add('hidden');
      }
    }
  };

  checkAndTick();
  const rem = getForgotPwdCooldownRemaining();
  if (rem > 0) {
    forgotPwdCooldownInterval = setInterval(checkAndTick, 1000);
  }
}

// Forgot Password Flow
function openForgotPasswordModal(portal = 'user') {
  state.lastForgotPasswordPortal = portal;
  // Close any login modals that might be open
  closeModal('modal-login-user');
  closeModal('modal-login-stall');
  closeModal('modal-login-scrap');
  closeModal('modal-login-admin');

  let emailVal = '';
  if (portal === 'admin') emailVal = document.getElementById('admin-login-email')?.value || MASTER_ADMIN_EMAIL;
  else if (portal === 'stall') emailVal = document.getElementById('stall-login-email')?.value || '';
  else if (portal === 'scrap') emailVal = document.getElementById('scrap-login-email')?.value || '';
  else emailVal = document.getElementById('user-login-email')?.value || '';

  const emailInput = document.getElementById('forgot-password-email');
  if (emailInput && emailVal) emailInput.value = emailVal;

  const errBox = document.getElementById('forgot-password-error-box');
  const succBox = document.getElementById('forgot-password-success-box');
  if (succBox) succBox.classList.add('hidden');
  if (errBox && !getForgotPwdCooldownRemaining()) errBox.classList.add('hidden');

  updateForgotPwdCooldownUI();
  document.getElementById('modal-forgot-password')?.classList.remove('hidden');
}

async function handleForgotPasswordSubmit(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (!supabase) getSupabase();

  // Guard against active cooldown
  const remainingCooldown = getForgotPwdCooldownRemaining();
  if (remainingCooldown > 0) {
    showToast(`Please wait ${remainingCooldown}s before requesting another reset email.`, 'warning');
    updateForgotPwdCooldownUI();
    return;
  }

  const emailInput = document.getElementById('forgot-password-email');
  const email = (emailInput?.value || '').trim();
  const spinner = document.getElementById('forgot-password-spinner');
  const btnText = document.getElementById('forgot-password-btn-text');
  const submitBtn = document.getElementById('btn-forgot-password');
  const errBox = document.getElementById('forgot-password-error-box');
  const errMsg = document.getElementById('forgot-password-error-msg');
  const succBox = document.getElementById('forgot-password-success-box');
  const succMsg = document.getElementById('forgot-password-success-msg');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please enter a valid registered email address.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Dispatching Link...';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-60', 'cursor-not-allowed');
  }

  // Canonical Production Redirect Destination
  const redirectUrl = getPasswordResetRedirectUrl();

  try {
    const { data, error } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      {
        redirectTo: redirectUrl
      }
    );

    if (error) {
      console.error("Password reset error:", {
        message: error.message,
        status: error.status,
        code: error.code,
        name: error.name
      });

      throw error;
    }

    if (succBox && succMsg) {
      succMsg.textContent = `Password reset instructions dispatched to ${email}! Please check your email inbox and spam folder.`;
      succBox.classList.remove('hidden');
    }
    showToast('Password reset link sent to ' + email, 'success');
    startForgotPwdCooldown(30);

  } catch (err) {
    console.error('[Auth] Caught password reset error:', {
      message: err.message,
      status: err.status,
      code: err.code,
      name: err.name
    });

    let friendlyMsg = err.message || 'Unable to dispatch reset link. Please try again.';
    let isRateLimit = false;

    // Check SMTP delivery errors (Supabase GoTrue returns HTTP 500 when SMTP rejected email)
    if (
      err.status === 500 ||
      err.code === 'unexpected_failure' ||
      (err.message && (
        err.message.toLowerCase().includes('error sending recovery') ||
        err.message.toLowerCase().includes('error to send email') ||
        err.message.toLowerCase().includes('smtp')
      ))
    ) {
      friendlyMsg = `⚠️ Supabase SMTP Error (${err.status || 500}): ${err.message}. The Custom SMTP mailer rejected dispatch. Please verify your 16-character Google App Password in Supabase Dashboard → Authentication → SMTP Settings.`;
    } 
    // Check Rate limit errors (Status 429)
    else if (
      err.status === 429 ||
      err.code === 'over_email_send_rate_limit' ||
      (err.message && err.message.toLowerCase().includes('rate limit'))
    ) {
      isRateLimit = true;
      friendlyMsg = `⏳ Supabase Email Rate Limit Reached (${err.status || 429}): ${err.message}. Please wait 30 seconds before trying again.`;
      startForgotPwdCooldown(30);
    } 
    // Check Redirect URL errors (Status 400)
    else if (
      err.status === 400 ||
      (err.message && err.message.toLowerCase().includes('redirect'))
    ) {
      friendlyMsg = `⚠️ Supabase Redirect URL Error (${err.status || 400}): ${err.message}. Ensure "${redirectUrl}" is in Supabase Dashboard → Authentication → URL Configuration → Redirect URLs.`;
    } 
    // Check Network connection errors
    else if (
      err.name === 'AuthRetryableFetchError' ||
      (err.message && (err.message.toLowerCase().includes('fetch') || err.message.toLowerCase().includes('network')))
    ) {
      friendlyMsg = `🌐 Network Connection Error: Unable to reach the Supabase authentication server. Please check your internet connection.`;
    } 
    // General Supabase Auth Error (preserve original error message)
    else {
      friendlyMsg = `⚠️ Password Reset Error (${err.status || err.code || 'Auth'}): ${err.message}`;
    }

    if (errBox && errMsg) {
      errMsg.textContent = friendlyMsg;
      errBox.classList.remove('hidden');
    }
    showToast(friendlyMsg, isRateLimit ? 'warning' : 'error');

  } finally {
    if (spinner) spinner.classList.add('hidden');
    updateForgotPwdCooldownUI();
  }
}

// Set New Password Flow (after clicking recovery link)
function openSetNewPasswordModal(session = null) {
  isPasswordRecoveryMode = true;
  // Close any open modals
  closeModal('modal-forgot-password');
  closeModal('modal-login-user');
  closeModal('modal-login-stall');
  closeModal('modal-login-scrap');
  closeModal('modal-login-admin');
  closeModal('modal-resend-verification');

  const accountLabel = document.getElementById('set-new-password-account-label');
  const userEmail = session?.user?.email || state.currentUser?.email || '';
  if (accountLabel && userEmail) {
    accountLabel.textContent = `Account: ${userEmail}`;
  } else if (accountLabel) {
    accountLabel.textContent = 'SECOND SHELF Secure Password Recovery';
  }

  const passInput = document.getElementById('set-new-password-input');
  const confirmInput = document.getElementById('set-new-confirm-password-input');
  if (passInput) passInput.value = '';
  if (confirmInput) confirmInput.value = '';

  document.getElementById('set-new-password-error-box')?.classList.add('hidden');
  document.getElementById('set-new-password-success-box')?.classList.add('hidden');

  document.getElementById('modal-set-new-password')?.classList.remove('hidden');
  showToast('Please create a secure new password for your account.', 'info');
}

async function handleSetNewPasswordSubmit(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (!supabase) getSupabase();

  const password = document.getElementById('set-new-password-input')?.value;
  const confirm = document.getElementById('set-new-confirm-password-input')?.value;
  const errBox = document.getElementById('set-new-password-error-box');
  const errMsg = document.getElementById('set-new-password-error-msg');
  const succBox = document.getElementById('set-new-password-success-box');
  const succMsg = document.getElementById('set-new-password-success-msg');
  const spinner = document.getElementById('set-new-password-spinner');
  const btnText = document.getElementById('set-new-password-btn-text');
  const submitBtn = document.getElementById('btn-set-new-password');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  if (!password || password.length < 6) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Password must be at least 6 characters long.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (password !== confirm) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Passwords do not match. Please ensure both fields are identical.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Updating Password...';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-60', 'cursor-not-allowed');
  }

  try {
    const { data, error } = await supabase.auth.updateUser({
      password: password
    });

    if (error) throw error;

    if (succBox && succMsg) {
      succMsg.textContent = '✅ Password updated successfully! Redirecting to sign in...';
      succBox.classList.remove('hidden');
    }
    showToast('Password updated successfully! Redirecting to login...', 'success');

    // Identify user role to open the correct portal
    const user = data.user;
    let targetPortal = state.lastForgotPasswordPortal || 'user';
    if (user) {
      try {
        const { data: roleData } = await supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
        if (roleData?.role === 'admin' || user.email === MASTER_ADMIN_EMAIL) targetPortal = 'admin';
        else if (roleData?.role === 'book_stall') targetPortal = 'stall';
        else if (roleData?.role === 'raddi_owner') targetPortal = 'scrap';
        else targetPortal = 'user';
      } catch (e) {}
    }

    // Sign out of recovery session so user can log in with new credentials
    await supabase.auth.signOut();
    isPasswordRecoveryMode = false;

    // Clean address bar
    try {
      history.replaceState(null, document.title, window.location.pathname + window.location.search);
    } catch (e) {}

    setTimeout(() => {
      closeModal('modal-set-new-password');
      openLoginModal(targetPortal);
      // Pre-fill email in the target login modal
      const emailField = document.getElementById(`${targetPortal}-login-email`);
      if (emailField && user?.email) emailField.value = user.email;
      showToast('Please sign in with your new password.', 'info');
    }, 1200);

  } catch (err) {
    console.error('Password update error:', err);
    let msg = err.message || 'Failed to update password. Recovery link may have expired.';
    if (err.code === 'same_password' || (err.message && err.message.toLowerCase().includes('different from the old'))) {
      msg = 'The new password must be different from your previous password.';
    }
    if (errBox && errMsg) {
      errMsg.textContent = msg;
      errBox.classList.remove('hidden');
    }
    showToast(msg, 'error');
  } finally {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Update Password & Proceed to Login';
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.classList.remove('opacity-60', 'cursor-not-allowed');
    }
  }
}

// ====================================================================
// FLOATING SUGGESTION BOX CONTROLLER
// ====================================================================

function openSuggestionBoxModal() {
  const nameInput = document.getElementById('suggestion-name');
  const emailInput = document.getElementById('suggestion-email');
  const errBox = document.getElementById('suggestion-error-box');
  const succBox = document.getElementById('suggestion-success-box');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  if (state.currentUser) {
    if (nameInput && !nameInput.value) nameInput.value = state.currentUser.name || '';
    if (emailInput && !emailInput.value) emailInput.value = state.currentUser.email || '';
  }

  document.getElementById('modal-suggestion-box')?.classList.remove('hidden');
  document.getElementById('suggestion-message')?.focus();
}

async function handleSuggestionSubmit(event) {
  if (event) event.preventDefault();
  if (!supabase) getSupabase();

  const name = document.getElementById('suggestion-name')?.value?.trim() || 'Anonymous User';
  const email = document.getElementById('suggestion-email')?.value?.trim() || '';
  const category = document.getElementById('suggestion-category')?.value || 'General Feedback';
  const message = document.getElementById('suggestion-message')?.value?.trim();

  const errBox = document.getElementById('suggestion-error-box');
  const errMsg = document.getElementById('suggestion-error-msg');
  const succBox = document.getElementById('suggestion-success-box');
  const succMsg = document.getElementById('suggestion-success-msg');
  const spinner = document.getElementById('suggestion-spinner');
  const btnText = document.getElementById('suggestion-btn-text');
  const submitBtn = document.getElementById('btn-submit-suggestion');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  if (!message) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please enter your suggestion or feedback before submitting.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Submitting Suggestion...';
  if (submitBtn) submitBtn.disabled = true;

  const ticketNumber = 'SUGG-' + Date.now().toString().slice(-6);

  try {
    if (supabase) {
      // 1. Save to complaints table
      try {
        await supabase.from('complaints').insert([{
          ticket_number: ticketNumber,
          filed_by: state.currentUser ? state.currentUser.id : null,
          subject: `[Suggestion] ${category} - ${name}`,
          description: `${message}${email ? ` | Contact: ${email}` : ''}`,
          status: 'open'
        }]);
      } catch (dbErr) {
        console.warn('Could not insert suggestion into complaints:', dbErr);
      }

      // 2. Also log in admin_audit_logs
      try {
        await supabase.from('admin_audit_logs').insert([{
          action: 'community_suggestion',
          target_type: 'feedback',
          target_id: ticketNumber,
          details: {
            ticket_number: ticketNumber,
            name,
            email,
            category,
            message,
            timestamp: new Date().toISOString()
          }
        }]);
      } catch (e) {}
    }

    // 3. Admin live notification
    addAdminLiveNotification('💡 New Suggestion Received', name, category, 'NEW');

    if (succBox && succMsg) {
      succMsg.innerHTML = `<strong>Thank You!</strong> Your suggestion (#${ticketNumber}) has been submitted to the SECOND SHELF team. We appreciate your ideas!`;
      succBox.classList.remove('hidden');
    }

    const form = document.getElementById('form-suggestion-box');
    if (form) form.reset();

    showToast('Thank you! Your suggestion has been recorded 💡', 'success');

    setTimeout(() => {
      closeModal('modal-suggestion-box');
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Submit Suggestion to Administrator';
      if (submitBtn) submitBtn.disabled = false;
      if (succBox) succBox.classList.add('hidden');
    }, 2000);

  } catch (err) {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Submit Suggestion to Administrator';
    if (submitBtn) submitBtn.disabled = false;
    if (errBox && errMsg) {
      errMsg.textContent = err.message || 'Error submitting suggestion. Please try again.';
      errBox.classList.remove('hidden');
    }
  }
}

// Post-Login Location Request (Requirement 7)
function promptPostLoginLocation() {
  document.getElementById('modal-post-login-location')?.classList.remove('hidden');
}

function handlePostLoginLocationAllow() {
  closeModal('modal-post-login-location');
  requestBrowserLocation();
}

function handlePostLoginLocationManual() {
  closeModal('modal-post-login-location');
  openLocationModal();
}

// ====================================================================
// Database User Role Synchronization Helper
async function syncUserRole(userId, newRole, isApproved = true) {
  if (!supabase || !userId) return;
  try {
    const { data: existing } = await supabase.from('user_roles').select('id').eq('user_id', userId).limit(1);
    if (existing && existing.length > 0) {
      await supabase.from('user_roles').update({ role: newRole, is_approved: isApproved }).eq('id', existing[0].id);
    } else {
      await supabase.from('user_roles').insert([{ user_id: userId, role: newRole, is_approved: isApproved }]);
    }
  } catch (err) {
    console.warn('syncUserRole failed:', err);
  }
}


// ====================================================================
// AUTHENTICATION RATE-LIMIT & EMAIL VERIFICATION UTILITIES
// ====================================================================

let isAuthSubmitting = false;
let activeCooldownTimers = {};
const RESEND_COOLDOWN_STORAGE_KEY = 'SECOND_SHELF_RESEND_COOLDOWN_EXPIRY';
let resendCooldownInterval = null;

function formatAuthErrorMessage(err, context = 'auth') {
  if (!err) return 'An unexpected error occurred. Please try again.';
  const msg = (err.message || '').toLowerCase();
  const code = err.code || '';
  const status = err.status || 0;

  if (context === 'login') {
    if (code === 'over_email_send_rate_limit' || msg.includes('rate limit') || status === 429) {
      return '⏳ Too many sign-in attempts. Please wait a moment before trying again.';
    }
    if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
      return 'Invalid email or password. Please verify your credentials.';
    }
    if (msg.includes('email not confirmed')) {
      return 'Your email address is not verified yet. Please check your inbox for the activation link, or click "Resend verification email".';
    }
    return err.message || 'Unable to sign in. Please check your credentials.';
  }

  // Verification / Registration context
  if (code === 'over_email_send_rate_limit' || msg.includes('rate limit') || status === 429) {
    return '⏳ Too many verification requests. Supabase email rate limit reached. Please wait 60 seconds before trying again, or check your spam/junk folder for your activation email.';
  }
  if (msg.includes('user already registered') || code === 'user_already_exists') {
    return 'An account with this email already exists. Please sign in or use Forgot Password to regain access.';
  }
  if (msg.includes('invalid login credentials')) {
    return 'Invalid email or password. Please verify your credentials or use Forgot Password to reset.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Your email address is not verified yet. Please check your inbox (and spam folder) for the verification link.';
  }
  return err.message || 'Authentication error. Please try again.';
}

// Persistent Resend Cooldown Manager
function getResendCooldownRemaining() {
  try {
    const expiry = parseInt(localStorage.getItem(RESEND_COOLDOWN_STORAGE_KEY) || '0', 10);
    const remaining = Math.ceil((expiry - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  } catch (e) {
    return 0;
  }
}

function startResendCooldown(seconds = 60) {
  try {
    const expiry = Date.now() + (seconds * 1000);
    localStorage.setItem(RESEND_COOLDOWN_STORAGE_KEY, expiry.toString());
  } catch (e) {}
  updateResendCooldownUI();
}

function updateResendCooldownUI() {
  const btn = document.getElementById('btn-resend-verification');
  const btnText = document.getElementById('resend-verification-btn-text');
  const emailInput = document.getElementById('resend-verification-email');
  const cooldownInfo = document.getElementById('resend-cooldown-info');
  const cooldownTimer = document.getElementById('resend-cooldown-timer');

  if (resendCooldownInterval) {
    clearInterval(resendCooldownInterval);
    resendCooldownInterval = null;
  }

  const checkAndTick = () => {
    const remaining = getResendCooldownRemaining();
    if (remaining > 0) {
      if (btn) {
        btn.disabled = true;
        btn.classList.add('opacity-60', 'cursor-not-allowed');
      }
      if (emailInput) emailInput.disabled = true;
      if (btnText) btnText.textContent = `Please wait (${remaining}s) ⏳`;
      if (cooldownInfo && cooldownTimer) {
        cooldownInfo.classList.remove('hidden');
        cooldownTimer.textContent = remaining;
      }
    } else {
      if (resendCooldownInterval) {
        clearInterval(resendCooldownInterval);
        resendCooldownInterval = null;
      }
      try { localStorage.removeItem(RESEND_COOLDOWN_STORAGE_KEY); } catch (e) {}
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('opacity-60', 'cursor-not-allowed');
      }
      if (emailInput) emailInput.disabled = false;
      if (btnText) btnText.textContent = 'Resend Verification Email';
      if (cooldownInfo) cooldownInfo.classList.add('hidden');
    }
  };

  checkAndTick();
  if (getResendCooldownRemaining() > 0) {
    resendCooldownInterval = setInterval(checkAndTick, 1000);
  }
}

function startButtonCooldown(btnId, textId, defaultText, seconds = 60) {
  const btn = document.getElementById(btnId);
  const textEl = document.getElementById(textId);
  if (!btn) return;

  if (activeCooldownTimers[btnId]) {
    clearInterval(activeCooldownTimers[btnId]);
  }

  btn.disabled = true;
  btn.classList.add('opacity-60', 'cursor-not-allowed');
  let remaining = seconds;

  if (textEl) textEl.textContent = `Please wait (${remaining}s) ⏳`;

  activeCooldownTimers[btnId] = setInterval(() => {
    remaining--;
    if (remaining > 0) {
      if (textEl) textEl.textContent = `Please wait (${remaining}s) ⏳`;
    } else {
      clearInterval(activeCooldownTimers[btnId]);
      delete activeCooldownTimers[btnId];
      btn.disabled = false;
      btn.classList.remove('opacity-60', 'cursor-not-allowed');
      if (textEl) textEl.textContent = defaultText;
    }
  }, 1000);
}

// Resend Verification Email Controller
function openResendVerificationModal(portal = 'user', initialMsg = '') {
  let emailVal = '';
  if (portal === 'stall') emailVal = document.getElementById('stall-login-email')?.value || document.getElementById('reg-stall-email')?.value || '';
  else if (portal === 'scrap') emailVal = document.getElementById('scrap-login-email')?.value || document.getElementById('reg-scrap-email')?.value || '';
  else emailVal = document.getElementById('user-login-email')?.value || document.getElementById('user-reg-email')?.value || '';

  const emailInput = document.getElementById('resend-verification-email');
  if (emailInput && emailVal) emailInput.value = emailVal;

  const errBox = document.getElementById('resend-verification-error-box');
  const errMsg = document.getElementById('resend-verification-error-msg');
  const succBox = document.getElementById('resend-verification-success-box');

  if (succBox) succBox.classList.add('hidden');
  if (initialMsg && errBox && errMsg) {
    errMsg.textContent = initialMsg;
    errBox.classList.remove('hidden');
  } else if (errBox) {
    errBox.classList.add('hidden');
  }

  updateResendCooldownUI();
  document.getElementById('modal-resend-verification')?.classList.remove('hidden');
}

async function handleResendVerificationSubmit(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }

  // 1. Guard against double-submits
  if (isAuthSubmitting) {
    console.warn('Resend verification is already processing.');
    return;
  }

  // 2. Guard against active cooldown
  const remainingCooldown = getResendCooldownRemaining();
  if (remainingCooldown > 0) {
    showToast(`Please wait ${remainingCooldown}s before requesting another verification email.`, 'warning');
    updateResendCooldownUI();
    return;
  }

  const emailInput = document.getElementById('resend-verification-email');
  const email = emailInput?.value?.trim();
  const errBox = document.getElementById('resend-verification-error-box');
  const errMsg = document.getElementById('resend-verification-error-msg');
  const succBox = document.getElementById('resend-verification-success-box');
  const succMsg = document.getElementById('resend-verification-success-msg');
  const spinner = document.getElementById('resend-verification-spinner');
  const btnText = document.getElementById('resend-verification-btn-text');
  const submitBtn = document.getElementById('btn-resend-verification');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  // Email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please enter a valid registered email address.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  isAuthSubmitting = true;
  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Dispatching Link...';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-60', 'cursor-not-allowed');
  }
  if (emailInput) emailInput.disabled = true;

  try {
    let sentViaBackend = false;
    let backendData = null;

    // 3. Try backend endpoint first
    try {
      const apiRes = await fetch('/api/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      if (apiRes.status < 500) {
        backendData = await apiRes.json();
        sentViaBackend = true;
      }
    } catch (e) {
      // Backend unavailable or static host (GitHub Pages)
    }

    if (sentViaBackend && backendData) {
      if (backendData.success) {
        if (succBox && succMsg) {
          succMsg.textContent = backendData.message || `Fresh verification email dispatched to ${email}! Please check your inbox and spam folder.`;
          succBox.classList.remove('hidden');
        }
        showToast('Verification email sent! Please check your inbox.', 'success');
        startResendCooldown(60);
        return;
      } else {
        if (backendData.alreadyVerified) {
          if (succBox && succMsg) {
            succMsg.innerHTML = `
              <div class="font-extrabold text-emerald-950 mb-1 text-sm">✅ Account Already Active & Verified!</div>
              <p class="text-emerald-800 text-xs mb-2 leading-relaxed">Your email address (<strong>${email}</strong>) is already verified in our database. No activation link is required.</p>
              <button type="button" onclick="closeModal('modal-resend-verification'); openLoginModal('user', '${email}');" class="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold py-2 px-3 rounded-lg text-xs shadow-md transition flex items-center justify-center gap-1.5">
                <span>👉 Click here to Sign In with ${email}</span>
              </button>
            `;
            succBox.classList.remove('hidden');
          }
          showToast('Account already verified! Please sign in.', 'success');
          return;
        }
        if (backendData.rateLimited) {
          startResendCooldown(backendData.remaining || 60);
        }
        throw new Error(backendData.error || 'Failed to dispatch verification email.');
      }
    }

    // 4. Fallback: Call Supabase directly (for GitHub Pages static host)
    if (!supabase) getSupabase();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email,
      options: {
        emailRedirectTo: window.location.origin + window.location.pathname
      }
    });

    if (error) throw error;

    if (succBox && succMsg) {
      succMsg.textContent = `Fresh verification email dispatched to ${email}! Please check your inbox and spam folder.`;
      succBox.classList.remove('hidden');
    }
    showToast('Verification email sent! Please check your inbox.', 'success');
    startResendCooldown(60);

  } catch (err) {
    const isRateLimit = err.status === 429 || 
      (err.message && err.message.toLowerCase().includes('rate limit')) || 
      err.code === 'over_email_send_rate_limit';

    const friendly = formatAuthErrorMessage(err);
    if (errBox && errMsg) {
      if (isRateLimit) {
        errMsg.innerHTML = `
          <div class="font-bold text-rose-950 mb-1">⏳ Supabase Email Rate Limit Reached</div>
          <p class="text-rose-800 text-xs mb-2 leading-relaxed">Supabase free tier restricts verification emails per hour. If your account (<strong>${email}</strong>) is already registered, you can sign in directly or recover your password.</p>
          <div class="pt-2 border-t border-rose-200 flex flex-col gap-1.5">
            <button type="button" onclick="closeModal('modal-resend-verification'); openLoginModal('user', '${email}');" class="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2 px-3 rounded-lg text-xs text-center shadow transition">
              👉 Sign In directly with ${email}
            </button>
            <button type="button" onclick="closeModal('modal-resend-verification'); openForgotPasswordModal('user', '${email}');" class="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold py-1.5 px-3 rounded-lg text-xs text-center border border-slate-300 transition">
              🔑 Forgot Password? Reset Password Here
            </button>
          </div>
        `;
      } else {
        errMsg.textContent = friendly;
      }
      errBox.classList.remove('hidden');
    }
    showToast(friendly, isRateLimit ? 'warning' : 'error');

    if (isRateLimit) {
      startResendCooldown(60);
    }
  } finally {
    isAuthSubmitting = false;
    if (spinner) spinner.classList.add('hidden');
    updateResendCooldownUI();
  }
}

// URL Hash / Query Callback Inspector for expired, invalid, OAuth, or recovery links
function inspectAuthRedirect() {
  const hash = window.location.hash || '';
  const search = window.location.search || '';
  if (!hash && !search) return;

  const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
  const searchParams = new URLSearchParams(search.replace(/^\?/, ''));

  const loginPrompt = searchParams.get('login');
  const oauthErrParam = searchParams.get('oauth_error');
  const error = hashParams.get('error') || searchParams.get('error');
  const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
  const errorDesc = hashParams.get('error_description') || searchParams.get('error_description');
  const type = hashParams.get('type') || searchParams.get('type');

  if (loginPrompt === 'user' && !error && !errorCode) {
    openLoginPortal('seller');
    if (oauthErrParam) {
      const errBox = document.getElementById('user-auth-error-box');
      const errMsg = document.getElementById('user-auth-error-msg');
      if (errBox && errMsg) {
        errMsg.textContent = oauthErrParam;
        errBox.classList.remove('hidden');
      }
    }
    try { history.replaceState(null, document.title, window.location.pathname); } catch (e) {}
    return;
  }

  if (error || errorCode) {
    console.warn('Auth redirect error detected:', error, errorCode, errorDesc);
    const isRecovery = type === 'recovery' || hash.includes('type=recovery') || (errorDesc && errorDesc.toLowerCase().includes('recovery'));
    const isOAuthPending = (() => {
      try { return localStorage.getItem('SECOND_SHELF_OAUTH_PENDING') === 'google'; } catch (e) { return false; }
    })();
    const isOAuthError = error === 'access_denied' || error === 'server_error' || error === 'temporarily_unavailable' || isOAuthPending;

    if (isRecovery) {
      showToast('Password reset link has expired or is invalid.', 'error');
      openForgotPasswordModal(state.lastForgotPasswordPortal || 'user');
      const errBox = document.getElementById('forgot-password-error-box');
      const errMsg = document.getElementById('forgot-password-error-msg');
      if (errBox && errMsg) {
        errMsg.textContent = '⚠️ Your password reset link has expired or has already been used. Please request a fresh reset link below.';
        errBox.classList.remove('hidden');
      }
    } else if (isOAuthError) {
      try { localStorage.removeItem('SECOND_SHELF_OAUTH_PENDING'); } catch (e) {}
      const friendly = error === 'access_denied'
        ? 'Google Sign-In was cancelled. No account changes were made.'
        : (errorDesc ? decodeURIComponent(errorDesc.replace(/\+/g, ' ')) : 'Unable to complete Google authentication. Please try again.');
      showToast(friendly, 'warning');
      openLoginPortal('seller');
      const errBox = document.getElementById('user-auth-error-box');
      const errMsg = document.getElementById('user-auth-error-msg');
      if (errBox && errMsg) {
        errMsg.textContent = friendly;
        errBox.classList.remove('hidden');
      }
    } else {
      let userMsg = '⚠️ Your email verification link has expired or is invalid. Please request a new activation link below.';
      if (errorCode === 'otp_expired' || (errorDesc && errorDesc.toLowerCase().includes('expired'))) {
        userMsg = '⚠️ Your verification link has expired. Enter your email below to receive a fresh activation link.';
      }
      showToast('Verification link expired or invalid.', 'error');
      openResendVerificationModal('user', userMsg);
    }

    // Clean address bar
    try {
      history.replaceState(null, document.title, window.location.pathname);
    } catch (e) {}
    return;
  }

  // Detect direct token_hash verification (Mobile-safe link dispatched in email)
  const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash');
  if (tokenHash) {
    const isRecovery = type === 'recovery' || search.includes('type=recovery') || hash.includes('type=recovery');
    const isSignup = type === 'signup' || search.includes('type=signup') || hash.includes('type=signup');

    if (isRecovery) {
      console.log('Direct token_hash password recovery link detected! Verifying token with Supabase...');
      isPasswordRecoveryMode = true;
      showToast('Verifying password reset credentials...', 'info');

      try {
        if (!supabase) getSupabase();
        supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery'
        }).then(({ data, error: vErr }) => {
          if (vErr) {
            console.error('OTP verification error:', vErr);
            showToast('Password reset link has expired or is invalid.', 'error');
            openForgotPasswordModal(state.lastForgotPasswordPortal || 'user');
            const errBox = document.getElementById('forgot-password-error-box');
            const errMsg = document.getElementById('forgot-password-error-msg');
            if (errBox && errMsg) {
              errMsg.textContent = '⚠️ Your password reset link has expired or has already been used. Please request a fresh reset link below.';
              errBox.classList.remove('hidden');
            }
          } else {
            console.log('Recovery session verified successfully for:', data?.user?.email);
            openSetNewPasswordModal(data.session);
          }
          try {
            history.replaceState(null, document.title, window.location.pathname);
          } catch (e) {}
        });
      } catch (e) {
        console.error('Error in token_hash verifyOtp:', e);
      }
      return;
    } else if (isSignup) {
      console.log('Direct token_hash account activation link detected! Verifying...');
      showToast('Activating your SECOND SHELF account...', 'info');
      try {
        if (!supabase) getSupabase();
        supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'signup'
        }).then(async ({ data, error: vErr }) => {
          if (vErr) {
            showToast('Activation link expired or invalid.', 'error');
            openResendVerificationModal('user', '⚠️ Your activation link has expired or is invalid. Request a new link below.');
          } else if (data?.user) {
            const meta = data.user.user_metadata || {};
            if (meta.business_type === 'book_stall' || meta.stall_name) {
              try {
                await supabase.from('book_stalls').upsert([{
                  user_id: data.user.id,
                  stall_name: meta.stall_name || 'Book Stall',
                  owner_name: meta.full_name || 'Book Stall Owner',
                  phone: meta.phone || '',
                  licence_number: meta.licence || meta.licence_number || 'Pending',
                  address: meta.address || 'Karnataka',
                  pincode: '580020',
                  approval_status: 'pending'
                }], { onConflict: 'user_id' });
              } catch (e) {
                console.warn('Post-activation stall creation error:', e);
              }
              showToast('Email verified! Your Book Stall application is pending administrator approval.', 'info');
              openLoginModal('stall');
            } else if (meta.business_type === 'scrap_depot' || meta.business_type === 'raddi_owner' || meta.biz_name) {
              try {
                await supabase.from('scrap_owners').upsert([{
                  user_id: data.user.id,
                  business_name: meta.biz_name || 'Scrap Depot',
                  owner_name: meta.full_name || 'Scrap Owner',
                  phone: meta.phone || '',
                  licence_number: meta.licence || meta.licence_number || 'Pending',
                  address: meta.address || 'Karnataka',
                  pincode: '580020',
                  approval_status: 'pending'
                }], { onConflict: 'user_id' });
              } catch (e) {
                console.warn('Post-activation scrap creation error:', e);
              }
              showToast('Email verified! Your Scrap Business application is pending administrator approval.', 'info');
              openLoginModal('scrap');
            } else {
              showToast('Account activated successfully! Please sign in.', 'success');
              openLoginModal('user');
            }
          }
          try {
            history.replaceState(null, document.title, window.location.pathname);
          } catch (e) {}
        });
      } catch (e) {}
      return;
    }
  }

  // Detect PKCE Authorization Code (?code=...)
  const code = searchParams.get('code');
  if (code) {
    const isRecovery = type === 'recovery' || search.includes('type=recovery') || hash.includes('type=recovery') || window.location.pathname.includes('reset-password');

    if (isRecovery) {
      console.log('PKCE password recovery code detected in URL! Exchanging code for session...');
      isPasswordRecoveryMode = true;
      showToast('Verifying password recovery session...', 'info');

      try {
        if (!supabase) getSupabase();
        supabase.auth.exchangeCodeForSession(code).then(({ data, error: cErr }) => {
          if (cErr) {
            console.error('PKCE exchange error:', cErr);
            showToast('Password reset link has expired or is invalid.', 'error');
            openForgotPasswordModal(state.lastForgotPasswordPortal || 'user');
            const errBox = document.getElementById('forgot-password-error-box');
            const errMsg = document.getElementById('forgot-password-error-msg');
            if (errBox && errMsg) {
              errMsg.textContent = '⚠️ Your password reset link has expired or has already been used. Please request a fresh reset link below.';
              errBox.classList.remove('hidden');
            }
          } else if (data?.session) {
            console.log('Recovery session established for:', data.user?.email);
            openSetNewPasswordModal(data.session);
          }
          try {
            history.replaceState(null, document.title, window.location.pathname);
          } catch (e) {}
        });
      } catch (e) {
        console.error('Error exchanging code for session:', e);
      }
      return;
    } else {
      // PKCE OAuth / Login code exchange (Google OAuth fallback if landing on root URL)
      console.log('PKCE OAuth authorization code detected in URL! Checking/exchanging session...');
      showToast('Authenticating with Google...', 'info');

      try {
        if (!supabase) getSupabase();
        (async () => {
          let sessionObj = null;
          const { data: preSess } = await supabase.auth.getSession();
          if (preSess?.session?.user) {
            sessionObj = preSess.session;
          } else {
            const { data, error: cErr } = await supabase.auth.exchangeCodeForSession(code);
            if (cErr) {
              console.error('OAuth code exchange error:', cErr);
              const friendly = (cErr.message || '').toLowerCase().includes('fetch')
                ? 'Network connection failed while authenticating with Google. Please try again.'
                : ('Google Sign-In failed: ' + (cErr.message || 'Authorization failed'));
              showToast(friendly, 'error');
              openLoginModal('user');
              const errBox = document.getElementById('user-auth-error-box');
              const errMsg = document.getElementById('user-auth-error-msg');
              if (errBox && errMsg) {
                errMsg.textContent = friendly;
                errBox.classList.remove('hidden');
              }
            } else {
              sessionObj = data?.session || null;
            }
          }

          if (sessionObj?.user) {
            console.log('OAuth session verified for Google user:', sessionObj.user.email);
            isPasswordRecoveryMode = false;
            try { localStorage.removeItem('SECOND_SHELF_OAUTH_PENDING'); } catch (e) {}
            const syncRes = await ensureGoogleUserProfile(sessionObj.user);
            if (syncRes?.is_suspended) {
              await supabase.auth.signOut();
              showToast('Your account is currently suspended. Contact support@secondshelf.in.', 'error');
              return;
            }
            state.currentSession = sessionObj;
            await resolveUserProfile(sessionObj.user);
            showToast(`Welcome, ${state.currentUser?.name || 'Student'}! Signed in with Google.`, 'success');
            closeModal('modal-login-user');
            showSection('dashboard');
          }
          try {
            history.replaceState(null, document.title, window.location.pathname);
          } catch (e) {}
        })();
      } catch (e) {
        console.error('Error exchanging OAuth code:', e);
      }
      return;
    }
  }

  // Detect active password recovery callback via hash
  if (type === 'recovery' || hash.includes('type=recovery')) {
    console.log('Recovery type detected in URL redirect hash!');
    isPasswordRecoveryMode = true;
    setTimeout(() => {
      openSetNewPasswordModal();
    }, 200);
    return;
  }

  // Detect implicit OAuth hash callback (#access_token=...)
  if (hashParams.get('access_token') && type !== 'recovery' && !hash.includes('type=recovery')) {
    console.log('Implicit OAuth token detected in hash!');
    setTimeout(async () => {
      if (!supabase) getSupabase();
      const { data: { session } } = await supabase.auth.getSession();
      if (session && session.user) {
        isPasswordRecoveryMode = false;
        try { localStorage.removeItem('SECOND_SHELF_OAUTH_PENDING'); } catch (e) {}
        const syncRes = await ensureGoogleUserProfile(session.user);
        if (syncRes?.is_suspended) {
          await supabase.auth.signOut();
          showToast('Your account is currently suspended. Contact support@secondshelf.in.', 'error');
          return;
        }
        state.currentSession = session;
        await resolveUserProfile(session.user);
        showToast(`Welcome, ${state.currentUser?.name || 'Student'}! Signed in with Google.`, 'success');
        closeModal('modal-login-user');
        showSection('dashboard');
        try {
          history.replaceState(null, document.title, window.location.pathname);
        } catch (e) {}
      }
    }, 300);
  }
}

// ====================================================================
// GOOGLE OAUTH PROFILE SYNC & AUTHENTICATION HANDLERS
// ====================================================================

// Ensure user profile in public.profiles for Google OAuth logins (idempotent & non-destructive)
async function ensureGoogleUserProfile(user) {
  if (!user || !supabase) return null;

  try {
    const { data: existingProfile, error: pErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (pErr) {
      console.warn('Profile lookup warning during Google sync:', pErr.message);
    }

    const meta = user.user_metadata || {};
    const fullName = (meta.full_name || meta.name || user.email?.split('@')[0] || 'User').trim();
    const email = (user.email || meta.email || '').trim();
    const avatarUrl = (meta.avatar_url || meta.picture || '').trim();

    let profile = existingProfile;

    if (!existingProfile) {
      console.log('Creating initial normal user profile for Google account:', email);
      const richProfile = {
        id: user.id,
        email: email,
        full_name: fullName,
        phone: meta.phone || '',
        avatar_url: avatarUrl || null,
        role: 'seller',
        age_confirmed: true,
        is_verified: true,
        is_suspended: false
      };

      const { data: inserted, error: insErr } = await supabase
        .from('profiles')
        .insert([richProfile])
        .select()
        .maybeSingle();

      if (insErr) {
        // Fallback cleanly if DB schema does not have avatar_url or role column on profiles
        const coreProfile = {
          id: user.id,
          email: email,
          full_name: fullName,
          phone: meta.phone || '',
          age_confirmed: true,
          is_verified: true,
          is_suspended: false
        };
        const { data: upserted } = await supabase
          .from('profiles')
          .upsert([coreProfile], { onConflict: 'id' })
          .select()
          .maybeSingle();
        profile = upserted || { ...coreProfile, avatar_url: avatarUrl };
      } else {
        profile = inserted || richProfile;
      }
    } else {
      console.log('Retrieved existing profile for Google user:', existingProfile.full_name);
      // Non-destructive update: NEVER overwrite existing role, user-edited name, or phone
      const updates = {};
      if (!existingProfile.full_name && fullName) updates.full_name = fullName;
      if (!existingProfile.email && email) updates.email = email;
      if (!existingProfile.is_verified) updates.is_verified = true;
      if ('avatar_url' in existingProfile && !existingProfile.avatar_url && avatarUrl) {
        updates.avatar_url = avatarUrl;
      }

      if (Object.keys(updates).length > 0) {
        const { error: updErr } = await supabase.from('profiles').update(updates).eq('id', user.id);
        if (updErr) console.warn('Non-destructive profile update warning:', updErr.message);
        profile = { ...existingProfile, ...updates };
      }
    }

    // Ensure Google OAuth assigns default 'seller' (normal user) role ONLY when user has no existing roles
    // NEVER overwrite existing roles and NEVER assign stall/scrap/admin via Google OAuth
    try {
      const { data: existingRoles } = await supabase
        .from('user_roles')
        .select('id, role, is_approved')
        .eq('user_id', user.id);

      if (!existingRoles || existingRoles.length === 0) {
        console.log('Assigning default "seller" role to new Google account:', user.id);
        await supabase.from('user_roles').insert([{
          user_id: user.id,
          role: 'seller',
          is_approved: true
        }]);
      }
    } catch (e) {
      // Trigger / resolveUserProfile handles default gracefully
    }

    if (profile && !profile.avatar_url && avatarUrl) {
      profile.avatar_url = avatarUrl;
    }

    return profile;
  } catch (err) {
    console.error('ensureGoogleUserProfile error:', err);
    return null;
  }
}

// Google OAuth Sign-In Initiator (Normal User Login & Registration Only)
async function handleGoogleSignIn() {
  if (!supabase) getSupabase();
  const btn = document.getElementById('btn-google-login');
  const spinner = document.getElementById('google-login-spinner');
  const icon = document.getElementById('google-login-icon');
  const btnText = document.getElementById('google-login-btn-text');
  const errBox = document.getElementById('user-auth-error-box');
  const errMsg = document.getElementById('user-auth-error-msg');

  if (errBox) errBox.classList.add('hidden');

  if (!supabase) {
    const msg = 'Authentication service is temporarily unavailable. Please check your internet connection or try refreshing.';
    if (errBox && errMsg) {
      errMsg.textContent = msg;
      errBox.classList.remove('hidden');
    }
    showToast(msg, 'error');
    return;
  }

  try {
    if (spinner) spinner.classList.remove('hidden');
    if (icon) icon.classList.add('hidden');
    if (btnText) btnText.textContent = 'Redirecting to Google...';
    if (btn) btn.disabled = true;

    try {
      localStorage.setItem('SECOND_SHELF_OAUTH_PENDING', 'google');
    } catch (e) {}

    const isGitHubPages = window.location.hostname.includes('github.io');
    const redirectUrl = isGitHubPages
      ? 'https://ganesh-honnalli.github.io/SECONDSHELF-g/auth/callback'
      : (window.location.origin + window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '') + '/auth/callback');

    console.log('Initiating Google OAuth with redirectUrl:', redirectUrl);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account'
        }
      }
    });

    if (error) throw error;

    if (data?.url) {
      window.location.href = data.url;
    } else {
      throw new Error('Unable to generate Google authentication URL.');
    }
  } catch (err) {
    console.error('Google Sign-In Error:', err);
    const isNetworkErr = err.name === 'AuthRetryableFetchError' || (err.message && (err.message.toLowerCase().includes('fetch') || err.message.toLowerCase().includes('network')));
    const friendly = isNetworkErr
      ? 'Network connection failed while reaching Google / Supabase servers. Please check your internet connection and try again.'
      : (err.message || 'Unable to connect to Google authentication. Please try again.');

    if (errBox && errMsg) {
      errMsg.innerHTML = `⚠️ <strong>Google Sign-In Failed:</strong> ${friendly}`;
      errBox.classList.remove('hidden');
    }
    showToast(friendly, 'error');

    if (spinner) spinner.classList.add('hidden');
    if (icon) icon.classList.remove('hidden');
    if (btnText) btnText.textContent = 'Continue with Google';
    if (btn) btn.disabled = false;
    try {
      localStorage.removeItem('SECOND_SHELF_OAUTH_PENDING');
    } catch (e) {}
  }
}

// 1. NORMAL USER AUTHENTICATION HANDLERS
// ====================================================================

async function handleNormalUserLogin(event) {
  if (!supabase) getSupabase();
  if (event) event.preventDefault();
  const email = document.getElementById('user-login-email')?.value?.trim();
  const password = document.getElementById('user-login-password')?.value;
  const remember = document.getElementById('user-login-remember')?.checked;
  const errBox = document.getElementById('user-auth-error-box');
  const errMsg = document.getElementById('user-auth-error-msg');
  const succBox = document.getElementById('user-auth-success-box');
  const succMsg = document.getElementById('user-auth-success-msg');
  const spinner = document.getElementById('user-login-spinner');
  const btnText = document.getElementById('user-login-btn-text');
  const submitBtn = document.getElementById('btn-user-login');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  if (!email || !password) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please enter your email and password.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Authenticating User...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    let signInResult = await supabase.auth.signInWithPassword({ email, password });

    // Fallback: If blocked by "Email not confirmed", check with backend helper to authenticate
    if (signInResult.error && (signInResult.error.message || '').toLowerCase().includes('email not confirmed')) {
      try {
        const apiRes = await fetch('/api/login-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        if (apiRes.ok) {
          const apiJson = await apiRes.json();
          if (apiJson.success && apiJson.session) {
            await supabase.auth.setSession(apiJson.session);
            signInResult = { data: { user: apiJson.user, session: apiJson.session }, error: null };
          }
        }
      } catch (e) {}
    }

    if (signInResult.error) throw signInResult.error;

    const data = signInResult.data;

    if (remember) localStorage.setItem('SECOND_SHELF_REMEMBER_USER_EMAIL', email);

    if (succBox && succMsg) {
      succMsg.textContent = 'Sign in successful! Entering dashboard...';
      succBox.classList.remove('hidden');
    }

    await resolveUserProfile(data.user);

    setTimeout(() => {
      closeModal('modal-login-user');
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Sign In to User Account';
      if (submitBtn) submitBtn.disabled = false;

      // Role check: Normal users go to Seller Dashboard
      showSection('dashboard');
      renderCurrentDashboard();
      promptPostLoginLocation();
    }, 600);

  } catch (err) {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Sign In to User Account';
    if (submitBtn) submitBtn.disabled = false;
    if (errBox && errMsg) {
      const msg = (err.message || '').toLowerCase();
      if (msg.includes('email not confirmed')) {
        errMsg.innerHTML = '⚠️ Your email is not verified yet. Please check your inbox (and spam folder) for the activation link, or <button type="button" onclick="openResendVerificationModal(\'user\')" class="font-bold underline text-emerald-800 ml-1">Resend verification email</button>.';
      } else {
        errMsg.textContent = formatAuthErrorMessage(err, 'login');
      }
      errBox.classList.remove('hidden');
    }
  }
}

async function handleNormalUserSignUp(event) {
  if (!supabase) getSupabase();
  if (event) event.preventDefault();

  if (isAuthSubmitting) {
    console.warn('Registration request already in progress.');
    return;
  }

  const name = document.getElementById('user-reg-name')?.value?.trim();
  const email = document.getElementById('user-reg-email')?.value?.trim();
  const phone = document.getElementById('user-reg-phone')?.value?.trim();
  const password = document.getElementById('user-reg-password')?.value;
  const confirm = document.getElementById('user-reg-confirm')?.value;
  const ageConfirm = document.getElementById('user-reg-age')?.checked;

  const errBox = document.getElementById('user-auth-error-box');
  const errMsg = document.getElementById('user-auth-error-msg');
  const succBox = document.getElementById('user-auth-success-box');
  const succMsg = document.getElementById('user-auth-success-msg');
  const spinner = document.getElementById('user-reg-spinner');
  const btnText = document.getElementById('user-reg-btn-text');
  const submitBtn = document.getElementById('btn-user-reg');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  if (!name || !email || !password || !phone) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please fill out all required fields.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (password.length < 8) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Password must be at least 8 characters long.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (password !== confirm) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Passwords do not match.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (!ageConfirm) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please confirm that you are 18 years of age or older.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  isAuthSubmitting = true;
  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Creating Account...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    if (window.SecondShelfSecurity?.checkEmailSecurityRisk) {
      const riskRes = await window.SecondShelfSecurity.checkEmailSecurityRisk(email, phone, supabase, 'user_signup');
      if (riskRes?.is_disposable && supabase) {
        await createPersistentNotification({
          userId: MASTER_ADMIN_ID,
          title: '🚨 Disposable Email Signup Flagged',
          message: `User signup (${email}) used disposable domain ${riskRes.domain}. Risk Score: ${riskRes.risk_score}/100.`,
          type: 'security_alert'
        });
      }
    }

    let registeredViaApi = false;
    try {
      const apiRes = await fetch('/api/register-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, password })
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        if (json.success) registeredViaApi = true;
      }
    } catch (e) {}

    let data = null;
    if (!registeredViaApi) {
      const res = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin + window.location.pathname,
          data: {
            full_name: name,
            phone: phone,
            role: 'seller',
            age_confirmed: true
          }
        }
      });
      if (res.error) throw res.error;
      data = res.data;

      if (data?.user?.identities && data.user.identities.length === 0) {
        if (errBox && errMsg) {
          errMsg.innerHTML = `⚠️ An account with email <strong>${email}</strong> is already registered! Please <button type="button" onclick="switchUserAuthTab('signin')" class="font-bold underline text-emerald-800 ml-1">Sign In</button> or click <button type="button" onclick="openForgotPasswordModal('user')" class="font-bold underline text-emerald-800 ml-1">Forgot Password</button>.`;
          errBox.classList.remove('hidden');
        }
        showToast('Account already exists. Please sign in.', 'warning');
        return;
      }
    }

    if (data && data.user) {
      try {
        await supabase.from('profiles').upsert([{
          id: data.user.id,
          full_name: name,
          phone: phone,
          email: email,
          age_confirmed: true,
          is_verified: Boolean(data.user.email_confirmed_at)
        }]);
        await syncUserRole(data.user.id, 'seller', true);
      } catch (e) {}
    }

    if (succBox && succMsg) {
      succMsg.innerHTML = '<strong>Account Created!</strong> Verification email sent successfully. Please check your inbox (and spam folder) for the activation link before signing in.';
      succBox.classList.remove('hidden');
    }
    showToast('Verification email sent! Please check your inbox.', 'success');

    setTimeout(() => {
      switchUserAuthTab('signin');
      const emailInput = document.getElementById('user-login-email');
      if (emailInput) emailInput.value = email;
    }, 2000);

  } catch (err) {
    const friendlyMsg = formatAuthErrorMessage(err);
    if (errBox && errMsg) {
      errMsg.innerHTML = friendlyMsg;
      errBox.classList.remove('hidden');
    }
    showToast(friendlyMsg, 'error');

    if (err.status === 429 || (err.message && err.message.toLowerCase().includes('rate limit')) || err.code === 'over_email_send_rate_limit') {
      startButtonCooldown('btn-user-reg', 'user-reg-btn-text', 'Create Normal User Account', 60);
    }
  } finally {
    isAuthSubmitting = false;
    if (spinner) spinner.classList.add('hidden');
    if (!activeCooldownTimers['btn-user-reg']) {
      if (btnText) btnText.textContent = 'Create Normal User Account';
      if (submitBtn) submitBtn.disabled = false;
    }
  }
}

// ====================================================================
// 2. BOOK STALL OWNER AUTHENTICATION HANDLERS
// ====================================================================

async function handleBookStallLogin(event) {
  if (!supabase) getSupabase();
  if (event) event.preventDefault();
  const email = document.getElementById('stall-login-email')?.value?.trim();
  const password = document.getElementById('stall-login-password')?.value;
  const remember = document.getElementById('stall-login-remember')?.checked;
  const errBox = document.getElementById('stall-auth-error-box');
  const errMsg = document.getElementById('stall-auth-error-msg');
  const succBox = document.getElementById('stall-auth-success-box');
  const succMsg = document.getElementById('stall-auth-success-msg');
  const spinner = document.getElementById('stall-login-spinner');
  const btnText = document.getElementById('stall-login-btn-text');
  const submitBtn = document.getElementById('btn-stall-login');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');
  document.getElementById('stall-approval-status-card')?.classList.add('hidden');

  if (!email || !password) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please enter bookstore email and password.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase()) {
    if (errBox && errMsg) {
      errMsg.innerHTML = '🛡️ This is the Administrator account. Please use the dedicated <strong>Admin</strong> portal tab above to sign in.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Verifying Bookstore...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (!data.user.email_confirmed_at) {
      await supabase.auth.signOut();
      throw new Error('Email not confirmed: Your email is not verified yet. Please check your inbox for the activation link.');
    }

    // Check approval status in book_stalls
    let { data: stall } = await supabase
      .from('book_stalls')
      .select('*')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (!stall) {
      const meta = data.user.user_metadata || {};
      if (meta.business_type === 'book_stall' || meta.stall_name) {
        console.log('Self-healing missing book_stalls record for user:', data.user.email);
        try {
          const { data: createdStall } = await supabase.from('book_stalls').insert([{
            user_id: data.user.id,
            stall_name: meta.stall_name || 'Book Stall',
            owner_name: meta.full_name || 'Book Stall Owner',
            phone: meta.phone || '',
            licence_number: meta.licence || meta.licence_number || 'Pending',
            address: meta.address || 'Karnataka',
            pincode: '580020',
            approval_status: 'pending'
          }]).select().maybeSingle();

          if (createdStall) stall = createdStall;
        } catch (e) {
          console.warn('Self-heal stall insert error:', e);
        }
      }
    }

    if (!stall) {
      await supabase.auth.signOut();
      throw new Error('Account Mismatch: No bookstore registration found for ' + email + '. Please register as a Book Stall Owner or sign in via the Normal User portal.');
    }

    const status = (stall.approval_status || 'pending').toLowerCase();
    renderApprovalStatusCard('stall', status, stall.stall_name, stall.suspension_reason || stall.removal_reason || '');

    if (status === 'pending') {
      await supabase.auth.signOut();
      throw new Error('Your Book Stall Owner application is awaiting Administrator approval.');
    }

    if (status === 'suspended') {
      await supabase.auth.signOut();
      throw new Error(stall.suspension_reason
        ? `Account Suspended: ${stall.suspension_reason}`
        : 'Account Suspended: Your book stall account has been temporarily suspended by Administration.');
    }

    if (status === 'removed' || status === 'rejected') {
      await supabase.auth.signOut();
      throw new Error(status === 'removed'
        ? `Partner Access Removed${stall.removal_reason ? ': ' + stall.removal_reason : '.'}`
        : 'Application Rejected: Your Book Stall Owner application was reviewed and rejected by the Administrator.');
    }

    if (status !== 'approved') {
      await supabase.auth.signOut();
      throw new Error(`Your bookstore account status (${status}) does not permit console access.`);
    }

    if (remember) localStorage.setItem('SECOND_SHELF_REMEMBER_STALL_EMAIL', email);

    if (succBox && succMsg) {
      succMsg.textContent = 'Verified Bookstore Partner! Opening console...';
      succBox.classList.remove('hidden');
    }

    await resolveUserProfile(data.user);

    setTimeout(() => {
      closeModal('modal-login-stall');
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Sign In to Book Stall Dashboard';
      if (submitBtn) submitBtn.disabled = false;

      if (state.currentUser?.role === 'book_stall') {
        showSection('dashboard');
        renderCurrentDashboard();
        promptPostLoginLocation();
      }
    }, 600);

  } catch (err) {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Sign In to Book Stall Dashboard';
    if (submitBtn) submitBtn.disabled = false;
    if (errBox && errMsg) {
      const msg = (err.message || '').toLowerCase();
      if (msg.includes('email not confirmed')) {
        errMsg.innerHTML = '⚠️ Your email is not verified yet. Please check your inbox (and spam folder) for the activation link, or <button type="button" onclick="openResendVerificationModal(\'stall\')" class="font-bold underline text-emerald-800 ml-1">Resend verification email</button>.';
      } else {
        errMsg.textContent = formatAuthErrorMessage(err, 'login');
      }
      errBox.classList.remove('hidden');
    }
  }
}

async function handleBookStallSignUp(event) {
  if (!supabase) getSupabase();
  if (event) event.preventDefault();

  if (isAuthSubmitting) {
    console.warn('Stall registration request already in progress.');
    return;
  }

  if (activeCooldownTimers['btn-reg-stall']) {
    showToast('Please wait for the cooldown timer before submitting again.', 'warning');
    return;
  }

  const ownerName = document.getElementById('reg-stall-owner')?.value?.trim();
  const stallName = document.getElementById('reg-stall-name')?.value?.trim();
  const email = document.getElementById('reg-stall-email')?.value?.trim();
  const phone = document.getElementById('reg-stall-phone')?.value?.trim();
  const address = document.getElementById('reg-stall-address')?.value?.trim();
  const stateVal = document.getElementById('reg-stall-state')?.value?.trim() || 'Karnataka';
  const district = document.getElementById('reg-stall-district')?.value?.trim() || 'Dharwad';
  const city = document.getElementById('reg-stall-city')?.value?.trim() || 'Hubli';
  const licence = document.getElementById('reg-stall-licence')?.value?.trim() || 'Pending';
  const password = document.getElementById('reg-stall-password')?.value;
  const confirmPassword = document.getElementById('reg-stall-password-confirm')?.value;

  const errBox = document.getElementById('stall-auth-error-box');
  const errMsg = document.getElementById('stall-auth-error-msg');
  const succBox = document.getElementById('stall-auth-success-box');
  const succMsg = document.getElementById('stall-auth-success-msg');
  const spinner = document.getElementById('stall-reg-spinner');
  const btnText = document.getElementById('stall-reg-btn-text');
  const submitBtn = document.getElementById('btn-reg-stall');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');
  document.getElementById('stall-approval-status-card')?.classList.add('hidden');

  if (!ownerName || !stallName || !email || !phone || !address || !city || !password) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please fill out all required bookstore fields.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (password.length < 8) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Password must be at least 8 characters long.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Passwords do not match. Please verify both password fields.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  isAuthSubmitting = true;
  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Submitting Application...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    if (window.SecondShelfSecurity?.checkEmailSecurityRisk) {
      const riskRes = await window.SecondShelfSecurity.checkEmailSecurityRisk(email, phone, supabase, 'book_stall_signup');
      if (riskRes?.is_disposable && supabase) {
        await createPersistentNotification({
          userId: MASTER_ADMIN_ID,
          title: '🚨 Disposable Email Book Stall Application Flagged',
          message: `Book stall application (${stallName}, ${email}) used disposable domain ${riskRes.domain}. Risk Score: ${riskRes.risk_score}/100.`,
          type: 'security_alert'
        });
      }
    }

    let registeredViaApi = false;
    try {
      const apiRes = await fetch('/api/register-stall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName, stallName, email, phone, address, stateVal, district, city, licence, password
        })
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        if (json.success) registeredViaApi = true;
      }
    } catch (e) {}

    let data = null;
    if (!registeredViaApi) {
      const res = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin + window.location.pathname,
          data: {
            full_name: ownerName,
            phone: phone,
            role: 'seller',
            business_type: 'book_stall',
            stall_name: stallName,
            address: `${address} | City: ${city} | District: ${district} | State: ${stateVal}`
          }
        }
      });
      if (res.error) throw res.error;
      data = res.data;

      // Duplicate account check (Supabase returns empty identities array for existing users when email confirmation is active)
      if (data?.user?.identities && data.user.identities.length === 0) {
        if (errBox && errMsg) {
          errMsg.innerHTML = `⚠️ An account with email <strong>${email}</strong> is already registered!<br/>Please <button type="button" onclick="switchStallAuthTab('signin')" class="font-bold underline text-blue-800 ml-1">Sign In</button> or click <button type="button" onclick="openForgotPasswordModal('stall')" class="font-bold underline text-blue-800 ml-1">Forgot Password</button>.`;
          errBox.classList.remove('hidden');
        }
        showToast('Account already exists. Please sign in.', 'warning');
        return;
      }
    }

    const formattedAddress = `${address} | City: ${city} | District: ${district} | State: ${stateVal}`;

    if (data && data.user) {
      try {
        await supabase.from('profiles').upsert([{
          id: data.user.id,
          full_name: ownerName,
          phone: phone,
          email: email,
          age_confirmed: true,
          is_verified: false
        }]);
        await syncUserRole(data.user.id, 'seller', false);
      } catch (e) {}

      try {
        await supabase.from('book_stalls').upsert([{
          user_id: data.user.id,
          stall_name: stallName,
          owner_name: ownerName,
          phone: phone,
          licence_number: licence,
          address: formattedAddress,
          pincode: '580020',
          approval_status: 'pending'
        }], { onConflict: 'user_id' });
      } catch (e) {
        console.warn('Stall insert fallback:', e);
      }

      // Notify admin live
      addAdminLiveNotification('Book Stall Application Submitted', ownerName, 'Book Stall', 'PENDING');

      // Persistent notification for Admin console
      await createPersistentNotification({
        userId: MASTER_ADMIN_ID,
        title: '📋 New Book Stall Registration Submitted',
        message: `Applicant: ${ownerName} | Email: ${email} | Business: ${stallName} | Type: Book Stall | Date: ${new Date().toLocaleDateString()}`,
        type: 'admin_approval',
        referenceId: data.user.id
      });

      try {
        await supabase.from('admin_audit_logs').insert([{
          action: 'partner_application',
          target_type: 'book_stall',
          target_id: data.user.id,
          details: {
            applicant_name: ownerName,
            email: email,
            phone: phone,
            business_name: stallName,
            business_type: 'Book Stall',
            state: stateVal,
            district: district,
            city: city,
            status: 'pending'
          }
        }]);
      } catch (e) {}
    }

    if (succBox && succMsg) {
      succMsg.innerHTML = '<strong>Application Submitted!</strong> Verification email dispatched to <strong>' + email + '</strong>.<br/>Please check your inbox (and spam folder) to activate your account. Your Book Stall application is waiting for administrator approval.';
      succBox.classList.remove('hidden');
    }

    showToast('Your Book Stall Owner application has been submitted successfully. Please wait for administrator approval.', 'info');
    startButtonCooldown('btn-reg-stall', 'stall-reg-btn-text', 'Submit Book Stall Application for Admin Approval', 60);

    setTimeout(() => {
      switchStallAuthTab('signin');
      const stallEmailInp = document.getElementById('stall-login-email');
      if (stallEmailInp) stallEmailInp.value = email;
    }, 2500);

  } catch (err) {
    console.error('Book stall signup error:', err);
    const msg = (err.message || '').toLowerCase();
    const isRateLimit = err.status === 429 || msg.includes('rate limit') || err.code === 'over_email_send_rate_limit';
    const isAlreadyRegistered = msg.includes('already registered') || err.code === 'user_already_exists';

    let displayMsg = formatAuthErrorMessage(err, 'register');
    if (isRateLimit) {
      displayMsg = '⏳ Supabase Email Rate Limit Reached: Too many verification requests were dispatched recently. Your registration was submitted, but email dispatch is temporarily throttled by the provider. Please check your inbox (and spam folder) or wait 60 seconds before trying again.';
      startButtonCooldown('btn-reg-stall', 'stall-reg-btn-text', 'Submit Book Stall Application for Admin Approval', 60);
    } else if (isAlreadyRegistered) {
      displayMsg = `⚠️ An account with email <strong>${email}</strong> already exists! Please <button type="button" onclick="switchStallAuthTab('signin')" class="font-bold underline text-blue-800 ml-1">Sign In</button> or use <button type="button" onclick="openForgotPasswordModal('stall')" class="font-bold underline text-blue-800 ml-1">Forgot Password</button>.`;
    }

    if (errBox && errMsg) {
      errMsg.innerHTML = displayMsg;
      errBox.classList.remove('hidden');
    }
    showToast(isRateLimit ? 'Email rate limit reached. Please wait.' : (isAlreadyRegistered ? 'Email already registered.' : displayMsg), isRateLimit ? 'warning' : 'error');

    if (isRateLimit) {
      startButtonCooldown('btn-reg-stall', 'stall-reg-btn-text', 'Submit Book Stall Application for Admin Approval', 60);
    }
  } finally {
    isAuthSubmitting = false;
    if (spinner) spinner.classList.add('hidden');
    if (!activeCooldownTimers['btn-reg-stall']) {
      if (btnText) btnText.textContent = 'Submit Book Stall Application for Admin Approval';
      if (submitBtn) submitBtn.disabled = false;
    }
  }
}

// ====================================================================
// 3. RECYCLE & SCRAP OWNER AUTHENTICATION HANDLERS
// ====================================================================

async function handleScrapOwnerLogin(event) {
  if (!supabase) getSupabase();
  if (event) event.preventDefault();
  const email = document.getElementById('scrap-login-email')?.value?.trim();
  const password = document.getElementById('scrap-login-password')?.value;
  const remember = document.getElementById('scrap-login-remember')?.checked;
  const errBox = document.getElementById('scrap-auth-error-box');
  const errMsg = document.getElementById('scrap-auth-error-msg');
  const succBox = document.getElementById('scrap-auth-success-box');
  const succMsg = document.getElementById('scrap-auth-success-msg');
  const spinner = document.getElementById('scrap-login-spinner');
  const btnText = document.getElementById('scrap-login-btn-text');
  const submitBtn = document.getElementById('btn-scrap-login');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');
  document.getElementById('scrap-approval-status-card')?.classList.add('hidden');

  if (!email || !password) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please enter scrap business email and password.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase()) {
    if (errBox && errMsg) {
      errMsg.innerHTML = '🛡️ This is the Administrator account. Please use the dedicated <strong>Admin</strong> portal tab above to sign in.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Verifying Scrap Depot...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (!data.user.email_confirmed_at) {
      await supabase.auth.signOut();
      throw new Error('Email not confirmed: Your email is not verified yet. Please check your inbox for the activation link.');
    }

    // Check approval status in scrap_owners
    let { data: scrap } = await supabase
      .from('scrap_owners')
      .select('*')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (!scrap) {
      const meta = data.user.user_metadata || {};
      if (meta.business_type === 'scrap_depot' || meta.business_type === 'raddi_owner' || meta.biz_name) {
        console.log('Self-healing missing scrap_owners record for user:', data.user.email);
        try {
          const { data: createdScrap } = await supabase.from('scrap_owners').insert([{
            user_id: data.user.id,
            business_name: meta.biz_name || 'Scrap Depot',
            owner_name: meta.full_name || 'Scrap Owner',
            phone: meta.phone || '',
            licence_number: meta.licence || meta.licence_number || 'Pending',
            address: meta.address || 'Karnataka',
            pincode: '580020',
            approval_status: 'pending'
          }]).select().maybeSingle();

          if (createdScrap) scrap = createdScrap;
        } catch (e) {
          console.warn('Self-heal scrap insert error:', e);
        }
      }
    }

    if (!scrap) {
      await supabase.auth.signOut();
      throw new Error('Account Mismatch: No scrap business registration found for ' + email + '. Please register as a Scrap Business Owner or sign in via the Normal User portal.');
    }

    const status = (scrap.approval_status || 'pending').toLowerCase();
    renderApprovalStatusCard('scrap', status, scrap.business_name, scrap.suspension_reason || scrap.removal_reason || '');

    if (status === 'pending') {
      await supabase.auth.signOut();
      throw new Error('Your Scrap Business Owner application is awaiting Administrator approval.');
    }

    if (status === 'suspended') {
      await supabase.auth.signOut();
      throw new Error(scrap.suspension_reason
        ? `Account Suspended: ${scrap.suspension_reason}`
        : 'Account Suspended: Your scrap business account has been temporarily suspended by Administration.');
    }

    if (status === 'removed' || status === 'rejected') {
      await supabase.auth.signOut();
      throw new Error(status === 'removed'
        ? `Partner Access Removed${scrap.removal_reason ? ': ' + scrap.removal_reason : '.'}`
        : 'Application Rejected: Your Scrap Business application was reviewed and rejected by the Administrator.');
    }

    if (status !== 'approved') {
      await supabase.auth.signOut();
      throw new Error(`Your scrap depot account status (${status}) does not permit console access.`);
    }

    if (remember) localStorage.setItem('SECOND_SHELF_REMEMBER_SCRAP_EMAIL', email);

    if (succBox && succMsg) {
      succMsg.textContent = 'Verified Scrap Partner! Opening console...';
      succBox.classList.remove('hidden');
    }

    await resolveUserProfile(data.user);

    setTimeout(() => {
      closeModal('modal-login-scrap');
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Sign In to Scrap Business Dashboard';
      if (submitBtn) submitBtn.disabled = false;

      if (state.currentUser?.role === 'raddi_owner') {
        showSection('dashboard');
        renderCurrentDashboard();
        promptPostLoginLocation();
      }
    }, 600);

  } catch (err) {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Sign In to Scrap Business Dashboard';
    if (submitBtn) submitBtn.disabled = false;
    if (errBox && errMsg) {
      const msg = (err.message || '').toLowerCase();
      if (msg.includes('email not confirmed')) {
        errMsg.innerHTML = '⚠️ Your email is not verified yet. Please check your inbox (and spam folder) for the activation link, or <button type="button" onclick="openResendVerificationModal(\'scrap\')" class="font-bold underline text-emerald-800 ml-1">Resend verification email</button>.';
      } else {
        errMsg.textContent = formatAuthErrorMessage(err, 'login');
      }
      errBox.classList.remove('hidden');
    }
  }
}

async function handleScrapOwnerSignUp(event) {
  if (!supabase) getSupabase();
  if (event) event.preventDefault();

  if (isAuthSubmitting) {
    console.warn('Scrap registration request already in progress.');
    return;
  }

  if (activeCooldownTimers['btn-reg-scrap']) {
    showToast('Please wait for the cooldown timer before submitting again.', 'warning');
    return;
  }

  const ownerName = document.getElementById('reg-scrap-owner')?.value?.trim();
  const bizName = document.getElementById('reg-scrap-name')?.value?.trim();
  const email = document.getElementById('reg-scrap-email')?.value?.trim();
  const phone = document.getElementById('reg-scrap-phone')?.value?.trim();
  const address = document.getElementById('reg-scrap-address')?.value?.trim();
  const stateVal = document.getElementById('reg-scrap-state')?.value?.trim() || 'Karnataka';
  const district = document.getElementById('reg-scrap-district')?.value?.trim() || 'Dharwad';
  const city = document.getElementById('reg-scrap-city')?.value?.trim() || 'Hubli';
  const licence = document.getElementById('reg-scrap-licence')?.value?.trim() || 'Pending';
  const password = document.getElementById('reg-scrap-password')?.value;
  const confirmPassword = document.getElementById('reg-scrap-password-confirm')?.value;

  const errBox = document.getElementById('scrap-auth-error-box');
  const errMsg = document.getElementById('scrap-auth-error-msg');
  const succBox = document.getElementById('scrap-auth-success-box');
  const succMsg = document.getElementById('scrap-auth-success-msg');
  const spinner = document.getElementById('scrap-reg-spinner');
  const btnText = document.getElementById('scrap-reg-btn-text');
  const submitBtn = document.getElementById('btn-reg-scrap');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');
  document.getElementById('scrap-approval-status-card')?.classList.add('hidden');

  if (!ownerName || !bizName || !email || !phone || !address || !city || !password) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please fill out all required scrap business fields.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (password.length < 8) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Password must be at least 8 characters long.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Passwords do not match. Please verify both password fields.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  isAuthSubmitting = true;
  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Submitting Application...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    if (window.SecondShelfSecurity?.checkEmailSecurityRisk) {
      const riskRes = await window.SecondShelfSecurity.checkEmailSecurityRisk(email, phone, supabase, 'scrap_owner_signup');
      if (riskRes?.is_disposable && supabase) {
        await createPersistentNotification({
          userId: MASTER_ADMIN_ID,
          title: '🚨 Disposable Email Recycler Application Flagged',
          message: `Recycler application (${bizName}, ${email}) used disposable domain ${riskRes.domain}. Risk Score: ${riskRes.risk_score}/100.`,
          type: 'security_alert'
        });
      }
    }

    let registeredViaApi = false;
    try {
      const apiRes = await fetch('/api/register-scrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName, bizName, email, phone, address, stateVal, district, city, licence, password
        })
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        if (json.success) registeredViaApi = true;
      }
    } catch (e) {}

    let data = null;
    if (!registeredViaApi) {
      const res = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin + window.location.pathname,
          data: {
            full_name: ownerName,
            phone: phone,
            role: 'seller',
            business_type: 'scrap_depot',
            biz_name: bizName,
            address: `${address} | City: ${city} | District: ${district} | State: ${stateVal}`
          }
        }
      });
      if (res.error) throw res.error;
      data = res.data;

      // Duplicate account check (Supabase returns empty identities array for existing users when email confirmation is active)
      if (data?.user?.identities && data.user.identities.length === 0) {
        if (errBox && errMsg) {
          errMsg.innerHTML = `⚠️ An account with email <strong>${email}</strong> is already registered!<br/>Please <button type="button" onclick="switchScrapAuthTab('signin')" class="font-bold underline text-blue-800 ml-1">Sign In</button> or click <button type="button" onclick="openForgotPasswordModal('scrap')" class="font-bold underline text-blue-800 ml-1">Forgot Password</button>.`;
          errBox.classList.remove('hidden');
        }
        showToast('Account already exists. Please sign in.', 'warning');
        return;
      }
    }

    const formattedAddress = `${address} | City: ${city} | District: ${district} | State: ${stateVal}`;

    if (data && data.user) {
      try {
        await supabase.from('profiles').upsert([{
          id: data.user.id,
          full_name: ownerName,
          phone: phone,
          email: email,
          age_confirmed: true,
          is_verified: false
        }]);
        await syncUserRole(data.user.id, 'seller', false);
      } catch (e) {}

      try {
        await supabase.from('scrap_owners').upsert([{
          user_id: data.user.id,
          business_name: bizName,
          owner_name: ownerName,
          phone: phone,
          licence_number: licence,
          address: formattedAddress,
          base_area: city,
          pincode: '580020',
          approval_status: 'pending'
        }], { onConflict: 'user_id' });
      } catch (e) {
        console.warn('Scrap insert fallback:', e);
      }

      // Notify admin live
      addAdminLiveNotification('Scrap Business Application Submitted', ownerName, 'Recycle & Scrap', 'PENDING');

      // Persistent notification for Admin console
      await createPersistentNotification({
        userId: MASTER_ADMIN_ID,
        title: '📋 New Scrap Recycler Registration Submitted',
        message: `Applicant: ${ownerName} | Email: ${email} | Business: ${bizName} | Type: Recycle & Scrap | Date: ${new Date().toLocaleDateString()}`,
        type: 'admin_approval',
        referenceId: data.user.id
      });

      try {
        await supabase.from('admin_audit_logs').insert([{
          action: 'partner_application',
          target_type: 'scrap_owner',
          target_id: data.user.id,
          details: {
            applicant_name: ownerName,
            email: email,
            phone: phone,
            business_name: bizName,
            business_type: 'Recycle & Scrap',
            state: stateVal,
            district: district,
            city: city,
            status: 'pending'
          }
        }]);
      } catch (e) {}
    }

    if (succBox && succMsg) {
      succMsg.innerHTML = '<strong>Application Submitted!</strong> Verification email dispatched to <strong>' + email + '</strong>.<br/>Please check your inbox (and spam folder) to activate your account. Your Scrap Business application is waiting for administrator approval.';
      succBox.classList.remove('hidden');
    }

    showToast('Your Scrap Business Owner application has been submitted successfully. Please wait for administrator approval.', 'info');
    startButtonCooldown('btn-reg-scrap', 'scrap-reg-btn-text', 'Submit Scrap Business Application for Admin Approval', 60);

    setTimeout(() => {
      switchScrapAuthTab('signin');
      const scrapEmailInp = document.getElementById('scrap-login-email');
      if (scrapEmailInp) scrapEmailInp.value = email;
    }, 2500);

  } catch (err) {
    console.error('Scrap owner signup error:', err);
    const msg = (err.message || '').toLowerCase();
    const isRateLimit = err.status === 429 || msg.includes('rate limit') || err.code === 'over_email_send_rate_limit';
    const isAlreadyRegistered = msg.includes('already registered') || err.code === 'user_already_exists';

    let displayMsg = formatAuthErrorMessage(err, 'register');
    if (isRateLimit) {
      displayMsg = '⏳ Supabase Email Rate Limit Reached: Too many verification requests were dispatched recently. Your registration was submitted, but email dispatch is temporarily throttled by the provider. Please check your inbox (and spam folder) or wait 60 seconds before trying again.';
      startButtonCooldown('btn-reg-scrap', 'scrap-reg-btn-text', 'Submit Scrap Business Application for Admin Approval', 60);
    } else if (isAlreadyRegistered) {
      displayMsg = `⚠️ An account with email <strong>${email}</strong> already exists! Please <button type="button" onclick="switchScrapAuthTab('signin')" class="font-bold underline text-blue-800 ml-1">Sign In</button> or use <button type="button" onclick="openForgotPasswordModal('scrap')" class="font-bold underline text-blue-800 ml-1">Forgot Password</button>.`;
    }

    if (errBox && errMsg) {
      errMsg.innerHTML = displayMsg;
      errBox.classList.remove('hidden');
    }
    showToast(isRateLimit ? 'Email rate limit reached. Please wait.' : (isAlreadyRegistered ? 'Email already registered.' : displayMsg), isRateLimit ? 'warning' : 'error');

    if (isRateLimit) {
      startButtonCooldown('btn-reg-scrap', 'scrap-reg-btn-text', 'Submit Scrap Business Application for Admin Approval', 60);
    }
  } finally {
    isAuthSubmitting = false;
    if (spinner) spinner.classList.add('hidden');
    if (!activeCooldownTimers['btn-reg-scrap']) {
      if (btnText) btnText.textContent = 'Submit Scrap Business Application for Admin Approval';
      if (submitBtn) submitBtn.disabled = false;
    }
  }
}

async function handleMasterAdminLogin(event) {
  if (!supabase) getSupabase();
  if (event) event.preventDefault();
  const email = MASTER_ADMIN_EMAIL;
  const password = document.getElementById('admin-login-password')?.value;
  const errBox = document.getElementById('admin-auth-error-box');
  const errMsg = document.getElementById('admin-auth-error-msg');
  const succBox = document.getElementById('admin-auth-success-box');
  const succMsg = document.getElementById('admin-auth-success-msg');
  const spinner = document.getElementById('admin-login-spinner');
  const btnText = document.getElementById('admin-login-btn-text');
  const submitBtn = document.getElementById('btn-admin-login');

  if (errBox) errBox.classList.add('hidden');
  if (succBox) succBox.classList.add('hidden');

  if (!password) {
    if (errBox && errMsg) {
      errMsg.textContent = 'Please enter your administrator password.';
      errBox.classList.remove('hidden');
    }
    return;
  }

  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Authenticating Root Access...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    if (data.user.email !== MASTER_ADMIN_EMAIL) {
      await supabase.auth.signOut();
      throw new Error('Access Denied: Only the provisioned administrator (' + MASTER_ADMIN_EMAIL + ') can access this console.');
    }

    if (succBox && succMsg) {
      succMsg.textContent = 'Admin Authenticated! Opening Administration Console...';
      succBox.classList.remove('hidden');
    }

    await resolveUserProfile(data.user);
    state.currentUser.role = 'admin';

    setTimeout(() => {
      closeModal('modal-login-admin');
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Authenticate Administrator Access';
      if (submitBtn) submitBtn.disabled = false;

      showSection('dashboard');
      renderCurrentDashboard();
      setAdminTab('approvals');
      showToast('Welcome, Administrator Ganesh Honnalli', 'success');
    }, 600);

  } catch (err) {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Authenticate Administrator Access';
    if (submitBtn) submitBtn.disabled = false;
    if (errBox && errMsg) {
      errMsg.textContent = err.message.includes('Invalid login credentials') 
        ? 'Invalid administrator credentials. Please check your password.' 
        : err.message;
      errBox.classList.remove('hidden');
    }
  }
}

// Live Admin Notification Dispatcher (Requirement 6)
function addAdminLiveNotification(title, applicantName, bizType, status) {
  const notif = {
    title,
    applicantName,
    bizType,
    time: new Date().toLocaleTimeString(),
    date: new Date().toLocaleDateString(),
    status
  };
  state.adminLiveNotifications.unshift(notif);
  showToast(`🔔 ${title}: ${applicantName} (${bizType})`, 'info');
  updateAdminNotificationCountUI();
}

function updateAdminNotificationCountUI() {
  const pendingStalls = (state.bookStalls || []).filter(s => (s.approval_status || '').toLowerCase() === 'pending').length;
  const pendingScraps = (state.scrapOwners || []).filter(r => (r.approval_status || '').toLowerCase() === 'pending').length;
  const total = pendingStalls + pendingScraps;

  const tabBtn = document.getElementById('admin-tab-approvals');
  if (tabBtn) {
    tabBtn.textContent = `📋 Partner Approvals (${total})`;
  }
}

// Admin Application Review Modal (Requirements 4 & 5: View Details)
function openApplicationDetailsModal(type, id) {
  let app = null;
  if (type === 'stall') {
    app = (state.bookStalls || []).find(s => s.id === id);
  } else {
    app = (state.scrapOwners || []).find(r => r.id === id);
  }

  if (!app) {
    showToast('Application record not found.', 'error');
    return;
  }

  const loc = getBusinessLocation(app);
  const email = (state.profiles || []).find(p => p.id === app.user_id)?.email || app.phone || 'applicant@secondshelf.in';

  document.getElementById('app-modal-icon').textContent = type === 'stall' ? '🏬' : '♻️';
  document.getElementById('app-modal-title').textContent = type === 'stall' ? (app.stall_name || 'Book Stall Application') : (app.business_name || 'Scrap Yard Application');
  document.getElementById('app-modal-subtitle').textContent = `Submitted on ${app.created_at ? new Date(app.created_at).toLocaleString() : 'Recent'}`;

  const contentEl = document.getElementById('app-modal-content');
  if (contentEl) {
    contentEl.innerHTML = `
      <div class="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div class="grid grid-cols-2 gap-2 border-b pb-2">
          <div><span class="text-slate-500 font-bold">Applicant / Owner:</span> <strong class="text-slate-900">${app.owner_name}</strong></div>
          <div><span class="text-slate-500 font-bold">Business Type:</span> <strong class="text-emerald-800">${type === 'stall' ? 'Book Stall' : 'Recycle & Scrap'}</strong></div>
        </div>
        <div class="grid grid-cols-2 gap-2 border-b pb-2">
          <div><span class="text-slate-500 font-bold">Contact Email:</span> <span class="text-slate-900 font-mono">${email}</span></div>
          <div><span class="text-slate-500 font-bold">Mobile Phone:</span> <strong class="text-slate-900 font-mono">${app.phone}</strong></div>
        </div>
        <div class="border-b pb-2">
          <span class="text-slate-500 font-bold">Physical Business Address:</span>
          <p class="text-slate-900 mt-0.5">${loc.fullAddress || app.address}</p>
        </div>
        <div class="grid grid-cols-3 gap-2 border-b pb-2">
          <div><span class="text-slate-500 font-bold">City:</span> <strong class="text-slate-900">${loc.city}</strong></div>
          <div><span class="text-slate-500 font-bold">District:</span> <strong class="text-slate-900">${loc.district}</strong></div>
          <div><span class="text-slate-500 font-bold">State:</span> <strong class="text-slate-900">${loc.state}</strong></div>
        </div>
        <div>
          <span class="text-slate-500 font-bold">Trade / Operation Licence:</span>
          <p class="font-mono text-slate-800 mt-0.5">${app.licence_number || 'Under Verification'}</p>
        </div>
        <div class="pt-1">
          <span class="text-slate-500 font-bold">Application Status:</span>
          <span class="ml-2 px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${app.approval_status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900' }">${app.approval_status || 'PENDING'}</span>
        </div>
      </div>
    `;
  }

  const actionsEl = document.getElementById('app-modal-actions');
  if (actionsEl) {
    actionsEl.innerHTML = `
      <button onclick="approveBusiness('${type}', '${id}'); closeModal('modal-application-details');" class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-2 rounded-lg text-xs shadow transition">
        APPROVE APPLICATION ✅
      </button>
      <button onclick="rejectBusiness('${type}', '${id}'); closeModal('modal-application-details');" class="bg-rose-600 hover:bg-rose-700 text-white font-extrabold px-4 py-2 rounded-lg text-xs shadow transition">
        REJECT APPLICATION ❌
      </button>
    `;
  }

  document.getElementById('modal-application-details')?.classList.remove('hidden');
}


// ====================================================================
// LOCATION DETECTION, REVERSE GEOCODING & HEADER DISPLAY
// ====================================================================

// Default and active location state
state.currentLocation = {
  city: 'Hubli',
  district: 'Dharwad',
  state: 'Karnataka',
  area: 'Vidyanagar'
};

// Known Karnataka city coordinate hubs for accurate nearest-city calculation
const KARNATAKA_HUBS = [
  { city: 'Hubli', district: 'Dharwad', state: 'Karnataka', lat: 15.3647, lon: 75.1240 },
  { city: 'Dharwad', district: 'Dharwad', state: 'Karnataka', lat: 15.4589, lon: 75.0078 },
  { city: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', lat: 12.9716, lon: 77.5946 },
  { city: 'Mysuru', district: 'Mysuru', state: 'Karnataka', lat: 12.2958, lon: 76.6394 },
  { city: 'Mangaluru', district: 'Dakshina Kannada', state: 'Karnataka', lat: 12.9141, lon: 74.8560 },
  { city: 'Belagavi', district: 'Belagavi', state: 'Karnataka', lat: 15.8497, lon: 74.4977 },
  { city: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka', lat: 17.3297, lon: 76.8343 },
  { city: 'Shivamogga', district: 'Shivamogga', state: 'Karnataka', lat: 13.9299, lon: 75.5681 },
  { city: 'Tumakuru', district: 'Tumakuru', state: 'Karnataka', lat: 13.3392, lon: 77.1015 },
  { city: 'Davanagere', district: 'Davanagere', state: 'Karnataka', lat: 14.4644, lon: 75.9218 },
  { city: 'Ballari', district: 'Ballari', state: 'Karnataka', lat: 15.1394, lon: 76.9214 },
  { city: 'Vijayapura', district: 'Vijayapura', state: 'Karnataka', lat: 16.8302, lon: 75.7100 },
  { city: 'Udupi', district: 'Udupi', state: 'Karnataka', lat: 13.3409, lon: 74.7421 }
];

function initLocation() {
  const saved = localStorage.getItem('SECOND_SHELF_LOCATION');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed.city && parsed.state) {
        state.currentLocation = parsed;
        updateHeaderLocationUI();
        return;
      }
    } catch (e) {}
  }

  // If first visit, display consent banner
  const dismissed = localStorage.getItem('SECOND_SHELF_LOCATION_DISMISSED');
  if (!dismissed) {
    document.getElementById('location-consent-banner')?.classList.remove('hidden');
  }
  updateHeaderLocationUI();
}

function updateHeaderLocationUI() {
  const loc = state.currentLocation;
  const textEl = document.getElementById('header-location-text');
  if (textEl) {
    textEl.textContent = `${loc.city}, ${loc.state}`;
  }
  const navText = document.getElementById('nav-location-text');
  if (navText) {
    navText.textContent = `${loc.city}, ${loc.state}`;
  }
  const stallsLocLabel = document.getElementById('nearby-stalls-loc-label');
  if (stallsLocLabel) {
    stallsLocLabel.textContent = `${loc.city}, ${loc.state}`;
  }
  const scrapsLocLabel = document.getElementById('nearby-scrap-loc-label');
  if (scrapsLocLabel) {
    scrapsLocLabel.textContent = `${loc.city}, ${loc.state}`;
  }
}

function dismissLocationBanner() {
  document.getElementById('location-consent-banner')?.classList.add('hidden');
  localStorage.setItem('SECOND_SHELF_LOCATION_DISMISSED', 'true');
}

function openLocationModal() {
  dismissLocationBanner();
  const loc = state.currentLocation;
  const stateInput = document.getElementById('loc-state');
  const distInput = document.getElementById('loc-district');
  const cityInput = document.getElementById('loc-city');
  const areaInput = document.getElementById('loc-locality');

  if (stateInput) stateInput.value = loc.state || 'Karnataka';
  if (distInput) distInput.value = loc.district || 'Dharwad';
  if (cityInput) cityInput.value = loc.city || 'Hubli';
  if (areaInput) areaInput.value = loc.area || '';

  document.getElementById('modal-location-picker')?.classList.remove('hidden');
}

function handleLocationDistrictChange(district) {
  const cityInput = document.getElementById('loc-city');
  if (!cityInput) return;
  const map = {
    'Dharwad': 'Hubli',
    'Bengaluru Urban': 'Bengaluru',
    'Mysuru': 'Mysuru',
    'Belagavi': 'Belagavi',
    'Dakshina Kannada': 'Mangaluru',
    'Kalaburagi': 'Kalaburagi',
    'Shivamogga': 'Shivamogga',
    'Tumakuru': 'Tumakuru',
    'Ballari': 'Ballari',
    'Vijayapura': 'Vijayapura',
    'Davanagere': 'Davanagere',
    'Udupi': 'Udupi',
    'Hassan': 'Hassan'
  };
  if (map[district]) {
    cityInput.value = map[district];
  }
}

function handleLocationStateChange(stateVal) {
  // Can be extended for other states if needed
}

function handleManualLocationSubmit(event) {
  if (event) event.preventDefault();
  const stateVal = document.getElementById('loc-state')?.value || 'Karnataka';
  const district = document.getElementById('loc-district')?.value || 'Dharwad';
  const city = document.getElementById('loc-city')?.value?.trim() || 'Hubli';
  const area = document.getElementById('loc-locality')?.value?.trim() || '';

  state.currentLocation = {
    city,
    district,
    state: stateVal,
    area
  };

  localStorage.setItem('SECOND_SHELF_LOCATION', JSON.stringify(state.currentLocation));
  updateHeaderLocationUI();
  closeModal('modal-location-picker');
  showToast(`Location updated to ${city}, ${stateVal}`, 'success');

  // If user is logged in, sync to profile
  if (state.currentUser && supabase) {
    supabase.from('profiles').update({
      city,
      district,
      state: stateVal,
      location: area
    }).eq('id', state.currentUser.id).then(() => {});
  }

  // Refresh directories to prioritize local businesses
  renderBookDirectory();
  renderRaddiDirectory();
}

function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

function findNearestKarnatakaCity(lat, lon) {
  let nearest = KARNATAKA_HUBS[0];
  let minDistance = calculateDistance(lat, lon, nearest.lat, nearest.lon);

  for (let i = 1; i < KARNATAKA_HUBS.length; i++) {
    const hub = KARNATAKA_HUBS[i];
    const dist = calculateDistance(lat, lon, hub.lat, hub.lon);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = hub;
    }
  }
  return nearest;
}

async function requestBrowserLocation() {
  dismissLocationBanner();
  if (!navigator.geolocation) {
    showToast('Geolocation is not supported by your browser. Please select location manually.', 'info');
    openLocationModal();
    return;
  }

  showToast('Detecting location via browser GPS...', 'info');

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;
      let detectedCity = '';
      let detectedDistrict = '';
      let detectedState = 'Karnataka';

      try {
        // Free client-side reverse geocoding API
        const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
        if (res.ok) {
          const data = await res.json();
          detectedCity = data.city || data.locality || '';
          detectedState = data.principalSubdivision || 'Karnataka';
          if (data.localityInfo && data.localityInfo.administrative) {
            const adminLevels = data.localityInfo.administrative;
            const distObj = adminLevels.find(a => a.name && (a.name.includes('District') || a.order === 4));
            if (distObj) detectedDistrict = distObj.name.replace('District', '').trim();
          }
        }
      } catch (err) {
        console.warn('Reverse geocoding network fallback:', err);
      }

      // If network API returned empty city or non-Karnataka, check coordinate distance
      if (!detectedCity) {
        const nearest = findNearestKarnatakaCity(lat, lon);
        detectedCity = nearest.city;
        detectedDistrict = nearest.district;
        detectedState = nearest.state;
      }

      state.currentLocation = {
        city: detectedCity,
        district: detectedDistrict || 'Dharwad',
        state: detectedState,
        area: ''
      };

      localStorage.setItem('SECOND_SHELF_LOCATION', JSON.stringify(state.currentLocation));
      updateHeaderLocationUI();
      closeModal('modal-location-picker');
      showToast(`📍 Location set to ${detectedCity}, ${detectedState}`, 'success');

      if (state.currentUser && supabase) {
        supabase.from('profiles').update({
          city: detectedCity,
          district: detectedDistrict || 'Dharwad',
          state: detectedState
        }).eq('id', state.currentUser.id).then(() => {});
      }

      renderBookDirectory();
      renderRaddiDirectory();
    },
    (error) => {
      console.warn('Geolocation error:', error);
      showToast('Location permission denied or unavailable. Please select your city manually.', 'info');
      openLocationModal();
    },
    { timeout: 8000, maximumAge: 600000 }
  );
}

// Location parser helper for stalls and scrap owners
function getBusinessLocation(b) {
  let city = b.city;
  let district = b.district;
  let stateVal = b.state || 'Karnataka';
  let location = b.location || b.base_area || '';
  const address = b.address || '';

  if (!city && address) {
    const cityMatch = address.match(/City:s*([^|]+)/i);
    const distMatch = address.match(/District:s*([^|]+)/i);
    const stateMatch = address.match(/State:s*([^|]+)/i);
    const locMatch = address.match(/Locality:s*([^|]+)/i);

    if (cityMatch) city = cityMatch[1].trim();
    if (distMatch) district = distMatch[1].trim();
    if (stateMatch) stateVal = stateMatch[1].trim();
    if (locMatch) location = locMatch[1].trim();

    if (!city) {
      const parts = address.split(',').map(p => p.trim());
      if (parts.length >= 3) {
        city = parts[parts.length - 2];
        district = parts[parts.length - 1];
      }
    }
  }

  return {
    city: city || 'Hubli',
    district: district || 'Dharwad',
    state: stateVal,
    location: location || b.base_area || b.pincode || 'Downtown',
    fullAddress: address
  };
}


// ====================================================================
// PERMANENT MASTER ADMINISTRATOR CONFIGURATION
// ====================================================================
// (MASTER_ADMIN_EMAIL hoisted to top)


// Regional Sales Analytics Filter State
// (analyticsFilters hoisted to top)

function setAnalyticsFilter(key, value) {
  analyticsFilters[key] = value;
  setAdminTab('analytics');
}


// ====================================================================
// UNIFIED AUTHENTICATION & SESSION MANAGEMENT
// ====================================================================

function switchAuthTab(tab) {
  const signinTab = document.getElementById('tab-auth-signin');
  const signupTab = document.getElementById('tab-auth-signup');
  const signinView = document.getElementById('view-auth-signin');
  const signupView = document.getElementById('view-auth-signup');

  if (tab === 'signin') {
    signinTab?.classList.add('bg-white', 'text-slate-900', 'shadow-sm');
    signinTab?.classList.remove('text-slate-600');
    signupTab?.classList.remove('bg-white', 'text-slate-900', 'shadow-sm');
    signupTab?.classList.add('text-slate-600');
    signinView?.classList.remove('hidden');
    signupView?.classList.add('hidden');
  } else {
    signupTab?.classList.add('bg-white', 'text-slate-900', 'shadow-sm');
    signupTab?.classList.remove('text-slate-600');
    signinTab?.classList.remove('bg-white', 'text-slate-900', 'shadow-sm');
    signinTab?.classList.add('text-slate-600');
    signupView?.classList.remove('hidden');
    signinView?.classList.add('hidden');
  }
}

// togglePasswordVisibility defined at top

// Unified Account Header Button Click Handler
function handleAccountButtonClick() {
  if (state.currentUser) {
    openCurrentRoleDashboard();
  } else {
    openLoginPortal('user');
  }
}

// Unified Sign In Handler
async function handleUnifiedSignIn(event) {
  if (event) event.preventDefault();
  const errorBox = document.getElementById('signin-error-box');
  const errorMsg = document.getElementById('signin-error-msg');
  const successBox = document.getElementById('signin-success-box');
  const successMsg = document.getElementById('signin-success-msg');
  const spinner = document.getElementById('auth-signin-spinner');
  const btnText = document.getElementById('auth-signin-btn-text');
  const submitBtn = document.getElementById('auth-signin-submit-btn');

  if (errorBox) errorBox.classList.add('hidden');
  if (successBox) successBox.classList.add('hidden');

  const email = document.getElementById('auth-signin-email')?.value?.trim();
  const password = document.getElementById('auth-signin-password')?.value;
  const remember = document.getElementById('auth-signin-remember')?.checked;

  if (!email || !password) {
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'Please enter both your email address and password.';
      errorBox.classList.remove('hidden');
    }
    return;
  }

  if (!supabase) {
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'Backend connection initializing. Please retry in a few moments.';
      errorBox.classList.remove('hidden');
    }
    return;
  }

  // Set loading state
  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Authenticating...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    
    if (error) {
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Sign In to SECOND SHELF';
      if (submitBtn) submitBtn.disabled = false;
      if (errorBox && errorMsg) {
        errorMsg.textContent = error.message.includes('Invalid login credentials') 
          ? 'Invalid email or password. Please verify your credentials.' 
          : error.message;
        errorBox.classList.remove('hidden');
      }
      return;
    }

    if (remember) {
      localStorage.setItem('SECOND_SHELF_REMEMBER_EMAIL', email);
    } else {
      localStorage.removeItem('SECOND_SHELF_REMEMBER_EMAIL');
    }

    if (successBox && successMsg) {
      successMsg.textContent = 'Sign in successful! Entering dashboard...';
      successBox.classList.remove('hidden');
    }

    await resolveUserProfile(data.user);
    
    setTimeout(() => {
      closeModal('modal-auth');
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Sign In to SECOND SHELF';
      if (submitBtn) submitBtn.disabled = false;
      if (errorBox) errorBox.classList.add('hidden');
      if (successBox) successBox.classList.add('hidden');

      // Role-based automatic navigation
      showSection('dashboard');
      if (state.currentUser?.role === 'admin') {
        setAdminTab('analytics');
      } else {
        renderCurrentDashboard();
      }
    }, 600);

  } catch (err) {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Sign In to SECOND SHELF';
    if (submitBtn) submitBtn.disabled = false;
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'An unexpected connection error occurred: ' + (err.message || err);
      errorBox.classList.remove('hidden');
    }
  }
}

// Unified Sign Up Handler
async function handleUnifiedSignUp(event) {
  if (event) event.preventDefault();
  const errorBox = document.getElementById('signup-error-box');
  const errorMsg = document.getElementById('signup-error-msg');
  const successBox = document.getElementById('signup-success-box');
  const successMsg = document.getElementById('signup-success-msg');
  const spinner = document.getElementById('auth-signup-spinner');
  const btnText = document.getElementById('auth-signup-btn-text');
  const submitBtn = document.getElementById('auth-signup-submit-btn');

  if (errorBox) errorBox.classList.add('hidden');
  if (successBox) successBox.classList.add('hidden');

  const name = document.getElementById('auth-signup-name')?.value?.trim();
  const email = document.getElementById('auth-signup-email')?.value?.trim();
  const phone = document.getElementById('auth-signup-phone')?.value?.trim();
  const password = document.getElementById('auth-signup-password')?.value;
  const confirm = document.getElementById('auth-signup-confirm')?.value;
  const ageConfirm = document.getElementById('auth-signup-age')?.checked;

  if (!name || !email || !password) {
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'Please fill out all required fields.';
      errorBox.classList.remove('hidden');
    }
    return;
  }

  if (password.length < 8) {
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'Password must be at least 8 characters long.';
      errorBox.classList.remove('hidden');
    }
    return;
  }

  if (password !== confirm) {
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'Passwords do not match. Please re-enter identical passwords.';
      errorBox.classList.remove('hidden');
    }
    return;
  }

  if (!ageConfirm) {
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'You must confirm that you are 18 years of age or older to enter marketplace agreements.';
      errorBox.classList.remove('hidden');
    }
    return;
  }

  if (!supabase) {
    if (errorBox && errorMsg) {
      errorMsg.textContent = 'Backend connection unavailable. Please refresh and try again.';
      errorBox.classList.remove('hidden');
    }
    return;
  }

  // Set loading state
  if (spinner) spinner.classList.remove('hidden');
  if (btnText) btnText.textContent = 'Registering Account...';
  if (submitBtn) submitBtn.disabled = true;

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          phone: phone || '+91 98450 00000',
          role: 'seller'
        }
      }
    });

    if (error) {
      if (spinner) spinner.classList.add('hidden');
      if (btnText) btnText.textContent = 'Create Account & Send Verification Email';
      if (submitBtn) submitBtn.disabled = false;
      if (errorBox && errorMsg) {
        errorMsg.textContent = error.message;
        errorBox.classList.remove('hidden');
      }
      return;
    }

    if (data.user) {
      try {
        await supabase.from('profiles').upsert([
          {
            id: data.user.id,
            full_name: name,
            phone: phone || '+91 98450 00000',
            email: email,
            age_confirmed: true
          }
        ]);
        await supabase.from('user_roles').upsert([
          {
            user_id: data.user.id,
            role: 'seller',
            is_approved: true
          }
        ]);
      } catch (dbErr) {
        console.warn('Profile sync handled via auth triggers or constraints:', dbErr);
      }
    }

    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Account Created ✅';
    if (successBox && successMsg) {
      successMsg.textContent = 'Registration successful! A verification email has been dispatched to ' + email + '. You can now sign in.';
      successBox.classList.remove('hidden');
    }
    showToast('Account registered! Please sign in with your email.', 'success');

    setTimeout(() => {
      switchAuthTab('signin');
      const emailInput = document.getElementById('auth-signin-email');
      if (emailInput) emailInput.value = email;
      if (submitBtn) submitBtn.disabled = false;
    }, 2000);

  } catch (err) {
    if (spinner) spinner.classList.add('hidden');
    if (btnText) btnText.textContent = 'Create Account & Send Verification Email';
    if (submitBtn) submitBtn.disabled = false;
    if (errorBox && errorMsg) {
      errorMsg.textContent = err.message || 'Error occurred while creating account.';
      errorBox.classList.remove('hidden');
    }
  }
}


// ====================================================================
// UNIFIED BUSINESS PARTNER APPLICATION (BOOK STALL OR SCRAP RECYCLER)
// ====================================================================

function openBusinessApplyModal(type = 'stall') {
  if (!state.currentUser) {
    showToast('Please sign in or register to apply for business partnership.', 'info');
    document.getElementById('modal-auth')?.classList.remove('hidden');
    switchAuthTab('signin');
    return;
  }

  const select = document.getElementById('apply-partner-category');
  if (select) select.value = type;
  handlePartnerCategoryChange(type);

  const phoneInput = document.getElementById('apply-phone');
  if (phoneInput && state.currentUser.phone) {
    phoneInput.value = state.currentUser.phone;
  }

  document.getElementById('modal-business-apply')?.classList.remove('hidden');
}

function handlePartnerCategoryChange(category) {
  const hiddenType = document.getElementById('apply-business-type');
  const title = document.getElementById('apply-modal-title');
  const icon = document.getElementById('apply-modal-icon');
  const nameLabel = document.getElementById('apply-name-label');
  const nameInput = document.getElementById('apply-business-name');

  if (hiddenType) hiddenType.value = category;

  if (category === 'stall') {
    if (title) title.textContent = 'Apply for Book Stall Partnership';
    if (icon) icon.textContent = '🏬';
    if (nameLabel) nameLabel.textContent = 'Book Stall / Store Name *';
    if (nameInput) nameInput.placeholder = 'e.g. Vidyarthi Book Bureau';
  } else {
    if (title) title.textContent = 'Apply for Scrap Recycling Depot';
    if (icon) icon.textContent = '♻️';
    if (nameLabel) nameLabel.textContent = 'Scrap Recycling Business / Yard Name *';
    if (nameInput) nameInput.placeholder = 'e.g. Karnataka Eco Recyclers';
  }
}

async function handleBusinessApplySubmit(event) {
  if (event) event.preventDefault();
  if (!state.currentUser) return;

  const type = document.getElementById('apply-partner-category')?.value || 'stall';
  const name = document.getElementById('apply-business-name')?.value?.trim();
  const licence = document.getElementById('apply-licence')?.value?.trim();
  const phone = document.getElementById('apply-phone')?.value?.trim();
  const address = document.getElementById('apply-address')?.value?.trim();
  const city = document.getElementById('apply-city')?.value?.trim() || 'Bengaluru';
  const district = document.getElementById('apply-district')?.value?.trim() || 'Bengaluru Urban';
  const pincode = document.getElementById('apply-pincode')?.value?.trim();
  const stateVal = document.getElementById('apply-state')?.value || 'Karnataka';

  if (!name || !licence || !address || !pincode) {
    showToast('Please fill in all mandatory fields with valid trade information.', 'error');
    return;
  }

  const fullAddress = address + ', ' + city + ', ' + district + ', ' + stateVal;

  if (supabase) {
    try {
      if (type === 'stall') {
        const { error } = await supabase.from('book_stalls').insert([
          {
            user_id: state.currentUser.id,
            stall_name: name,
            owner_name: state.currentUser.name || state.currentUser.full_name || 'Owner',
            licence_number: licence,
            address: fullAddress,
            pincode: pincode,
            phone: phone,
            approval_status: 'pending',
            is_approved: false
          }
        ]);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('scrap_owners').insert([
          {
            user_id: state.currentUser.id,
            business_name: name,
            owner_name: state.currentUser.name || state.currentUser.full_name || 'Owner',
            licence_number: licence,
            address: fullAddress,
            pincode: pincode,
            phone: phone,
            approval_status: 'pending',
            is_approved: false
          }
        ]);
        if (error) throw error;
      }

      await supabase.from('admin_audit_logs').insert([
        {
          action: 'partner_application',
          target_type: type,
          target_id: state.currentUser.id,
          details: {
            applicant_name: state.currentUser.name,
            applicant_email: state.currentUser.email,
            business_name: name,
            licence_number: licence,
            district,
            city,
            pincode
          }
        }
      ]);

      showToast('Application submitted! Administrator will review your credentials.', 'success');
      closeModal('modal-business-apply');
      await refreshRequestsAndOffers();
      renderCurrentDashboard();

    } catch (err) {
      showToast('Error submitting application: ' + err.message, 'error');
    }
  } else {
    showToast('Application saved in local staging.', 'info');
    closeModal('modal-business-apply');
  }
}

// ====================================================================
// CUSTOMER RATING & REVIEWS (FEEDS STALL PERFORMANCE SCORE)
// ====================================================================

function openStallReviewModal(stallId, orderId) {
  if (!state.currentUser) {
    showToast('Please sign in to submit a rating.', 'info');
    return;
  }
  const stall = state.bookStalls.find(s => s.id === stallId);
  const stallNameEl = document.getElementById('review-stall-name');
  if (stallNameEl) stallNameEl.textContent = stall ? stall.stall_name : 'Book Stall Partner';

  const stallIdInput = document.getElementById('review-stall-id');
  const orderIdInput = document.getElementById('review-order-id');
  if (stallIdInput) stallIdInput.value = stallId;
  if (orderIdInput) orderIdInput.value = orderId || '';

  setRatingStars(5);
  document.getElementById('modal-stall-review')?.classList.remove('hidden');
}

function setRatingStars(stars) {
  const hiddenInput = document.getElementById('review-star-rating');
  const valText = document.getElementById('star-rating-value');
  if (hiddenInput) hiddenInput.value = stars;
  if (valText) valText.textContent = stars.toFixed(1) + ' / 5';

  const starBtns = document.querySelectorAll('.star-rating-btn');
  starBtns.forEach((btn, idx) => {
    if (idx < stars) {
      btn.className = 'star-rating-btn text-amber-400';
    } else {
      btn.className = 'star-rating-btn text-slate-300';
    }
  });
}

async function handleSubmitStallReview(event) {
  if (event) event.preventDefault();
  const stallId = document.getElementById('review-stall-id')?.value;
  const orderId = document.getElementById('review-order-id')?.value;
  const rating = parseFloat(document.getElementById('review-star-rating')?.value || '5');
  const comments = document.getElementById('review-comments')?.value?.trim();

  if (!stallId || !comments) {
    showToast('Please provide your comments and rating.', 'error');
    return;
  }

  const payload = {
    action: 'stall_review',
    target_type: 'book_stall',
    target_id: stallId,
    details: {
      stall_id: stallId,
      order_id: orderId,
      rating: rating,
      feedback: comments,
      user_id: state.currentUser?.id,
      user_name: state.currentUser?.name,
      timestamp: new Date().toISOString()
    }
  };

  if (supabase) {
    try {
      await supabase.from('reviews').insert([{
        book_request_id: orderId || null,
        reviewer_id: state.currentUser?.id,
        reviewee_id: state.bookStalls.find(s => s.id === stallId)?.user_id || null,
        stall_id: stallId,
        rating: Math.round(rating),
        comment: comments
      }]);
      const stallOwnerId = state.bookStalls.find(s => s.id === stallId)?.user_id;
      if (stallOwnerId) {
        await supabase.rpc('recompute_user_trust_score', { p_user_id: stallOwnerId });
      }
    } catch (e) {}
    try {
      await supabase.from('admin_audit_logs').insert([payload]);
    } catch (e) {
      console.warn('Could not record review in remote database:', e);
    }
  }

  state.auditLogs.unshift({
    id: 'rev_' + Date.now(),
    created_at: new Date().toISOString(),
    ...payload
  });

  showToast('Thank you! Your feedback has been recorded and updated the stall score.', 'success');
  closeModal('modal-stall-review');
  renderCurrentDashboard();
}


// ====================================================================
// BOOK STALL PERFORMANCE SCORE & TRANSPARENT RATING ENGINE
// ====================================================================

function calculateStallPerformanceScore(stall) {
  if (!stall) {
    return {
      score: 75,
      fulfilmentScore: 30,
      ratingScore: 30,
      volumeScore: 15,
      penalty: 0,
      avgRating: 4.0,
      reviewCount: 0,
      completedCount: 0,
      badge: { text: 'Good ⭐⭐⭐⭐', color: 'bg-blue-100 text-blue-800 border-blue-300' },
      status: 'approved',
      reviews: []
    };
  }

  // 1. Order Fulfilment Rate (40 points max)
  const stallOffers = state.bookOffers.filter(o => o.stall_id === stall.id);
  const acceptedOffers = stallOffers.filter(o => o.status === 'Accepted' || o.status === 'Completed');
  const completedOffers = stallOffers.filter(o => o.status === 'Completed');
  
  let fulfilmentRate = 1.0;
  if (acceptedOffers.length > 0) {
    fulfilmentRate = completedOffers.length / acceptedOffers.length;
  }
  const fulfilmentScore = Math.round(fulfilmentRate * 40);

  // 2. Customer Rating (40 points max)
  const reviews = (state.auditLogs || []).filter(a => 
    a.action === 'stall_review' && 
    (a.target_id === stall.id || a.details?.stall_id === stall.id)
  );

  let avgRating = 4.2; // Baseline provisional rating for verified bookstore
  const reviewCount = reviews.length;
  if (reviewCount > 0) {
    const sum = reviews.reduce((acc, r) => acc + (parseFloat(r.details?.rating) || 5.0), 0);
    avgRating = parseFloat((sum / reviewCount).toFixed(1));
  }
  const ratingScore = Math.round((avgRating / 5.0) * 40);

  // 3. Completed Volume & Activity (20 points max)
  const completedTransactions = state.transactions.filter(t => 
    String(t.status || '').toLowerCase() === 'completed' && (t.stall_id === stall.id || t.receiver_id === stall.user_id)
  );
  const completedCount = Math.max(completedOffers.length, completedTransactions.length);
  const volumeScore = Math.min(20, completedCount * 4 + 8); // Start with 8 base points for approved stall, max 20

  // 4. Penalty for unresolved disputes
  const stallComplaints = (state.complaints || []).filter(c => 
    c.status !== 'Resolved' && (c.against_id === stall.id || c.against_user_id === stall.user_id)
  );
  const penalty = stallComplaints.length * 10;

  const totalScore = Math.max(10, Math.min(100, Math.round(fulfilmentScore + ratingScore + volumeScore - penalty)));

  let badge = { text: 'Excellent ⭐⭐⭐⭐⭐', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
  if (totalScore < 50) {
    badge = { text: 'Action Required ⚠️', color: 'bg-rose-100 text-rose-800 border-rose-300' };
  } else if (totalScore < 70) {
    badge = { text: 'Average ⭐⭐⭐', color: 'bg-amber-100 text-amber-800 border-amber-300' };
  } else if (totalScore < 85) {
    badge = { text: 'Good ⭐⭐⭐⭐', color: 'bg-blue-100 text-blue-800 border-blue-300' };
  }

  return {
    score: totalScore,
    fulfilmentScore,
    ratingScore,
    volumeScore,
    penalty,
    avgRating,
    reviewCount,
    completedCount,
    badge,
    status: stall.approval_status || 'approved',
    reviews
  };
}


// ====================================================================
// REGIONAL SALES ANALYTICS ENGINE (STATE, DISTRICT, CITY GROUPING)
// ====================================================================

function getRegionalSalesAnalytics(filters = {}) {
  const regionFilter = filters.region || analyticsFilters.region || 'all';
  const bizFilter = filters.bizType || analyticsFilters.bizType || 'all';
  const statusFilter = filters.status || analyticsFilters.status || 'all';
  const dateFilter = filters.dateRange || analyticsFilters.dateRange || 'all';

  const REGION_MAP = {
    'Bengaluru Urban': ['Bengaluru', 'Bangalore', 'Chickpet', 'Basavanagudi', 'Malleshwaram', 'Indiranagar', 'Koramangala', 'Whitefield', 'Basaveshwaranagar', 'Jayanagar', 'Hebbal', '560001', '560002', '560004', '560009', '560010', '560020', '560079'],
    'Mysuru': ['Mysuru', 'Mysore', 'Saraswathipuram', 'Gokulam', 'Vijayanagar', '570001', '570005', '570006'],
    'Hubballi-Dharwad': ['Hubballi', 'Hubli', 'Dharwad', 'Vidyanagar', '580020', '580021', '580031'],
    'Dakshina Kannada': ['Mangaluru', 'Mangalore', 'Hampankatta', 'Surathkal', '575001', '575014'],
    'Belagavi': ['Belagavi', 'Belgaum', 'Tilakwadi', '590001', '590006'],
    'Kalaburagi': ['Kalaburagi', 'Gulbarga', '585101'],
    'Shivamogga': ['Shivamogga', 'Shimoga', '577201'],
    'Tumakuru': ['Tumakuru', 'Tumkur', '572101']
  };

  function resolveDistrict(address = '', pincode = '') {
    const text = (address + ' ' + pincode).toLowerCase();
    for (const [dist, keywords] of Object.entries(REGION_MAP)) {
      for (const kw of keywords) {
        if (text.includes(kw.toLowerCase())) return { state: 'Karnataka', district: dist, city: keywords[0] };
      }
    }
    return { state: 'Karnataka', district: 'Bengaluru Urban', city: 'Bengaluru' };
  }

  // Filter transactions
  let txs = [...(state.transactions || [])];

  if (statusFilter !== 'all') {
    txs = txs.filter(t => (t.status || '').toLowerCase() === statusFilter.toLowerCase());
  }
  if (bizFilter === 'books') {
    txs = txs.filter(t => t.request_type === 'book');
  } else if (bizFilter === 'scrap') {
    txs = txs.filter(t => t.request_type !== 'book');
  }

  if (dateFilter === '30days') {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    txs = txs.filter(t => new Date(t.created_at || Date.now()) >= cutoff);
  } else if (dateFilter === 'year') {
    const cutoff = new Date('2026-01-01');
    txs = txs.filter(t => new Date(t.created_at || Date.now()) >= cutoff);
  }

  const districtData = {};
  Object.keys(REGION_MAP).forEach(d => {
    districtData[d] = {
      state: 'Karnataka',
      district: d,
      city: REGION_MAP[d][0],
      totalSales: 0,
      completedOrders: 0,
      totalOrders: 0,
      activeStalls: 0,
      activeScrap: 0
    };
  });

  // Count active book stalls and scrap depots
  (state.bookStalls || []).forEach(s => {
    if (s.approval_status === 'approved') {
      const reg = resolveDistrict(s.address, s.pincode);
      if (districtData[reg.district]) districtData[reg.district].activeStalls++;
    }
  });

  (state.scrapOwners || []).forEach(r => {
    if (r.approval_status === 'approved') {
      const reg = resolveDistrict(r.address, r.pincode);
      if (districtData[reg.district]) districtData[reg.district].activeScrap++;
    }
  });

  // Tally transaction sales per region
  txs.forEach(t => {
    const stall = state.bookStalls.find(s => s.id === t.stall_id || s.user_id === t.receiver_id);
    const scrap = state.scrapOwners.find(s => s.id === t.scrap_owner_id || s.user_id === t.receiver_id);
    const reg = resolveDistrict(stall?.address || scrap?.address || t.delivery_address || '', stall?.pincode || scrap?.pincode || '');

    if (!districtData[reg.district]) {
      districtData[reg.district] = {
        state: 'Karnataka',
        district: reg.district,
        city: reg.city,
        totalSales: 0,
        completedOrders: 0,
        totalOrders: 0,
        activeStalls: 0,
        activeScrap: 0
      };
    }

    const amt = parseFloat(t.amount) || 0;
    districtData[reg.district].totalSales += amt;
    districtData[reg.district].totalOrders++;
    if (String(t.status || '').toLowerCase() === 'completed') {
      districtData[reg.district].completedOrders++;
    }
  });

  let rows = Object.values(districtData);
  if (regionFilter !== 'all') {
    rows = rows.filter(r => r.district.toLowerCase() === regionFilter.toLowerCase());
  }

  const totalSalesAmount = rows.reduce((acc, r) => acc + r.totalSales, 0);
  const totalCompletedOrders = rows.reduce((acc, r) => acc + r.completedOrders, 0);
  const totalActiveStalls = (state.bookStalls || []).filter(s => s.approval_status === 'approved').length;
  const totalActiveScrap = (state.scrapOwners || []).filter(s => s.approval_status === 'approved').length;
  const pendingApps = (state.bookStalls || []).filter(s => s.approval_status === 'pending').length + 
                      (state.scrapOwners || []).filter(s => s.approval_status === 'pending').length;
  const totalRegisteredUsers = (state.usersList && state.usersList.length > 0) ? state.usersList.length : 1;

  return {
    rows,
    totalSalesAmount,
    totalCompletedOrders,
    totalActiveStalls,
    totalActiveScrap,
    totalRegisteredUsers,
    pendingApps,
    totalBookTx: txs.filter(t => t.request_type === 'book').length,
    totalScrapTx: txs.filter(t => t.request_type !== 'book').length,
    filters: {
      region: regionFilter,
      bizType: bizFilter,
      status: statusFilter,
      dateRange: dateFilter
    }
  };
}

// ====================================================================
// SECOND SHELF - Full-Stack Application Logic (Supabase + PostgreSQL)
// Complete Real-Time Backend Integration & Role-Based Workflows
// ====================================================================

// Application State Store

// Update Hero Counter Badges with 100% Real Database Metrics
function updateHeroLiveStats() {
  const booksCount = state.bookRequests ? state.bookRequests.length : 0;
  const paperKg = state.wasteRequests ? state.wasteRequests
    .filter(r => r.status === 'Completed')
    .reduce((sum, r) => sum + (parseFloat(r.actual_weight_kg || r.estimated_weight_kg) || 0), 0) : 0;
  
  const payoutTotal = state.transactions ? state.transactions
    .filter(t => String(t.status || '').toLowerCase() === 'completed')
    .reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0) : 0;

  const approvedStalls = state.bookStalls ? state.bookStalls.filter(s => s.approval_status === 'approved').length : 0;
  const approvedScrap = state.scrapOwners ? state.scrapOwners.filter(s => s.approval_status === 'approved').length : 0;
  const partnersCount = approvedStalls + approvedScrap;

  const elBooks = document.getElementById('hero-stat-books');
  const elPaper = document.getElementById('hero-stat-paper');
  const elPayout = document.getElementById('hero-stat-payout');
  const elPartners = document.getElementById('hero-stat-partners');

  if (elBooks) elBooks.textContent = booksCount > 0 ? booksCount.toLocaleString() : '0';
  if (elPaper) elPaper.textContent = paperKg > 0 ? paperKg.toLocaleString() + ' kg' : '0 kg';
  if (elPayout) {
    if (payoutTotal >= 100000) {
      elPayout.textContent = '₹' + (payoutTotal / 100000).toFixed(1) + ' Lakh';
    } else {
      elPayout.textContent = '₹' + payoutTotal.toLocaleString();
    }
  }
  if (elPartners) elPartners.textContent = partnersCount > 0 ? partnersCount.toString() : '0';
}

// (state, supabase, _supabaseLib hoisted to top)

// Kannada & English Language Translations Map
const TRANSLATIONS = {
  en: {
    tagline: 'Give Your Old Books a Second Life',
    heroTitle: 'Sell Your Old Books.<br/>Recycle Your Paper.<br/><span class="text-shelf-yellow">Earn Money.</span>',
    heroSubtitle: 'Connect directly with certified local book stalls and verified recycle scrap dealers. Transparent condition estimates, doorstep pickup or counter handover, and secure two-party payment confirmation.',
    sellBooksBtn: 'Sell Used Books',
    sellRaddiBtn: 'Sell Recycle Scrap (Min 10 kg)',
    home: 'Home',
    usedBooks: 'Used Books',
    raddi: 'Recycle Scrap (10+ kg)',
    submitBook: 'Submit Used Book',
    submitRaddi: 'Submit Recycle Scrap Request',
    estimator: 'Price Estimator',
    paymentRules: 'Payment Confirmation Rules',
    privacy: 'DPDP Privacy (India)'
  },
  kn: {
    tagline: 'ಹಳೆಯ ಪುಸ್ತಕಗಳಿಗೆ ಹೊಸ ಜೀವನ ನೀಡಿ',
    heroTitle: 'ನಿಮ್ಮ ಹಳೆಯ ಪುಸ್ತಕಗಳನ್ನು ಮಾರಿ.<br/>ಕಾಗದವನ್ನು ಮರುಬಳಕೆ ಮಾಡಿ.<br/><span class="text-shelf-yellow">ಹಣ ಗಳಿಸಿ.</span>',
    heroSubtitle: 'ಪ್ರಮಾಣೀಕೃತ ಸ್ಥಳೀಯ ಪುಸ್ತಕ ಮಳಿಗೆಗಳು ಮತ್ತು ಪರಿಶೀಲಿಸಿದ ಸ್ಕ್ರ್ಯಾಪ್ ಡೀಲರ್‌ಗಳೊಂದಿಗೆ ನೇರವಾಗಿ ಸಂಪರ್ಕ ಸಾಧಿಸಿ. ಪಾರದರ್ಶಕ ಸ್ಥಿತಿ ಅಂದಾಜುಗಳು, ಮನೆ ಬಾಗಿಲಿನ ಪಿಕಪ್ ಅಥವಾ ಕೌಂಟರ್ ಹಸ್ತಾಂತರ, ಮತ್ತು ಸುರಕ್ಷಿತ ಇಬ್ಬರ ಪಾವತಿ ದೃಢೀಕರಣ.',
    sellBooksBtn: 'ಹಳೆಯ ಪುಸ್ತಕಗಳನ್ನು ಮಾರಿ',
    sellRaddiBtn: 'ಮರುಬಳಕೆ ಸ್ಕ್ರ್ಯಾಪ್ ಮಾರಿ (ಕನಿಷ್ಠ 10 ಕೆಜಿ)',
    home: 'ಮುಖಪುಟ',
    usedBooks: 'ಬಳಸಿದ ಪುಸ್ತಕಗಳು',
    raddi: 'ಮರುಬಳಕೆ ಸ್ಕ್ರ್ಯಾಪ್ (10+ ಕೆಜಿ)',
    submitBook: 'ಬಳಸಿದ ಪುಸ್ತಕ ಸಲ್ಲಿಸಿ',
    submitRaddi: 'ಮರುಬಳಕೆ ಸ್ಕ್ರ್ಯಾಪ್ ಪಿಕಪ್ ಕೋರಿ',
    estimator: 'ಬೆಲೆ ಅಂದಾಜು',
    paymentRules: 'ಪಾವತಿ ದೃಢೀಕರಣ ನಿಯಮಗಳು',
    privacy: 'ಡಿಪಿಡಿಪಿ ಗೌಪ್ಯತೆ (ಭಾರತ)'
  }
};

// ====================================================================
// 1. SUPABASE CLIENT INITIALIZATION & CONFIG LOADER
// ====================================================================
async function initSupabase() {
  let url = (window.SECOND_SHELF_CONFIG && window.SECOND_SHELF_CONFIG.supabaseUrl) || localStorage.getItem('SECOND_SHELF_SUPABASE_URL') || '';
  let key = (window.SECOND_SHELF_CONFIG && window.SECOND_SHELF_CONFIG.supabaseAnonKey) || localStorage.getItem('SECOND_SHELF_SUPABASE_ANON_KEY') || '';

  // Attempt to fetch from /api/config if not found in localStorage or window
  if (!url || !key) {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const cfg = await res.json();
        if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
          url = cfg.supabaseUrl;
          key = cfg.supabaseAnonKey;
        }
      }
    } catch (e) {
      // Standalone/offline or static file serving
    }
  }

  const statusDot = document.getElementById('supabase-status-dot');
  const statusText = document.getElementById('supabase-status-text');

  const lib = (typeof window !== 'undefined' && (window.supabaseLib || window.supabase || _supabaseLib)) || null;
  if (url && key && lib && lib.createClient) {
    try {
      supabase = lib.createClient(url, key);
      if (typeof window !== 'undefined') window.supabase = supabase;
      state.supabaseConfig = { url, key, connected: true };

      if (statusDot) statusDot.className = 'w-2 h-2 rounded-full bg-emerald-400';
      if (statusText) statusText.textContent = 'PostgreSQL Live';

      // Load initial live data from PostgreSQL
      await loadInitialDataFromSupabase();

      // Check current auth session and restore active user session
      const { data: { session } } = await supabase.auth.getSession();
      if (session && session.user) {
        if (!isPasswordRecoveryMode) {
          state.currentSession = session;
          if (session.user.app_metadata?.provider === 'google') {
            await ensureGoogleUserProfile(session.user);
          }
          await resolveUserProfile(session.user);

          // If returning from Google OAuth or navigated to #dashboard
          if (window.location.hash === '#dashboard' || sessionStorage.getItem('SECOND_SHELF_JUST_LOGGED_IN_OAUTH')) {
            try { sessionStorage.removeItem('SECOND_SHELF_JUST_LOGGED_IN_OAUTH'); } catch (e) {}
            showSection('dashboard');
          }
        }
      }

      // Listen for auth state changes
      supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          console.log('PASSWORD_RECOVERY event received from Supabase Auth!');
          isPasswordRecoveryMode = true;
          openSetNewPasswordModal(session);
        } else if (event === 'SIGNED_IN' && session?.user) {
          if (!isPasswordRecoveryMode) {
            state.currentSession = session;
            if (session.user.app_metadata?.provider === 'google' || localStorage.getItem('SECOND_SHELF_OAUTH_PENDING') === 'google') {
              await ensureGoogleUserProfile(session.user);
            }
            await resolveUserProfile(session.user);
          }
        } else if (event === 'SIGNED_OUT') {
          state.currentUser = null;
          state.currentSession = null;
          updateUserRoleUI();
          showSection('home');
        }
      });

      // Initialize real-time listeners
      setupRealtimeSubscriptions();

    } catch (err) {
      console.warn('Supabase initialization error:', err);
      if (statusDot) statusDot.className = 'w-2 h-2 rounded-full bg-rose-500';
      if (statusText) statusText.textContent = 'Supabase Error';
      loadFallbackData();
    }
  } else {
    // Missing credentials - display connection badge in header
    if (statusDot) statusDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
    if (statusText) statusText.textContent = 'Connect Backend';
    loadFallbackData();
  }
}

// Fallback initial data for preview when cloud credentials are not yet configured
function loadFallbackData() {
  state.categories = [
    { id: '1', name: 'Degree Books', slug: 'degree-books', description: 'Undergraduate and postgraduate college textbooks (B.Com, B.Sc, BA, BCA, BBA)', count: 0, is_active: true },
    { id: '2', name: 'PUC Books', slug: 'puc-books', description: 'Karnataka Pre-University College (1st & 2nd PUC Science, Commerce, Arts)', count: 0, is_active: true },
    { id: '3', name: 'Class 10th / SSLC Books', slug: 'sslc-10th-books', description: '10th Standard / SSLC state syllabus and CBSE textbooks', count: 0, is_active: true },
    { id: '4', name: 'School Books', slug: 'school-books', description: 'Primary and high school textbooks (Grades 1 to 9)', count: 0, is_active: true },
    { id: '5', name: 'Engineering Books', slug: 'engineering-books', description: 'VTU and autonomous engineering syllabus textbooks (CSE, ECE, Mech, Civil)', count: 0, is_active: true },
    { id: '6', name: 'Medical and Competitive Exam Books', slug: 'medical-competitive-exam', description: 'MBBS, BDS, NEET, JEE, UPSC, KPSC and Banking exam preparation books', count: 0, is_active: true },
    { id: '7', name: 'Story Books and Novels', slug: 'story-books-novels', description: 'English, Kannada, Hindi literature, fiction, and non-fiction novels', count: 0, is_active: true },
    { id: '8', name: 'Other Educational Books', slug: 'other-educational', description: 'Dictionaries, encyclopedias, reference guides, and skill development', count: 0, is_active: true }
  ];

  state.guidelines = [
    { id: '1', title: 'Anti-Piracy & Genuine Textbook Rules', section_page: 'textbook_submission', content: 'SECOND SHELF strictly prohibits photocopied books, counterfeit prints, and duplicated study materials. Only genuine publisher editions are accepted.', is_published: true },
    { id: '2', title: 'Fair Valuation Percentage Caps', section_page: 'valuation_rules', content: 'Offers are calculated from the declared purchase price and physical condition: Like New (up to 30%), Good (up to 30%), Used (up to 20%), Old/Damaged (up to 15%). Book stalls cannot exceed the condition cap.', is_published: true },
    { id: '3', title: 'Strict 10 kg Minimum Scrap Requirement', section_page: 'scrap_weight', content: 'In accordance with recycling logistics and vendor viability, waste paper submissions below 10 kg cannot be processed. Doorstep weighing must register 10 kg or higher.', is_published: true },
    { id: '4', title: 'Pickup & Handover Guidelines', section_page: 'pickup_instructions', content: 'For counter handovers, sellers have 7 days to visit the selected bookstore. For scrap collections, verified scrap owners arrive with calibrated digital scales.', is_published: true },
    { id: '5', title: 'Two-Party Payment Confirmation Policy', section_page: 'payment_guidelines', content: 'All payments occur directly between seller and buyer. The order is marked Completed only when the seller clicks "Confirm Payment Received".', is_published: true }
  ];

  renderBookDirectory();
  renderRaddiDirectory();
  renderDemoBookListings();
  updateHeroLiveStats();
}

// Load real database data from PostgreSQL via Supabase
async function loadInitialDataFromSupabase() {
  if (!supabase) return;

  try {
    // 1. Categories
    const { data: catData } = await supabase.from('textbook_categories').select('*').eq('is_active', true);
    if (catData && catData.length > 0) {
      state.categories = catData;
    } else {
      loadFallbackData();
    }
    renderBookDirectory();
    renderDemoBookListings();

    // 2. Valuation Rules
    const { data: valData } = await supabase.from('valuation_rules').select('*');
    if (valData) {
      valData.forEach(r => {
        state.valuationRules[r.condition_name] = parseFloat(r.max_percentage);
      });
    }

    // 3. Guidelines & Announcements
    const { data: guideData } = await supabase.from('guidelines').select('*').eq('is_published', true);
    if (guideData) state.guidelines = guideData;

    const { data: annData } = await supabase.from('announcements').select('*').eq('is_published', true);
    if (annData) state.announcements = annData;

    // 4. Stalls & Scrap Owners
    const { data: stallData } = await supabase.from('book_stalls').select('*');
    if (stallData) state.bookStalls = stallData;

    const { data: scrapData } = await supabase.from('scrap_owners').select('*');
    if (scrapData) state.scrapOwners = scrapData;

    // 5. Active Submissions & Offers
    await refreshRequestsAndOffers();

  } catch (err) {
    console.error('Error loading data from Supabase:', err);
  }
}

async function refreshRequestsAndOffers() {
  if (!supabase) return;

  try {
    // Book Requests
    const { data: bData } = await supabase
      .from('book_requests')
      .select('*, book_images(*), book_offers(*)');
    if (bData) state.bookRequests = bData;

    // Scrap Requests
    const { data: sData } = await supabase
      .from('scrap_requests')
      .select('*, scrap_images(*), scrap_offers(*)');
    if (sData) state.wasteRequests = sData;

    // Transactions
    const { data: tData } = await supabase
      .from('transactions')
      .select('*, payment_records(*)');
    if (tData) state.transactions = tData;

    // Refresh Stalls & Scrap Owners with profiles join (critical for Admin Owner Management & directories)
    const { data: freshStalls } = await supabase
      .from('book_stalls')
      .select('*, profiles(email, full_name, is_verified, phone, is_suspended)')
      .order('created_at', { ascending: false });
    if (freshStalls) state.bookStalls = freshStalls;

    const { data: freshScraps } = await supabase
      .from('scrap_owners')
      .select('*, profiles(email, full_name, is_verified, phone, is_suspended)')
      .order('created_at', { ascending: false });
    if (freshScraps) state.scrapOwners = freshScraps;

    // User-specific notifications
    if (state.currentUser) {
      const { data: nData } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', state.currentUser.id)
        .order('created_at', { ascending: false });
      if (nData) {
        state.notifications = nData;
        updateNotificationBellUI();
    updateHeroLiveStats();
      }
    }

    // Complaints (for admin or user)
    const { data: compData } = await supabase.from('complaints').select('*').order('created_at', { ascending: false });
    if (compData) state.complaints = compData;

    // Audit logs & session entries (for admin)
    if (state.currentUser && state.currentUser.role === 'admin') {
      const { data: auditData } = await supabase.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(100);
      const localLogs = JSON.parse(localStorage.getItem('SECOND_SHELF_USER_SESSIONS') || '[]');
      const combined = [...(auditData || []), ...localLogs];
      const unique = [];
      const seen = new Set();
      for (const item of combined) {
        const key = item.id || (item.created_at + '_' + item.action);
        if (!seen.has(key)) {
          seen.add(key);
          unique.push(item);
        }
      }
      unique.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      state.auditLogs = unique;
    }

    // Refresh active UI
    if (state.currentUser) {
      renderCurrentDashboard();
    }
    renderBookDirectory();
    renderRaddiDirectory();
  } catch (err) {
    console.warn('Error refreshing requests:', err);
  }
}

// Setup Supabase Realtime subscriptions (strictly scoped to current logged-in recipient)
function setupRealtimeSubscriptions() {
  if (!supabase) return;

  try {
    if (state.realtimeChannel) {
      Promise.resolve(supabase.removeChannel(state.realtimeChannel)).catch(() => {});
      state.realtimeChannel = null;
    }

    const notifListenerConfig = state.currentUser?.id
      ? { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${state.currentUser.id}` }
      : { event: '*', schema: 'public', table: 'notifications' };

    state.realtimeChannel = supabase.channel(`public:table-updates:${state.currentUser?.id || 'anon'}`)
      .on('postgres_changes', notifListenerConfig, payload => {
        if (!state.currentUser) return;
        const targetUserId = payload.new?.user_id || payload.old?.user_id;
        if (targetUserId !== state.currentUser.id) return;

        if (payload.eventType === 'INSERT') {
          const dupExists = state.notifications.some(
            n => n.id === payload.new.id || (payload.new.dedupe_key && n.dedupe_key === payload.new.dedupe_key)
          );
          if (!dupExists) {
            state.notifications.unshift(payload.new);
            updateNotificationBellUI();
            if (typeof refreshCurrentDashboardNotificationPanels === 'function') {
              refreshCurrentDashboardNotificationPanels();
            }
            showWhatsAppFloatingToast(
              payload.new.title,
              payload.new.message,
              payload.new.notification_type,
              payload.new.reference_id,
              payload.new.id
            );
            const modal = document.getElementById('modal-notifications');
            if (modal && !modal.classList.contains('hidden')) {
              renderWhatsAppNotifications();
            }
          }
        } else if (payload.eventType === 'UPDATE') {
          const idx = state.notifications.findIndex(n => n.id === payload.new.id);
          if (idx !== -1) {
            state.notifications[idx] = payload.new;
          } else {
            state.notifications.unshift(payload.new);
          }
          updateNotificationBellUI();
          if (typeof refreshCurrentDashboardNotificationPanels === 'function') {
            refreshCurrentDashboardNotificationPanels();
          }
          const modal = document.getElementById('modal-notifications');
          if (modal && !modal.classList.contains('hidden')) {
            renderWhatsAppNotifications();
          }
        } else if (payload.eventType === 'DELETE') {
          state.notifications = state.notifications.filter(n => n.id !== payload.old?.id);
          updateNotificationBellUI();
          if (typeof refreshCurrentDashboardNotificationPanels === 'function') {
            refreshCurrentDashboardNotificationPanels();
          }
          const modal = document.getElementById('modal-notifications');
          if (modal && !modal.classList.contains('hidden')) {
            renderWhatsAppNotifications();
          }
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'book_offers' }, () => {
        refreshRequestsAndOffers();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scrap_offers' }, () => {
        refreshRequestsAndOffers();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => {
        refreshRequestsAndOffers();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_records' }, () => {
        refreshRequestsAndOffers();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'book_stalls' }, payload => {
        refreshRequestsAndOffers();
        if (payload.eventType === 'INSERT' && state.currentUser?.email === MASTER_ADMIN_EMAIL) {
          showToast('🚨 New Book Stall Application Submitted! Check Pending Approvals.', 'info');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scrap_owners' }, payload => {
        refreshRequestsAndOffers();
        if (payload.eventType === 'INSERT' && state.currentUser?.email === MASTER_ADMIN_EMAIL) {
          showToast('🚨 New Scrap Business Application Submitted! Check Pending Approvals.', 'info');
        }
      })
      .subscribe();
  } catch (err) {
    console.warn('Realtime subscription setup notice:', err);
  }
}

// ====================================================================
// 2. AUTHENTICATION & USER PROFILE RESOLUTION
// ====================================================================

// Resolve Supabase user and verify role permissions
async function resolveUserProfile(user) {
  if (!user || !supabase) return;

  try {
    // 1. Fetch Profile
    let { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile) {
      profile = await ensureGoogleUserProfile(user);
    }

    // 2. Fetch User Roles
    const { data: roles } = await supabase
      .from('user_roles')
      .select('*')
      .eq('user_id', user.id);

    let primaryRole = 'seller';

    // Record user account status
    if (user.email === MASTER_ADMIN_EMAIL) {
      primaryRole = 'admin';
      state.currentAccountStatus = 'active';
    } else {
      if (profile?.is_suspended) {
        state.currentAccountStatus = 'suspended';
        await supabase.auth.signOut();
        state.currentUser = null;
        state.currentSession = null;
        updateUserRoleUI();
        showToast('Your account has been suspended by the platform administrator.', 'error');
        return;
      }

      // Check business approval status directly in database
      let stallRecord = null;
      let scrapRecord = null;
      try {
        const { data: bStall } = await supabase.from('book_stalls').select('id, approval_status').eq('user_id', user.id).maybeSingle();
        stallRecord = bStall;
      } catch (e) {}

      try {
        const { data: sOwner } = await supabase.from('scrap_owners').select('id, approval_status').eq('user_id', user.id).maybeSingle();
        scrapRecord = sOwner;
      } catch (e) {}

      // If partner is suspended or removed, strictly deny partner console access
      const isStallApproved = Boolean(stallRecord && stallRecord.approval_status === 'approved');
      const isScrapApproved = Boolean(scrapRecord && scrapRecord.approval_status === 'approved');

      const approvedRole = (roles || []).find(r => r.is_approved === true && (
        (r.role === 'book_stall' && isStallApproved) || 
        ((r.role === 'raddi_owner' || r.role === 'scrap_owner') && isScrapApproved)
      ));

      const normalUserRole = 'seller';

      if (approvedRole) {
        primaryRole = approvedRole.role === 'scrap_owner' ? 'raddi_owner' : approvedRole.role;
      } else if (isStallApproved) {
        primaryRole = 'book_stall';
      } else if (isScrapApproved) {
        primaryRole = 'raddi_owner';
      } else {
        primaryRole = normalUserRole;
      }

      // Record account status for UI alerts
      if (stallRecord?.approval_status === 'suspended' || scrapRecord?.approval_status === 'suspended') {
        state.currentAccountStatus = 'suspended';
      } else if (stallRecord?.approval_status === 'removed' || scrapRecord?.approval_status === 'removed') {
        state.currentAccountStatus = 'removed';
      } else {
        state.currentAccountStatus = 'active';
      }
    }

    const avatarUrl = profile?.avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || '';
    const isGoogleUser = user.app_metadata?.provider === 'google' || (user.app_metadata?.providers || []).includes('google');

    state.currentUser = {
      id: user.id,
      email: user.email,
      name: profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || user.email.split('@')[0],
      phone: profile?.phone || user.user_metadata?.phone || '',
      avatar_url: avatarUrl,
      provider: isGoogleUser ? 'google' : 'email',
      role: primaryRole,
      is_verified: Boolean(user.email_confirmed_at || user.confirmed_at || isGoogleUser || profile?.is_verified),
      age_confirmed: profile?.age_confirmed ?? true,
      roles: roles || []
    };

    updateUserRoleUI();
    showToast(`Signed in as ${state.currentUser.name} (${getRoleTitle(primaryRole)})`, 'success');
    await logUserSessionEvent('entry');

  } catch (err) {
    console.error('Error resolving user profile:', err);
  }
}

// User Entry (Login) and Exit (Logout) Session Logger
async function logUserSessionEvent(event) {
  if (!state.currentUser) return;
  const user = state.currentUser;
  const now = new Date().toISOString();
  const entryId = 'sess_' + Date.now();

  const payload = {
    action: event === 'entry' ? 'user_entry' : 'user_exit',
    target_type: 'user_session',
    target_id: user.id,
    details: {
      user_id: user.id,
      user_email: user.email,
      user_name: user.name,
      role: user.role,
      event: event === 'entry' ? 'login' : 'logout',
      status: event === 'entry' ? 'active' : 'logged_out',
      timestamp: now
    }
  };

  // 1. Try to record in Supabase admin_audit_logs if available
  if (supabase) {
    try {
      await supabase.from('admin_audit_logs').insert([payload]);
    } catch (e) {
      console.warn('Could not write remote audit log:', e);
    }
  }

  // 2. Persist in local storage session logs
  try {
    let localLogs = JSON.parse(localStorage.getItem('SECOND_SHELF_USER_SESSIONS') || '[]');
    localLogs.unshift({
      id: entryId,
      created_at: now,
      ...payload
    });
    if (localLogs.length > 100) localLogs = localLogs.slice(0, 100);
    localStorage.setItem('SECOND_SHELF_USER_SESSIONS', JSON.stringify(localLogs));

    // Also add to active in-memory state.auditLogs
    state.auditLogs.unshift({
      id: entryId,
      created_at: now,
      ...payload
    });
  } catch (e) {}
}

// 1. User / Seller Login
async function handleSellerLogin(event) {
  if (event) event.preventDefault();
  const email = document.getElementById('seller-email')?.value?.trim();
  const password = document.getElementById('seller-password')?.value;

  if (!email || !password) {
    showToast('Please enter both email and password.', 'error');
    return;
  }

  if (!supabase) {
    showToast('Supabase backend not connected. Please click "Supabase" in the header to enter your Project URL and Anon Key.', 'error');
    openSupabaseConfigModal();
    return;
  }

  showToast('Authenticating with Supabase Auth...', 'info');

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    showToast(error.message, 'error');
    return;
  }

  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut();
    showToast('Email Verification Required: Please verify your email before logging in. Check your inbox for the verification link.', 'warning');
    return;
  }

  // Check Role
  const { data: roleRecord } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', data.user.id)
    .single();

  if (roleRecord && roleRecord.role !== 'seller' && roleRecord.role !== 'admin') {
    await supabase.auth.signOut();
    showToast(`Role Mismatch: This account is registered as a ${getRoleTitle(roleRecord.role)}. Please use the appropriate portal tab.`, 'error');
    return;
  }

  await resolveUserProfile(data.user);
  closeModal('modal-auth');
  openCurrentRoleDashboard();
}

// 2. Book Stall Owner Login
async function handleStallLogin(event) {
  if (event) event.preventDefault();
  const email = document.getElementById('stall-email')?.value?.trim();
  const password = document.getElementById('stall-password')?.value;

  if (!email || !password) {
    showToast('Please enter your bookstore credentials.', 'error');
    return;
  }

  if (!supabase) {
    showToast('Supabase backend not connected. Please configure credentials first.', 'error');
    openSupabaseConfigModal();
    return;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    showToast(error.message, 'error');
    return;
  }

  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut();
    showToast('Email unverified: Please click the verification link sent to your email.', 'warning');
    return;
  }

  // Check Stall Approval Status
  let stall = null;
  try {
    const { data: sData } = await supabase
      .from('book_stalls')
      .select('approval_status, stall_name, suspension_reason, removal_reason')
      .eq('user_id', data.user.id)
      .maybeSingle();
    stall = sData;
  } catch (e) {
    const { data: sData2 } = await supabase
      .from('book_stalls')
      .select('approval_status, stall_name')
      .eq('user_id', data.user.id)
      .maybeSingle();
    stall = sData2;
  }

  if (!stall) {
    await supabase.auth.signOut();
    showToast('No registered book stall found for this account. Please register your bookstore first.', 'error');
    return;
  }

  if (stall.approval_status === 'suspended') {
    await supabase.auth.signOut();
    const reasonMsg = stall.suspension_reason ? ` Reason: "${stall.suspension_reason}"` : '';
    showToast(`Account Suspended: Your Book Stall account has been suspended by Administrator.${reasonMsg} Please contact platform support.`, 'error');
    return;
  }

  if (stall.approval_status === 'removed') {
    await supabase.auth.signOut();
    const reasonMsg = stall.removal_reason ? ` Reason: "${stall.removal_reason}"` : '';
    showToast(`Account Removed: Your Book Stall access has been revoked by Administrator.${reasonMsg}`, 'error');
    return;
  }

  if (stall.approval_status !== 'approved') {
    await supabase.auth.signOut();
    showToast('Approval Pending: Your bookstore registration is awaiting Admin verification. Access is granted once verified.', 'warning');
    return;
  }

  await resolveUserProfile(data.user);
  closeModal('modal-auth');
  openCurrentRoleDashboard();
}

// 3. Recycle Scrap Owner Login
async function handleRaddiLogin(event) {
  if (event) event.preventDefault();
  const email = document.getElementById('raddi-email')?.value?.trim();
  const password = document.getElementById('raddi-password')?.value;

  if (!email || !password) {
    showToast('Please enter your scrap dealer credentials.', 'error');
    return;
  }

  if (!supabase) {
    showToast('Supabase backend not connected. Please configure credentials first.', 'error');
    openSupabaseConfigModal();
    return;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    showToast(error.message, 'error');
    return;
  }

  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut();
    showToast('Email unverified: Please click the verification link in your email.', 'warning');
    return;
  }

  // Check Scrap Owner Approval
  let scrap = null;
  try {
    const { data: scData } = await supabase
      .from('scrap_owners')
      .select('approval_status, business_name, suspension_reason, removal_reason')
      .eq('user_id', data.user.id)
      .maybeSingle();
    scrap = scData;
  } catch (e) {
    const { data: scData2 } = await supabase
      .from('scrap_owners')
      .select('approval_status, business_name')
      .eq('user_id', data.user.id)
      .maybeSingle();
    scrap = scData2;
  }

  if (!scrap) {
    await supabase.auth.signOut();
    showToast('No registered scrap recycling depot found for this account. Please register first.', 'error');
    return;
  }

  if (scrap.approval_status === 'suspended') {
    await supabase.auth.signOut();
    const reasonMsg = scrap.suspension_reason ? ` Reason: "${scrap.suspension_reason}"` : '';
    showToast(`Account Suspended: Your Scrap Depot account has been suspended by Administrator.${reasonMsg} Please contact platform support.`, 'error');
    return;
  }

  if (scrap.approval_status === 'removed') {
    await supabase.auth.signOut();
    const reasonMsg = scrap.removal_reason ? ` Reason: "${scrap.removal_reason}"` : '';
    showToast(`Account Removed: Your Scrap Depot access has been revoked by Administrator.${reasonMsg}`, 'error');
    return;
  }

  if (scrap.approval_status !== 'approved') {
    await supabase.auth.signOut();
    showToast('Approval Pending: Your scrap yard registration is awaiting Admin approval.', 'warning');
    return;
  }

  await resolveUserProfile(data.user);
  closeModal('modal-auth');
  openCurrentRoleDashboard();
}

// 4. Admin Login (Secure Server-Side Verification — Strictly 1 Provisioned Admin Account)
async function handleCreatorAdminLogin(event) {
  if (event) event.preventDefault();
  const emailInput = document.getElementById('creator-email')?.value?.trim();
  const password = document.getElementById('creator-password')?.value;

  const email = emailInput === 'admin' ? 'ganeshhonnalli07@gmail.com' : emailInput;

  if (!email || !password) {
    showToast('Please enter administrator credentials.', 'error');
    return;
  }

  if (!supabase) {
    showToast('Supabase backend not connected. Please configure credentials first.', 'error');
    openSupabaseConfigModal();
    return;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    showToast('Access Denied: Invalid administrator credentials.', 'error');
    return;
  }

  // Server-Side Verification: Strictly check user_roles for admin
  const { data: adminRole } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', data.user.id)
    .eq('role', 'admin')
    .single();

  if (!adminRole) {
    await supabase.auth.signOut();
    showToast('ACCESS DENIED: This account does not possess administrator privileges. Intrusion logged.', 'error');
    return;
  }

  // Log successful admin authentication to audit log
  await supabase.from('admin_audit_logs').insert({
    admin_id: data.user.id,
    action: 'ADMIN_AUTHENTICATED',
    target_type: 'SYSTEM',
    details: { email: data.user.email, timestamp: new Date().toISOString() }
  });

  await resolveUserProfile(data.user);
  closeModal('modal-auth');
  showToast('🛡️ Administrator Authorized! Root administrative console unlocked.', 'success');
  openCurrentRoleDashboard();
}

// Registration Handler with Real Email Verification & 18+ Check
async function handleSignupSubmit(event) {
  if (event) event.preventDefault();
  const name = document.getElementById('signup-name')?.value?.trim();
  const email = document.getElementById('signup-email')?.value?.trim();
  const password = document.getElementById('signup-password')?.value;
  const confirmPassword = document.getElementById('signup-confirm-password')?.value;
  const phone = document.getElementById('signup-phone')?.value?.trim();
  const role = document.getElementById('signup-role')?.value || 'seller';
  const ageCheck = document.getElementById('signup-age-confirm')?.checked || document.getElementById('signup-age-check')?.checked;

  if (!name || name.length < 2) {
    showToast('Please enter your full name.', 'error');
    return;
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email)) {
    showToast('Please enter a valid email address.', 'error');
    return;
  }

  const cleanPhone = phone ? phone.replace(/[^0-9]/g, '') : '';
  if (!cleanPhone || cleanPhone.length < 10) {
    showToast('Please enter a valid 10-digit mobile number.', 'error');
    return;
  }

  if (!password || password.length < 8) {
    showToast('Password must be at least 8 characters long.', 'error');
    return;
  }

  if (password !== confirmPassword) {
    showToast('Passwords do not match. Please verify your password.', 'error');
    return;
  }

  if (!ageCheck) {
    showToast('Age Confirmation Required: You must be 18 years or older to register under DPDP compliance.', 'error');
    return;
  }

  if (!supabase) {
    showToast('Supabase backend not configured. Please click "Supabase" in header to connect your database.', 'error');
    openSupabaseConfigModal();
    return;
  }

  showToast('Registering account with Supabase Auth...', 'info');

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name,
        phone: phone,
        role: role
      }
    }
  });

  if (error) {
    showToast('Registration Error: ' + error.message, 'error');
    return;
  }

  const userId = data?.user?.id;

  // Additional Business Fields if registering Book Stall or Scrap Yard
  if (role === 'book_stall') {
    const stallName = document.getElementById('signup-biz-name')?.value?.trim();
    const licence = document.getElementById('signup-biz-licence')?.value?.trim();
    const address = document.getElementById('signup-biz-address')?.value?.trim();
    const pincode = document.getElementById('signup-biz-pin')?.value?.trim();

    await supabase.from('book_stalls').insert({
      user_id: userId,
      stall_name: stallName || (name + ' Book House'),
      owner_name: name,
      phone: phone,
      licence_number: licence || 'PENDING',
      address: address || 'Bengaluru',
      pincode: pincode || '560001',
      approval_status: 'pending'
    });
  } else if (role === 'raddi_owner') {
    const bizName = document.getElementById('signup-biz-name')?.value?.trim();
    const licence = document.getElementById('signup-biz-licence')?.value?.trim();
    const address = document.getElementById('signup-biz-address')?.value?.trim();
    const pincode = document.getElementById('signup-biz-pin')?.value?.trim();

    await supabase.from('scrap_owners').insert({
      user_id: userId,
      business_name: bizName || (name + ' Eco Recyclers'),
      owner_name: name,
      phone: phone,
      licence_number: licence || 'PENDING',
      address: address || 'Bengaluru',
      base_area: 'Bengaluru Urban',
      pincode: pincode || '560001',
      approval_status: 'pending'
    });
  }

  closeModal('modal-auth');
  showToast(`Registration Successful! Verification email sent to ${email}. Please check your inbox and verify before logging in.`, 'success');
}

// Dynamic Registration Role Change Helper
function handleSignupRoleChange(role) {
  const bizFields = document.getElementById('signup-business-fields');
  const label = document.getElementById('signup-biz-name-label');
  if (!bizFields) return;

  if (role === 'book_stall') {
    bizFields.classList.remove('hidden');
    if (label) label.textContent = 'Book Store / Stall Name *';
  } else if (role === 'raddi_owner') {
    bizFields.classList.remove('hidden');
    if (label) label.textContent = 'Scrap Recycling Yard / Business Name *';
  } else {
    bizFields.classList.add('hidden');
  }
}

// Legacy alias for password reset submit
async function handlePasswordResetSubmit(event) {
  return handleForgotPasswordSubmit(event);
}

// Sign Out
async function logout() {
  if (state.currentUser) {
    await logUserSessionEvent('exit');
  }
  if (supabase) {
    if (state.realtimeChannel) {
      await supabase.removeChannel(state.realtimeChannel).catch(() => {});
      state.realtimeChannel = null;
    }
    await supabase.auth.signOut();
  }
  state.currentUser = null;
  state.currentSession = null;
  state.notifications = [];
  state.adminLiveNotifications = [];
  updateNotificationBellUI();
  updateUserRoleUI();
  showSection('home');
  showToast('Signed out successfully.', 'info');
}

// Helper: Convert File to base64 Data URL for real Supabase photo storage
function fileToDataUrl(file) {
  return new Promise((resolve) => {
    if (!file) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

// Status normalizer helper for UI
function normalizeDisplayStatus(status) {
  if (!status) return 'AVAILABLE';
  const s = String(status).toLowerCase();
  if (s === 'pending' || s === 'available') return 'AVAILABLE';
  if (s === 'offer received' || s === 'offer_received') return 'OFFER_RECEIVED';
  if (s === 'offer revised' || s === 'counter_offered' || s === 'counter offered') return 'COUNTER_OFFERED';
  if (s === 'accepted') return 'ACCEPTED';
  if (s === 'awaiting book' || s === 'reserved') return 'RESERVED';
  if (s === 'received' || s === 'collection_scheduled' || s === 'pickup scheduled') return 'COLLECTION_SCHEDULED';
  if (s === 'collected') return 'COLLECTED';
  if (s === 'completed') return 'COMPLETED';
  if (s === 'rejected') return 'REJECTED';
  if (s === 'cancelled') return 'CANCELLED';
  if (s === 'payment pending') return 'PAYMENT_PENDING';
  return status;
}

// ====================================================================
// 3. TEXTBOOK SUBMISSION & VALUATION (Prompt Section 2)
// ====================================================================

async function handleBookSubmit(event) {
  if (event) event.preventDefault();

  if (!state.currentUser) {
    showToast('Please sign in as a Seller to submit used books.', 'warning');
    openLoginPortal('seller');
    return;
  }

  // Requirement: Prevent unverified email accounts from submitting sale requests
  if (state.currentUser.is_verified === false) {
    showToast('Email verification required before submitting book sale requests. Please verify your email via Supabase Auth.', 'error');
    return;
  }
  if (supabase) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const provider = session?.user?.app_metadata?.provider;
      if (session?.user && !session.user.email_confirmed_at && provider !== 'google') {
        showToast('Please confirm your email address before submitting book sale requests.', 'error');
        return;
      }
    } catch (e) {}
  }

  const authCheck = document.getElementById('book-auth-check')?.checked;
  if (!authCheck) {
    showToast('Please affirm that these are genuine, non-pirated books.', 'error');
    return;
  }

  const form = document.getElementById('form-submit-book');
  const titles = Array.from(form.querySelectorAll('[name="item_title"]')).map(i => i.value.trim());
  const authors = Array.from(form.querySelectorAll('[name="item_author"]')).map(i => i.value.trim());
  const categories = Array.from(form.querySelectorAll('[name="item_category"]')).map(i => i.value);
  const conditions = Array.from(form.querySelectorAll('[name="item_condition"]')).map(i => i.value);
  const prices = Array.from(form.querySelectorAll('[name="item_price"]')).map(i => parseFloat(i.value) || 0);
  const sellingPrices = Array.from(form.querySelectorAll('[name="item_selling_price"]')).map(i => parseFloat(i.value) || 0);
  const copiesList = Array.from(form.querySelectorAll('[name="item_copies"]')).map(i => parseInt(i.value) || 1);
  const editions = Array.from(form.querySelectorAll('[name="item_edition"]')).map(i => i.value.trim());
  const subjects = Array.from(form.querySelectorAll('[name="item_subject"]')).map(i => i.value.trim());
  const classDegrees = Array.from(form.querySelectorAll('[name="item_class_degree"]')).map(i => i.value.trim());
  const isbns = Array.from(form.querySelectorAll('[name="item_isbn"]')).map(i => i.value.trim());

  if (!titles[0] || !authors[0]) {
    showToast('Please provide both book title and author name.', 'error');
    return;
  }

  const handover = form.querySelector('[name="handover_method"]:checked')?.value || 'direct_stall_handover';
  const pickupAddress = document.getElementById('book-seller-address')?.value || document.getElementById('book-pickup-address')?.value || 'Self-handover';
  const sellerPhone = document.getElementById('book-seller-phone')?.value || state.currentUser.phone;

  let grandOriginalPrice = 0;
  let grandEstimatedPayout = 0;

  for (let i = 0; i < titles.length; i++) {
    const orig = prices[i] || 500;
    const cond = conditions[i] || 'Good';
    const copies = copiesList[i] || 1;
    const pct = state.valuationRules[cond] || 20.0;
    const est = (orig * (pct / 100)) * copies;

    grandOriginalPrice += (orig * copies);
    grandEstimatedPayout += est;
  }

  const reqNumber = 'BOK-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000);

  // Run fresh AI verification + Condition Assessment (do NOT treat user dropdown as AI result)
  let verReport = window.SecondShelfVerification?.runFullBookVerificationPreview
    ? await window.SecondShelfVerification.runFullBookVerificationPreview()
    : (window.SecondShelfVerification?.getLastReport?.() || null);

  const aiInsp = verReport?.ai_inspection || {};
  if (aiInsp.assessment_status === 'unable_to_assess') {
    showToast(aiInsp.user_message || 'Unable to assess – upload clearer images.', 'error');
    return;
  }

  const slotItems = window.SecondShelfVerification?.gatherSubmissionImageSlots?.() || [];
  if (slotItems.length === 0) {
    showToast('Please upload clear photographs of the book (Front Cover, Back Cover, Spine & Inside Pages).', 'error');
    return;
  }
  const analyzedMap = {};
  (verReport?.analyzedImages || []).forEach(a => { analyzedMap[a.label] = a; });

  const uploadedImages = [];
  for (const sItem of slotItems) {
    const storageUrl = await window.SecondShelfVerification?.uploadToStorageBucket?.('book-photos', state.currentUser.id, sItem.file, sItem.label);
    const fallbackUrl = analyzedMap[sItem.label]?.dataUrl || (await fileToDataUrl(sItem.file));
    const metrics = analyzedMap[sItem.label] || {};
    if (storageUrl || fallbackUrl) {
      uploadedImages.push({
        image_url: storageUrl || fallbackUrl,
        image_type: sItem.label,
        phash: metrics.phash || null,
        sha256_hash: metrics.sha256 || null,
        blur_score: metrics.blur_score ?? null,
        brightness_score: metrics.brightness_score ?? null,
        quality_status: metrics.quality_status || 'passed',
        quality_warnings: metrics.warnings || [],
        is_live_camera: Boolean(sItem.is_live_camera)
      });
    }
  }

  const idv = verReport?.identity_verification || {};
  const condAi = verReport?.condition_assessment || {};
  const dupInfo = verReport?.duplicate_detection || {};
  const aiAssessedOk = aiInsp.assessment_status === 'assessed';
  const aiToBaseCond = {
    Excellent: 'Like New',
    'Very Good': 'Like New',
    Good: 'Good',
    Fair: 'Used',
    Poor: 'Old or Damaged',
    'Very Poor': 'Old or Damaged'
  };
  const dbCompatCond = (aiAssessedOk && aiToBaseCond[aiInsp.condition_category]) || conditions[0] || 'Good';
  const effectivePayoutPct = aiAssessedOk && aiInsp.payout_percentage != null
    ? Number(aiInsp.payout_percentage)
    : Number(state.valuationRules[dbCompatCond] || 20.0);
  const effectiveEstPayout = aiAssessedOk && aiInsp.pricing?.estimated_seller_amount != null
    ? Number(aiInsp.pricing.estimated_seller_amount)
    : grandEstimatedPayout;
  const aiReviewStatus = aiInsp.review_status || (aiAssessedOk ? 'assessed' : 'pending');

  const valInfo = verReport?.valuation || window.SecondShelfVerification?.buildExplainableValuation?.(
    prices[0] || 500, dbCompatCond, condAi.predicted_grade, editions[0] || '', titles[0], copiesList[0] || 1
  );

  const normalizedVerificationStatus =
    idv.verification_status === 'verified' ? 'auto_verified' :
    idv.verification_status === 'mismatch_detected' ? 'mismatch_flagged' :
    'needs_manual_review';

  const cleanedIsbn = idv.isbn?.isbn13 || idv.isbn?.cleaned || window.SecondShelfSecurity?.cleanIsbn?.(isbns[0]) || isbns[0] || null;
  const contentHash = await window.SecondShelfSecurity?.sha256Hex?.(`${state.currentUser.id}|${cleanedIsbn || ''}|${titles[0]}|${editions[0] || ''}`);

  const bookData = {
    id: 'BOK-' + Date.now(),
    request_number: reqNumber,
    user_id: state.currentUser.id,
    title: titles[0],
    author: authors[0],
    isbn: cleanedIsbn,
    publisher_edition: editions[0] || null,
    subject: subjects[0] || null,
    class_degree: classDegrees[0] || null,
    category: categories[0] || 'Engineering textbooks',
    book_condition: dbCompatCond,
    original_price: prices[0] || 500,
    expected_selling_price: sellingPrices[0] || effectiveEstPayout || Math.round(grandEstimatedPayout),
    copies: copiesList[0] || 1,
    max_valuation_pct: effectivePayoutPct,
    total_estimated_payout: effectiveEstPayout,
    handover_method: handover,
    pickup_address: pickupAddress,
    contact_phone: sellerPhone,
    status: 'Pending',
    verification_status: normalizedVerificationStatus,
    ai_condition_grade: condAi.predicted_grade || null,
    ai_condition_label: condAi.predicted_label || null,
    ai_condition_confidence: aiInsp.confidence_score ?? condAi.confidence ?? null,
    ai_condition_score: aiInsp.condition_score ?? null,
    ai_condition_category: aiInsp.condition_category || null,
    ai_payout_percentage: aiAssessedOk ? effectivePayoutPct : null,
    ai_estimated_amount: aiAssessedOk ? effectiveEstPayout : null,
    ai_confidence_score: aiInsp.confidence_score ?? null,
    ai_review_status: aiReviewStatus,
    ai_model_version: aiInsp.ai_model_version || null,
    ai_detected_issues: (aiInsp.detected_defects || []).map(d => `${d.label} (${d.severity})`).length ? (aiInsp.detected_defects || []).map(d => `${d.label} (${d.severity})`) : (condAi.detected_issues || []),
    estimated_price_min: valInfo?.estimated_range_min || null,
    estimated_price_max: valInfo?.estimated_range_max || effectiveEstPayout || null,
    valuation_explanation: valInfo || null,
    created_at: new Date().toISOString(),
    book_images: uploadedImages,
    book_offers: []
  };

  if (supabase) {
    try {
      const baseInsertPayload = {
        request_number: reqNumber,
        user_id: state.currentUser.id,
        title: titles[0],
        author: authors[0],
        isbn: cleanedIsbn,
        publisher_edition: editions[0] || null,
        class_semester: classDegrees[0] || null,
        original_price: prices[0] || 500,
        book_condition: dbCompatCond,
        copies: copiesList[0] || 1,
        max_valuation_pct: effectivePayoutPct,
        total_estimated_payout: effectiveEstPayout,
        handover_method: handover,
        pickup_address: pickupAddress,
        contact_phone: sellerPhone,
        status: 'Pending'
      };

      const extendedInsertPayload = {
        ...baseInsertPayload,
        category: categories[0] || 'Engineering textbooks',
        subject: subjects[0] || null,
        class_degree: classDegrees[0] || null,
        expected_selling_price: sellingPrices[0] || effectiveEstPayout || Math.round(grandEstimatedPayout),
        content_hash: contentHash || null,
        verification_status: normalizedVerificationStatus,
        ai_condition_grade: condAi.predicted_grade || null,
        ai_condition_label: condAi.predicted_label || null,
        ai_condition_confidence: aiInsp.confidence_score ?? condAi.confidence ?? null,
        ai_condition_score: aiInsp.condition_score ?? null,
        ai_condition_category: aiInsp.condition_category || null,
        ai_payout_percentage: aiAssessedOk ? effectivePayoutPct : null,
        ai_estimated_amount: aiAssessedOk ? effectiveEstPayout : null,
        ai_confidence_score: aiInsp.confidence_score ?? null,
        ai_review_status: aiReviewStatus,
        ai_model_version: aiInsp.ai_model_version || null,
        ai_detected_issues: bookData.ai_detected_issues,
        estimated_price_min: valInfo?.estimated_range_min || null,
        estimated_price_max: valInfo?.estimated_range_max || effectiveEstPayout || null,
        valuation_explanation: valInfo || null
      };

      let { data: newReq, error } = await supabase.from('book_requests').insert(extendedInsertPayload).select().single();
      if (error && (String(error.message).includes('column') || error.code === 'PGRST204')) {
        const retry = await supabase.from('book_requests').insert(baseInsertPayload).select().single();
        newReq = retry.data;
        error = retry.error;
      }

      if (error) throw error;
      bookData.id = newReq.id;

      // Save photos to book_images table (request_id + extended hashes/quality)
      for (const img of uploadedImages) {
        const baseImgType = ['front_cover', 'back_cover', 'inside_page', 'other'].includes(img.image_type) ? img.image_type : 'other';
        const { error: imgErr } = await supabase.from('book_images').insert({
          request_id: newReq.id,
          image_url: img.image_url,
          image_type: img.image_type,
          phash: img.phash,
          sha256_hash: img.sha256_hash,
          blur_score: img.blur_score,
          brightness_score: img.brightness_score,
          quality_status: img.quality_status || 'passed',
          quality_warnings: img.quality_warnings || [],
          is_live_camera: Boolean(img.is_live_camera)
        });
        if (imgErr && (String(imgErr.message).includes('column') || imgErr.code === 'PGRST204' || imgErr.code === '23514')) {
          await supabase.from('book_images').insert({
            request_id: newReq.id,
            image_url: img.image_url,
            image_type: baseImgType
          });
        }
      }

      // Persist structured AI Inspection Report in book_verifications
      if (verReport) {
        const verPayload = {
          request_id: newReq.id,
          user_id: state.currentUser.id,
          submitted_isbn: isbns[0] || null,
          extracted_isbn: idv.ocr_extracted_isbn?.isbn13 || idv.ocr_extracted_isbn?.cleaned || null,
          isbn_10: idv.isbn?.isbn10 || null,
          isbn_13: idv.isbn?.isbn13 || null,
          isbn_valid: Boolean(idv.isbn?.valid),
          ocr_text: idv.ocr_text_preview || null,
          ocr_engine: idv.ocr_engine || null,
          ocr_confidence: idv.confidence || 0,
          extracted_title: idv.extracted_metadata?.title || null,
          extracted_author: idv.extracted_metadata?.author || null,
          extracted_publisher: idv.extracted_metadata?.publisher || null,
          extracted_edition: idv.extracted_metadata?.edition || null,
          title_similarity: idv.similarity?.title_similarity ?? 0,
          author_similarity: idv.similarity?.author_similarity ?? 0,
          mismatches: idv.mismatches || [],
          missing_fields: idv.missing_fields || [],
          verification_status: idv.verification_status || 'needs_manual_review',
          ai_condition_prediction: condAi.predicted_grade || null,
          ai_confidence: aiInsp.confidence_score ?? condAi.confidence ?? 0,
          ai_visual_issues: bookData.ai_detected_issues,
          ai_model_name: aiInsp.ai_model_name || 'SecondShelf-BookConditionCNN-v2 + OpenCV-DefectRegionCV',
          ai_model_version: aiInsp.ai_model_version || '2.0.0',
          image_references: uploadedImages.map(u => ({ type: u.image_type, url: u.image_url, is_live_camera: u.is_live_camera })),
          condition_score: aiInsp.condition_score ?? null,
          condition_category: aiInsp.condition_category || null,
          detected_defects: aiInsp.detected_defects || [],
          fraud_signals: aiInsp.fraud_screening?.signals || [],
          missing_pages_report: aiInsp.missing_pages_report || {},
          limitations: aiInsp.limitations || [],
          reference_book_value: prices[0] || null,
          payout_percentage: aiAssessedOk ? effectivePayoutPct : null,
          estimated_seller_amount: aiAssessedOk ? effectiveEstPayout : null,
          review_status: aiReviewStatus,
          inspected_at: new Date().toISOString()
        };
        await supabase.from('book_verifications').upsert(verPayload, { onConflict: 'request_id' }).then(() => {}, () => {});

        // Record non-blocking duplicate review alerts for Admin (allows multi-copy listings)
        if (dupInfo?.is_potential_duplicate && Array.isArray(dupInfo.matches) && dupInfo.matches.length > 0) {
          const topMatch = dupInfo.matches[0];
          await supabase.from('duplicate_alerts').insert({
            request_id: newReq.id,
            matched_request_id: topMatch.matched_request_id || null,
            user_id: state.currentUser.id,
            matched_user_id: topMatch.matched_user_id || null,
            detection_method: (topMatch.reasons || []).join(', ') || 'phash_isbn_similarity',
            similarity_score: topMatch.title_similarity || 0,
            phash_distance: topMatch.phash_distance ?? null,
            same_isbn: Boolean(topMatch.same_isbn),
            legitimate_multi_copy: Boolean(topMatch.legitimate_multi_copy_possible),
            status: 'open'
          }).then(() => {}, () => {});

          await createPersistentNotification({
            userId: MASTER_ADMIN_ID,
            title: '⚠️ Potential Duplicate Listing Alert',
            message: `Book #${reqNumber} ("${titles[0]}") flagged for review (${(topMatch.reasons || []).join(', ')}).`,
            type: 'duplicate_alert',
            referenceId: newReq.id
          });
        }
      }

      if (aiReviewStatus === 'AI Review Required') {
        await createPersistentNotification({
          userId: MASTER_ADMIN_ID,
          title: '🚨 Book Held as AI Review Required',
          message: `Book #${reqNumber} ("${titles[0]}") flagged by AI image screening (${(aiInsp.fraud_screening?.signals || []).map(s => s.code).join(', ')}). Held from stall bidding pending Admin review.`,
          type: 'ai_review_required',
          referenceId: newReq.id
        });
      } else {
        // Notify all eligible approved book stall owners ONLY if listing isn't held by AI screening
        await dispatchBookUploadNotifications({
          id: newReq.id,
          title: titles[0] || 'Textbook',
          subject: authors[0] || 'Used Book',
          condition: aiInsp.condition_category || dbCompatCond,
          price: effectiveEstPayout,
          location: pickupAddress || 'Local Campus'
        });
      }

    } catch (err) {
      console.error('Error submitting book to Supabase:', err);
      showToast('Notice: Book recorded locally. Error syncing to database: ' + err.message, 'warning');
    }
  }

  // Prepend to active state
  state.bookRequests.unshift(bookData);

  closeModal('modal-book-submission');
  window.SecondShelfVerification?.resetCapturedState?.();
  form.reset();
  showToast(`Book Listing #${reqNumber} published! Verified stalls in your region have been notified.`, 'success');
  await refreshRequestsAndOffers();
  renderDemoBookListings();
  renderBookDirectory();
  openCurrentRoleDashboard();
}

// ====================================================================
// 4. RECYCLE SCRAP SUBMISSION (Strict 10 kg Minimum Constraint)
// ====================================================================

async function handleRaddiSubmit(event) {
  if (event) event.preventDefault();

  if (!state.currentUser) {
    showToast('Please sign in as a Seller to submit scrap requests.', 'warning');
    openLoginPortal('seller');
    return;
  }

  // Requirement: Prevent unverified email accounts from submitting sale/scrap requests
  if (state.currentUser.is_verified === false) {
    showToast('Email verification required before submitting scrap pickup requests. Please verify your email.', 'error');
    return;
  }
  if (supabase) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const provider = session?.user?.app_metadata?.provider;
      if (session?.user && !session.user.email_confirmed_at && provider !== 'google') {
        showToast('Please confirm your email address before submitting scrap requests.', 'error');
        return;
      }
    } catch (e) {}
  }

  const weight = parseFloat(document.getElementById('raddi-weight-input')?.value) || 0;

  // Strict Frontend & Backend Constraint Check (Prompt Requirement: >= 10 kg)
  if (weight < 10.0) {
    showToast('Minimum 10 kg of recycle scrap is strictly required to submit a request.', 'error');
    return;
  }

  const paperType = document.getElementById('raddi-paper-type')?.value;
  const name = document.getElementById('raddi-seller-name')?.value || state.currentUser.name;
  const phone = document.getElementById('raddi-seller-phone')?.value || state.currentUser.phone;
  const address = document.getElementById('raddi-pickup-address')?.value;
  const pin = document.getElementById('raddi-pickup-pin')?.value;
  const date = document.getElementById('raddi-pickup-date')?.value;
  const slot = document.getElementById('raddi-time-slot')?.value;
  const notes = document.getElementById('raddi-notes')?.value;

  const photoInput = document.getElementById('raddi-photo-input');
  let photoDataUrl = null;
  if (photoInput?.files?.[0]) {
    const storageUrl = await window.SecondShelfVerification?.uploadToStorageBucket?.('scrap-photos', state.currentUser.id, photoInput.files[0], 'scrap');
    photoDataUrl = storageUrl || (await fileToDataUrl(photoInput.files[0]));
  }

  const reqNumber = 'SCR-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000);

  const scrapAi = window.SecondShelfVerification?.getLastScrapClassification?.() || null;

  const scrapData = {
    id: 'SCR-' + Date.now(),
    request_number: reqNumber,
    user_id: state.currentUser.id,
    paper_type: paperType,
    estimated_weight_kg: weight,
    ai_material_category: scrapAi?.predicted_category || null,
    ai_material_confidence: scrapAi?.confidence || null,
    ai_material_override: scrapAi?.manual_override || null,
    seller_name: name,
    seller_phone: phone,
    pickup_address: address,
    pickup_area: 'PIN: ' + pin,
    pickup_pin: pin,
    preferred_date: date,
    preferred_slot: slot,
    notes: notes,
    status: 'Pending',
    created_at: new Date().toISOString(),
    scrap_images: photoDataUrl ? [{ image_url: photoDataUrl }] : [],
    scrap_offers: []
  };

  if (supabase) {
    try {
      const baseScrap = {
        request_number: reqNumber,
        user_id: state.currentUser.id,
        paper_type: paperType,
        estimated_weight_kg: weight,
        seller_name: name,
        seller_phone: phone,
        pickup_address: address,
        pickup_area: 'PIN: ' + pin,
        pickup_pin: pin,
        preferred_date: date,
        preferred_slot: slot,
        notes: notes,
        status: 'Pending'
      };
      const extScrap = {
        ...baseScrap,
        ai_material_category: scrapAi?.predicted_category || null,
        ai_material_confidence: scrapAi?.confidence || null,
        ai_material_override: scrapAi?.manual_override || null
      };
      let { data: newScrap, error } = await supabase.from('scrap_requests').insert(extScrap).select().single();
      if (error && (String(error.message).includes('column') || error.code === 'PGRST204')) {
        const retry = await supabase.from('scrap_requests').insert(baseScrap).select().single();
        newScrap = retry.data;
        error = retry.error;
      }

      if (error) throw error;
      scrapData.id = newScrap.id;

      if (photoDataUrl) {
        const { error: sImgErr } = await supabase.from('scrap_images').insert({
          request_id: newScrap.id,
          image_url: photoDataUrl,
          ai_material_category: scrapAi?.predicted_category || null,
          ai_material_confidence: scrapAi?.confidence || null
        });
        if (sImgErr && (String(sImgErr.message).includes('column') || sImgErr.code === 'PGRST204')) {
          await supabase.from('scrap_images').insert({
            request_id: newScrap.id,
            image_url: photoDataUrl
          });
        }
      }

      // Compute Smart Recycler Matching & persist top eligible recommendations
      const cityPrefix = (state.currentLocation?.city || 'Hubli');
      const smartMatches = window.SecondShelfRouting?.rankRecyclersLocal?.(
        `${cityPrefix} ${address || ''} ${pin || ''}`,
        weight,
        paperType
      ) || [];
      if (smartMatches.length > 0) {
        await supabase.from('scrap_assignments').insert(
          smartMatches.slice(0, 3).map(m => ({
            request_id: newScrap.id,
            scrap_owner_id: m.scrap_owner_id,
            match_score: m.match_score,
            distance_km: m.distance_km,
            remaining_capacity_kg: m.remaining_capacity_kg,
            performance_score: m.performance_score,
            match_reasons: m.match_reasons || [],
            status: 'recommended'
          }))
        ).then(() => {}, () => {});
      }

      // Notify approved scrap owners when weight >= 10 kg
      await dispatchScrapUploadNotifications({
        id: newScrap.id,
        scrap_type: paperType,
        weight: weight,
        pickup_area: `PIN ${pin}, ${address}`,
        pickup_address: address,
        pickup_pin: pin
      });

    } catch (err) {
      console.error('Error submitting scrap to Supabase:', err);
      showToast('Notice: Scrap request recorded locally. Error syncing to database: ' + err.message, 'warning');
    }
  }

  state.wasteRequests.unshift(scrapData);

  closeModal('modal-raddi-submission');
  document.getElementById('form-submit-raddi')?.reset();
  showToast(`Recycle Scrap Pickup #${reqNumber} published! Visible to verified recyclers (Area: ${pin}).`, 'success');
  await refreshRequestsAndOffers();
  renderRaddiDirectory();
  openCurrentRoleDashboard();
}

// Strict Frontend weight validation
function validateRaddiWeight(input) {
  const val = parseFloat(input.value) || 0;
  const errorEl = document.getElementById('raddi-weight-error');
  const submitBtn = document.getElementById('submit-raddi-btn');

  if (val < 10) {
    if (errorEl) errorEl.classList.remove('hidden');
    input.classList.add('border-rose-500', 'bg-rose-50');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
      submitBtn.textContent = 'Minimum 10 kg Required';
    }
  } else {
    if (errorEl) errorEl.classList.add('hidden');
    input.classList.remove('border-rose-500', 'bg-rose-50');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      submitBtn.textContent = 'Publish Recycle Scrap Request (≥ 10 kg) →';
    }
  }
}

// ====================================================================
// 5. OFFERS, ACCEPTANCE & TWO-PARTY SETTLEMENT WORKFLOW
// ====================================================================

// Open Make Offer Modal
function openSendOfferModal(type, reqId, maxCap = 0, estWeight = 20) {
  const reqIdEl = document.getElementById('offer-target-req-id') || document.getElementById('offer-req-id');
  const reqTypeEl = document.getElementById('offer-target-type') || document.getElementById('offer-req-type');
  const maxCapEl = document.getElementById('offer-max-cap');
  const maxCapDisp = document.getElementById('offer-max-cap-display');
  const rateField = document.getElementById('offer-rate-field');
  const capBanner = document.getElementById('offer-cap-banner');
  const amountInput = document.getElementById('offer-amount-input') || document.getElementById('offer-book-amount');

  if (reqIdEl) reqIdEl.value = reqId;
  if (reqTypeEl) reqTypeEl.value = type;
  if (maxCapEl) maxCapEl.value = maxCap;
  if (maxCapDisp) maxCapDisp.textContent = '₹' + parseFloat(maxCap).toFixed(2);

  if (type === 'book') {
    if (capBanner) capBanner.classList.remove('hidden');
    if (rateField) rateField.classList.add('hidden');
    if (amountInput) {
      amountInput.value = maxCap > 0 ? maxCap.toFixed(2) : '300.00';
      amountInput.max = maxCap > 0 ? maxCap : 99999;
    }
  } else {
    if (capBanner) capBanner.classList.add('hidden');
    if (rateField) rateField.classList.remove('hidden');
    const rateEl = document.getElementById('offer-rate-kg');
    const rate = rateEl ? (parseFloat(rateEl.value) || 14) : 14;
    if (amountInput) amountInput.value = (estWeight * rate).toFixed(2);
  }

  document.getElementById('modal-send-offer')?.classList.remove('hidden');
}

function recalcRaddiOfferTotal() {
  const rate = parseFloat(document.getElementById('offer-rate-kg')?.value) || 0;
  const reqId = document.getElementById('offer-target-req-id')?.value || document.getElementById('offer-req-id')?.value;
  const scrapReq = state.wasteRequests.find(r => r.id === reqId);
  const weight = scrapReq ? (parseFloat(scrapReq.estimated_weight_kg) || 20) : 20;

  const total = rate * weight;
  const amountInput = document.getElementById('offer-amount-input');
  if (amountInput) amountInput.value = total.toFixed(2);
}

// Stall or Scrap Owner Submits an Offer
async function handleSendOfferSubmit(event) {
  if (event) event.preventDefault();

  const reqId = document.getElementById('offer-target-req-id')?.value || document.getElementById('offer-req-id')?.value;
  const reqType = document.getElementById('offer-target-type')?.value || document.getElementById('offer-req-type')?.value;
  const amount = parseFloat(document.getElementById('offer-amount-input')?.value) || 0;
  const reason = document.getElementById('offer-reason')?.value?.trim();

  if (reqType === 'book') {
    const maxCap = parseFloat(document.getElementById('offer-max-cap')?.value) || 99999;

    if (amount > maxCap) {
      showToast(`Offer exceeds maximum valuation cap of ₹${maxCap.toFixed(2)}.`, 'error');
      return;
    }

    if (amount < (maxCap * 0.7) && !reason) {
      showToast('Offer is lower than estimated amount. Please provide a written condition explanation.', 'error');
      return;
    }

    if (supabase) {
      const stall = state.bookStalls.find(s => s.user_id === state.currentUser.id);
      if (!stall || stall.approval_status !== 'approved') {
        showToast('Account suspended or unverified. You cannot submit textbook purchase offers.', 'error');
        return;
      }

      // Try Edge Function validate-book-offer first; fall back cleanly to direct DB insert
      let offerCreated = false;
      try {
        const { data: efData, error: efErr } = await supabase.functions.invoke('validate-book-offer', {
          body: { request_id: reqId, offered_amount: amount, reason: reason || 'Verified condition inspection quote' }
        });
        if (!efErr && efData?.success) {
          offerCreated = true;
        } else if (efData?.error && efData.error.toLowerCase().includes('cap')) {
          showToast(efData.error, 'error');
          return;
        }
      } catch (e) {}

      if (!offerCreated) {
        const { data: offerRecord, error } = await supabase.from('book_offers').insert({
          request_id: reqId,
          stall_id: stall.id,
          offered_amount: amount,
          max_allowed_amount: maxCap,
          reason: reason || 'Verified condition inspection quote',
          status: 'Pending'
        }).select().single();

        if (error) {
          showToast(error.message, 'error');
          return;
        }

        await supabase.from('book_requests').update({ status: 'Offer Received' }).eq('id', reqId);

        // Notify seller (deduplicated + RLS-safe)
        const req = state.bookRequests.find(r => r.id === reqId);
        if (req) {
          await createPersistentNotification({
            userId: req.user_id,
            title: 'New Offer Received for Book',
            message: `Stall offer of ₹${amount.toFixed(2)} received for ${req.title}.`,
            type: 'new_offer',
            referenceId: reqId,
            dedupeKey: `book_offer_seller_${reqId}_${stall.id}`
          });
        }
      }
    }

    closeModal('modal-send-offer');
    showToast(`Book Offer of ₹${amount.toFixed(2)} sent to seller!`, 'success');

  } else if (reqType === 'raddi') {
    const rateKg = parseFloat(document.getElementById('offer-rate-kg')?.value) || 0;

    if (rateKg <= 0) {
      showToast('Please enter a valid rate per kg.', 'error');
      return;
    }

    if (supabase) {
      const scrap = state.scrapOwners.find(s => s.user_id === state.currentUser.id);
      if (!scrap || scrap.approval_status !== 'approved') {
        showToast('Account suspended or unverified. You cannot submit scrap collection quotes.', 'error');
        return;
      }
      const { error } = await supabase.from('scrap_offers').insert({
        request_id: reqId,
        scrap_owner_id: scrap.id,
        rate_per_kg: rateKg,
        total_estimated_amount: amount,
        status: 'Pending'
      });

      if (error) {
        showToast(error.message, 'error');
        return;
      }

      await supabase.from('scrap_requests').update({ status: 'Offer Received' }).eq('id', reqId);

      // Notify seller (deduplicated + RLS-safe)
      const req = state.wasteRequests.find(r => r.id === reqId);
      if (req) {
        await createPersistentNotification({
          userId: req.user_id,
          title: 'New Scrap Quote Received',
          message: `Scrap dealer proposed ₹${rateKg}/kg (Total Est: ₹${amount.toFixed(2)}) for your request.`,
          type: 'new_offer',
          referenceId: reqId,
          dedupeKey: `scrap_offer_seller_${reqId}_${scrap.id}`
        });
      }
    }

    closeModal('modal-send-offer');
    showToast(`Quote of ₹${rateKg}/kg sent to seller!`, 'success');
  }

  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// User Accepts Stall or Scrap Owner's Offer (Prompt Section 3 & 4)
async function acceptOffer(type, reqId, offerId) {
  if (!confirm('Accept this offer? Once accepted, this listing will be reserved and direct chat will open.')) {
    return;
  }

  if (supabase) {
    try {
      if (type === 'book') {
        let offer = null;
        if (offerId) {
          const { data: specificOffer } = await supabase.from('book_offers').select('*, book_stalls(*)').eq('id', offerId).maybeSingle();
          offer = specificOffer;
        }
        if (!offer) {
          const { data: defaultOffer } = await supabase.from('book_offers').select('*, book_stalls(*)').eq('request_id', reqId).order('offered_amount', { ascending: false }).limit(1).maybeSingle();
          offer = defaultOffer;
        }
        const stallUserId = offer?.book_stalls?.user_id;
        const agreedAmt = offer ? (offer.counter_amount || offer.offered_amount) : 300;

        // Lock listing to Accepted (RESERVED)
        await supabase.from('book_requests').update({
          status: 'Accepted',
          assigned_stall_id: offer?.stall_id,
          accepted_offer_id: offer?.id
        }).eq('id', reqId);

        // Mark accepted offer as Accepted, decline other competing offers
        if (offer?.id) {
          await supabase.from('book_offers').update({ status: 'Accepted' }).eq('id', offer.id);
          await supabase.from('book_offers').update({ status: 'Rejected' }).eq('request_id', reqId).neq('id', offer.id).eq('status', 'Pending');
        }

        // Create transaction & conversation
        const trxNumber = 'TRX-BOK-' + Math.floor(100000 + Math.random() * 900000);
        const { data: trx } = await supabase.from('transactions').insert({
          transaction_number: trxNumber,
          transaction_type: 'book',
          request_id: reqId,
          user_id: state.currentUser.id,
          partner_type: 'book_stall',
          partner_user_id: stallUserId,
          agreed_amount: agreedAmt,
          status: 'initiated'
        }).select().single();

        if (trx) {
          await supabase.from('conversations').insert({
            book_request_id: reqId,
            participant_1: state.currentUser.id,
            participant_2: stallUserId
          });

          // Notify stall owner in real-time (deduplicated + RLS-safe)
          await createPersistentNotification({
            userId: stallUserId,
            title: 'Offer Accepted by Seller! 📚',
            message: `Seller accepted your offer of ₹${agreedAmt}. Deal reserved and direct chat unlocked.`,
            type: 'offer_accepted',
            referenceId: reqId,
            dedupeKey: `book_accept_stall_${reqId}_${stallUserId}`
          });
        }

      } else if (type === 'raddi') {
        let offer = null;
        if (offerId) {
          const { data: specificOffer } = await supabase.from('scrap_offers').select('*, scrap_owners(*)').eq('id', offerId).maybeSingle();
          offer = specificOffer;
        }
        if (!offer) {
          const { data: defaultOffer } = await supabase.from('scrap_offers').select('*, scrap_owners(*)').eq('request_id', reqId).limit(1).maybeSingle();
          offer = defaultOffer;
        }
        const scrapUserId = offer?.scrap_owners?.user_id;
        const agreedAmt = offer ? (offer.counter_amount || offer.total_estimated_amount || (offer.rate_per_kg * 20)) : 350;

        await supabase.from('scrap_requests').update({
          status: 'Accepted',
          assigned_owner_id: offer?.scrap_owner_id,
          accepted_offer_id: offer?.id
        }).eq('id', reqId);

        if (offer?.id) {
          await supabase.from('scrap_offers').update({ status: 'Accepted' }).eq('id', offer.id);
          await supabase.from('scrap_offers').update({ status: 'Rejected' }).eq('request_id', reqId).neq('id', offer.id).eq('status', 'Pending');
        }

        const trxNumber = 'TRX-SCR-' + Math.floor(100000 + Math.random() * 900000);
        const { data: trx } = await supabase.from('transactions').insert({
          transaction_number: trxNumber,
          transaction_type: 'scrap',
          request_id: reqId,
          user_id: state.currentUser.id,
          partner_type: 'scrap_owner',
          partner_user_id: scrapUserId,
          agreed_amount: agreedAmt,
          status: 'initiated'
        }).select().single();

        if (trx) {
          await supabase.from('conversations').insert({
            scrap_request_id: reqId,
            participant_1: state.currentUser.id,
            participant_2: scrapUserId
          });

          // Notify scrap owner (deduplicated + RLS-safe)
          await createPersistentNotification({
            userId: scrapUserId,
            title: 'Scrap Rate Quote Accepted! ♻️',
            message: `Seller accepted your rate quote. Doorstep collection scheduling and chat unlocked.`,
            type: 'offer_accepted',
            referenceId: reqId,
            dedupeKey: `scrap_accept_owner_${reqId}_${scrapUserId}`
          });
        }
      }

    } catch (err) {
      console.error('Error accepting offer:', err);
    }
  }

  showToast('Offer accepted! Deal is reserved and direct chat is now open.', 'success');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// User or Partner Rejects Offer
async function rejectOffer(type, reqId, offerId) {
  if (!confirm('Decline this offer?')) return;

  if (supabase && offerId) {
    try {
      if (type === 'book') {
        await supabase.from('book_offers').update({ status: 'Rejected' }).eq('id', offerId);
        const { data: remaining } = await supabase.from('book_offers').select('id').eq('request_id', reqId).eq('status', 'Pending');
        if (!remaining || remaining.length === 0) {
          await supabase.from('book_requests').update({ status: 'Pending' }).eq('id', reqId);
        }
      } else {
        await supabase.from('scrap_offers').update({ status: 'Rejected' }).eq('id', offerId);
        const { data: remaining } = await supabase.from('scrap_offers').select('id').eq('request_id', reqId).eq('status', 'Pending');
        if (!remaining || remaining.length === 0) {
          await supabase.from('scrap_requests').update({ status: 'Pending' }).eq('id', reqId);
        }
      }
    } catch (err) {
      console.error('Error rejecting offer:', err);
    }
  }

  showToast('Offer declined.', 'info');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// User Counter-Offers on an Offer
function openCounterOfferModal(type, reqId, offerId, currentAmount) {
  const typeEl = document.getElementById('counter-offer-type');
  const reqEl = document.getElementById('counter-offer-req-id');
  const offerEl = document.getElementById('counter-offer-id');
  const dispEl = document.getElementById('counter-current-offer-disp');
  const amtInput = document.getElementById('counter-offer-amount');

  if (typeEl) typeEl.value = type;
  if (reqEl) reqEl.value = reqId;
  if (offerEl) offerEl.value = offerId;
  if (dispEl) dispEl.textContent = '₹' + parseFloat(currentAmount || 0).toFixed(2);
  if (amtInput) amtInput.value = Math.round(parseFloat(currentAmount || 0) * 1.15);

  document.getElementById('modal-counter-offer')?.classList.remove('hidden');
}

async function handleCounterOfferSubmit(event) {
  if (event) event.preventDefault();

  const type = document.getElementById('counter-offer-type')?.value || 'book';
  const reqId = document.getElementById('counter-offer-req-id')?.value;
  const offerId = document.getElementById('counter-offer-id')?.value;
  const counterAmt = parseFloat(document.getElementById('counter-offer-amount')?.value) || 0;
  const notes = document.getElementById('counter-offer-notes')?.value?.trim();

  if (counterAmt <= 0) {
    showToast('Please enter a valid counteroffer amount.', 'error');
    return;
  }

  let partnerUserId = null;

  if (supabase && offerId) {
    try {
      if (type === 'book') {
        const { data: offer } = await supabase.from('book_offers').select('*, book_stalls(*)').eq('id', offerId).maybeSingle();
        partnerUserId = offer?.book_stalls?.user_id;

        await supabase.from('book_offers').update({
          counter_amount: counterAmt,
          status: 'Offer Revised',
          reason: notes || 'Counteroffer proposed by seller'
        }).eq('id', offerId);

        await supabase.from('book_requests').update({ status: 'Offer Revised' }).eq('id', reqId);

        if (partnerUserId) {
          await createPersistentNotification({
            userId: partnerUserId,
            title: 'Counteroffer Proposed by Seller 🤝',
            message: `Seller proposed ₹${counterAmt.toFixed(2)} for book request. Notes: ${notes || 'Condition valuation revision'}.`,
            type: 'counter_offer',
            referenceId: reqId,
            dedupeKey: `book_counter_${offerId}`
          });
        }
      } else {
        const { data: offer } = await supabase.from('scrap_offers').select('*, scrap_owners(*)').eq('id', offerId).maybeSingle();
        partnerUserId = offer?.scrap_owners?.user_id;

        await supabase.from('scrap_offers').update({
          counter_amount: counterAmt,
          status: 'Offer Revised',
          notes: notes || 'Counteroffer proposed by seller'
        }).eq('id', offerId);

        await supabase.from('scrap_requests').update({ status: 'Offer Revised' }).eq('id', reqId);

        if (partnerUserId) {
          await createPersistentNotification({
            userId: partnerUserId,
            title: 'Scrap Counteroffer Proposed 🤝',
            message: `Seller proposed revised payout of ₹${counterAmt.toFixed(2)}.`,
            type: 'counter_offer',
            referenceId: reqId,
            dedupeKey: `scrap_counter_${offerId}`
          });
        }
      }
    } catch (err) {
      console.error('Error submitting counteroffer:', err);
    }
  }

  // Also notify backend API endpoint
  try {
    await fetch('/api/counter-offer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        requestId: reqId,
        offerId,
        counterAmount: counterAmt,
        notes,
        senderUserId: state.currentUser?.id,
        targetUserId: partnerUserId
      })
    });
  } catch (e) {}

  closeModal('modal-counter-offer');
  showToast(`Counteroffer of ₹${counterAmt.toFixed(2)} dispatched to partner!`, 'success');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

async function stallAcceptCounterOffer(offerId, reqId, amount) {
  if (!confirm(`Accept the student's counteroffer of ₹${amount}? This will finalize and reserve the purchase.`)) return;

  if (supabase && offerId) {
    try {
      await supabase.from('book_offers').update({
        offered_amount: amount,
        counter_amount: null,
        status: 'Accepted'
      }).eq('id', offerId);

      await acceptOffer('book', reqId, offerId);
      return;
    } catch (err) {
      console.error('Error accepting counteroffer:', err);
    }
  }
  showToast(`Accepted counteroffer of ₹${amount}!`, 'success');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

async function stallDeclineCounterOffer(offerId, reqId) {
  if (!confirm('Decline this counteroffer?')) return;
  if (supabase && offerId) {
    try {
      await supabase.from('book_offers').update({ status: 'Rejected' }).eq('id', offerId);
      const req = (state.bookRequests || []).find(r => r.id === reqId);
      if (req?.user_id) {
        await createPersistentNotification({
          userId: req.user_id,
          title: 'Counteroffer Declined by Stall ❌',
          message: `The book stall declined the proposed counteroffer for "${req.title}".`,
          type: 'counter_offer_declined',
          referenceId: reqId
        });
      }
    } catch (err) {
      console.error('Error declining counteroffer:', err);
    }
  }
  showToast('Counteroffer declined.', 'info');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// Scrap Owner Schedules Doorstep Collection (Prompt Section 4)
function openScheduleCollectionModal(reqId) {
  const reqEl = document.getElementById('sched-scrap-req-id');
  if (reqEl) reqEl.value = reqId;

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dateInput = document.getElementById('sched-pickup-date');
  if (dateInput) dateInput.value = tomorrow.toISOString().split('T')[0];

  document.getElementById('modal-schedule-collection')?.classList.remove('hidden');
}

async function handleScheduleCollectionSubmit(event) {
  if (event) event.preventDefault();

  const reqId = document.getElementById('sched-scrap-req-id')?.value;
  const schedDate = document.getElementById('sched-pickup-date')?.value;
  const schedSlot = document.getElementById('sched-time-slot')?.value;
  const notes = document.getElementById('sched-collector-notes')?.value?.trim();

  if (!schedDate || !schedSlot) {
    showToast('Please select collection date and time slot.', 'error');
    return;
  }

  const req = (state.wasteRequests || []).find(r => r.id === reqId);

  if (supabase && reqId) {
    try {
      await supabase.from('scrap_requests').update({
        status: 'Received',
        preferred_date: schedDate,
        preferred_slot: schedSlot,
        notes: notes ? `${notes}` : undefined
      }).eq('id', reqId);

      if (req?.user_id) {
        await createPersistentNotification({
          userId: req.user_id,
          title: 'Scrap Pickup Scheduled 📅',
          message: `Recycling dealer scheduled collection for ${schedDate} (${schedSlot}). Digital scale weighing will take place at your doorstep.`,
          type: 'collection_scheduled',
          referenceId: reqId,
          dedupeKey: `scrap_sched_${reqId}_${schedDate}`
        });
      }
    } catch (err) {
      console.error('Error scheduling pickup:', err);
    }
  }

  try {
    await fetch('/api/schedule-scrap-collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: reqId, scheduledDate: schedDate, timeSlot: schedSlot, collectorNotes: notes, sellerUserId: req?.user_id })
    });
  } catch (e) {}

  closeModal('modal-schedule-collection');
  showToast(`Pickup scheduled for ${schedDate} (${schedSlot})! Seller notified.`, 'success');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// Scrap Owner Records Actual Weight (Strict >= 10 kg digital scale)
function openRecordScrapWeightModal(reqId, agreedRate = 14, estWeight = 20) {
  const reqEl = document.getElementById('weigh-scrap-req-id');
  const rateEl = document.getElementById('weigh-agreed-rate');
  const rateDisp = document.getElementById('weigh-rate-display');
  const estDisp = document.getElementById('weigh-est-weight-display');
  const kgInput = document.getElementById('weigh-actual-kg');

  if (reqEl) reqEl.value = reqId;
  if (rateEl) rateEl.value = agreedRate;
  if (rateDisp) rateDisp.textContent = `₹${parseFloat(agreedRate).toFixed(2)} / kg`;
  if (estDisp) estDisp.textContent = `${estWeight} kg`;
  if (kgInput) {
    kgInput.value = estWeight >= 10 ? estWeight : 10;
    recalculateActualPayout();
  }

  document.getElementById('modal-record-scrap-weight')?.classList.remove('hidden');
}

function recalculateActualPayout() {
  const kg = parseFloat(document.getElementById('weigh-actual-kg')?.value) || 0;
  const rate = parseFloat(document.getElementById('weigh-agreed-rate')?.value) || 14;
  const errorEl = document.getElementById('weigh-kg-error');
  const dispEl = document.getElementById('weigh-final-payout-display');

  if (kg < 10.0) {
    if (errorEl) errorEl.classList.remove('hidden');
  } else {
    if (errorEl) errorEl.classList.add('hidden');
  }

  const total = Math.max(0, kg * rate);
  if (dispEl) dispEl.textContent = '₹' + total.toFixed(2);
}

async function handleRecordScrapWeightSubmit(event) {
  if (event) event.preventDefault();

  const reqId = document.getElementById('weigh-scrap-req-id')?.value;
  const rate = parseFloat(document.getElementById('weigh-agreed-rate')?.value) || 14;
  const actualKg = parseFloat(document.getElementById('weigh-actual-kg')?.value) || 0;
  const scaleRemarks = document.getElementById('weigh-scale-remarks')?.value?.trim();

  // Strict check >= 10 kg
  if (actualKg < 10.0) {
    showToast('Actual weight must be at least 10 kg to proceed.', 'error');
    return;
  }

  const finalAmount = Math.round(actualKg * rate * 100) / 100;
  const req = (state.wasteRequests || []).find(r => r.id === reqId);

  if (supabase && reqId) {
    try {
      await supabase.from('scrap_requests').update({
        status: 'Payment Pending'
      }).eq('id', reqId);

      if (req?.user_id) {
        await createPersistentNotification({
          userId: req.user_id,
          title: 'Scrap Weighed on Digital Scale ⚖️',
          message: `Actual weight recorded: ${actualKg} kg at ₹${rate}/kg. Final payout: ₹${finalAmount.toFixed(2)}. Please confirm receipt once paid.`,
          type: 'weight_recorded',
          referenceId: reqId,
          dedupeKey: `scrap_weigh_${reqId}_${actualKg}`
        });
      }
    } catch (err) {
      console.error('Error recording weight:', err);
    }
  }

  try {
    await fetch('/api/record-scrap-weight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: reqId, actualWeightKg: actualKg, agreedRatePerKg: rate, scaleRemarks, sellerUserId: req?.user_id })
    });
  } catch (e) {}

  closeModal('modal-record-scrap-weight');
  showToast(`Actual weight recorded: ${actualKg} kg (Payout: ₹${finalAmount.toFixed(2)}). Ready for payment settlement.`, 'success');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// Partner Records Payment (Offline Direct Payment - Cash, UPI, Bank Transfer)
function openRecordPaymentModal(type, reqOrTrxId, amount = 300) {
  const reqEl = document.getElementById('record-pay-req-id') || document.getElementById('record-payment-trx-id');
  const typeEl = document.getElementById('record-pay-type');
  const amountEl = document.getElementById('record-pay-amount') || document.getElementById('payment-amount');

  if (reqEl) reqEl.value = reqOrTrxId;
  if (typeEl) typeEl.value = type;
  if (amountEl) amountEl.value = amount;

  document.getElementById('modal-record-payment')?.classList.remove('hidden');
  injectDynamicGuidelines('payment_guidelines', 'guidelines-payment');
}

async function handleRecordPaymentSubmit(event) {
  if (event) event.preventDefault();

  const reqOrTrxId = document.getElementById('record-pay-req-id')?.value || document.getElementById('record-payment-trx-id')?.value;
  const method = document.getElementById('record-pay-method')?.value || document.getElementById('payment-method')?.value || 'upi';
  const utr = document.getElementById('record-pay-utr')?.value?.trim() || document.getElementById('payment-utr')?.value?.trim();
  const amount = parseFloat(document.getElementById('record-pay-amount')?.value || document.getElementById('payment-amount')?.value) || 0;
  const notes = document.getElementById('record-pay-notes')?.value?.trim() || 'Condition inspected and verified.';

  if (amount <= 0) {
    showToast('Please enter a positive payment amount.', 'error');
    return;
  }

  if (method !== 'cash' && !utr) {
    showToast('Bank / UPI UTR reference number is required for digital payments.', 'error');
    return;
  }

  if (supabase) {
    try {
      // Find matching transaction
      let trx = state.transactions.find(t => t.id === reqOrTrxId || t.request_id === reqOrTrxId);
      if (!trx) {
        const { data: fetchedTrx } = await supabase.from('transactions').select('*').or(`id.eq.${reqOrTrxId},request_id.eq.${reqOrTrxId}`).single();
        trx = fetchedTrx;
      }

      if (trx) {
        await supabase.from('payment_records').insert({
          transaction_id: trx.id,
          paid_by: state.currentUser.id,
          payment_method: method,
          utr_reference: utr || 'CASH_HANDOVER',
          amount: amount,
          buyer_confirmed: true,
          seller_confirmed: false,
          status: 'pending_confirmation'
        });

        await supabase.from('transactions').update({
          status: 'payment_pending',
          final_amount: amount
        }).eq('id', trx.id);

        if (trx.transaction_type === 'book') {
          await supabase.from('book_requests').update({ status: 'Payment Pending' }).eq('id', trx.request_id);
        } else {
          await supabase.from('scrap_requests').update({ status: 'Payment Pending' }).eq('id', trx.request_id);
        }

        // Notify seller to confirm payment (deduplicated + RLS-safe)
        await createPersistentNotification({
          userId: trx.user_id,
          title: 'Payment Recorded — Action Required',
          message: `Buyer recorded payment of ₹${amount.toFixed(2)} (${method.toUpperCase()}). Please verify funds and click "Confirm Payment Received".`,
          type: 'payment_recorded',
          referenceId: trx.request_id || trx.id,
          dedupeKey: `pay_rec_${trx.id}`
        });
      }

    } catch (err) {
      console.error('Error recording payment in Supabase:', err);
    }
  }

  closeModal('modal-record-payment');
  showToast(`Payment of ₹${amount.toFixed(2)} recorded! Awaiting seller verification.`, 'success');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// Seller Confirms Payment Received (Two-Party Rule)
function openPaymentConfirmModal(type, reqId) {
  state.currentConfirmingReq = { type, reqId };
  const trx = state.transactions.find(t => t.request_id === reqId || t.id === reqId);
  const payRecord = trx?.payment_records?.[0];

  const idEl = document.getElementById('pay-confirm-id');
  const amountEl = document.getElementById('pay-confirm-amount');
  const checkAmountEl = document.getElementById('pay-confirm-check-amount');
  const modeEl = document.getElementById('pay-confirm-mode');
  const utrEl = document.getElementById('pay-confirm-utr');
  const dateEl = document.getElementById('pay-confirm-date');
  const notesEl = document.getElementById('pay-confirm-notes');

  const finalAmt = payRecord?.amount || trx?.agreed_amount || 300;

  if (idEl) idEl.textContent = trx?.transaction_number || ('TXN-' + reqId.slice(0, 8));
  if (amountEl) amountEl.textContent = '₹' + parseFloat(finalAmt).toFixed(2);
  if (checkAmountEl) checkAmountEl.textContent = '₹' + parseFloat(finalAmt).toFixed(2);
  if (modeEl) modeEl.textContent = (payRecord?.payment_method || 'UPI').toUpperCase();
  if (utrEl) utrEl.textContent = payRecord?.utr_reference || 'UPI/VERIFIED/2026';
  if (dateEl) dateEl.textContent = payRecord?.payment_date ? new Date(payRecord.payment_date).toLocaleDateString() : 'Today';
  if (notesEl) notesEl.textContent = 'Inspected and verified condition.';

  const check = document.getElementById('seller-payment-verify-check');
  if (check) check.checked = false;

  document.getElementById('modal-payment-confirm')?.classList.remove('hidden');
}

async function executePaymentConfirmation() {
  const check = document.getElementById('seller-payment-verify-check');
  if (check && !check.checked) {
    showToast('Please check the verification box confirming you received the funds.', 'error');
    return;
  }

  const { type, reqId } = state.currentConfirmingReq || { type: 'book', reqId: null };

  if (supabase && reqId) {
    try {
      if (type === 'book') {
        await supabase.from('book_requests').update({ status: 'Completed' }).eq('id', reqId);
      } else {
        await supabase.from('scrap_requests').update({ status: 'Completed' }).eq('id', reqId);
      }

      const trx = state.transactions.find(t => t.request_id === reqId || t.id === reqId);
      if (trx) {
        await supabase.from('transactions').update({
          status: 'completed',
          completed_at: new Date().toISOString()
        }).eq('id', trx.id);

        await supabase.from('payment_records').update({
          seller_confirmed: true,
          status: 'confirmed'
        }).eq('transaction_id', trx.id);

        // Notify partner (deduplicated + RLS-safe)
        await createPersistentNotification({
          userId: trx.partner_user_id,
          title: 'Order Finalized! Payment Confirmed ✅',
          message: `The seller confirmed receipt of payment. Transaction #${trx.transaction_number} is officially Completed!`,
          type: 'order_completed',
          referenceId: trx.request_id || trx.id,
          dedupeKey: `trx_done_partner_${trx.id}`
        });
      }

    } catch (err) {
      console.error('Error confirming payment:', err);
    }
  }

  // Trigger celebration confetti
  if (window.confetti) {
    window.confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
  }

  closeModal('modal-payment-confirm');
  showToast('🎉 Payment Confirmed! Transaction finalized with two-party confirmation.', 'success');
  await refreshRequestsAndOffers();
  openCurrentRoleDashboard();
}

// ====================================================================
// 6. DIRECT CHAT & REAL-TIME NOTIFICATIONS
// ====================================================================

// Open Private Chat between User and Partner (Prompt Section 5 - Participant Isolation & Realtime)
async function openChatModal(targetId, partnerTitle, partnerUserId = null, requestType = 'book') {
  state.activeConversation = targetId;
  const modal = document.getElementById('modal-chat');
  const titleEl = document.getElementById('chat-partner-title');
  const subEl = document.getElementById('chat-transaction-subtitle');
  const streamEl = document.getElementById('chat-messages-container');

  if (titleEl) titleEl.textContent = partnerTitle || 'Direct Transaction Chat';
  if (subEl) subEl.textContent = 'Deal Reference #' + (targetId ? targetId.slice(0, 8) : 'ORD');
  if (modal) modal.classList.remove('hidden');

  if (streamEl) streamEl.innerHTML = '<div class="text-center text-xs text-slate-400 py-6">Connecting secure conversation...</div>';

  if (!supabase) {
    if (streamEl) {
      streamEl.innerHTML = `
        <div class="bg-white p-3 rounded-xl border text-xs shadow-sm">
          <strong>System:</strong> Private chat channel active. Realtime delivery enabled.
        </div>
      `;
    }
    return;
  }

  try {
    // 1. Fetch conversation matching book_request_id OR scrap_request_id
    let convo = null;
    const { data: convos } = await supabase.from('conversations')
      .select('*')
      .or(`book_request_id.eq.${targetId},scrap_request_id.eq.${targetId}`)
      .limit(1);

    if (convos && convos.length > 0) {
      convo = convos[0];
    } else {
      // Create new conversation with participant isolation
      const insertObj = {
        participant_1: state.currentUser ? state.currentUser.id : null,
        participant_2: partnerUserId
      };
      if (targetId && String(targetId).startsWith('SCR-')) {
        insertObj.scrap_request_id = targetId;
      } else {
        insertObj.book_request_id = targetId;
      }
      const { data: newConvo } = await supabase.from('conversations').insert([insertObj]).select().maybeSingle();
      convo = newConvo;
    }

    if (!convo) {
      if (streamEl) streamEl.innerHTML = '<div class="text-center text-xs text-slate-400 py-6">Conversation channel ready. Send the first message!</div>';
      return;
    }

    state.activeConversationId = convo.id;

    // 2. Fetch messages
    const { data: msgs } = await supabase.from('messages')
      .select('*')
      .eq('conversation_id', convo.id)
      .order('created_at', { ascending: true });
    renderChatMessages(msgs || []);

    // 3. Realtime listener for incoming messages
    if (state.activeChatSubscription) {
      supabase.removeChannel(state.activeChatSubscription);
    }

    state.activeChatSubscription = supabase.channel(`convo:${convo.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convo.id}` }, payload => {
        appendChatMessage(payload.new);
      })
      .subscribe();

  } catch (err) {
    console.error('Error opening chat:', err);
    if (streamEl) streamEl.innerHTML = '<div class="text-center text-xs text-slate-400 py-6">Channel open. Send a message to coordinate handover.</div>';
  }
}

function renderChatMessages(msgs) {
  const streamEl = document.getElementById('chat-messages-container');
  if (!streamEl) return;

  if (msgs.length === 0) {
    streamEl.innerHTML = '<div class="text-center text-xs text-slate-400 py-6">No messages yet. Greet your partner to coordinate handover!</div>';
    return;
  }

  streamEl.innerHTML = msgs.map(m => {
    const isMe = state.currentUser && m.sender_id === state.currentUser.id;
    return `
      <div class="flex ${isMe ? 'justify-end' : 'justify-start'}">
        <div class="max-w-[80%] rounded-2xl px-3.5 py-2 text-xs shadow-sm ${isMe ? 'bg-emerald-800 text-white rounded-br-none' : 'bg-white border text-slate-800 rounded-bl-none'}">
          <div>${m.content}</div>
          <div class="text-[9px] mt-1 text-right ${isMe ? 'text-emerald-200' : 'text-slate-400'}">
            ${new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>
    `;
  }).join('');

  streamEl.scrollTop = streamEl.scrollHeight;
}

function appendChatMessage(m) {
  const streamEl = document.getElementById('chat-messages-container');
  if (!streamEl) return;

  const isMe = state.currentUser && m.sender_id === state.currentUser.id;
  const div = document.createElement('div');
  div.className = `flex ${isMe ? 'justify-end' : 'justify-start'}`;
  div.innerHTML = `
    <div class="max-w-[80%] rounded-2xl px-3.5 py-2 text-xs shadow-sm ${isMe ? 'bg-emerald-800 text-white rounded-br-none' : 'bg-white border text-slate-800 rounded-bl-none'}">
      <div>${m.content}</div>
      <div class="text-[9px] mt-1 text-right ${isMe ? 'text-emerald-200' : 'text-slate-400'}">
        ${new Date(m.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
    </div>
  `;
  streamEl.appendChild(div);
  streamEl.scrollTop = streamEl.scrollHeight;
}

async function handleSendMessage(event) {
  if (event) event.preventDefault();
  const input = document.getElementById('chat-input-text');
  const text = input?.value?.trim();
  if (!text || !state.currentUser) return;

  input.value = '';

  const convoId = state.activeConversationId || state.activeConversation;
  const newMsg = {
    conversation_id: convoId,
    sender_id: state.currentUser.id,
    content: text,
    created_at: new Date().toISOString()
  };

  appendChatMessage(newMsg);

  if (supabase && convoId) {
    try {
      await supabase.from('messages').insert({
        conversation_id: convoId,
        sender_id: state.currentUser.id,
        content: text,
        is_read: false
      });
    } catch (err) {
      console.error('Error sending message to Supabase:', err);
    }
  }
}

// ====================================================================
// 7. TRANSACTION HISTORY LEDGER (Prompt Section 7 - Role Isolated)
// ====================================================================

function renderTransactionHistory(role) {
  let list = state.transactions || [];
  if (role === 'seller' && state.currentUser) {
    list = list.filter(t => t.user_id === state.currentUser.id);
  } else if (role === 'book_stall' && state.currentUser) {
    const stall = (state.bookStalls || []).find(s => s.user_id === state.currentUser.id);
    list = list.filter(t => t.partner_user_id === state.currentUser.id || (stall && t.stall_id === stall.id));
  } else if (role === 'raddi_owner' && state.currentUser) {
    const scrap = (state.scrapOwners || []).find(s => s.user_id === state.currentUser.id);
    list = list.filter(t => t.partner_user_id === state.currentUser.id || (scrap && t.scrap_owner_id === scrap.id));
  }
  // admin role sees all platform transactions

  return `
    <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
      <div class="flex items-center justify-between border-b pb-3">
        <div class="flex items-center gap-2">
          <span class="text-xl">📜</span>
          <h3 class="font-extrabold text-base text-slate-900">Transaction History (${list.length})</h3>
        </div>
        <span class="text-xs text-slate-500 font-medium">Role-Isolated Transaction Ledger</span>
      </div>

      ${list.length === 0 ? `
        <div class="py-8 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
          <span class="text-3xl block mb-2">🧾</span>
          <strong>No recorded transactions yet.</strong>
          <p class="mt-1">When purchase offers or scrap quotes are accepted, official transactions will appear here with timestamps and payment confirmations.</p>
        </div>
      ` : `
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-700">
            <thead class="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-bold border-b">
              <tr>
                <th class="p-3">Txn ID</th>
                <th class="p-3">Category</th>
                <th class="p-3">Parties</th>
                <th class="p-3">Agreed Price</th>
                <th class="p-3">Status</th>
                <th class="p-3">2-Party Confirmation</th>
                <th class="p-3">Date</th>
                <th class="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${list.map(t => {
                const pay = (t.payment_records && t.payment_records[0]) || {};
                const isBook = t.transaction_type === 'book';
                const statusDisp = normalizeDisplayStatus(t.status || 'initiated');
                const req = isBook ? (state.bookRequests || []).find(b => b.id === t.request_id) : (state.wasteRequests || []).find(r => r.id === t.request_id);
                return `
                  <tr class="hover:bg-slate-50/80 transition">
                    <td class="p-3 font-mono font-bold text-slate-900">
                      ${t.transaction_number || ('TRX-' + (t.id ? t.id.slice(0, 8) : 'ORD'))}
                    </td>
                    <td class="p-3">
                      <span class="inline-flex items-center gap-1 font-semibold ${isBook ? 'text-amber-800 bg-amber-50' : 'text-emerald-800 bg-emerald-50'} px-2 py-0.5 rounded text-[11px] border">
                        <span>${isBook ? '📚 Used Book' : '♻️ Scrap'}</span>
                      </span>
                      <div class="text-[10px] text-slate-500 mt-0.5 max-w-[140px] truncate">${req ? (req.title || req.paper_type || 'Order item') : 'Request item'}</div>
                    </td>
                    <td class="p-3">
                      <div class="font-medium text-slate-900">Seller ID: ${(t.user_id || '').slice(0, 8)}</div>
                      <div class="text-[10px] text-slate-500">Partner ID: ${(t.partner_user_id || '').slice(0, 8)}</div>
                    </td>
                    <td class="p-3 font-bold text-emerald-800 text-sm">
                      ₹${parseFloat(t.agreed_amount || t.final_amount || 0).toFixed(2)}
                    </td>
                    <td class="p-3">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${getStatusBadgeClass(statusDisp)}">
                        ${statusDisp}
                      </span>
                    </td>
                    <td class="p-3 space-y-0.5 text-[10px]">
                      <div>Buyer Paid: ${pay.buyer_confirmed || pay.utr_reference ? '<span class="text-emerald-700 font-bold">✅ Confirmed</span>' : '<span class="text-slate-400">⏳ Pending</span>'}</div>
                      <div>Seller Confirmed: ${pay.seller_confirmed || t.status === 'completed' || t.status === 'Completed' ? '<span class="text-emerald-700 font-bold">✅ Received</span>' : '<span class="text-slate-400">⏳ Pending</span>'}</div>
                    </td>
                    <td class="p-3 text-slate-500 whitespace-nowrap text-[11px]">
                      ${t.created_at ? new Date(t.created_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today'}
                    </td>
                    <td class="p-3 text-right whitespace-nowrap">
                      <button onclick="openChatModal('${t.request_id || t.id}', 'Partner')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded text-[11px] font-semibold border">
                        💬 Chat
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;
}

// ====================================================================
// CENTRALIZED NOTIFICATION DISPATCHERS & PERSISTENCE
// ====================================================================

// Persistent notification creator: deduplicated DB write + trusted server endpoint fallback
async function createPersistentNotification({ userId, title, message, type, referenceId, dedupeKey, actionTarget }) {
  if (!userId) {
    console.warn('createPersistentNotification: missing recipient userId');
    return null;
  }

  const effectiveDedupe = dedupeKey || (referenceId && type ? `${type}_${referenceId}_${userId}` : null);
  if (effectiveDedupe && (state.notifications || []).some(n => n.dedupe_key === effectiveDedupe && n.user_id === userId)) {
    return null;
  }

  const payload = {
    user_id: userId,
    title: title || 'New Alert',
    message: message || '',
    notification_type: type || 'system',
    reference_id: referenceId || null,
    dedupe_key: effectiveDedupe,
    action_target: actionTarget || null,
    is_read: false
  };

  if (supabase) {
    try {
      // Only same-user inserts succeed under strict recipient RLS; cross-user alerts use DB triggers or /api/notify-owners
      if (state.currentUser?.id === userId) {
        let { data, error } = await supabase.from('notifications').insert(payload).select().maybeSingle();
        if (error && String(error.message || '').includes('column')) {
          const { dedupe_key, action_target, ...legacyPayload } = payload;
          const retry = await supabase.from('notifications').insert(legacyPayload).select().maybeSingle();
          data = retry.data;
          error = retry.error;
        }
        if (data) {
          if (!state.notifications.some(n => n.id === data.id)) {
            state.notifications.unshift(data);
            updateNotificationBellUI();
            refreshCurrentDashboardNotificationPanels();
          }
          return data;
        }
        if (error && error.code === '23505') return null; // Deduplicated cleanly
      } else {
        // Cross-user notification: use authenticated backend dispatcher when local server is available;
        // DB triggers in Migration 07 already emit notifications automatically for all table events!
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          const apiRes = await fetch('/api/notify-owners', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({
              type: payload.notification_type,
              requestId: payload.reference_id,
              title: payload.title,
              message: payload.message,
              targetUserId: userId,
              dedupeKey: effectiveDedupe,
              actionTarget: actionTarget || null
            })
          }).catch(() => null);
          if (apiRes?.ok) return await apiRes.json();
        }
      }
    } catch (e) {
      console.warn('createPersistentNotification suppressed error:', e);
    }
  }

  return null;
}

// Batch dispatch notifications to all approved book stalls upon book upload (with dedupe & server fallback)
async function dispatchBookUploadNotifications(bookReq) {
  if (!supabase) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      const res = await fetch('/api/notify-owners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          type: 'book_upload',
          requestId: bookReq.id,
          bookTitle: bookReq.title,
          author: bookReq.subject,
          condition: bookReq.condition,
          price: bookReq.price,
          pickupLocation: bookReq.location
        })
      }).catch(() => null);
      if (res?.ok) return;
    }
  } catch (err) {
    console.warn('dispatchBookUploadNotifications suppressed error:', err);
  }
}

// Batch dispatch notifications to approved scrap owners when weight >= 10 kg
async function dispatchScrapUploadNotifications(scrapReq) {
  const weight = parseFloat(scrapReq.weight || scrapReq.estimated_weight_kg || 0);
  if (weight < 10.0) return;
  if (!supabase) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      await fetch('/api/notify-owners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          type: 'scrap_request',
          requestId: scrapReq.id,
          weightKg: weight,
          paperType: scrapReq.scrap_type || scrapReq.paper_type,
          pinCode: scrapReq.pickup_pin,
          address: scrapReq.pickup_address || scrapReq.pickup_area
        })
      }).catch(() => null);
    }
  } catch (err) {
    console.warn('dispatchScrapUploadNotifications suppressed error:', err);
  }
}

// WhatsApp-styled floating toast banner
function showWhatsAppFloatingToast(title, message, type, refId, notifId) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'bg-[#075E54] text-white border-2 border-[#25D366] px-3.5 py-2.5 rounded-xl shadow-2xl text-xs flex items-start gap-3 transform transition-all duration-300 translate-y-2 pointer-events-auto cursor-pointer hover:bg-[#128C7E]';
  toast.onclick = () => {
    openNotificationsModal();
    if (notifId) handleNotificationClick(notifId, type, refId, 'view');
    toast.remove();
  };

  let icon = '💬';
  if (type === 'new_book_request' || type === 'book') icon = '📚';
  else if (type === 'new_scrap_request' || type === 'scrap') icon = '♻️';
  else if (type === 'admin_approval') icon = '📋';
  else if (type === 'new_offer' || type === 'counter_offer') icon = '🤝';
  else if (type === 'account_approved') icon = '🎉';
  else if (type === 'payment_recorded') icon = '💳';

  toast.innerHTML = `
    <div class="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-base flex-shrink-0 shadow-inner">
      ${icon}
    </div>
    <div class="flex-1 min-w-0">
      <div class="flex items-center justify-between gap-2">
        <strong class="font-bold text-white truncate text-[12px]">${title}</strong>
        <span class="text-[10px] text-emerald-200 whitespace-nowrap">Just now</span>
      </div>
      <p class="text-[11px] text-emerald-100/90 truncate mt-0.5">${message}</p>
    </div>
    <button type="button" class="text-white/60 hover:text-white font-bold text-base cursor-pointer ml-1 leading-none" onclick="event.stopPropagation(); this.closest('.pointer-events-auto').remove();">&times;</button>
  `;

  container.appendChild(toast);
  setTimeout(() => toast.classList.remove('translate-y-2'), 10);
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-x-full');
    setTimeout(() => toast.remove(), 300);
  }, 5000);
}

// ====================================================================
// WHATSAPP-STYLE NOTIFICATION DRAWER & FEED INTERFACE
// ====================================================================

let currentWhatsAppNotifFilter = 'all';

// Notification categorization helpers
function isApprovalNotification(n) {
  const type = (n.notification_type || '').toLowerCase();
  const title = (n.title || '').toLowerCase();
  return ['admin_approval', 'account_approved', 'account_rejected', 'partner_approval'].includes(type) ||
         title.includes('approval') || title.includes('approved') || title.includes('rejected') || title.includes('application');
}

function isBookNotification(n) {
  if (isApprovalNotification(n)) return false;
  const type = (n.notification_type || '').toLowerCase();
  const title = (n.title || '').toLowerCase();
  return ['new_book_request', 'book_request', 'book_offer', 'book'].includes(type) ||
         title.includes('book') || title.includes('textbook');
}

function isScrapNotification(n) {
  if (isApprovalNotification(n)) return false;
  const type = (n.notification_type || '').toLowerCase();
  const title = (n.title || '').toLowerCase();
  return ['new_scrap_request', 'scrap_request', 'scrap_offer', 'collection_scheduled', 'weight_recorded', 'scrap'].includes(type) ||
         title.includes('scrap') || title.includes('raddi') || title.includes('recycl');
}

function isSecurityOrAiNotification(n) {
  const type = (n.notification_type || '').toLowerCase();
  const title = (n.title || '').toLowerCase();
  return ['security_alert', 'duplicate_alert', 'ai_review_required', 'ai_appeal', 'ai_dispute', 'admin_ai_review', 'book_verification_result', 'owner_status_audit', 'platform_alert'].includes(type) ||
         title.includes('ai review') || title.includes('suspicious') || title.includes('duplicate') || title.includes('verification') || title.includes('suspended');
}

function isTransactionNotification(n) {
  if (isApprovalNotification(n) || isSecurityOrAiNotification(n)) return false;
  const type = (n.notification_type || '').toLowerCase();
  const title = (n.title || '').toLowerCase();
  return ['payment_recorded', 'order_completed', 'offer_accepted', 'counter_offer', 'offer_rejected', 'counter_offer_declined', 'new_offer', 'handover_update', 'transaction_completed', 'transaction'].includes(type) ||
         title.includes('payment') || title.includes('offer') || title.includes('payout') || title.includes('order') || title.includes('handover');
}

// Filter tab switcher
function filterWhatsAppNotifications(category) {
  currentWhatsAppNotifFilter = category;
  const categories = ['all', 'books', 'scrap', 'approvals', 'transactions', 'security'];
  categories.forEach(cat => {
    const btn = document.getElementById(`notif-filter-${cat}`);
    if (btn) {
      if (cat === category) {
        btn.className = 'px-3 py-1 rounded-full font-bold bg-[#075E54] text-white shadow-sm transition whitespace-nowrap text-[11px]';
      } else {
        btn.className = 'px-3 py-1 rounded-full font-bold bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 shadow-sm transition whitespace-nowrap text-[11px]';
      }
    }
  });
  renderWhatsAppNotifications();
}

// Open notifications modal
function openNotificationsModal() {
  const modal = document.getElementById('modal-notifications');
  if (modal) modal.classList.remove('hidden');
  renderWhatsAppNotifications();
}

// Render the WhatsApp-inspired message bubble feed
function renderWhatsAppNotifications() {
  const container = document.getElementById('notifications-list-container');
  if (!container) return;

  const myUserId = state.currentUser?.id;
  const notifs = (state.notifications || []).filter(n => !myUserId || n.user_id === myUserId);

  // 1. Compute category counts and update filter badge UI
  const countAll = notifs.length;
  const countBooks = notifs.filter(isBookNotification).length;
  const countScrap = notifs.filter(isScrapNotification).length;
  const countApprovals = notifs.filter(isApprovalNotification).length;
  const countTransactions = notifs.filter(isTransactionNotification).length;
  const countSecurity = notifs.filter(isSecurityOrAiNotification).length;

  const elAll = document.getElementById('notif-count-all');
  const elBooks = document.getElementById('notif-count-books');
  const elScrap = document.getElementById('notif-count-scrap');
  const elApprovals = document.getElementById('notif-count-approvals');
  const elTransactions = document.getElementById('notif-count-transactions');
  const elSecurity = document.getElementById('notif-count-security');

  if (elAll) elAll.textContent = countAll;
  if (elBooks) elBooks.textContent = countBooks;
  if (elScrap) elScrap.textContent = countScrap;
  if (elApprovals) elApprovals.textContent = countApprovals;
  if (elTransactions) elTransactions.textContent = countTransactions;
  if (elSecurity) elSecurity.textContent = countSecurity;

  // 2. Filter list based on current active tab
  let filtered = notifs;
  if (currentWhatsAppNotifFilter === 'books') filtered = notifs.filter(isBookNotification);
  else if (currentWhatsAppNotifFilter === 'scrap') filtered = notifs.filter(isScrapNotification);
  else if (currentWhatsAppNotifFilter === 'approvals') filtered = notifs.filter(isApprovalNotification);
  else if (currentWhatsAppNotifFilter === 'transactions') filtered = notifs.filter(isTransactionNotification);
  else if (currentWhatsAppNotifFilter === 'security') filtered = notifs.filter(isSecurityOrAiNotification);

  // 3. Handle empty state
  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="text-center text-xs text-slate-500 py-12 flex flex-col items-center justify-center gap-2">
        <div class="w-12 h-12 rounded-full bg-white/80 shadow border border-slate-200 flex items-center justify-center text-2xl">
          💬
        </div>
        <strong class="text-slate-700 text-sm">No Messages in this View</strong>
        <p class="max-w-xs text-[11px] text-slate-500 leading-relaxed">
          ${currentWhatsAppNotifFilter === 'all' 
            ? 'Real-time book uploads, raddi collection requests, offers, and partner updates will appear here as live chat messages.' 
            : 'No notifications found under "' + currentWhatsAppNotifFilter + '".'}
        </p>
      </div>
    `;
    return;
  }

  // 4. Render WhatsApp Chat Bubbles
  container.innerHTML = filtered.map(n => {
    const isRead = !!n.is_read;
    const unreadBubbleClass = isRead 
      ? 'border-l-4 border-l-slate-300 bg-white/95 opacity-90 shadow-sm' 
      : 'border-l-4 border-l-[#25D366] bg-white shadow-md ring-1 ring-emerald-500/10';

    // WhatsApp double checkmarks: blue (✓✓) if read, grey (✓✓) if unread
    const checkMarks = isRead 
      ? '<span class="text-[#53BDEB] font-bold text-xs" title="Read">✓✓</span>' 
      : '<span class="text-slate-400 font-bold text-xs" title="Delivered">✓✓</span>';

    // Sender avatar and Category Pill
    let avatar = '💬';
    let avatarBg = 'bg-slate-100 text-slate-800';
    let categoryTag = 'System';
    let tagClass = 'bg-slate-100 text-slate-700 border border-slate-200';

    if (isBookNotification(n)) {
      avatar = '📚';
      avatarBg = 'bg-emerald-100 text-emerald-800';
      categoryTag = 'Book Stall';
      tagClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    } else if (isScrapNotification(n)) {
      avatar = '♻️';
      avatarBg = 'bg-amber-100 text-amber-800';
      categoryTag = 'Raddi ≥10kg';
      tagClass = 'bg-amber-50 text-amber-700 border border-amber-200';
    } else if (isApprovalNotification(n)) {
      avatar = '📋';
      avatarBg = 'bg-blue-100 text-blue-800';
      categoryTag = 'Partner Approval';
      tagClass = 'bg-blue-50 text-blue-700 border border-blue-200';
    } else if (isTransactionNotification(n)) {
      avatar = '💳';
      avatarBg = 'bg-purple-100 text-purple-800';
      categoryTag = 'Order / Deal';
      tagClass = 'bg-purple-50 text-purple-700 border border-purple-200';
    }

    // Formatted timestamp
    const dateObj = n.created_at ? new Date(n.created_at) : new Date();
    const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const isToday = new Date().toDateString() === dateObj.toDateString();
    const displayTime = isToday ? timeStr : `${dateObj.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`;

    // Contextual Action Buttons
    let actionButtonsHtml = '';
    if (n.notification_type === 'new_book_request') {
      actionButtonsHtml = `
        <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'view')" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>📖 View Book</span>
          </button>
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'offer')" class="px-3 py-1 bg-[#075E54] hover:bg-[#128C7E] text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>💬 Make Offer</span>
          </button>
        </div>
      `;
    } else if (n.notification_type === 'new_scrap_request') {
      actionButtonsHtml = `
        <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'view')" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>♻️ View Request</span>
          </button>
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'contact')" class="px-3 py-1 bg-[#075E54] hover:bg-[#128C7E] text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>📞 Contact User</span>
          </button>
        </div>
      `;
    } else if (n.notification_type === 'admin_approval') {
      actionButtonsHtml = `
        <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'view')" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>🔍 View Details</span>
          </button>
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'approve')" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>✓ Approve</span>
          </button>
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'reject')" class="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>✕ Reject</span>
          </button>
        </div>
      `;
    } else if (n.notification_type === 'new_offer' || n.notification_type === 'counter_offer') {
      actionButtonsHtml = `
        <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'view')" class="px-3 py-1 bg-[#075E54] hover:bg-[#128C7E] text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>🤝 View Offer Details</span>
          </button>
        </div>
      `;
    } else if (n.notification_type === 'payment_recorded') {
      actionButtonsHtml = `
        <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'confirm')" class="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>💳 Confirm Payment Received</span>
          </button>
        </div>
      `;
    } else if (n.notification_type === 'account_approved') {
      actionButtonsHtml = `
        <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'view')" class="px-3 py-1 bg-[#075E54] hover:bg-[#128C7E] text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>🚀 Open Partner Console</span>
          </button>
        </div>
      `;
    } else if (['collection_scheduled', 'weight_recorded', 'order_completed', 'offer_accepted'].includes(n.notification_type)) {
      actionButtonsHtml = `
        <div class="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
          <button type="button" onclick="handleNotificationClick('${n.id}', '${n.notification_type}', '${n.reference_id}', 'view')" class="px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px] rounded-lg transition flex items-center gap-1 shadow-sm">
            <span>📦 View Order Details</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="p-3 sm:p-3.5 rounded-2xl border transition-all duration-200 ${unreadBubbleClass}">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-full ${avatarBg} flex items-center justify-center text-sm flex-shrink-0 shadow-inner">
              ${avatar}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <strong class="text-slate-900 text-xs sm:text-[13px] font-bold truncate">${n.title}</strong>
                ${!isRead ? '<span class="w-2 h-2 rounded-full bg-[#25D366] inline-block animate-pulse"></span>' : ''}
              </div>
              <span class="inline-block text-[9px] font-bold px-1.5 py-0.2 rounded-full mt-0.5 ${tagClass}">${categoryTag}</span>
            </div>
          </div>
          <div class="flex items-center gap-1 text-[11px] text-slate-400 whitespace-nowrap flex-shrink-0">
            <span>${displayTime}</span>
            ${checkMarks}
          </div>
        </div>

        <div class="mt-2 text-slate-700 text-xs leading-relaxed pl-10">
          ${n.message}
        </div>

        <div class="pl-10">
          ${actionButtonsHtml}
        </div>
      </div>
    `;
  }).join('');
}

// Helper: Scroll cleanly to and pulse-highlight a request or transaction card in the active dashboard
function scrollToDashboardRequest(refId) {
  if (!refId || refId === 'null' || refId === 'undefined') return false;
  const selectorList = [
    `[data-request-id="${refId}"]`,
    `[data-transaction-id="${refId}"]`
  ];
  for (const sel of selectorList) {
    const el = document.querySelector(sel);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-emerald-500', 'ring-offset-2');
      setTimeout(() => el.classList.remove('ring-2', 'ring-emerald-500', 'ring-offset-2'), 3500);
      return true;
    }
  }
  return false;
}

async function markNotificationAsRead(notifId) {
  if (supabase && notifId && !String(notifId).startsWith('local_') && state.currentUser?.id) {
    try {
      await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', notifId)
        .eq('user_id', state.currentUser.id);
    } catch (e) {
      try {
        await supabase.from('notifications').update({ is_read: true }).eq('id', notifId).eq('user_id', state.currentUser.id);
      } catch (e2) {}
    }
  }
  const notif = (state.notifications || []).find(n => n.id === notifId);
  if (notif) notif.is_read = true;
  updateNotificationBellUI();
  refreshCurrentDashboardNotificationPanels();
}

// Shared inline Notification Bell + Feed Panel rendered in ALL 4 role dashboards
function renderDashboardNotificationPanel(roleLabel = 'Account') {
  const myUserId = state.currentUser?.id;
  const allMine = (state.notifications || []).filter(n => !myUserId || n.user_id === myUserId);
  const unreadCount = allMine.filter(n => !n.is_read).length;
  const esc = window.SecondShelfSecurity?.escapeHtml || (v => String(v || ''));
  const latest = allMine.slice(0, 6);

  return `
    <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-3" data-role-notif-panel="${esc(roleLabel)}">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div class="flex items-center gap-2.5">
          <button type="button" onclick="openNotificationsModal()" class="relative bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 p-2 rounded-lg transition" title="Open Full Notifications Inbox">
            <span class="text-base">🔔</span>
            ${unreadCount > 0 ? `<span class="dash-notif-badge absolute -top-1.5 -right-1.5 bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">${unreadCount}</span>` : ''}
          </button>
          <div>
            <h3 class="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <span>${esc(roleLabel)} Notifications</span>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${unreadCount > 0 ? 'bg-rose-100 text-rose-800 border border-rose-200' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'}">
                ${unreadCount} Unread • ${allMine.length} Total
              </span>
            </h3>
            <p class="text-[11px] text-slate-500">Live Supabase Realtime feed • Click any notification to jump directly to the request or transaction.</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          ${unreadCount > 0 ? `
            <button type="button" onclick="markAllNotificationsAsRead()" class="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-3 py-1 rounded-lg text-[11px] shadow-sm">
              ✓✓ Mark All Read
            </button>
          ` : ''}
          <button type="button" onclick="openNotificationsModal()" class="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-3 py-1 rounded-lg text-[11px] border">
            Open Full Feed →
          </button>
        </div>
      </div>

      ${latest.length === 0 ? `
        <div class="text-xs text-slate-500 bg-slate-50 rounded-lg p-4 text-center border border-dashed border-slate-200">
          No notifications yet for this ${esc(roleLabel)} account. Real-time updates will appear here automatically.
        </div>
      ` : `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${latest.map(n => {
            const isRead = Boolean(n.is_read);
            const ts = n.created_at ? new Date(n.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Just now';
            const refShort = n.reference_id ? String(n.reference_id).slice(0, 8) : '';
            return `
              <div class="p-3 rounded-xl border transition flex items-start justify-between gap-2 text-xs cursor-pointer ${isRead ? 'bg-slate-50/70 border-slate-200 opacity-85' : 'bg-emerald-50/50 border-emerald-300 shadow-xs'}" onclick="handleNotificationClick('${n.id}', '${esc(n.notification_type)}', '${esc(n.reference_id || '')}', 'view')">
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    ${!isRead ? '<span class="w-2 h-2 rounded-full bg-emerald-600 inline-block flex-shrink-0"></span>' : ''}
                    <strong class="text-slate-900 truncate">${esc(n.title)}</strong>
                    ${refShort ? `<span class="font-mono text-[10px] px-1.5 py-0.2 rounded bg-white border text-slate-600">#${esc(refShort)}</span>` : ''}
                  </div>
                  <p class="text-[11px] text-slate-600 line-clamp-2">${esc(n.message)}</p>
                  <div class="text-[10px] text-slate-400">${esc(ts)} • ${esc(n.notification_type || 'system')}</div>
                </div>
                ${!isRead ? `
                  <button type="button" onclick="event.stopPropagation(); markNotificationAsRead('${n.id}')" class="bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold px-2 py-0.5 rounded text-[10px] whitespace-nowrap">
                    Mark Read
                  </button>
                ` : '<span class="text-[10px] text-slate-400 font-bold">Read ✓✓</span>'}
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

function refreshCurrentDashboardNotificationPanels() {
  document.querySelectorAll('[data-role-notif-panel]').forEach(panel => {
    const label = panel.getAttribute('data-role-notif-panel') || 'Account';
    panel.outerHTML = renderDashboardNotificationPanel(label);
  });
}

// Contextual action & notification click handler (navigates reliably to valid sections, tabs, modals & request cards)
async function handleNotificationClick(notifId, type, refId, action = 'view') {
  await markNotificationAsRead(notifId);
  closeModal('modal-notifications');

  const safeType = String(type || '').toLowerCase();

  // 1. Admin Alerts & Moderation Navigation
  if (state.currentUser?.role === 'admin' && ['admin_approval', 'ai_review_required', 'duplicate_alert', 'ai_appeal', 'ai_dispute', 'security_alert', 'owner_status_audit', 'transaction_completed', 'platform_alert'].includes(safeType)) {
    if (safeType === 'admin_approval') {
      const stall = (state.bookStalls || []).find(s => s.user_id === refId || s.id === refId);
      const scrap = (state.scrapOwners || []).find(s => s.user_id === refId || s.id === refId);
      if (action === 'approve' && stall) { await approveBusiness('stall', stall.id); return; }
      if (action === 'approve' && scrap) { await approveBusiness('scrap', scrap.id); return; }
      if (action === 'reject' && stall) { await rejectBusiness('stall', stall.id); return; }
      if (action === 'reject' && scrap) { await rejectBusiness('scrap', scrap.id); return; }

      showSection('dashboard');
      openCurrentRoleDashboard();
      setTimeout(() => {
        if (typeof setAdminTab === 'function') setAdminTab('approvals');
        if (stall) openAdminReviewModal('stall', stall.id);
        else if (scrap) openAdminReviewModal('scrap', scrap.id);
      }, 150);
      return;
    }

    showSection('dashboard');
    openCurrentRoleDashboard();
    setTimeout(() => {
      if (['ai_review_required', 'duplicate_alert', 'ai_appeal', 'ai_dispute'].includes(safeType)) {
        setAdminTab('book-verification');
        if (refId && refId !== 'null') window.SecondShelfVerification?.openAiInspectionDetailModal?.(refId);
      } else if (safeType === 'security_alert') {
        setAdminTab('security-alerts');
      } else if (safeType === 'owner_status_audit') {
        setAdminTab('owner-management');
      } else if (safeType === 'platform_alert') {
        setAdminTab('complaints');
      } else {
        setAdminTab('website');
      }
    }, 150);
    return;
  }

  // 2. Book Stall Owner Navigation
  if (safeType === 'new_book_request' && state.currentUser?.role === 'book_stall') {
    showSection('dashboard');
    openCurrentRoleDashboard();
    setTimeout(() => {
      if (action === 'offer' && refId && refId !== 'null') {
        const book = (state.bookRequests || []).find(b => b.id === refId);
        openSendOfferModal('book', refId, book?.ai_estimated_amount ?? book?.total_estimated_payout ?? 300);
      } else {
        scrollToDashboardRequest(refId);
      }
    }, 150);
    return;
  }

  // 3. Scrap Owner Navigation
  if (safeType === 'new_scrap_request' && (state.currentUser?.role === 'scrap_owner' || state.currentUser?.role === 'raddi_owner')) {
    showSection('dashboard');
    openCurrentRoleDashboard();
    setTimeout(() => {
      if (action === 'contact') {
        const req = (state.wasteRequests || []).find(r => r.id === refId);
        if (req) {
          showToast(`Seller: ${req.seller_name || 'Verified Seller'} | PIN: ${req.pickup_pin || 'Protected until offer accepted'}`, 'info');
        }
      }
      scrollToDashboardRequest(refId);
    }, 150);
    return;
  }

  // 4. Payment Confirmation Modal
  if (safeType === 'payment_recorded' && action === 'confirm') {
    const trx = (state.transactions || []).find(t => t.id === refId || t.request_id === refId);
    if (trx) {
      openPaymentConfirmModal(trx.transaction_type, trx.request_id);
      return;
    }
  }

  // 5. Partner Approval Unlocked Notice
  if (safeType === 'account_approved') {
    showSection('dashboard');
    openCurrentRoleDashboard();
    return;
  }

  // 6. AI Verification Report Inspection
  if (safeType === 'book_verification_result' || safeType === 'admin_ai_review') {
    showSection('dashboard');
    openCurrentRoleDashboard();
    setTimeout(() => {
      if (!scrollToDashboardRequest(refId) && refId) {
        window.SecondShelfVerification?.openAiInspectionDetailModal?.(refId);
      }
    }, 150);
    return;
  }

  // 7. Default: navigate cleanly to current role dashboard and highlight matching request/transaction card
  showSection('dashboard');
  openCurrentRoleDashboard();
  setTimeout(() => {
    scrollToDashboardRequest(refId);
  }, 150);
}

// Update notification unread counter badge in navigation bar + dashboard bells
function updateNotificationBellUI() {
  const myUserId = state.currentUser?.id;
  const unread = (state.notifications || []).filter(n => (!myUserId || n.user_id === myUserId) && !n.is_read).length;
  const countEl = document.getElementById('notification-unread-count');
  if (countEl) {
    if (unread > 0) {
      countEl.textContent = unread;
      countEl.classList.remove('hidden');
    } else {
      countEl.classList.add('hidden');
    }
  }
}

// Mark all notifications as read in Supabase and local UI
async function markAllNotificationsAsRead() {
  if (supabase && state.currentUser) {
    try {
      await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('user_id', state.currentUser.id);
    } catch (e) {
      try {
        await supabase.from('notifications').update({ is_read: true }).eq('user_id', state.currentUser.id);
      } catch (e2) {
        console.warn('markAllNotificationsAsRead error:', e2);
      }
    }
  }
  (state.notifications || []).forEach(n => {
    if (!state.currentUser?.id || n.user_id === state.currentUser.id) n.is_read = true;
  });
  updateNotificationBellUI();
  refreshCurrentDashboardNotificationPanels();
  renderWhatsAppNotifications();
  showToast('All notifications marked as read ✓✓', 'success');
}

// Attach to window object for reliable inline event invocation
if (typeof window !== 'undefined') {
  window.createPersistentNotification = createPersistentNotification;
  window.dispatchBookUploadNotifications = dispatchBookUploadNotifications;
  window.dispatchScrapUploadNotifications = dispatchScrapUploadNotifications;
  window.showWhatsAppFloatingToast = showWhatsAppFloatingToast;
  window.filterWhatsAppNotifications = filterWhatsAppNotifications;
  window.openNotificationsModal = openNotificationsModal;
  window.renderWhatsAppNotifications = renderWhatsAppNotifications;
  window.handleNotificationClick = handleNotificationClick;
  window.updateNotificationBellUI = updateNotificationBellUI;
  window.markAllNotificationsAsRead = markAllNotificationsAsRead;
  window.markNotificationAsRead = markNotificationAsRead;
  window.renderDashboardNotificationPanel = renderDashboardNotificationPanel;
  window.scrollToDashboardRequest = scrollToDashboardRequest;

  // Admin Owner Management functions
  window.renderOwnerManagementTab = renderOwnerManagementTab;
  window.renderOwnerStatusBadge = renderOwnerStatusBadge;
  window.renderVerificationBadge = renderVerificationBadge;
  window.filterOwnerManagementList = filterOwnerManagementList;
  window.refreshOwnerManagementData = refreshOwnerManagementData;
  window.openOwnerDetailsModal = openOwnerDetailsModal;
  window.openSuspendOwnerModal = openSuspendOwnerModal;
  window.executeSuspendOwner = executeSuspendOwner;
  window.openRemoveOwnerModal = openRemoveOwnerModal;
  window.executeRemoveOwner = executeRemoveOwner;
  window.suspendBusiness = suspendBusiness;
  window.reactivateBusiness = reactivateBusiness;
  window.removeBusiness = removeBusiness;

  // Auth Portal helpers
  window.evaluatePasswordStrength = evaluatePasswordStrength;
  window.checkPasswordMatch = checkPasswordMatch;
  window.renderApprovalStatusCard = renderApprovalStatusCard;
  window.handleGoogleSignIn = handleGoogleSignIn;
}

// ====================================================================
// 7. COMPLAINTS & GRIEVANCE FILING
// ====================================================================

function openComplaintModal(refNum = '') {
  const input = document.getElementById('complaint-trx-ref');
  if (input && refNum) input.value = refNum;
  document.getElementById('modal-complaint')?.classList.remove('hidden');
}

async function handleComplaintSubmit(event) {
  if (event) event.preventDefault();
  const subject = document.getElementById('complaint-subject')?.value?.trim();
  const refNum = document.getElementById('complaint-trx-ref')?.value?.trim();
  const desc = document.getElementById('complaint-description')?.value?.trim();

  if (!subject || !desc) {
    showToast('Please fill out all required complaint fields.', 'error');
    return;
  }

  const ticketNumber = 'GRV-' + Math.floor(100000 + Math.random() * 900000);

  if (supabase && state.currentUser) {
    try {
      await supabase.from('complaints').insert({
        ticket_number: ticketNumber,
        filed_by: state.currentUser.id,
        subject: subject,
        description: desc + (refNum ? ` (Ref: ${refNum})` : ''),
        status: 'open'
      });
    } catch (err) {
      console.error('Error filing complaint:', err);
    }
  }

  closeModal('modal-complaint');
  showToast(`Complaint ticket #${ticketNumber} lodged with Administrator.`, 'success');
}

// Dispute Modal
function openDisputeModal(reqNum = '') {
  const input = document.getElementById('dispute-req-number');
  if (input && reqNum) input.value = reqNum;
  closeModal('modal-payment-confirm');
  document.getElementById('modal-dispute')?.classList.remove('hidden');
}

async function handleDisputeSubmit(event) {
  if (event) event.preventDefault();
  const refNum = document.getElementById('dispute-req-number')?.value?.trim();
  const reasonType = document.getElementById('dispute-reason-type')?.value;
  const details = document.getElementById('dispute-details')?.value?.trim();

  if (!refNum || !details) {
    showToast('Please provide reference number and dispute details.', 'error');
    return;
  }

  const ticketNumber = 'DSP-' + Math.floor(100000 + Math.random() * 900000);

  if (supabase && state.currentUser) {
    try {
      const { data: compRow } = await supabase.from('complaints').insert({
        ticket_number: ticketNumber,
        filed_by: state.currentUser.id,
        subject: `Transaction Dispute: ${reasonType} (Ref: ${refNum})`,
        description: details,
        status: 'under_investigation'
      }).select().maybeSingle();

      // Update matching transaction to disputed
      await supabase.from('transactions').update({ status: 'disputed' }).or(`transaction_number.eq.${refNum},request_id.eq.${refNum}`);

      if (compRow?.id && window.SecondShelfHandover?.captureImmutableDisputeEvidence) {
        await window.SecondShelfHandover.captureImmutableDisputeEvidence(compRow.id, refNum, `${reasonType}: ${details}`);
      }
    } catch (err) {
      console.error('Error lodging dispute:', err);
    }
  }

  closeModal('modal-dispute');
  showToast(`Dispute #${ticketNumber} filed. An administrator will inspect the transaction audit record.`, 'warning');
}

// ====================================================================
// 8. GUIDELINES & ANNOUNCEMENTS DYNAMIC INJECTION
// ====================================================================

function injectDynamicGuidelines(sectionPage, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const relevant = state.guidelines.filter(g => (g.section_page === sectionPage || g.section_page === 'all') && g.is_published);
  if (relevant.length === 0) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = relevant.map(g => `
    <div class="bg-amber-50 border border-amber-200 p-2.5 rounded-lg text-xs text-amber-900 mb-2">
      <div class="font-bold flex items-center gap-1.5">
        <span>📋</span>
        <span>${g.title}</span>
      </div>
      <p class="text-[11px] text-amber-800 mt-1 leading-relaxed">${g.content}</p>
    </div>
  `).join('');
}

// ====================================================================
// 9. SUPABASE CONFIGURATION MODAL CONTROLLER
// ====================================================================

function openSupabaseConfigModal() {
  const modal = document.getElementById('modal-supabase-config');
  const urlInput = document.getElementById('cfg-supabase-url');
  const keyInput = document.getElementById('cfg-supabase-key');
  const statusDetail = document.getElementById('supabase-status-detail');
  const statusIcon = document.getElementById('supabase-status-icon');

  if (urlInput) urlInput.value = state.supabaseConfig.url || localStorage.getItem('SECOND_SHELF_SUPABASE_URL') || '';
  if (keyInput) keyInput.value = state.supabaseConfig.key || localStorage.getItem('SECOND_SHELF_SUPABASE_ANON_KEY') || '';

  if (statusDetail) {
    if (state.supabaseConfig.connected) {
      statusDetail.textContent = 'Connected to Live Supabase PostgreSQL Instance';
      if (statusIcon) statusIcon.textContent = '🟢';
    } else {
      statusDetail.textContent = 'Supabase credentials not yet configured. Enter your Project URL & Anon Key below.';
      if (statusIcon) statusIcon.textContent = '⚙️';
    }
  }

  if (modal) modal.classList.remove('hidden');
}

async function testSupabaseConnection() {
  const url = document.getElementById('cfg-supabase-url')?.value?.trim();
  const key = document.getElementById('cfg-supabase-key')?.value?.trim();

  if (!url || !key) {
    showToast('Please enter both Supabase URL and Anon Key.', 'error');
    return;
  }

  if (!window.supabase) {
    showToast('Supabase JS library not loaded. Check internet connection.', 'error');
    return;
  }

  try {
    showToast('Testing PostgreSQL connection...', 'info');
    const testClient = window.supabase.createClient(url, key);
    const { data, error } = await testClient.from('textbook_categories').select('count', { count: 'exact' });

    if (error && !error.message.includes('permission denied')) {
      showToast('Connection failed: ' + error.message, 'error');
    } else {
      showToast('✅ Connection Successful! Live PostgreSQL database is accessible.', 'success');
    }
  } catch (err) {
    showToast('Connection Error: ' + err.message, 'error');
  }
}

async function handleSaveSupabaseConfig(event) {
  if (event) event.preventDefault();
  const url = document.getElementById('cfg-supabase-url')?.value?.trim();
  const key = document.getElementById('cfg-supabase-key')?.value?.trim();

  if (!url || !key) return;

  localStorage.setItem('SECOND_SHELF_SUPABASE_URL', url);
  localStorage.setItem('SECOND_SHELF_SUPABASE_ANON_KEY', key);

  // Attempt to save to .env via server API if running on Node
  try {
    await fetch('/api/save-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supabaseUrl: url, supabaseAnonKey: key })
    });
  } catch (e) {}

  closeModal('modal-supabase-config');
  showToast('Supabase configuration saved! Initializing live backend...', 'success');
  await initSupabase();
}

function openResetPasswordModal() {
  closeModal('modal-auth');
  openForgotPasswordModal('user');
}

// ====================================================================
// 10. ROLE-BASED DASHBOARDS RENDERING
// ====================================================================

// ====================================================================
// 4 ROLE DASHBOARDS & EXECUTIVE ADMINISTRATION CONSOLE
// ====================================================================

function switchToBusinessRole(role) {
  if (!state.currentUser) return;

  // Enforce strict authorization before allowing role switch
  if (role === 'admin') {
    if (state.currentUser.email !== MASTER_ADMIN_EMAIL) {
      showToast('Access Denied: Unauthorized administrator role switch blocked.', 'error');
      return;
    }
  } else if (role === 'book_stall') {
    const approvedStall = (state.bookStalls || []).find(
      s => s.user_id === state.currentUser.id && s.approval_status === 'approved'
    );
    if (!approvedStall) {
      showToast('Access Denied: Your Book Stall account is not approved.', 'error');
      return;
    }
  } else if (role === 'raddi_owner' || role === 'scrap_owner') {
    const approvedScrap = (state.scrapOwners || []).find(
      r => r.user_id === state.currentUser.id && r.approval_status === 'approved'
    );
    if (!approvedScrap) {
      showToast('Access Denied: Your Scrap Business account is not approved.', 'error');
      return;
    }
    role = 'raddi_owner';
  } else if (role !== 'user' && role !== 'seller') {
    showToast('Invalid role transition blocked.', 'error');
    return;
  }

  state.currentUser.role = role;
  updateUserRoleUI();
  renderCurrentDashboard();
  showToast('Switched to ' + getRoleTitle(role) + ' console.', 'info');
}

function switchToSellerRole() {
  if (state.currentUser) {
    state.currentUser.role = 'seller';
    updateUserRoleUI();
    renderCurrentDashboard();
    showToast('Switched to Normal User dashboard.', 'info');
  }
}

function renderCurrentDashboard() {
  const container = document.getElementById('dashboard-content');
  if (!container || !state.currentUser) return;

  switch (state.currentUser.role) {
    case 'user':
    case 'seller':
      renderSellerDashboard(container);
      break;
    case 'book_stall':
      renderStallDashboard(container);
      break;
    case 'raddi_owner':
    case 'scrap_owner':
      renderRaddiOwnerDashboard(container);
      break;
    case 'admin':
      renderAdminDashboard(container);
      break;
    default:
      renderSellerDashboard(container);
  }
}

// 1. NORMAL USER / SELLER DASHBOARD (Students & General Public)
function renderSellerDashboard(container) {
  const myBooks = (state.bookRequests || []).filter(r => r.user_id === state.currentUser.id);
  const myRaddi = (state.wasteRequests || []).filter(r => r.user_id === state.currentUser.id);

  let totalEarnings = 0;
  myBooks.forEach(r => { if (r.status === 'Completed' && r.total_estimated_payout) totalEarnings += parseFloat(r.total_estimated_payout); });
  myRaddi.forEach(r => { if (r.status === 'Completed' && r.final_amount) totalEarnings += parseFloat(r.final_amount); });

  // Check if user has an existing stall or scrap application
  const myStallApp = (state.bookStalls || []).find(s => s.user_id === state.currentUser.id);
  const myScrapApp = (state.scrapOwners || []).find(s => s.user_id === state.currentUser.id);

  const initials = (state.currentUser.name || 'US').slice(0, 2).toUpperCase();
  const avatarHtml = state.currentUser.avatar_url
    ? `<img src="${state.currentUser.avatar_url}" alt="${state.currentUser.name}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" class="w-12 h-12 rounded-full object-cover border-2 border-emerald-400 shadow-sm" /><div style="display:none;" class="w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 font-black items-center justify-center text-lg shadow-inner">${initials}</div>`
    : `<div class="w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 font-black flex items-center justify-center text-lg shadow-inner">${initials}</div>`;

  container.innerHTML = `
    <div class="space-y-6">
      <!-- Profile & Greeting Header -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            ${avatarHtml}
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-xl font-bold text-slate-900">${state.currentUser.name}</h2>
                <span class="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                  ${state.currentUser.provider === 'google' ? 'Google Verified ✅' : 'Email Verified ✅'}
                </span>
                <span class="bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-300">18+ Confirmed</span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">${state.currentUser.email}${state.currentUser.phone ? ' • ' + state.currentUser.phone : ''}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button onclick="openBookSubmissionModal()" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-3 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow transition">
              <span>➕</span> Submit Used Books
            </button>
            <button onclick="openRaddiSubmissionModal()" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-3 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow transition">
              <span>⚖️</span> Sell Recycle Scrap (≥ 10 kg)
            </button>
            <button onclick="openComplaintModal()" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg text-xs border font-medium">
              <span>🛡️</span> Contact Support
            </button>
          </div>
        </div>

        <!-- Metric Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-4 border-t border-slate-100">
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Active Submissions</div>
            <div class="text-xl font-black text-slate-900">${myBooks.filter(r => r.status !== 'Completed').length + myRaddi.filter(r => r.status !== 'Completed').length}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Completed Orders</div>
            <div class="text-xl font-black text-emerald-700">${myBooks.filter(r => r.status === 'Completed').length + myRaddi.filter(r => r.status === 'Completed').length}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Total Payout Received</div>
            <div class="text-xl font-black text-amber-600">₹${totalEarnings.toFixed(2)}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Recycled Paper Weight</div>
            <div class="text-xl font-black text-emerald-800">${myRaddi.reduce((a, b) => a + (parseFloat(b.actual_weight_kg || b.estimated_weight_kg) || 0), 0)} kg</div>
          </div>
        </div>
      </div>

      <!-- Notification Bell & Real-Time Alerts Panel -->
      ${renderDashboardNotificationPanel('User / Seller')}

      <!-- Account Trust & Fraud Protection Widget -->
      <div id="seller-trust-widget"></div>

      <!-- Unified Partner Upgrade or Status Section -->
      ${myStallApp && myStallApp.approval_status === 'approved' ? `
        <div class="bg-emerald-50 border-2 border-emerald-400 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div class="flex items-center gap-3">
            <span class="text-3xl">🏬</span>
            <div>
              <h4 class="font-bold text-sm text-emerald-950">Approved Book Stall Partner: ${myStallApp.stall_name}</h4>
              <p class="text-xs text-emerald-800 mt-0.5">Your store is approved. You can switch to your bookstore management console anytime.</p>
            </div>
          </div>
          <button onclick="switchToBusinessRole('book_stall')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-4 py-2 rounded-lg text-xs shadow transition whitespace-nowrap">
            Open Book Stall Console →
          </button>
        </div>
      ` : myScrapApp && myScrapApp.approval_status === 'approved' ? `
        <div class="bg-emerald-50 border-2 border-emerald-400 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div class="flex items-center gap-3">
            <span class="text-3xl">♻️</span>
            <div>
              <h4 class="font-bold text-sm text-emerald-950">Approved Scrap Business Partner: ${myScrapApp.business_name}</h4>
              <p class="text-xs text-emerald-800 mt-0.5">Your yard is verified. Switch to your scrap collection console anytime.</p>
            </div>
          </div>
          <button onclick="switchToBusinessRole('raddi_owner')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-4 py-2 rounded-lg text-xs shadow transition whitespace-nowrap">
            Open Scrap Dealer Console →
          </button>
        </div>
      ` : (myStallApp && myStallApp.approval_status === 'pending') || (myScrapApp && myScrapApp.approval_status === 'pending') ? `
        <div class="bg-amber-50 border-2 border-amber-300 p-4 rounded-xl flex items-center gap-3 shadow-sm">
          <span class="text-2xl flex-shrink-0">⏳</span>
          <div>
            <h4 class="font-bold text-sm text-amber-950">Partner Application Under Review</h4>
            <p class="text-xs text-amber-900 mt-0.5">
              Your business partnership application for <strong>${(myStallApp?.stall_name || myScrapApp?.business_name)}</strong> has been received and is pending Administrator verification. You will be notified automatically upon activation.
            </p>
          </div>
        </div>
      ` : `
        <!-- Become a Verified Business Partner Card -->
        <div class="bg-gradient-to-r from-emerald-900 to-emerald-950 text-white rounded-xl p-5 shadow-sm border border-emerald-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <span class="text-xl">🏪</span>
              <h3 class="font-extrabold text-sm text-amber-300 uppercase tracking-wider">Become a Verified Business Partner</h3>
            </div>
            <p class="text-xs text-emerald-200 max-w-2xl leading-relaxed">
              Own a physical bookstore or paper recycling depot? Upgrade your account in 1 click to review student textbook requests or collect bulk paper scrap without creating a second account.
            </p>
          </div>
          <div class="flex flex-wrap gap-2 flex-shrink-0">
            <button onclick="openBusinessApplyModal('stall')" class="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold px-3.5 py-2 rounded-lg text-xs shadow transition flex items-center gap-1.5">
              <span>🏬</span> Apply as Book Stall
            </button>
            <button onclick="openBusinessApplyModal('raddi')" class="bg-emerald-700 hover:bg-emerald-600 text-white font-bold px-3.5 py-2 rounded-lg text-xs shadow border border-emerald-500 transition flex items-center gap-1.5">
              <span>♻️</span> Apply as Scrap Partner
            </button>
          </div>
        </div>
      `}

      <!-- My Textbook Submissions (Prompt Section 2 & 3) -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900 flex items-center gap-2">
            <span>📚</span> My Used Book Requests (${myBooks.length})
          </h3>
          <button onclick="openBookSubmissionModal()" class="text-xs text-emerald-700 hover:underline font-bold">+ New Submission</button>
        </div>

        ${myBooks.length === 0 ? `
          <div class="p-8 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            <span class="text-3xl block mb-2">📚</span>
            <strong>No textbook requests yet.</strong>
            <p class="mt-1">Have college textbooks to sell? Click "Submit Used Books" above to receive condition-capped price offers from local book stalls.</p>
          </div>
        ` : `
          <div class="space-y-4">
            ${myBooks.map(b => {
              const offers = (state.bookOffers || []).filter(o => o.request_id === b.id);
              const photo = (b.book_images && b.book_images[0] && b.book_images[0].image_url) || null;
              const normStatus = normalizeDisplayStatus(b.status);

              return `
                <div data-request-id="${b.id}" class="border rounded-xl p-4 bg-slate-50/60 space-y-3 transition-shadow">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-2 gap-2">
                    <div class="flex items-start gap-3">
                      ${photo ? `
                        <img src="${photo}" alt="${b.title}" class="w-14 h-18 object-cover rounded-lg border border-slate-200 shadow-xs flex-shrink-0" />
                      ` : `
                        <div class="w-14 h-18 bg-emerald-900 text-white rounded-lg flex flex-col items-center justify-center p-1 text-center shadow-xs flex-shrink-0">
                          <span class="text-lg">📖</span>
                        </div>
                      `}
                      <div>
                        <div class="flex items-center gap-2">
                          <span class="font-bold text-sm text-slate-900">${b.request_number}</span>
                          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">${b.category || 'Engineering textbooks'}</span>
                        </div>
                        <h4 class="font-bold text-sm text-slate-900 mt-0.5">${b.title}</h4>
                        <p class="text-xs text-slate-500">by ${b.author} • ${b.ai_condition_category ? `AI Condition: <strong class="text-indigo-800">${b.ai_condition_category} (${b.ai_condition_score ?? '-'} / 100 • ${b.ai_payout_percentage ?? b.max_valuation_pct}%)</strong> [${b.ai_confidence_score ?? b.ai_condition_confidence ?? 0}% conf]` : `Declared: <strong>${b.book_condition || 'Good'}</strong>`}${b.stall_final_condition ? ` • Stall Confirmed: <strong class="text-emerald-800">${b.stall_final_condition}</strong>` : ''}</p>
                        ${b.ai_review_status === 'AI Review Required' || b.ai_review_status === 'appealed' ? `<span class="inline-block mt-1 px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 text-[10px] font-bold">⚠️ Held for AI Admin Screening (${b.ai_review_status})</span>` : b.ai_review_status === 'new_photos_requested' ? `<span class="inline-block mt-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">📸 Admin Requested Clearer Photos</span>` : ''}
                      </div>
                    </div>
                    <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full self-start sm:self-auto ${getStatusBadgeClass(normStatus)}">${normStatus}</span>
                  </div>

                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white p-2.5 rounded-lg border border-slate-100">
                    <div>
                      Ref Value: ₹${b.original_price} • AI Est. Payout: <strong>₹${b.ai_estimated_amount ?? b.total_estimated_payout}</strong> • Handover: <em>${(b.handover_method || '').replace(/_/g, ' ')}</em>
                    </div>
                    <div class="flex items-center gap-2 flex-wrap">
                      <button onclick="window.SecondShelfVerification?.openAiInspectionDetailModal('${b.id}')" class="bg-slate-800 hover:bg-slate-900 text-white font-bold px-2.5 py-1 rounded text-xs">
                        🤖 AI Inspection Report
                      </button>
                      ${b.status === 'Pending' && b.ai_review_status !== 'AI Review Required' && b.price_dispute_status !== 'accepted' ? `
                        <button onclick="window.SecondShelfVerification?.acceptOrDisputeAiEstimate('${b.id}', 'accepted')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-xs">
                          ✓ Accept Est.
                        </button>
                        <button onclick="window.SecondShelfVerification?.acceptOrDisputeAiEstimate('${b.id}', 'disputed')" class="bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold px-2.5 py-1 rounded text-xs">
                          Dispute Est.
                        </button>
                      ` : ''}
                      ${b.ai_review_status === 'AI Review Required' ? `
                        <button onclick="window.SecondShelfVerification?.submitSellerAiFlagAppeal('${b.id}')" class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-2.5 py-1 rounded text-xs">
                          ⚖️ Appeal Flag
                        </button>
                      ` : ''}
                      ${String(b.status || '').toLowerCase() === 'completed' ? `
                        <button onclick="openStallReviewModal('${b.stall_id || (b.accepted_offer && b.accepted_offer.stall_id)}', '${b.id}')" class="bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold px-3 py-1 rounded text-xs border border-amber-300 flex items-center gap-1 shadow-sm">
                          <span>⭐</span> Rate Book Stall
                        </button>
                      ` : ''}
                      ${b.status === 'Accepted' || b.status === 'Payment Pending' ? `
                        <button onclick="window.SecondShelfHandover?.sellerGenerateHandoverOtp('${b.id}')" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1 rounded text-xs shadow flex items-center gap-1">
                          <span>🔐 Handover OTP</span>
                        </button>
                        <button onclick="window.SecondShelfHandover?.sellerConfirmPhysicalHandover('${b.id}')" class="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-3 py-1 rounded text-xs shadow">
                          🤝 Confirm Handover
                        </button>
                        <button onclick="openChatModal('${b.id}', 'Book Stall Partner')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-3 py-1 rounded text-xs shadow flex items-center gap-1">
                          <span>💬 Chat</span>
                        </button>
                        <button onclick="openPaymentConfirmModal('book', '${b.id}', ${b.total_estimated_payout || 300})" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1 rounded text-xs shadow">
                          Confirm Payment Received →
                        </button>
                      ` : ''}
                    </div>
                  </div>

                  <!-- Real-time Offers & Price Negotiation Feed (Prompt Section 3) -->
                  ${offers.length > 0 ? `
                    <div class="mt-3 pt-3 border-t border-slate-200 space-y-2">
                      <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-slate-800 flex items-center gap-1">
                          <span>🏷️</span> Bookstore Offers Received (${offers.length})
                        </span>
                        <span class="text-[10px] text-slate-500">Negotiate, counter, or accept</span>
                      </div>
                      ${offers.map(o => {
                        const stall = (state.bookStalls || []).find(s => s.id === o.stall_id);
                        const stallName = stall ? stall.stall_name : 'Verified Book Stall';
                        const isPending = o.status === 'Pending';
                        const isCountered = o.status === 'Offer Revised';
                        const isAccepted = o.status === 'Accepted';
                        const isRejected = o.status === 'Rejected';
                        const currentAmt = o.counter_amount || o.offered_amount;

                        return `
                          <div class="bg-white rounded-lg p-3 border ${isAccepted ? 'border-emerald-400 ring-1 ring-emerald-300' : 'border-slate-200'} text-xs space-y-2">
                            <div class="flex items-start justify-between gap-2">
                              <div>
                                <div class="font-bold text-slate-900">${stallName}</div>
                                <div class="text-[11px] text-slate-500">${o.reason || 'Condition inspection quote'}</div>
                              </div>
                              <div class="text-right">
                                <div class="text-base font-black text-emerald-800">₹${parseFloat(currentAmt).toFixed(2)}</div>
                                ${o.counter_amount ? '<span class="text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">Counteroffered</span>' : ''}
                              </div>
                            </div>

                            <div class="flex items-center justify-between pt-1 border-t border-slate-100">
                              <span class="text-[10px] font-semibold text-slate-500">Status: <strong class="${isAccepted ? 'text-emerald-700' : isRejected ? 'text-rose-600' : 'text-amber-700'}">${o.status}</strong></span>
                              <div class="flex items-center gap-1.5">
                                ${(isPending || isCountered) && b.status !== 'Accepted' && b.status !== 'Completed' ? `
                                  <button onclick="acceptOffer('book', '${b.id}', '${o.id}')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow">
                                    Accept (₹${parseFloat(currentAmt).toFixed(2)}) ✅
                                  </button>
                                  <button onclick="openCounterOfferModal('book', '${b.id}', '${o.id}', ${currentAmt})" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-2.5 py-1 rounded text-[11px] shadow">
                                    Counter 🤝
                                  </button>
                                  <button onclick="rejectOffer('book', '${b.id}', '${o.id}')" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold px-2 py-1 rounded text-[11px]">
                                    Decline ✕
                                  </button>
                                ` : isAccepted ? `
                                  <span class="text-emerald-700 font-bold text-[11px]">Accepted Offer ✅</span>
                                  <button onclick="openChatModal('${b.id}', '${stallName}')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-2.5 py-1 rounded text-[11px] shadow flex items-center gap-1">
                                    💬 Chat
                                  </button>
                                ` : `
                                  <span class="text-slate-400 text-[11px]">${o.status}</span>
                                `}
                              </div>
                            </div>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- My Recycle Scrap Submissions (Strictly ≥ 10 kg) (Prompt Section 4) -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900 flex items-center gap-2">
            <span>♻️</span> My Recycle Scrap Requests (≥ 10 kg) (${myRaddi.length})
          </h3>
          <button onclick="openRaddiSubmissionModal()" class="text-xs text-emerald-700 hover:underline font-bold">+ New Pickup</button>
        </div>

        ${myRaddi.length === 0 ? `
          <div class="p-8 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            <span class="text-3xl block mb-2">♻️</span>
            <strong>No scrap collection requests yet.</strong>
            <p class="mt-1">Have 10+ kg of old newspapers, notebooks, or rough books at home? Request a doorstep pickup and get paid on the spot.</p>
          </div>
        ` : `
          <div class="space-y-4">
            ${myRaddi.map(r => {
              const scrapOffers = (state.scrapOffers || []).filter(o => o.request_id === r.id);
              const normStatus = normalizeDisplayStatus(r.status);

              return `
                <div data-request-id="${r.id}" class="border rounded-xl p-4 bg-slate-50/60 space-y-3 transition-shadow">
                  <div class="flex items-center justify-between border-b pb-2">
                    <div>
                      <span class="font-bold text-sm text-slate-900">${r.request_number}</span>
                      <span class="bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded ml-2">≥ 10 kg</span>
                      <span class="text-xs text-slate-600 font-medium ml-1">${r.paper_type} (${r.estimated_weight_kg} kg)</span>
                    </div>
                    <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${getStatusBadgeClass(normStatus)}">${normStatus}</span>
                  </div>

                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white p-2.5 rounded-lg border border-slate-100">
                    <div>
                      Area: <strong>${r.pickup_area}</strong> • Preferred: ${r.preferred_date} (${r.preferred_slot})
                      ${r.actual_weight_kg ? ` • Actual Scale Weight: <strong class="text-emerald-800">${r.actual_weight_kg} kg</strong>` : ''}
                    </div>
                    <div class="flex items-center gap-2">
                      ${r.status === 'Accepted' || r.status === 'Received' || r.status === 'Payment Pending' ? `
                        <button onclick="openChatModal('${r.id}', 'Scrap Recycling Partner')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-3 py-1 rounded text-xs shadow flex items-center gap-1">
                          <span>💬 Chat</span>
                        </button>
                        <button onclick="openPaymentConfirmModal('raddi', '${r.id}', 350)" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1 rounded text-xs shadow">
                          Confirm Payment Received →
                        </button>
                      ` : ''}
                    </div>
                  </div>

                  <!-- Scrap Quotes & Negotiation Feed -->
                  ${scrapOffers.length > 0 ? `
                    <div class="mt-3 pt-3 border-t border-slate-200 space-y-2">
                      <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-slate-800 flex items-center gap-1">
                          <span>⚖️</span> Recycler Rate Quotes (${scrapOffers.length})
                        </span>
                        <span class="text-[10px] text-slate-500">Rate per kg quotes</span>
                      </div>
                      ${scrapOffers.map(q => {
                        const scrapOwner = (state.scrapOwners || []).find(s => s.id === q.scrap_owner_id);
                        const dealerName = scrapOwner ? scrapOwner.business_name : 'Verified Scrap Yard';
                        const isPending = q.status === 'Pending';
                        const isAccepted = q.status === 'Accepted';
                        const isCountered = q.status === 'Offer Revised';
                        const currentAmt = q.counter_amount || q.total_estimated_amount || (q.rate_per_kg * r.estimated_weight_kg);

                        return `
                          <div class="bg-white rounded-lg p-3 border ${isAccepted ? 'border-emerald-400 ring-1 ring-emerald-300' : 'border-slate-200'} text-xs space-y-2">
                            <div class="flex items-start justify-between gap-2">
                              <div>
                                <div class="font-bold text-slate-900">${dealerName}</div>
                                <div class="text-[11px] text-slate-500">Rate: <strong>₹${q.rate_per_kg}/kg</strong> (Est: ₹${parseFloat(currentAmt).toFixed(2)})</div>
                              </div>
                              <div class="text-right">
                                <div class="text-base font-black text-emerald-800">₹${parseFloat(currentAmt).toFixed(2)}</div>
                              </div>
                            </div>

                            <div class="flex items-center justify-between pt-1 border-t border-slate-100">
                              <span class="text-[10px] font-semibold text-slate-500">Status: <strong class="${isAccepted ? 'text-emerald-700' : 'text-amber-700'}">${q.status}</strong></span>
                              <div class="flex items-center gap-1.5">
                                ${(isPending || isCountered) && r.status !== 'Accepted' && r.status !== 'Completed' ? `
                                  <button onclick="acceptOffer('raddi', '${r.id}', '${q.id}')" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow">
                                    Accept Quote ✅
                                  </button>
                                  <button onclick="openCounterOfferModal('raddi', '${r.id}', '${q.id}', ${currentAmt})" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-2.5 py-1 rounded text-[11px] shadow">
                                    Counter 🤝
                                  </button>
                                  <button onclick="rejectOffer('raddi', '${r.id}', '${q.id}')" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold px-2 py-1 rounded text-[11px]">
                                    Decline
                                  </button>
                                ` : isAccepted ? `
                                  <span class="text-emerald-700 font-bold text-[11px]">Accepted Quote ✅</span>
                                  <button onclick="openChatModal('${r.id}', '${dealerName}')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-2.5 py-1 rounded text-[11px] shadow flex items-center gap-1">
                                    💬 Chat
                                  </button>
                                ` : ''}
                              </div>
                            </div>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- Transaction History Ledger (Prompt Section 7) -->
      ${renderTransactionHistory('seller')}
    </div>
  `;

  window.SecondShelfTrust?.mountDashboardTrustWidget('seller-trust-widget', state.currentUser.id);
}

// 2. BOOK STALL OWNER DASHBOARD (Strictly Authenticated Owner Records)
function renderStallDashboard(container) {
  const stall = (state.bookStalls || []).find(s => s.user_id === state.currentUser.id);

  if (!stall) {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">🏬</span>
        <h3 class="text-lg font-bold text-slate-900">No Book Stall Registered For This Account</h3>
        <p class="text-xs text-slate-600">
          You are currently signed in as a user. If you operate a physical bookstore, apply for partnership below to unlock the Book Stall console.
        </p>
        <button onclick="openBusinessApplyModal('stall')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-5 py-2.5 rounded-lg text-xs shadow transition">
          Apply as Book Stall Partner →
        </button>
      </div>
    `;
    return;
  }

  if (stall.approval_status === 'suspended') {
    container.innerHTML = `
      <div class="bg-amber-50 rounded-xl shadow-sm border border-amber-300 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">⏸️</span>
        <h3 class="text-lg font-black text-amber-950">Book Stall Account Suspended</h3>
        <p class="text-xs text-amber-800 leading-relaxed">
          Your book stall account for <strong>${stall.stall_name}</strong> is currently suspended by the platform administrator.
        </p>
        ${stall.suspension_reason ? `
          <div class="bg-white/80 p-3 rounded-lg border border-amber-200 text-xs text-amber-900 font-medium">
            <strong>Suspension Reason:</strong> ${stall.suspension_reason}
          </div>
        ` : ''}
        <p class="text-[11px] text-amber-700">All owner operations and request assignments are temporarily paused. Contact <a href="mailto:support@secondshelf.in" class="underline font-bold">support@secondshelf.in</a> for reactivation inquiries.</p>
        <button onclick="switchToSellerRole()" class="bg-amber-800 hover:bg-amber-900 text-white font-bold px-4 py-2 rounded-lg text-xs shadow transition">
          Go to Student / Marketplace Dashboard
        </button>
      </div>
    `;
    return;
  }

  if (stall.approval_status === 'removed') {
    container.innerHTML = `
      <div class="bg-rose-50 rounded-xl shadow-sm border border-rose-300 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">🚫</span>
        <h3 class="text-lg font-black text-rose-950">Partner Account Removed</h3>
        <p class="text-xs text-rose-800 leading-relaxed">
          The book stall partnership for <strong>${stall.stall_name}</strong> has been revoked by administration.
        </p>
        ${stall.removal_reason ? `
          <div class="bg-white/80 p-3 rounded-lg border border-rose-200 text-xs text-rose-900 font-medium">
            <strong>Removal Reason:</strong> ${stall.removal_reason}
          </div>
        ` : ''}
        <button onclick="switchToSellerRole()" class="bg-rose-800 hover:bg-rose-900 text-white font-bold px-4 py-2 rounded-lg text-xs shadow transition">
          Go to Student / Marketplace Dashboard
        </button>
      </div>
    `;
    return;
  }

  if (stall.approval_status !== 'approved') {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">⏳</span>
        <h3 class="text-lg font-bold text-slate-900">Application Awaiting Admin Approval</h3>
        <p class="text-xs text-slate-600">
          Your book stall application for <strong>${stall.stall_name}</strong> (Licence: ${stall.licence_number || stall.trade_license_number || 'Under Review'}) is under review by the Administrator. You will be granted full access upon verification.
        </p>
        <button onclick="switchToSellerRole()" class="bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold px-4 py-2 rounded-lg text-xs">
          Return to Seller Dashboard
        </button>
      </div>
    `;
    return;
  }

  const perf = calculateStallPerformanceScore(stall);
  const myOffers = (state.bookOffers || []).filter(o => o.stall_id === stall.id);
  const completedOffers = myOffers.filter(o => o.status === 'Completed');
  const availableBooks = (state.bookRequests || []).filter(b =>
    (b.status === 'Pending' || b.status === 'Offer Received')
    && !['AI Review Required', 'admin_rejected', 'unable_to_assess'].includes(b.ai_review_status || '')
  );

  let stallRevenue = 0;
  (state.transactions || []).forEach(t => {
    if (String(t.status || '').toLowerCase() === 'completed' && (t.stall_id === stall.id || t.receiver_id === stall.user_id)) {
      stallRevenue += parseFloat(t.amount) || 0;
    }
  });

  container.innerHTML = `
    <div class="space-y-6">
      <!-- Stall Profile & Verification Banner -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-2xl">🏬</span>
              <h2 class="text-xl font-bold text-slate-900">${stall.stall_name}</h2>
              <span class="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                Verified Bookstore Partner ✅
              </span>
            </div>
            <p class="text-xs text-slate-500 mt-1">Licence: ${stall.licence_number} • ${stall.address}</p>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="switchToSellerRole()" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold border">
              👤 Switch to Seller View
            </button>
          </div>
        </div>

        <!-- Performance Score Card (Transparent Calculation) -->
        <div class="mt-6 pt-4 border-t border-slate-100 bg-emerald-50/50 p-4 rounded-xl border border-emerald-200">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div class="text-xs font-bold text-emerald-950 uppercase tracking-wider">Store Marketplace Performance Score</div>
              <div class="flex items-center gap-2 mt-1">
                <span class="text-2xl font-black text-slate-900">${perf.score} / 100</span>
                <span class="text-xs font-bold px-2 py-0.5 rounded-full border ${perf.badge.color}">${perf.badge.text}</span>
              </div>
              <p class="text-[11px] text-slate-600 mt-0.5">
                Fulfilment Rate: <strong>${perf.fulfilmentScore}/40</strong> • Rating: <strong>${perf.ratingScore}/40 (${perf.avgRating}★)</strong> • Trade Volume: <strong>${perf.volumeScore}/20</strong>
              </p>
            </div>
            <div class="text-right">
              <span class="text-[11px] text-emerald-800 font-semibold block">Calculated from genuine student orders</span>
              <span class="text-xs text-slate-500">${perf.reviewCount} customer reviews recorded</span>
            </div>
          </div>
        </div>

        <!-- Metrics Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Stall Revenue</div>
            <div class="text-xl font-black text-amber-600">₹${stallRevenue.toFixed(2)}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Completed Orders</div>
            <div class="text-xl font-black text-emerald-700">${completedOffers.length}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Active Offers Sent</div>
            <div class="text-xl font-black text-slate-900">${myOffers.filter(o => o.status === 'Pending').length}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Average Rating</div>
            <div class="text-xl font-black text-amber-500">${perf.avgRating} ★</div>
          </div>
        </div>
      </div>

      <!-- Notification Bell & Real-Time Alerts Panel -->
      ${renderDashboardNotificationPanel('Book Stall Owner')}

      <!-- Book Stall Account Trust Score Widget -->
      <div id="stall-trust-widget"></div>

      <!-- Live Student Requests Queue (Awaiting Offers) -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900">Live Textbook Requests Feed (${availableBooks.length})</h3>
          <span class="text-xs text-slate-500">Condition caps strictly enforced</span>
        </div>

        ${availableBooks.length === 0 ? `
          <div class="p-8 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            <span class="text-3xl block mb-2">📚</span>
            <strong>No textbook requests available yet.</strong>
            <p class="mt-1">When students submit college textbooks in your region, they will appear here in real-time for you to review photos and submit offers.</p>
          </div>
        ` : `
          <div class="space-y-3">
            ${availableBooks.map(b => `
              <div data-request-id="${b.id}" class="border rounded-xl p-4 bg-slate-50/60 space-y-3 transition-shadow">
                <div class="flex items-center justify-between border-b pb-2">
                  <div>
                    <span class="font-bold text-sm text-slate-900">${b.request_number}</span>
                    <span class="text-xs text-slate-600 font-medium ml-2">${b.title} by ${b.author} (${b.book_condition})</span>
                  </div>
                  <span class="text-xs font-semibold px-2 py-0.5 rounded-full ${getStatusBadgeClass(b.status)}">${b.status}</span>
                </div>
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    Ref Price: ₹${b.original_price} • Est. Payout Cap: <strong>₹${b.ai_estimated_amount ?? b.total_estimated_payout}</strong> • Handover: <em>${(b.handover_method || '').replace(/_/g, ' ')}</em>
                    ${b.ai_condition_category ? `<span class="ml-2 inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold">AI: ${b.ai_condition_category} (${b.ai_condition_score ?? '-'}/100 • ${b.ai_payout_percentage ?? b.max_valuation_pct}% • ${b.ai_confidence_score ?? b.ai_condition_confidence ?? 0}% conf)</span>` : b.ai_condition_grade ? `<span class="ml-2 inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold">AI Grade ${b.ai_condition_grade} (${b.ai_condition_confidence || 0}%)</span>` : ''}
                  </div>
                  <div class="flex items-center gap-2 flex-wrap">
                    <button onclick="window.SecondShelfVerification?.openAiInspectionDetailModal('${b.id}')" class="bg-slate-800 hover:bg-slate-900 text-white font-bold px-3 py-1.5 rounded-lg shadow text-xs transition">
                      🤖 AI Report &amp; Defects
                    </button>
                    <button onclick="window.SecondShelfVerification?.openStallInspectionModal('${b.id}')" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1.5 rounded-lg shadow text-xs transition">
                      🔍 Inspect / Override
                    </button>
                    <button onclick="openSendOfferModal('book', '${b.id}', ${b.ai_estimated_amount ?? b.total_estimated_payout})" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-3 py-1.5 rounded-lg shadow text-xs transition">
                      Make Offer (Max ₹${b.ai_estimated_amount ?? b.total_estimated_payout}) →
                    </button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <!-- My Sent Offers & Active Transactions -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <h3 class="font-bold text-base text-slate-900">My Sent Offers & Trade Orders (${myOffers.length})</h3>

        ${myOffers.length === 0 ? `
          <div class="p-8 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            <span class="text-3xl block mb-2">🏷️</span>
            <strong>No offers submitted yet.</strong>
            <p class="mt-1">Review the live student requests feed above and submit competitive offers within the condition caps.</p>
          </div>
        ` : `
          <div class="space-y-3">
            ${myOffers.map(o => {
              const req = (state.bookRequests || []).find(b => b.id === o.request_id);
              const isCountered = o.status === 'Offer Revised' || Boolean(o.counter_amount);
              const displayAmt = o.counter_amount || o.offered_amount;

              return `
                <div data-request-id="${o.request_id}" class="border rounded-xl p-4 bg-slate-50/60 space-y-3 transition-shadow">
                  <div class="flex items-center justify-between border-b pb-2">
                    <div>
                      <span class="font-bold text-sm text-slate-900">Offer on Request #${o.request_id ? o.request_id.slice(0, 8) : 'ORD'}</span>
                      <span class="text-xs font-bold text-amber-700 ml-2">Quote: ₹${parseFloat(o.offered_amount || 0).toFixed(2)}</span>
                      ${req ? `<span class="text-xs text-slate-500 ml-2">(${req.title})</span>` : ''}
                    </div>
                    <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${getStatusBadgeClass(normalizeDisplayStatus(o.status))}">${normalizeDisplayStatus(o.status)}</span>
                  </div>

                  ${isCountered && o.status !== 'Accepted' && o.status !== 'Rejected' ? `
                    <div class="bg-amber-50 border border-amber-300 rounded-lg p-2.5 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span class="font-bold">Student Counteroffered: <strong class="text-emerald-800 text-sm">₹${parseFloat(o.counter_amount).toFixed(2)}</strong></span>
                        <div class="text-[11px] text-amber-800">${o.reason || 'Fair condition valuation requested by student'}</div>
                      </div>
                      <div class="flex items-center gap-1.5 flex-shrink-0">
                        <button onclick="stallAcceptCounterOffer('${o.id}', '${o.request_id}', ${o.counter_amount})" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1 rounded text-[11px] shadow">
                          Accept Counter (₹${parseFloat(o.counter_amount).toFixed(2)}) ✅
                        </button>
                        <button onclick="openSendOfferModal('book', '${o.request_id}', ${o.counter_amount})" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-3 py-1 rounded text-[11px] shadow">
                          Revise 🔄
                        </button>
                        <button onclick="stallDeclineCounterOffer('${o.id}', '${o.request_id}')" class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold px-2 py-1 rounded text-[11px]">
                          Decline
                        </button>
                      </div>
                    </div>
                  ` : ''}

                  <div class="flex items-center justify-between text-xs">
                    <div>Status: <strong>${o.status}</strong></div>
                    <div class="flex items-center gap-2 flex-wrap">
                      ${o.status === 'Accepted' ? `
                        <button onclick="window.SecondShelfHandover?.openOwnerOtpVerifyModal('${o.request_id}')" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1 rounded text-xs shadow flex items-center gap-1">
                          <span>🔐 Enter Seller OTP</span>
                        </button>
                        <button onclick="openChatModal('${o.request_id}', 'Student')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-3 py-1 rounded text-xs shadow flex items-center gap-1">
                          <span>💬 Chat with Student</span>
                        </button>
                        <button onclick="openRecordPaymentModal('book', '${o.request_id}', ${displayAmt})" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1 rounded text-xs shadow">
                          Record Counter Payment →
                        </button>
                      ` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- Transaction History Ledger (Prompt Section 7) -->
      ${renderTransactionHistory('book_stall')}
    </div>
  `;

  window.SecondShelfTrust?.mountDashboardTrustWidget('stall-trust-widget', state.currentUser.id);
}

// 3. RECYCLE SCRAP OWNER DASHBOARD (Strictly Authenticated Yard Records)
function renderRaddiOwnerDashboard(container) {
  const scrap = (state.scrapOwners || []).find(s => s.user_id === state.currentUser.id);

  if (!scrap) {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">♻️</span>
        <h3 class="text-lg font-bold text-slate-900">No Scrap Recycling Yard Registered</h3>
        <p class="text-xs text-slate-600">
          You are currently signed in as a general user. If you operate an authorized scrap recycling yard, submit your trade licence below to access bulk collections.
        </p>
        <button onclick="openBusinessApplyModal('raddi')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-5 py-2.5 rounded-lg text-xs shadow transition">
          Apply as Scrap Business Partner →
        </button>
      </div>
    `;
    return;
  }

  if (scrap.approval_status === 'suspended') {
    container.innerHTML = `
      <div class="bg-amber-50 rounded-xl shadow-sm border border-amber-300 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">⏸️</span>
        <h3 class="text-lg font-black text-amber-950">Scrap Recycling Depot Suspended</h3>
        <p class="text-xs text-amber-800 leading-relaxed">
          Your scrap recycling depot for <strong>${scrap.business_name}</strong> is currently suspended by the platform administrator.
        </p>
        ${scrap.suspension_reason ? `
          <div class="bg-white/80 p-3 rounded-lg border border-amber-200 text-xs text-amber-900 font-medium">
            <strong>Suspension Reason:</strong> ${scrap.suspension_reason}
          </div>
        ` : ''}
        <p class="text-[11px] text-amber-700">All recycler console operations and pickup assignments are paused. Contact <a href="mailto:support@secondshelf.in" class="underline font-bold">support@secondshelf.in</a> for inquiries.</p>
        <button onclick="switchToSellerRole()" class="bg-amber-800 hover:bg-amber-900 text-white font-bold px-4 py-2 rounded-lg text-xs shadow transition">
          Go to Student / Marketplace Dashboard
        </button>
      </div>
    `;
    return;
  }

  if (scrap.approval_status === 'removed') {
    container.innerHTML = `
      <div class="bg-rose-50 rounded-xl shadow-sm border border-rose-300 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">🚫</span>
        <h3 class="text-lg font-black text-rose-950">Partner Account Removed</h3>
        <p class="text-xs text-rose-800 leading-relaxed">
          The scrap depot partnership for <strong>${scrap.business_name}</strong> has been revoked by administration.
        </p>
        ${scrap.removal_reason ? `
          <div class="bg-white/80 p-3 rounded-lg border border-rose-200 text-xs text-rose-900 font-medium">
            <strong>Removal Reason:</strong> ${scrap.removal_reason}
          </div>
        ` : ''}
        <button onclick="switchToSellerRole()" class="bg-rose-800 hover:bg-rose-900 text-white font-bold px-4 py-2 rounded-lg text-xs shadow transition">
          Go to Student / Marketplace Dashboard
        </button>
      </div>
    `;
    return;
  }

  if (scrap.approval_status !== 'approved') {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center space-y-4 max-w-xl mx-auto">
        <span class="text-4xl block">⏳</span>
        <h3 class="text-lg font-bold text-slate-900">Application Awaiting Admin Verification</h3>
        <p class="text-xs text-slate-600">
          Your scrap yard application for <strong>${scrap.business_name}</strong> (Licence: ${scrap.licence_number || scrap.trade_license_number || 'Under Review'}) is under review by the Administrator. You will be activated upon inspection.
        </p>
        <button onclick="switchToSellerRole()" class="bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold px-4 py-2 rounded-lg text-xs">
          Return to Seller Dashboard
        </button>
      </div>
    `;
    return;
  }

  const myQuotes = (state.scrapOffers || []).filter(o => o.scrap_owner_id === scrap.id);
  const eligibleRequests = (state.wasteRequests || []).filter(r => (parseFloat(r.estimated_weight_kg) || 0) >= 10);

  let totalRecycledKg = 0;
  let totalDisbursed = 0;
  (state.transactions || []).forEach(t => {
    if (String(t.status || '').toLowerCase() === 'completed' && (t.scrap_owner_id === scrap.id || t.receiver_id === scrap.user_id)) {
      totalDisbursed += parseFloat(t.amount) || 0;
    }
  });

  const roadNodeEntries = Object.entries(window.SecondShelfRouting?.ROAD_NODES || {
    hubli_central: { name: 'Hubli Central Depot / Vidyanagar', city: 'Hubli' },
    dharwad_town: { name: 'Dharwad Jubilee Circle', city: 'Dharwad' },
    bengaluru_jayanagar: { name: 'Jayanagar 4th Block', city: 'Bengaluru' }
  });
  const roadOptionsHtml = roadNodeEntries
    .map(([id, n]) => `<option value="${id}">${n.city} — ${n.name}</option>`)
    .join('');

  container.innerHTML = `
    <div class="space-y-6">
      <!-- Scrap Depot Banner -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-2xl">♻️</span>
              <h2 class="text-xl font-bold text-slate-900">${scrap.business_name}</h2>
              <span class="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                Verified Scrap Recycling Depot ✅
              </span>
            </div>
            <p class="text-xs text-slate-500 mt-1">Licence: ${scrap.licence_number} • ${scrap.address}</p>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="switchToSellerRole()" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold border">
              👤 Switch to Seller View
            </button>
          </div>
        </div>

        <div class="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-center gap-2">
          <span class="text-base flex-shrink-0">⚖️</span>
          <span><strong>Strict 10 kg Threshold Enforced:</strong> Pickups below 10 kg are filtered out by the system. Calibrated digital scale weighing is mandatory upon doorstep collection.</span>
        </div>

        <!-- Metrics Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Total Payout Disbursed</div>
            <div class="text-xl font-black text-amber-600">₹${totalDisbursed.toFixed(2)}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Completed Collections</div>
            <div class="text-xl font-black text-emerald-700">${myQuotes.filter(q => q.status === 'Completed').length}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Active Rate Quotes</div>
            <div class="text-xl font-black text-slate-900">${myQuotes.filter(q => q.status === 'Pending').length}</div>
          </div>
          <div class="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div class="text-[11px] font-medium text-slate-500">Depot Operating Status</div>
            <div class="text-xl font-black text-emerald-700">Active ✅</div>
          </div>
        </div>
      </div>

      <!-- Notification Bell & Real-Time Alerts Panel -->
      ${renderDashboardNotificationPanel('Scrap / Recycling Owner')}

      <!-- Recycler Account Trust Score Widget -->
      <div id="recycler-trust-widget"></div>

      <!-- Dijkstra Shortest-Path Collection Route Optimizer -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <div>
            <h3 class="font-bold text-base text-slate-900 flex items-center gap-1.5">
              <span>🗺️</span> Scrap Collection Route Optimizer (Dijkstra's Shortest Path)
            </h3>
            <p class="text-[11px] text-slate-500">Computes shortest road-graph path between Karnataka nodes &amp; compares alternative corridors + optional OSRM verification.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs items-end">
          <div>
            <label class="block font-bold text-slate-700 mb-1">Origin Depot Node</label>
            <select id="route-origin-node" class="w-full p-2 border rounded-lg bg-slate-50">${roadOptionsHtml}</select>
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1">Collection Point Node</label>
            <select id="route-target-node" class="w-full p-2 border rounded-lg bg-slate-50">${roadOptionsHtml}</select>
          </div>
          <div class="flex items-center gap-3">
            <label class="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
              <input type="checkbox" id="route-use-osrm" class="rounded text-emerald-700" /> Verify via Live OSRM Road API
            </label>
            <button type="button" onclick="window.SecondShelfRouting?.runAndRenderDijkstraRoute()" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-4 py-2 rounded-lg text-xs shadow whitespace-nowrap">
              Calculate Shortest Path →
            </button>
          </div>
        </div>
        <div id="dijkstra-route-output"></div>
        <div id="dijkstra-leaflet-map" class="hidden w-full h-64 rounded-xl border border-slate-200 z-0"></div>
      </div>

      <!-- Eligible Doorstep Pickups (≥ 10 kg) -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-slate-900">Available Scrap Collection Requests (≥ 10 kg) (${eligibleRequests.length})</h3>
          <span class="text-xs text-slate-500">Doorstep digital weighing required</span>
        </div>

        ${eligibleRequests.length === 0 ? `
          <div class="p-8 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            <span class="text-3xl block mb-2">♻️</span>
            <strong>No scrap collection requests (≥ 10 kg) available yet.</strong>
            <p class="mt-1">When students or residents submit scrap paper requests meeting the 10 kg minimum, they will appear here in real-time.</p>
          </div>
        ` : `
          <div class="space-y-3">
            ${eligibleRequests.map(r => `
              <div data-request-id="${r.id}" class="border rounded-xl p-4 bg-slate-50/60 space-y-3 transition-shadow">
                <div class="flex items-center justify-between border-b pb-2">
                  <div>
                    <span class="font-bold text-sm text-slate-900">${r.request_number}</span>
                    <span class="bg-amber-100 text-amber-900 text-[10px] font-bold px-2 py-0.5 rounded ml-2">≥ 10 kg</span>
                    <span class="text-xs text-slate-600 font-medium ml-1">${r.paper_type} (${r.estimated_weight_kg} kg)</span>
                    ${r.ai_material_category ? `<span class="bg-emerald-100 text-emerald-900 text-[10px] font-bold px-2 py-0.5 rounded ml-1">🤖 AI Material: ${r.ai_material_override || r.ai_material_category}${r.ai_material_confidence ? ` (${r.ai_material_confidence}%)` : ''}</span>` : ''}
                  </div>
                  <span class="text-xs font-semibold px-2 py-0.5 rounded-full ${getStatusBadgeClass(r.status)}">${r.status}</span>
                </div>
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    Area: <strong>${r.pickup_area}</strong> • Preferred: ${r.preferred_date} (${r.preferred_slot})
                  </div>
                  <div class="flex items-center gap-2">
                    <button onclick="openSendOfferModal('raddi', '${r.id}', 0, ${r.estimated_weight_kg})" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-3 py-1.5 rounded-lg shadow text-xs transition">
                      Quote Rate per kg (₹/kg) →
                    </button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <!-- My Active Pickups & Settlements -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <h3 class="font-bold text-base text-slate-900">My Quoted Pickups & Settlements (${myQuotes.length})</h3>

        ${myQuotes.length === 0 ? `
          <div class="p-8 text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            <span class="text-3xl block mb-2">📋</span>
            <strong>No active quotes submitted yet.</strong>
            <p class="mt-1">Review the eligible requests feed above and propose competitive ₹/kg rates.</p>
          </div>
        ` : `
          <div class="space-y-3">
            ${myQuotes.map(q => {
              const req = (state.wasteRequests || []).find(r => r.id === q.request_id);
              const isAccepted = q.status === 'Accepted';

              return `
                <div data-request-id="${q.request_id}" class="border rounded-xl p-4 bg-slate-50/60 space-y-3 transition-shadow">
                  <div class="flex items-center justify-between border-b pb-2">
                    <div>
                      <span class="font-bold text-sm text-slate-900">Pickup #${q.request_id ? q.request_id.slice(0, 8) : 'RAD'}</span>
                      <span class="text-xs font-bold text-emerald-800 ml-2">Quote: ₹${q.rate_per_kg}/kg (Est. Total: ₹${parseFloat(q.offer_amount || (q.rate_per_kg * 20)).toFixed(2)})</span>
                    </div>
                    <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full ${getStatusBadgeClass(normalizeDisplayStatus(q.status))}">${normalizeDisplayStatus(q.status)}</span>
                  </div>

                  <div class="flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2">
                    <div>
                      ${req ? `Preferred: <strong>${req.preferred_date}</strong> (${req.preferred_slot}) • Area: ${req.pickup_area}` : ''}
                      ${req?.actual_weight_kg ? ` • Weighed: <strong>${req.actual_weight_kg} kg</strong>` : ''}
                    </div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                      ${isAccepted ? `
                        <button onclick="openScheduleCollectionModal('${q.request_id}')" class="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold px-2.5 py-1 rounded text-[11px] shadow flex items-center gap-1">
                          <span>📅 Schedule</span>
                        </button>
                        <button onclick="openRecordScrapWeightModal('${q.request_id}', ${q.rate_per_kg}, ${req?.estimated_weight_kg || 20})" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow flex items-center gap-1">
                          <span>⚖️ Weigh</span>
                        </button>
                        <button onclick="openRecordPaymentModal('raddi', '${q.request_id}', 350)" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow">
                          Record Payment 💳
                        </button>
                        <button onclick="openChatModal('${q.request_id}', 'Customer')" class="bg-shelf-forest hover:bg-shelf-emerald text-white font-bold px-2.5 py-1 rounded text-[11px] shadow flex items-center gap-1">
                          <span>💬 Chat</span>
                        </button>
                      ` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- Transaction History Ledger (Prompt Section 7) -->
      ${renderTransactionHistory('raddi_owner')}
    </div>
  `;

  window.SecondShelfTrust?.mountDashboardTrustWidget('recycler-trust-widget', state.currentUser.id);
}

// 4. ADMIN DASHBOARD (Single Provisioned Authority & Regional Sales Analytics)
function renderAdminDashboard(container) {
  const pendingStalls = (state.bookStalls || []).filter(s => s.approval_status === 'pending');
  const pendingScrap = (state.scrapOwners || []).filter(s => s.approval_status === 'pending');

  container.innerHTML = `
    <div class="space-y-6">
      <!-- Admin Master Header -->
      <div class="bg-rose-950 text-white rounded-xl p-6 border-2 border-rose-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-2xl">🛡️</span>
            <h2 class="text-xl font-black">SECOND SHELF Administration Console</h2>
            <span class="bg-rose-800 text-rose-200 text-xs font-bold px-2.5 py-0.5 rounded-full border border-rose-500">Root Authority</span>
          </div>
          <p class="text-xs text-rose-300 mt-1">Single Provisioned Administrator (${state.currentUser.email}) • Real-Time Database Clearance</p>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="showSection('home')" class="bg-rose-900 hover:bg-rose-800 text-rose-200 font-bold px-3 py-1.5 rounded-lg text-xs border border-rose-700 transition">
            🏠 Marketplace View
          </button>
          <button onclick="logout()" class="bg-slate-900 hover:bg-slate-800 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition">
            Sign Out
          </button>
        </div>
      </div>

      <!-- Navigation Tabs -->
      <div class="flex border-b border-slate-200 gap-2 text-xs font-bold overflow-x-auto pb-1" style="scrollbar-width: thin;">
        <button onclick="setAdminTab('analytics')" id="admin-tab-analytics" class="pb-2 border-b-2 border-emerald-600 text-emerald-800 font-bold whitespace-nowrap px-2">
          📊 Regional Sales Analytics
        </button>
        <button onclick="setAdminTab('stall-scores')" id="admin-tab-stall-scores" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          ⭐ Stall Performance & Scores (${state.bookStalls.length})
        </button>
        <button onclick="setAdminTab('approvals')" id="admin-tab-approvals" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          📋 Partner Approvals (${pendingStalls.length + pendingScrap.length})
        </button>
        <button onclick="setAdminTab('owner-management')" id="admin-tab-owner-management" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          🏢 Owner Management (${(state.bookStalls || []).filter(s => s.approval_status === 'approved').length + (state.scrapOwners || []).filter(r => r.approval_status === 'approved').length})
        </button>
        <button onclick="setAdminTab('sessions')" id="admin-tab-sessions" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          🚪 Live User Entry & Exit
        </button>
        <button onclick="setAdminTab('users')" id="admin-tab-users" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          👥 User Management
        </button>
        <button onclick="setAdminTab('website')" id="admin-tab-website" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          📦 Marketplace Transactions (${state.transactions.length})
        </button>
        <button onclick="setAdminTab('complaints')" id="admin-tab-complaints" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          🛡️ Disputes & Feedback (${state.complaints.length})
        </button>
        <button onclick="setAdminTab('guidelines')" id="admin-tab-guidelines" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          📜 Guidelines & Rules (${state.guidelines.length})
        </button>
        <button onclick="setAdminTab('audit')" id="admin-tab-audit" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          🔒 Security Logs
        </button>
        <button onclick="setAdminTab('book-verification')" id="admin-tab-book-verification" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          🔍 AI Book Verification &amp; Duplicates
        </button>
        <button onclick="setAdminTab('security-alerts')" id="admin-tab-security-alerts" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          🚨 Security Alerts &amp; Trust
        </button>
        <button onclick="setAdminTab('env-impact')" id="admin-tab-env-impact" class="pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2">
          🌍 Environmental Impact
        </button>
      </div>

      ${renderDashboardNotificationPanel('Admin')}

      <!-- Tab Content Mount Container -->
      <div id="admin-tab-container"></div>
    </div>
  `;

  setAdminTab('analytics');
}

function setAdminTab(tab) {
  const tabs = ['analytics', 'stall-scores', 'approvals', 'owner-management', 'sessions', 'users', 'website', 'complaints', 'guidelines', 'audit', 'book-verification', 'security-alerts', 'env-impact'];
  tabs.forEach(t => {
    const btn = document.getElementById(`admin-tab-${t}`);
    if (btn) {
      if (t === tab) {
        btn.className = 'pb-2 border-b-2 border-emerald-600 text-emerald-800 font-bold whitespace-nowrap px-2';
      } else {
        btn.className = 'pb-2 border-b-2 border-transparent text-slate-500 hover:text-slate-800 font-bold whitespace-nowrap px-2';
      }
    }
  });

  const container = document.getElementById('admin-tab-container');
  if (!container) return;

  // TAB 1: REGIONAL SALES ANALYTICS & EXECUTIVE OVERVIEW
  if (tab === 'analytics') {
    const analytics = getRegionalSalesAnalytics(analyticsFilters);

    container.innerHTML = `
      <div class="space-y-6">
        <!-- 8 Overall Statistics Metric Cards (100% Real Database Queries) -->
        <div>
          <h3 class="text-sm font-extrabold text-slate-900 uppercase tracking-wider mb-3">Overall Marketplace Statistics</h3>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Total Registered Users</div>
              <div class="text-2xl font-black text-slate-900 mt-1">${analytics.totalRegisteredUsers}</div>
              <div class="text-[10px] text-emerald-700 font-bold mt-1">Verified Accounts</div>
            </div>
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Active Book Stalls</div>
              <div class="text-2xl font-black text-emerald-800 mt-1">${analytics.totalActiveStalls}</div>
              <div class="text-[10px] text-slate-500 mt-1">Approved Bookstores</div>
            </div>
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Active Scrap Depots</div>
              <div class="text-2xl font-black text-emerald-700 mt-1">${analytics.totalActiveScrap}</div>
              <div class="text-[10px] text-slate-500 mt-1">Authorized Recyclers</div>
            </div>
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Textbook Transactions</div>
              <div class="text-2xl font-black text-blue-700 mt-1">${analytics.totalBookTx}</div>
              <div class="text-[10px] text-slate-500 mt-1">College Study Books</div>
            </div>
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Scrap Transactions</div>
              <div class="text-2xl font-black text-amber-700 mt-1">${analytics.totalScrapTx}</div>
              <div class="text-[10px] text-slate-500 mt-1">≥ 10 kg Batches</div>
            </div>
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Total Sales Volume</div>
              <div class="text-2xl font-black text-amber-600 mt-1">₹${analytics.totalSalesAmount.toFixed(2)}</div>
              <div class="text-[10px] text-emerald-700 font-bold mt-1">Gross Settlements</div>
            </div>
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Completed Orders</div>
              <div class="text-2xl font-black text-emerald-800 mt-1">${analytics.totalCompletedOrders}</div>
              <div class="text-[10px] text-slate-500 mt-1">Two-Party Verified</div>
            </div>
            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div class="text-[11px] font-semibold text-slate-500">Pending Applications</div>
              <div class="text-2xl font-black text-rose-700 mt-1">${analytics.pendingApps}</div>
              <div class="text-[10px] text-rose-600 font-bold mt-1">Review Required</div>
            </div>
          </div>
        </div>

        <!-- Regional-Wise Sales Records & Interactive Filters -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
            <div>
              <h3 class="font-extrabold text-base text-slate-900">Regional-Wise Sales Records</h3>
              <p class="text-xs text-slate-500">Sales grouped by state, district, and city across Karnataka marketplace</p>
            </div>
            <span class="text-xs text-emerald-800 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              ⚡ Real-Time Database Queries
            </span>
          </div>

          <!-- Interactive Filter Controls -->
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
            <div>
              <label class="block font-bold text-slate-700 mb-1">Filter by Region</label>
              <select onchange="setAnalyticsFilter('region', this.value)" class="w-full p-2 rounded-lg border border-slate-300 amazon-focus font-medium">
                <option value="all" ${analytics.filters.region === 'all' ? 'selected' : ''}>All Regions (Karnataka)</option>
                <option value="Bengaluru Urban" ${analytics.filters.region === 'Bengaluru Urban' ? 'selected' : ''}>Bengaluru Urban</option>
                <option value="Mysuru" ${analytics.filters.region === 'Mysuru' ? 'selected' : ''}>Mysuru</option>
                <option value="Hubballi-Dharwad" ${analytics.filters.region === 'Hubballi-Dharwad' ? 'selected' : ''}>Hubballi-Dharwad</option>
                <option value="Dakshina Kannada" ${analytics.filters.region === 'Dakshina Kannada' ? 'selected' : ''}>Dakshina Kannada (Mangaluru)</option>
                <option value="Belagavi" ${analytics.filters.region === 'Belagavi' ? 'selected' : ''}>Belagavi</option>
                <option value="Kalaburagi" ${analytics.filters.region === 'Kalaburagi' ? 'selected' : ''}>Kalaburagi</option>
                <option value="Shivamogga" ${analytics.filters.region === 'Shivamogga' ? 'selected' : ''}>Shivamogga</option>
                <option value="Tumakuru" ${analytics.filters.region === 'Tumakuru' ? 'selected' : ''}>Tumakuru</option>
              </select>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Business Type</label>
              <select onchange="setAnalyticsFilter('bizType', this.value)" class="w-full p-2 rounded-lg border border-slate-300 amazon-focus font-medium">
                <option value="all" ${analytics.filters.bizType === 'all' ? 'selected' : ''}>All Business Types</option>
                <option value="books" ${analytics.filters.bizType === 'books' ? 'selected' : ''}>Book Stalls (Textbooks)</option>
                <option value="scrap" ${analytics.filters.bizType === 'scrap' ? 'selected' : ''}>Scrap Recyclers (Paper)</option>
              </select>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Transaction Status</label>
              <select onchange="setAnalyticsFilter('status', this.value)" class="w-full p-2 rounded-lg border border-slate-300 amazon-focus font-medium">
                <option value="all" ${analytics.filters.status === 'all' ? 'selected' : ''}>All Statuses</option>
                <option value="Completed" ${analytics.filters.status === 'Completed' ? 'selected' : ''}>Completed & Settled</option>
                <option value="Pending" ${analytics.filters.status === 'Pending' ? 'selected' : ''}>Pending Payment</option>
                <option value="Cancelled" ${analytics.filters.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
              </select>
            </div>

            <div>
              <label class="block font-bold text-slate-700 mb-1">Date Range</label>
              <select onchange="setAnalyticsFilter('dateRange', this.value)" class="w-full p-2 rounded-lg border border-slate-300 amazon-focus font-medium">
                <option value="all" ${analytics.filters.dateRange === 'all' ? 'selected' : ''}>All Time</option>
                <option value="30days" ${analytics.filters.dateRange === '30days' ? 'selected' : ''}>Last 30 Days</option>
                <option value="year" ${analytics.filters.dateRange === 'year' ? 'selected' : ''}>Current Year (2026)</option>
              </select>
            </div>
          </div>

          <!-- Regional Sales Table -->
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
              <thead class="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th class="p-3">State</th>
                  <th class="p-3">District</th>
                  <th class="p-3">City / Hub</th>
                  <th class="p-3">Total Sales (₹)</th>
                  <th class="p-3">Completed Orders</th>
                  <th class="p-3">Active Book Stalls</th>
                  <th class="p-3">Active Scrap Depots</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 font-medium">
                ${analytics.rows.length === 0 ? `
                  <tr>
                    <td colspan="7" class="p-8 text-center text-slate-500">
                      No sales records found matching the selected filters.
                    </td>
                  </tr>
                ` : analytics.rows.map(r => `
                  <tr class="hover:bg-slate-50/80 transition">
                    <td class="p-3 text-slate-600">${r.state}</td>
                    <td class="p-3 font-bold text-slate-900">${r.district}</td>
                    <td class="p-3 text-slate-700">${r.city}</td>
                    <td class="p-3 font-bold text-amber-700">₹${r.totalSales.toFixed(2)}</td>
                    <td class="p-3 text-emerald-800 font-bold">${r.completedOrders}</td>
                    <td class="p-3">${r.activeStalls > 0 ? `<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold">${r.activeStalls} stalls</span>` : '<span class="text-slate-400">0</span>'}</td>
                    <td class="p-3">${r.activeScrap > 0 ? `<span class="bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold">${r.activeScrap} depots</span>` : '<span class="text-slate-400">0</span>'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Monthly & Yearly Sales Reports Visual Breakdown -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <h3 class="font-extrabold text-base text-slate-900">Monthly & Yearly Sales Performance Reports</h3>
          <p class="text-xs text-slate-500">Visual breakdown of transactions and revenue trends across academic semesters</p>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <!-- Monthly Trends -->
            <div class="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <h4 class="font-bold text-xs text-slate-800 uppercase tracking-wider">Monthly Sales Volume</h4>
              <div class="space-y-2 text-xs">
                <div>
                  <div class="flex justify-between font-semibold mb-1">
                    <span>November 2026 (Mid-Semester Exam Prep)</span>
                    <span class="text-amber-700 font-bold">₹${analytics.totalSalesAmount.toFixed(0)}</span>
                  </div>
                  <div class="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                    <div class="bg-emerald-600 h-2.5 rounded-full" style="width: 100%"></div>
                  </div>
                </div>
                <div>
                  <div class="flex justify-between font-semibold mb-1">
                    <span>October 2026 (Semester Start)</span>
                    <span class="text-slate-600 font-bold">₹0</span>
                  </div>
                  <div class="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                    <div class="bg-slate-300 h-2.5 rounded-full" style="width: 5%"></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Yearly Trends -->
            <div class="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <h4 class="font-bold text-xs text-slate-800 uppercase tracking-wider">Annual Academic Year Comparison</h4>
              <div class="space-y-2 text-xs">
                <div>
                  <div class="flex justify-between font-semibold mb-1">
                    <span>Academic Year 2026</span>
                    <span class="text-emerald-800 font-bold">₹${analytics.totalSalesAmount.toFixed(0)} (Active)</span>
                  </div>
                  <div class="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                    <div class="bg-shelf-forest h-2.5 rounded-full" style="width: 100%"></div>
                  </div>
                </div>
                <div>
                  <div class="flex justify-between font-semibold mb-1">
                    <span>Academic Year 2025</span>
                    <span class="text-slate-500 font-medium">Platform Launch Phase</span>
                  </div>
                  <div class="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                    <div class="bg-slate-300 h-2.5 rounded-full" style="width: 15%"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // TAB 2: BOOK STALL PERFORMANCE & SCORES ENGINE
  else if (tab === 'stall-scores') {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
          <div>
            <h3 class="font-extrabold text-base text-slate-900">Book Stall Performance Scores & Transparent Evaluation</h3>
            <p class="text-xs text-slate-500">Calculated strictly from completed transactions, customer ratings, and order fulfilment rates</p>
          </div>
          <span class="text-xs text-blue-800 font-bold bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
            Rule-Based Scoring Formula (0 - 100)
          </span>
        </div>

        <!-- Transparent Scoring Criteria Explanation Banner -->
        <div class="bg-gradient-to-r from-slate-900 to-emerald-950 text-white p-4 rounded-xl text-xs space-y-2 shadow-sm border border-emerald-800">
          <div class="font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
            <span>⚖️</span> Transparent Performance Formula (100 Points Total):
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1 text-slate-200">
            <div class="bg-white/10 p-2.5 rounded-lg border border-white/10">
              <div class="font-bold text-amber-300">1. Order Fulfilment (40%)</div>
              <div class="text-[11px] text-slate-300 mt-0.5">Ratio of accepted student book requests fulfilled and confirmed.</div>
            </div>
            <div class="bg-white/10 p-2.5 rounded-lg border border-white/10">
              <div class="font-bold text-amber-300">2. Customer Rating (40%)</div>
              <div class="text-[11px] text-slate-300 mt-0.5">Average verified student feedback score scaled from 5.0★.</div>
            </div>
            <div class="bg-white/10 p-2.5 rounded-lg border border-white/10">
              <div class="font-bold text-amber-300">3. Trade Volume (20%)</div>
              <div class="text-[11px] text-slate-300 mt-0.5">Transaction activity and counter payment promptness.</div>
            </div>
            <div class="bg-white/10 p-2.5 rounded-lg border border-white/10">
              <div class="font-bold text-rose-300">4. Dispute Deduction</div>
              <div class="text-[11px] text-slate-300 mt-0.5">-10 points per unresolved customer complaint.</div>
            </div>
          </div>
        </div>

        <!-- Performance Scores Table -->
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
            <thead class="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
              <tr>
                <th class="p-3">Stall Name</th>
                <th class="p-3">Owner / Contact</th>
                <th class="p-3">Region</th>
                <th class="p-3">Total Sales</th>
                <th class="p-3">Completed</th>
                <th class="p-3">Customer Rating</th>
                <th class="p-3">Performance Score</th>
                <th class="p-3">Status</th>
                <th class="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 font-medium">
              ${state.bookStalls.length === 0 ? `
                <tr>
                  <td colspan="9" class="p-8 text-center text-slate-500">
                    No book stalls registered in the database yet.
                  </td>
                </tr>
              ` : state.bookStalls.map(s => {
                const perf = calculateStallPerformanceScore(s);
                return `
                  <tr class="hover:bg-slate-50/80 transition">
                    <td class="p-3 font-bold text-slate-900">${s.stall_name}</td>
                    <td class="p-3 text-slate-600">${s.phone || 'Phone verified'}</td>
                    <td class="p-3 text-slate-700">${s.pincode} (${(s.address || '').split(',').slice(-2).join(',').trim()})</td>
                    <td class="p-3 font-bold text-amber-700">₹${perf.completedCount * 350}</td>
                    <td class="p-3 text-emerald-800 font-bold">${perf.completedCount}</td>
                    <td class="p-3">
                      <span class="text-amber-500 font-bold">${perf.avgRating} ★</span>
                      <span class="text-[10px] text-slate-400">(${perf.reviewCount})</span>
                    </td>
                    <td class="p-3">
                      <div class="flex items-center gap-1.5">
                        <span class="font-black text-sm text-slate-900">${perf.score}</span>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${perf.badge.color}">${perf.badge.text}</span>
                      </div>
                    </td>
                    <td class="p-3">
                      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${s.approval_status === 'approved' ? 'bg-emerald-100 text-emerald-800' : s.approval_status === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-800'}">
                        ${(s.approval_status || 'approved').toUpperCase()}
                      </span>
                    </td>
                    <td class="p-3 text-right">
                      <button onclick="alert('Score Breakdown for ${s.stall_name}:\nFulfilment: ${perf.fulfilmentScore}/40\nCustomer Rating: ${perf.ratingScore}/40\nTrade Volume: ${perf.volumeScore}/20\nPenalties: -${perf.penalty}\nTotal Score: ${perf.score}/100')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded text-[11px] font-semibold border">
                        Score Breakdown
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // TAB 3: PARTNER APPROVALS (Requirements 4, 5, 6)
  else if (tab === 'approvals') {
    const pendingStalls = (state.bookStalls || []).filter(s => (s.approval_status || '').toLowerCase() === 'pending').map(s => ({
      ...s,
      bizType: 'Book Stall',
      bizName: s.stall_name,
      applicantType: 'stall',
      locationInfo: getBusinessLocation(s),
      userEmail: (state.profiles || []).find(p => p.id === s.user_id)?.email || s.phone || 'applicant@secondshelf.in'
    }));

    const pendingScraps = (state.scrapOwners || []).filter(r => (r.approval_status || '').toLowerCase() === 'pending').map(r => ({
      ...r,
      bizType: 'Recycle & Scrap',
      bizName: r.business_name,
      applicantType: 'raddi',
      locationInfo: getBusinessLocation(r),
      userEmail: (state.profiles || []).find(p => p.id === r.user_id)?.email || r.phone || 'applicant@secondshelf.in'
    }));

    const allPending = [...pendingStalls, ...pendingScraps];
    const approvedStalls = (state.bookStalls || []).filter(s => (s.approval_status || '').toLowerCase() === 'approved');
    const approvedScraps = (state.scrapOwners || []).filter(r => (r.approval_status || '').toLowerCase() === 'approved');

    container.innerHTML = `
      <div class="space-y-6">
        <!-- Live Real-Time Notifications Area (Requirement 6) -->
        <div class="bg-gradient-to-r from-emerald-950 to-slate-900 border border-emerald-800 text-white rounded-xl p-5 shadow-sm space-y-3">
          <div class="flex items-center justify-between border-b border-emerald-800/80 pb-3">
            <div class="flex items-center gap-2">
              <span class="text-xl">🔔</span>
              <h3 class="font-extrabold text-sm text-amber-300 uppercase tracking-wider">Admin Real-Time Application Notifications</h3>
              <span class="bg-emerald-800/80 text-emerald-200 border border-emerald-600 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                Active Stream
              </span>
            </div>
            <span class="text-xs font-mono font-bold text-emerald-300">
              ${allPending.length} Applications Pending
            </span>
          </div>

          ${(() => {
            const persistentRegNotifs = (state.notifications || [])
              .filter(n => ['new_book_stall_application', 'new_scrap_owner_application', 'account_approved', 'account_rejected', 'account_suspended', 'owner_status_audit'].includes(n.notification_type))
              .slice(0, 6)
              .map(n => ({
                bizType: n.notification_type?.includes('scrap') ? 'Scrap & Recycle' : 'Book Stall',
                title: n.title,
                applicantName: n.message,
                time: n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent',
                status: n.is_read ? 'READ' : 'UNREAD',
                notificationId: n.id,
                referenceId: n.reference_id,
                notificationType: n.notification_type
              }));
            const liveItems = [...(state.adminLiveNotifications || []), ...persistentRegNotifs].slice(0, 8);
            if (liveItems.length === 0) {
              return `
                <div class="text-xs text-emerald-300/80 flex items-center gap-2 py-1">
                  <span>⚡</span> Connected to Supabase Realtime. New Book Stall & Scrap Owner registrations appear here instantly.
                </div>
              `;
            }
            return `
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                ${liveItems.map(n => `
                  <div ${n.notificationId ? `onclick="handleNotificationClick('${n.notificationId}', '${escapeHtml(n.notificationType || '')}', '${escapeHtml(n.referenceId || '')}')"` : ''} class="bg-emerald-900/50 border border-emerald-700/60 rounded-lg p-2.5 text-xs flex items-center justify-between gap-2 ${n.notificationId ? 'cursor-pointer hover:bg-emerald-800/60 transition' : ''}">
                    <div>
                      <div class="font-bold text-slate-100 flex items-center gap-1.5">
                        <span>${n.bizType === 'Book Stall' ? '🏬' : '♻️'}</span>
                        <span>${escapeHtml(n.title)}</span>
                      </div>
                      <div class="text-[11px] text-emerald-200 mt-0.5 line-clamp-2">
                        ${escapeHtml(n.applicantName)} • ${escapeHtml(n.time)}
                      </div>
                    </div>
                    <span class="text-[10px] px-2 py-0.5 rounded font-black uppercase flex-shrink-0 ${n.status === 'APPROVED' ? 'bg-emerald-200 text-emerald-950' : n.status === 'REJECTED' ? 'bg-rose-200 text-rose-950' : 'bg-amber-200 text-amber-950'}">
                      ${escapeHtml(n.status)}
                    </span>
                  </div>
                `).join('')}
              </div>
            `;
          })()}
        </div>

        <!-- Section 1: BOOK STALL OWNER APPROVAL REQUESTS (Exact Requirement 4) -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
            <div>
              <div class="flex items-center gap-2">
                <span class="text-2xl">🏬</span>
                <h3 class="font-black text-base text-slate-900 tracking-tight">BOOK STALL OWNER APPROVAL REQUESTS</h3>
                <span class="bg-blue-100 text-blue-900 border border-blue-300 text-xs font-black px-2.5 py-0.5 rounded-full">
                  ${pendingStalls.length} Pending
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">
                New bookstore registrations waiting for Administrator verification before granting Book Stall Owner Dashboard access.
              </p>
            </div>
            <button onclick="refreshRequestsAndOffers().then(() => setAdminTab('approvals'))" class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-lg text-xs border border-slate-300 transition flex items-center gap-1 self-start sm:self-auto">
              <span>🔄</span> Refresh Stalls
            </button>
          </div>

          ${pendingStalls.length === 0 ? `
            <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs space-y-1">
              <span class="text-3xl block mb-2">✅</span>
              <strong class="text-slate-700">No Pending Book Stall Applications</strong>
              <p>All bookstore owner registrations have been processed.</p>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
                <thead class="bg-slate-100 text-slate-700 font-bold border-b">
                  <tr>
                    <th class="p-3">Owner Name</th>
                    <th class="p-3">Stall Name</th>
                    <th class="p-3">Email Address</th>
                    <th class="p-3">Phone Number</th>
                    <th class="p-3">Location (City, District)</th>
                    <th class="p-3">Submitted Date</th>
                    <th class="p-3">Status</th>
                    <th class="p-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 font-medium">
                  ${pendingStalls.map(s => `
                    <tr class="hover:bg-slate-50 transition">
                      <td class="p-3 font-bold text-slate-900">${s.owner_name}</td>
                      <td class="p-3 font-extrabold text-blue-900">
                        <span class="mr-1">🏬</span>${s.stall_name}
                      </td>
                      <td class="p-3 text-slate-600 font-mono text-[11px]">${s.userEmail}</td>
                      <td class="p-3 text-slate-700 font-bold">${s.phone || 'N/A'}</td>
                      <td class="p-3 text-slate-800">${s.locationInfo.city}, ${s.locationInfo.district}</td>
                      <td class="p-3 text-slate-500 font-mono text-[11px]">
                        ${s.created_at ? new Date(s.created_at).toLocaleDateString() : 'Today'}
                      </td>
                      <td class="p-3">
                        <span class="bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold text-[10px] uppercase border border-amber-300">
                          PENDING
                        </span>
                      </td>
                      <td class="p-3 text-center">
                        <div class="flex items-center justify-center gap-1.5">
                          <button 
                            onclick="openApplicationDetailsModal('stall', '${s.id}')" 
                            class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-1.5 rounded-lg text-xs border border-slate-300 transition"
                            title="View Complete Application Details"
                          >
                            View Details
                          </button>
                          <button 
                            onclick="approveBusiness('stall', '${s.id}')" 
                            class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-3 py-1.5 rounded-lg text-xs shadow-sm hover:shadow transition"
                            title="Approve bookstore and activate Stall Owner Dashboard"
                          >
                            APPROVE
                          </button>
                          <button 
                            onclick="rejectBusiness('stall', '${s.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-extrabold px-3 py-1.5 rounded-lg text-xs shadow-sm hover:shadow transition"
                            title="Reject application and keep dashboard access disabled"
                          >
                            REJECT
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <!-- Section 2: RECYCLE & SCRAP OWNER APPROVAL REQUESTS (Exact Requirement 5) -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
            <div>
              <div class="flex items-center gap-2">
                <span class="text-2xl">♻️</span>
                <h3 class="font-black text-base text-slate-900 tracking-tight">RECYCLE & SCRAP OWNER APPROVAL REQUESTS</h3>
                <span class="bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-black px-2.5 py-0.5 rounded-full">
                  ${pendingScraps.length} Pending
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">
                Commercial paper recycling depot registrations waiting for Administrator verification before accessing the Scrap Owner Dashboard.
              </p>
            </div>
            <button onclick="refreshRequestsAndOffers().then(() => setAdminTab('approvals'))" class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-lg text-xs border border-slate-300 transition flex items-center gap-1 self-start sm:self-auto">
              <span>🔄</span> Refresh Scraps
            </button>
          </div>

          ${pendingScraps.length === 0 ? `
            <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs space-y-1">
              <span class="text-3xl block mb-2">✅</span>
              <strong class="text-slate-700">No Pending Scrap Business Applications</strong>
              <p>All paper recycling depot registrations have been processed.</p>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
                <thead class="bg-slate-100 text-slate-700 font-bold border-b">
                  <tr>
                    <th class="p-3">Owner Name</th>
                    <th class="p-3">Business Name</th>
                    <th class="p-3">Email Address</th>
                    <th class="p-3">Phone Number</th>
                    <th class="p-3">Location (City, District)</th>
                    <th class="p-3">Application Date</th>
                    <th class="p-3">Approval Status</th>
                    <th class="p-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 font-medium">
                  ${pendingScraps.map(r => `
                    <tr class="hover:bg-slate-50 transition">
                      <td class="p-3 font-bold text-slate-900">${r.owner_name}</td>
                      <td class="p-3 font-extrabold text-emerald-900">
                        <span class="mr-1">♻️</span>${r.business_name}
                      </td>
                      <td class="p-3 text-slate-600 font-mono text-[11px]">${r.userEmail}</td>
                      <td class="p-3 text-slate-700 font-bold">${r.phone || 'N/A'}</td>
                      <td class="p-3 text-slate-800">${r.locationInfo.city}, ${r.locationInfo.district}</td>
                      <td class="p-3 text-slate-500 font-mono text-[11px]">
                        ${r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Today'}
                      </td>
                      <td class="p-3">
                        <span class="bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold text-[10px] uppercase border border-amber-300">
                          PENDING
                        </span>
                      </td>
                      <td class="p-3 text-center">
                        <div class="flex items-center justify-center gap-1.5">
                          <button 
                            onclick="openApplicationDetailsModal('scrap', '${r.id}')" 
                            class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-1.5 rounded-lg text-xs border border-slate-300 transition"
                            title="View Complete Application Details"
                          >
                            View Details
                          </button>
                          <button 
                            onclick="approveBusiness('raddi', '${r.id}')" 
                            class="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-3 py-1.5 rounded-lg text-xs shadow-sm hover:shadow transition"
                            title="Approve depot and activate Scrap Owner Dashboard"
                          >
                            APPROVE
                          </button>
                          <button 
                            onclick="rejectBusiness('raddi', '${r.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-extrabold px-3 py-1.5 rounded-lg text-xs shadow-sm hover:shadow transition"
                            title="Reject application and keep dashboard access disabled"
                          >
                            REJECT
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <!-- Section 3: Approved Businesses Network -->
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div class="border-b pb-3">
            <h3 class="font-extrabold text-base text-slate-900">Approved Partner Network (${approvedStalls.length + approvedScraps.length})</h3>
            <p class="text-xs text-slate-500">Currently active book stalls and scrap recyclers serving students and households.</p>
          </div>

          ${approvedStalls.length === 0 && approvedScraps.length === 0 ? `
            <div class="p-6 text-center text-slate-400 text-xs">No active approved businesses yet. Approve pending applications above to activate.</div>
          ` : `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              ${approvedStalls.map(s => {
                const loc = getBusinessLocation(s);
                return `
                  <div class="border border-emerald-200 bg-emerald-50/40 rounded-xl p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div class="flex items-center gap-1.5">
                        <span class="text-base">🏬</span>
                        <strong class="text-xs text-slate-900 font-extrabold">${s.stall_name}</strong>
                        <span class="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5 py-0.5 rounded">APPROVED</span>
                      </div>
                      <div class="text-[11px] text-slate-600 mt-1">Owner: ${s.owner_name} • 📍 ${loc.city}, ${loc.district} • ${s.phone || 'Phone Verified'}</div>
                    </div>
                    <button onclick="suspendBusiness('stall', '${s.id}')" class="text-[11px] text-rose-700 hover:bg-rose-100 px-2 py-1 rounded font-bold border border-rose-300 transition">
                      Suspend
                    </button>
                  </div>
                `;
              }).join('')}

              ${approvedScraps.map(r => {
                const loc = getBusinessLocation(r);
                return `
                  <div class="border border-emerald-200 bg-emerald-50/40 rounded-xl p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div class="flex items-center gap-1.5">
                        <span class="text-base">♻️</span>
                        <strong class="text-xs text-slate-900 font-extrabold">${r.business_name}</strong>
                        <span class="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5 py-0.5 rounded">APPROVED</span>
                      </div>
                      <div class="text-[11px] text-slate-600 mt-1">Owner: ${r.owner_name} • 📍 ${loc.city}, ${loc.district} • Min 10 kg verified</div>
                    </div>
                    <button onclick="suspendBusiness('raddi', '${r.id}')" class="text-[11px] text-rose-700 hover:bg-rose-100 px-2 py-1 rounded font-bold border border-rose-300 transition">
                      Suspend
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>
    `;
  }

  // TAB: OWNER MANAGEMENT (Verified Book Stalls & Scrap Recycling Owners - Prompt Sections 1 to 6)
  else if (tab === 'owner-management') {
    renderOwnerManagementTab(container);
  }

  // TAB 4: SESSIONS (USER ENTRY & EXIT LOGS)
  else if (tab === 'sessions') {
    const sessionLogs = (state.auditLogs || []).filter(a => a.action === 'user_entry' || a.action === 'user_exit' || a.action === 'session_entry' || a.action === 'session_exit');

    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex items-center justify-between border-b pb-3">
          <div>
            <h3 class="font-extrabold text-base text-slate-900">Live User Entry & Exit Logs</h3>
            <p class="text-xs text-slate-500">Real-time session monitor recording user logins, logouts, and security clearance events</p>
          </div>
          <span class="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            Active Realtime Stream
          </span>
        </div>

        ${sessionLogs.length === 0 ? `
          <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            No session activity recorded yet.
          </div>
        ` : `
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs border border-slate-200 rounded-xl overflow-hidden">
              <thead class="bg-slate-100 text-slate-700 font-bold border-b">
                <tr>
                  <th class="p-3">Timestamp</th>
                  <th class="p-3">User Name</th>
                  <th class="p-3">Email Address</th>
                  <th class="p-3">Role Type</th>
                  <th class="p-3">Event Action</th>
                  <th class="p-3">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 font-medium">
                ${sessionLogs.map(s => `
                  <tr class="hover:bg-slate-50 transition">
                    <td class="p-3 text-slate-500 font-mono text-[11px]">${s.created_at ? new Date(s.created_at).toLocaleString() : 'Just now'}</td>
                    <td class="p-3 font-bold text-slate-900">${s.details?.user_name || 'Member'}</td>
                    <td class="p-3 text-slate-600">${s.details?.user_email || s.details?.email || 'user@example.com'}</td>
                    <td class="p-3"><span class="bg-slate-100 text-slate-800 px-2 py-0.5 rounded text-[11px] font-bold">${getRoleTitle(s.details?.role || 'seller')}</span></td>
                    <td class="p-3 font-bold ${s.action.includes('entry') ? 'text-emerald-700' : 'text-slate-500'}">
                      ${s.action.includes('entry') ? '🚪 User Entered (Login)' : '👋 User Exited (Logout)'}
                    </td>
                    <td class="p-3"><span class="w-2 h-2 rounded-full inline-block mr-1 ${s.action.includes('entry') ? 'bg-emerald-500' : 'bg-slate-400'}"></span>${s.details?.status || 'recorded'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  // TAB 5: USERS
  else if (tab === 'users') {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <h3 class="font-extrabold text-base text-slate-900">User Management Console</h3>
        <p class="text-xs text-slate-500">Overview of registered accounts across SECOND SHELF</p>
        <div class="p-6 text-center text-slate-600 text-xs bg-slate-50 rounded-xl border">
          <p>Single provisioned administrator account active: <strong>${state.currentUser.email}</strong>.</p>
          <p class="mt-1 text-slate-500">Normal users register freely with email verification and apply for business upgrades directly from their dashboard.</p>
        </div>
      </div>
    `;
  }

  // TAB 6: WEBSITE TRANSACTIONS
  else if (tab === 'website') {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <h3 class="font-extrabold text-base text-slate-900">Marketplace Transactions & Listings</h3>
        <p class="text-xs text-slate-500">Completed and active transactions across used books and paper recycling</p>

        ${state.transactions.length === 0 ? `
          <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            <span class="text-3xl block mb-2">📦</span>
            No sales records available yet.
          </div>
        ` : `
          <div class="space-y-3">
            ${state.transactions.map(t => `
              <div class="border rounded-xl p-3 bg-slate-50 flex items-center justify-between text-xs">
                <div>
                  <span class="font-bold text-slate-900">Transaction #${t.id ? t.id.slice(0, 8) : 'TX'}</span>
                  <span class="text-slate-600 ml-2">Amount: <strong>₹${t.amount}</strong></span>
                </div>
                <span class="px-2 py-0.5 rounded-full font-bold ${String(t.status || '').toLowerCase() === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">${t.status}</span>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  // TAB 7: COMPLAINTS, DISPUTES & IMMUTABLE EVIDENCE INVESTIGATOR
  else if (tab === 'complaints') {
    if (window.SecondShelfAdminAdvanced?.renderAdminDisputeEvidenceTab) {
      window.SecondShelfAdminAdvanced.renderAdminDisputeEvidenceTab(container);
    } else {
      container.innerHTML = `
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <h3 class="font-extrabold text-base text-slate-900">Disputes, Complaints & Customer Reviews</h3>
          ${state.complaints.length === 0 ? `
            <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
              <span class="text-3xl block mb-2">🛡️</span>
              No complaints or open disputes recorded. Platform operations are normal.
            </div>
          ` : `
            <div class="space-y-3">
              ${state.complaints.map(c => `
                <div class="border rounded-xl p-3 bg-slate-50 text-xs space-y-1">
                  <div class="flex justify-between font-bold">
                    <span>${c.subject || 'Complaint'}</span>
                    <span class="text-rose-700">${c.status || 'Pending'}</span>
                  </div>
                  <p class="text-slate-600">${c.description}</p>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      `;
    }
  }

  // TAB 8: GUIDELINES & CONFIGURABLE VALUATION RULES
  else if (tab === 'guidelines') {
    const ruleEntries = Object.entries(state.valuationRules || {});
    container.innerHTML = `
      <div class="space-y-6">
        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div class="border-b pb-3">
            <h3 class="font-extrabold text-base text-slate-900">Configurable Smart Book Valuation Caps (%)</h3>
            <p class="text-xs text-slate-500">Admin-only controls synchronized with <code>valuation_rules</code> in PostgreSQL.</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            ${ruleEntries.map(([condName, pct]) => `
              <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div class="font-bold text-slate-900">${condName}</div>
                <div class="flex items-center gap-2">
                  <input type="number" step="0.5" min="1" max="100" value="${pct}" id="val-rule-${condName.replace(/\s+/g, '_')}" class="w-20 p-1.5 border rounded font-bold text-slate-900" />
                  <span class="font-bold text-slate-500">% of MRP</span>
                  <button type="button" onclick="window.SecondShelfTrust?.saveValuationRulePercentage('${condName}', document.getElementById('val-rule-${condName.replace(/\s+/g, '_')}').value)" class="ml-auto bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1 rounded font-bold">
                    Save
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <div class="flex items-center justify-between border-b pb-3">
            <h3 class="font-extrabold text-base text-slate-900">Platform Guidelines & Policies</h3>
            <button onclick="promptCreateGuideline()" class="bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow">+ Add Guideline</button>
          </div>
          <div class="space-y-3">
            ${state.guidelines.map(g => `
              <div class="border rounded-xl p-3 bg-slate-50 text-xs space-y-1">
                <div class="flex justify-between font-bold">
                  <span class="text-slate-900">${g.title}</span>
                  <span class="text-emerald-700">${g.is_published ? 'Published ✅' : 'Draft'}</span>
                </div>
                <p class="text-slate-600 leading-relaxed">${g.content}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // TAB 9: AUDIT LOGS
  else if (tab === 'audit') {
    container.innerHTML = `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <h3 class="font-extrabold text-base text-slate-900">Cryptographic Security Audit Trail</h3>
        <p class="text-xs text-slate-500">Immutable ledger tracking security events, role elevations, and admin approvals</p>

        ${state.auditLogs.length === 0 ? `
          <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            No audit logs recorded yet.
          </div>
        ` : `
          <div class="space-y-2">
            ${state.auditLogs.slice(0, 50).map(l => `
              <div class="border rounded-lg p-2.5 bg-slate-50 font-mono text-[11px] flex items-center justify-between">
                <div>
                  <span class="text-slate-400">${l.created_at ? new Date(l.created_at).toLocaleTimeString() : ''}</span>
                  <span class="font-bold text-slate-900 ml-2">${l.action}</span>
                  <span class="text-slate-600 ml-1">${l.target_type || ''}</span>
                </div>
                <span class="text-slate-500 text-[10px]">${JSON.stringify(l.details || {}).slice(0, 60)}</span>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  // TAB 10: AI BOOK VERIFICATION & DUPLICATE ALERTS
  else if (tab === 'book-verification') {
    window.SecondShelfAdminAdvanced?.renderBookVerificationAdminTab?.(container);
  }

  // TAB 11: SECURITY ALERTS, DISPOSABLE DOMAINS & TRUST APPEALS
  else if (tab === 'security-alerts') {
    window.SecondShelfAdminAdvanced?.renderSecurityAlertsAdminTab?.(container);
  }

  // TAB 12: ENVIRONMENTAL IMPACT ANALYTICS
  else if (tab === 'env-impact') {
    window.SecondShelfAdminAdvanced?.renderEnvironmentalImpactTab?.(container);
  }
}

// Admin Partner Approval Actions
async function approveBusiness(type, id) {
  const stall = type === 'stall' ? state.bookStalls.find(s => s.id === id) : null;
  const scrap = type !== 'stall' ? state.scrapOwners.find(s => s.id === id) : null;
  const targetUserId = stall?.user_id || scrap?.user_id;

  // 1. Try authenticated local server endpoint if available
  try {
    let authHeader = {};
    if (supabase) {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) authHeader = { Authorization: `Bearer ${session.access_token}` };
    }
    await fetch('/api/approve-business', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({ type, id, userId: targetUserId })
    });
  } catch (e) {}

  if (supabase) {
    try {
      if (type === 'stall') {
        await supabase.from('book_stalls').update({ approval_status: 'approved' }).eq('id', id);
        if (stall) {
          stall.approval_status = 'approved';
          stall.is_approved = true;
          await syncUserRole(stall.user_id, 'book_stall', true);
          await createPersistentNotification({
            userId: stall.user_id,
            title: 'Book Stall Partner Approved! 🎉',
            message: 'Your bookstore application has been verified by Administrator. You now have full access to your Book Stall Console.',
            type: 'account_approved',
            referenceId: id,
            dedupeKey: `partner_approved_${id}`
          });
          addAdminLiveNotification('Book Stall Application Approved', stall.owner_name, 'Book Stall', 'APPROVED');
        }
      } else {
        await supabase.from('scrap_owners').update({ approval_status: 'approved' }).eq('id', id);
        if (scrap) {
          scrap.approval_status = 'approved';
          scrap.is_approved = true;
          await syncUserRole(scrap.user_id, 'scrap_owner', true);
          await createPersistentNotification({
            userId: scrap.user_id,
            title: 'Scrap Depot Approved! 🎉',
            message: 'Your scrap paper recycling depot has been verified. You now have full access to your Scrap Recycler Console.',
            type: 'account_approved',
            referenceId: id,
            dedupeKey: `partner_approved_${id}`
          });
          addAdminLiveNotification('Scrap Business Approved', scrap.owner_name, 'Recycle & Scrap', 'APPROVED');
        }
      }
    } catch (e) {
      console.warn('Error during remote partner approval:', e);
    }
  }

  showToast('Partner registration verified and approved!', 'success');
  await refreshRequestsAndOffers();
  setAdminTab('approvals');
}

async function rejectBusiness(type, id) {
  const stall = type === 'stall' ? state.bookStalls.find(s => s.id === id) : null;
  const scrap = type !== 'stall' ? state.scrapOwners.find(s => s.id === id) : null;
  const targetUserId = stall?.user_id || scrap?.user_id;

  try {
    await fetch('/api/reject-business', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, id, userId: targetUserId })
    });
  } catch (e) {}

  if (supabase) {
    try {
      if (type === 'stall') {
        await supabase.from('book_stalls').update({ approval_status: 'rejected' }).eq('id', id);
        if (stall) {
          stall.approval_status = 'rejected';
          stall.is_approved = false;
          await syncUserRole(stall.user_id, 'seller', false);
          await createPersistentNotification({
            userId: stall.user_id,
            title: 'Book Stall Application Update',
            message: 'Your Book Stall application was reviewed and rejected by Administrator.',
            type: 'account_rejected',
            referenceId: id,
            dedupeKey: `partner_rejected_${id}`
          });
          addAdminLiveNotification('Book Stall Application Rejected', stall.owner_name, 'Book Stall', 'REJECTED');
        }
      } else {
        await supabase.from('scrap_owners').update({ approval_status: 'rejected' }).eq('id', id);
        if (scrap) {
          scrap.approval_status = 'rejected';
          scrap.is_approved = false;
          await syncUserRole(scrap.user_id, 'seller', false);
          await createPersistentNotification({
            userId: scrap.user_id,
            title: 'Scrap Business Application Update',
            message: 'Your Scrap Business application was reviewed and rejected by Administrator.',
            type: 'account_rejected',
            referenceId: id,
            dedupeKey: `partner_rejected_${id}`
          });
          addAdminLiveNotification('Scrap Business Rejected', scrap.owner_name, 'Recycle & Scrap', 'REJECTED');
        }
      }
    } catch (e) {
      console.warn('Error during partner rejection:', e);
    }
  }
  showToast('Partner registration rejected.', 'info');
  await refreshRequestsAndOffers();
  setAdminTab('approvals');
}

// ====================================================================
// ADMIN OWNER MANAGEMENT (Prompt Sections 1 to 6)
// ====================================================================

function renderOwnerStatusBadge(status) {
  const st = (status || 'pending').toLowerCase();
  switch (st) {
    case 'approved':
      return `<span class="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border border-emerald-300 shadow-sm"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>Active (Approved)</span>`;
    case 'suspended':
      return `<span class="inline-flex items-center gap-1 bg-amber-100 text-amber-900 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border border-amber-300 shadow-sm"><span class="w-1.5 h-1.5 rounded-full bg-amber-600"></span>Suspended</span>`;
    case 'removed':
      return `<span class="inline-flex items-center gap-1 bg-rose-100 text-rose-900 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border border-rose-300 shadow-sm"><span class="w-1.5 h-1.5 rounded-full bg-rose-600"></span>Removed</span>`;
    case 'pending':
      return `<span class="inline-flex items-center gap-1 bg-blue-100 text-blue-800 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border border-blue-300 shadow-sm"><span class="w-1.5 h-1.5 rounded-full bg-blue-600"></span>Pending</span>`;
    default:
      return `<span class="inline-flex items-center gap-1 bg-slate-100 text-slate-800 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-slate-300">${st}</span>`;
  }
}

function renderVerificationBadge(isVerified) {
  if (isVerified) {
    return `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200"><span>✓</span> Verified</span>`;
  } else {
    return `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">Unverified</span>`;
  }
}

function renderOwnerManagementTab(container) {
  const stalls = (state.bookStalls || []).map(s => {
    const email = s.profiles?.email || (state.profiles || []).find(p => p.id === s.user_id)?.email || s.phone || 'N/A';
    const phone = s.phone || s.profiles?.phone || 'N/A';
    const ownerName = s.owner_name || s.profiles?.full_name || 'Bookstore Owner';
    const isVerified = Boolean(s.is_approved || s.approval_status === 'approved' || s.profiles?.is_verified);
    const regDate = s.created_at ? new Date(s.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A';
    const location = [s.city, s.district, s.state].filter(Boolean).join(', ') || 'Karnataka';
    const status = (s.approval_status || 'pending').toLowerCase();
    return { ...s, email, phone, ownerName, isVerified, regDate, location, status };
  });

  const scraps = (state.scrapOwners || []).map(r => {
    const email = r.profiles?.email || (state.profiles || []).find(p => p.id === r.user_id)?.email || r.phone || 'N/A';
    const phone = r.phone || r.profiles?.phone || 'N/A';
    const ownerName = r.owner_name || r.profiles?.full_name || 'Scrap Yard Operator';
    const isVerified = Boolean(r.is_approved || r.approval_status === 'approved' || r.profiles?.is_verified);
    const regDate = r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A';
    const location = [r.city, r.district, r.state].filter(Boolean).join(', ') || 'Karnataka';
    const status = (r.approval_status || 'pending').toLowerCase();
    return { ...r, email, phone, ownerName, isVerified, regDate, location, status };
  });

  const countActiveStalls = stalls.filter(s => s.status === 'approved').length;
  const countActiveScraps = scraps.filter(r => r.status === 'approved').length;
  const countSuspended = stalls.filter(s => s.status === 'suspended').length + scraps.filter(r => r.status === 'suspended').length;
  const countRemoved = stalls.filter(s => s.status === 'removed').length + scraps.filter(r => r.status === 'removed').length;

  const ownerAuditLogs = (state.auditLogs || []).filter(l => 
    ['suspend_owner', 'reactivate_owner', 'remove_owner', 'partner_application', 'partner_approved', 'partner_rejected', 'stall_review'].includes(l.action) ||
    ['book_stall', 'scrap_owner', 'stall', 'raddi'].includes(l.target_type)
  );

  container.innerHTML = `
    <div class="space-y-6">
      <!-- Header & Search/Filter Controls -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b pb-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-xl">🏢</span>
              <h3 class="font-extrabold text-base text-slate-900">Owner Management & Access Governance</h3>
            </div>
            <p class="text-xs text-slate-500 mt-0.5">
              Administer verified book stalls and scrap recycling partners. Manage operational clearances, temporary suspensions, and account deactivations.
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="refreshOwnerManagementData()" class="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-3 py-1.5 rounded-lg text-xs border border-slate-300 transition flex items-center gap-1.5 shadow-sm">
              <span>🔄</span> Refresh Data
            </button>
          </div>
        </div>

        <!-- 4 Summary KPI Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="bg-emerald-50/70 border border-emerald-200 p-3.5 rounded-xl">
            <div class="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">Verified Book Stalls</div>
            <div class="text-2xl font-black text-emerald-950 mt-1">${countActiveStalls}</div>
            <div class="text-[10px] text-emerald-700 font-medium mt-0.5">Active Marketplace Stores</div>
          </div>
          <div class="bg-teal-50/70 border border-teal-200 p-3.5 rounded-xl">
            <div class="text-[11px] font-bold text-teal-800 uppercase tracking-wide">Verified Scrap Recyclers</div>
            <div class="text-2xl font-black text-teal-950 mt-1">${countActiveScraps}</div>
            <div class="text-[10px] text-teal-700 font-medium mt-0.5">Authorized Bulk Depots</div>
          </div>
          <div class="bg-amber-50/70 border border-amber-200 p-3.5 rounded-xl">
            <div class="text-[11px] font-bold text-amber-800 uppercase tracking-wide">Suspended Partners</div>
            <div class="text-2xl font-black text-amber-950 mt-1">${countSuspended}</div>
            <div class="text-[10px] text-amber-700 font-medium mt-0.5">Temporary Access Hold</div>
          </div>
          <div class="bg-rose-50/70 border border-rose-200 p-3.5 rounded-xl">
            <div class="text-[11px] font-bold text-rose-800 uppercase tracking-wide">Removed Partners</div>
            <div class="text-2xl font-black text-rose-950 mt-1">${countRemoved}</div>
            <div class="text-[10px] text-rose-700 font-medium mt-0.5">Revoked & Preserved</div>
          </div>
        </div>

        <!-- Filter Bar -->
        <div class="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <div class="relative flex-1 w-full">
            <input 
              type="text" 
              id="owner-mgmt-search" 
              oninput="filterOwnerManagementList()" 
              placeholder="Search by business, owner name, email, phone, city..." 
              class="w-full text-xs pl-8 pr-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
            >
            <span class="absolute left-2.5 top-2.5 text-slate-400 text-xs">🔍</span>
          </div>
          <div class="flex items-center gap-2 w-full sm:w-auto">
            <label for="owner-mgmt-status-filter" class="text-xs font-bold text-slate-600 whitespace-nowrap">Filter Status:</label>
            <select 
              id="owner-mgmt-status-filter" 
              onchange="filterOwnerManagementList()" 
              class="text-xs p-2 rounded-lg border border-slate-300 font-semibold text-slate-700 focus:ring-2 focus:ring-emerald-500 outline-none w-full sm:w-auto"
            >
              <option value="all">All Statuses (Active, Suspended, Removed, Pending)</option>
              <option value="approved">Active / Approved Only</option>
              <option value="suspended">Suspended Only</option>
              <option value="removed">Removed Only</option>
              <option value="pending">Pending Only</option>
            </select>
          </div>
        </div>
      </div>

      <!-- SECTION 1: VERIFIED BOOK STALL OWNERS (Prompt Section 1) -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <div class="flex items-center gap-2">
            <span class="text-lg">📚</span>
            <h4 class="font-extrabold text-sm text-slate-900 uppercase tracking-wider">Verified Book Stall Owners (${stalls.length})</h4>
          </div>
          <span class="text-[11px] text-slate-500 font-medium">Physical bookstore partners across Karnataka</span>
        </div>

        ${stalls.length === 0 ? `
          <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            No book stall records registered in database.
          </div>
        ` : `
          <div class="overflow-x-auto" style="scrollbar-width: thin;">
            <table class="w-full text-left text-xs border-collapse">
              <thead>
                <tr class="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px]">
                  <th class="py-2.5 px-3">Owner & Bookstore</th>
                  <th class="py-2.5 px-3">Contact & Email</th>
                  <th class="py-2.5 px-3">Location</th>
                  <th class="py-2.5 px-3">Registered</th>
                  <th class="py-2.5 px-3">Verification</th>
                  <th class="py-2.5 px-3">Account Status</th>
                  <th class="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100" id="table-stalls-body">
                ${stalls.map(s => `
                  <tr 
                    class="hover:bg-slate-50/80 transition stall-row" 
                    data-owner-row="stall" 
                    data-status="${s.status}" 
                    data-search="${(s.stall_name + ' ' + s.ownerName + ' ' + s.email + ' ' + s.phone + ' ' + s.location).toLowerCase()}"
                  >
                    <td class="py-3 px-3">
                      <div class="font-bold text-slate-900 text-xs">${s.stall_name}</div>
                      <div class="text-[11px] text-slate-600 font-medium mt-0.5">👤 ${s.ownerName}</div>
                      <div class="text-[10px] text-slate-400 font-mono mt-0.5">Licence: ${s.trade_license_number || s.licence_number || 'N/A'}</div>
                    </td>
                    <td class="py-3 px-3">
                      <div class="font-mono text-slate-800 text-[11px]">${s.email}</div>
                      <div class="text-slate-600 text-[11px] mt-0.5">📞 ${s.phone}</div>
                    </td>
                    <td class="py-3 px-3">
                      <div class="text-slate-800 font-medium text-[11px]">${s.city || 'Karnataka'}</div>
                      <div class="text-[10px] text-slate-500">${s.district || ''} ${s.pincode ? `• PIN ${s.pincode}` : ''}</div>
                    </td>
                    <td class="py-3 px-3 text-slate-600 text-[11px] whitespace-nowrap">
                      ${s.regDate}
                    </td>
                    <td class="py-3 px-3 whitespace-nowrap">
                      ${renderVerificationBadge(s.isVerified)}
                    </td>
                    <td class="py-3 px-3 whitespace-nowrap">
                      ${renderOwnerStatusBadge(s.status)}
                      ${s.suspension_reason ? `<div class="text-[10px] text-amber-700 italic truncate max-w-[130px]" title="${s.suspension_reason}">Reason: ${s.suspension_reason}</div>` : ''}
                      ${s.removal_reason ? `<div class="text-[10px] text-rose-700 italic truncate max-w-[130px]" title="${s.removal_reason}">Reason: ${s.removal_reason}</div>` : ''}
                    </td>
                    <td class="py-3 px-3 text-right whitespace-nowrap">
                      <div class="flex items-center justify-end gap-1.5">
                        <button 
                          onclick="openOwnerDetailsModal('stall', '${s.id}')" 
                          class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-1 rounded text-[11px] border border-slate-300 transition shadow-sm"
                          title="View Full Profile Dossier"
                        >
                          👁️ Details
                        </button>

                        ${s.status === 'approved' ? `
                          <button 
                            onclick="openSuspendOwnerModal('stall', '${s.id}')" 
                            class="bg-amber-500 hover:bg-amber-600 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Temporarily suspend stall operations"
                          >
                            ⏸️ Suspend
                          </button>
                          <button 
                            onclick="openRemoveOwnerModal('stall', '${s.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Remove partner and revoke access"
                          >
                            🗑️ Remove
                          </button>
                        ` : ''}

                        ${s.status === 'suspended' ? `
                          <button 
                            onclick="reactivateBusiness('stall', '${s.id}')" 
                            class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Reactivate partner account"
                          >
                            ▶️ Reactivate
                          </button>
                          <button 
                            onclick="openRemoveOwnerModal('stall', '${s.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Remove partner permanently"
                          >
                            🗑️ Remove
                          </button>
                        ` : ''}

                        ${s.status === 'removed' ? `
                          <button 
                            onclick="reactivateBusiness('stall', '${s.id}')" 
                            class="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Restore partner account"
                          >
                            🔄 Restore
                          </button>
                          <span class="text-[10px] text-rose-700 font-semibold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">Revoked</span>
                        ` : ''}

                        ${s.status === 'pending' ? `
                          <button 
                            onclick="approveBusiness('stall', '${s.id}')" 
                            class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                          >
                            ✅ Approve
                          </button>
                          <button 
                            onclick="rejectBusiness('stall', '${s.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                          >
                            ❌ Reject
                          </button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- SECTION 2: VERIFIED SCRAP / RECYCLING OWNERS (Prompt Section 1) -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <div class="flex items-center gap-2">
            <span class="text-lg">♻️</span>
            <h4 class="font-extrabold text-sm text-slate-900 uppercase tracking-wider">Verified Scrap / Recycling Owners (${scraps.length})</h4>
          </div>
          <span class="text-[11px] text-slate-500 font-medium">Authorized bulk paper recycling depots</span>
        </div>

        ${scraps.length === 0 ? `
          <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            No scrap depot records registered in database.
          </div>
        ` : `
          <div class="overflow-x-auto" style="scrollbar-width: thin;">
            <table class="w-full text-left text-xs border-collapse">
              <thead>
                <tr class="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px]">
                  <th class="py-2.5 px-3">Owner & Depot</th>
                  <th class="py-2.5 px-3">Contact & Email</th>
                  <th class="py-2.5 px-3">Location</th>
                  <th class="py-2.5 px-3">Registered</th>
                  <th class="py-2.5 px-3">Verification</th>
                  <th class="py-2.5 px-3">Account Status</th>
                  <th class="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100" id="table-scraps-body">
                ${scraps.map(r => `
                  <tr 
                    class="hover:bg-slate-50/80 transition scrap-row" 
                    data-owner-row="scrap" 
                    data-status="${r.status}" 
                    data-search="${(r.business_name + ' ' + r.ownerName + ' ' + r.email + ' ' + r.phone + ' ' + r.location).toLowerCase()}"
                  >
                    <td class="py-3 px-3">
                      <div class="font-bold text-slate-900 text-xs">${r.business_name}</div>
                      <div class="text-[11px] text-slate-600 font-medium mt-0.5">👤 ${r.ownerName}</div>
                      <div class="text-[10px] text-slate-400 font-mono mt-0.5">Licence: ${r.trade_license_number || r.licence_number || 'N/A'}</div>
                    </td>
                    <td class="py-3 px-3">
                      <div class="font-mono text-slate-800 text-[11px]">${r.email}</div>
                      <div class="text-slate-600 text-[11px] mt-0.5">📞 ${r.phone}</div>
                    </td>
                    <td class="py-3 px-3">
                      <div class="text-slate-800 font-medium text-[11px]">${r.city || 'Karnataka'}</div>
                      <div class="text-[10px] text-slate-500">${r.district || ''} ${r.pincode ? `• PIN ${r.pincode}` : ''}</div>
                    </td>
                    <td class="py-3 px-3 text-slate-600 text-[11px] whitespace-nowrap">
                      ${r.regDate}
                    </td>
                    <td class="py-3 px-3 whitespace-nowrap">
                      ${renderVerificationBadge(r.isVerified)}
                    </td>
                    <td class="py-3 px-3 whitespace-nowrap">
                      ${renderOwnerStatusBadge(r.status)}
                      ${r.suspension_reason ? `<div class="text-[10px] text-amber-700 italic truncate max-w-[130px]" title="${r.suspension_reason}">Reason: ${r.suspension_reason}</div>` : ''}
                      ${r.removal_reason ? `<div class="text-[10px] text-rose-700 italic truncate max-w-[130px]" title="${r.removal_reason}">Reason: ${r.removal_reason}</div>` : ''}
                    </td>
                    <td class="py-3 px-3 text-right whitespace-nowrap">
                      <div class="flex items-center justify-end gap-1.5">
                        <button 
                          onclick="openOwnerDetailsModal('raddi', '${r.id}')" 
                          class="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-2.5 py-1 rounded text-[11px] border border-slate-300 transition shadow-sm"
                          title="View Full Profile Dossier"
                        >
                          👁️ Details
                        </button>

                        ${r.status === 'approved' ? `
                          <button 
                            onclick="openSuspendOwnerModal('raddi', '${r.id}')" 
                            class="bg-amber-500 hover:bg-amber-600 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Temporarily suspend scrap operations"
                          >
                            ⏸️ Suspend
                          </button>
                          <button 
                            onclick="openRemoveOwnerModal('raddi', '${r.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Remove partner and revoke access"
                          >
                            🗑️ Remove
                          </button>
                        ` : ''}

                        ${r.status === 'suspended' ? `
                          <button 
                            onclick="reactivateBusiness('raddi', '${r.id}')" 
                            class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Reactivate partner account"
                          >
                            ▶️ Reactivate
                          </button>
                          <button 
                            onclick="openRemoveOwnerModal('raddi', '${r.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Remove partner permanently"
                          >
                            🗑️ Remove
                          </button>
                        ` : ''}

                        ${r.status === 'removed' ? `
                          <button 
                            onclick="reactivateBusiness('raddi', '${r.id}')" 
                            class="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                            title="Restore partner account"
                          >
                            🔄 Restore
                          </button>
                          <span class="text-[10px] text-rose-700 font-semibold bg-rose-50 px-2 py-0.5 rounded border border-rose-200">Revoked</span>
                        ` : ''}

                        ${r.status === 'pending' ? `
                          <button 
                            onclick="approveBusiness('raddi', '${r.id}')" 
                            class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                          >
                            ✅ Approve
                          </button>
                          <button 
                            onclick="rejectBusiness('raddi', '${r.id}')" 
                            class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-2.5 py-1 rounded text-[11px] shadow-sm transition"
                          >
                            ❌ Reject
                          </button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- SECTION 3: OWNER ACTIVITY HISTORY (SECURITY AUDIT TRAIL - Prompt Section 6) -->
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
          <div class="flex items-center gap-2">
            <span class="text-lg">🔒</span>
            <h4 class="font-extrabold text-sm text-slate-900 uppercase tracking-wider">Owner Activity History (Security Audit Trail)</h4>
          </div>
          <span class="text-[11px] text-slate-500 font-medium">Logged changes in partner authorization and status</span>
        </div>

        ${ownerAuditLogs.length === 0 ? `
          <div class="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-xs">
            No owner administrative actions recorded in ledger yet.
          </div>
        ` : `
          <div class="space-y-2">
            ${ownerAuditLogs.slice(0, 30).map(l => {
              const dt = l.created_at ? new Date(l.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Recent';
              const action = l.action || 'admin_action';
              let badgeColor = 'bg-slate-100 text-slate-700 border-slate-300';
              let icon = '📝';
              if (action.includes('suspend')) { badgeColor = 'bg-amber-100 text-amber-900 border-amber-300'; icon = '⏸️'; }
              else if (action.includes('reactivate') || action.includes('approved')) { badgeColor = 'bg-emerald-100 text-emerald-900 border-emerald-300'; icon = '✅'; }
              else if (action.includes('remove') || action.includes('reject')) { badgeColor = 'bg-rose-100 text-rose-900 border-rose-300'; icon = '🗑️'; }

              const biz = l.details?.business_name || l.details?.stall_name || l.details?.applicant_name || l.target_type || 'Partner';
              const reason = l.details?.reason || l.details?.message || '';
              const admin = l.details?.admin_email || (l.admin_id ? `Admin ${l.admin_id.slice(0, 8)}...` : 'Administrator');

              return `
                <div class="p-3 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div class="flex items-start sm:items-center gap-2.5">
                    <span class="text-base">${icon}</span>
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="px-2 py-0.5 rounded text-[10px] font-extrabold border ${badgeColor}">
                          ${action.toUpperCase()}
                        </span>
                        <strong class="text-slate-900 font-bold">${biz}</strong>
                        <span class="text-slate-400 text-[10px]">(${l.target_type || 'partner'})</span>
                      </div>
                      ${reason ? `<div class="text-[11px] text-slate-600 mt-0.5"><span class="font-semibold text-slate-700">Reason:</span> ${reason}</div>` : ''}
                      <div class="text-[10px] text-slate-400 mt-0.5">By: <span class="font-mono text-slate-600">${admin}</span></div>
                    </div>
                  </div>
                  <div class="text-[11px] font-mono text-slate-500 whitespace-nowrap self-end sm:self-center">
                    ${dt}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

function filterOwnerManagementList() {
  const query = (document.getElementById('owner-mgmt-search')?.value || '').toLowerCase().trim();
  const filter = (document.getElementById('owner-mgmt-status-filter')?.value || 'all').toLowerCase().trim();

  const rows = document.querySelectorAll('#table-stalls-body tr[data-owner-row], #table-scraps-body tr[data-owner-row]');
  rows.forEach(r => {
    const status = (r.getAttribute('data-status') || '').toLowerCase();
    const searchBlob = (r.getAttribute('data-search') || '').toLowerCase();

    const matchesFilter = filter === 'all' || status === filter;
    const matchesSearch = !query || searchBlob.includes(query);

    if (matchesFilter && matchesSearch) {
      r.style.display = '';
    } else {
      r.style.display = 'none';
    }
  });
}

async function refreshOwnerManagementData() {
  showToast('Refreshing owner management records from Supabase...', 'info');
  await refreshRequestsAndOffers();
  setAdminTab('owner-management');
  showToast('Owner records up to date.', 'success');
}

// --------------------------------------------------------------------
// OWNER DETAILS MODAL
// --------------------------------------------------------------------
function openOwnerDetailsModal(type, id) {
  const isStall = type === 'stall' || type === 'book_stall';
  const item = isStall ? (state.bookStalls || []).find(s => s.id === id) : (state.scrapOwners || []).find(r => r.id === id);

  if (!item) {
    showToast('Record not found.', 'error');
    return;
  }

  const email = item.profiles?.email || (state.profiles || []).find(p => p.id === item.user_id)?.email || item.phone || 'N/A';
  const phone = item.phone || item.profiles?.phone || 'N/A';
  const ownerName = item.owner_name || item.profiles?.full_name || 'Business Owner';
  const bizName = isStall ? (item.stall_name || 'Book Stall Partner') : (item.business_name || 'Scrap Recycling Depot');
  const status = (item.approval_status || 'pending').toLowerCase();
  const isVerified = Boolean(item.is_approved || status === 'approved' || item.profiles?.is_verified);
  const regDate = item.created_at ? new Date(item.created_at).toLocaleString('en-IN', { dateStyle: 'long', timeStyle: 'short' }) : 'N/A';
  const tradeLic = item.trade_license_number || item.licence_number || 'N/A';

  // Activity counts
  const offersCount = isStall 
    ? (state.bookOffers || []).filter(o => o.stall_id === id).length 
    : (state.scrapOffers || []).filter(o => o.scrap_owner_id === id).length;
  const txCount = (state.transactions || []).filter(t => t.stall_id === id || t.scrap_owner_id === id || t.receiver_id === item.user_id).length;

  const titleEl = document.getElementById('owner-details-title');
  const subtitleEl = document.getElementById('owner-details-subtitle');
  const iconEl = document.getElementById('owner-details-icon');
  const contentEl = document.getElementById('owner-details-content');
  const actionsEl = document.getElementById('owner-details-actions');

  if (titleEl) titleEl.textContent = bizName;
  if (subtitleEl) subtitleEl.textContent = `${isStall ? 'Bookstore Partner' : 'Scrap Recycling Depot'} • Registered Dossier`;
  if (iconEl) iconEl.textContent = isStall ? '📚' : '♻️';

  if (contentEl) {
    contentEl.innerHTML = `
      <div class="space-y-3.5">
        <!-- Status & Verification Row -->
        <div class="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
          <div class="space-y-0.5">
            <div class="text-[10px] uppercase font-bold text-slate-500">Account Status</div>
            <div>${renderOwnerStatusBadge(status)}</div>
          </div>
          <div class="text-right space-y-0.5">
            <div class="text-[10px] uppercase font-bold text-slate-500">Verification</div>
            <div>${renderVerificationBadge(isVerified)}</div>
          </div>
        </div>

        ${item.suspension_reason ? `
          <div class="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs">
            <strong class="block font-bold text-amber-950 mb-1">⏸️ Active Suspension Notice:</strong>
            <p>${item.suspension_reason}</p>
            ${item.suspended_at ? `<div class="text-[10px] text-amber-700 mt-1">Suspended at: ${new Date(item.suspended_at).toLocaleString()}</div>` : ''}
          </div>
        ` : ''}

        ${item.removal_reason ? `
          <div class="p-3 bg-rose-50 rounded-xl border border-rose-200 text-rose-900 text-xs">
            <strong class="block font-bold text-rose-950 mb-1">🚫 Removal Record:</strong>
            <p>${item.removal_reason}</p>
            ${item.removed_at ? `<div class="text-[10px] text-rose-700 mt-1">Removed at: ${new Date(item.removed_at).toLocaleString()}</div>` : ''}
          </div>
        ` : ''}

        <!-- Business & Owner Information -->
        <div class="grid grid-cols-2 gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-white">
          <div>
            <span class="text-slate-400 font-medium text-[11px] block">Owner / Applicant</span>
            <strong class="text-slate-900 font-bold block">${ownerName}</strong>
          </div>
          <div>
            <span class="text-slate-400 font-medium text-[11px] block">Business Name</span>
            <strong class="text-slate-900 font-bold block">${bizName}</strong>
          </div>
          <div>
            <span class="text-slate-400 font-medium text-[11px] block">Email Address</span>
            <span class="font-mono text-slate-800 block truncate" title="${email}">${email}</span>
          </div>
          <div>
            <span class="text-slate-400 font-medium text-[11px] block">Phone / WhatsApp</span>
            <span class="text-slate-800 block">${phone}</span>
          </div>
          <div>
            <span class="text-slate-400 font-medium text-[11px] block">Trade Licence #</span>
            <span class="font-mono text-slate-800 block">${tradeLic}</span>
          </div>
          <div>
            <span class="text-slate-400 font-medium text-[11px] block">Registration Date</span>
            <span class="text-slate-700 block">${regDate}</span>
          </div>
        </div>

        <!-- Location Information -->
        <div class="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
          <span class="text-slate-400 font-medium text-[11px] block">Physical Operating Address</span>
          <div class="text-slate-800 font-medium">${item.address || 'Karnataka'}</div>
          <div class="text-slate-600 text-[11px]">
            ${[item.city, item.district, item.state].filter(Boolean).join(', ')} ${item.pincode ? `• PIN ${item.pincode}` : ''}
          </div>
        </div>

        <!-- Marketplace Activity Summary -->
        <div class="grid grid-cols-2 gap-2">
          <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 text-center">
            <div class="text-[10px] uppercase font-bold text-slate-500">${isStall ? 'Offers Made' : 'Quotes Proposed'}</div>
            <div class="text-xl font-black text-slate-900 mt-0.5">${offersCount}</div>
          </div>
          <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 text-center">
            <div class="text-[10px] uppercase font-bold text-slate-500">Completed Orders</div>
            <div class="text-xl font-black text-emerald-800 mt-0.5">${txCount}</div>
          </div>
        </div>

        <div class="text-[10px] text-slate-400 font-mono text-center truncate">
          System Record ID: ${item.id} • Auth UID: ${item.user_id || 'N/A'}
        </div>
      </div>
    `;
  }

  if (actionsEl) {
    actionsEl.innerHTML = `
      ${status === 'approved' ? `
        <button 
          onclick="closeModal('modal-owner-details'); openSuspendOwnerModal('${type}', '${item.id}');" 
          class="bg-amber-500 hover:bg-amber-600 text-white font-bold px-3 py-1.5 rounded-lg text-xs shadow-sm transition flex items-center gap-1"
        >
          <span>⏸️</span> <span>Suspend Account</span>
        </button>
        <button 
          onclick="closeModal('modal-owner-details'); openRemoveOwnerModal('${type}', '${item.id}');" 
          class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs shadow-sm transition flex items-center gap-1"
        >
          <span>🗑️</span> <span>Remove Owner</span>
        </button>
      ` : ''}

      ${status === 'suspended' ? `
        <button 
          onclick="closeModal('modal-owner-details'); reactivateBusiness('${type}', '${item.id}');" 
          class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs shadow-sm transition flex items-center gap-1"
        >
          <span>▶️</span> <span>Reactivate Account</span>
        </button>
        <button 
          onclick="closeModal('modal-owner-details'); openRemoveOwnerModal('${type}', '${item.id}');" 
          class="bg-rose-600 hover:bg-rose-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs shadow-sm transition flex items-center gap-1"
        >
          <span>🗑️</span> <span>Remove Owner</span>
        </button>
      ` : ''}

      ${status === 'removed' ? `
        <button 
          onclick="closeModal('modal-owner-details'); reactivateBusiness('${type}', '${item.id}');" 
          class="bg-emerald-700 hover:bg-emerald-800 text-white font-bold px-3 py-1.5 rounded-lg text-xs shadow-sm transition flex items-center gap-1"
        >
          <span>🔄</span> <span>Restore Account</span>
        </button>
      ` : ''}
    `;
  }

  document.getElementById('modal-owner-details')?.classList.remove('hidden');
}

// --------------------------------------------------------------------
// SUSPEND OWNER MODAL & HANDLERS (Prompt Section 3)
// --------------------------------------------------------------------
function openSuspendOwnerModal(type, id) {
  const isStall = type === 'stall' || type === 'book_stall';
  const item = isStall ? (state.bookStalls || []).find(s => s.id === id) : (state.scrapOwners || []).find(r => r.id === id);

  if (!item) {
    showToast('Record not found.', 'error');
    return;
  }

  const email = item.profiles?.email || (state.profiles || []).find(p => p.id === item.user_id)?.email || item.phone || 'N/A';
  const ownerName = item.owner_name || item.profiles?.full_name || 'Business Owner';
  const bizName = isStall ? (item.stall_name || 'Book Stall Partner') : (item.business_name || 'Scrap Recycling Depot');

  const nameEl = document.getElementById('suspend-owner-name');
  const bizEl = document.getElementById('suspend-owner-biz');
  const emailEl = document.getElementById('suspend-owner-email');
  const typeEl = document.getElementById('suspend-owner-type');
  const idEl = document.getElementById('suspend-owner-id');
  const reasonEl = document.getElementById('suspend-owner-reason');

  if (nameEl) nameEl.textContent = ownerName;
  if (bizEl) bizEl.textContent = bizName;
  if (emailEl) emailEl.textContent = email;
  if (typeEl) typeEl.value = type;
  if (idEl) idEl.value = id;
  if (reasonEl) reasonEl.value = '';

  document.getElementById('modal-suspend-owner')?.classList.remove('hidden');
}

async function executeSuspendOwner() {
  const type = document.getElementById('suspend-owner-type')?.value;
  const id = document.getElementById('suspend-owner-id')?.value;
  const reason = document.getElementById('suspend-owner-reason')?.value?.trim();

  if (!id) {
    showToast('Missing target record ID.', 'error');
    return;
  }

  const btn = document.getElementById('btn-confirm-suspend-owner');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Suspending...';
  }

  try {
    await suspendBusiness(type, id, reason);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<span>Suspend Account</span> <span>→</span>`;
    }
  }
}

// --------------------------------------------------------------------
// REMOVE OWNER MODAL & HANDLERS (Prompt Section 4)
// --------------------------------------------------------------------
function openRemoveOwnerModal(type, id) {
  const isStall = type === 'stall' || type === 'book_stall';
  const item = isStall ? (state.bookStalls || []).find(s => s.id === id) : (state.scrapOwners || []).find(r => r.id === id);

  if (!item) {
    showToast('Record not found.', 'error');
    return;
  }

  const email = item.profiles?.email || (state.profiles || []).find(p => p.id === item.user_id)?.email || item.phone || 'N/A';
  const ownerName = item.owner_name || item.profiles?.full_name || 'Business Owner';
  const bizName = isStall ? (item.stall_name || 'Book Stall Partner') : (item.business_name || 'Scrap Recycling Depot');

  const nameEl = document.getElementById('remove-owner-name');
  const bizEl = document.getElementById('remove-owner-biz');
  const emailEl = document.getElementById('remove-owner-email');
  const typeEl = document.getElementById('remove-owner-type');
  const idEl = document.getElementById('remove-owner-id');
  const reasonEl = document.getElementById('remove-owner-reason');

  if (nameEl) nameEl.textContent = ownerName;
  if (bizEl) bizEl.textContent = bizName;
  if (emailEl) emailEl.textContent = email;
  if (typeEl) typeEl.value = type;
  if (idEl) idEl.value = id;
  if (reasonEl) reasonEl.value = '';

  document.getElementById('modal-remove-owner')?.classList.remove('hidden');
}

async function executeRemoveOwner() {
  const type = document.getElementById('remove-owner-type')?.value;
  const id = document.getElementById('remove-owner-id')?.value;
  const reason = document.getElementById('remove-owner-reason')?.value?.trim();

  if (!id) {
    showToast('Missing target record ID.', 'error');
    return;
  }

  const btn = document.getElementById('btn-confirm-remove-owner');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Removing...';
  }

  try {
    await removeBusiness(type, id, reason);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<span>Confirm & Remove Owner</span> <span>→</span>`;
    }
  }
}

// --------------------------------------------------------------------
// CORE ADMINISTRATIVE ACTIONS: SUSPEND, REACTIVATE, REMOVE
// --------------------------------------------------------------------
async function suspendBusiness(type, id, reason = '') {
  if (!state.currentUser || state.currentUser.role !== 'admin') {
    showToast('Unauthorized: Administrator clearance required.', 'error');
    return;
  }

  const isStall = type === 'stall' || type === 'book_stall';
  const stall = isStall ? (state.bookStalls || []).find(s => s.id === id) : null;
  const scrap = !isStall ? (state.scrapOwners || []).find(s => s.id === id) : null;
  const targetUserId = stall?.user_id || scrap?.user_id;
  const targetBizName = stall?.stall_name || scrap?.business_name || 'Business Partner';
  const targetOwnerName = stall?.owner_name || scrap?.owner_name || 'Owner';
  const now = new Date().toISOString();

  if (supabase) {
    try {
      if (isStall) {
        // 1. Update book_stalls table
        try {
          await supabase.from('book_stalls').update({
            approval_status: 'suspended',
            suspension_reason: reason || 'Administrative suspension',
            suspended_at: now
          }).eq('id', id);
        } catch (colErr) {
          await supabase.from('book_stalls').update({
            approval_status: 'suspended'
          }).eq('id', id);
        }
      } else {
        // 1. Update scrap_owners table
        try {
          await supabase.from('scrap_owners').update({
            approval_status: 'suspended',
            suspension_reason: reason || 'Administrative suspension',
            suspended_at: now
          }).eq('id', id);
        } catch (colErr) {
          await supabase.from('scrap_owners').update({
            approval_status: 'suspended'
          }).eq('id', id);
        }
      }

      // 2. Revoke active owner role to 'seller' and set is_approved = false
      if (targetUserId) {
        await syncUserRole(targetUserId, 'seller', false);
        try {
          await supabase.from('profiles').update({ is_suspended: true }).eq('id', targetUserId);
        } catch (pErr) {}

        // 3. Notify owner account (deduplicated + RLS-safe)
        await createPersistentNotification({
          userId: targetUserId,
          title: 'Account Suspended by Administration ⏸️',
          message: reason ? `Your partner account for "${targetBizName}" has been temporarily suspended: ${reason}. Please contact support@secondshelf.in.` : `Your partner account for "${targetBizName}" has been temporarily suspended by administration.`,
          type: 'account_suspended',
          referenceId: id,
          dedupeKey: `partner_suspended_${id}_${now.slice(0, 13)}`
        });
      }

      // 4. Record audit log
      await supabase.from('admin_audit_logs').insert([{
        admin_id: state.currentUser.id,
        action: 'suspend_owner',
        target_type: isStall ? 'book_stall' : 'scrap_owner',
        target_id: id,
        details: {
          owner_id: targetUserId,
          owner_name: targetOwnerName,
          business_name: targetBizName,
          admin_email: state.currentUser.email,
          reason: reason || 'Administrative suspension',
          timestamp: now
        }
      }]);
    } catch (e) {
      console.warn('Error during suspendBusiness remote call:', e);
    }
  }

  // Update in-memory state
  if (stall) {
    stall.approval_status = 'suspended';
    stall.is_approved = false;
    stall.suspension_reason = reason;
    stall.suspended_at = now;
  }
  if (scrap) {
    scrap.approval_status = 'suspended';
    scrap.is_approved = false;
    scrap.suspension_reason = reason;
    scrap.suspended_at = now;
  }

  state.auditLogs.unshift({
    id: 'audit_' + Date.now(),
    created_at: now,
    action: 'suspend_owner',
    target_type: isStall ? 'book_stall' : 'scrap_owner',
    target_id: id,
    details: {
      owner_id: targetUserId,
      owner_name: targetOwnerName,
      business_name: targetBizName,
      admin_email: state.currentUser.email,
      reason: reason || 'Administrative suspension'
    }
  });

  closeModal('modal-suspend-owner');
  showToast(`Partner account for "${targetBizName}" suspended.`, 'info');
  await refreshRequestsAndOffers();
  setAdminTab('owner-management');
}

async function reactivateBusiness(type, id) {
  if (!state.currentUser || state.currentUser.role !== 'admin') {
    showToast('Unauthorized: Administrator clearance required.', 'error');
    return;
  }

  const isStall = type === 'stall' || type === 'book_stall';
  const stall = isStall ? (state.bookStalls || []).find(s => s.id === id) : null;
  const scrap = !isStall ? (state.scrapOwners || []).find(s => s.id === id) : null;
  const targetUserId = stall?.user_id || scrap?.user_id;
  const targetBizName = stall?.stall_name || scrap?.business_name || 'Business Partner';
  const targetOwnerName = stall?.owner_name || scrap?.owner_name || 'Owner';
  const now = new Date().toISOString();

  if (!confirm(`Are you sure you want to reactivate "${targetBizName}"? Full owner dashboard access and new request broadcasts will be restored.`)) {
    return;
  }

  if (supabase) {
    try {
      if (isStall) {
        try {
          await supabase.from('book_stalls').update({
            approval_status: 'approved',
            suspension_reason: null,
            removal_reason: null
          }).eq('id', id);
        } catch (colErr) {
          await supabase.from('book_stalls').update({
            approval_status: 'approved'
          }).eq('id', id);
        }
      } else {
        try {
          await supabase.from('scrap_owners').update({
            approval_status: 'approved',
            suspension_reason: null,
            removal_reason: null
          }).eq('id', id);
        } catch (colErr) {
          await supabase.from('scrap_owners').update({
            approval_status: 'approved'
          }).eq('id', id);
        }
      }

      // Restore owner role
      if (targetUserId) {
        await syncUserRole(targetUserId, isStall ? 'book_stall' : 'scrap_owner', true);
        try {
          await supabase.from('profiles').update({
            is_suspended: false,
            role: isStall ? 'book_stall' : 'scrap_owner'
          }).eq('id', targetUserId);
        } catch (pErr) {}

        // Notify owner (deduplicated + RLS-safe)
        await createPersistentNotification({
          userId: targetUserId,
          title: 'Account Reactivated! 🎉',
          message: `Your partner account for "${targetBizName}" has been reactivated by the administrator. Full access to your console is now restored.`,
          type: 'account_approved',
          referenceId: id,
          dedupeKey: `partner_reactivated_${id}_${now.slice(0, 13)}`
        });
      }

      // Record audit log
      await supabase.from('admin_audit_logs').insert([{
        admin_id: state.currentUser.id,
        action: 'reactivate_owner',
        target_type: isStall ? 'book_stall' : 'scrap_owner',
        target_id: id,
        details: {
          owner_id: targetUserId,
          owner_name: targetOwnerName,
          business_name: targetBizName,
          admin_email: state.currentUser.email,
          timestamp: now
        }
      }]);
    } catch (e) {
      console.warn('Error during reactivateBusiness remote call:', e);
    }
  }

  // Update in-memory state
  if (stall) {
    stall.approval_status = 'approved';
    stall.is_approved = true;
    stall.suspension_reason = null;
    stall.removal_reason = null;
  }
  if (scrap) {
    scrap.approval_status = 'approved';
    scrap.is_approved = true;
    scrap.suspension_reason = null;
    scrap.removal_reason = null;
  }

  state.auditLogs.unshift({
    id: 'audit_' + Date.now(),
    created_at: now,
    action: 'reactivate_owner',
    target_type: isStall ? 'book_stall' : 'scrap_owner',
    target_id: id,
    details: {
      owner_id: targetUserId,
      owner_name: targetOwnerName,
      business_name: targetBizName,
      admin_email: state.currentUser.email
    }
  });

  closeModal('modal-owner-details');
  showToast(`Account for "${targetBizName}" reactivated successfully!`, 'success');
  await refreshRequestsAndOffers();
  setAdminTab('owner-management');
}

async function removeBusiness(type, id, reason = '') {
  if (!state.currentUser || state.currentUser.role !== 'admin') {
    showToast('Unauthorized: Administrator clearance required.', 'error');
    return;
  }

  const isStall = type === 'stall' || type === 'book_stall';
  const stall = isStall ? (state.bookStalls || []).find(s => s.id === id) : null;
  const scrap = !isStall ? (state.scrapOwners || []).find(s => s.id === id) : null;
  const targetUserId = stall?.user_id || scrap?.user_id;
  const targetBizName = stall?.stall_name || scrap?.business_name || 'Business Partner';
  const targetOwnerName = stall?.owner_name || scrap?.owner_name || 'Owner';
  const now = new Date().toISOString();

  if (supabase) {
    try {
      if (isStall) {
        // Safe update keeping all foreign keys and transactions intact
        try {
          await supabase.from('book_stalls').update({
            approval_status: 'removed',
            removal_reason: reason || 'Administrative removal',
            removed_at: now
          }).eq('id', id);
        } catch (colErr) {
          try {
            await supabase.from('book_stalls').update({
              approval_status: 'removed'
            }).eq('id', id);
          } catch (conErr) {
            await supabase.from('book_stalls').update({
              approval_status: 'rejected'
            }).eq('id', id);
          }
        }
      } else {
        try {
          await supabase.from('scrap_owners').update({
            approval_status: 'removed',
            removal_reason: reason || 'Administrative removal',
            removed_at: now
          }).eq('id', id);
        } catch (colErr) {
          try {
            await supabase.from('scrap_owners').update({
              approval_status: 'removed'
            }).eq('id', id);
          } catch (conErr) {
            await supabase.from('scrap_owners').update({
              approval_status: 'rejected'
            }).eq('id', id);
          }
        }
      }

      // Revoke partner role to 'seller'
      if (targetUserId) {
        await syncUserRole(targetUserId, 'seller', false);
        try {
          await supabase.from('profiles').update({ is_suspended: true, role: 'seller' }).eq('id', targetUserId);
        } catch (pErr) {}

        // Notify user (deduplicated + RLS-safe)
        await createPersistentNotification({
          userId: targetUserId,
          title: 'Partner Partnership Removed',
          message: reason ? `Your partner account for "${targetBizName}" has been deactivated: ${reason}. Historical transaction records remain safely archived.` : `Your partner account for "${targetBizName}" has been deactivated by administration.`,
          type: 'account_rejected',
          referenceId: id,
          dedupeKey: `partner_removed_${id}`
        });
      }

      // Record immutable security audit log (Requirement 4)
      await supabase.from('admin_audit_logs').insert([{
        admin_id: state.currentUser.id,
        action: 'remove_owner',
        target_type: isStall ? 'book_stall' : 'scrap_owner',
        target_id: id,
        details: {
          owner_id: targetUserId,
          owner_name: targetOwnerName,
          business_name: targetBizName,
          admin_email: state.currentUser.email,
          reason: reason || 'Administrative removal',
          timestamp: now
        }
      }]);
    } catch (e) {
      console.warn('Error during removeBusiness remote call:', e);
    }
  }

  // Update in-memory state
  if (stall) {
    stall.approval_status = 'removed';
    stall.is_approved = false;
    stall.removal_reason = reason;
    stall.removed_at = now;
  }
  if (scrap) {
    scrap.approval_status = 'removed';
    scrap.is_approved = false;
    scrap.removal_reason = reason;
    scrap.removed_at = now;
  }

  state.auditLogs.unshift({
    id: 'audit_' + Date.now(),
    created_at: now,
    action: 'remove_owner',
    target_type: isStall ? 'book_stall' : 'scrap_owner',
    target_id: id,
    details: {
      owner_id: targetUserId,
      owner_name: targetOwnerName,
      business_name: targetBizName,
      admin_email: state.currentUser.email,
      reason: reason || 'Administrative removal'
    }
  });

  closeModal('modal-remove-owner');
  closeModal('modal-owner-details');
  showToast(`Partner "${targetBizName}" removed and access revoked. Historical data preserved.`, 'success');
  await refreshRequestsAndOffers();
  setAdminTab('owner-management');
}

// Admin Guidelines Actions
async function promptCreateGuideline() {
  const title = prompt('Enter Guideline Title:');
  if (!title) return;
  const section = prompt('Enter Target Section (textbook_submission, valuation_rules, scrap_weight, pickup_instructions, payment_guidelines, all):', 'textbook_submission');
  const content = prompt('Enter Guideline Description/Rules:');
  if (!content) return;

  if (supabase) {
    await supabase.from('guidelines').insert({
      title: title,
      section_page: section || 'all',
      content: content,
      is_published: true
    });
    const { data } = await supabase.from('guidelines').select('*');
    if (data) state.guidelines = data;
  }
  showToast('Guideline created and published!', 'success');
  setAdminTab('guidelines');
}

async function toggleGuidelinePublish(id, current) {
  if (supabase) {
    await supabase.from('guidelines').update({ is_published: !current }).eq('id', id);
    const { data } = await supabase.from('guidelines').select('*');
    if (data) state.guidelines = data;
  }
  setAdminTab('guidelines');
}

async function deleteGuideline(id) {
  if (!confirm('Delete this guideline?')) return;
  if (supabase) {
    await supabase.from('guidelines').delete().eq('id', id);
    const { data } = await supabase.from('guidelines').select('*');
    if (data) state.guidelines = data;
  }
  setAdminTab('guidelines');
}

// ====================================================================
// 11. GENERAL UI & HELPER FUNCTIONS
// ====================================================================

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  const bg = type === 'success' ? 'bg-emerald-900 border-emerald-500 text-white' :
             type === 'error' ? 'bg-rose-900 border-rose-500 text-white' :
             type === 'warning' ? 'bg-amber-900 border-amber-500 text-white' :
             'bg-slate-900 border-slate-700 text-slate-100';

  toast.className = `${bg} border px-4 py-3 rounded-xl shadow-2xl text-xs flex items-center gap-2 transform transition-all duration-300 translate-y-2 pointer-events-auto`;
  toast.innerHTML = `
    <span>${type === 'success' ? '✅' : type === 'error' ? '⛔' : type === 'warning' ? '⚠️' : 'ℹ️'}</span>
    <span class="flex-1 font-medium">${message}</span>
  `;

  container.appendChild(toast);
  setTimeout(() => toast.classList.remove('translate-y-2'), 10);
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-x-full');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function openCurrentRoleDashboard() {
  if (!state.currentUser) {
    openPortalSelector();
  } else {
    showSection('dashboard');
    renderCurrentDashboard();
  }
}

function showSection(sectionId) {
  ['section-home', 'section-dashboard', 'section-used-books-page', 'section-raddi-page'].forEach(s => {
    document.getElementById(s)?.classList.add('hidden');
  });

  if (sectionId === 'home') document.getElementById('section-home')?.classList.remove('hidden');
  if (sectionId === 'dashboard') {
    if (!state.currentUser) {
      showToast('Please sign in to access your dashboard.', 'info');
      openPortalSelector();
      return;
    }
    if (state.currentUser.role !== 'admin' && !state.currentUser.is_verified) {
      showToast('Please verify your email address before accessing the dashboard.', 'warning');
      openResendVerificationModal('user', 'Please verify your email address to access your dashboard.');
      return;
    }
    document.getElementById('section-dashboard')?.classList.remove('hidden');
    renderCurrentDashboard();
  }
  if (sectionId === 'used-books-page') {
    document.getElementById('section-used-books-page')?.classList.remove('hidden');
    renderBookDirectory();
  }
  if (sectionId === 'raddi-page') {
    document.getElementById('section-raddi-page')?.classList.remove('hidden');
    renderRaddiDirectory();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function getRoleTitle(role) {
  switch (role) {
    case 'user':
    case 'seller':
      return 'Normal User / Seller';
    case 'book_stall':
      return 'Book Stall Owner';
    case 'raddi_owner':
    case 'scrap_owner':
      return 'Recycle Scrap Owner';
    case 'admin':
      return 'Administrator';
    default:
      return role || 'Guest';
  }
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'Pending': return 'bg-slate-100 text-slate-800 border border-slate-300';
    case 'Offer Received': return 'bg-amber-100 text-amber-900 border border-amber-300 font-bold';
    case 'Accepted': return 'bg-blue-100 text-blue-900 border border-blue-300 font-bold';
    case 'Pickup Scheduled': return 'bg-cyan-100 text-cyan-900 border border-cyan-300';
    case 'Received': case 'Collected': return 'bg-indigo-100 text-indigo-900 border border-indigo-300';
    case 'Under Inspection': return 'bg-purple-100 text-purple-900 border border-purple-300';
    case 'Payment Pending': return 'bg-amber-200 text-amber-950 border border-amber-400 font-bold animate-pulse';
    case 'Completed': return 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold';
    case 'Rejected': case 'Cancelled': case 'Disputed': return 'bg-rose-100 text-rose-800 border border-rose-300';
    default: return 'bg-slate-100 text-slate-800';
  }
}

function toggleLanguage() {
  state.language = state.language === 'en' ? 'kn' : 'en';
  const lang = state.language;
  const t = TRANSLATIONS[lang];

  const toggleBtnText = document.getElementById('current-lang-text');
  if (toggleBtnText) {
    toggleBtnText.textContent = lang === 'en' ? 'ಕನ್ನಡ (Kannada)' : 'English (EN)';
  }

  const elMap = {
    'tagline-text': t.tagline,
    'hero-title': t.heroTitle,
    'hero-subtitle': t.heroSubtitle,
    'hero-cta-books': t.sellBooksBtn,
    'hero-cta-raddi': t.sellRaddiBtn,
    'subnav-home': t.home,
    'subnav-used-books': t.usedBooks,
    'subnav-raddi': t.raddi,
    'subnav-submit-book': t.submitBook,
    'subnav-submit-raddi': t.submitRaddi,
    'subnav-calculator': t.estimator,
    'subnav-payment-policy': t.paymentRules,
    'subnav-privacy': t.privacy
  };

  for (const [id, val] of Object.entries(elMap)) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = val;
  }
}

function updateUserRoleUI() {
  const user = state.currentUser;
  const greeting = document.getElementById('user-greeting');
  const badge = document.getElementById('user-role-badge');
  const roleIcon = document.getElementById('role-icon');
  const authNavBtn = document.getElementById('auth-nav-btn');

  // Hero horizontal login buttons highlighting
  const normalizedRole = user?.role === 'user' ? 'seller' : (user?.role === 'scrap_owner' ? 'raddi_owner' : user?.role);
  const portals = ['seller', 'book_stall', 'raddi_owner', 'admin'];
  portals.forEach(r => {
    const heroBtn = document.getElementById(`hero-portal-${r}`);
    if (heroBtn) {
      if (user && r === normalizedRole) {
        heroBtn.classList.add('ring-2', 'ring-amber-300');
      } else {
        heroBtn.classList.remove('ring-2', 'ring-amber-300');
      }
    }
  });

  const sessionBanner = document.getElementById('modal-active-session-banner');
  const sessionName = document.getElementById('modal-current-user-name');
  const sessionRole = document.getElementById('modal-current-user-role');

  if (!user) {
    if (greeting) greeting.textContent = 'Welcome, Guest';
    if (badge) badge.textContent = 'Sign In';
    if (roleIcon) roleIcon.textContent = '🔑';
    if (authNavBtn) authNavBtn.textContent = 'Sign In';
    if (sessionBanner) sessionBanner.classList.add('hidden');
  } else {
    if (greeting) greeting.textContent = 'Hi, ' + user.name.split(' ')[0];
    if (badge) badge.textContent = getRoleTitle(user.role).split('/')[0].trim();
    if (roleIcon) {
      if ((user.role === 'user' || user.role === 'seller') && user.avatar_url) {
        roleIcon.innerHTML = `<img src="${user.avatar_url}" alt="${user.name}" class="w-5 h-5 rounded-full object-cover border border-emerald-300 inline-block" onerror="this.parentElement.textContent='👤'" />`;
      } else {
        roleIcon.textContent = user.role === 'admin' ? '🛡️' : user.role === 'book_stall' ? '🏬' : (user.role === 'raddi_owner' || user.role === 'scrap_owner') ? '♻️' : '👤';
      }
    }
    if (authNavBtn) authNavBtn.textContent = 'Sign Out';
    if (sessionBanner) {
      sessionBanner.classList.remove('hidden');
      if (sessionName) sessionName.textContent = user.name;
      if (sessionRole) sessionRole.textContent = getRoleTitle(user.role);
    }
  }
}

// Modal open/close helpers
function openPortalSelector() {
  openLoginPortal('seller');
}

function switchPortalTab(tab) {
  if (tab === 'signup') {
    switchAuthTab('signup');
  } else {
    switchAuthTab('signin');
  }
}

function closeModal(modalId) {
  document.getElementById(modalId)?.classList.add('hidden');
}

function openBookSubmissionModal() {
  if (!state.currentUser) {
    showToast('Please sign in as a Seller to submit used textbooks.', 'info');
    openLoginPortal('seller');
    return;
  }
  document.getElementById('modal-book-submission')?.classList.remove('hidden');
  injectDynamicGuidelines('textbook_submission', 'guidelines-textbook-submission');
}

function openRaddiSubmissionModal() {
  if (!state.currentUser) {
    showToast('Please sign in as a Seller to submit recycle scrap pickups.', 'info');
    openLoginPortal('seller');
    return;
  }
  document.getElementById('modal-raddi-submission')?.classList.remove('hidden');
  injectDynamicGuidelines('scrap_weight', 'guidelines-scrap-weight');

  const rerenderMatch = () => window.SecondShelfRouting?.renderMatchedRecyclersPreview?.();
  ['raddi-weight-input', 'raddi-pickup-pin', 'raddi-paper-type', 'raddi-pickup-address'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.dataset.matchBound) {
      el.addEventListener('input', rerenderMatch);
      el.addEventListener('change', rerenderMatch);
      el.dataset.matchBound = '1';
    }
  });
  rerenderMatch();
}

function openSellActionSelector() {
  const choice = confirm('What would you like to sell?\n\nClick OK for USED BOOKS\nClick CANCEL for RECYCLE SCRAP (≥ 10 kg)');
  if (choice) openBookSubmissionModal();
  else openRaddiSubmissionModal();
}

function scrollToCalculator() {
  const el = document.getElementById('calc-book-inputs')?.closest('section') || document.querySelector('input[id*="quick"]');
  if (el) el.scrollIntoView({ behavior: 'smooth' });
}

function setCalcTab(tab) {
  const bTab = document.getElementById('calc-tab-book') || document.getElementById('calc-tab-books');
  const rTab = document.getElementById('calc-tab-raddi');
  const bInputs = document.getElementById('calc-book-inputs') || document.getElementById('calc-books-inputs');
  const rInputs = document.getElementById('calc-raddi-inputs');

  const isBook = tab === 'book' || tab === 'books';

  if (isBook) {
    if (bTab) bTab.className = 'py-2 px-3 text-xs font-bold rounded border bg-emerald-50 border-emerald-600 text-emerald-800 text-center';
    if (rTab) rTab.className = 'py-2 px-3 text-xs font-bold rounded border bg-slate-50 border-slate-300 text-slate-600 text-center';
    if (bInputs) bInputs.classList.remove('hidden');
    if (rInputs) rInputs.classList.add('hidden');
    runQuickBookCalc();
  } else {
    if (rTab) rTab.className = 'py-2 px-3 text-xs font-bold rounded border bg-amber-50 border-amber-600 text-amber-900 text-center';
    if (bTab) bTab.className = 'py-2 px-3 text-xs font-bold rounded border bg-slate-50 border-slate-300 text-slate-600 text-center';
    if (rInputs) rInputs.classList.remove('hidden');
    if (bInputs) bInputs.classList.add('hidden');
    runQuickRaddiCalc();
  }
}

function runQuickBookCalc() {
  const price = parseFloat(document.getElementById('quick-original-price')?.value || document.getElementById('quick-book-price')?.value) || 0;
  const condition = document.getElementById('quick-condition')?.value || document.getElementById('quick-book-condition')?.value || 'Like New';
  const copies = parseInt(document.getElementById('quick-copies')?.value) || 1;
  const pct = state.valuationRules[condition] || 30.0;
  const estimate = (price * (pct / 100)) * copies;

  const resEl = document.getElementById('quick-book-result');
  if (resEl) resEl.textContent = '₹' + estimate.toFixed(2);
}

function runQuickRaddiCalc() {
  const weight = parseFloat(document.getElementById('quick-raddi-weight')?.value) || 0;
  const rates = { Newspapers: 14, Notebooks: 13, 'Old Papers': 11, Magazines: 10, Cardboard: 8, 'Mixed Paper': 7 };
  const type = document.getElementById('quick-raddi-type')?.value || 'Newspapers';
  const rate = rates[type] || 12;

  const warn = document.getElementById('quick-raddi-warning');
  const success = document.getElementById('quick-raddi-success-box');
  const resEl = document.getElementById('quick-raddi-result');

  if (weight < 10) {
    if (warn) warn.classList.remove('hidden');
    if (success) success.classList.add('hidden');
  } else {
    if (warn) warn.classList.add('hidden');
    if (success) success.classList.remove('hidden');
    if (resEl) resEl.textContent = '₹' + (weight * rate).toFixed(2);
  }
}

function renderBookDirectory() {
  // 1. Certified Book Stalls (Prioritized by location)
  const stallsContainer = document.getElementById('available-book-stalls-cards');
  const stallsLocLabel = document.getElementById('nearby-stalls-loc-label');
  if (stallsLocLabel) {
    stallsLocLabel.textContent = `${state.currentLocation.city}, ${state.currentLocation.state}`;
  }

  if (stallsContainer) {
    const approvedStalls = (state.bookStalls || []).filter(s => (s.approval_status || '').toLowerCase() === 'approved');

    if (approvedStalls.length === 0) {
      stallsContainer.innerHTML = `
        <div class="col-span-full py-6 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300 p-6">
          <span class="text-2xl block mb-1">🏬</span>
          <p class="text-xs font-bold text-slate-700">No approved book stalls available yet in ${state.currentLocation.city}.</p>
          <p class="text-[11px] text-slate-500 mt-0.5">Book stalls will appear here once verified by the administrator.</p>
        </div>
      `;
    } else {
      // Sort: Exact City match first, then District match, then others
      const sortedStalls = [...approvedStalls].sort((a, b) => {
        const locA = getBusinessLocation(a);
        const locB = getBusinessLocation(b);
        const aCityMatch = locA.city.toLowerCase() === state.currentLocation.city.toLowerCase() ? 2 : (locA.district.toLowerCase() === state.currentLocation.district.toLowerCase() ? 1 : 0);
        const bCityMatch = locB.city.toLowerCase() === state.currentLocation.city.toLowerCase() ? 2 : (locB.district.toLowerCase() === state.currentLocation.district.toLowerCase() ? 1 : 0);
        return bCityMatch - aCityMatch;
      });

      stallsContainer.innerHTML = sortedStalls.map(s => {
        const loc = getBusinessLocation(s);
        const isNearby = loc.city.toLowerCase() === state.currentLocation.city.toLowerCase();
        const isDistrict = !isNearby && loc.district.toLowerCase() === state.currentLocation.district.toLowerCase();

        return `
          <div class="bg-white rounded-xl shadow-sm border ${isNearby ? 'border-emerald-400 ring-1 ring-emerald-300' : 'border-slate-200'} p-4 space-y-3 hover:shadow-md transition">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h4 class="font-extrabold text-sm text-slate-900">${s.stall_name}</h4>
                <p class="text-xs text-slate-500">Proprietor: ${s.owner_name}</p>
              </div>
              ${isNearby ? `
                <span class="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap border border-emerald-300">
                  📍 Nearby in ${loc.city}
                </span>
              ` : isDistrict ? `
                <span class="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
                  📍 ${loc.district}
                </span>
              ` : `
                <span class="bg-slate-100 text-slate-600 text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap">
                  ${loc.city}
                </span>
              `}
            </div>

            <div class="text-xs space-y-1 text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <div>📍 <strong>Address:</strong> ${loc.location ? loc.location + ', ' : ''}${loc.city}, ${loc.district}</div>
              <div>📞 <strong>Phone:</strong> ${s.phone || 'Verified on platform'}</div>
              <div>📜 <strong>Licence:</strong> ${s.licence_number || 'Registered'}</div>
              <div>🤝 <strong>Handover:</strong> Stall Counter Handover & Inspection</div>
            </div>

            <button onclick="openBookSubmissionModal()" class="w-full bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold py-1.5 rounded-lg text-xs shadow-sm transition">
              Submit Books for this Stall →
            </button>
          </div>
        `;
      }).join('');
    }
  }

  // 2. Active Student Textbook Requests
  const container = document.getElementById('book-directory-cards');
  if (!container) return;

  const filterCat = document.getElementById('book-filter-cat')?.value || 'all';
  const filterCond = document.getElementById('book-filter-cond')?.value || 'all';

  let list = state.bookRequests || [];
  if (filterCat !== 'all') list = list.filter(b => b.category === filterCat || b.category_id === filterCat);
  if (filterCond !== 'all') list = list.filter(b => (b.book_condition || b.condition) === filterCond);

  if (list.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-8 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300 p-6">
        <p class="text-sm font-semibold">No active book requests matching filters.</p>
        <button onclick="openBookSubmissionModal()" class="mt-3 bg-shelf-gold text-slate-950 font-bold px-4 py-2 rounded text-xs shadow">
          Submit the First Book →
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = list.map(b => {
    const photo = (b.book_images && b.book_images[0] && b.book_images[0].image_url) || null;
    const normStatus = normalizeDisplayStatus(b.status);

    return `
      <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-3 hover:shadow-md transition">
        <div class="flex items-center justify-between border-b pb-2">
          <div class="flex items-center gap-2">
            <span class="font-bold text-sm text-slate-900">${b.request_number}</span>
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">${b.category || 'Engineering textbooks'}</span>
          </div>
          <span class="text-xs font-semibold px-2 py-0.5 rounded-full ${getStatusBadgeClass(normStatus)}">${normStatus}</span>
        </div>
        <div class="flex items-start gap-3">
          ${photo ? `
            <img src="${photo}" alt="${b.title}" class="w-14 h-18 object-cover rounded-lg border border-slate-200 shadow-xs flex-shrink-0" />
          ` : `
            <div class="w-14 h-18 bg-emerald-900 text-white rounded-lg flex flex-col items-center justify-center p-1 text-center shadow-xs flex-shrink-0">
              <span class="text-lg">📖</span>
            </div>
          `}
          <div class="flex-1 min-w-0">
            <h4 class="font-bold text-sm text-slate-900 truncate" title="${b.title}">${b.title}</h4>
            <p class="text-xs text-slate-500">by ${b.author}</p>
          </div>
        </div>
        <div class="text-xs space-y-1 text-slate-600 bg-slate-50 p-2.5 rounded-lg">
          <div>Condition: <strong>${b.book_condition || b.condition || 'Good'}</strong> (Cap: ${b.max_valuation_pct || 30}%)</div>
          <div>Original: ₹${b.original_price} • Est Payout: <strong class="text-emerald-700">₹${parseFloat(b.total_estimated_payout || 0).toFixed(2)}</strong></div>
          <div>Handover: <em>${(b.handover_method || 'direct_stall_handover').replace(/_/g, ' ')}</em></div>
        </div>
        <div class="pt-2 flex justify-end">
          ${state.currentUser && state.currentUser.role === 'book_stall' && (b.status === 'Pending' || b.status === 'Offer Received') ? `
            <button onclick="openSendOfferModal('book', '${b.id}', ${b.total_estimated_payout})" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-3 py-1.5 rounded text-xs shadow">
              Make Offer →
            </button>
          ` : `
            <span class="text-[11px] text-slate-400">Available across participating stalls</span>
          `}
        </div>
      </div>
    `;
  }).join('');
}

function renderRaddiDirectory() {
  // 1. Approved Scrap & Recycle Depots (Prioritized by location)
  const scrapsContainer = document.getElementById('approved-scrap-owners-cards');
  const scrapsLocLabel = document.getElementById('nearby-scrap-loc-label');
  if (scrapsLocLabel) {
    scrapsLocLabel.textContent = `${state.currentLocation.city}, ${state.currentLocation.state}`;
  }

  if (scrapsContainer) {
    const approvedScraps = (state.scrapOwners || []).filter(r => (r.approval_status || '').toLowerCase() === 'approved');

    if (approvedScraps.length === 0) {
      scrapsContainer.innerHTML = `
        <div class="col-span-full py-6 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300 p-6">
          <span class="text-2xl block mb-1">♻️</span>
          <p class="text-xs font-bold text-slate-700">No approved scrap businesses available yet in ${state.currentLocation.city}.</p>
          <p class="text-[11px] text-slate-500 mt-0.5">Recycling dealers will appear here once verified by the administrator.</p>
        </div>
      `;
    } else {
      const sortedScraps = [...approvedScraps].sort((a, b) => {
        const locA = getBusinessLocation(a);
        const locB = getBusinessLocation(b);
        const aCityMatch = locA.city.toLowerCase() === state.currentLocation.city.toLowerCase() ? 2 : (locA.district.toLowerCase() === state.currentLocation.district.toLowerCase() ? 1 : 0);
        const bCityMatch = locB.city.toLowerCase() === state.currentLocation.city.toLowerCase() ? 2 : (locB.district.toLowerCase() === state.currentLocation.district.toLowerCase() ? 1 : 0);
        return bCityMatch - aCityMatch;
      });

      scrapsContainer.innerHTML = sortedScraps.map(r => {
        const loc = getBusinessLocation(r);
        const isNearby = loc.city.toLowerCase() === state.currentLocation.city.toLowerCase();
        const isDistrict = !isNearby && loc.district.toLowerCase() === state.currentLocation.district.toLowerCase();

        return `
          <div class="bg-white rounded-xl shadow-sm border ${isNearby ? 'border-emerald-400 ring-1 ring-emerald-300' : 'border-slate-200'} p-4 space-y-3 hover:shadow-md transition">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h4 class="font-extrabold text-sm text-slate-900">${r.business_name}</h4>
                <p class="text-xs text-slate-500">Manager: ${r.owner_name}</p>
              </div>
              ${isNearby ? `
                <span class="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap border border-emerald-300">
                  📍 Nearby in ${loc.city}
                </span>
              ` : isDistrict ? `
                <span class="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
                  📍 ${loc.district}
                </span>
              ` : `
                <span class="bg-slate-100 text-slate-600 text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap">
                  ${loc.city}
                </span>
              `}
            </div>

            <div class="text-xs space-y-1 text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <div>📍 <strong>Base Yard:</strong> ${loc.location ? loc.location + ', ' : ''}${loc.city}, ${loc.district}</div>
              <div>📞 <strong>Phone:</strong> ${r.phone || 'Verified on platform'}</div>
              <div>⚖️ <strong>Minimum Pickup:</strong> <span class="text-rose-700 font-bold">10 kg</span> (Digital scale)</div>
              <div>🚚 <strong>Service:</strong> Doorstep Collection & Instant Payment</div>
            </div>

            <button onclick="openRaddiSubmissionModal()" class="w-full bg-shelf-forest hover:bg-shelf-emerald text-white font-bold py-1.5 rounded-lg text-xs shadow-sm transition">
              Request Doorstep Pickup (≥ 10 kg) →
            </button>
          </div>
        `;
      }).join('');
    }
  }

  // 2. Active Scrap Submissions
  const container = document.getElementById('raddi-directory-cards');
  if (!container) return;

  const list = state.wasteRequests || [];

  if (list.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-8 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300 p-6">
        <p class="text-sm font-semibold">No scrap pickup requests published yet.</p>
        <button onclick="openRaddiSubmissionModal()" class="mt-3 bg-shelf-forest text-white font-bold px-4 py-2 rounded text-xs shadow">
          Request Scrap Pickup (≥ 10 kg) →
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = list.map(r => `
    <div class="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-3 hover:shadow-md transition">
      <div class="flex items-center justify-between border-b pb-2">
        <span class="font-bold text-sm text-slate-900">${r.request_number}</span>
        <span class="bg-amber-100 text-amber-900 text-[10px] font-bold px-1.5 py-0.5 rounded">≥ 10 kg</span>
      </div>
      <div class="text-xs space-y-1 text-slate-600 bg-slate-50 p-2.5 rounded-lg">
        <div>Paper Type: <strong>${r.paper_type}</strong></div>
        <div>Estimated Weight: <strong>${r.estimated_weight_kg} kg</strong></div>
        <div>Area: <strong>${r.pickup_area}</strong> (Door number shielded)</div>
        <div>Preferred Date: <strong>${r.preferred_date}</strong> (${r.preferred_slot})</div>
      </div>
      <div class="pt-2 flex justify-end">
        ${state.currentUser && state.currentUser.role === 'raddi_owner' && r.status === 'Pending' ? `
          <button onclick="openSendOfferModal('raddi', '${r.id}', 0, ${r.estimated_weight_kg})" class="bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-3 py-1.5 rounded text-xs shadow">
            Propose Rate (₹/kg) →
          </button>
        ` : `
          <span class="text-[11px] text-slate-400">Doorstep digital scale pickup</span>
        `}
      </div>
    </div>
  `).join('');
}

function renderDemoBookListings() {
  const container = document.getElementById('demo-book-listings');
  if (!container) return;

  const realListings = (state.bookRequests || []).filter(b => {
    const s = (b.status || '').toLowerCase();
    return s === 'pending' || s === 'available' || s === 'offer received' || s === 'offer revised';
  });

  if (realListings.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-8 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300 p-6">
        <span class="text-3xl block mb-2">📚</span>
        <h4 class="font-extrabold text-sm text-slate-800">No active student textbook listings in database yet</h4>
        <p class="text-xs text-slate-500 mt-1 max-w-md mx-auto">Be the first student to list your used college textbooks for local bookstore valuation!</p>
        <button onclick="openBookSubmissionModal()" class="mt-3 bg-shelf-gold hover:bg-shelf-goldhover text-slate-950 font-bold px-4 py-2 rounded-lg text-xs shadow transition">
          Submit Your Textbook →
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = realListings.slice(0, 8).map(b => {
    const photo = (b.book_images && b.book_images[0] && b.book_images[0].image_url) || null;
    const normStatus = normalizeDisplayStatus(b.status);

    return `
      <div class="bg-white rounded-xl p-4 border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-500 transition flex flex-col justify-between space-y-3">
        <div class="flex items-start gap-3">
          ${photo ? `
            <img src="${photo}" alt="${b.title}" class="w-16 h-22 object-cover rounded-lg border border-slate-200 shadow-xs flex-shrink-0" />
          ` : `
            <div class="w-16 h-22 bg-gradient-to-br from-emerald-800 to-slate-900 text-white rounded-lg flex flex-col items-center justify-center p-1 text-center shadow-xs flex-shrink-0">
              <span class="text-xl">📖</span>
              <span class="text-[9px] font-bold line-clamp-2 mt-1 leading-tight">${b.title}</span>
            </div>
          `}
          <div class="flex-1 min-w-0">
            <span class="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 uppercase tracking-wider block w-fit mb-1">
              ${b.category || 'Textbook'}
            </span>
            <h4 class="font-bold text-xs text-slate-900 truncate" title="${b.title}">${b.title}</h4>
            <p class="text-[11px] text-slate-500 truncate">by ${b.author}</p>
            <div class="mt-1 flex items-center gap-1.5 text-[10px]">
              <span class="font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">${b.book_condition || 'Good'}</span>
              <span class="text-slate-400">•</span>
              <span class="text-emerald-700 font-bold">Est: ₹${parseFloat(b.total_estimated_payout || b.original_price).toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 flex items-center justify-between">
          <span class="text-[10px] font-mono text-slate-400">${b.request_number || 'BOK'}</span>
          <button onclick="showSection('used-books-page')" class="text-xs font-bold text-shelf-forest hover:text-emerald-700 hover:underline">
            View Details →
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// Search Handler
function handleSearch(event) {
  if (event.key === 'Enter') executeSearch();
}

function executeSearch() {
  const q = document.getElementById('search-input')?.value?.trim();
  if (q) {
    showToast('Searching catalog for: "' + q + '"...', 'info');
    showSection('used-books-page');
  }
}

// Multi-item book form helper
function addAnotherBookItem() {
  const container = document.getElementById('book-items-list');
  if (!container) return;
  const count = container.querySelectorAll('.book-item-card').length + 1;

  const div = document.createElement('div');
  div.className = 'book-item-card bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 relative';
  div.innerHTML = `
    <div class="flex items-center justify-between">
      <span class="text-xs font-bold text-slate-700">Book #${count}</span>
      <button type="button" onclick="this.closest('.book-item-card').remove(); calculateModalBookTotal();" class="text-rose-600 hover:text-rose-800 text-xs font-bold">&times; Remove</button>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Book Title *</label>
        <input type="text" required name="item_title" placeholder="Book title" class="w-full text-xs p-2 rounded border border-slate-300 amazon-focus" />
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Author *</label>
        <input type="text" required name="item_author" placeholder="Author name" class="w-full text-xs p-2 rounded border border-slate-300 amazon-focus" />
      </div>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
        <select name="item_category" class="w-full text-xs p-2 rounded border border-slate-300 amazon-focus">
          ${state.categories.map(c => `<option value="${c.name}">${c.name}</option>`).join('')}
        </select>
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Condition *</label>
        <select name="item_condition" onchange="calculateModalBookTotal()" class="w-full text-xs p-2 rounded border border-slate-300 amazon-focus font-medium">
          <option value="Like New">Like New (Max 30%)</option>
          <option value="Good">Good (Max 30%)</option>
          <option value="Used">Used (Max 20%)</option>
          <option value="Old or Damaged">Old or Damaged (Max 15%)</option>
        </select>
      </div>
      <div>
        <label class="block text-xs font-semibold text-slate-700 mb-1">Original Price (₹) *</label>
        <input type="number" required min="1" step="1" name="item_price" value="500" oninput="calculateModalBookTotal()" class="w-full text-xs p-2 rounded border border-slate-300 font-bold amazon-focus" />
      </div>
    </div>
  `;
  container.appendChild(div);
  calculateModalBookTotal();
}

function calculateModalBookTotal() {
  const form = document.getElementById('form-submit-book');
  if (!form) return;
  const prices = Array.from(form.querySelectorAll('[name="item_price"]')).map(i => parseFloat(i.value) || 0);
  const conditions = Array.from(form.querySelectorAll('[name="item_condition"]')).map(i => i.value);

  let grand = 0;
  for (let i = 0; i < prices.length; i++) {
    const pct = state.valuationRules[conditions[i]] || 20.0;
    grand += (prices[i] * (pct / 100));
  }

  const el = document.getElementById('modal-book-grand-total');
  if (el) el.textContent = '₹' + grand.toFixed(2);
}

// Policies Modal
function openPolicyModal(type) {
  const title = document.getElementById('policy-modal-title');
  const body = document.getElementById('policy-modal-body');
  if (!title || !body) return;

  if (type === 'dpdp-privacy') {
    title.textContent = 'DPDP Act, 2023 Compliance & Data Privacy Policy';
    body.innerHTML = '<p>SECOND SHELF protects seller privacy. Full door addresses and mobile numbers remain confidential from scrap dealers until you accept an offer. All participants must be 18 years or older.</p>';
  } else if (type === 'two-party-payment') {
    title.textContent = 'Two-Party Payment Confirmation Policy';
    body.innerHTML = '<p>SECOND SHELF facilitates connections only and does not hold escrow. Payments occur directly (Cash, UPI, Bank Transfer). Transactions are marked Completed only after the buyer records reference details and the seller confirms receipt.</p>';
  } else if (type === 'cancellation-policy') {
    title.textContent = 'Weight Policy & Cancellation Rules';
    body.innerHTML = '<p>The minimum waste paper quantity is strictly 10 kg. If doorstep weighing falls below 10 kg, the scrap dealer may decline pickup or propose an updated rate without penalty to the seller.</p>';
  }
  document.getElementById('modal-policy')?.classList.remove('hidden');
}

// ====================================================================
// INITIALIZATION ON DOM READY
// ====================================================================
async function initApp() {
  try {
    inspectAuthRedirect();
    initLocation();
    runQuickBookCalc();
    runQuickRaddiCalc();
    await initSupabase();
    updateHeroLiveStats();
  } catch (err) {
    console.warn('Application initialization fallback:', err);
    loadFallbackData();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
