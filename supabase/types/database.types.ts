export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  mde_private: {
    Tables: {
      actor_token_keys: {
        Row: {
          created_at: string;
          id: string;
          secret: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          secret: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          secret?: string;
        };
        Relationships: [];
      };
      profile_issuers: {
        Row: {
          issuer: string;
          runtime_login: unknown;
        };
        ComputedFields: never;
        Insert: {
          issuer: string;
          runtime_login: unknown;
        };
        Update: {
          issuer?: string;
          runtime_login?: unknown;
        };
        Relationships: [];
      };
      profile_provision_audit: {
        Row: {
          id: string;
          occurred_at: string;
          profile_id: string;
          runtime_login: unknown;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          occurred_at?: string;
          profile_id: string;
          runtime_login?: unknown;
        };
        Update: {
          id?: string;
          occurred_at?: string;
          profile_id?: string;
          runtime_login?: unknown;
        };
        Relationships: [];
      };
      user_role_events: {
        Row: {
          action: string;
          actor_id: string | null;
          id: number;
          maintenance: boolean;
          new_state: NonNullable<Json>;
          occurred_at: string;
          previous_state: Json | null;
          runtime_login: unknown;
          user_role_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          id?: never;
          maintenance?: boolean;
          new_state: NonNullable<Json>;
          occurred_at?: string;
          previous_state?: Json | null;
          runtime_login?: unknown;
          user_role_id: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          id?: never;
          maintenance?: boolean;
          new_state?: NonNullable<Json>;
          occurred_at?: string;
          previous_state?: Json | null;
          runtime_login?: unknown;
          user_role_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      business_actor_id: { Args: Record<PropertyKey, never>; Returns: string };
      ensure_profile: {
        Args: {
          p_email: string;
          p_issuer: string;
          p_name: string;
          p_subject: string;
        };
        Returns: string;
      };
      get_rental_details: {
        Args: { p_id: string };
        Returns: {
          amenities: string[];
          bathrooms: number;
          bedrooms: number;
          city: string;
          currency: string;
          description: string;
          furnished: boolean;
          id: string;
          image_paths: string[];
          latitude: number;
          longitude: number;
          neighborhood: string;
          pet_friendly: boolean;
          price_monthly: number;
          size_sqm: number;
          source_url: string;
          title: string;
          updated_at: string;
        }[];
      };
      list_my_viewings: {
        Args: {
          p_actor_token: string;
          p_before_at?: string;
          p_before_id?: string;
          p_limit?: number;
        };
        Returns: {
          apartment_id: string;
          lead_status: string;
          requested_at: string;
          scheduled_at: string;
          showing_status: string;
          viewing_id: string;
        }[];
      };
      request_viewing: {
        Args: {
          p_actor_token: string;
          p_apartment_id: string;
          p_key: string;
          p_renter_notes: string;
          p_scheduled_at: string;
        };
        Returns: Json;
      };
      resolve_listing_broker: {
        Args: { p_apartment_id: string };
        Returns: {
          agent_id: string;
          landlord_id: string;
        }[];
      };
      resolve_profile_actor: { Args: { p_actor_id: string }; Returns: string };
      search_rentals: {
        Args: {
          p_currency?: string;
          p_furnished?: boolean;
          p_limit?: number;
          p_max_monthly?: number;
          p_min_bedrooms?: number;
          p_neighborhood_slug?: string;
        };
        Returns: {
          amenities: string[];
          bathrooms: number;
          bedrooms: number;
          city: string;
          currency: string;
          description: string;
          furnished: boolean;
          id: string;
          image_paths: string[];
          latitude: number;
          longitude: number;
          neighborhood: string;
          pet_friendly: boolean;
          price_monthly: number;
          size_sqm: number;
          source_url: string;
          title: string;
          updated_at: string;
        }[];
      };
      verify_actor_token: { Args: { p_token: string }; Returns: string };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      apartments: {
        Row: {
          amenities: string[] | null;
          bathrooms: number | null;
          bedrooms: number | null;
          created_at: string;
          created_by: string | null;
          currency: string | null;
          description: string | null;
          furnished: boolean | null;
          id: string;
          landlord_id: string;
          latitude: number | null;
          longitude: number | null;
          neighborhood_id: string;
          pet_friendly: boolean | null;
          price_monthly: number | null;
          size_sqm: number | null;
          source_key: string | null;
          source_listing_id: string | null;
          source_url: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amenities?: string[] | null;
          bathrooms?: number | null;
          bedrooms?: number | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          description?: string | null;
          furnished?: boolean | null;
          id?: string;
          landlord_id: string;
          latitude?: number | null;
          longitude?: number | null;
          neighborhood_id: string;
          pet_friendly?: boolean | null;
          price_monthly?: number | null;
          size_sqm?: number | null;
          source_key?: string | null;
          source_listing_id?: string | null;
          source_url?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          amenities?: string[] | null;
          bathrooms?: number | null;
          bedrooms?: number | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          description?: string | null;
          furnished?: boolean | null;
          id?: string;
          landlord_id?: string;
          latitude?: number | null;
          longitude?: number | null;
          neighborhood_id?: string;
          pet_friendly?: boolean | null;
          price_monthly?: number | null;
          size_sqm?: number | null;
          source_key?: string | null;
          source_listing_id?: string | null;
          source_url?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "apartments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apartments_landlord_id_fkey";
            columns: ["landlord_id"];
            isOneToOne: false;
            referencedRelation: "landlord_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apartments_neighborhood_id_fkey";
            columns: ["neighborhood_id"];
            isOneToOne: false;
            referencedRelation: "neighborhoods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "apartments_source_key_fkey";
            columns: ["source_key"];
            isOneToOne: false;
            referencedRelation: "rental_listing_sources";
            referencedColumns: ["source_key"];
          },
        ];
      };
      idempotency_keys: {
        Row: {
          actor_id: string;
          completed_at: string | null;
          created_at: string;
          key: string;
          operation: string;
          request_hash: string;
          response: Json | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          completed_at?: string | null;
          created_at?: string;
          key: string;
          operation: string;
          request_hash: string;
          response?: Json | null;
        };
        Update: {
          actor_id?: string;
          completed_at?: string | null;
          created_at?: string;
          key?: string;
          operation?: string;
          request_hash?: string;
          response?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "idempotency_keys_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      landlord_profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          kind: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id?: string;
          kind: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          kind?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "landlord_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      leads: {
        Row: {
          apartment_id: string;
          assigned_agent_id: string;
          assigned_member_profile_id: string | null;
          assigned_partner_id: string | null;
          created_at: string;
          id: string;
          idempotency_key: string;
          landlord_id: string;
          partner_id: string | null;
          request_operation: string;
          source: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          apartment_id: string;
          assigned_agent_id: string;
          assigned_member_profile_id?: string | null;
          assigned_partner_id?: string | null;
          created_at?: string;
          id?: string;
          idempotency_key: string;
          landlord_id: string;
          partner_id?: string | null;
          request_operation?: string;
          source?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          apartment_id?: string;
          assigned_agent_id?: string;
          assigned_member_profile_id?: string | null;
          assigned_partner_id?: string | null;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          landlord_id?: string;
          partner_id?: string | null;
          request_operation?: string;
          source?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leads_apartment_id_landlord_id_fkey";
            columns: ["apartment_id", "landlord_id"];
            isOneToOne: false;
            referencedRelation: "apartments";
            referencedColumns: ["id", "landlord_id"];
          },
          {
            foreignKeyName: "leads_assigned_member_fkey";
            columns: ["assigned_partner_id", "assigned_member_profile_id"];
            isOneToOne: false;
            referencedRelation: "partner_members";
            referencedColumns: ["partner_id", "profile_id"];
          },
          {
            foreignKeyName: "leads_assigned_partner_landlord_fkey";
            columns: ["assigned_partner_id", "landlord_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id", "landlord_profile_id"];
          },
          {
            foreignKeyName: "leads_landlord_id_assigned_agent_id_fkey";
            columns: ["landlord_id", "assigned_agent_id"];
            isOneToOne: false;
            referencedRelation: "landlord_profiles";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "leads_partner_id_landlord_id_fkey";
            columns: ["partner_id", "landlord_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id", "landlord_profile_id"];
          },
          {
            foreignKeyName: "leads_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_user_id_request_operation_idempotency_key_fkey";
            columns: ["user_id", "request_operation", "idempotency_key"];
            isOneToOne: true;
            referencedRelation: "idempotency_keys";
            referencedColumns: ["actor_id", "operation", "key"];
          },
        ];
      };
      neighborhoods: {
        Row: {
          city: string;
          created_at: string;
          id: string;
          metadata: NonNullable<Json>;
          name: string;
          nomad_score: number | null;
          safety_score: number | null;
          slug: string;
          updated_at: string;
          walkability_score: number | null;
        };
        ComputedFields: never;
        Insert: {
          city?: string;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          name: string;
          nomad_score?: number | null;
          safety_score?: number | null;
          slug: string;
          updated_at?: string;
          walkability_score?: number | null;
        };
        Update: {
          city?: string;
          created_at?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          name?: string;
          nomad_score?: number | null;
          safety_score?: number | null;
          slug?: string;
          updated_at?: string;
          walkability_score?: number | null;
        };
        Relationships: [];
      };
      partner_members: {
        Row: {
          created_at: string;
          partner_id: string;
          profile_id: string;
          revoked_at: string | null;
          role: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          partner_id: string;
          profile_id: string;
          revoked_at?: string | null;
          role: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          partner_id?: string;
          profile_id?: string;
          revoked_at?: string | null;
          role?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "partner_members_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_members_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      partners: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          landlord_profile_id: string | null;
          profile_id: string;
          type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id?: string;
          landlord_profile_id?: string | null;
          profile_id: string;
          type: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          landlord_profile_id?: string | null;
          profile_id?: string;
          type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "partners_landlord_profile_id_profile_id_fkey";
            columns: ["landlord_profile_id", "profile_id"];
            isOneToOne: false;
            referencedRelation: "landlord_profiles";
            referencedColumns: ["id", "user_id"];
          },
          {
            foreignKeyName: "partners_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string;
          full_name: string | null;
          id: string;
          identity_issuer: string;
          identity_subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          full_name?: string | null;
          id?: string;
          identity_issuer: string;
          identity_subject: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string | null;
          id?: string;
          identity_issuer?: string;
          identity_subject?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rental_listing_images: {
        Row: {
          created_at: string;
          id: string;
          listing_id: string;
          sort_order: number;
          source_url: string | null;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          listing_id: string;
          sort_order?: number;
          source_url?: string | null;
          storage_path: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          listing_id?: string;
          sort_order?: number;
          source_url?: string | null;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rental_listing_images_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "apartments";
            referencedColumns: ["id"];
          },
        ];
      };
      rental_listing_sources: {
        Row: {
          base_url: string | null;
          created_at: string;
          id: string;
          source_key: string;
        };
        ComputedFields: never;
        Insert: {
          base_url?: string | null;
          created_at?: string;
          id?: string;
          source_key: string;
        };
        Update: {
          base_url?: string | null;
          created_at?: string;
          id?: string;
          source_key?: string;
        };
        Relationships: [];
      };
      showings: {
        Row: {
          apartment_id: string;
          created_at: string;
          host_notes: string | null;
          id: string;
          lead_id: string;
          renter_notes: string | null;
          scheduled_at: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          apartment_id: string;
          created_at?: string;
          host_notes?: string | null;
          id?: string;
          lead_id: string;
          renter_notes?: string | null;
          scheduled_at: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          apartment_id?: string;
          created_at?: string;
          host_notes?: string | null;
          id?: string;
          lead_id?: string;
          renter_notes?: string | null;
          scheduled_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "showings_lead_id_apartment_id_fkey";
            columns: ["lead_id", "apartment_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id", "apartment_id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          expires_at: string | null;
          granted_at: string;
          granted_by: string | null;
          id: string;
          revoked_at: string | null;
          role: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          granted_at?: string;
          granted_by?: string | null;
          id?: string;
          revoked_at?: string | null;
          role: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          granted_at?: string;
          granted_by?: string | null;
          id?: string;
          revoked_at?: string | null;
          role?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  mde_private: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
