// Supabase Edge Function: smart-recycler-match
// Ranks approved, non-suspended, available recyclers with sufficient capacity and matching service radius

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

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

    const { pickup_lat, pickup_lon, pickup_city, pickup_pin, estimated_weight_kg, paper_type } = await req.json();
    const weight = Number(estimated_weight_kg || 0);
    if (weight < 10.0) {
      return new Response(
        JSON.stringify({ error: "Minimum 10 kg required for recycler matching." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: owners, error } = await supabaseClient
      .from("scrap_owners")
      .select("id, user_id, business_name, owner_name, base_area, city, district, pincode, latitude, longitude, service_radius_km, max_daily_capacity_kg, current_load_kg, is_available, approval_status, supported_paper_types")
      .eq("approval_status", "approved");

    if (error) throw error;

    const { data: scores } = await supabaseClient.from("trust_scores").select("user_id, score");
    const scoreMap = new Map((scores || []).map((s) => [s.user_id, Number(s.score)]));

    const ranked = [];
    for (const o of owners || []) {
      if (o.is_available === false) continue;

      const maxCap = Number(o.max_daily_capacity_kg ?? 500);
      const curLoad = Number(o.current_load_kg ?? 0);
      const remainingCap = Math.max(0, maxCap - curLoad);
      if (remainingCap < weight) continue; // Do not assign recycler that cannot handle quantity

      if (paper_type && Array.isArray(o.supported_paper_types) && o.supported_paper_types.length > 0) {
        if (!o.supported_paper_types.includes(paper_type)) continue;
      }

      let distKm = 999;
      let locationEligible = false;
      if (pickup_lat != null && pickup_lon != null && o.latitude != null && o.longitude != null) {
        distKm = haversineKm(Number(pickup_lat), Number(pickup_lon), Number(o.latitude), Number(o.longitude));
        const maxRadius = Number(o.service_radius_km ?? 25);
        locationEligible = distKm <= maxRadius;
      } else {
        const cityMatch = pickup_city && (o.city || "").toLowerCase() === String(pickup_city).toLowerCase();
        const pinPrefix = pickup_pin && o.pincode && String(pickup_pin).slice(0, 3) === String(o.pincode).slice(0, 3);
        if (cityMatch) {
          distKm = 5.0;
          locationEligible = true;
        } else if (pinPrefix) {
          distKm = 12.0;
          locationEligible = true;
        }
      }

      if (!locationEligible) continue; // Do not assign recycler who cannot serve the location

      const perfScore = scoreMap.get(o.user_id) ?? 75.0;
      const distScore = Math.max(0, 45 * (1 - distKm / Number(o.service_radius_km ?? 25)));
      const capScore = Math.min(25, (remainingCap / Math.max(1, maxCap)) * 25);
      const perfWeighted = (perfScore / 100) * 30;
      const matchScore = Number((distScore + capScore + perfWeighted).toFixed(2));

      ranked.push({
        scrap_owner_id: o.id,
        user_id: o.user_id,
        business_name: o.business_name,
        city: o.city || o.base_area,
        distance_km: Number(distKm.toFixed(2)),
        remaining_capacity_kg: remainingCap,
        performance_score: perfScore,
        match_score: matchScore,
      });
    }

    ranked.sort((a, b) => b.match_score - a.match_score);
    return new Response(JSON.stringify({ matches: ranked }), {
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
