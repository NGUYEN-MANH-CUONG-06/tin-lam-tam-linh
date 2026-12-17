const env = require("./env");

let clientPromise;

function isSePayConfigured() {
  const fields = [
    env.SEPAY_MERCHANT_ID,
    env.SEPAY_SECRET_KEY,
    env.SEPAY_IPN_SECRET,
  ];

  return (
    fields.every(
      (value) =>
        typeof value === "string" &&
        value.length > 0 &&
        value.trim() === value,
    ) &&
    env.SEPAY_IPN_SECRET.length >= 32
  );
}

async function getSePayClient() {
  if (!isSePayConfigured()) {
    throw new Error("Chưa cấu hình cổng thanh toán SePay.");
  }

  if (!clientPromise) {
    clientPromise = import("sepay-pg-node")
      .then(({ SePayPgClient }) => {
        return new SePayPgClient({
          env: env.SEPAY_ENV,
          merchant_id: env.SEPAY_MERCHANT_ID,
          secret_key: env.SEPAY_SECRET_KEY,
        });
      })
      .catch((error) => {
        clientPromise = undefined;
        throw error;
      });
  }

  return clientPromise;
}

module.exports = {
  isSePayConfigured,
  getSePayClient,
};
