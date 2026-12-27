export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      acknowledgements: {
        Row: {
          acknowledged_at: string
          acknowledged_by: string | null
          assurance_level: string
          client_event_id: string | null
          facility_id: string
          handoff_id: string
          handoff_version_id: string
          id: string
          note: string | null
          transfer_id: string | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          acknowledged_by?: string | null
          assurance_level?: string
          client_event_id?: string | null
          facility_id: string
          handoff_id: string
          handoff_version_id: string
          id?: string
          note?: string | null
          transfer_id?: string | null
        }
        Update: {
          acknowledged_at?: string
          acknowledged_by?: string | null
          assurance_level?: string
          client_event_id?: string | null
          facility_id?: string
          handoff_id?: string
          handoff_version_id?: string
          id?: string
          note?: string | null
          transfer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acknowledgements_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acknowledgements_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "handoffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acknowledgements_handoff_version_id_fkey"
            columns: ["handoff_version_id"]
            isOneToOne: false
            referencedRelation: "handoff_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "acknowledgements_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "handoff_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_data: NonNullable<Json>
          event_type: string
          facility_id: string | null
          handoff_id: string | null
          id: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_data?: NonNullable<Json>
          event_type: string
          facility_id?: string | null
          handoff_id?: string | null
          id?: never
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_data?: NonNullable<Json>
          event_type?: string
          facility_id?: string | null
          handoff_id?: string | null
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "audit_events_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_events_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "handoffs"
            referencedColumns: ["id"]
          },
        ]
      }
      document_extractions: {
        Row: {
          created_at: string
          created_by: string
          document_id: string
          error_code: string | null
          extracted_data: NonNullable<Json>
          id: string
          model: string | null
          provider: string
          reviewed_at: string | null
          reviewed_by: string | null
          reviewed_payload: Json | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          document_id: string
          error_code?: string | null
          extracted_data?: NonNullable<Json>
          id?: string
          model?: string | null
          provider?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_payload?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          document_id?: string
          error_code?: string | null
          extracted_data?: NonNullable<Json>
          id?: string
          model?: string | null
          provider?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewed_payload?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_extractions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: true
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          created_at: string
          file_name: string
          file_size: number
          handoff_version_id: string
          id: string
          mime_type: string
          status: Database["public"]["Enums"]["document_status"]
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_size: number
          handoff_version_id: string
          id?: string
          mime_type: string
          status?: Database["public"]["Enums"]["document_status"]
          storage_path: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number
          handoff_version_id?: string
          id?: string
          mime_type?: string
          status?: Database["public"]["Enums"]["document_status"]
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_handoff_version_id_fkey"
            columns: ["handoff_version_id"]
            isOneToOne: false
            referencedRelation: "handoff_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      facilities: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          address: string | null
          city: string | null
          country: string
          created_at: string
          created_by: string
          email: string | null
          facility_type: string
          id: string
          name: string
          nhfr_evidence: Json | null
          nhfr_facility_id: string | null
          nhfr_verified_at: string | null
          phone: string | null
          state: string | null
          updated_at: string
          verification_note: string | null
          verification_requested_at: string | null
          verification_reviewed_at: string | null
          verification_status: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          country?: string
          created_at?: string
          created_by: string
          email?: string | null
          facility_type?: string
          id?: string
          name: string
          nhfr_evidence?: Json | null
          nhfr_facility_id?: string | null
          nhfr_verified_at?: string | null
          phone?: string | null
          state?: string | null
          updated_at?: string
          verification_note?: string | null
          verification_requested_at?: string | null
          verification_reviewed_at?: string | null
          verification_status?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string
          created_at?: string
          created_by?: string
          email?: string | null
          facility_type?: string
          id?: string
          name?: string
          nhfr_evidence?: Json | null
          nhfr_facility_id?: string | null
          nhfr_verified_at?: string | null
          phone?: string | null
          state?: string | null
          updated_at?: string
          verification_note?: string | null
          verification_requested_at?: string | null
          verification_reviewed_at?: string | null
          verification_status?: string
        }
        Relationships: []
      }
      facility_ai_governance: {
        Row: {
          approval_reference: string | null
          approved_at: string | null
          approved_by: string | null
          external_ai_enabled: boolean
          facility_id: string
          model: string | null
          provider: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_reference?: string | null
          approved_at?: string | null
          approved_by?: string | null
          external_ai_enabled?: boolean
          facility_id: string
          model?: string | null
          provider?: string | null
          updated_at?: string
        }
        Update: {
          approval_reference?: string | null
          approved_at?: string | null
          approved_by?: string | null
          external_ai_enabled?: boolean
          facility_id?: string
          model?: string | null
          provider?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_ai_governance_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: true
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_device_keys: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          device_label: string
          facility_id: string
          fingerprint: string
          id: string
          public_key: NonNullable<Json>
          revoked_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          device_label: string
          facility_id: string
          fingerprint: string
          id?: string
          public_key: NonNullable<Json>
          revoked_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          device_label?: string
          facility_id?: string
          fingerprint?: string
          id?: string
          public_key?: NonNullable<Json>
          revoked_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_device_keys_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_directory_requests: {
        Row: {
          address: string | null
          city: string
          created_at: string
          created_facility_id: string | null
          facility_name: string
          facility_type: string
          id: string
          notes: string | null
          phone: string | null
          registry_checked_at: string | null
          registry_error: string | null
          registry_evidence: Json | null
          registry_facility_id: string | null
          registry_match_score: number | null
          registry_status: string
          requested_by: string
          requesting_facility_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          state: string
          status: string
          verification_attempts: number
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city: string
          created_at?: string
          created_facility_id?: string | null
          facility_name: string
          facility_type: string
          id?: string
          notes?: string | null
          phone?: string | null
          registry_checked_at?: string | null
          registry_error?: string | null
          registry_evidence?: Json | null
          registry_facility_id?: string | null
          registry_match_score?: number | null
          registry_status?: string
          requested_by: string
          requesting_facility_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          state: string
          status?: string
          verification_attempts?: number
        }
        Update: {
          address?: string | null
          city?: string
          created_at?: string
          created_facility_id?: string | null
          facility_name?: string
          facility_type?: string
          id?: string
          notes?: string | null
          phone?: string | null
          registry_checked_at?: string | null
          registry_error?: string | null
          registry_evidence?: Json | null
          registry_facility_id?: string | null
          registry_match_score?: number | null
          registry_status?: string
          requested_by?: string
          requesting_facility_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          state?: string
          status?: string
          verification_attempts?: number
        }
        Relationships: [
          {
            foreignKeyName: "facility_directory_requests_created_facility_id_fkey"
            columns: ["created_facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facility_directory_requests_requesting_facility_id_fkey"
            columns: ["requesting_facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      facility_memberships: {
        Row: {
          active: boolean
          created_at: string
          facility_id: string
          id: string
          role: Database["public"]["Enums"]["facility_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          facility_id: string
          id?: string
          role?: Database["public"]["Enums"]["facility_role"]
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          facility_id?: string
          id?: string
          role?: Database["public"]["Enums"]["facility_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "facility_memberships_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      handoff_followups: {
        Row: {
          created_at: string
          created_by: string
          event_type: string
          facility_id: string
          handoff_id: string
          handoff_version_id: string
          id: string
          message: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          event_type: string
          facility_id: string
          handoff_id: string
          handoff_version_id: string
          id?: string
          message: string
        }
        Update: {
          created_at?: string
          created_by?: string
          event_type?: string
          facility_id?: string
          handoff_id?: string
          handoff_version_id?: string
          id?: string
          message?: string
        }
        Relationships: [
          {
            foreignKeyName: "handoff_followups_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoff_followups_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "handoffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoff_followups_handoff_version_id_fkey"
            columns: ["handoff_version_id"]
            isOneToOne: false
            referencedRelation: "handoff_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      handoff_intelligence: {
        Row: {
          created_at: string
          created_by: string
          discrepancies: NonNullable<Json>
          handoff_id: string
          handoff_version_id: string
          id: string
          model: string | null
          quality_report: NonNullable<Json>
          summary: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          discrepancies?: NonNullable<Json>
          handoff_id: string
          handoff_version_id: string
          id?: string
          model?: string | null
          quality_report?: NonNullable<Json>
          summary?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          discrepancies?: NonNullable<Json>
          handoff_id?: string
          handoff_version_id?: string
          id?: string
          model?: string | null
          quality_report?: NonNullable<Json>
          summary?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handoff_intelligence_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "handoffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoff_intelligence_handoff_version_id_fkey"
            columns: ["handoff_version_id"]
            isOneToOne: true
            referencedRelation: "handoff_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      handoff_transfers: {
        Row: {
          accessed_at: string | null
          authorized_at: string | null
          authorized_user_id: string | null
          created_at: string
          created_by: string
          expires_at: string
          failed_attempts: number
          grant_expires_at: string | null
          grant_hash: string | null
          guest_access_enabled: boolean
          handoff_id: string
          handoff_version_id: string
          id: string
          locator_hash: string
          locked_until: string | null
          receiver_claimed_at: string | null
          receiver_facility_name: string | null
          receiver_name: string | null
          receiver_role: string | null
          recipient_facility_id: string
          revoked_at: string | null
          secret_hash: string | null
          secret_salt: string | null
          sender_facility_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string | null
          authorized_at?: string | null
          authorized_user_id?: string | null
          created_at?: string
          created_by: string
          expires_at: string
          failed_attempts?: number
          grant_expires_at?: string | null
          grant_hash?: string | null
          guest_access_enabled?: boolean
          handoff_id: string
          handoff_version_id: string
          id?: string
          locator_hash: string
          locked_until?: string | null
          receiver_claimed_at?: string | null
          receiver_facility_name?: string | null
          receiver_name?: string | null
          receiver_role?: string | null
          recipient_facility_id: string
          revoked_at?: string | null
          secret_hash?: string | null
          secret_salt?: string | null
          sender_facility_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          accessed_at?: string | null
          authorized_at?: string | null
          authorized_user_id?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          failed_attempts?: number
          grant_expires_at?: string | null
          grant_hash?: string | null
          guest_access_enabled?: boolean
          handoff_id?: string
          handoff_version_id?: string
          id?: string
          locator_hash?: string
          locked_until?: string | null
          receiver_claimed_at?: string | null
          receiver_facility_name?: string | null
          receiver_name?: string | null
          receiver_role?: string | null
          recipient_facility_id?: string
          revoked_at?: string | null
          secret_hash?: string | null
          secret_salt?: string | null
          sender_facility_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handoff_transfers_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "handoffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoff_transfers_handoff_version_id_fkey"
            columns: ["handoff_version_id"]
            isOneToOne: false
            referencedRelation: "handoff_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoff_transfers_recipient_facility_id_fkey"
            columns: ["recipient_facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoff_transfers_sender_facility_id_fkey"
            columns: ["sender_facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      handoff_versions: {
        Row: {
          allergies: string | null
          clinical_summary: string | null
          created_at: string
          created_by: string
          handoff_id: string
          history_of_presenting_illness: string | null
          id: string
          medications: string | null
          observations: NonNullable<Json>
          referral_reason: string
          relevant_history: string | null
          requested_action: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision_reason: string | null
          urgency: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          allergies?: string | null
          clinical_summary?: string | null
          created_at?: string
          created_by: string
          handoff_id: string
          history_of_presenting_illness?: string | null
          id?: string
          medications?: string | null
          observations?: NonNullable<Json>
          referral_reason: string
          relevant_history?: string | null
          requested_action?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision_reason?: string | null
          urgency?: string
          version_number: number
        }
        Update: {
          allergies?: string | null
          clinical_summary?: string | null
          created_at?: string
          created_by?: string
          handoff_id?: string
          history_of_presenting_illness?: string | null
          id?: string
          medications?: string | null
          observations?: NonNullable<Json>
          referral_reason?: string
          relevant_history?: string | null
          requested_action?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision_reason?: string | null
          urgency?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "handoff_versions_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "handoffs"
            referencedColumns: ["id"]
          },
        ]
      }
      handoffs: {
        Row: {
          acknowledged_at: string | null
          closed_at: string | null
          created_at: string
          created_by: string
          current_version: number
          dispatched_at: string | null
          id: string
          patient_id: string
          received_at: string | null
          recipient_facility_id: string
          sender_facility_id: string
          status: Database["public"]["Enums"]["handoff_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          closed_at?: string | null
          created_at?: string
          created_by: string
          current_version?: number
          dispatched_at?: string | null
          id?: string
          patient_id: string
          received_at?: string | null
          recipient_facility_id: string
          sender_facility_id: string
          status?: Database["public"]["Enums"]["handoff_status"]
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string
          current_version?: number
          dispatched_at?: string | null
          id?: string
          patient_id?: string
          received_at?: string | null
          recipient_facility_id?: string
          sender_facility_id?: string
          status?: Database["public"]["Enums"]["handoff_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handoffs_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoffs_recipient_facility_id_fkey"
            columns: ["recipient_facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "handoffs_sender_facility_id_fkey"
            columns: ["sender_facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          facility_id: string | null
          handoff_id: string | null
          id: string
          notification_type: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          facility_id?: string | null
          handoff_id?: string | null
          id?: string
          notification_type: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          facility_id?: string | null
          handoff_id?: string | null
          id?: string
          notification_type?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "handoffs"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_ai_authorizations: {
        Row: {
          consent_basis: string
          consent_evidence_reference: string
          facility_id: string
          id: string
          patient_id: string
          recorded_at: string
          recorded_by: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          consent_basis: string
          consent_evidence_reference: string
          facility_id: string
          id?: string
          patient_id: string
          recorded_at?: string
          recorded_by: string
          revoked_at?: string | null
        }
        Update: {
          consent_basis?: string
          consent_evidence_reference?: string
          facility_id?: string
          id?: string
          patient_id?: string
          recorded_at?: string
          recorded_by?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_ai_authorizations_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_ai_authorizations_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_portal_access: {
        Row: {
          consent_basis: string
          consent_evidence_reference: string
          consent_recorded_at: string
          created_at: string
          created_by: string
          expires_at: string
          facility_id: string
          failed_attempts: number
          id: string
          last_accessed_at: string | null
          locked_until: string | null
          patient_id: string
          pin_hash: string
          pin_salt: string
          referral_code_hash: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          consent_basis: string
          consent_evidence_reference: string
          consent_recorded_at: string
          created_at?: string
          created_by: string
          expires_at: string
          facility_id: string
          failed_attempts?: number
          id?: string
          last_accessed_at?: string | null
          locked_until?: string | null
          patient_id: string
          pin_hash: string
          pin_salt: string
          referral_code_hash: string
          revoked_at?: string | null
        }
        Update: {
          consent_basis?: string
          consent_evidence_reference?: string
          consent_recorded_at?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          facility_id?: string
          failed_attempts?: number
          id?: string
          last_accessed_at?: string | null
          locked_until?: string | null
          patient_id?: string
          pin_hash?: string
          pin_salt?: string
          referral_code_hash?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_portal_access_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_portal_access_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string
          date_of_birth: string | null
          facility_id: string
          family_name: string
          given_name: string
          id: string
          local_reference: string | null
          phone: string | null
          sex: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by: string
          date_of_birth?: string | null
          facility_id: string
          family_name: string
          given_name: string
          id?: string
          local_reference?: string | null
          phone?: string | null
          sex?: string | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string
          date_of_birth?: string | null
          facility_id?: string
          family_name?: string
          given_name?: string
          id?: string
          local_reference?: string | null
          phone?: string | null
          sex?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patients_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          email?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_facility_invite: {
        Args: { invite_token: string }
        Returns: string
      }
      acknowledge_handoff: {
        Args: {
          acknowledgement_note?: string
          target_handoff: string
          target_version: number
        }
        Returns: undefined
      }
      acknowledge_handoff_synced: {
        Args: {
          acknowledgement_note?: string
          client_event_id: string
          target_handoff: string
          target_version: number
        }
        Returns: undefined
      }
      approve_facility_device: {
        Args: { target_device: string; target_facility: string }
        Returns: undefined
      }
      approve_handoff_version: {
        Args: { target_handoff: string; target_version: number }
        Returns: undefined
      }
      can_process_ai: {
        Args: { target_facility: string; target_patient: string }
        Returns: boolean
      }
      create_facility: {
        Args: {
          facility_address?: string
          facility_city?: string
          facility_name: string
          facility_phone?: string
          facility_state?: string
          facility_type?: string
        }
        Returns: string
      }
      create_facility_invite: {
        Args: {
          invite_email: string
          invite_role?: string
          target_facility: string
        }
        Returns: string
      }
      claim_handoff_facility: { Args: { target_facility: string; target_handoff: string }; Returns: string }
      create_handoff_to_named_facility: {
        Args: { patient_id: string; recipient_facility_name: string; referral_reason: string; recipient_facility_city?: string; recipient_facility_state?: string; clinical_summary?: string; history_of_presenting_illness?: string; relevant_history?: string; medications?: string; allergies?: string; observations?: Json; requested_action?: string; urgency?: string }
        Returns: string
      }
      create_handoff: {
        Args: {
          allergies?: string
          clinical_summary?: string
          history_of_presenting_illness?: string
          medications?: string
          observations?: Json
          patient_id: string
          recipient_facility_id: string
          referral_reason: string
          relevant_history?: string
          requested_action?: string
          urgency?: string
        }
        Returns: string
      }
      create_handoff_revision: {
        Args: { revision_reason: string; target_handoff: string }
        Returns: string
      }
      dispatch_handoff: { Args: { target_handoff: string }; Returns: undefined }
      record_transfer_failure: {
        Args: { target_transfer_id: string }
        Returns: undefined
      }
      register_facility_device: {
        Args: {
          device_fingerprint: string
          device_name: string
          device_public_key: Json
          target_facility: string
        }
        Returns: string
      }
      remove_facility_member: {
        Args: { target_facility: string; target_user: string }
        Returns: undefined
      }
      request_facility_directory_listing: {
        Args: {
          facility_address?: string
          facility_city: string
          facility_name: string
          facility_phone?: string
          facility_state: string
          facility_type: string
          request_notes?: string
          requesting_facility_id: string
        }
        Returns: string
      }
      request_facility_verification: {
        Args: { target_facility: string }
        Returns: undefined
      }
      review_document_extraction: {
        Args: { reviewed_fields: Json; target_document_id: string }
        Returns: undefined
      }
      revoke_facility_device: {
        Args: { target_device: string; target_facility: string }
        Returns: undefined
      }
      search_facility_directory: {
        Args: {
          search_city?: string
          search_state?: string
          search_text: string
        }
        Returns: {
          city: string
          facility_type: string
          id: string
          name: string
          state: string
          verification_status: string
        }[]
      }
      set_facility_member_role: {
        Args: { new_role: string; target_facility: string; target_user: string }
        Returns: undefined
      }
    }
    Enums: {
      document_status: "uploading" | "available" | "failed"
      facility_role: "owner" | "admin" | "clinician" | "coordinator" | "viewer"
      handoff_status:
        | "draft"
        | "dispatched"
        | "in_transit"
        | "received"
        | "acknowledged"
        | "closed"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      document_status: ["uploading", "available", "failed"],
      facility_role: ["owner", "admin", "clinician", "coordinator", "viewer"],
      handoff_status: [
        "draft",
        "dispatched",
        "in_transit",
        "received",
        "acknowledged",
        "closed",
        "cancelled",
      ],
    },
  },
} as const
