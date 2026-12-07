import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Test-only credentials: nothing here talks to Stripe, Resend or S3.
    env: {
      STRIPE_SECRET_KEY: "sk_test_dummy",
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret_for_unit_tests",
      RESEND_API_KEY: "re_test_dummy",
      S3_BUCKET: "test-bucket",
      S3_ACCESS_KEY_ID: "AKIATEST",
      S3_SECRET_ACCESS_KEY: "secret",
      ADMIN_SIGNUP_CODE: "test-admin-code-123456",
      CLIENT_URL: "http://localhost:5173",
      // Pinned so a developer's own .env (e.g. PAYMENT_MODE=test, STORAGE_DRIVER=local) cannot change test behaviour.
      PAYMENT_MODE: "stripe",
      STORAGE_DRIVER: "s3",
    },
  },
});
