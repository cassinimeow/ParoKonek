import { createAdminClient } from "@/lib/supabase/admin";

export interface LoginLockoutStatus {
  locked: boolean;
  justLocked: boolean;
  requiresOtpReset: boolean;
  lockoutTier: number;
  remainingMinutes: number;
  failedCount: number;
  attemptsLeft: number;
  serviceUnavailable?: boolean;
}

export interface IpRateLimitStatus {
  limited: boolean;
  remainingMinutes: number;
  failedCount: number;
  serviceUnavailable?: boolean;
}

interface RpcLockoutPayload {
  locked?: boolean;
  just_locked?: boolean;
  requires_otp_reset?: boolean;
  lockout_tier?: number;
  remaining_minutes?: number;
  failed_count?: number;
  attempts_left?: number;
}

interface RpcIpLimitPayload {
  limited?: boolean;
  remaining_minutes?: number;
  failed_count?: number;
}

const DEFAULT_UNLOCKED_STATUS: LoginLockoutStatus = {
  locked: false,
  justLocked: false,
  requiresOtpReset: false,
  lockoutTier: 0,
  remainingMinutes: 0,
  failedCount: 0,
  attemptsLeft: 5,
};

const DEFAULT_IP_ALLOWED_STATUS: IpRateLimitStatus = {
  limited: false,
  remainingMinutes: 0,
  failedCount: 0,
};

function shouldFailClosed(): boolean {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}

function mapRpcPayload(
  raw: unknown,
  fallbackAttemptsLeft = 5
): LoginLockoutStatus {
  const payload = (raw ?? {}) as RpcLockoutPayload;
  return {
    locked: Boolean(payload.locked),
    justLocked: Boolean(payload.just_locked),
    requiresOtpReset: Boolean(payload.requires_otp_reset),
    lockoutTier: payload.lockout_tier ?? 0,
    remainingMinutes: payload.remaining_minutes ?? 0,
    failedCount: payload.failed_count ?? 0,
    attemptsLeft: payload.attempts_left ?? fallbackAttemptsLeft,
  };
}

function mapIpLimitPayload(raw: unknown): IpRateLimitStatus {
  const payload = (raw ?? {}) as RpcIpLimitPayload;
  return {
    limited: Boolean(payload.limited),
    remainingMinutes: payload.remaining_minutes ?? 0,
    failedCount: payload.failed_count ?? 0,
  };
}

/**
 * Checks whether an email address is currently in progressive MPIN lockout.
 * Fails closed in production if the service role key is missing or RPC errors.
 */
export async function checkLoginLockout(
  rawEmail: string
): Promise<LoginLockoutStatus> {
  const adminClient = createAdminClient();
  if (!adminClient) {
    console.warn(
      "[ParoKonek Auth] SUPABASE_SERVICE_ROLE_KEY is missing during check_login_lockout."
    );
    if (shouldFailClosed()) {
      return {
        ...DEFAULT_UNLOCKED_STATUS,
        locked: true,
        attemptsLeft: 0,
        serviceUnavailable: true,
      };
    }
    return DEFAULT_UNLOCKED_STATUS;
  }

  const { data, error } = await adminClient.rpc("check_login_lockout", {
    p_email: rawEmail.trim().toLowerCase(),
  });

  if (error) {
    console.warn("[ParoKonek Auth] check_login_lockout error:", error.message);
    if (shouldFailClosed()) {
      return {
        ...DEFAULT_UNLOCKED_STATUS,
        locked: true,
        attemptsLeft: 0,
        serviceUnavailable: true,
      };
    }
    return DEFAULT_UNLOCKED_STATUS;
  }

  return mapRpcPayload(data);
}

/**
 * Records a successful or failed 4-digit MPIN login attempt using service_role.
 */
export async function recordLoginAttempt(
  rawEmail: string,
  success: boolean
): Promise<LoginLockoutStatus> {
  const adminClient = createAdminClient();
  if (!adminClient) {
    console.warn(
      "[ParoKonek Auth] SUPABASE_SERVICE_ROLE_KEY is missing; skipping record_login_attempt RPC."
    );
    return success
      ? { ...DEFAULT_UNLOCKED_STATUS, attemptsLeft: 5 }
      : { ...DEFAULT_UNLOCKED_STATUS, attemptsLeft: 4 };
  }

  const { data, error } = await adminClient.rpc("record_login_attempt", {
    p_email: rawEmail.trim().toLowerCase(),
    p_success: success,
  });

  if (error) {
    console.warn("[ParoKonek Auth] record_login_attempt error:", error.message);
    return DEFAULT_UNLOCKED_STATUS;
  }

  return mapRpcPayload(data, success ? 5 : 4);
}

/**
 * Checks whether the caller's hashed IP is temporarily rate-limited for failed
 * logins (prevents multi-account MPIN spraying).
 */
export async function checkIpLoginLimit(
  ipHash: string | null
): Promise<IpRateLimitStatus> {
  if (!ipHash) {
    return DEFAULT_IP_ALLOWED_STATUS;
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    if (shouldFailClosed()) {
      return {
        limited: true,
        remainingMinutes: 15,
        failedCount: 0,
        serviceUnavailable: true,
      };
    }
    return DEFAULT_IP_ALLOWED_STATUS;
  }

  const { data, error } = await adminClient.rpc("check_ip_login_limit", {
    p_ip_hash: ipHash,
  });

  if (error) {
    console.warn("[ParoKonek Auth] check_ip_login_limit error:", error.message);
    if (shouldFailClosed()) {
      return {
        limited: true,
        remainingMinutes: 15,
        failedCount: 0,
        serviceUnavailable: true,
      };
    }
    return DEFAULT_IP_ALLOWED_STATUS;
  }

  return mapIpLimitPayload(data);
}

/**
 * Records a failed MPIN attempt against the caller's hashed IP address.
 */
export async function recordIpLoginFailure(
  ipHash: string | null
): Promise<IpRateLimitStatus> {
  if (!ipHash) {
    return DEFAULT_IP_ALLOWED_STATUS;
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return DEFAULT_IP_ALLOWED_STATUS;
  }

  const { data, error } = await adminClient.rpc("record_ip_login_failure", {
    p_ip_hash: ipHash,
  });

  if (error) {
    console.warn("[ParoKonek Auth] record_ip_login_failure error:", error.message);
    return DEFAULT_IP_ALLOWED_STATUS;
  }

  return mapIpLimitPayload(data);
}
