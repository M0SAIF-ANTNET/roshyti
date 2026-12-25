/**
 * Small typed accessors over process.env.
 * Values are read lazily so tests can set them per-suite.
 */
export function env(key: string, fallback = ''): string {
  const raw = process.env[key];
  return raw === undefined || raw === '' ? fallback : raw;
}

export function envInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function envFloat(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function envBool(key: string, fallback: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
}

export function envList(key: string, fallback: string[] = []): string[] {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  return raw.split(',').map((v) => v.trim()).filter(Boolean);
}

export const isProduction = (): boolean => env('NODE_ENV', 'development') === 'production';

export const appConfig = {
  get port(): number {
    return envInt('PORT', 4000);
  },
  get apiPrefix(): string {
    return env('API_PREFIX', 'api');
  },
  get corsOrigins(): string[] {
    return envList('CORS_ORIGINS', ['http://localhost:3000']);
  },
  get jwtAccessSecret(): string {
    return env('JWT_ACCESS_SECRET', 'dev-only-change-me-access');
  },
  get jwtAccessTtl(): string {
    return env('JWT_ACCESS_TTL', '15m');
  },
  get jwtRefreshSecret(): string {
    return env('JWT_REFRESH_SECRET', 'dev-only-change-me-refresh');
  },
  get jwtRefreshTtlDays(): number {
    return envInt('JWT_REFRESH_TTL_DAYS', 30);
  },
  get devExposeResetOtp(): boolean {
    return envBool('DEV_EXPOSE_RESET_OTP', !isProduction());
  },
  get resetOtpTtlMinutes(): number {
    return envInt('RESET_OTP_TTL_MINUTES', 15);
  },
  get optimizationServiceUrl(): string {
    return env('OPTIMIZATION_SERVICE_URL', 'http://localhost:8000');
  },
  get optimizationTimeoutMs(): number {
    return envInt('OPTIMIZATION_SERVICE_TIMEOUT_MS', 15000);
  },
  get ocrTimeoutMs(): number {
    return envInt('OCR_TIMEOUT_MS', 20000);
  },
  get uploadDir(): string {
    return env('UPLOAD_DIR', './uploads/prescriptions');
  },
  get maxPrescriptionFileMb(): number {
    return envInt('MAX_PRESCRIPTION_FILE_MB', 10);
  },
  get reservationTtlMinutes(): number {
    return envInt('RESERVATION_TTL_MINUTES', 30);
  },
  get cancellationWindowMinutes(): number {
    return envInt('CANCELLATION_WINDOW_MINUTES', 30);
  },
  get defaultDeliveryFee(): number {
    return envFloat('DEFAULT_DELIVERY_FEE', 25);
  },
  get transportationCostPerKm(): number {
    return envFloat('TRANSPORTATION_COST_PER_KM', 6);
  },
  get pharmacySplitPenalty(): number {
    return envFloat('PHARMACY_SPLIT_PENALTY', 20);
  },
  get timePenaltyPerMinute(): number {
    return envFloat('TIME_PENALTY_PER_MINUTE', 0.5);
  },

  /* ------------------------------------------------------------- payments */

  /** Paymob (Accept) credentials. Without them the platform runs in test mode. */
  get paymobApiKey(): string {
    return env('PAYMOB_API_KEY');
  },
  get paymobHmacSecret(): string {
    return env('PAYMOB_HMAC_SECRET');
  },
  get paymobIntegrationIdCard(): string {
    return env('PAYMOB_INTEGRATION_ID_CARD');
  },
  get paymobIntegrationIdWallet(): string {
    return env('PAYMOB_INTEGRATION_ID_WALLET');
  },
  get paymobIframeId(): string {
    return env('PAYMOB_IFRAME_ID');
  },
  get paymobBaseUrl(): string {
    return env('PAYMOB_BASE_URL', 'https://accept.paymob.com/api');
  },
  /** Public web origin, used for gateway return URLs and shareable store links. */
  get publicWebUrl(): string {
    return env('PUBLIC_WEB_URL', this.corsOrigins[0] ?? 'http://localhost:3000');
  },
};
