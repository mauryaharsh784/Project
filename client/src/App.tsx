import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import Home from "@/pages/Home";
import { AuthProvider, RequireAuth } from "@/context/AuthContext";
import { PurchaseProvider } from "@/context/PurchaseContext";

const Products = lazy(() => import("@/pages/Products"));
const ProductDetail = lazy(() => import("@/pages/ProductDetail"));
const Services = lazy(() => import("@/pages/Services"));
const About = lazy(() => import("@/pages/About"));
const Contact = lazy(() => import("@/pages/Contact"));
const FAQ = lazy(() => import("@/pages/FAQ"));
const Privacy = lazy(() => import("@/pages/Legal").then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import("@/pages/Legal").then((m) => ({ default: m.Terms })));
const Refund = lazy(() => import("@/pages/Legal").then((m) => ({ default: m.Refund })));
const Login = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.Login })));
const Register = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.Register })));
const ForgotPassword = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.ForgotPassword })));
const VerifyEmail = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.VerifyEmail })));
const ResetPassword = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.ResetPassword })));
const Account = lazy(() => import("@/pages/Account"));
const CheckoutSuccess = lazy(() => import("@/pages/Checkout").then((m) => ({ default: m.CheckoutSuccess })));
const CheckoutTest = lazy(() => import("@/pages/Checkout").then((m) => ({ default: m.CheckoutTest })));
const CheckoutCancelled = lazy(() => import("@/pages/Checkout").then((m) => ({ default: m.CheckoutCancelled })));
const AdminLayout = lazy(() => import("@/pages/admin/Admin").then((m) => ({ default: m.AdminLayout })));
const AdminOverview = lazy(() => import("@/pages/admin/Admin").then((m) => ({ default: m.AdminOverview })));
const AdminOrders = lazy(() => import("@/pages/admin/Admin").then((m) => ({ default: m.AdminOrders })));
const AdminLicenses = lazy(() => import("@/pages/admin/Admin").then((m) => ({ default: m.AdminLicenses })));
const AdminDownloads = lazy(() => import("@/pages/admin/Admin").then((m) => ({ default: m.AdminDownloads })));
const AdminProducts = lazy(() => import("@/pages/admin/Products").then((m) => ({ default: m.AdminProducts })));
const NotFound = lazy(() => import("@/pages/NotFound"));

export default function App() {
  return (
    <AuthProvider><PurchaseProvider>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="products" element={<Products />} />
        <Route path="products/:slug" element={<ProductDetail />} />
        <Route path="services" element={<Services />} />
        <Route path="about" element={<About />} />
        <Route path="contact" element={<Contact />} />
        <Route path="faq" element={<FAQ />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="refund-policy" element={<Refund />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="account" element={<RequireAuth><Account /></RequireAuth>} />
        <Route path="checkout/success" element={<RequireAuth><CheckoutSuccess /></RequireAuth>} />
        <Route path="checkout/test" element={<RequireAuth><CheckoutTest /></RequireAuth>} />
        <Route path="checkout/cancelled" element={<CheckoutCancelled />} />
        <Route path="admin/login" element={<Navigate to="/login?as=admin" replace />} />
        <Route path="admin" element={<RequireAuth role="admin"><AdminLayout /></RequireAuth>}>
          <Route index element={<AdminOverview />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="licenses" element={<AdminLicenses />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="downloads" element={<AdminDownloads />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </PurchaseProvider></AuthProvider>
  );
}
