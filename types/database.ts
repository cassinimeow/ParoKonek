export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "parishioner" | "staff" | "admin" | "super_admin";

export type ServiceType =
  | "baptismal_cert"
  | "mass_intention"
  | "first_communion_cert"
  | "confirmation_cert"
  | "good_moral_cert"
  | "permission_cert"
  | "no_record_cert";

export type ServiceCategory = "certificate" | "service";

export type RequestStatus =
  | "pending"
  | "under_review"
  | "returned"
  | "approved"
  | "completed"
  | "declined"
  | "expired"
  | "cancelled";

export type DocumentReviewStatus = "pending" | "accepted" | "rejected";

export type TicketStatus = "active" | "used" | "expired";

export type SubmissionChannel = "online" | "walk_in";

export type QueueStatus = "waiting" | "now_serving" | "completed" | "skipped";

export type DeviceType = "desktop" | "mobile" | "tablet" | "unknown";

export type SessionRevokeReason =
  | "user_sign_out"
  | "remote_sign_out"
  | "sign_out_others"
  | "mpin_reset"
  | "kiosk_clear";

export type NotificationType =
  | "request_submitted"
  | "request_returned"
  | "request_approved"
  | "request_completed"
  | "request_declined"
  | "staff_new_request"
  | "staff_request_resubmitted";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          contact_number: string | null;
          role: UserRole;
          mpin_peppered: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string;
          contact_number?: string | null;
          role?: UserRole;
          mpin_peppered?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          contact_number?: string | null;
          role?: UserRole;
          mpin_peppered?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      mass_schedules: {
        Row: {
          id: string;
          day_of_week: number;
          mass_time: string;
          label: string;
          language: string;
          intention_capacity: number;
          is_active: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          day_of_week: number;
          mass_time: string;
          label: string;
          language?: string;
          intention_capacity?: number;
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          day_of_week?: number;
          mass_time?: string;
          label?: string;
          language?: string;
          intention_capacity?: number;
          is_active?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      office_hours: {
        Row: {
          day_of_week: number;
          day_name: string;
          is_open: boolean;
          open_time: string;
          close_time: string;
          break_start: string | null;
          break_end: string | null;
          updated_at: string;
        };
        Insert: {
          day_of_week: number;
          day_name: string;
          is_open?: boolean;
          open_time?: string;
          close_time?: string;
          break_start?: string | null;
          break_end?: string | null;
          updated_at?: string;
        };
        Update: {
          day_of_week?: number;
          day_name?: string;
          is_open?: boolean;
          open_time?: string;
          close_time?: string;
          break_start?: string | null;
          break_end?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      closed_dates: {
        Row: {
          id: string;
          closed_date: string;
          reason: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          closed_date: string;
          reason: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          closed_date?: string;
          reason?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      service_settings: {
        Row: {
          service_type: ServiceType;
          display_name: string;
          min_lead_days: number;
          processing_working_days: number;
          ticket_validity_working_days: number;
          default_capacity: number;
          is_accepting_requests: boolean;
          service_category: ServiceCategory;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          service_type: ServiceType;
          display_name: string;
          min_lead_days?: number;
          processing_working_days?: number;
          ticket_validity_working_days?: number;
          default_capacity?: number;
          is_accepting_requests?: boolean;
          service_category?: ServiceCategory;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          service_type?: ServiceType;
          display_name?: string;
          min_lead_days?: number;
          processing_working_days?: number;
          ticket_validity_working_days?: number;
          default_capacity?: number;
          is_accepting_requests?: boolean;
          service_category?: ServiceCategory;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      service_requests: {
        Row: {
          id: string;
          reference_no: string;
          user_id: string | null;
          service_type: ServiceType;
          status: RequestStatus;
          submission_channel: SubmissionChannel;
          walk_in_full_name: string | null;
          walk_in_contact_number: string | null;
          walk_in_email: string | null;
          queue_date: string | null;
          queue_seq: number | null;
          queue_number: string | null;
          queue_status: QueueStatus | null;
          called_at: string | null;
          counter_amount_received: number | null;
          counter_completed_by: string | null;
          counter_completed_at: string | null;
          form_payload: Json;
          mass_schedule_id: string | null;
          mass_date: string | null;
          staff_remarks: string | null;
          claim_date: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reference_no?: string;
          user_id?: string | null;
          service_type: ServiceType;
          status?: RequestStatus;
          submission_channel?: SubmissionChannel;
          walk_in_full_name?: string | null;
          walk_in_contact_number?: string | null;
          walk_in_email?: string | null;
          queue_date?: string | null;
          queue_seq?: number | null;
          queue_number?: string | null;
          queue_status?: QueueStatus | null;
          called_at?: string | null;
          counter_amount_received?: number | null;
          counter_completed_by?: string | null;
          counter_completed_at?: string | null;
          form_payload?: Json;
          mass_schedule_id?: string | null;
          mass_date?: string | null;
          staff_remarks?: string | null;
          claim_date?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          reference_no?: string;
          user_id?: string | null;
          service_type?: ServiceType;
          status?: RequestStatus;
          submission_channel?: SubmissionChannel;
          walk_in_full_name?: string | null;
          walk_in_contact_number?: string | null;
          walk_in_email?: string | null;
          queue_date?: string | null;
          queue_seq?: number | null;
          queue_number?: string | null;
          queue_status?: QueueStatus | null;
          called_at?: string | null;
          counter_amount_received?: number | null;
          counter_completed_by?: string | null;
          counter_completed_at?: string | null;
          form_payload?: Json;
          mass_schedule_id?: string | null;
          mass_date?: string | null;
          staff_remarks?: string | null;
          claim_date?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      request_documents: {
        Row: {
          id: string;
          request_id: string;
          storage_path: string;
          label: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          review_status: DocumentReviewStatus;
          remarks: string | null;
          uploaded_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          storage_path: string;
          label: string;
          file_name: string;
          mime_type: string;
          size_bytes: number;
          review_status?: DocumentReviewStatus;
          remarks?: string | null;
          uploaded_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          storage_path?: string;
          label?: string;
          file_name?: string;
          mime_type?: string;
          size_bytes?: number;
          review_status?: DocumentReviewStatus;
          remarks?: string | null;
          uploaded_at?: string;
        };
        Relationships: [];
      };
      mass_intention_items: {
        Row: {
          id: string;
          request_id: string;
          sort_index: number;
          intention_type: string;
          intention_names: string;
          mass_date: string;
          mass_schedule_id: string;
          additional_notes: string;
          archived_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          sort_index?: number;
          intention_type: string;
          intention_names: string;
          mass_date: string;
          mass_schedule_id: string;
          additional_notes?: string;
          archived_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          sort_index?: number;
          intention_type?: string;
          intention_names?: string;
          mass_date?: string;
          mass_schedule_id?: string;
          additional_notes?: string;
          archived_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      tickets: {
        Row: {
          id: string;
          request_id: string;
          ticket_code: string;
          status: TicketStatus;
          valid_until: string;
          amount_received: number | null;
          scanned_by: string | null;
          scanned_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          ticket_code: string;
          status?: TicketStatus;
          valid_until: string;
          amount_received?: number | null;
          scanned_by?: string | null;
          scanned_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          ticket_code?: string;
          status?: TicketStatus;
          valid_until?: string;
          amount_received?: number | null;
          scanned_by?: string | null;
          scanned_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      announcements: {
        Row: {
          id: string;
          title: string;
          body: string;
          image_path: string | null;
          image_alt: string | null;
          posted_by: string | null;
          is_published: boolean;
          published_at: string | null;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          body: string;
          image_path?: string | null;
          image_alt?: string | null;
          posted_by?: string | null;
          is_published?: boolean;
          published_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          body?: string;
          image_path?: string | null;
          image_alt?: string | null;
          posted_by?: string | null;
          is_published?: boolean;
          published_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          entity: string;
          entity_id: string;
          old_status: string | null;
          new_status: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          action: string;
          entity: string;
          entity_id: string;
          old_status?: string | null;
          new_status?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string | null;
          action?: string;
          entity?: string;
          entity_id?: string;
          old_status?: string | null;
          new_status?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      login_attempts: {
        Row: {
          email: string;
          failed_count: number;
          lockout_tier: number;
          locked_until: string | null;
          requires_otp_reset: boolean;
          updated_at: string;
        };
        Insert: {
          email: string;
          failed_count?: number;
          lockout_tier?: number;
          locked_until?: string | null;
          requires_otp_reset?: boolean;
          updated_at?: string;
        };
        Update: {
          email?: string;
          failed_count?: number;
          lockout_tier?: number;
          locked_until?: string | null;
          requires_otp_reset?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      login_ip_attempts: {
        Row: {
          ip_hash: string;
          failed_count: number;
          window_started_at: string;
          locked_until: string | null;
          updated_at: string;
        };
        Insert: {
          ip_hash: string;
          failed_count?: number;
          window_started_at?: string;
          locked_until?: string | null;
          updated_at?: string;
        };
        Update: {
          ip_hash?: string;
          failed_count?: number;
          window_started_at?: string;
          locked_until?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      queue_display_entries: {
        Row: {
          request_id: string;
          queue_date: string;
          queue_seq: number;
          queue_number: string;
          service_type: ServiceType;
          request_status: RequestStatus;
          queue_status: QueueStatus;
          called_at: string | null;
          updated_at: string;
        };
        Insert: {
          request_id: string;
          queue_date: string;
          queue_seq: number;
          queue_number: string;
          service_type: ServiceType;
          request_status: RequestStatus;
          queue_status: QueueStatus;
          called_at?: string | null;
          updated_at?: string;
        };
        Update: {
          request_id?: string;
          queue_date?: string;
          queue_seq?: number;
          queue_number?: string;
          service_type?: ServiceType;
          request_status?: RequestStatus;
          queue_status?: QueueStatus;
          called_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_sessions: {
        Row: {
          session_id: string;
          user_id: string;
          device_label: string;
          device_type: DeviceType;
          browser_name: string;
          os_name: string;
          ip_masked: string | null;
          created_at: string;
          last_seen_at: string;
          revoked_at: string | null;
          revoked_reason: SessionRevokeReason | null;
        };
        Insert: {
          session_id: string;
          user_id: string;
          device_label: string;
          device_type?: DeviceType;
          browser_name?: string;
          os_name?: string;
          ip_masked?: string | null;
          created_at?: string;
          last_seen_at?: string;
          revoked_at?: string | null;
          revoked_reason?: SessionRevokeReason | null;
        };
        Update: {
          session_id?: string;
          user_id?: string;
          device_label?: string;
          device_type?: DeviceType;
          browser_name?: string;
          os_name?: string;
          ip_masked?: string | null;
          created_at?: string;
          last_seen_at?: string;
          revoked_at?: string | null;
          revoked_reason?: SessionRevokeReason | null;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: NotificationType;
          title: string;
          message: string;
          href: string;
          request_id: string | null;
          is_read: boolean;
          read_at: string | null;
          archived_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: NotificationType;
          title: string;
          message: string;
          href: string;
          request_id?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: NotificationType;
          title?: string;
          message?: string;
          href?: string;
          request_id?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          archived_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      check_login_lockout: {
        Args: { p_email: string };
        Returns: Json;
      };
      record_login_attempt: {
        Args: { p_email: string; p_success: boolean };
        Returns: Json;
      };
      check_ip_login_limit: {
        Args: { p_ip_hash: string };
        Returns: Json;
      };
      record_ip_login_failure: {
        Args: { p_ip_hash: string };
        Returns: Json;
      };
      revoke_user_auth_session: {
        Args: { p_user_id: string; p_session_id: string };
        Returns: boolean;
      };
      enqueue_online_claim_request: {
        Args: { p_request_id: string };
        Returns: Json;
      };
    };
    Enums: {
      user_role: UserRole;
      service_type: ServiceType;
      request_status: RequestStatus;
      document_review_status: DocumentReviewStatus;
      ticket_status: TicketStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}

