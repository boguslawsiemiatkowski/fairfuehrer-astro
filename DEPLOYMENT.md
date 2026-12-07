# Wdrożenie FairFührer (Astro 7 + Cloudflare Workers)

## 1. Architektura środowisk i sekretów

Projekt korzysta z modelu hybrydowego:
- **Lokalnie (dev):** Doppler → `.dev.vars` (`doppler secrets download --no-file --format env > .dev.vars`) lub `doppler run -- pnpm dev`.
- **GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)):** wyłącznie brama jakości `pnpm check` (`astro sync && astro check && vitest run`) — **zero sekretów Cloudflare w GitHubie**.
- **Cloudflare Workers Builds (natywna integracja Git):** automatyczny build i deploy środowisk `staging` (preview/staging branch) oraz `production` (`main`).

---

## 2. Podział zmiennych środowiskowych na Cloudflare Workers

> **Ważne:** W Cloudflare Workers zmienne **Build variables** (potrzebne przy `astro build`, czyli `PUBLIC_*`) konfiguruje się osobno od **Runtime Variables & Secrets** (dostępnych dla Workera w runtime przez `cloudflare:workers`). Sekrety Workera są *non-inheritable* — należy je ustawić osobno dla `staging` i `production`.

### A. Build Variables (Settings → Builds → Environment variables)
| Zmienna | Uwagi |
|---|---|
| `PUBLIC_DIRECTUS_URL` | `https://cms.fairfuehrer.guide` (lub staging Directus) |
| `PUBLIC_SUPABASE_URL` | URL projektu Supabase (Frankfurt) |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Klucz publiczny (anon / publishable) |
| `PUBLIC_MAPBOX_TOKEN` | Publiczny token Mapbox (ograniczony do domen `fairfuehrer.guide`) |
| `PUBLIC_TURNSTILE_SITE_KEY` | Publiczny klucz Cloudflare Turnstile |
| `PUBLIC_SITE_URL` | `https://www.fairfuehrer.guide` (staging: `https://staging.fairfuehrer.guide`) |
| `PUBLIC_GOOGLE_TAG_ID` | Opcjonalnie GA4 (ładowane dopiero po zgodzie cookies) |

### B. Runtime `vars` (już w `wrangler.jsonc`)
- `DIRECTUS_URL`
- `SITE_URL`
- `PAYPAL_MODE` (`sandbox` na `staging`, `production` na `production`)

### C. Runtime Worker Secrets (`wrangler secret put NAZWA --env <staging|production>`)
- `DIRECTUS_TOKEN`
- `SUPABASE_SECRET_KEY`
- `TURNSTILE_SECRET_KEY`
- `REVALIDATE_SECRET_TOKEN`
- `REVENUECAT_WEBHOOK_SECRET`
- `PAYPAL_CLIENT_ID`
- `PAYPAL_CLIENT_SECRET`
- `PAYPAL_SUBSCRIPTION_WEBHOOK_ID`
- `PAYPAL_PLAN_ID_NONPROFIT`
- `PAYPAL_PLAN_ID_MICRO`
- `PAYPAL_PLAN_ID_SMALL`
- `PAYPAL_PLAN_ID_MEDIUM`
- `PAYPAL_PLAN_ID_NONPROFIT_BRUTTO`
- `PAYPAL_PLAN_ID_MICRO_BRUTTO`
- `PAYPAL_PLAN_ID_SMALL_BRUTTO`
- `PAYPAL_PLAN_ID_MEDIUM_BRUTTO`

---

## 3. Checklista przed przełączeniem DNS (Cutover)

1. **Cloudflare Workers Builds (`staging`):**
   - Podłącz repozytorium do Cloudflare Workers.
   - Ustaw wszystkie 7 `PUBLIC_*` w **Build variables** oraz 16 sekretów w **Worker secrets** (`--env staging`).
   - Zweryfikuj działający deploy na `staging.fairfuehrer.guide`:
     - Strona główna `/`, `/liste`, `/karte` — sprawdź w DevTools nagłówki `Cache-Tag` i brak `Set-Cookie`.
     - Logowanie, rejestracja, reset hasła, `/konto/partner/audiopin` (upload zdjęcia i audio >10 MB), `/konto/partner/premium` (PayPal Sandbox), `/konto/reisender/redaktion`.
2. **Webhooki (po uruchomieniu `production`):**
   - **Directus Flows (Revalidate):** ustaw cel webhooka na `POST https://www.fairfuehrer.guide/api/revalidate` z nagłówkiem `Authorization: Bearer <REVALIDATE_SECRET_TOKEN>` (lub `x-revalidate-secret`).
   - **PayPal Live Webhook:** `POST https://www.fairfuehrer.guide/api/paypal/subscription-webhook` (eventy: `BILLING.SUBSCRIPTION.ACTIVATED`, `BILLING.SUBSCRIPTION.RENEWED`, `PAYMENT.SALE.COMPLETED`, `BILLING.SUBSCRIPTION.CANCELLED`, `BILLING.SUBSCRIPTION.SUSPENDED`, `BILLING.SUBSCRIPTION.EXPIRED`).
   - **RevenueCat Webhook:** `POST https://www.fairfuehrer.guide/api/revenuecat/webhook` z nagłówkiem `Authorization: Bearer <REVENUECAT_WEBHOOK_SECRET>`.
   - **Supabase Auth URL Configuration:** upewnij się, że `Site URL` i `Redirect URLs` zawierają `https://www.fairfuehrer.guide/callback` oraz `https://www.fairfuehrer.guide/passwort-zuruecksetzen`.
3. **Przełączenie DNS & audyt po cutoverze:**
   - Przepnij Custom Domain `www.fairfuehrer.guide` i `fairfuehrer.guide` na Worker `fairfuhrer-production` (stary Render zostaw w gotowości 48h jako szybki rollback).
   - Wykonaj audyt **Mozilla Observatory** (cel: A+) oraz **Lighthouse** (Mobile & Desktop) na `/`, `/liste`, `/karte`.
4. **Migracja mediów do Cloudflare R2 (po stabilnym cutoverze):**
   - Wszystkie adresy mediów są odizolowane w `src/lib/media.ts`. Po przełączeniu ruchu na Cloudflare Workers można bezpiecznie przenieść bucket Directusa na R2 i zaktualizować wyłącznie `src/lib/media.ts`.
