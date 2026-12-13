// Supabase Edge Function: validate-book-offer
// Enforces admin-configured valuation caps on public.book_requests & public.book_offers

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
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: userErr } = await supabaseClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { book_request_id, offered_amount, reason } = await req.json();
    if (!book_request_id || !offered_amount) {
      return new Response(
        JSON.stringify({ error: "Missing required fields: book_request_id, offered_amount" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: stall, error: stallErr } = await supabaseClient
      .from("book_stalls")
      .select("id, approval_status")
      .eq("user_id", user.id)
      .maybeSingle();

    if (stallErr || !stall || stall.approval_status !== "approved") {
      return new Response(
        JSON.stringify({ error: "Forbidden: Approved book stall account required." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: bookReq, error: reqErr } = await supabaseClient
      .from("book_requests")
      .select("id, user_id, title, original_price, book_condition, copies, stall_final_condition")
      .eq("id", book_request_id)
      .single();

    if (reqErr || !bookReq) {
      return new Response(JSON.stringify({ error: "Book request not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: rules } = await supabaseClient
      .from("valuation_rules")
      .select("condition_name, max_percentage");

    const effectiveCondition = bookReq.stall_final_condition || bookReq.book_condition || "Used";
    const rule = (rules || []).find((r) => r.condition_name === effectiveCondition);
    const maxPct = Number(rule?.max_percentage ?? (effectiveCondition === "Old or Damaged" ? 15 : effectiveCondition === "Used" ? 20 : 30));
    const maxAllowedTotal = Number(
      (Number(bookReq.original_price) * (maxPct / 100) * Number(bookReq.copies || 1)).toFixed(2)
    );

    if (Number(offered_amount) <= 0 || Number(offered_amount) > maxAllowedTotal) {
      return new Response(
        JSON.stringify({
          error: `Offered amount ₹${offered_amount} exceeds server condition cap ₹${maxAllowedTotal.toFixed(2)} (${effectiveCondition}: max ${maxPct}%).`,
          max_allowed: maxAllowedTotal,
          max_percentage: maxPct,
        }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: offer, error: offerErr } = await supabaseClient
      .from("book_offers")
      .insert({
        request_id: book_request_id,
        stall_id: stall.id,
        offered_amount: Number(offered_amount),
        max_allowed_amount: maxAllowedTotal,
        is_lower_than_estimate: Number(offered_amount) < maxAllowedTotal,
        reason: reason || "Server-validated condition offer",
        status: "Pending",
      })
      .select()
      .single();

    if (offerErr) throw offerErr;

    await supabaseClient
      .from("book_requests")
      .update({ status: "Offer Received" })
      .eq("id", book_request_id);

    return new Response(
      JSON.stringify({ success: true, offer, max_allowed: maxAllowedTotal, max_percentage: maxPct }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
