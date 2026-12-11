import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Winp Atendimento",
  description: "Painel de atendimento empresarial",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
