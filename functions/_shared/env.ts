export interface D1Database {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      run(): Promise<unknown>;
      all<T = unknown>(): Promise<{ results: T[] }>;
    };
    first<T = unknown>(): Promise<T | null>;
    run(): Promise<unknown>;
    all<T = unknown>(): Promise<{ results: T[] }>;
  };
}

export interface CloudflareEnv {
  DB: D1Database;
}

export function getDatabase(env: CloudflareEnv): D1Database {
  if (!env?.DB) throw new Error("Cloudflare D1 binding 'DB' is missing");
  return env.DB;
}
