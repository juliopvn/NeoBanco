import type { Metadata } from "next";
import "@fontsource-variable/bricolage-grotesque/wdth.css";
import "@fontsource-variable/instrument-sans/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import { AppHeader } from "./app-header";
import { ImpersonationBanner } from "./impersonation-banner";
import "./globals.css";

export const metadata: Metadata = { title: "NeoBanco", description: "Neobanco de formación" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <a className="saltar" href="#contenido">
          Saltar al contenido
        </a>
        <ImpersonationBanner />
        <AppHeader />
        <div id="contenido" tabIndex={-1}>
          {children}
        </div>
      </body>
    </html>
  );
}
