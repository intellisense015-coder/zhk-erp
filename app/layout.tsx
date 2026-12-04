import type { Metadata } from "next";
import "./globals.css";
import { NumericInputGuard } from "../components/providers/numeric-input-guard";
import { SingleClickGuard } from "../components/providers/single-click-guard";

export const metadata: Metadata = {
  title: "Solexa by Intellisense | Inventory ERP",
  description: "A modern inventory and sales workspace for gadget resellers.",
  icons: {
    icon: "/solexa-logo.png",
    shortcut: "/solexa-logo.png",
    apple: "/solexa-logo.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: `(function(){try{localStorage.clear();}catch(e){}try{var u=new URL(window.location.href),h=new URLSearchParams(u.hash.replace(/^#/,"")),q=u.searchParams,hasToken=Boolean(h.get("access_token")||h.get("refresh_token")||q.get("access_token")||q.get("refresh_token"));if(hasToken){["access_token","refresh_token","token_type","expires_in","expires_at"].forEach(function(k){q.delete(k);});try{window.history.replaceState({},document.title,u.pathname+(q.toString()?"?"+q.toString():""));}catch(e){}}}catch(e){}})();` }} /></head><body><NumericInputGuard /><SingleClickGuard />{children}</body></html>;
}
