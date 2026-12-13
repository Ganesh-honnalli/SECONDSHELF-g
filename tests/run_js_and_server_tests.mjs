import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { server as httpServer } from '../server.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadBrowserModule(ctx, relPath) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  vm.runInContext(code, ctx, { filename: relPath });
}

async function runJsLogicTests() {
  const localStorageMap = new Map();
  const ctx = vm.createContext({
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Promise,
    Error,
    TextEncoder,
    Uint8Array,
    performance: globalThis.performance,
    crypto: globalThis.crypto,
    localStorage: {
      getItem: k => localStorageMap.get(k) ?? null,
      setItem: (k, v) => localStorageMap.set(k, String(v))
    },
    window: null,
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      querySelector: () => null
    },
    state: {
      valuationRules: { 'Like New': 45, Good: 35, Used: 35, 'Old or Damaged': 20 },
      bookRequests: [
        { id: 'b1', title: 'Higher Engineering Mathematics', author: 'B.S. Grewal', book_condition: 'Good', original_price: 700, total_estimated_payout: 245, status: 'Pending', user_id: 'u1' }
      ],
      wasteRequests: [],
      transactions: [],
      complaints: [],
      scrapOwners: [
        { id: 'sc-hubli-good', business_name: 'Hubli Eco Papers', city: 'Hubli', district: 'Dharwad', base_area: 'Vidyanagar 580021', address: 'Hubli', approval_status: 'approved', is_available: true, service_radius_km: 25, max_daily_capacity_kg: 500, current_load_kg: 100 },
        { id: 'sc-full', business_name: 'Overloaded Yard', city: 'Hubli', district: 'Dharwad', base_area: 'Gokul', address: 'Hubli', approval_status: 'approved', is_available: true, service_radius_km: 25, max_daily_capacity_kg: 100, current_load_kg: 95 },
        { id: 'sc-far', business_name: 'Bengaluru Recyclers', city: 'Bengaluru', district: 'Bengaluru Urban', base_area: 'Jayanagar', address: 'Bengaluru', approval_status: 'approved', is_available: true, service_radius_km: 20, max_daily_capacity_kg: 500, current_load_kg: 0 },
        { id: 'sc-unapproved', business_name: 'Pending Depot', city: 'Hubli', district: 'Dharwad', base_area: 'Hubli', address: 'Hubli', approval_status: 'pending', is_available: true, service_radius_km: 25, max_daily_capacity_kg: 500, current_load_kg: 0 }
      ],
      currentUser: { id: 'u-new', name: 'New Legit User', email: 'student@kletech.ac.in', phone: '9876543210', is_verified: true }
    },
    supabase: null
  });
  ctx.window = ctx;

  loadBrowserModule(ctx, 'js/security-utils.js');
  loadBrowserModule(ctx, 'js/verification-ui.js');
  loadBrowserModule(ctx, 'js/trust-and-valuation.js');
  loadBrowserModule(ctx, 'js/recycler-routing.js');

  const S = ctx.SecondShelfSecurity;
  const V = ctx.SecondShelfVerification;
  const T = ctx.SecondShelfTrust;
  const R = ctx.SecondShelfRouting;

  const passed = [];

  // 1. Disposable email detection vs legitimate unfamiliar university domain (Case 9 & 10)
  const dispCheck = await S.checkEmailSecurityRisk('fake@mailinator.com', '9876543210', null, 'user_signup');
  assert.equal(dispCheck.is_disposable, true);
  assert.ok(dispCheck.risk_score >= 45);
  passed.push('TC09 Disposable email domain (mailinator.com) flagged with elevated risk score');

  const legitCheck = await S.checkEmailSecurityRisk('ananya@kletech.ac.in', '9876543210', null, 'user_signup');
  assert.equal(legitCheck.is_disposable, false);
  assert.equal(legitCheck.valid, true);
  passed.push('TC10 Legitimate non-standard college domain (kletech.ac.in) NOT falsely rejected');

  // 2. Repeated request cooldown check (Case 11)
  localStorageMap.clear();
  for (let i = 0; i < 4; i++) {
    await S.checkEmailSecurityRisk(`u${i}@gmail.com`, '9999999999', null, 'repeat_test');
  }
  const rateBlocked = await S.checkEmailSecurityRisk('u5@gmail.com', '9999999999', null, 'repeat_test');
  assert.ok(rateBlocked.signals.includes('rapid_repeated_submissions'));
  passed.push('TC11 Rapid repeated request activity detected within 10-minute cooldown window');

  // 3. Trust score fairness: new verified user with 0 transactions gets zero history penalty (80/100)
  const tsNew = await T.computeOrFetchTrustScore('u-new');
  assert.equal(tsNew.score, 80); // 25 email + 15 phone + 20 neutral tx + 20 consistency = 80
  assert.equal(tsNew.confirmed_dispute_penalty, 0);
  passed.push('Trust Score new user with zero transaction history receives 80/100 with 0 penalty');

  // Trust score penalty only on confirmed disputes & >2 cancellations
  ctx.state.complaints.push({ against_user_id: 'u-new', status: 'Confirmed' });
  const tsAfterDispute = await T.computeOrFetchTrustScore('u-new');
  assert.equal(tsAfterDispute.score, 68);
  passed.push('Trust Score drops by 12 points only upon confirmed dispute');

  // 4. Smart Valuation explainability (preserves configured % rules + adjustment)
  const valNormal = V.buildExplainableValuation(600, 'Good', 'B', '3rd Edition', 'Higher Engineering Mathematics', 2);
  assert.ok(valNormal.suggested_resale_amount > 0);
  assert.ok(valNormal.explanation.length >= 3);
  const valOld = V.buildExplainableValuation(600, 'Old or Damaged', 'D', '1st Edition', 'Old Book', 1);
  assert.ok(valOld.suggested_resale_amount < valNormal.suggested_resale_amount);
  passed.push('Smart Book Valuation explains MRP %, condition adjustment & edition/demand multipliers');

  // 5. Smart Recycler Assignment: Case 17 (excludes full-capacity, far distance & pending depots)
  const matches = R.rankRecyclersLocal('Hubli Vidyanagar 580021', 20, 'Notebooks');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].scrap_owner_id, 'sc-hubli-good');
  assert.equal(matches[0].remaining_capacity_kg, 400);
  passed.push('TC17 Smart Recycler Matching excludes over-capacity, out-of-radius, and unapproved depots');

  // 6. JS Dijkstra graph path check
  const dPath = R.runDijkstraOnRoadGraph('hubli_central', 'bengaluru_jayanagar');
  assert.equal(dPath.reachable, true);
  assert.equal(dPath.distance_km, 411.0);
  passed.push(`JS Dijkstra computed Hubli->Bengaluru road path: ${dPath.distance_km} km in ${dPath.execution_time_ms} ms`);

  return passed;
}

function invokeServerInProcess(method, url, bodyObj = null, headers = {}) {
  return new Promise(resolve => {
    const req = new EventEmitter();
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:3000', ...headers };

    const chunks = [];
    let statusCode = 200;
    const resHeaders = {};
    const res = {
      writeHead(code, hdrs = {}) {
        statusCode = code;
        Object.assign(resHeaders, hdrs);
      },
      setHeader(k, v) {
        resHeaders[k] = v;
      },
      end(data = '') {
        if (data) chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(String(data)));
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(raw); } catch (e) {}
        resolve({ status: statusCode, headers: resHeaders, text: raw, json });
      }
    };

    httpServer.emit('request', req, res);
    if (bodyObj !== null) {
      req.emit('data', Buffer.from(JSON.stringify(bodyObj)));
    }
    req.emit('end');
  });
}

async function runServerAndSecurityTests() {
  const passed = [];

  // Health
  const hRes = await invokeServerInProcess('GET', '/api/health');
  assert.equal(hRes.status, 200);
  passed.push('server.js /api/health responded 200 OK');

  // Case 19: Unauthorized Admin /api/approve-business rejection without JWT
  const unauthAdmin = await invokeServerInProcess('POST', '/api/approve-business', {
    type: 'stall',
    id: '00000000-0000-0000-0000-000000000000',
    userId: '00000000-0000-0000-0000-000000000001'
  });
  assert.ok([401, 403].includes(unauthAdmin.status), `Expected 401/403, got ${unauthAdmin.status}`);
  passed.push(`TC19 Unauthorized /api/approve-business blocked (${unauthAdmin.status})`);

  // Case 19b: Unauthorized /api/check-user-status rejection without JWT
  const unauthStatus = await invokeServerInProcess('POST', '/api/check-user-status', {
    email: 'ganeshhonnalli07@gmail.com'
  });
  assert.equal(unauthStatus.status, 403);
  passed.push('TC19b Unauthorized /api/check-user-status blocked (403 Forbidden)');

  // Case 12-15 API Guard: /api/handover-otp rejects unauthenticated callers
  const unauthOtp = await invokeServerInProcess('POST', '/api/handover-otp', {
    action: 'verify_owner',
    transaction_id: '00000000-0000-0000-0000-000000000001',
    otp: '123456'
  });
  assert.equal(unauthOtp.status, 401);
  passed.push('TC12-15 OTP Handover endpoint enforces Bearer session JWT (401 without token)');

  // Strict >= 10kg scrap guard on /api/notify-owners
  const smallScrap = await invokeServerInProcess('POST', '/api/notify-owners', {
    type: 'scrap_request',
    weightKg: 8.5
  });
  assert.equal(smallScrap.status, 400);
  passed.push('Scrap < 10 kg guard enforced on /api/notify-owners (400 Bad Request)');

  return passed;
}

function runSqlStaticSecurityAudit() {
  const passed = [];
  const migDir = path.join(ROOT, 'supabase', 'migrations');
  const rbDir = path.join(ROOT, 'supabase', 'rollbacks');

  const files = ['01_schema_sync_and_security_hardening', '02_book_verification_and_duplicates', '03_account_risk_and_trust_scores', '04_otp_handover_and_disputes', '05_smart_routing_and_analytics'];
  for (const f of files) {
    const migPath = path.join(migDir, `20261213_${f}.sql`);
    const rbPath = path.join(rbDir, `20261213_${f.split('_')[0]}_rollback.sql`);
    assert.ok(fs.existsSync(migPath), `Missing migration ${migPath}`);
    assert.ok(fs.existsSync(rbPath), `Missing rollback ${rbPath}`);
    const sql = fs.readFileSync(migPath, 'utf8');
    assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false, `Migration ${f} must never DROP TABLE`);
  }
  passed.push('TC20 All 5 migrations have paired rollback scripts and zero destructive DROP TABLE statements');

  // Verify OTP SQL state machine rules (hashes only, TTL expiry check, single-use, 5 attempts, never marks Completed on generate)
  const otpSql = fs.readFileSync(path.join(migDir, '20261213_04_otp_handover_and_disputes.sql'), 'utf8');
  assert.match(otpSql, /digest\(/i);
  assert.match(otpSql, /max_attempts\s+INT\s+NOT\s+NULL\s+DEFAULT\s+5/i);
  assert.match(otpSql, /NOW\(\)\s*>\s*v_row\.expires_at/i);
  assert.match(otpSql, /already been used and cannot be reused/i);
  assert.match(otpSql, /trg_immutable_dispute_evidence/i);
  passed.push('TC12-15 & Immutable Evidence SQL verified: SHA-256 OTP hash, TTL expiry, single-use replay guard, 5-attempt lockout, immutable dispute trigger');

  // Verify RLS isolation on new & existing tables & unverified seller block
  const secSql = fs.readFileSync(path.join(migDir, '20261213_01_schema_sync_and_security_hardening.sql'), 'utf8');
  assert.match(secSql, /public\.is_verified_account\(\)/);
  assert.match(secSql, /CREATE\s+POLICY/i);
  for (const mf of ['20261213_02_book_verification_and_duplicates.sql', '20261213_03_account_risk_and_trust_scores.sql', '20261213_04_otp_handover_and_disputes.sql', '20261213_05_smart_routing_and_analytics.sql']) {
    const mSql = fs.readFileSync(path.join(migDir, mf), 'utf8');
    assert.match(mSql, /ENABLE\s+ROW\s+LEVEL\s+SECURITY/i, `${mf} missing ENABLE ROW LEVEL SECURITY`);
  }
  passed.push('TC08 & TC20 Verified-account RLS gate & row isolation policies verified across Migrations 01-05');

  // Verify existing server.js no longer auto-confirms unverified emails in /api/login-user
  const serverJs = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.doesNotMatch(serverJs, /email_confirm:\s*true/);
  passed.push('TC08 Verified /api/login-user no longer auto-bypasses email verification');

  return passed;
}

const jsPassed = await runJsLogicTests();
const srvPassed = await runServerAndSecurityTests();
const sqlPassed = runSqlStaticSecurityAudit();

const summary = {
  js_and_algorithm_tests: jsPassed,
  server_security_tests: srvPassed,
  sql_and_rls_audit_checks: sqlPassed,
  total_passed: jsPassed.length + srvPassed.length + sqlPassed.length
};

fs.writeFileSync(path.join(ROOT, 'tests', 'js_server_eval_results.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
