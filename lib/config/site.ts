import { brandConfig } from "./brand";

export const siteConfig = {
  siteName: brandConfig.name,
  siteUrl: `https://${brandConfig.domain}`,
  appUrl: process.env.NEXT_PUBLIC_APP_URL || `https://app.${brandConfig.domain}`,
  description: brandConfig.description,
  pricingUrl: "/precios",
  faqUrl: "/faq",
  mainNav: [
    {
      title: "Inicio",
      href: "/",
    },
    {
      title: "Dashboard Demo",
      href: "/dashboard",
    },
  ],
};
