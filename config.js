function createUniqueCodePool(total) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const used = new Set();
  const codes = [];
  let seed = 87421;

  function nextRandom() {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  }

  while (codes.length < total) {
    const parts = Array.from({ length: 10 }, () => alphabet[Math.floor(nextRandom() * alphabet.length)]);
    const code = `C0WL-${parts.slice(0, 5).join("")}-${parts.slice(5).join("")}`;

    if (!used.has(code)) {
      used.add(code);
      codes.push(code);
    }
  }

  return codes;
}

window.APP_CONFIG = {
  raffleEndsAt: "2026-05-31T23:59:59",
  paystack: {
    publicKey: "pk_live_0ed8c00499c82fdcd73319da7b85333efac199e4",
    currency: "GHS",
    amount: 500,
  },
  uniqueCodePool: createUniqueCodePool(500),
  emailJsPublicKey: "Ry-sWyd6etkmdL1CX",
  emailJsServiceId: "service_b3bx3bl",
  emailJsTemplateId: "template_znjo2u5",
};
