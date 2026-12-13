// Supabase Edge Function: security-risk-check
// Validates email syntax/domain against disposable_email_domains and logs risk-based review alerts
// Security policy: unfamiliar providers trigger review, never blind permanent rejection

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const STANDARD_PROVIDERS = new Set(["gmail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com", "proton.me", "protonmail.com"]);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );

    const { email, phone, user_id, event_type = "signup_check" } = await req.json();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      return new Response(
        JSON.stringify({ valid_syntax: false, risk_score: 90, risk_level: "high", reason: "Invalid email syntax." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const domain = cleanEmail.split("@")[1];
    const signals: string[] = [];
    let riskScore = 0;

    // 1. Check updatable DB disposable domain table
    const { data: dispRow } = await supabaseAdmin
      .from("disposable_email_domains")
      .select("domain")
      .eq("domain", domain)
      .eq("is_active", true)
      .maybeSingle();

    if (dispRow) {
      signals.push(`disposable_email_domain:${domain}`);
      riskScore += 65;
    } else if (!STANDARD_PROVIDERS.has(domain) && !domain.endsWith(".edu") && !domain.endsWith(".ac.in")) {
      // Unfamiliar domains are NEVER auto-rejected solely for unfamiliarity; flag lightly for telemetry only
      signals.push(`custom_or_uncommon_domain:${domain}`);
      riskScore += 10;
    }

    // 2. Repeated phone or email pattern checks
    if (phone) {
      const { count } = await supabaseAdmin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("phone", String(phone).trim());
      if ((count ?? 0) >= 2) {
        signals.push(`shared_phone_multiple_accounts:${count}`);
        riskScore += 25;
      }
    }

    // 3. Recent repeated alerts for same email
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
    const { count: recentCount } = await supabaseAdmin
      .from("account_risk_events")
      .select("id", { count: "exact", head: true })
      .eq("email", cleanEmail)
      .gte("created_at", oneHourAgo);

    if ((recentCount ?? 0) >= 3) {
      signals.push(`repeated_registration_attempts:${recentCount}`);
      riskScore += 20;
    }

    riskScore = Math.min(100, riskScore);
    const riskLevel = riskScore >= 80 ? "critical" : riskScore >= 55 ? "high" : riskScore >= 25 ? "medium" : "low";
    const requiresAdditionalVerification = riskScore >= 50;

    if (riskScore >= 25 || dispRow) {
      await supabaseAdmin.from("account_risk_events").insert({
        user_id: user_id || null,
        email: cleanEmail,
        event_type,
        risk_score: riskScore,
        risk_level: riskLevel,
        signals,
        requires_additional_verification: requiresAdditionalVerification,
        status: "open",
      });
    }

    return new Response(
      JSON.stringify({
        valid_syntax: true,
        domain,
        is_disposable: Boolean(dispRow),
        risk_score: riskScore,
        risk_level: riskLevel,
        signals,
        requires_additional_verification: requiresAdditionalVerification,
        blocked: false, // Risk-based review, not blind provider block
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
