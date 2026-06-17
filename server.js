import express from "express";
import { createClient } from "@supabase/supabase-js";

const app = express();

app.use(express.json({ type: ["application/json", "application/*+json"] }));
app.use(express.urlencoded({ extended: true }));

const required = [
  "BASE_URL",
  "PAYPAL_CLIENT_ID",
  "PAYPAL_CLIENT_SECRET",
  "PAYPAL_PLAN_ID",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "GPT_ACTION_SECRET"
];

for (const name of required) {
  if (!process.env[name]) {
    console.warn(`Missing environment variable: ${name}`);
  }
}

const BRAND_NAME = process.env.BRAND_NAME || "Logical Ad Discovery";
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "osamaahmedyehia1@gmail.com";
const BASE_URL = (process.env.BASE_URL || "").replace(/\/$/, "");
const PAYPAL_ENV = process.env.PAYPAL_ENV === "sandbox" ? "sandbox" : "live";
const PAYPAL_API = PAYPAL_ENV === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
const PAYPAL_JS = PAYPAL_ENV === "sandbox" ? "https://www.sandbox.paypal.com/sdk/js" : "https://www.paypal.com/sdk/js";

const supabase = createClient(
  process.env.SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  { auth: { persistSession: false } }
);

function cleanEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function htmlPage(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    body { margin: 0; font-family: Arial, sans-serif; color: #172033; background: #f6f7fb; }
    main { max-width: 720px; margin: 0 auto; padding: 48px 20px; }
    .panel { background: #fff; border: 1px solid #dfe4ef; border-radius: 8px; padding: 28px; box-shadow: 0 10px 30px rgba(25, 35, 60, .08); }
    h1 { margin: 0 0 12px; font-size: 28px; }
    p, li { line-height: 1.6; }
    label { display: block; font-weight: 700; margin: 20px 0 8px; }
    input { width: 100%; box-sizing: border-box; padding: 12px; border: 1px solid #b8c1d6; border-radius: 6px; font-size: 16px; }
    .muted { color: #5d6980; }
    .links { margin-top: 22px; font-size: 14px; }
    .error { display: none; margin-top: 14px; color: #a40000; font-weight: 700; }
    a { color: #0b57d0; }
  </style>
</head>
<body><main><section class="panel">${body}</section></main></body></html>`;
}

async function paypalAccessToken() {
  const auth = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const response = await fetch(`${PAYPAL_API}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });
  if (!response.ok) {
    throw new Error(`PayPal token error: ${response.status}`);
  }
  const data = await response.json();
  return data.access_token;
}

async function getPayPalSubscription(subscriptionId) {
  const token = await paypalAccessToken();
  const response = await fetch(`${PAYPAL_API}/v1/billing/subscriptions/${subscriptionId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) {
    throw new Error(`PayPal subscription lookup error: ${response.status}`);
  }
  return response.json();
}

async function verifyPayPalWebhook(req) {
  if (!process.env.PAYPAL_WEBHOOK_ID) {
    throw new Error("PAYPAL_WEBHOOK_ID is required for webhook verification");
  }

  const token = await paypalAccessToken();
  const response = await fetch(`${PAYPAL_API}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      auth_algo: req.get("paypal-auth-algo"),
      cert_url: req.get("paypal-cert-url"),
      transmission_id: req.get("paypal-transmission-id"),
      transmission_sig: req.get("paypal-transmission-sig"),
      transmission_time: req.get("paypal-transmission-time"),
      webhook_id: process.env.PAYPAL_WEBHOOK_ID,
      webhook_event: req.body
    })
  });

  if (!response.ok) {
    throw new Error(`PayPal webhook verification error: ${response.status}`);
  }

  const data = await response.json();
  return data.verification_status === "SUCCESS";
}

async function updateSubscriberBySubscription(subscriptionId, status) {
  if (!subscriptionId) return;
  await supabase
    .from("subscribers")
    .update({ status: String(status || "unknown").toLowerCase(), updated_at: new Date().toISOString() })
    .eq("paypal_subscription_id", subscriptionId);
}

function subscribeUrl(email = "") {
  const suffix = email ? `?email=${encodeURIComponent(cleanEmail(email))}` : "";
  return `${BASE_URL}/subscribe${suffix}`;
}

app.get("/", (req, res) => res.redirect("/subscribe"));

app.get("/health", (req, res) => {
  res.json({ ok: true, brand: BRAND_NAME });
});

app.get("/subscribe", (req, res) => {
  const email = cleanEmail(req.query.email);
  res.send(htmlPage(`${BRAND_NAME} Subscription`, `
    <h1>${BRAND_NAME}</h1>
    <p>Monthly access for <strong>$10 USD/month</strong>, with a <strong>7-day free trial</strong>. You can cancel anytime from your PayPal account.</p>
    <label for="email">Your email</label>
    <input id="email" type="email" value="${email}" placeholder="you@example.com" autocomplete="email" required />
    <p class="muted">Use the same email inside the GPT when it asks you to verify your subscription.</p>
    <div id="paypal-button-container"></div>
    <div id="error" class="error"></div>
    <p class="links"><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms</a> · Support: ${SUPPORT_EMAIL}</p>
    <script src="${PAYPAL_JS}?client-id=${encodeURIComponent(process.env.PAYPAL_CLIENT_ID || "")}&vault=true&intent=subscription"></script>
    <script>
      const errorBox = document.getElementById("error");
      function showError(message) {
        errorBox.style.display = "block";
        errorBox.textContent = message;
      }
      paypal.Buttons({
        createSubscription: function(data, actions) {
          const email = document.getElementById("email").value.trim().toLowerCase();
          if (!email || !email.includes("@")) {
            showError("Please enter a valid email first.");
            return;
          }
          return actions.subscription.create({
            plan_id: "${process.env.PAYPAL_PLAN_ID || ""}",
            custom_id: email
          });
        },
        onApprove: async function(data) {
          const email = document.getElementById("email").value.trim().toLowerCase();
          const response = await fetch("/api/register-subscription", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, subscriptionId: data.subscriptionID })
          });
          if (!response.ok) {
            showError("Payment approved, but activation failed. Contact ${SUPPORT_EMAIL} with your PayPal subscription ID: " + data.subscriptionID);
            return;
          }
          window.location.href = "/success?email=" + encodeURIComponent(email);
        },
        onError: function() {
          showError("PayPal could not complete the subscription. Please try again.");
        }
      }).render("#paypal-button-container");
    </script>
  `));
});

app.get("/success", (req, res) => {
  const email = cleanEmail(req.query.email);
  res.send(htmlPage("Subscription Active", `
    <h1>Your subscription is ready</h1>
    <p>Use this email inside the GPT when it asks you to verify access:</p>
    <p><strong>${email || "your subscription email"}</strong></p>
    <p>You can now return to <a href="https://chatgpt.com/g/g-6a21fc9a30bc8191a696b210d4251346-logical-ad-discovery">Logical Ad Discovery</a>.</p>
  `));
});

app.post("/api/register-subscription", async (req, res) => {
  try {
    const email = cleanEmail(req.body.email);
    const subscriptionId = String(req.body.subscriptionId || "").trim();
    if (!email || !subscriptionId) return res.status(400).json({ error: "email and subscriptionId are required" });

    const subscription = await getPayPalSubscription(subscriptionId);
    const status = String(subscription.status || "unknown").toLowerCase();

    const { error } = await supabase.from("subscribers").upsert({
      email,
      paypal_subscription_id: subscriptionId,
      status,
      plan_id: subscription.plan_id || process.env.PAYPAL_PLAN_ID,
      updated_at: new Date().toISOString()
    }, { onConflict: "email" });

    if (error) throw error;
    res.json({ ok: true, status });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not register subscription" });
  }
});

app.post("/api/check-access", async (req, res) => {
  try {
    const secret = req.get("x-paywall-secret");
    if (!secret || secret !== process.env.GPT_ACTION_SECRET) {
      return res.status(401).json({ allowed: false, reason: "Unauthorized" });
    }

    const email = cleanEmail(req.body.email);
    if (!email) {
      return res.json({
        allowed: false,
        reason: "Email is required",
        subscribe_url: subscribeUrl()
      });
    }

    const { data, error } = await supabase
      .from("subscribers")
      .select("*")
      .eq("email", email)
      .maybeSingle();

    if (error) throw error;
    if (!data?.paypal_subscription_id) {
      return res.json({
        allowed: false,
        reason: "No subscription found for this email",
        subscribe_url: subscribeUrl(email)
      });
    }

    const subscription = await getPayPalSubscription(data.paypal_subscription_id);
    const status = String(subscription.status || data.status || "unknown").toLowerCase();
    await updateSubscriberBySubscription(data.paypal_subscription_id, status);

    const allowed = status === "active" || status === "approval_pending";
    res.json({
      allowed,
      status,
      email,
      reason: allowed ? "Subscription is active or in trial" : "Subscription is not active",
      subscribe_url: allowed ? null : subscribeUrl(email)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ allowed: false, reason: "Access check failed" });
  }
});

app.post("/api/paypal/webhook", async (req, res) => {
  try {
    const verified = await verifyPayPalWebhook(req);
    if (!verified) {
      return res.status(401).json({ error: "Webhook verification failed" });
    }

    const event = req.body || {};
    const subscriptionId = event?.resource?.id || event?.resource?.billing_agreement_id;
    const eventType = String(event.event_type || "");

    const statusByEvent = {
      "BILLING.SUBSCRIPTION.ACTIVATED": "active",
      "BILLING.SUBSCRIPTION.CANCELLED": "cancelled",
      "BILLING.SUBSCRIPTION.SUSPENDED": "suspended",
      "BILLING.SUBSCRIPTION.EXPIRED": "expired",
      "BILLING.SUBSCRIPTION.PAYMENT.FAILED": "payment_failed"
    };

    if (subscriptionId && statusByEvent[eventType]) {
      await updateSubscriberBySubscription(subscriptionId, statusByEvent[eventType]);
    }

    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Webhook failed" });
  }
});

app.get("/privacy", (req, res) => {
  res.send(htmlPage("Privacy Policy", `
    <h1>Privacy Policy</h1>
    <p>${BRAND_NAME} collects your email address and PayPal subscription identifier to verify paid access to the GPT.</p>
    <p>Payments are processed by PayPal. We do not store card numbers, bank information, or PayPal passwords.</p>
    <p>We use your email only for subscription verification, access support, and account-related communication.</p>
    <p>To request deletion or support, contact: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
  `));
});

app.get("/terms", (req, res) => {
  res.send(htmlPage("Terms", `
    <h1>Terms</h1>
    <p>${BRAND_NAME} is a monthly subscription for access to advertising image and caption assistance through a custom GPT.</p>
    <ul>
      <li>Price: $10 USD per month.</li>
      <li>Trial: 7 days free, then PayPal renews monthly unless cancelled.</li>
      <li>Cancellation: You can cancel anytime from your PayPal account.</li>
      <li>Refunds: Contact ${SUPPORT_EMAIL}; refunds are reviewed case by case.</li>
      <li>Generated content should be reviewed by you before publishing.</li>
    </ul>
  `));
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`${BRAND_NAME} paywall running on port ${port}`);
});
