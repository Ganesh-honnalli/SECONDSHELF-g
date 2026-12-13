// Supabase Edge Function: ai-condition-assessment
// Proxies authenticated image-based inspection to hosted Python AI service,
// enforces official 6-tier payout rules server-side, and persists structured reports.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TIER_PAYOUT_PCT: Record<string, number> = {
  Excellent: 30,
  "Very Good": 28,
  Good: 25,
  Fair: 20,
  Poor: 15,
  "Very Poor": 10,
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authErr } = await supabaseClient.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const aiServiceUrl = Deno.env.get("AI_SERVICE_URL");
    if (!aiServiceUrl) {
      return new Response(
        JSON.stringify({
          error: "AI_SERVICE_URL secret is not configured in Supabase Edge Function secrets. Host ai-service/ and set AI_SERVICE_URL before calling cloud inspection.",
          operational: false,
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const upstream = await fetch(`${aiServiceUrl.replace(/\/$/, "")}/assess-book-condition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, user_id: user.id }),
    });
    const aiPayload = await upstream.json();
    const insp = aiPayload?.ai_inspection;

    if (!upstream.ok || !insp) {
      return new Response(JSON.stringify({ error: "AI inspection backend error", detail: aiPayload }), {
        status: upstream.status || 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Authoritative server-side payout verification
    if (insp.assessment_status === "assessed" && insp.condition_category && body.original_price > 0) {
      const authoritativePct = TIER_PAYOUT_PCT[insp.condition_category] ?? 10;
      const copies = Math.max(1, Number(body.copies || 1));
      const est = Number(((Number(body.original_price) * authoritativePct) / 100 * copies).toFixed(2));
      insp.payout_percentage = authoritativePct;
      if (insp.pricing) {
        insp.pricing.ai_payout_percentage = authoritativePct;
        insp.pricing.estimated_seller_amount = est;
      }
    }

    // Persist directly when request_id belongs to caller
    if (body.request_id) {
      await supabaseClient
        .from("book_requests")
        .update({
          ai_condition_score: insp.condition_score,
          ai_condition_category: insp.condition_category,
          ai_payout_percentage: insp.payout_percentage,
          ai_estimated_amount: insp.pricing?.estimated_seller_amount ?? null,
          ai_confidence_score: insp.confidence_score ?? 0,
          ai_review_status: insp.review_status,
          ai_model_version: insp.ai_model_version,
        })
        .eq("id", body.request_id)
        .eq("user_id", user.id);
    }

    return new Response(JSON.stringify({ success: true, ...aiPayload }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
