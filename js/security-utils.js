// ====================================================================
// SECOND SHELF - Security, Sanitizing, ISBN, Similarity, Hashing & Quality Utils
// ====================================================================

window.SecondShelfSecurity = (function () {
  const DISPOSABLE_DOMAINS_FALLBACK = new Set([
    'mailinator.com', 'tempmail.com', 'temp-mail.org', 'guerrillamail.com',
    'yopmail.com', '10minutemail.com', 'throwawaymail.com', 'trashmail.com',
    'getnada.com', 'fakeinbox.com', 'sharklasers.com', 'dispostable.com',
    'maildrop.cc', 'mohmal.com', 'mintemail.com'
  ]);

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanIsbn(raw) {
    return String(raw || '').replace(/[^0-9Xx]/g, '').toUpperCase();
  }

  function validateIsbn10(code) {
    const c = cleanIsbn(code);
    if (c.length !== 10 || c === '0000000000' || c === '1234567890') return false;
    let total = 0;
    for (let i = 0; i < 10; i++) {
      const ch = c[i];
      let val = 0;
      if (i === 9 && ch === 'X') val = 10;
      else if (/^\d$/.test(ch)) val = parseInt(ch, 10);
      else return false;
      total += (10 - i) * val;
    }
    return total % 11 === 0;
  }

  function validateIsbn13(code) {
    const c = cleanIsbn(code);
    if (c.length !== 13 || !/^\d{13}$/.test(c) || c === '9780000000000') return false;
    if (!c.startsWith('978') && !c.startsWith('979')) return false;
    let total = 0;
    for (let i = 0; i < 12; i++) {
      total += parseInt(c[i], 10) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (total % 10)) % 10;
    return check === parseInt(c[12], 10);
  }

  function isbn10To13(isbn10) {
    const c = cleanIsbn(isbn10);
    if (!validateIsbn10(c)) return null;
    const core = '978' + c.slice(0, 9);
    let total = 0;
    for (let i = 0; i < 12; i++) {
      total += parseInt(core[i], 10) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (total % 10)) % 10;
    return core + String(check);
  }

  function isbn13To10(isbn13) {
    const c = cleanIsbn(isbn13);
    if (!validateIsbn13(c) || !c.startsWith('978')) return null;
    const core = c.slice(3, 12);
    let total = 0;
    for (let i = 0; i < 9; i++) {
      total += (10 - i) * parseInt(core[i], 10);
    }
    const rem = (11 - (total % 11)) % 11;
    return core + (rem === 10 ? 'X' : String(rem));
  }

  function validateIsbn(raw) {
    const cleaned = cleanIsbn(raw);
    if (!cleaned) {
      return { valid: false, format: null, cleaned: '', isbn10: null, isbn13: null, reason: 'No ISBN provided' };
    }
    if (cleaned.length === 10) {
      const ok = validateIsbn10(cleaned);
      return {
        valid: ok,
        format: 'ISBN-10',
        cleaned,
        isbn10: ok ? cleaned : null,
        isbn13: ok ? isbn10To13(cleaned) : null,
        reason: ok ? 'Valid ISBN-10 checksum' : 'Invalid ISBN-10 mod-11 checksum'
      };
    }
    if (cleaned.length === 13) {
      const ok = validateIsbn13(cleaned);
      return {
        valid: ok,
        format: 'ISBN-13',
        cleaned,
        isbn10: ok ? isbn13To10(cleaned) : null,
        isbn13: ok ? cleaned : null,
        reason: ok ? 'Valid ISBN-13 checksum' : 'Invalid ISBN-13 mod-10 checksum'
      };
    }
    return {
      valid: false,
      format: 'invalid_length',
      cleaned,
      isbn10: null,
      isbn13: null,
      reason: `ISBN must be 10 or 13 characters (got ${cleaned.length})`
    };
  }

  function extractIsbnsFromText(text) {
    if (!text) return [];
    const seen = new Set();
    const out = [];
    const regexes = [
      /(?:ISBN(?:-1[03])?[:\s]*)([0-9Xx][0-9\-\sXx]{8,17}[0-9Xx])/gi,
      /\b(97[89][-\s]?(?:[0-9][-\s]?){9}[0-9])\b/g,
      /\b((?:[0-9][-\s]?){9}[0-9Xx])\b/g
    ];
    for (const rx of regexes) {
      let m;
      while ((m = rx.exec(text)) !== null) {
        const cleaned = cleanIsbn(m[1]);
        if ((cleaned.length === 10 || cleaned.length === 13) && !seen.has(cleaned)) {
          seen.add(cleaned);
          out.push(validateIsbn(cleaned));
        }
      }
    }
    out.sort((a, b) => (b.valid ? 1 : 0) - (a.valid ? 1 : 0));
    return out;
  }

  function normalizeText(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function levenshteinRatio(a, b) {
    const s1 = normalizeText(a);
    const s2 = normalizeText(b);
    if (!s1 || !s2) return 0;
    const m = s1.length;
    const n = s2.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return 1 - dp[m][n] / Math.max(m, n);
  }

  function stringSimilarity(a, b) {
    const na = normalizeText(a);
    const nb = normalizeText(b);
    if (!na || !nb) return 0;
    const lev = levenshteinRatio(na, nb);
    const setA = new Set(na.split(' ').filter(Boolean));
    const setB = new Set(nb.split(' ').filter(Boolean));
    let inter = 0;
    setA.forEach(t => { if (setB.has(t)) inter++; });
    const union = new Set([...setA, ...setB]).size;
    const jaccard = union > 0 ? inter / union : 0;
    const containment = Math.min(setA.size, setB.size) > 0 ? inter / Math.min(setA.size, setB.size) : 0;
    return Number((Math.min(1, 0.45 * lev + 0.30 * jaccard + 0.25 * containment) * 100).toFixed(2));
  }

  function extractBookMetadataFromOcr(ocrText) {
    if (!ocrText) return { title: null, author: null, publisher: null, edition: null };
    const lines = ocrText.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const joined = lines.join(' ');
    const edMatch = joined.match(/\b(\d+(?:st|nd|rd|th)?\s+edition|\d+(?:st|nd|rd|th)?\s+ed\.?|revised edition|international edition)\b/i);
    const auMatch = ocrText.match(/(?:author\s*[:\-]\s*|\bby\s+)([A-Z][a-zA-Z.\s]{2,45})/);
    const pubMatch = joined.match(/(?:publisher\s*[:\-]\s*|published by\s+)([A-Za-z0-9\s.&]{3,45})|\b(McGraw\s*Hill|Pearson|Oxford|Cambridge|Wiley|Springer|Khanna|S\.?\s*Chand|O'Reilly|PHI|Tata McGraw|Prentice Hall|Arihant|NCERT)\b/i);
    let title = null;
    for (const ln of lines) {
      if (ln.length >= 4 && !/isbn|price|rs\.?|edition|copyright/i.test(ln)) {
        title = ln.slice(0, 120);
        break;
      }
    }
    return {
      title,
      author: auMatch ? auMatch[1].trim() : null,
      publisher: pubMatch ? (pubMatch[1] || pubMatch[2] || '').trim() : null,
      edition: edMatch ? edMatch[1].trim() : null
    };
  }

  async function sha256HexFromArrayBuffer(buf) {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return '';
  }

  async function analyzeFileInBrowser(file, label = 'photo') {
    const arrayBuffer = await file.arrayBuffer();
    const sha256 = await sha256HexFromArrayBuffer(arrayBuffer);
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = dataUrl;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    // 1. Sample 128x128 for blur/lighting/contrast metrics
    const sw = 128, sh = 128;
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, sw, sh);
    const px = ctx.getImageData(0, 0, sw, sh).data;

    const luma = new Float32Array(sw * sh);
    let sum = 0;
    for (let i = 0; i < sw * sh; i++) {
      const y = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      luma[i] = y;
      sum += y;
    }
    const meanBrightness = sum / luma.length;
    let varSum = 0;
    for (let i = 0; i < luma.length; i++) {
      const d = luma[i] - meanBrightness;
      varSum += d * d;
    }
    const contrastStd = Math.sqrt(varSum / luma.length);

    // 2D Laplacian variance blur check
    let lapSum = 0, lapSqSum = 0, lapCount = 0;
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const idx = y * sw + x;
        const lap = -4 * luma[idx] + luma[idx - 1] + luma[idx + 1] + luma[idx - sw] + luma[idx + sw];
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }
    const lapMean = lapSum / Math.max(1, lapCount);
    const blurVar = lapSqSum / Math.max(1, lapCount) - lapMean * lapMean;

    // 2. 64-bit Difference Perceptual Hash (dHash on 9x8 grayscale grid)
    const dCanvas = document.createElement('canvas');
    dCanvas.width = 9;
    dCanvas.height = 8;
    const dCtx = dCanvas.getContext('2d');
    dCtx.drawImage(img, 0, 0, 9, 8);
    const dPx = dCtx.getImageData(0, 0, 9, 8).data;
    let bits = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const iL = (y * 9 + x) * 4;
        const iR = (y * 9 + x + 1) * 4;
        const gL = 0.299 * dPx[iL] + 0.587 * dPx[iL + 1] + 0.114 * dPx[iL + 2];
        const gR = 0.299 * dPx[iR] + 0.587 * dPx[iR + 1] + 0.114 * dPx[iR + 2];
        bits += gL > gR ? '1' : '0';
      }
    }
    let phashHex = '';
    for (let i = 0; i < 64; i += 4) {
      phashHex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    }

    const warnings = [];
    let status = 'passed';
    if (w < 200 || h < 200) {
      warnings.push(`${label}: Low resolution (${w}x${h}px). Capture the full page/cover clearly.`);
      status = 'rejected';
    }
    if (blurVar < 55) {
      warnings.push(`${label}: Blurry photograph detected (focus score=${blurVar.toFixed(1)}). Retake for clearer OCR.`);
      if (status === 'passed') status = 'warning';
    }
    if (meanBrightness < 45) {
      warnings.push(`${label}: Insufficient lighting / underexposed photo.`);
      if (status === 'passed') status = 'warning';
    } else if (meanBrightness > 235) {
      warnings.push(`${label}: Overexposed glare / washout detected.`);
      if (status === 'passed') status = 'warning';
    }
    if (contrastStd < 15) {
      warnings.push(`${label}: Frame appears blank or severely incomplete.`);
      status = 'rejected';
    }

    return {
      label,
      file,
      dataUrl,
      width: w,
      height: h,
      blur_score: Number(blurVar.toFixed(2)),
      brightness_score: Number(meanBrightness.toFixed(2)),
      contrast_score: Number(contrastStd.toFixed(2)),
      quality_status: status,
      warnings,
      sha256,
      phash: phashHex
    };
  }

  function hammingHexDistance(hexA, hexB) {
    if (!hexA || !hexB || hexA.length !== hexB.length) return null;
    let dist = 0;
    for (let i = 0; i < hexA.length; i++) {
      let x = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
      while (x) {
        dist += x & 1;
        x >>= 1;
      }
    }
    return dist;
  }

  async function checkEmailSecurityRisk(email, phone = '', supabaseClient = null, eventType = 'signup_check') {
    const clean = String(email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
    if (!emailRegex.test(clean)) {
      return { valid: false, risk_score: 90, risk_level: 'high', is_disposable: false, signals: ['invalid_email_syntax'], requires_review: true };
    }
    const domain = clean.split('@')[1];
    let isDisposable = DISPOSABLE_DOMAINS_FALLBACK.has(domain);
    const signals = [];
    let riskScore = 0;

    if (supabaseClient) {
      try {
        const { data: domRow } = await supabaseClient
          .from('disposable_email_domains')
          .select('domain')
          .eq('domain', domain)
          .eq('is_active', true)
          .maybeSingle();
        if (domRow) isDisposable = true;
      } catch (e) {}
    }

    if (isDisposable) {
      signals.push(`disposable_email_domain:${domain}`);
      riskScore += 65;
    } else if (!['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com', 'proton.me', 'protonmail.com'].includes(domain) && !domain.endsWith('.edu') && !domain.endsWith('.ac.in')) {
      signals.push(`unfamiliar_domain:${domain}`);
      riskScore += 10; // Flagged for risk context only; NEVER auto-rejected solely on unfamiliar provider
    }

    // Client-side sliding window cooldown check (4+ attempts in 10 minutes triggers rapid_repeated_submissions risk signal)
    try {
      const storageKey = `ss_rate_win_${eventType}`;
      const nowMs = Date.now();
      const win = JSON.parse(localStorage.getItem(storageKey) || '[]').filter(ts => nowMs - ts < 10 * 60 * 1000);
      win.push(nowMs);
      localStorage.setItem(storageKey, JSON.stringify(win.slice(-20)));
      if (win.length >= 5) {
        signals.push('rapid_repeated_submissions');
        riskScore += 30;
      }
    } catch (e) {}

    if (supabaseClient && riskScore >= 25) {
      try {
        await supabaseClient.from('account_risk_events').insert([{
          email: clean,
          event_type: eventType,
          risk_score: Math.min(100, riskScore),
          risk_level: riskScore >= 80 ? 'critical' : riskScore >= 55 ? 'high' : 'medium',
          signals,
          requires_additional_verification: riskScore >= 50,
          status: 'open'
        }]);
      } catch (e) {}
    }

    return {
      valid: true,
      domain,
      is_disposable: isDisposable,
      risk_score: riskScore,
      risk_level: riskScore >= 80 ? 'critical' : riskScore >= 55 ? 'high' : riskScore >= 25 ? 'medium' : 'low',
      signals,
      requires_review: riskScore >= 50
    };
  }

  return {
    escapeHtml,
    cleanIsbn,
    validateIsbn,
    validateIsbn10,
    validateIsbn13,
    extractIsbnsFromText,
    normalizeText,
    stringSimilarity,
    extractBookMetadataFromOcr,
    analyzeFileInBrowser,
    hammingHexDistance,
    checkEmailSecurityRisk
  };
})();
