// src/pages/api/partner/set-company-size.ts
import type { APIRoute } from "astro";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const VALID_SIZES = ["nonprofit", "micro", "small", "medium"] as const;
type CompanySize = (typeof VALID_SIZES)[number];
const NO_STORE = { "Cache-Control": "private, no-store" };

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const supabase = createSupabaseServerClient(request, cookies);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json(
        { error: "Nicht autorisiert." },
        { status: 401, headers: NO_STORE },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      company_size?: string;
    };
    const companySize = body.company_size ?? "";

    if (!VALID_SIZES.includes(companySize as CompanySize)) {
      return Response.json(
        { error: "Ungültige Unternehmensgröße." },
        { status: 400, headers: NO_STORE },
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile || profile.role !== "partner") {
      return Response.json(
        { error: "Nur für Partner." },
        { status: 403, headers: NO_STORE },
      );
    }

    const { error } = await supabase
      .from("profiles")
      .update({ company_size: companySize })
      .eq("id", user.id);

    if (error) {
      console.error("set-company-size error:", error);
      return Response.json(
        { error: "Aktualisierung fehlgeschlagen." },
        { status: 500, headers: NO_STORE },
      );
    }

    return Response.json({ success: true }, { status: 200, headers: NO_STORE });
  } catch (error) {
    console.error("set-company-size error:", error);
    return Response.json(
      { error: "Es ist ein Serverfehler aufgetreten." },
      { status: 500, headers: NO_STORE },
    );
  }
};
