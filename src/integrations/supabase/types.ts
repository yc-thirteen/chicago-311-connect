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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_calls: {
        Row: {
          cache_creation_input_tokens: number | null
          cache_read_input_tokens: number | null
          created_at: string
          fn: string
          id: string
          input_tokens: number | null
          model: string | null
          ms: number | null
          ok: boolean | null
          output_tokens: number | null
          report_id: string | null
        }
        Insert: {
          cache_creation_input_tokens?: number | null
          cache_read_input_tokens?: number | null
          created_at?: string
          fn: string
          id?: string
          input_tokens?: number | null
          model?: string | null
          ms?: number | null
          ok?: boolean | null
          output_tokens?: number | null
          report_id?: string | null
        }
        Update: {
          cache_creation_input_tokens?: number | null
          cache_read_input_tokens?: number | null
          created_at?: string
          fn?: string
          id?: string
          input_tokens?: number | null
          model?: string | null
          ms?: number | null
          ok?: boolean | null
          output_tokens?: number | null
          report_id?: string | null
        }
        Relationships: []
      }
      assumptions: {
        Row: {
          key: string
          label: string | null
          source: string | null
          unit: string | null
          value: number | null
        }
        Insert: {
          key: string
          label?: string | null
          source?: string | null
          unit?: string | null
          value?: number | null
        }
        Update: {
          key?: string
          label?: string | null
          source?: string | null
          unit?: string | null
          value?: number | null
        }
        Relationships: []
      }
      blocks: {
        Row: {
          id: string
          max_lat: number | null
          max_lng: number | null
          min_lat: number | null
          min_lng: number | null
          name: string | null
          residents: number | null
          ward: number | null
        }
        Insert: {
          id: string
          max_lat?: number | null
          max_lng?: number | null
          min_lat?: number | null
          min_lng?: number | null
          name?: string | null
          residents?: number | null
          ward?: number | null
        }
        Update: {
          id?: string
          max_lat?: number | null
          max_lng?: number | null
          min_lat?: number | null
          min_lng?: number | null
          name?: string | null
          residents?: number | null
          ward?: number | null
        }
        Relationships: []
      }
      cities: {
        Row: {
          center_lat: number | null
          center_lng: number | null
          id: string
          name: string
          open_data_url: string | null
          status: string
          ward_label: string | null
        }
        Insert: {
          center_lat?: number | null
          center_lng?: number | null
          id: string
          name: string
          open_data_url?: string | null
          status: string
          ward_label?: string | null
        }
        Update: {
          center_lat?: number | null
          center_lng?: number | null
          id?: string
          name?: string
          open_data_url?: string | null
          status?: string
          ward_label?: string | null
        }
        Relationships: []
      }
      city_reports: {
        Row: {
          city_id: string
          created_at: string
          is_demo: boolean
          model: string | null
          overview: string
          recommendations: Json
          stats_hash: string
          year: number
        }
        Insert: {
          city_id?: string
          created_at?: string
          is_demo?: boolean
          model?: string | null
          overview: string
          recommendations: Json
          stats_hash: string
          year: number
        }
        Update: {
          city_id?: string
          created_at?: string
          is_demo?: boolean
          model?: string | null
          overview?: string
          recommendations?: Json
          stats_hash?: string
          year?: number
        }
        Relationships: []
      }
      comments: {
        Row: {
          ai_label: string | null
          author_display: string
          body: string
          created_at: string
          demo_key: string | null
          flagged: boolean
          id: string
          is_demo: boolean
          is_official: boolean
          kind: string
          notify_all: boolean
          photo_urls: string[]
          report_id: string
          verdict: string | null
        }
        Insert: {
          ai_label?: string | null
          author_display: string
          body?: string
          created_at?: string
          demo_key?: string | null
          flagged?: boolean
          id?: string
          is_demo?: boolean
          is_official?: boolean
          kind: string
          notify_all?: boolean
          photo_urls?: string[]
          report_id: string
          verdict?: string | null
        }
        Update: {
          ai_label?: string | null
          author_display?: string
          body?: string
          created_at?: string
          demo_key?: string | null
          flagged?: boolean
          id?: string
          is_demo?: boolean
          is_official?: boolean
          kind?: string
          notify_all?: boolean
          photo_urls?: string[]
          report_id?: string
          verdict?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "report_priority"
            referencedColumns: ["report_id"]
          },
          {
            foreignKeyName: "comments_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      petition_signatures: {
        Row: {
          created_at: string | null
          device_id: string
          display_name: string | null
          petition_id: string
        }
        Insert: {
          created_at?: string | null
          device_id: string
          display_name?: string | null
          petition_id: string
        }
        Update: {
          created_at?: string | null
          device_id?: string
          display_name?: string | null
          petition_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "petition_signatures_petition_id_fkey"
            columns: ["petition_id"]
            isOneToOne: false
            referencedRelation: "petitions"
            referencedColumns: ["id"]
          },
        ]
      }
      petitions: {
        Row: {
          id: string
          report_id: string | null
          sent_at: string | null
          threshold: number | null
        }
        Insert: {
          id?: string
          report_id?: string | null
          sent_at?: string | null
          threshold?: number | null
        }
        Update: {
          id?: string
          report_id?: string | null
          sent_at?: string | null
          threshold?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "petitions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "report_priority"
            referencedColumns: ["report_id"]
          },
          {
            foreignKeyName: "petitions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      places: {
        Row: {
          approx: boolean
          id: string
          kind: string
          label: string
          lat: number
          lng: number
          name: string
          source: string | null
        }
        Insert: {
          approx?: boolean
          id: string
          kind: string
          label: string
          lat: number
          lng: number
          name: string
          source?: string | null
        }
        Update: {
          approx?: boolean
          id?: string
          kind?: string
          label?: string
          lat?: number
          lng?: number
          name?: string
          source?: string | null
        }
        Relationships: []
      }
      priority_weights: {
        Row: {
          community: number
          danger: number
          disputed: number
          hazard: number
          overdue: number
          petition: number
          place: number
          reports: number
          safety: number
          severity: number
          trust: number
          updated_at: string
          waiting: number
          ward: number
        }
        Insert: {
          community?: number
          danger?: number
          disputed?: number
          hazard?: number
          overdue?: number
          petition?: number
          place?: number
          reports?: number
          safety?: number
          severity?: number
          trust?: number
          updated_at?: string
          waiting?: number
          ward: number
        }
        Update: {
          community?: number
          danger?: number
          disputed?: number
          hazard?: number
          overdue?: number
          petition?: number
          place?: number
          reports?: number
          safety?: number
          severity?: number
          trust?: number
          updated_at?: string
          waiting?: number
          ward?: number
        }
        Relationships: []
      }
      repair_history: {
        Row: {
          actual_cost: number
          actual_days: number
          area_id: string
          completed_on: string
          created_at: string
          crew: string
          id: string
          is_demo: boolean
          lat: number
          lng: number
          location: string
          origin: string
          predicted_cost: number
          predicted_days: number
          quantities: Json
          reported_on: string
          size: number
          size_unit: string
          started_on: string
          type: string
          verified_by_residents: boolean
          verified_on: string | null
        }
        Insert: {
          actual_cost: number
          actual_days: number
          area_id: string
          completed_on: string
          created_at?: string
          crew: string
          id: string
          is_demo?: boolean
          lat: number
          lng: number
          location: string
          origin?: string
          predicted_cost: number
          predicted_days: number
          quantities?: Json
          reported_on: string
          size: number
          size_unit: string
          started_on: string
          type: string
          verified_by_residents?: boolean
          verified_on?: string | null
        }
        Update: {
          actual_cost?: number
          actual_days?: number
          area_id?: string
          completed_on?: string
          created_at?: string
          crew?: string
          id?: string
          is_demo?: boolean
          lat?: number
          lng?: number
          location?: string
          origin?: string
          predicted_cost?: number
          predicted_days?: number
          quantities?: Json
          reported_on?: string
          size?: number
          size_unit?: string
          started_on?: string
          type?: string
          verified_by_residents?: boolean
          verified_on?: string | null
        }
        Relationships: []
      }
      report_events: {
        Row: {
          actor: string | null
          created_at: string | null
          id: string
          kind: string | null
          note: string | null
          photo_url: string | null
          report_id: string | null
        }
        Insert: {
          actor?: string | null
          created_at?: string | null
          id?: string
          kind?: string | null
          note?: string | null
          photo_url?: string | null
          report_id?: string | null
        }
        Update: {
          actor?: string | null
          created_at?: string | null
          id?: string
          kind?: string | null
          note?: string | null
          photo_url?: string | null
          report_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "report_events_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "report_priority"
            referencedColumns: ["report_id"]
          },
          {
            foreignKeyName: "report_events_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          address: string | null
          ai_confidence: number | null
          ai_json: Json | null
          block_id: string | null
          category: string
          city_id: string | null
          city_sr_number: string | null
          created_at: string | null
          crew_note: string | null
          demo_key: string | null
          department: string | null
          expires_at: string | null
          hazard_to: string | null
          id: string
          is_demo: boolean | null
          kind: string | null
          lat: number
          lng: number
          neighbors: number | null
          on_arterial: boolean
          parent_id: string | null
          photo_url: string | null
          plus_ones: number | null
          priority_brief: string | null
          priority_brief_hash: string | null
          safety_model: string | null
          safety_reason: string | null
          safety_score: number | null
          safety_scored_at: string | null
          segment: Json | null
          severity: number | null
          source: Database["public"]["Enums"]["report_source"]
          sr_type: string | null
          status: Database["public"]["Enums"]["report_status"]
          title: string | null
          until_label: string | null
          ward: number | null
        }
        Insert: {
          address?: string | null
          ai_confidence?: number | null
          ai_json?: Json | null
          block_id?: string | null
          category: string
          city_id?: string | null
          city_sr_number?: string | null
          created_at?: string | null
          crew_note?: string | null
          demo_key?: string | null
          department?: string | null
          expires_at?: string | null
          hazard_to?: string | null
          id?: string
          is_demo?: boolean | null
          kind?: string | null
          lat: number
          lng: number
          neighbors?: number | null
          on_arterial?: boolean
          parent_id?: string | null
          photo_url?: string | null
          plus_ones?: number | null
          priority_brief?: string | null
          priority_brief_hash?: string | null
          safety_model?: string | null
          safety_reason?: string | null
          safety_score?: number | null
          safety_scored_at?: string | null
          segment?: Json | null
          severity?: number | null
          source: Database["public"]["Enums"]["report_source"]
          sr_type?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          title?: string | null
          until_label?: string | null
          ward?: number | null
        }
        Update: {
          address?: string | null
          ai_confidence?: number | null
          ai_json?: Json | null
          block_id?: string | null
          category?: string
          city_id?: string | null
          city_sr_number?: string | null
          created_at?: string | null
          crew_note?: string | null
          demo_key?: string | null
          department?: string | null
          expires_at?: string | null
          hazard_to?: string | null
          id?: string
          is_demo?: boolean | null
          kind?: string | null
          lat?: number
          lng?: number
          neighbors?: number | null
          on_arterial?: boolean
          parent_id?: string | null
          photo_url?: string | null
          plus_ones?: number | null
          priority_brief?: string | null
          priority_brief_hash?: string | null
          safety_model?: string | null
          safety_reason?: string | null
          safety_score?: number | null
          safety_scored_at?: string | null
          segment?: Json | null
          severity?: number | null
          source?: Database["public"]["Enums"]["report_source"]
          sr_type?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          title?: string | null
          until_label?: string | null
          ward?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "report_priority"
            referencedColumns: ["report_id"]
          },
          {
            foreignKeyName: "reports_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      request_types: {
        Row: {
          category: string | null
          city_id: string
          department: string | null
          sr_type: string
        }
        Insert: {
          category?: string | null
          city_id: string
          department?: string | null
          sr_type: string
        }
        Update: {
          category?: string | null
          city_id?: string
          department?: string | null
          sr_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "request_types_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      type_close_times: {
        Row: {
          fetched: string | null
          median_days: number
          n: number | null
          source: string
          sr_type: string
        }
        Insert: {
          fetched?: string | null
          median_days: number
          n?: number | null
          source?: string
          sr_type: string
        }
        Update: {
          fetched?: string | null
          median_days?: number
          n?: number | null
          source?: string
          sr_type?: string
        }
        Relationships: []
      }
      unit_costs: {
        Row: {
          item: string
          source: string | null
          unit: string | null
          unit_cost: number | null
        }
        Insert: {
          item: string
          source?: string | null
          unit?: string | null
          unit_cost?: number | null
        }
        Update: {
          item?: string
          source?: string | null
          unit?: string | null
          unit_cost?: number | null
        }
        Relationships: []
      }
      verifications: {
        Row: {
          ai_checked_at: string | null
          ai_confidence: number | null
          ai_label: string | null
          ai_model: string | null
          ai_still_visible: boolean | null
          created_at: string | null
          device_id: string | null
          has_photo: boolean | null
          id: string
          is_demo: boolean
          lat: number | null
          lng: number | null
          photo_url: string | null
          report_id: string | null
          verdict: string | null
        }
        Insert: {
          ai_checked_at?: string | null
          ai_confidence?: number | null
          ai_label?: string | null
          ai_model?: string | null
          ai_still_visible?: boolean | null
          created_at?: string | null
          device_id?: string | null
          has_photo?: boolean | null
          id?: string
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          photo_url?: string | null
          report_id?: string | null
          verdict?: string | null
        }
        Update: {
          ai_checked_at?: string | null
          ai_confidence?: number | null
          ai_label?: string | null
          ai_model?: string | null
          ai_still_visible?: boolean | null
          created_at?: string | null
          device_id?: string | null
          has_photo?: boolean | null
          id?: string
          is_demo?: boolean
          lat?: number | null
          lng?: number | null
          photo_url?: string | null
          report_id?: string | null
          verdict?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "verifications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "report_priority"
            referencedColumns: ["report_id"]
          },
          {
            foreignKeyName: "verifications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      ward_budgets: {
        Row: {
          menu_total: number | null
          plan_status: string | null
          published_at: string | null
          ward: number
          year: number
        }
        Insert: {
          menu_total?: number | null
          plan_status?: string | null
          published_at?: string | null
          ward: number
          year: number
        }
        Update: {
          menu_total?: number | null
          plan_status?: string | null
          published_at?: string | null
          ward?: number
          year?: number
        }
        Relationships: []
      }
      weather_alerts: {
        Row: {
          expires_at: string
          headline: string
          id: string
          is_demo: boolean | null
          severity: string | null
          source: string | null
          starts_at: string | null
        }
        Insert: {
          expires_at: string
          headline: string
          id?: string
          is_demo?: boolean | null
          severity?: string | null
          source?: string | null
          starts_at?: string | null
        }
        Update: {
          expires_at?: string
          headline?: string
          id?: string
          is_demo?: boolean | null
          severity?: string | null
          source?: string | null
          starts_at?: string | null
        }
        Relationships: []
      }
      work_orders: {
        Row: {
          actual_total: number | null
          ai_alternative: Json | null
          ai_model: string | null
          ai_rationale: Json | null
          ai_reports_hash: string | null
          ai_treatment: string | null
          block_id: string | null
          completed_at: string | null
          crew: string | null
          days_on_site: number | null
          drafted_at: string | null
          estimate_high: number | null
          estimate_low: number | null
          estimate_total: number | null
          id: string
          is_demo: boolean | null
          line_items: Json | null
          published_at: string | null
          reports_hash: string | null
          scheduled_label: string | null
          scheduled_month: string | null
          sort_order: number | null
          status: string | null
          treatment: string | null
          updated_at: string | null
          variant: string | null
          ward: number | null
          work_window: string | null
        }
        Insert: {
          actual_total?: number | null
          ai_alternative?: Json | null
          ai_model?: string | null
          ai_rationale?: Json | null
          ai_reports_hash?: string | null
          ai_treatment?: string | null
          block_id?: string | null
          completed_at?: string | null
          crew?: string | null
          days_on_site?: number | null
          drafted_at?: string | null
          estimate_high?: number | null
          estimate_low?: number | null
          estimate_total?: number | null
          id?: string
          is_demo?: boolean | null
          line_items?: Json | null
          published_at?: string | null
          reports_hash?: string | null
          scheduled_label?: string | null
          scheduled_month?: string | null
          sort_order?: number | null
          status?: string | null
          treatment?: string | null
          updated_at?: string | null
          variant?: string | null
          ward?: number | null
          work_window?: string | null
        }
        Update: {
          actual_total?: number | null
          ai_alternative?: Json | null
          ai_model?: string | null
          ai_rationale?: Json | null
          ai_reports_hash?: string | null
          ai_treatment?: string | null
          block_id?: string | null
          completed_at?: string | null
          crew?: string | null
          days_on_site?: number | null
          drafted_at?: string | null
          estimate_high?: number | null
          estimate_low?: number | null
          estimate_total?: number | null
          id?: string
          is_demo?: boolean | null
          line_items?: Json | null
          published_at?: string | null
          reports_hash?: string | null
          scheduled_label?: string | null
          scheduled_month?: string | null
          sort_order?: number | null
          status?: string | null
          treatment?: string | null
          updated_at?: string | null
          variant?: string | null
          ward?: number | null
          work_window?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "blocks"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      ai_call_stats: {
        Row: {
          fn: string | null
          ms: number | null
          ok: boolean | null
          report_id: string | null
        }
        Insert: {
          fn?: string | null
          ms?: number | null
          ok?: boolean | null
          report_id?: string | null
        }
        Update: {
          fn?: string | null
          ms?: number | null
          ok?: boolean | null
          report_id?: string | null
        }
        Relationships: []
      }
      ai_calls_per_report: {
        Row: {
          brief_calls: number | null
          cache_read_input_tokens: number | null
          calls: number | null
          failed_calls: number | null
          input_tokens: number | null
          intake_calls: number | null
          output_tokens: number | null
          report_id: string | null
        }
        Relationships: []
      }
      ai_calls_today: {
        Row: {
          brief_calls: number | null
          calls: number | null
          draft_calls: number | null
          failed_calls: number | null
          intake_calls: number | null
          safety_calls: number | null
          verify_calls: number | null
        }
        Relationships: []
      }
      petition_counts: {
        Row: {
          petition_id: string | null
          signatures: number | null
        }
        Relationships: [
          {
            foreignKeyName: "petition_signatures_petition_id_fkey"
            columns: ["petition_id"]
            isOneToOne: false
            referencedRelation: "petitions"
            referencedColumns: ["id"]
          },
        ]
      }
      report_priority: {
        Row: {
          address: string | null
          alert_active: boolean | null
          category: string | null
          components: Json | null
          danger_source: string | null
          days_open: number | null
          demo_key: string | null
          hazard_to: string | null
          lat: number | null
          lng: number | null
          max_points: Json | null
          near_place: string | null
          neighbors: number | null
          points: Json | null
          priority_brief: string | null
          priority_brief_hash: string | null
          reasons: Json | null
          report_id: string | null
          safety_detail: string | null
          safety_score: number | null
          score: number | null
          severity: number | null
          signatures: number | null
          sr_type: string | null
          status: Database["public"]["Enums"]["report_status"] | null
          still_broken: number | null
          title: string | null
          typical_days: number | null
          urgent: boolean | null
          urgent_rules: Json | null
          ward: number | null
        }
        Relationships: []
      }
      verification_ai_summary: {
        Row: {
          checked_count: number | null
          demo_key: string | null
          latest_label: string | null
          not_visible_count: number | null
          report_id: string | null
          still_visible_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "verifications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "report_priority"
            referencedColumns: ["report_id"]
          },
          {
            foreignKeyName: "verifications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_counts: {
        Row: {
          devices: number | null
          photo_devices: number | null
          report_id: string | null
          verdict: string | null
        }
        Relationships: [
          {
            foreignKeyName: "verifications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "report_priority"
            referencedColumns: ["report_id"]
          },
          {
            foreignKeyName: "verifications_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      ward_plan_totals: {
        Row: {
          items: number | null
          menu_total: number | null
          planned: number | null
          published_items: number | null
          remaining: number | null
          ward: number | null
          year: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      fix311_comment_photos_ok: { Args: { photos: string[] }; Returns: boolean }
      fix311_distance_m: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      fix311_n: { Args: { x: number }; Returns: string }
      flag_comment: { Args: { comment_id: string }; Returns: undefined }
      nearby_open_reports: {
        Args: {
          p_category: string
          p_lat: number
          p_lng: number
          p_radius_m: number
        }
        Returns: {
          address: string | null
          ai_confidence: number | null
          ai_json: Json | null
          block_id: string | null
          category: string
          city_id: string | null
          city_sr_number: string | null
          created_at: string | null
          crew_note: string | null
          demo_key: string | null
          department: string | null
          expires_at: string | null
          hazard_to: string | null
          id: string
          is_demo: boolean | null
          kind: string | null
          lat: number
          lng: number
          neighbors: number | null
          on_arterial: boolean
          parent_id: string | null
          photo_url: string | null
          plus_ones: number | null
          priority_brief: string | null
          priority_brief_hash: string | null
          safety_model: string | null
          safety_reason: string | null
          safety_score: number | null
          safety_scored_at: string | null
          segment: Json | null
          severity: number | null
          source: Database["public"]["Enums"]["report_source"]
          sr_type: string | null
          status: Database["public"]["Enums"]["report_status"]
          title: string | null
          until_label: string | null
          ward: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "reports"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      report_source: "photo" | "voice" | "shortcut" | "demo" | "imported_311"
      report_status:
        | "reported"
        | "crew_assigned"
        | "city_complete"
        | "verified_fixed"
        | "disputed"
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
      report_source: ["photo", "voice", "shortcut", "demo", "imported_311"],
      report_status: [
        "reported",
        "crew_assigned",
        "city_complete",
        "verified_fixed",
        "disputed",
      ],
    },
  },
} as const
