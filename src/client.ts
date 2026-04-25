const DEFAULT_TIMEOUT_MS = 30_000;

export interface OH360ClientConfig {
  baseUrl: string;
  apiKey: string;
  defaultBusinessId?: string;
}

export class OH360Error extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = "OH360Error";
    this.status = status;
    this.body = body;
  }
}

export class OH360Client {
  private baseUrl: string;
  private apiKey: string;
  readonly defaultBusinessId?: string;

  constructor(config: OH360ClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.apiKey = config.apiKey;
    this.defaultBusinessId = config.defaultBusinessId;
  }

  async get<T = unknown>(path: string, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
    return this.request<T>("GET", path, { query });
  }

  async post<T = unknown>(path: string, body?: unknown, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
    return this.request<T>("POST", path, { body, query });
  }

  async patch<T = unknown>(path: string, body?: unknown, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
    return this.request<T>("PATCH", path, { body, query });
  }

  async delete<T = unknown>(path: string, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
    return this.request<T>("DELETE", path, { query });
  }

  private async request<T>(
    method: string,
    path: string,
    opts: {
      query?: Record<string, string | number | boolean | undefined>;
      body?: unknown;
    }
  ): Promise<T> {
    const url = new URL(this.baseUrl + path);
    if (opts.query) {
      for (const [key, value] of Object.entries(opts.query)) {
        if (value === undefined || value === null || value === "") continue;
        url.searchParams.set(key, String(value));
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: "application/json",
      "User-Agent": "oh360-mcp/0.3.0",
    };

    const init: RequestInit = {
      method,
      headers,
      signal: controller.signal,
    };

    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }

    let res: Response;
    try {
      res = await fetch(url.toString(), init);
    } catch (err) {
      clearTimeout(timer);
      const msg = err instanceof Error ? err.message : String(err);
      throw new OH360Error(`Network error contacting ${url.toString()}: ${msg}`, 0, null);
    }
    clearTimeout(timer);

    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!res.ok) {
      throw new OH360Error(
        `OH360 ${res.status} ${res.statusText} on ${method} ${path}`,
        res.status,
        parsed
      );
    }

    return parsed as T;
  }

  withBusinessId(query: Record<string, unknown> | undefined, override?: string): Record<string, string | number | boolean | undefined> {
    const out: Record<string, string | number | boolean | undefined> = {};
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined || v === null) continue;
        out[k] = v as string | number | boolean;
      }
    }
    const bid = override ?? this.defaultBusinessId;
    if (bid && !("businessId" in out)) out.businessId = bid;
    return out;
  }
}
