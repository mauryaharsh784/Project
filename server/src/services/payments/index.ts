import { stripeProvider } from "./stripe.provider.js";
import { testProvider } from "./test.provider.js";
import type { PaymentProvider, ProviderName } from "./types.js";

const providers: Partial<Record<ProviderName, PaymentProvider>> = { stripe: stripeProvider, test: testProvider };

/** PayPal: implement PaymentProvider in paypal.provider.ts, register it here and mount POST /api/webhooks/paypal. Orders already support provider "paypal". */
export function getProvider(name: ProviderName): PaymentProvider {
  const p = providers[name];
  if (!p) throw new Error(`Payment provider "${name}" is not implemented.`);
  return p;
}
export * from "./types.js";
