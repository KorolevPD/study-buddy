import type { NextConfig } from "next"

/** Хост Supabase Storage для публичных URL аватаров (Issue #10). */
function supabaseImagePatterns():
  | Array<{ protocol: "http" | "https"; hostname: string; pathname: string }>
  | undefined {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) return undefined

  try {
    const parsed = new URL(url)
    return [
      {
        protocol: parsed.protocol === "http:" ? "http" : "https",
        hostname: parsed.hostname,
        pathname: "/storage/v1/object/public/**",
      },
    ]
  } catch {
    return undefined
  }
}

const remotePatterns = supabaseImagePatterns()

const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui", "@workspace/lib", "@workspace/db"],
  images: remotePatterns ? { remotePatterns } : undefined,
}

export default nextConfig
