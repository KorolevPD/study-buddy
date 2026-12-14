import type { NextConfig } from "next"

// Аватары и документы программ отдаются собственными маршрутами из БД (Issue #56),
// внешние хосты изображений не нужны.
const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui", "@workspace/lib", "@workspace/db"],
}

export default nextConfig
