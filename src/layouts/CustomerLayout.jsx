import { Outlet } from "react-router-dom";
import CustomerNavbar from "../components/customer/CustomerNavbar";
import CustomerFooter from "../components/customer/CustomerFooter";

export default function CustomerLayout() {
  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col font-sans">
      <a
        href="#customer-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#F59E0B] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#0B0E14]"
      >
        Skip to content
      </a>

      <CustomerNavbar />

      <main id="customer-main" className="flex-1">
        <Outlet />
      </main>

      <CustomerFooter />
    </div>
  );
}
