import { Geist, Geist_Mono, Instrument_Sans, Manrope } from "next/font/google"
import type { Metadata } from "next"

import "@workspace/ui/globals.css"
import "katex/dist/katex.min.css"
import { ThemeProvider } from "@/components/theme-provider"
import { cn } from "@workspace/ui/lib/utils";

/**
 * Метаданные всего приложения (Issue #98).
 *
 * - Favicon — маскот Study-Buddy из `public/study-buddy-mascot.png`; файловый
 *   `app/favicon.ico` удалён, чтобы стандартная иконка Next.js не подменяла его.
 * - Заголовок вкладки по умолчанию — `Study-Buddy` для главной страницы `/`.
 * - Внутренние страницы задают только своё название (`title`), а `title.template`
 *   добавляет суффикс `| Study-Buddy`. На страницу того же сегмента (`/`)
 *   шаблон не действует — там остаётся `title.default`.
 */
export const metadata: Metadata = {
    title: {
        default: "Study-Buddy",
        template: "%s | Study-Buddy",
    },
    icons: {
        icon: [{ url: "/study-buddy-mascot.png", type: "image/png" }],
        apple: [{ url: "/study-buddy-mascot.png", type: "image/png" }],
    },
}

const manropeHeading = Manrope({subsets:['latin'],variable:'--font-heading'});

const instrumentSans = Instrument_Sans({subsets:['latin'],variable:'--font-sans'})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", fontMono.variable, "font-sans", instrumentSans.variable, manropeHeading.variable)}
    >
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
