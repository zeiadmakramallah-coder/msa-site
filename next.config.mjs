/** @type {import('next').NextConfig} */
const isStaticExport = process.env.NEXT_PUBLIC_STATIC_EXPORT === "true";
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");

const nextConfig = isStaticExport
  ? {
      output: "export",
      trailingSlash: true,
      basePath,
      assetPrefix: basePath ? `${basePath}/` : undefined,
      images: {
        unoptimized: true,
      },
    }
  : {};

export default nextConfig;
