declare namespace Cloudflare {
  interface Env {
    ACCOUNTS_API_URL?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
