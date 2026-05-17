const config = window.APP_CONFIG || {};

const panels = {
  landing: document.getElementById("landing-panel"),
  countdown: document.getElementById("countdown-panel"),
  redeem: document.getElementById("redeem-panel"),
  coordinate: document.getElementById("coordinate-panel"),
};

const raffleButton = document.getElementById("raffle-button");
const backButton = document.getElementById("back-button");
const redeemBackButton = document.getElementById("redeem-back-button");
const coordinateBackButton = document.getElementById("coordinate-back-button");

const purchaseForm = document.getElementById("purchase-form");
const buyButton = document.getElementById("buy-button");
const emailInput = document.getElementById("email");
const status = document.getElementById("status");

const redeemForm = document.getElementById("redeem-form");
const redeemButton = document.getElementById("redeem-button");
const uniqueCodeInput = document.getElementById("unique-code");
const redeemStatus = document.getElementById("redeem-status");
const coordinateValue = document.getElementById("coordinate-value");

const countdownNodes = {
  days: document.getElementById("days"),
  hours: document.getElementById("hours"),
  minutes: document.getElementById("minutes"),
  seconds: document.getElementById("seconds"),
};

const countdownTarget = new Date(config.raffleEndsAt || Date.now() + 7 * 24 * 60 * 60 * 1000);
const paystackConfig = config.paystack || {};
const uniqueCodePool = Array.isArray(config.uniqueCodePool) ? config.uniqueCodePool : [];
const usedCodesStorageKey = "c0wl_used_unique_codes";
let raffleClosed = false;

if (window.emailjs && config.emailJsPublicKey && config.emailJsPublicKey !== "replace_me") {
  window.emailjs.init({ publicKey: config.emailJsPublicKey });
}

function setStatus(message) {
  status.textContent = message;
}

function setRedeemStatus(message) {
  redeemStatus.textContent = message;
}

function normalizeCode(code) {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

function isValidCodeFormat(code) {
  return uniqueCodePool.includes(code);
}

function coordinateFromCode(code) {
  if (!code) {
    return "5.614458, -0.054937";
  }

  return "5.614458, -0.054937";
}

function setActivePanel(panel) {
  Object.entries(panels).forEach(([key, node]) => {
    const active = key === panel;
    node.classList.toggle("panel-active", active);
    node.setAttribute("aria-hidden", String(!active));
  });

  const hashes = {
    landing: "",
    countdown: "#countdown",
    redeem: "#redeem",
    coordinate: "#coordinate",
  };

  const target = hashes[panel] || "";
  if (window.location.hash !== target) {
    window.history.replaceState({}, "", target || window.location.pathname);
  }
}

function updateCountdown() {
  const remaining = countdownTarget.getTime() - Date.now();
  const safeRemaining = Math.max(remaining, 0);

  const totalSeconds = Math.floor(safeRemaining / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  countdownNodes.days.textContent = String(days).padStart(2, "0");
  countdownNodes.hours.textContent = String(hours).padStart(2, "0");
  countdownNodes.minutes.textContent = String(minutes).padStart(2, "0");
  countdownNodes.seconds.textContent = String(seconds).padStart(2, "0");

  raffleClosed = remaining <= 0;
  buyButton.disabled = raffleClosed;

  if (raffleClosed && panels.countdown.classList.contains("panel-active")) {
    setStatus("The raffle countdown has ended.");
  }
}

function makeReference() {
  return `c0wl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getUsedCodes() {
  try {
    const stored = window.localStorage.getItem(usedCodesStorageKey);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error(error);
    return [];
  }
}

function saveUsedCodes(codes) {
  window.localStorage.setItem(usedCodesStorageKey, JSON.stringify(codes));
}

function getNextUniqueCode() {
  const usedCodes = new Set(getUsedCodes());
  const nextCode = uniqueCodePool.find((code) => !usedCodes.has(code));

  if (!nextCode) {
    return null;
  }

  usedCodes.add(nextCode);
  saveUsedCodes([...usedCodes]);
  return nextCode;
}

function releaseUniqueCode(code) {
  if (!code) {
    return;
  }

  const usedCodes = getUsedCodes().filter((usedCode) => usedCode !== code);
  saveUsedCodes(usedCodes);
}

async function sendCodeEmail({ email, code, reference }) {
  if (!window.emailjs) {
    throw new Error("EmailJS did not load.");
  }

  if (
    !config.emailJsServiceId ||
    !config.emailJsTemplateId ||
    config.emailJsServiceId === "replace_me" ||
    config.emailJsTemplateId === "replace_me" ||
    config.emailJsPublicKey === "replace_me"
  ) {
    throw new Error("Add your EmailJS keys in config.js before sending emails.");
  }

  return window.emailjs.send(config.emailJsServiceId, config.emailJsTemplateId, {
    email,
    to_email: email,
    unique_code: code,
    payment_reference: reference,
    raffle_name: "c0wl raffle",
  });
}

function launchPaystack(email) {
  if (!window.PaystackPop) {
    setStatus("Paystack did not load.");
    buyButton.disabled = false;
    return;
  }

  if (!paystackConfig.publicKey || paystackConfig.publicKey === "pk_test_replace_me") {
    setStatus("Add your Paystack public key in config.js before taking payments.");
    buyButton.disabled = false;
    return;
  }

  const popup = new window.PaystackPop();
  const reference = makeReference();
  const uniqueCode = getNextUniqueCode();

  if (!uniqueCode) {
    setStatus("All 500 unique codes have been assigned.");
    buyButton.disabled = false;
    return;
  }

  setStatus("Opening secure checkout...");

  popup.newTransaction({
    key: paystackConfig.publicKey,
    email,
    amount: Number(paystackConfig.amount) || 500000,
    currency: paystackConfig.currency || "NGN",
    reference,
    onSuccess: async (transaction) => {
      const paidReference = transaction.reference || reference;

      setStatus("Payment received. Sending your unique code...");

      try {
        await sendCodeEmail({
          email,
          code: uniqueCode,
          reference: paidReference,
        });

        setStatus(`Success. Your code was sent to ${email}. Reference: ${paidReference}`);
        purchaseForm.reset();
      } catch (error) {
        setStatus(`Payment succeeded, but the email failed. Code: ${uniqueCode}. Save this and check EmailJS.`);
        console.error(error);
      } finally {
        buyButton.disabled = false;
      }
    },
    onCancel: () => {
      releaseUniqueCode(uniqueCode);
      setStatus("Payment cancelled.");
      buyButton.disabled = false;
    },
    onError: (error) => {
      releaseUniqueCode(uniqueCode);
      setStatus(error?.message || "Payment could not be started.");
      buyButton.disabled = false;
    },
  });
}

raffleButton?.addEventListener("click", () => {
  setStatus("");
  setRedeemStatus("");
  setActivePanel(raffleClosed ? "redeem" : "countdown");
});

backButton?.addEventListener("click", () => {
  setStatus("");
  setActivePanel("landing");
});

redeemBackButton?.addEventListener("click", () => {
  setRedeemStatus("");
  setActivePanel("landing");
});

coordinateBackButton?.addEventListener("click", () => {
  setRedeemStatus("");
  setActivePanel("redeem");
});

purchaseForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  if (raffleClosed) {
    setStatus("The raffle is closed.");
    return;
  }

  if (!emailInput.reportValidity()) {
    return;
  }

  buyButton.disabled = true;
  launchPaystack(emailInput.value.trim());
});

redeemForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!uniqueCodeInput.reportValidity()) {
    return;
  }

  redeemButton.disabled = true;
  setRedeemStatus("");

  const code = normalizeCode(uniqueCodeInput.value);
  uniqueCodeInput.value = code;

  if (!isValidCodeFormat(code)) {
    setRedeemStatus("Enter a valid unique code.");
    redeemButton.disabled = false;
    return;
  }

  coordinateValue.textContent = coordinateFromCode(code);
  setActivePanel("coordinate");
  redeemButton.disabled = false;
});

updateCountdown();
const initialPanel = {
  "#countdown": raffleClosed ? "redeem" : "countdown",
  "#redeem": "redeem",
  "#coordinate": "coordinate",
}[window.location.hash] || "landing";

setActivePanel(initialPanel);
window.setInterval(updateCountdown, 1000);
