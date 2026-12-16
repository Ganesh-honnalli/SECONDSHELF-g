import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { server as httpServer } from '../server.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeElement(id) {
  return {
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    className: '',
    classList: {
      _set: new Set(['hidden']),
      add(...cls) { cls.forEach(c => this._set.add(c)); },
      remove(...cls) { cls.forEach(c => this._set.delete(c)); },
      contains(c) { return this._set.has(c); }
    },
    scrollIntoView: () => {},
    focus: () => {},
    appendChild: () => {},
    remove: () => {},
    addEventListener: () => {}
  };
}

function createDomHarness() {
  const elements = new Map();
  const getEl = id => {
    if (!elements.has(id)) elements.set(id, makeElement(id));
    return elements.get(id);
  };
  return { elements, getEl };
}

async function runNotificationUiAndIsolationTests() {
  const passed = [];
  const dom = createDomHarness();
  const localStorageMap = new Map();
  const removedChannels = [];
  const subscribedFilters = [];
  const activeCallbacks = [];
  const openedModals = [];
  const adminTabsVisited = [];
  let openedSection = 'home';

  // Fake Supabase client supporting chainable query + Realtime channel inspection
  const dbInserts = [];
  const dbUpdates = [];
  const makeQueryChain = table => {
    const chain = {
      _table: table,
      _eqs: [],
      insert(rows) { dbInserts.push({ table, rows }); return chain; },
      update(vals) { chain._updateVals = vals; return chain; },
      select() { return chain; },
      eq(col, val) {
        chain._eqs.push([col, val]);
        if (chain._updateVals) dbUpdates.push({ table, vals: chain._updateVals, col, val });
        return chain;
      },
      order() { return chain; },
      limit() { return chain; },
      maybeSingle() {
        const last = dbInserts[dbInserts.length - 1];
        const inserted = Array.isArray(last?.rows) ? last.rows[0] : last?.rows;
        return Promise.resolve({ data: inserted ? { id: 'notif-gen-1', created_at: new Date().toISOString(), ...inserted } : null, error: null });
      },
      then(resolve) {
        return Promise.resolve({ data: [], error: null }).then(resolve);
      }
    };
    return chain;
  };

  const fakeSupabase = {
    from: table => makeQueryChain(table),
    auth: {
      getSession: async () => ({ data: { session: null } }),
      signOut: async () => ({ error: null })
    },
    channel(name) {
      const ch = {
        name,
        on(type, opts, cb) {
          subscribedFilters.push({ name, type, table: opts.table, filter: opts.filter });
          if (opts.table === 'notifications') activeCallbacks.push(cb);
          return ch;
        },
        subscribe() { return ch; }
      };
      return ch;
    },
    removeChannel(ch) {
      removedChannels.push(ch?.name || 'unknown');
      return Promise.resolve('ok');
    }
  };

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
    RegExp,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    localStorage: {
      getItem: k => localStorageMap.get(k) ?? null,
      setItem: (k, v) => localStorageMap.set(k, String(v)),
      removeItem: k => localStorageMap.delete(k)
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {}
    },
    fetch: async () => ({ ok: false, json: async () => ({}) }),
    scrollTo: () => {},
    window: null,
    location: { origin: 'http://localhost:3000', pathname: '/', hash: '', search: '' },
    document: {
      readyState: 'loading',
      body: makeElement('body'),
      createElement: tag => makeElement(tag),
      addEventListener: () => {},
      getElementById: id => dom.getEl(id),
      querySelectorAll: () => [],
      querySelector: sel => {
        const m = sel.match(/\[data-request-id="([^"]+)"\]/);
        return m ? dom.getEl(`card:${m[1]}`) : null;
      }
    }
  });
  ctx.window = ctx;
  ctx.SECOND_SHELF_CONFIG = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon' };
  ctx.supabase = { createClient: () => fakeSupabase };

  // Load lightweight dependencies first, then app.js
  for (const rel of ['js/security-utils.js', 'js/verification-ui.js', 'js/trust-and-valuation.js', 'js/recycler-routing.js', 'app.js']) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  // Override navigation side-effect spies inside VM after app.js executes
  vm.runInContext(`
    supabase = __testSupabase;
  `, Object.assign(ctx, { __testSupabase: fakeSupabase }));

  const appState = vm.runInContext('state', ctx);
  const origShowSection = ctx.showSection;
  ctx.showSection = sec => { openedSection = sec; return origShowSection(sec); };
  const origSetAdminTab = ctx.setAdminTab;
  ctx.setAdminTab = tab => { adminTabsVisited.push(tab); return origSetAdminTab(tab); };
  ctx.SecondShelfVerification.openAiInspectionDetailModal = id => { openedModals.push(`ai:${id}`); };
  ctx.showToast = () => {};

  // Seed shared state for all 4 role dashboards
  const sellerId = '11111111-1111-1111-1111-111111111111';
  const stallUserId = '22222222-2222-2222-2222-222222222222';
  const scrapUserId = '33333333-3333-3333-3333-333333333333';
  const adminUserId = 'a0000000-0000-4000-a000-000000000001';
  const bookReqId = 'aaaaaaaa-0000-4000-a000-000000000001';
  const scrapReqId = 'bbbbbbbb-0000-4000-b000-000000000001';

  appState.bookStalls = [{ id: 'stall-1', user_id: stallUserId, stall_name: 'Vidya Books', approval_status: 'approved' }];
  appState.scrapOwners = [{ id: 'scrap-1', user_id: scrapUserId, business_name: 'GreenCycle Depot', approval_status: 'approved' }];
  appState.bookRequests = [{
    id: bookReqId, user_id: sellerId, request_number: 'BK-2026-101', title: 'Operating Systems',
    author: 'Silberschatz', book_condition: 'Good', original_price: 900, total_estimated_payout: 225,
    status: 'Pending', ai_review_status: 'assessed', handover_method: 'book_stall_pickup'
  }];
  appState.wasteRequests = [{
    id: scrapReqId, user_id: sellerId, request_number: 'SCR-2026-202', paper_type: 'Old Notebooks',
    estimated_weight_kg: 14, status: 'Pending', pickup_area: 'Vidyanagar', preferred_date: '2026-12-20', preferred_slot: 'Morning'
  }];
  appState.bookOffers = [{ id: 'bo-1', request_id: bookReqId, stall_id: 'stall-1', offered_amount: 225, status: 'Pending' }];
  appState.scrapOffers = [{ id: 'so-1', request_id: scrapReqId, scrap_owner_id: 'scrap-1', rate_per_kg: 16, total_estimated_amount: 224, status: 'Pending' }];

  // 1. Test ALL 4 roles render inline notification bell + unread panel + data-request-id
  const roleScenarios = [
    { role: 'seller', user: { id: sellerId, name: 'Ananya', email: 'ananya@kletech.ac.in', role: 'seller' }, panelTitle: 'User / Seller', expectReqId: bookReqId },
    { role: 'book_stall', user: { id: stallUserId, name: 'Vidya Owner', email: 'vidya@books.in', role: 'book_stall' }, panelTitle: 'Book Stall Owner', expectReqId: bookReqId },
    { role: 'raddi_owner', user: { id: scrapUserId, name: 'Green Owner', email: 'green@recycle.in', role: 'raddi_owner' }, panelTitle: 'Scrap / Recycling Owner', expectReqId: scrapReqId },
    { role: 'admin', user: { id: adminUserId, name: 'Master Admin', email: 'ganeshhonnalli07@gmail.com', role: 'admin' }, panelTitle: 'Admin', expectReqId: null }
  ];

  for (const s of roleScenarios) {
    appState.currentUser = s.user;
    appState.notifications = [
      { id: `${s.role}-n1`, user_id: s.user.id, title: `Unread Alert for ${s.role}`, message: 'Action needed', notification_type: s.role === 'admin' ? 'security_alert' : 'new_offer', reference_id: s.expectReqId || 'ref-1', is_read: false, created_at: new Date().toISOString() },
      { id: `${s.role}-n2`, user_id: s.user.id, title: `Read History for ${s.role}`, message: 'Old item', notification_type: 'order_completed', reference_id: s.expectReqId || 'ref-2', is_read: true, created_at: new Date().toISOString() }
    ];
    ctx.setupRealtimeSubscriptions();
    ctx.renderCurrentDashboard();
    ctx.updateNotificationBellUI();

    const dashHtml = dom.getEl('dashboard-content').innerHTML;
    assert.ok(dashHtml.includes(`data-role-notif-panel="${s.panelTitle}"`), `${s.role} dashboard missing inline notification panel`);
    assert.ok(dashHtml.includes('class="dash-notif-badge'), `${s.role} dashboard missing notification bell badge`);
    assert.ok(dashHtml.includes(`${s.panelTitle} Notifications`), `${s.role} panel missing role heading`);
    if (s.expectReqId) {
      assert.ok(dashHtml.includes(`data-request-id="${s.expectReqId}"`), `${s.role} dashboard missing data-request-id anchor`);
    }
    assert.equal(String(dom.getEl('notification-unread-count').textContent), '1', `${s.role} header bell unread count mismatch`);
  }
  passed.push('All 4 dashboards render inline notification bells, unread counts, and request target anchors');

  // 2. Verify notifications Realtime subscriptions scope strictly by recipient user_id=eq.<id>
  const notifSubs = subscribedFilters.filter(s => s.table === 'notifications');
  assert.ok(notifSubs.length >= 4);
  for (const sub of notifSubs) {
    assert.match(sub.filter, /^user_id=eq\./, `Realtime channel ${sub.name} missing recipient user_id filter`);
  }
  passed.push('Realtime subscriptions isolate notifications strictly per recipient user_id=eq.<uid>');

  // 3. Verify deduplication on realtime delivery & createPersistentNotification
  appState.currentUser = { id: sellerId, email: 'ananya@kletech.ac.in', role: 'seller' };
  appState.notifications = [];
  ctx.setupRealtimeSubscriptions();
  const latestCb = activeCallbacks[activeCallbacks.length - 1];
  const sampleEvent = { eventType: 'INSERT', new: { id: 'rt-1', user_id: sellerId, dedupe_key: 'book_up_1', title: 'Upload Confirmed', message: 'Book saved', notification_type: 'book_upload_confirmed', reference_id: bookReqId, is_read: false, created_at: new Date().toISOString() } };
  latestCb(sampleEvent);
  latestCb({ eventType: 'INSERT', new: { ...sampleEvent.new, id: 'rt-1-dup' } }); // same dedupe_key -> must be ignored!
  assert.equal(appState.notifications.length, 1, 'Duplicate dedupe_key Realtime payload should be ignored');

  const dupClientRes = await ctx.createPersistentNotification({
    userId: sellerId, title: 'Dup', message: 'Dup', type: 'book_upload_confirmed', referenceId: bookReqId, dedupeKey: 'book_up_1'
  });
  assert.equal(dupClientRes, null, 'createPersistentNotification should skip existing dedupe_key');
  const createdSelf = await ctx.createPersistentNotification({
    userId: sellerId, title: 'Unique Notice', message: 'Hello', type: 'system', referenceId: 'aaaaaaaa-1111-1111-1111-111111111111', dedupeKey: 'uniq_1'
  });
  assert.ok(createdSelf, 'Self notification should persist cleanly');
  assert.equal(appState.notifications.length, 2);
  passed.push('Realtime delivery & createPersistentNotification deduplicate cleanly by id and dedupe_key');

  // 4. Verify read/unread counts, markNotificationAsRead, and markAllNotificationsAsRead
  await ctx.markNotificationAsRead('rt-1');
  assert.equal(appState.notifications.find(n => n.id === 'rt-1').is_read, true);
  assert.equal(String(dom.getEl('notification-unread-count').textContent), '1');
  await ctx.markAllNotificationsAsRead();
  assert.equal(appState.notifications.filter(n => !n.is_read).length, 0);
  assert.ok(dom.getEl('notification-unread-count').classList.contains('hidden'));
  passed.push('Single & bulk read/unread state toggles update unread counters accurately across badges');

  // 5. Verify notification categorization (AI & Security / Orders / Payments / Account)
  assert.equal(ctx.isSecurityOrAiNotification({ notification_type: 'security_alert' }), true);
  assert.equal(ctx.isSecurityOrAiNotification({ notification_type: 'ai_review_required' }), true);
  assert.equal(ctx.isSecurityOrAiNotification({ notification_type: 'new_offer' }), false);
  passed.push('Security/AI filter accurately isolates Admin & verification safety alerts');

  // 6. Verify notification click navigation for all 4 roles
  appState.currentUser = { id: adminUserId, email: 'ganeshhonnalli07@gmail.com', role: 'admin' };
  appState.notifications = [
    { id: 'adm-click-1', user_id: adminUserId, notification_type: 'security_alert', reference_id: 'r1', is_read: false },
    { id: 'adm-click-2', user_id: adminUserId, notification_type: 'ai_appeal', reference_id: bookReqId, is_read: false },
    { id: 'adm-click-3', user_id: adminUserId, notification_type: 'owner_status_audit', reference_id: 'o1', is_read: false }
  ];
  await ctx.handleNotificationClick('adm-click-1', 'security_alert', 'r1');
  await ctx.handleNotificationClick('adm-click-2', 'ai_appeal', bookReqId);
  await ctx.handleNotificationClick('adm-click-3', 'owner_status_audit', 'o1');
  await new Promise(r => setTimeout(r, 220));
  assert.equal(openedSection, 'dashboard');
  assert.deepEqual(adminTabsVisited.slice(-3), ['security-alerts', 'book-verification', 'owner-management']);
  assert.equal(appState.notifications.filter(n => !n.is_read).length, 0);

  appState.currentUser = { id: sellerId, email: 'ananya@kletech.ac.in', role: 'seller' };
  appState.notifications = [{ id: 'sel-ai', user_id: sellerId, notification_type: 'book_verification_result', reference_id: bookReqId, is_read: false }];
  await ctx.handleNotificationClick('sel-ai', 'book_verification_result', bookReqId);
  await new Promise(r => setTimeout(r, 220));
  assert.ok(openedModals.includes(`ai:${bookReqId}`), 'Clicking book_verification_result should open AI report modal');
  passed.push('Clicking notifications routes each role directly to the matching tab, dashboard card, or AI report');

  // 7. Verify logout isolation clears private notifications & tears down Realtime channel
  await ctx.logout();
  assert.equal(appState.notifications.length, 0, 'logout() must clear cached user notifications');
  assert.equal(appState.adminLiveNotifications.length, 0, 'logout() must clear adminLiveNotifications');
  assert.ok(removedChannels.length > 0, 'logout() must unsubscribe Realtime channel');
  assert.ok(dom.getEl('notification-unread-count').classList.contains('hidden'), 'logout() must hide unread badge');
  passed.push('logout() clears notification cache, admin live stream, and unsubscribes Supabase Realtime channel');

  return passed;
}

async function runServerNotificationTests() {
  const passed = [];
  const callApi = (url, method, headers = {}, body = null) => new Promise(resolve => {
    const req = new EventEmitter();
    req.url = url;
    req.method = method;
    req.headers = headers;
    let raw = '';
    const res = {
      statusCode: 200,
      writeHead(code) { this.statusCode = code; },
      end(chunk) {
        if (chunk) raw += String(chunk);
        resolve({ status: this.statusCode, body: raw });
      }
    };
    httpServer.emit('request', req, res);
    if (body) req.emit('data', Buffer.from(JSON.stringify(body)));
    req.emit('end');
  });

  // 1. Scrap < 10 kg validation
  const rUnder = await callApi('/api/notify-owners', 'POST', { 'content-type': 'application/json' }, {
    type: 'scrap_request', weightKg: 8.5, paperType: 'Newspapers'
  });
  assert.equal(rUnder.status, 400);
  passed.push('POST /api/notify-owners enforces 10 kg scrap minimum (400)');

  // 2. Bearer JWT enforcement for authenticated dispatch
  const rUnauth = await callApi('/api/notify-owners', 'POST', { 'content-type': 'application/json' }, {
    type: 'scrap_request', weightKg: 15, paperType: 'Newspapers'
  });
  assert.equal(rUnauth.status, 401);
  passed.push('POST /api/notify-owners enforces Bearer JWT authentication (401 without token)');

  return passed;
}

async function runSqlNotificationAudit() {
  const passed = [];
  const mig07 = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261215_07_complete_realtime_notifications.sql'), 'utf8');
  const rb07 = fs.readFileSync(path.join(ROOT, 'supabase/rollbacks/20261215_07_rollback.sql'), 'utf8');

  assert.doesNotMatch(mig07, /\bDROP\s+TABLE\b/i, 'Migration 07 must not contain DROP TABLE');
  assert.match(mig07, /idx_notifications_dedupe_unique/i);
  assert.match(mig07, /ON CONFLICT \(user_id, dedupe_key\) WHERE dedupe_key IS NOT NULL DO NOTHING/i);
  assert.match(mig07, /EXCEPTION\s+WHEN OTHERS THEN/i);
  assert.match(mig07, /CREATE POLICY "User views own notifications"[\s\S]*USING\s*\(\s*user_id\s*=\s*auth\.uid\(\)\s*\)/i);
  assert.match(mig07, /CREATE POLICY "Users can insert self notifications only"[\s\S]*WITH CHECK\s*\(\s*user_id\s*=\s*auth\.uid\(\)\s*\)/i);
  assert.match(mig07, /REPLICA IDENTITY FULL/i);
  assert.match(mig07, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.notifications/i);
  for (const tbl of ['book_requests', 'book_verifications', 'book_offers', 'scrap_requests', 'scrap_offers', 'handover_events', 'payment_records', 'transactions', 'book_stalls', 'scrap_owners', 'account_risk_events', 'duplicate_alerts', 'complaints']) {
    assert.match(mig07, new RegExp(`ON\\s+public\\.${tbl}\\b`, 'i'), `Missing notification trigger on public.${tbl}`);
  }
  assert.match(rb07, /DROP TRIGGER IF EXISTS trg_notify_book_requests_evt/i);
  passed.push('Migration 07 SQL & Rollback 07 verified: 13 triggers, idempotency, exception isolation, strict RLS, Realtime FULL replica');

  return passed;
}

async function runLiveSupabaseVerification() {
  const passed = [];
  const failed = [];
  const cfgCode = fs.readFileSync(path.join(ROOT, 'supabase-config.js'), 'utf8');
  const urlMatch = cfgCode.match(/supabaseUrl:\s*['"]([^'"]+)['"]/i);
  const anonMatch = cfgCode.match(/supabaseAnonKey:\s*['"]([^'"]+)['"]/i);
  const envPath = path.join(ROOT, '.env.local');
  const envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  const srvMatch = envText.match(/SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"]?([^'"\r\n]+)['"]?/);

  if (!urlMatch || !anonMatch || !srvMatch) {
    return { passed, failed: ['Missing live Supabase credentials in supabase-config.js or .env.local'] };
  }

  const SUPABASE_URL = urlMatch[1];
  const ANON_KEY = anonMatch[1];
  const SERVICE_KEY = srvMatch[1].trim();
  const { createClient } = await import('@supabase/supabase-js');
  const adminClient = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

  // Identify distinct existing accounts across the 4 roles via profiles + user_roles (never mutating users/records)
  const { data: profilesRaw, error: profErr } = await adminClient.from('profiles').select('id, email').limit(30);
  if (profErr) {
    return { passed, failed: [`Supabase REST connection failed: ${profErr.message}`] };
  }
  const { data: userRolesRaw } = await adminClient.from('user_roles').select('user_id, role').limit(50);
  const roleByUserId = new Map((userRolesRaw || []).map(r => [r.user_id, r.role]));
  const profiles = (profilesRaw || []).map(p => ({ ...p, role: roleByUserId.get(p.id) || 'seller' }));
  passed.push(`Connected to live Supabase (${profiles.length} existing profiles preserved cleanly)`);

  const pickedIds = new Set();
  const pickDistinct = pred => {
    const found = profiles.find(p => p.email && !pickedIds.has(p.id) && pred(p));
    if (found) pickedIds.add(found.id);
    return found || null;
  };
  const sampleUsers = {
    seller: pickDistinct(p => p.role === 'seller' || p.role === 'user') || pickDistinct(() => true),
    book_stall: pickDistinct(p => p.role === 'book_stall') || pickDistinct(() => true),
    raddi_owner: pickDistinct(p => p.role === 'raddi_owner' || p.role === 'scrap_owner') || pickDistinct(() => true),
    admin: pickDistinct(p => p.role === 'admin' || String(p.email).toLowerCase() === 'ganeshhonnalli07@gmail.com') || pickDistinct(() => true)
  };

  // Obtain real scoped Supabase Auth JWT clients for each distinct role account via non-destructive magiclink exchange
  const roleClients = {};
  for (const [role, u] of Object.entries(sampleUsers)) {
    if (!u) {
      failed.push(`No account found in profiles for role: ${role}`);
      continue;
    }
    const { data: linkData, error: linkErr } = await adminClient.auth.admin.generateLink({ type: 'magiclink', email: u.email });
    if (linkErr || !linkData?.properties?.hashed_token) {
      failed.push(`Could not mint test session for ${role} (${u.email}): ${linkErr?.message || 'no token'}`);
      continue;
    }
    const client = createClient(SUPABASE_URL, ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: verData, error: verErr } = await client.auth.verifyOtp({
      token_hash: linkData.properties.hashed_token,
      type: 'magiclink'
    });
    if (verErr || !verData?.session) {
      failed.push(`OTP session verification failed for ${role} (${u.email}): ${verErr?.message || 'no session'}`);
    } else {
      roleClients[role] = { user: u, client };
      passed.push(`Signed into live Supabase Auth as separate ${role} account (${u.email})`);
    }
  }

  // Check if Migration 07 schema columns (dedupe_key, action_target, read_at) exist yet on live Supabase
  const probeCols = await adminClient.from('notifications').select('id, dedupe_key, action_target, read_at').limit(1);
  const hasMig07Cols = !probeCols.error;
  if (!hasMig07Cols) {
    failed.push(`Live DB does not yet have Migration 07 columns (${probeCols.error.message}) — run 20261215_07_complete_realtime_notifications.sql in Supabase SQL Editor`);
  } else {
    passed.push('Live DB public.notifications has Migration 07 schema columns (dedupe_key, action_target, read_at)');
  }

  // Check anon insert blocking (detects if 20261127 WITH CHECK (true) is still live)
  const anonClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const unauthRes = await anonClient.from('notifications').insert({
    user_id: sampleUsers.seller.id,
    title: `__ANON_PROBE_${Date.now()}`,
    message: 'Unauthenticated probe',
    notification_type: 'probe'
  }).select();

  if (!unauthRes.error && unauthRes.data?.length) {
    await adminClient.from('notifications').delete().eq('id', unauthRes.data[0].id);
    failed.push('Live DB currently still has legacy permissive RLS ("Anyone can insert notifications" from 20261127) allowing anon inserts — run Migration 07 SQL to tighten');
  } else {
    passed.push(`Live DB blocks unauthenticated notification inserts (${unauthRes.error?.code || 'RLS enforced'})`);
  }

  // Test Realtime WebSocket delivery + persistent creation + unread counts + mark-as-read + cross-user RLS privacy across all 4 roles
  const createdIds = [];
  const receivedByRole = { seller: 0, book_stall: 0, raddi_owner: 0, admin: 0 };
  const activeChannels = [];
  try {
    const channelStatuses = {};
    for (const [role, entry] of Object.entries(roleClients)) {
      const ch = entry.client.channel(`e2e_role_${role}_${Date.now()}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${entry.user.id}` }, payload => {
          if (payload?.new?.title?.startsWith('__E2E_NOTIF_')) receivedByRole[role] += 1;
        });
      activeChannels.push({ client: entry.client, ch });
      await new Promise(resolve => {
        const t = setTimeout(() => { channelStatuses[role] = channelStatuses[role] || 'TIMEOUT'; resolve(); }, 3500);
        ch.subscribe((status, err) => {
          channelStatuses[role] = err ? `${status}:${err.message}` : status;
          if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(t); resolve(); }
        });
      });
    }

    for (const [role, entry] of Object.entries(roleClients)) {
      const { data: inserted, error: insErr } = await adminClient.from('notifications').insert({
        user_id: entry.user.id,
        title: `__E2E_NOTIF_${role.toUpperCase()}_${Date.now()}`,
        message: `Live 4-role test alert for ${role}`,
        notification_type: role === 'admin' ? 'security_alert' : `e2e_${role}_test`,
        is_read: false,
        ...(hasMig07Cols ? { dedupe_key: `e2e_${role}_${Date.now()}` } : {})
      }).select().single();

      if (insErr) {
        failed.push(`Live insert failed for role ${role}: ${insErr.message}`);
        continue;
      }
      createdIds.push({ id: inserted.id, role, ownerId: entry.user.id });

      // Own unread count query via authenticated role client
      const { data: ownRows, error: readOwnErr } = await entry.client.from('notifications')
        .select('id, is_read').eq('id', inserted.id);
      if (readOwnErr || !ownRows?.length || ownRows[0].is_read !== false) {
        failed.push(`Role ${role} could not read own unread notification (${readOwnErr?.message || 'missing'})`);
      } else {
        passed.push(`Role ${role} fetched own unread notification accurately`);
      }

      // Own mark-as-read update via authenticated role client
      const { data: updRows, error: updErr } = await entry.client.from('notifications')
        .update({ is_read: true }).eq('id', inserted.id).select();
      if (updErr || !updRows?.length || updRows[0].is_read !== true) {
        failed.push(`Role ${role} mark-as-read update failed: ${updErr?.message || 'no row updated'}`);
      } else {
        passed.push(`Role ${role} marked notification as read cleanly in Supabase`);
      }
    }

    // Cross-user & non-admin isolation test: seller & stall & raddi_owner must NEVER read another role's private notifications (including Admin alerts!)
    if (roleClients.seller && roleClients.admin && roleClients.seller.user.id !== roleClients.admin.user.id) {
      const adminNotif = createdIds.find(c => c.role === 'admin');
      if (adminNotif) {
        const { data: leakTest } = await roleClients.seller.client.from('notifications').select('id').eq('id', adminNotif.id);
        if (leakTest && leakTest.length > 0) {
          failed.push('PRIVACY BREACH: Non-admin user could read Admin notification!');
        } else {
          passed.push('Privacy isolation verified: Non-admin blocked from reading Admin notification');
        }
      }
    }
    if (roleClients.admin && roleClients.seller && roleClients.admin.user.id !== roleClients.seller.user.id) {
      const sellerNotif = createdIds.find(c => c.role === 'seller');
      if (sellerNotif) {
        const { data: adminReadPrivate } = await roleClients.admin.client.from('notifications').select('id').eq('id', sellerNotif.id);
        if (adminReadPrivate && adminReadPrivate.length > 0) {
          failed.push('Legacy 20261127 RLS allows Admin SELECT on another user notification — Migration 07 restricts SELECT strictly to user_id = auth.uid()');
        } else {
          passed.push('Strict recipient privacy verified: Admin cannot read private user notification');
        }
      }
    }

    // Deduplicate enforcement check when Migration 07 unique index is present
    if (hasMig07Cols && roleClients.seller) {
      const dk = `e2e_dedupe_${Date.now()}`;
      const r1 = await adminClient.from('notifications').insert({
        user_id: roleClients.seller.user.id, title: '__E2E_NOTIF_DUP', message: 'dup', notification_type: 'test', dedupe_key: dk
      }).select().single();
      if (r1.data?.id) createdIds.push({ id: r1.data.id, role: 'seller', ownerId: roleClients.seller.user.id });
      const r2 = await adminClient.from('notifications').insert({
        user_id: roleClients.seller.user.id, title: '__E2E_NOTIF_DUP', message: 'dup', notification_type: 'test', dedupe_key: dk
      });
      if (r2.error?.code === '23505') {
        passed.push('Live DB unique index prevented duplicate notification cleanly (SQLSTATE 23505)');
      } else {
        failed.push(`Duplicate notification was NOT blocked by DB index (${r2.error?.message || 'second row inserted'})`);
      }
    }

    await new Promise(r => setTimeout(r, 1500));
    const deliveredTotal = Object.values(receivedByRole).reduce((a, b) => a + b, 0);
    if (deliveredTotal >= 1) {
      passed.push(`Live Realtime delivered ${deliveredTotal}/${Object.keys(roleClients).length} recipient-filtered INSERT events: ${JSON.stringify(receivedByRole)}`);
    } else {
      failed.push(`Live Realtime delivered 0 WebSocket INSERT events (channel statuses: ${JSON.stringify(channelStatuses)}; verify Database -> Replication -> supabase_realtime for notifications)`);
    }
  } finally {
    for (const ac of activeChannels) {
      await ac.client.removeChannel(ac.ch).catch(() => {});
      await ac.client.realtime?.disconnect?.();
    }
    await adminClient.realtime?.disconnect?.();
    if (createdIds.length > 0) {
      await adminClient.from('notifications').delete().in('id', createdIds.map(c => c.id));
    }
  }

  return { passed, failed };
}

(async () => {
  const uiPassed = await runNotificationUiAndIsolationTests();
  const srvPassed = await runServerNotificationTests();
  const sqlPassed = await runSqlNotificationAudit();

  const report = {
    ui_and_isolation_tests: uiPassed,
    server_security_tests: srvPassed,
    sql_and_rls_audit_checks: sqlPassed,
    live_supabase_results: null,
    total_local_passed: uiPassed.length + srvPassed.length + sqlPassed.length
  };

  if (process.argv.includes('--live')) {
    report.live_supabase_results = await runLiveSupabaseVerification();
  }

  console.log(JSON.stringify(report, null, 2));
  try { httpServer.close(); } catch (e) {}
  process.exit(report.live_supabase_results?.failed?.length ? 2 : 0);
})();
