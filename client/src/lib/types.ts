export type OS = "windows" | "macos" | "linux" | "android" | "ios" | "web";
export type DeliveryType = "saas" | "download";

export interface Price { currency: string; amount: number } // amount in minor units (cents)

export interface Product {
  _id: string;
  name: string;
  slug: string;
  skuCode: string;
  tagline?: string;
  description: string;
  features: string[];
  images: string[];
  version: string;
  supportedOS: OS[];
  demoUrl?: string;
  prices: Price[];
  defaultCurrency: string;
  licenseDurationDays: number;
  activationLimit: number;
  deliveryType: DeliveryType;
  /** Enabled subscription terms with server-configured prices (minor units). Absent on very old API responses. */
  terms?: Term[];
  /** Present when the admin enabled custom durations. */
  custom?: CustomRange | null;
}

export interface Term { months: number; label: string; amount: number; currency: string; custom: boolean }
export interface CustomRange { minMonths: number; maxMonths: number; pricePerMonth: number; currency: string }

export type Role = "customer" | "admin";
export interface User { id: string; name: string; email: string; role: Role; emailVerified: boolean }
export type LicenseState = "active" | "expired" | "revoked";
export interface LicenseView {
  id: string; state: LicenseState; maskedKey: string; key?: string; startsAt?: string; purchasedAt?: string; expiresAt: string; durationMonths?: number;
  activationLimit: number; activationCount: number; order?: string;
  product?: { id: string; name: string; slug: string; version: string; deliveryType: DeliveryType; image?: string };
}
export interface OrderSummary { orderNumber: string; status: string; total: number; currency: string; paidAt?: string; createdAt: string; items: { productName: string; durationLabel?: string; durationMonths?: number }[]; failureReason?: string; receiptEmailStatus?: string }

export type ContactCategory = "general" | "sales" | "demo" | "technical" | "billing" | "license";
export interface FieldError { field: string; message: string }
