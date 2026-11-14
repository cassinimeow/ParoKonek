import { createAdminClient } from "@/lib/supabase/admin";

export interface LoginLockoutStatus {
  locked: boolean;
  remainingMinutes: number;
  failedCount: number;
  attemptsLeft: number;
}

interface RpcLockoutPayload {
  locked?: boolean;
  remaining_minutes?: number;
  failed_count?: number;
  attempts_left?: number;
}

const DEFAULT_UNLOCKED_STATUS: LoginLockoutStatus = {
  locked: false,
  remainingMinutes: 0,
  failedCount: 0,
  attemptsLeft: 4,
};

function mapRpcPayload(
  raw: unknown,
  fallbackAttemptsLeft = 4
): LoginLockoutStatus {
  const payload = (raw ?? {}) as RpcLockoutPayload;
  return {
    locked: Boolean(payload.locked),
    remainingMinutes: payload.remaining_minutes ?? 0,
    failedCount: payload.failed_count ?? 0,
    attemptsLeft: payload.attempts_left ?? fallbackAttemptsLeft,
  };
}

/**
 * Checks whether an email address is currently in 15-minute MPIN lockout.
 * Uses the server-only service_role client because lockout RPCs are locked down
 * against direct untrusted anon/authenticated PostgREST calls.
 */
export async function checkLoginLockout(
  rawEmail: string
): Promise<LoginLockoutStatus> {
  const adminClient = createAdminClient();
  if (!adminClient) {
    console.warn(
      "[ParoKonek Auth] SUPABASE_SERVICE_ROLE_KEY is missing; skipping check_login_lockout RPC."
    );
    return DEFAULT_UNLOCKED_STATUS;
  }

  const { data, error } = await adminClient.rpc("check_login_lockout", {
    p_email: rawEmail.trim().toLowerCase(),
  });

  if (error) {
    console.warn("[ParoKonek Auth] check_login_lockout error:", error.message);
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
      : DEFAULT_UNLOCKED_STATUS;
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
