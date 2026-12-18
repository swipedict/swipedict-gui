/**
 * Minimal ambient declaration for Google Identity Services, which googleDriveService loads
 * from https://accounts.google.com/gsi/client at runtime. Only the OAuth token-client surface
 * we actually use is declared — enough to type the call sites without pulling in a dependency
 * for a script that is injected, not imported.
 */
declare namespace google {
  namespace accounts {
    namespace oauth2 {
      interface TokenResponse {
        access_token?: string;
        error?: string;
        expires_in?: string;
        scope?: string;
        token_type?: string;
      }
      interface TokenClient {
        callback: (response: TokenResponse) => void;
        requestAccessToken(overrideConfig?: { prompt?: string }): void;
      }
      /** Popup closed or blocked: the success callback is never called in these cases. */
      interface ClientConfigError {
        type: 'popup_failed_to_open' | 'popup_closed' | 'unknown';
        message?: string;
      }
      interface TokenClientConfig {
        client_id: string;
        scope: string;
        callback: (response: TokenResponse) => void;
        error_callback?: (error: ClientConfigError) => void;
      }
      function initTokenClient(config: TokenClientConfig): TokenClient;
    }
  }
}
