import type { Metadata } from "next";
import { ImpersonationBanner } from "./impersonation-banner";
import "./globals.css";

export const metadata: Metadata = { title: "NeoBanco", description: "Neobanco de formación" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <ImpersonationBanner />
        {children}
      </body>
    </html>
  );
}
