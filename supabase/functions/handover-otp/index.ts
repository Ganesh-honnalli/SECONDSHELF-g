// Supabase Edge Function: handover-otp
// Generates CSPRNG SHA-256 salted OTPs, verifies owner OTP entry, and completes seller confirmation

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

    const { action, transaction_id, otp, ttl_minutes } = await req.json();
    if (!action || !transaction_id) {
      return new Response(JSON.stringify({ error: "Missing action or transaction_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let rpcName = "";
    let params: Record<string, unknown> = { p_transaction_id: transaction_id };
    if (action === "generate") {
      rpcName = "generate_handover_otp";
      params.p_ttl_minutes = ttl_minutes ?? 15;
    } else if (action === "verify_owner") {
      rpcName = "verify_handover_otp_by_owner";
      params.p_otp = otp ?? "";
    } else if (action === "confirm_seller") {
      rpcName = "confirm_handover_by_seller";
    } else {
      return new Response(JSON.stringify({ error: "Invalid action" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data, error } = await supabaseClient.rpc(rpcName, params);
    if (error) {
      return new Response(JSON.stringify({ success: false, error: error.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
