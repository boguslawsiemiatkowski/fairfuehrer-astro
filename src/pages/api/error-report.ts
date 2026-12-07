// src/pages/api/error-report.ts
import type { APIRoute } from "astro";
import { getDirectusEnv } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { errorReportSchema, firstZodError } from "@/lib/validations/api";

const NO_STORE = { "Cache-Control": "private, no-store" };

export const POST: APIRoute = async ({ request }) => {
  try {
    const clientIp = getClientIp(request);
    const rate = await checkRateLimit(`error-report:${clientIp}`, "api");
    if (!rate.allowed) {
      return Response.json(
        { error: "Too many error reports" },
        {
          status: 429,
          headers: {
            ...NO_STORE,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        },
      );
    }

    const parsed = errorReportSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return Response.json(
        { error: firstZodError(parsed.error) },
        { status: 400, headers: NO_STORE },
      );
    }

    const { DIRECTUS_URL: directusUrl, DIRECTUS_TOKEN: directusToken } =
      getDirectusEnv();
    if (!directusToken) {
      return Response.json({ received: false }, { status: 200, headers: NO_STORE });
    }

    const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;
    const { context, message, digest, url } = parsed.data;

    const res = await fetch(`${directusUrl}/items/web_error_logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${directusToken}`,
      },
      body: JSON.stringify({
        context,
        message,
        digest: digest ?? null,
        url: url ?? null,
        user_agent: userAgent,
        date_created: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      console.warn(
        `[error-report] Directus returned HTTP ${res.status} when logging to web_error_logs`,
      );
    }

    return Response.json({ received: true }, { status: 200, headers: NO_STORE });
  } catch {
    return Response.json({ received: false }, { status: 200, headers: NO_STORE });
  }
};
