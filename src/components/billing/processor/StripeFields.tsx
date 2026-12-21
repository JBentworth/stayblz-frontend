import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { loadStripe } from "@stripe/stripe-js/pure";
import type { Appearance, CustomFontSource, Stripe, StripeElements, StripeError, StripePaymentElement, StripePaymentElementOptions } from "@stripe/stripe-js";
import { ApiError } from "../../../api";
import { useTheme, type Theme } from "../../../theme";
import type { CollectContext, CollectResult, HostedFieldsProps, FieldsHandle } from "./hosted";
import type { ProcessorConfig } from "./processor";

/**
 * Stripe's own card fields (its Payment Element) for every Stayblz card form (registered in hosted.ts).
 * The card number, expiry and security code are typed into Stripe's frame and go straight to Stripe. Stayblz only
 * gets back Stripe's id for the card (pm_…); the server then asks Stripe for the brand, last 4 digits and expiry.
 *   purpose "save": Stripe checks the card for later use (a SetupIntent the API starts), then the id is saved.
 *   purpose "pay":  Stripe turns the card into an id used once, for this bill only.
 * A card uses the Payment Element. A US bank account uses Financial Connections (collectBankAccountForSetup): the
 * person signs in to their bank in Stripe's own window, and the bank itself confirms the account. A connected account
 * is kept while the form is open, so a second try doesn't ask for the bank again.
 * Apple Pay, Google Pay and Link stay off.
 * Stripe.js loads only when a card form is shown, from js.stripe.com (allowed in vercel.json's CSP).
 */

const PUBLISHABLE_KEY = /^pk_(test|live)_[A-Za-z0-9]{10,247}$/;
const SETUP_SECRET = /^seti_[A-Za-z0-9]{8,255}_secret_[A-Za-z0-9]{8,255}$/;
const CHECK_SECRET = /^(pi|seti)_[A-Za-z0-9]{8,255}_secret_[A-Za-z0-9]{8,255}$/;
const CARD_ID = /^pm_[A-Za-z0-9]{8,255}$/;

const WORDS = {
  loading: "The card form is still loading. Try again in a moment.",
  failed: "The card form couldn't load. Check your connection, then try again.",
  unavailable: "Card payments aren't available right now. Try again later.",
  bankFailed: "The bank connection couldn't load. Check your connection, then try again.",
  bankName: "Enter the name on the bank account.",
  bankEmail: "Enter your email address. The bank authorization is sent there.",
  receiptEmail: "Check the email address for your receipt, or leave it empty.",
  bankNotConnected: "The bank account wasn't connected. Try again, or use a card.",
  bankConfirming: "Your bank is still confirming this account. Try again in a moment.",
  check: "Check the card details: the form shows what to fix.",
  name: "Enter the name on the card.",
  declined: "The card was declined. Try another card or contact your bank.",
  funds: "There isn't enough money on this card. Try another card.",
  expired: "The card has expired. Try another card.",
  cvc: "The card's security code is wrong. Check it and try again.",
  number: "The card number is wrong. Check it and try again.",
  zip: "The ZIP code doesn't match the card. Check it and try again.",
  expiry: "The card's expiry date is wrong. Check it and try again.",
  notConfirmed: "The card wasn't confirmed with your bank. Try again, or try another card.",
  busy: "The card couldn't be checked right now. Try again in a moment.",
  offline: "The card service couldn't be reached. Check your connection and try again.",
  notSaved: "The card wasn't saved. Try again, or try another card.",
  problem: "Something went wrong with the card form. Refresh the page and try again.",
};

/** The publishable key from the server, only if it is one and its mode matches Stayblz's (never live fields in test mode). */
function usableKey(config: ProcessorConfig): string | null {
  const key = config.publishableKey;
  if (!key || !PUBLISHABLE_KEY.test(key)) return null;
  return key.startsWith("pk_live_") === config.live ? key : null;
}

/** One Stripe.js per key for the whole page; a failed load is forgotten so "Try again" loads it again. */
const loaded = new Map<string, Promise<Stripe | null>>();
function stripeFor(key: string): Promise<Stripe | null> {
  const known = loaded.get(key);
  if (known) return known;
  const next = loadStripe(key).catch((error: unknown) => {
    loaded.delete(key);
    throw error;
  });
  loaded.set(key, next);
  return next;
}

/** Plain words for Stripe's answer (never Stripe's own text). Lost, stolen and fraud declines read as a plain decline. */
function stripeWords(error: StripeError): { error: string; field?: string } {
  switch (error.code) {
    case "expired_card":
      return { error: WORDS.expired, field: "card" };
    case "incorrect_cvc":
    case "invalid_cvc":
      return { error: WORDS.cvc, field: "card" };
    case "incorrect_number":
    case "invalid_number":
      return { error: WORDS.number, field: "card" };
    case "incorrect_zip":
      return { error: WORDS.zip, field: "card" };
    case "invalid_expiry_month":
    case "invalid_expiry_year":
      return { error: WORDS.expiry, field: "card" };
    case "setup_intent_authentication_failure":
    case "payment_intent_authentication_failure":
      return { error: WORDS.notConfirmed };
    case "processing_error":
      return { error: WORDS.busy };
  }
  switch (error.type) {
    case "validation_error":
      return { error: WORDS.check, field: "card" };
    case "card_error":
      return { error: error.decline_code === "insufficient_funds" ? WORDS.funds : WORDS.declined, field: "card" };
    case "api_connection_error":
      return { error: WORDS.offline };
    case "api_error":
    case "rate_limit_error":
      return { error: WORDS.busy };
    default:
      return { error: WORDS.problem };
  }
}

/** Saving: the API starts Stripe's card check and gives its secret (used once, never kept). */
async function setupSecret(startSetup: NonNullable<CollectContext["startSetup"]>, type: "card" | "bank", holder?: { name: string; email: string }): Promise<{ secret: string; error?: undefined } | { error: string }> {
  try {
    const { clientSecret } = await startSetup(type, holder);
    return clientSecret && SETUP_SECRET.test(clientSecret) ? { secret: clientSecret } : { error: WORDS.unavailable };
  } catch (error) {
    // The API's own plain words (signed out, too many tries, no connection…).
    return { error: error instanceof ApiError ? error.message : WORDS.problem };
  }
}

interface Drawn {
  stripe: Stripe;
  elements: StripeElements;
  element: StripePaymentElement;
}

async function collectCard({ stripe, elements }: Drawn, holderName: string, { purpose, startSetup }: CollectContext): Promise<CollectResult> {
  try {
    // Stripe checks what was typed and marks what's missing in its own fields.
    const checked = await elements.submit();
    if (checked.error) return stripeWords(checked.error);
    if (!holderName) return { error: WORDS.name, field: "name" };
    const billing_details = { name: holderName };
    if (purpose === "pay") {
      const made = await stripe.createPaymentMethod({ elements, params: { billing_details } });
      if (made.error) return stripeWords(made.error);
      return CARD_ID.test(made.paymentMethod.id) ? { payload: { type: "card", token: made.paymentMethod.id, holderName } } : { error: WORDS.problem };
    }
    if (!startSetup) return { error: WORDS.problem };
    const setup = await setupSecret(startSetup, "card");
    if (setup.error !== undefined) return { error: setup.error };
    // Shows the bank's check (3-D Secure) in Stripe's own window when the bank asks for one. Cards never leave the page.
    const saved = await stripe.confirmSetup({ elements, clientSecret: setup.secret, confirmParams: { payment_method_data: { billing_details } }, redirect: "if_required" });
    if (saved.error) return stripeWords(saved.error);
    const method = saved.setupIntent.payment_method;
    const cardId = typeof method === "string" ? method : method?.id;
    if (saved.setupIntent.status === "succeeded" && cardId && CARD_ID.test(cardId)) return { payload: { type: "card", token: cardId, holderName } };
    return { error: WORDS.notSaved };
  } catch {
    // Stripe.js itself failed (for example the page is out of date): nothing was charged or saved.
    return { error: WORDS.problem };
  }
}

/** Fallbacks for the theme tokens below (the same values as layout-glass.css), for a form drawn outside the glass shell. */
const FALLBACK: Record<Theme, Record<string, string>> = {
  light: {
    "--gx-accent": "#0d9f74",
    "--gx-surface-solid": "#ffffff",
    "--gx-text": "#0b1324",
    "--gx-text-2": "#334155",
    "--gx-muted": "#64748b",
    "--gx-danger": "#e11d48",
    "--gx-field-strong": "rgba(255, 255, 255, 0.9)",
    "--gx-border-strong": "rgba(15, 23, 42, 0.14)",
  },
  dark: {
    "--gx-accent": "#5fe3a9",
    "--gx-surface-solid": "#0b1f14",
    "--gx-text": "#ecf5ef",
    "--gx-text-2": "#c4d6cb",
    "--gx-muted": "#8daa99",
    "--gx-danger": "#fb7185",
    "--gx-field-strong": "rgba(220, 255, 235, 0.08)",
    "--gx-border-strong": "rgba(200, 255, 225, 0.18)",
  },
};
// Stripe's main colours take hex only (no rgba() and no var()); the rules below also take rgba().
const HEX = /^#(?:[0-9a-f]{3}){1,2}$/i;
const COLOR = /^(?:#(?:[0-9a-f]{3}){1,2}|rgba?\([\d\s.,%]+\))$/i;

/** Stripe's fields in Stayblz's own look, read from the page's theme tokens so they follow light and dark mode. */
function appearanceFor(node: HTMLElement | null, theme: Theme): Appearance {
  const css = node ? getComputedStyle(node) : null;
  const token = (name: string, shape: RegExp) => {
    const value = css?.getPropertyValue(name).trim() ?? "";
    return shape.test(value) ? value : FALLBACK[theme][name];
  };
  const accent = token("--gx-accent", HEX);
  const danger = token("--gx-danger", HEX);
  const border = token("--gx-border-strong", COLOR);
  return {
    theme: theme === "dark" ? "night" : "stripe",
    labels: "above",
    variables: {
      colorPrimary: accent,
      colorBackground: token("--gx-surface-solid", HEX),
      colorText: token("--gx-text", HEX),
      colorTextSecondary: token("--gx-muted", HEX),
      colorTextPlaceholder: token("--gx-muted", HEX),
      colorDanger: danger,
      fontFamily: '"Archivo", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      // 16px: smaller text makes phones zoom in when a field is tapped.
      fontSizeBase: "16px",
      borderRadius: "10px",
      gridRowSpacing: "10px",
      gridColumnSpacing: "10px",
    },
    rules: {
      ".Label": { color: token("--gx-text-2", HEX), fontSize: "13px", fontWeight: "600" },
      ".Input": { backgroundColor: token("--gx-field-strong", COLOR), border: `1px solid ${border}`, boxShadow: "none", fontWeight: "500" },
      ".Input:focus": { border: `1px solid ${accent}`, boxShadow: `0 0 0 1px ${accent}` },
      ".Input--invalid": { border: `1px solid ${danger}`, boxShadow: "none" },
      ".Error": { color: danger, fontSize: "13px", fontWeight: "600" },
    },
  };
}

/** Stayblz's font inside Stripe's frame. Stripe fetches it over https only, so a developer's own computer shows the system font. */
const fontsHere = (): CustomFontSource[] =>
  window.location.protocol === "https:"
    ? ["400", "500", "600", "700"].map((weight) => ({ family: "Archivo", src: `url(${window.location.origin}/fonts/archivo-latin.woff2)`, weight, display: "swap" }))
    : [];

const ELEMENT_OPTIONS: StripePaymentElementOptions = {
  layout: "tabs",
  // The name comes from Stayblz's own "Name on the card" field.
  fields: { billingDetails: { name: "never" } },
  // Apple Pay and Google Pay need the site registered with Stripe and the page's payment permission; Link isn't offered.
  wallets: { applePay: "never", googlePay: "never", link: "never" },
};
/** A card used once is never kept, so Stripe's "allow future charges" wording would be wrong. */
const PAY_ONCE_OPTIONS: StripePaymentElementOptions = { ...ELEMENT_OPTIONS, terms: { card: "never" } };

/** Stripe's test cards (test keys only; any future expiry, any security code and any ZIP code). */
const TEST_CARDS = [
  { number: "4242 4242 4242 4242", result: "Works" },
  { number: "4000 0025 0000 3155", result: "The bank asks you to confirm (3-D Secure)" },
  { number: "4000 0000 0000 0002", result: "Declined" },
  { number: "4000 0000 0000 9995", result: "Charges declined: not enough money" },
  { number: "4000 0000 0000 0341", result: "Saves, then every charge is declined" },
  { number: "4000 0000 0000 0259", result: "Pays, then the payer disputes it" },
];

type Status = "loading" | "ready" | "failed";
/** Stripe can stall without saying so. After this long the form offers "Try again" (and still shows if Stripe answers late). */
const LOAD_LIMIT_MS = 20_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A bank account the person connected in Stripe's window. Only Stripe's id, the bank's name and the last 4 digits. */
interface ConnectedBank {
  id: string;
  label: string;
  name: string;
  email: string;
}

async function connectBank(stripe: Stripe, name: string, email: string, startSetup: CollectContext["startSetup"]): Promise<{ bank: ConnectedBank; error?: undefined } | { error: string; field?: string }> {
  if (!startSetup) return { error: WORDS.problem };
  try {
    const setup = await setupSecret(startSetup, "bank", { name, email });
    if (setup.error !== undefined) return { error: setup.error };
    const collected = await stripe.collectBankAccountForSetup({
      clientSecret: setup.secret,
      params: {
        payment_method_type: "us_bank_account",
        payment_method_data: { billing_details: { name, email, address: { country: "US" } } },
      },
      expand: ["payment_method"],
    });
    if (collected.error) return bankWords(collected.error);
    const pending = collected.setupIntent;
    // The person closed Stripe's window without choosing an account.
    if (!pending || pending.status === "requires_payment_method") return { error: WORDS.bankNotConnected };
    const confirmed = pending.status === "requires_confirmation" ? await stripe.confirmUsBankAccountSetup(setup.secret) : collected;
    if (confirmed.error) return bankWords(confirmed.error);
    const done = confirmed.setupIntent;
    const method = done?.payment_method;
    const id = typeof method === "string" ? method : method?.id;
    if (done?.status === "succeeded" && id && CARD_ID.test(id)) {
      const details = typeof pending.payment_method === "object" ? pending.payment_method?.us_bank_account : undefined;
      return { bank: { id, name, email, label: details?.last4 ? `${details.bank_name || "Bank account"} •••• ${details.last4}` : "Your bank account" } };
    }
    return { error: done?.status === "processing" ? WORDS.bankConfirming : WORDS.bankNotConnected };
  } catch {
    return { error: WORDS.problem };
  }
}
/** The same plain words, about a bank account: nothing here has been charged. */
function bankWords(error: StripeError): { error: string; field?: string } {
  return error.type === "api_connection_error" ? { error: WORDS.offline } : error.type === "api_error" || error.type === "rate_limit_error" ? { error: WORDS.bankFailed } : { error: WORDS.bankNotConnected };
}

const StripeFields = forwardRef<FieldsHandle, HostedFieldsProps>(function StripeFields({ config, purpose, allowCard, allowBank, disabled, askEmail, errorField }, ref) {
  const key = usableKey(config);
  const [theme] = useTheme();
  const holder = useRef<HTMLDivElement>(null);
  const drawn = useRef<Drawn | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [showTests, setShowTests] = useState(false);
  const [copied, setCopied] = useState("");
  const [picked, setPicked] = useState<"card" | "bank">("card");
  const [bank, setBank] = useState<ConnectedBank | null>(null);
  const bankMode = allowBank && (!allowCard || picked === "bank");
  const stripeReady = useRef<Stripe | null>(null);
  // The card fields stay drawn (hidden) while "Bank account" is picked: going back keeps what was typed.
  const show = allowCard && key !== null;

  // Load Stripe.js and draw its fields (again after "Try again"). The theme at that moment is applied just below.
  useEffect(() => {
    if (!show || !key) return;
    let gone = false;
    let element: StripePaymentElement | null = null;
    setStatus("loading");
    const limit = setTimeout(() => setStatus((now) => (now === "loading" ? "failed" : now)), LOAD_LIMIT_MS);
    stripeFor(key)
      .then((stripe) => {
        if (gone) return;
        if (!stripe || !holder.current) {
          setStatus("failed");
          return;
        }
        const elements = stripe.elements({
          mode: "setup",
          currency: "usd",
          allowedPaymentMethodTypes: ["card"],
          // Lets a one-time payment ("pay") turn the card into an id without saving it.
          paymentMethodCreation: "manual",
          appearance: appearanceFor(holder.current, theme),
          fonts: fontsHere(),
          locale: "en",
        });
        element = elements.create("payment", purpose === "pay" ? PAY_ONCE_OPTIONS : ELEMENT_OPTIONS);
        element.on("ready", () => {
          if (!gone) setStatus("ready");
        });
        element.on("loaderror", () => {
          if (!gone) setStatus("failed");
        });
        element.mount(holder.current);
        drawn.current = { stripe, elements, element };
      })
      .catch(() => {
        if (!gone) setStatus("failed");
      });
    return () => {
      gone = true;
      clearTimeout(limit);
      drawn.current = null;
      element?.destroy();
    };
    // Not on theme changes: the next effect restyles the fields; drawing them again would clear what was typed.
  }, [show, key, attempt, purpose]);

  useEffect(() => {
    // If restyling fails, the fields keep working in the previous colours.
    drawn.current?.elements.update({ appearance: appearanceFor(holder.current, theme) }).catch(() => undefined);
  }, [theme, status]);

  useEffect(() => {
    drawn.current?.element.update({ readOnly: disabled });
  }, [disabled, status]);

  useEffect(() => {
    if (!bankMode || !key) return;
    let gone = false;
    stripeFor(key)
      .then((stripe) => {
        if (!gone) stripeReady.current = stripe;
      })
      .catch(() => {
        if (!gone) stripeReady.current = null;
      });
    return () => {
      gone = true;
    };
  }, [bankMode, key]);

  useImperativeHandle(
    ref,
    () => ({
      async collect(context) {
        if (!key) return { error: WORDS.unavailable };
        const who = { name: name.trim(), email: email.trim() };
        if (bankMode) {
          if (!who.name) return { error: WORDS.bankName, field: "name" };
          if (!EMAIL.test(who.email)) return { error: WORDS.bankEmail, field: "email" };
          let account = bank && bank.name === who.name && bank.email === who.email ? bank : null;
          if (!account) {
            const stripe = stripeReady.current ?? (await stripeFor(key).catch(() => null));
            if (!stripe) return { error: WORDS.bankFailed };
            const connected = await connectBank(stripe, who.name, who.email, context.startSetup);
            if (connected.error !== undefined) return { error: connected.error, field: connected.field };
            account = connected.bank;
            setBank(account);
          }
          return { payload: { type: "bank", token: account.id, holderName: who.name }, email: who.email };
        }
        if (!allowCard) return { error: WORDS.unavailable };
        const now = drawn.current;
        if (status !== "ready" || !now) return { error: status === "failed" ? WORDS.failed : WORDS.loading };
        if (askEmail && who.email && !EMAIL.test(who.email)) return { error: WORDS.receiptEmail, field: "email" };
        const card = await collectCard(now, who.name, context);
        return card.payload && askEmail && who.email ? { ...card, email: who.email } : card;
      },
    }),
    [allowCard, askEmail, bank, bankMode, key, status, name, email],
  );

  if (!key || (!allowCard && !allowBank))
    return (
      <p className="bl-error" role="alert">
        {WORDS.unavailable}
      </p>
    );

  async function copy(number: string) {
    try {
      await navigator.clipboard.writeText(number.replace(/\s/g, ""));
      setCopied(number);
    } catch {
      // The number is on screen to type in.
    }
  }

  const emailField = (label: ReactNode) => (
    <label className="bl-field">
      {label}
      <input type="email" autoComplete="email" inputMode="email" value={email} maxLength={254} disabled={disabled} aria-invalid={errorField === "email" || undefined} onChange={(e) => setEmail(e.target.value)} />
    </label>
  );
  const choice = allowCard && allowBank && (
    <div className="bl-seg" role="radiogroup" aria-label="Pay with">
      {(["card", "bank"] as const).map((k) => (
        <button key={k} type="button" role="radio" aria-checked={picked === k} className={picked === k ? "is-on" : ""} onClick={() => setPicked(k)} disabled={disabled}>
          {k === "card" ? "Card" : "Bank account (ACH)"}
        </button>
      ))}
    </div>
  );

  return (
    <div className="bl-card-fields">
      {choice}
      {bankMode && (
        <div className="bl-card-fields bl-bank-setup">
          <label className="bl-field">
            <span>Name on the account</span>
            <input autoComplete="name" value={name} maxLength={120} disabled={disabled} aria-invalid={errorField === "name" || undefined} onChange={(e) => setName(e.target.value)} />
          </label>
          {emailField(<span>Email</span>)}
          {bank ? (
            <p className="bl-ok" role="status">
              {bank.label} is connected.{" "}
              <button type="button" className="bl-link" disabled={disabled} onClick={() => setBank(null)}>
                Use another account
              </button>
            </p>
          ) : (
            <p className="bl-hint">
              Next, you sign in to your bank in Stripe's secure window and choose a US checking or savings account. Stayblz never sees your bank sign-in or full account number.
            </p>
          )}
          <p className="bl-hint">
            {purpose === "pay"
              ? "By paying, you authorize Stayblz to take this one payment from the bank account you connect."
              : "By connecting it, you authorize Stayblz to take money from this bank account for payments you approve and for plans and autopay you turn on, until you remove it."}{" "}
            Before each payment we check that there's enough money in the account. The balance is never saved, and no stable can see it.
          </p>
          {!config.live && <p className="bl-hint">Test mode: Stripe's window shows its own test banks. No real bank is connected.</p>}
        </div>
      )}
      {allowCard && (
        <div className="bl-card-fields" hidden={bankMode}>
          {status === "loading" && <output className="bl-muted">Loading the secure card form…</output>}
          {status === "failed" && (
            <div className="bl-testbox" role="alert">
              <p className="bl-error">{WORDS.failed}</p>
              <button type="button" className="bl-link" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            </div>
          )}
          <div ref={holder} hidden={status === "failed"} />
          <label className="bl-field">
            <span>Name on the card</span>
            <input
              autoComplete="cc-name"
              value={name}
              maxLength={120}
              disabled={disabled}
              aria-invalid={errorField === "name" || undefined}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {askEmail &&
            emailField(
              <span className="ld-label">
                Email for your receipt <em>Optional</em>
              </span>,
            )}
          {!config.live && (
            <div className="bl-testbox">
              <button type="button" className="bl-link" aria-expanded={showTests} onClick={() => setShowTests((s) => !s)}>
                {showTests ? "Hide" : "Show"} Stripe test cards
              </button>
              {showTests && (
                <>
                  <p className="bl-hint">Test mode: tap a card to copy its number, then use any future expiry date, any security code and any ZIP code.</p>
                  <ul className="bl-testlist">
                    {TEST_CARDS.map((c) => (
                      <li key={c.number}>
                        <button type="button" onClick={() => void copy(c.number)}>
                          <code>{c.number}</code> <span>{copied === c.number ? "Copied" : c.result}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default StripeFields;

/**
 * HOSTED_ACTIONS.stripe: the payer's bank wants a check (3-D Secure) for a payment the API started. Stripe shows the
 * bank's own window. Its answer isn't trusted here: the dialog then asks the API, which asks Stripe how it ended.
 */
export async function finishStripeCheck(config: ProcessorConfig, clientSecret: string): Promise<void> {
  const key = usableKey(config);
  if (!key || !CHECK_SECRET.test(clientSecret)) throw new Error("Stripe isn't ready for this check.");
  const stripe = await stripeFor(key);
  if (!stripe) throw new Error("Stripe.js isn't available here.");
  await stripe.handleNextAction({ clientSecret });
}
