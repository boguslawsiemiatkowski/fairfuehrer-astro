// src/lib/turnstile.ts
// Serwerowa weryfikacja tokena Cloudflare Turnstile (Siteverify API).

import { getMiscEnv } from "./env";

export async function verifyTurnstileToken(
  token: string,
  remoteip?: string,
): Promise<boolean> {
  const { TURNSTILE_SECRET_KEY } = getMiscEnv();

  if (!TURNSTILE_SECRET_KEY) {
    console.error("Missing TURNSTILE_SECRET_KEY");
    return false;
  }

  const formData = new URLSearchParams();
  formData.append("secret", TURNSTILE_SECRET_KEY);
  formData.append("response", token);
  if (remoteip) {
    formData.append("remoteip", remoteip);
  }

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData.toString(),
        signal: AbortSignal.timeout(10000),
      },
    );

    const data = (await response.json()) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Turnstile verification error",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return false;
  }
}
