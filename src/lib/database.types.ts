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
          acknowledged_by: string
          client_event_id: string | null
          facility_id: string
          handoff_id: string
          handoff_version_id: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string
          acknowledged_by: string
          client_event_id?: string | null
          facility_id: string
          handoff_id: string
          handoff_version_id: string
          id?: string
          note?: string | null
        }
        Update: {
          acknowledged_at?: string
          acknowledged_by?: string
          client_event_id?: string | null
          facility_id?: string
          handoff_id?: string
          handoff_version_id?: string
          id?: string
          note?: string | null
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
          address: string | null
          city: string | null
          country: string
          created_at: string
          created_by: string
          email: string | null
          facility_type: string
          id: string
          name: string
          phone: string | null
          state: string | null
          updated_at: string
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
          phone?: string | null
          state?: string | null
          updated_at?: string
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
          phone?: string | null
          state?: string | null
          updated_at?: string
        }
        Relationships: []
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
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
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
      dispatch_handoff: { Args: { target_handoff: string }; Returns: undefined }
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
