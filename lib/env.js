const REQUIRED_ENV = [];

function readNodeEnv(name, fallback = "") {
  return process.env[name] ?? fallback;
}

export function env() {
  return {
    NODE_ENV: readNodeEnv("NODE_ENV", "development"),
    DATABASE_URL: readNodeEnv("DATABASE_URL"),
    NEXTAUTH_SECRET: readNodeEnv("NEXTAUTH_SECRET"),
    NEXTAUTH_URL: readNodeEnv("NEXTAUTH_URL"),
    RESEND_API_KEY: readNodeEnv("RESEND_API_KEY"),
    EMAIL_FROM: readNodeEnv("EMAIL_FROM"),
    ADMIN_EMAIL_ALLOWLIST: readNodeEnv("ADMIN_EMAIL_ALLOWLIST"),
    ADMIN_API_TOKEN: readNodeEnv("ADMIN_API_TOKEN"),
    ADMIN_LOGIN_PASSWORD: readNodeEnv("ADMIN_LOGIN_PASSWORD"),
    DATA_BACKEND: readNodeEnv("DATA_BACKEND", "file"),
    STORAGE_BACKEND: readNodeEnv("STORAGE_BACKEND", "local"),
    AWS_REGION: readNodeEnv("AWS_REGION", "us-east-1"),
    AWS_ACCESS_KEY_ID: readNodeEnv("AWS_ACCESS_KEY_ID"),
    AWS_SECRET_ACCESS_KEY: readNodeEnv("AWS_SECRET_ACCESS_KEY"),
    AWS_S3_BUCKET: readNodeEnv("AWS_S3_BUCKET"),
    AWS_S3_VARIANTS_PREFIX: readNodeEnv("AWS_S3_VARIANTS_PREFIX", "variants"),
    AWS_S3_ORIGINALS_PREFIX: readNodeEnv("AWS_S3_ORIGINALS_PREFIX", "originals"),
    AWS_CLOUDFRONT_BASE_URL: readNodeEnv("AWS_CLOUDFRONT_BASE_URL"),
    AWS_SQS_UPLOAD_QUEUE_URL: readNodeEnv("AWS_SQS_UPLOAD_QUEUE_URL"),
    PROCESS_UPLOAD_INLINE: readNodeEnv("PROCESS_UPLOAD_INLINE", "false") === "true",
    UPSTASH_REDIS_REST_URL: readNodeEnv("UPSTASH_REDIS_REST_URL"),
    UPSTASH_REDIS_REST_TOKEN: readNodeEnv("UPSTASH_REDIS_REST_TOKEN"),
    GALLERY_DOWNLOAD_RATE_LIMIT: Number(readNodeEnv("GALLERY_DOWNLOAD_RATE_LIMIT", "20")),
    GALLERY_DOWNLOAD_WINDOW_SECONDS: Number(
      readNodeEnv("GALLERY_DOWNLOAD_WINDOW_SECONDS", "600"),
    ),
  };
}

export function assertRequiredEnv() {
  const all = env();
  const missing = REQUIRED_ENV.filter((key) => !all[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }
}

export function isProduction() {
  return env().NODE_ENV === "production";
}
