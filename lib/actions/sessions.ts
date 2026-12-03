"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentVerifiedSessionId,
  markOtherSessionsRevoked,
  markSessionRevoked,
} from "@/lib/supabase/user-sessions";
import {
  revokeSessionSchema,
  type RevokeSessionInput,
} from "@/lib/validations/sessions";

export interface RevokeSessionResult {
  success: boolean;
  message: string;
  signedOutSelf?: boolean;
  revokedCount?: number;
}

/**
 * Signs out either the current device (`scope: "local"`) or a specific remote
 * device session belonging to the authenticated user (`auth.sessions` + `user_sessions`).
 */
export async function revokeDeviceSessionAction(
  rawInput: RevokeSessionInput
): Promise<RevokeSessionResult> {
  const parsed = revokeSessionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid session selected.",
    };
  }

  const supabase = await createClient();
  if (!supabase) {
    return {
      success: false,
      message: "Database connection is not configured.",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      message: "Please sign in first to manage your active devices.",
    };
  }

  const targetSessionId = parsed.data.sessionId.trim().toLowerCase();

  const { data: targetRow, error: lookupError } = await supabase
    .from("user_sessions")
    .select("session_id, device_label, revoked_at")
    .eq("session_id", targetSessionId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (lookupError || !targetRow) {
    return {
      success: false,
      message: "Device session not found for your account.",
    };
  }

  if (targetRow.revoked_at) {
    return {
      success: true,
      signedOutSelf: false,
      message: `${targetRow.device_label} has already been signed out.`,
    };
  }

  const currentSessionId = await getCurrentVerifiedSessionId(supabase);
  const isSelf = currentSessionId === targetSessionId;

  const marked = await markSessionRevoked({
    supabase,
    userId: user.id,
    sessionId: targetSessionId,
    reason: isSelf ? "user_sign_out" : "remote_sign_out",
  });

  if (!marked) {
    return {
      success: false,
      message: "Could not sign out that device. Please refresh and try again.",
    };
  }

  try {
    const adminClient = createAdminClient();
    if (adminClient) {
      if (!isSelf) {
        await adminClient.rpc("revoke_user_auth_session", {
          p_user_id: user.id,
          p_session_id: targetSessionId,
        });
      }

      await adminClient.from("audit_logs").insert({
        actor_id: user.id,
        action: "session_revoked",
        entity: "user_sessions",
        entity_id: targetSessionId,
        old_status: "active",
        new_status: "revoked",
        metadata: {
          device_label: targetRow.device_label,
          signed_out_self: isSelf,
        },
      });
    }
  } catch (err) {
    console.warn("Session revocation cleanup warning:", err);
  }

  if (isSelf) {
    await supabase.auth.signOut({ scope: "local" });
    revalidatePath("/", "layout");
    return {
      success: true,
      signedOutSelf: true,
      message: "Signed out of this device.",
    };
  }

  revalidatePath("/profile");
  return {
    success: true,
    signedOutSelf: false,
    message: `Signed out "${targetRow.device_label}". That device will be prompted to sign in again.`,
  };
}

/**
 * Signs out every active device session except the caller's current browser.
 */
export async function revokeAllOtherSessionsAction(): Promise<RevokeSessionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return {
      success: false,
      message: "Database connection is not configured.",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      success: false,
      message: "Please sign in first to manage your active devices.",
    };
  }

  const currentSessionId = await getCurrentVerifiedSessionId(supabase);

  const { error: signOutOthersError } = await supabase.auth.signOut({
    scope: "others",
  });
  if (signOutOthersError) {
    return {
      success: false,
      message:
        signOutOthersError.message ||
        "Could not sign out other devices right now.",
    };
  }

  const revokedCount = await markOtherSessionsRevoked({
    supabase,
    userId: user.id,
    keepSessionId: currentSessionId,
    reason: "sign_out_others",
  });

  try {
    const adminClient = createAdminClient();
    if (adminClient) {
      await adminClient.from("audit_logs").insert({
        actor_id: user.id,
        action: "sessions_revoked_others",
        entity: "user_sessions",
        entity_id: user.id,
        metadata: {
          keep_session_id: currentSessionId,
          revoked_count: revokedCount,
        },
      });
    }
  } catch (err) {
    console.warn("Sign out other devices audit warning:", err);
  }

  revalidatePath("/profile");

  return {
    success: true,
    signedOutSelf: false,
    revokedCount,
    message:
      revokedCount > 0
        ? `Signed out of ${revokedCount} other ${
            revokedCount === 1 ? "device" : "devices"
          }. Only this browser stays signed in.`
        : "No other active devices were found. Only this browser stays signed in.",
  };
}
