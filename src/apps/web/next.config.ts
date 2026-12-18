import type { NextConfig } from "next"

// Аватары и документы программ отдаются собственными маршрутами из БД (Issue #56),
// внешние хосты изображений не нужны. Изображения задания сохраняются через
// Server Action вместе с заданием: лимит тела 20 МБ покрывает 15 МБ вложений
// плюс запас на текст (Issue #59).
const nextConfig: NextConfig = {
  transpilePackages: ["@workspace/ui", "@workspace/lib", "@workspace/db"],
  experimental: {
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
}

export default nextConfig
