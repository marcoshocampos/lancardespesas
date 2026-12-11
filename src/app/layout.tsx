import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { COOKIE_TEMA, ehTemaForcado } from "@/components/casco/tema-compartilhado";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Despesas do casal",
  description: "Lançamento e resumo mensal das despesas de Nardy e Nick.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const forcado = (await cookies()).get(COOKIE_TEMA)?.value;
  const tema = ehTemaForcado(forcado) ? forcado : null;

  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} h-full antialiased`}
      {...(tema ? { "data-tema": tema } : {})}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster position="bottom-right" duration={3000} />
      </body>
    </html>
  );
}
