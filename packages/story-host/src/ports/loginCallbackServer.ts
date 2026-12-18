export interface LoginCallbackPages {
  readonly accepted: string;
  readonly denied: string;
}

export interface LoginCallbackRequest {
  readonly preferredPort: number;
  readonly path: string;
  readonly pages: LoginCallbackPages;
}

export interface LoginCallback {
  readonly port: number;
  readonly query: Promise<URLSearchParams>;
  close(): void;
}

export interface ILoginCallbackServer {
  listen(request: LoginCallbackRequest): Promise<LoginCallback>;
}
