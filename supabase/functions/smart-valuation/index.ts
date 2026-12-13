// Supabase Edge Function: smart-valuation
// Explainable price estimation using existing valuation_rules, edition, demand & comparable listings

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } }
    );

    const { original_price, condition, ai_condition_grade, edition, category, title, copies = 1 } = await req.json();
    const mrp = Number(original_price || 0);
    if (mrp <= 0) {
      return new Response(JSON.stringify({ error: "Original price must be positive" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: rules } = await supabaseClient.from("valuation_rules").select("condition_name, max_percentage");
    const ruleMap: Record<string, number> = {
      "Like New": 30,
      "Good": 30,
      "Used": 20,
      "Old or Damaged": 15,
    };
    (rules || []).forEach((r) => { ruleMap[r.condition_name] = Number(r.max_percentage); });

    const gradeToCond: Record<string, string> = { A: "Like New", B: "Good", C: "Used", D: "Old or Damaged" };
    const effectiveCondition = gradeToCond[ai_condition_grade] || condition || "Good";
    const baseCapPct = ruleMap[effectiveCondition] ?? 20;

    // Edition factor
    let editionAdj = 0;
    let editionNote = "Standard edition factor (0%)";
    if (edition && /\b(202[3-6]|latest|4\dth|new)\b/i.test(edition)) {
      editionAdj = 0;
      editionNote = "Recent/current edition retains full condition cap (0%)";
    } else if (edition && /\b(1st|2nd|old|19\d\d|200\d|201[0-5])\b/i.test(edition)) {
      editionAdj = -3;
      editionNote = "Older edition deduction (-3% of MRP)";
    }

    // Demand & comparable listings query
    let demandCount = 0;
    let avgComparableOffer = 0;
    if (title) {
      const firstWord = String(title).trim().split(/\s+/)[0];
      if (firstWord.length >= 3) {
        const { data: comps } = await supabaseClient
          .from("book_requests")
          .select("id, total_estimated_payout")
          .ilike("title", `%${firstWord}%`)
          .limit(10);
        demandCount = (comps || []).length;
        if (demandCount > 0) {
          avgComparableOffer = comps!.reduce((s, c) => s + Number(c.total_estimated_payout || 0), 0) / demandCount;
        }
      }
    }

    const maxCapTotal = Number(((mrp * (baseCapPct / 100)) * copies).toFixed(2));
    const effectivePct = Math.max(5, Math.min(baseCapPct, baseCapPct + editionAdj));
    const suggested = Number(((mrp * (effectivePct / 100)) * copies).toFixed(2));
    const minRange = Number(Math.max(10, suggested * 0.80).toFixed(2));
    const maxRange = maxCapTotal;

    return new Response(
      JSON.stringify({
        original_price: mrp,
        copies,
        effective_condition: effectiveCondition,
        admin_cap_percentage: baseCapPct,
        suggested_resale_amount: suggested,
        estimated_range_min: minRange,
        estimated_range_max: maxRange,
        comparable_listings_count: demandCount,
        avg_comparable_payout: Number(avgComparableOffer.toFixed(2)),
        explanation: [
          `Admin rule for '${effectiveCondition}': up to ${baseCapPct}% of MRP (₹${mrp} × ${baseCapPct}% × ${copies} = ₹${maxCapTotal}).`,
          editionNote,
          demandCount > 0
            ? `${demandCount} similar marketplace listing(s) found (avg est. ₹${avgComparableOffer.toFixed(2)}).`
            : "No prior comparable listings found; priced directly from admin condition rule.",
        ],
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
