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
      account_devices: {
        Row: {
          created_at: string
          device_id: string
          device_name: string
          revoked_at: string | null
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          device_name: string
          revoked_at?: string | null
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          device_name?: string
          revoked_at?: string | null
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit: {
        Row: {
          action: string
          actor_id: string | null
          changed_fields: NonNullable<Json>
          created_at: string
          entity: string
          id: string
          record_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          changed_fields?: NonNullable<Json>
          created_at?: string
          entity: string
          id?: string
          record_key: string
          updated_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          changed_fields?: NonNullable<Json>
          created_at?: string
          entity?: string
          id?: string
          record_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_usage_daily: {
        Row: {
          day: string
          first_seen: string
          last_seen: string
          platform: string
          seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          first_seen?: string
          last_seen?: string
          platform: string
          seconds?: number
          user_id: string
        }
        Update: {
          day?: string
          first_seen?: string
          last_seen?: string
          platform?: string
          seconds?: number
          user_id?: string
        }
        Relationships: []
      }
      attempts: {
        Row: {
          archived: boolean
          chosen: string
          correct: boolean
          created_at: string
          id: number
          question_id: number
          seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          chosen: string
          correct: boolean
          created_at?: string
          id?: number
          question_id: number
          seconds?: number
          user_id: string
        }
        Update: {
          archived?: boolean
          chosen?: string
          correct?: boolean
          created_at?: string
          id?: number
          question_id?: number
          seconds?: number
          user_id?: string
        }
        Relationships: []
      }
      blitz_results: {
        Row: {
          created_at: string
          day: string
          score: number
          seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          score: number
          seconds?: number
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          score?: number
          seconds?: number
          user_id?: string
        }
        Relationships: []
      }
      bookmarks: {
        Row: {
          created_at: string
          question_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          question_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          question_id?: number
          user_id?: string
        }
        Relationships: []
      }
      buddies: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          requester_id?: string
          status: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      chunks: {
        Row: {
          chunk_index: number
          content: string
          id: string
          images: NonNullable<Json>
          page_end: number
          page_start: number
          source_file: string
          subject: string
          topic: string
          word_count: number
        }
        ComputedFields: never
        Insert: {
          chunk_index?: number
          content: string
          id: string
          images?: NonNullable<Json>
          page_end: number
          page_start: number
          source_file: string
          subject: string
          topic: string
          word_count?: number
        }
        Update: {
          chunk_index?: number
          content?: string
          id?: string
          images?: NonNullable<Json>
          page_end?: number
          page_start?: number
          source_file?: string
          subject?: string
          topic?: string
          word_count?: number
        }
        Relationships: []
      }
      colleges: {
        Row: {
          created_at: string
          id: string
          name: string
          normalized_name: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          normalized_name?: never
          state: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          normalized_name?: never
          state?: string
        }
        Relationships: []
      }
      decks: {
        Row: {
          depth: number
          is_free: boolean
          path: string
          question_count: number
          sort_key: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          depth: number
          is_free?: boolean
          path: string
          question_count?: number
          sort_key?: string
          subject: string
        }
        Update: {
          depth?: number
          is_free?: boolean
          path?: string
          question_count?: number
          sort_key?: string
          subject?: string
        }
        Relationships: []
      }
      discount_coupons: {
        Row: {
          code: string
          created_at: string
          discount_amount_paise: number
          discount_type: string
          enabled: boolean
          percent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          discount_amount_paise?: number
          discount_type?: string
          enabled?: boolean
          percent: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          discount_amount_paise?: number
          discount_type?: string
          enabled?: boolean
          percent?: number
          updated_at?: string
        }
        Relationships: []
      }
      doubt_cache: {
        Row: {
          answer: string
          created_at: string | null
          expires_at: string | null
          hit_count: number | null
          id: string
          normalized_query: string
          query_hash: string
          sources: NonNullable<Json>
          subject_filter: string | null
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string | null
          expires_at?: string | null
          hit_count?: number | null
          id?: string
          normalized_query: string
          query_hash: string
          sources?: NonNullable<Json>
          subject_filter?: string | null
        }
        Update: {
          answer?: string
          created_at?: string | null
          expires_at?: string | null
          hit_count?: number | null
          id?: string
          normalized_query?: string
          query_hash?: string
          sources?: NonNullable<Json>
          subject_filter?: string | null
        }
        Relationships: []
      }
      feature_settings: {
        Row: {
          created_at: string
          enabled: boolean
          key: string
          label: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          key: string
          label: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          enabled?: boolean
          key?: string
          label?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          notification_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          link: string | null
          message: string
          recipient_id: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          message: string
          recipient_id?: string | null
          title: string
          type?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          link?: string | null
          message?: string
          recipient_id?: string | null
          title?: string
          type?: string
        }
        Relationships: []
      }
      payment_requests: {
        Row: {
          approved_by: string | null
          cashfree_environment: string | null
          cashfree_order_id: string | null
          coupon_code: string | null
          created_at: string
          discount_amount_paise: number
          discount_percent: number
          id: string
          months: number
          payment_reference: string
          plan_id: string
          razorpay_order_id: string | null
          status: string
          total_paise: number
          updated_at: string
          user_id: string
          verified_paid_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          cashfree_environment?: string | null
          cashfree_order_id?: string | null
          coupon_code?: string | null
          created_at?: string
          discount_amount_paise?: number
          discount_percent?: number
          id?: string
          months: number
          payment_reference: string
          plan_id: string
          razorpay_order_id?: string | null
          status?: string
          total_paise: number
          updated_at?: string
          user_id: string
          verified_paid_at?: string | null
        }
        Update: {
          approved_by?: string | null
          cashfree_environment?: string | null
          cashfree_order_id?: string | null
          coupon_code?: string | null
          created_at?: string
          discount_amount_paise?: number
          discount_percent?: number
          id?: string
          months?: number
          payment_reference?: string
          plan_id?: string
          razorpay_order_id?: string | null
          status?: string
          total_paise?: number
          updated_at?: string
          user_id?: string
          verified_paid_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_requests_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_subjects: {
        Row: {
          plan_id: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          plan_id: string
          subject: string
        }
        Update: {
          plan_id?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_subjects_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          admission_year: number | null
          avatar_url: string | null
          city: string | null
          college: string | null
          college_state: string | null
          created_at: string
          daily_focus_goal_minutes: number
          dob: string | null
          dream_specialisation: string | null
          full_name: string | null
          handle: string | null
          id: string
          last_celebrated_streak: number
          onboarding_completed_at: string | null
          phone: string | null
          streak_goal: number
          streak_target_days: number
          study_hours_visibility: string
          study_year: string | null
          target_exam: string | null
          todays_mood: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admission_year?: number | null
          avatar_url?: string | null
          city?: string | null
          college?: string | null
          college_state?: string | null
          created_at?: string
          daily_focus_goal_minutes?: number
          dob?: string | null
          dream_specialisation?: string | null
          full_name?: string | null
          handle?: string | null
          id: string
          last_celebrated_streak?: number
          onboarding_completed_at?: string | null
          phone?: string | null
          streak_goal?: number
          streak_target_days?: number
          study_hours_visibility?: string
          study_year?: string | null
          target_exam?: string | null
          todays_mood?: string | null
          updated_at?: string
        }
        Update: {
          admission_year?: number | null
          avatar_url?: string | null
          city?: string | null
          college?: string | null
          college_state?: string | null
          created_at?: string
          daily_focus_goal_minutes?: number
          dob?: string | null
          dream_specialisation?: string | null
          full_name?: string | null
          handle?: string | null
          id?: string
          last_celebrated_streak?: number
          onboarding_completed_at?: string | null
          phone?: string | null
          streak_goal?: number
          streak_target_days?: number
          study_hours_visibility?: string
          study_year?: string | null
          target_exam?: string | null
          todays_mood?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      purchase_journey: {
        Row: {
          created_at: string
          id: string
          months: number | null
          plan_id: string | null
          platform: string
          stage: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          months?: number | null
          plan_id?: string | null
          platform: string
          stage: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          months?: number | null
          plan_id?: string | null
          platform?: string
          stage?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_journey_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_log: {
        Row: {
          day: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          day: string
          sent_at?: string
        }
        Update: {
          day?: string
          sent_at?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          created_at: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      question_reports: {
        Row: {
          admin_notes: string | null
          created_at: string
          details: string | null
          id: string
          question_id: number
          reason: string
          status: string
          updated_at: string
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          details?: string | null
          id?: string
          question_id: number
          reason: string
          status?: string
          updated_at?: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          details?: string | null
          id?: string
          question_id?: number
          reason?: string
          status?: string
          updated_at?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "question_reports_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          answer: string | null
          deck_path: string
          explanation: string | null
          id: number
          is_free: boolean
          options: NonNullable<Json>
          sort_key: string
          stem: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          deck_path: string
          explanation?: string | null
          id: number
          is_free?: boolean
          options?: NonNullable<Json>
          sort_key?: string
          stem: string
          subject: string
        }
        Update: {
          answer?: string | null
          deck_path?: string
          explanation?: string | null
          id?: number
          is_free?: boolean
          options?: NonNullable<Json>
          sort_key?: string
          stem?: string
          subject?: string
        }
        Relationships: []
      }
      question_notes: {
        Row: {
          highlights: Json
          notes: Json
          question_id: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          highlights?: Json
          notes?: Json
          question_id: number
          updated_at?: string
          user_id: string
        }
        Update: {
          highlights?: Json
          notes?: Json
          question_id?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quiz_reviews: {
        Row: {
          answered: number
          choices: NonNullable<Json>
          completed_at: string
          created_at: string
          id: string
          question_ids: number[]
          quiz_key: string
          score: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered?: number
          choices?: NonNullable<Json>
          completed_at?: string
          created_at?: string
          id: string
          question_ids: number[]
          quiz_key: string
          score?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answered?: number
          choices?: NonNullable<Json>
          completed_at?: string
          created_at?: string
          id?: string
          question_ids?: number[]
          quiz_key?: string
          score?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sales_alert_log: {
        Row: {
          created_at: string
          key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
        }
        Update: {
          created_at?: string
          key?: string
        }
        Relationships: []
      }
      sales_experiments: {
        Row: {
          confidence: number
          created_at: string
          created_by: string | null
          ease: number
          ended_on: string | null
          hypothesis: string | null
          id: string
          impact: number
          metric: string
          result: string | null
          started_on: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number
          created_at?: string
          created_by?: string | null
          ease?: number
          ended_on?: string | null
          hypothesis?: string | null
          id?: string
          impact?: number
          metric: string
          result?: string | null
          started_on?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          confidence?: number
          created_at?: string
          created_by?: string | null
          ease?: number
          ended_on?: string | null
          hypothesis?: string | null
          id?: string
          impact?: number
          metric?: string
          result?: string | null
          started_on?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      sales_interactions: {
        Row: {
          actor_id: string | null
          channel: string
          created_at: string
          disposition: string | null
          duration_seconds: number | null
          feedback_tags: string[]
          id: string
          intent: number | null
          meta: NonNullable<Json>
          next_action: string | null
          next_action_at: string | null
          notes: string | null
          objections: string[]
          queue: string | null
          script_key: string | null
          script_version: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          channel: string
          created_at?: string
          disposition?: string | null
          duration_seconds?: number | null
          feedback_tags?: string[]
          id?: string
          intent?: number | null
          meta?: NonNullable<Json>
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          objections?: string[]
          queue?: string | null
          script_key?: string | null
          script_version?: number | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          channel?: string
          created_at?: string
          disposition?: string | null
          duration_seconds?: number | null
          feedback_tags?: string[]
          id?: string
          intent?: number | null
          meta?: NonNullable<Json>
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          objections?: string[]
          queue?: string | null
          script_key?: string | null
          script_version?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_interactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_leads: {
        Row: {
          board_bucket: string
          bucket_changed_at: string | null
          budget_note: string | null
          campaign: string | null
          competitor: string | null
          competitor_price_paise: number | null
          consent_at: string | null
          consent_call: boolean | null
          consent_source: string | null
          consent_whatsapp: boolean | null
          created_at: string
          decision_maker: string | null
          dnc_at: string | null
          do_not_contact: boolean
          exam_date: string | null
          exam_target: string | null
          extensions_used: number
          intent: number | null
          is_internal: boolean
          language: string | null
          lost_note: string | null
          lost_reason: string | null
          merged_into: string | null
          notes: string | null
          owner_id: string | null
          parked_until: string | null
          phone_invalid: boolean
          preferred_call_time: string | null
          price_tolerance_paise: number | null
          referral_code: string | null
          referral_reward_granted_at: string | null
          referred_by: string | null
          snooze_reason: string | null
          snoozed_until: string | null
          source: string | null
          tags: string[]
          updated_at: string
          updated_by: string | null
          user_id: string
          utm: Json | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          board_bucket?: string
          bucket_changed_at?: string | null
          budget_note?: string | null
          campaign?: string | null
          competitor?: string | null
          competitor_price_paise?: number | null
          consent_at?: string | null
          consent_call?: boolean | null
          consent_source?: string | null
          consent_whatsapp?: boolean | null
          created_at?: string
          decision_maker?: string | null
          dnc_at?: string | null
          do_not_contact?: boolean
          exam_date?: string | null
          exam_target?: string | null
          extensions_used?: number
          intent?: number | null
          is_internal?: boolean
          language?: string | null
          lost_note?: string | null
          lost_reason?: string | null
          merged_into?: string | null
          notes?: string | null
          owner_id?: string | null
          parked_until?: string | null
          phone_invalid?: boolean
          preferred_call_time?: string | null
          price_tolerance_paise?: number | null
          referral_code?: string | null
          referral_reward_granted_at?: string | null
          referred_by?: string | null
          snooze_reason?: string | null
          snoozed_until?: string | null
          source?: string | null
          tags?: string[]
          updated_at?: string
          updated_by?: string | null
          user_id: string
          utm?: Json | null
          whatsapp?: string | null
        }
        Update: {
          board_bucket?: string
          bucket_changed_at?: string | null
          budget_note?: string | null
          campaign?: string | null
          competitor?: string | null
          competitor_price_paise?: number | null
          consent_at?: string | null
          consent_call?: boolean | null
          consent_source?: string | null
          consent_whatsapp?: boolean | null
          created_at?: string
          decision_maker?: string | null
          dnc_at?: string | null
          do_not_contact?: boolean
          exam_date?: string | null
          exam_target?: string | null
          extensions_used?: number
          intent?: number | null
          is_internal?: boolean
          language?: string | null
          lost_note?: string | null
          lost_reason?: string | null
          merged_into?: string | null
          notes?: string | null
          owner_id?: string | null
          parked_until?: string | null
          phone_invalid?: boolean
          preferred_call_time?: string | null
          price_tolerance_paise?: number | null
          referral_code?: string | null
          referral_reward_granted_at?: string | null
          referred_by?: string | null
          snooze_reason?: string | null
          snoozed_until?: string | null
          source?: string | null
          tags?: string[]
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          utm?: Json | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_leads_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_leads_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_leads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_offers: {
        Row: {
          approved_by: string | null
          approved_reason: string | null
          audience: string
          audience_value: string | null
          code: string
          combinable: boolean
          created_at: string
          created_by: string | null
          discount_type: string
          discount_value: number
          enabled: boolean
          ends_at: string | null
          group_min: number | null
          id: string
          kind: string
          months: number[]
          name: string
          notes: string | null
          one_per_student: boolean
          plan_ids: string[]
          seat_limit: number | null
          starts_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          approved_reason?: string | null
          audience?: string
          audience_value?: string | null
          code: string
          combinable?: boolean
          created_at?: string
          created_by?: string | null
          discount_type: string
          discount_value: number
          enabled?: boolean
          ends_at?: string | null
          group_min?: number | null
          id?: string
          kind?: string
          months?: number[]
          name: string
          notes?: string | null
          one_per_student?: boolean
          plan_ids?: string[]
          seat_limit?: number | null
          starts_at?: string | null
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          approved_reason?: string | null
          audience?: string
          audience_value?: string | null
          code?: string
          combinable?: boolean
          created_at?: string
          created_by?: string | null
          discount_type?: string
          discount_value?: number
          enabled?: boolean
          ends_at?: string | null
          group_min?: number | null
          id?: string
          kind?: string
          months?: number[]
          name?: string
          notes?: string | null
          one_per_student?: boolean
          plan_ids?: string[]
          seat_limit?: number | null
          starts_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sales_payment_flags: {
        Row: {
          flagged_at: string
          flagged_by: string | null
          payment_id: string
          reason: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          flagged_at?: string
          flagged_by?: string | null
          payment_id: string
          reason?: string | null
          state: string
        }
        Update: {
          flagged_at?: string
          flagged_by?: string | null
          payment_id?: string
          reason?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_payment_flags_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payment_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_price_changes: {
        Row: {
          changed_at: string
          changed_by: string | null
          id: string
          months: number
          new_paise: number | null
          old_paise: number | null
          plan_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          months: number
          new_paise?: number | null
          old_paise?: number | null
          plan_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          id?: string
          months?: number
          new_paise?: number | null
          old_paise?: number | null
          plan_id?: string
        }
        Relationships: []
      }
      sales_price_survey: {
        Row: {
          bargain: number
          created_at: string
          expensive: number
          id: string
          parents_decide: boolean | null
          plan_id: string
          study_year: string | null
          too_cheap: number
          too_expensive: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bargain: number
          created_at?: string
          expensive: number
          id?: string
          parents_decide?: boolean | null
          plan_id: string
          study_year?: string | null
          too_cheap: number
          too_expensive: number
          user_id?: string | null
        }
        Update: {
          bargain?: number
          created_at?: string
          expensive?: number
          id?: string
          parents_decide?: boolean | null
          plan_id?: string
          study_year?: string | null
          too_cheap?: number
          too_expensive?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_price_survey_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_saved_queues: {
        Row: {
          created_at: string
          created_by: string | null
          filters: NonNullable<Json>
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          id?: string
          name?: string
        }
        Relationships: []
      }
      sales_scripts: {
        Row: {
          body: NonNullable<Json>
          channel: string | null
          created_at: string
          created_by: string | null
          id: string
          key: string
          kind: string
          situation: string | null
          status: string
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body: NonNullable<Json>
          channel?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          key: string
          kind: string
          situation?: string | null
          status?: string
          title: string
          version: number
        }
        Update: {
          body?: NonNullable<Json>
          channel?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          key?: string
          kind?: string
          situation?: string | null
          status?: string
          title?: string
          version?: number
        }
        Relationships: []
      }
      sales_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      sales_tasks: {
        Row: {
          campaign: string | null
          channel: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          due_at: string
          id: string
          kind: string
          notes: string | null
          owner_id: string | null
          priority: string | null
          purpose: string | null
          rule_key: string | null
          script_key: string | null
          source: string
          status: string
          template_key: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string | null
          channel?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          due_at: string
          id?: string
          kind: string
          notes?: string | null
          owner_id?: string | null
          priority?: string | null
          purpose?: string | null
          rule_key?: string | null
          script_key?: string | null
          source?: string
          status?: string
          template_key?: string | null
          title: string
          user_id: string
        }
        Update: {
          campaign?: string | null
          channel?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          due_at?: string
          id?: string
          kind?: string
          notes?: string | null
          owner_id?: string | null
          priority?: string | null
          purpose?: string | null
          rule_key?: string | null
          script_key?: string | null
          source?: string
          status?: string
          template_key?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_tasks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_team: {
        Row: {
          active: boolean
          created_at: string
          daily_call_target: number
          display_name: string | null
          role: string
          updated_at: string
          user_id: string
          working_hours: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          daily_call_target?: number
          display_name?: string | null
          role: string
          updated_at?: string
          user_id: string
          working_hours?: NonNullable<Json>
        }
        Update: {
          active?: boolean
          created_at?: string
          daily_call_target?: number
          display_name?: string | null
          role?: string
          updated_at?: string
          user_id?: string
          working_hours?: NonNullable<Json>
        }
        Relationships: []
      }
      study_cheers: {
        Row: {
          created_at: string
          id: string
          reaction: string
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reaction: string
          recipient_id: string
          sender_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reaction?: string
          recipient_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      study_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string | null
          document_id: string
          embedding: unknown
          id: string
          subject: string
          token_count: number | null
          topic: string
        }
        ComputedFields: never
        Insert: {
          chunk_index: number
          content: string
          created_at?: string | null
          document_id: string
          embedding?: unknown
          id?: string
          subject: string
          token_count?: number | null
          topic: string
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string | null
          document_id?: string
          embedding?: unknown
          id?: string
          subject?: string
          token_count?: number | null
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "study_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      study_documents: {
        Row: {
          created_at: string | null
          drive_file_id: string | null
          file_hash: string | null
          id: string
          subject: string
          title: string
          total_chunks: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          drive_file_id?: string | null
          file_hash?: string | null
          id?: string
          subject: string
          title: string
          total_chunks?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          drive_file_id?: string | null
          file_hash?: string | null
          id?: string
          subject?: string
          title?: string
          total_chunks?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      study_group_members: {
        Row: {
          group_id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "study_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      study_group_messages: {
        Row: {
          created_at: string
          group_id: string
          id: string
          message: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          message: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          message?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "study_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      study_groups: {
        Row: {
          created_at: string
          created_by: string
          daily_goal_minutes: number
          description: string | null
          id: string
          invite_code: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          daily_goal_minutes?: number
          description?: string | null
          id?: string
          invite_code: string
          name?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          daily_goal_minutes?: number
          description?: string | null
          id?: string
          invite_code?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      study_sessions: {
        Row: {
          created_at: string
          duration_seconds: number
          ended_at: string | null
          id: string
          intent_note: string | null
          is_deep_focus: boolean
          mode: string
          started_at: string
          status: string
          subject: string
          target_seconds: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number
          ended_at?: string | null
          id?: string
          intent_note?: string | null
          is_deep_focus?: boolean
          mode: string
          started_at?: string
          status: string
          subject: string
          target_seconds?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number
          ended_at?: string | null
          id?: string
          intent_note?: string | null
          is_deep_focus?: boolean
          mode?: string
          started_at?: string
          status?: string
          subject?: string
          target_seconds?: number | null
          user_id?: string
        }
        Relationships: []
      }
      study_todos: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          id: string
          task: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          task: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          task?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_together_invites: {
        Row: {
          created_at: string
          group_code: string
          group_id: string
          group_name: string
          id: string
          inviter_id: string
          recipient_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_code: string
          group_id: string
          group_name: string
          id?: string
          inviter_id: string
          recipient_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          group_code?: string
          group_id?: string
          group_name?: string
          id?: string
          inviter_id?: string
          recipient_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_together_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "study_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_together_invites_inviter_id_fkey"
            columns: ["inviter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_together_invites_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_visibility_allowlist: {
        Row: {
          allowed_user_id: string
          created_at: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          allowed_user_id: string
          created_at?: string
          owner_id: string
        }
        Update: {
          allowed_user_id?: string
          created_at?: string
          owner_id?: string
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          created_at: string
          description: string
          enabled: boolean
          id: string
          name: string
          original_price_three_year: number | null
          original_price_two_year: number | null
          original_price_year: number | null
          perks: string[]
          price_three_year: number | null
          price_two_year: number
          price_year: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          enabled?: boolean
          id: string
          name: string
          original_price_three_year?: number | null
          original_price_two_year?: number | null
          original_price_year?: number | null
          perks?: string[]
          price_three_year?: number | null
          price_two_year: number
          price_year: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          enabled?: boolean
          id?: string
          name?: string
          original_price_three_year?: number | null
          original_price_two_year?: number | null
          original_price_year?: number | null
          perks?: string[]
          price_three_year?: number | null
          price_two_year?: number
          price_year?: number
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          allocation_note: string
          amount_paid_paise: number | null
          approved_by: string | null
          created_at: string
          ends_at: string
          id: string
          is_trial: boolean
          payment_request_id: string | null
          plan_id: string
          revoked: boolean
          starts_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allocation_note?: string
          amount_paid_paise?: number | null
          approved_by?: string | null
          created_at?: string
          ends_at: string
          id?: string
          is_trial?: boolean
          payment_request_id?: string | null
          plan_id: string
          revoked?: boolean
          starts_at: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allocation_note?: string
          amount_paid_paise?: number | null
          approved_by?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          is_trial?: boolean
          payment_request_id?: string | null
          plan_id?: string
          revoked?: boolean
          starts_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_payment_request_id_fkey"
            columns: ["payment_request_id"]
            isOneToOne: true
            referencedRelation: "payment_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_activity: {
        Row: {
          created_at: string
          day: string
          last_seen_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          last_seen_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          last_seen_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_activity_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_requests: {
        Row: {
          created_at: string
          days: number
          id: string
          reviewed_by: string | null
          status: string
          subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days?: number
          id?: string
          reviewed_by?: string | null
          status?: string
          subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          days?: number
          id?: string
          reviewed_by?: string | null
          status?: string
          subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_requests_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trial_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      test_attempts: {
        Row: {
          answers: Json
          correct: number
          id: string
          score: number
          skipped: number
          started_at: string
          submitted_at: string | null
          test_id: string
          time_taken_seconds: number | null
          user_id: string
          wrong: number
        }
        ComputedFields: never
        Insert: {
          answers?: Json
          correct?: number
          id?: string
          score?: number
          skipped?: number
          started_at?: string
          submitted_at?: string | null
          test_id: string
          time_taken_seconds?: number | null
          user_id?: string
          wrong?: number
        }
        Update: {
          answers?: Json
          correct?: number
          id?: string
          score?: number
          skipped?: number
          started_at?: string
          submitted_at?: string | null
          test_id?: string
          time_taken_seconds?: number | null
          user_id?: string
          wrong?: number
        }
        Relationships: [
          {
            foreignKeyName: "test_attempts_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      test_items: {
        Row: {
          position: number
          question_id: string
          test_id: string
        }
        ComputedFields: never
        Insert: {
          position: number
          question_id: string
          test_id: string
        }
        Update: {
          position?: number
          question_id?: string
          test_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_items_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "test_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_items_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "tests"
            referencedColumns: ["id"]
          },
        ]
      }
      test_questions: {
        Row: {
          answer: string | null
          explanation: string | null
          explanation_images: string[]
          id: string
          options: Json
          question_images: string[]
          stem: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          explanation?: string | null
          explanation_images?: string[]
          id: string
          options?: Json
          question_images?: string[]
          stem: string
        }
        Update: {
          answer?: string | null
          explanation?: string | null
          explanation_images?: string[]
          id?: string
          options?: Json
          question_images?: string[]
          stem?: string
        }
        Relationships: []
      }
      tests: {
        Row: {
          created_at: string
          duration_minutes: number
          id: string
          is_free: boolean
          num_questions: number
          series: string
          session: string
          sort_order: number
          title: string
          total_marks: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes: number
          id: string
          is_free?: boolean
          num_questions: number
          series: string
          session: string
          sort_order?: number
          title: string
          total_marks: number
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          id?: string
          is_free?: boolean
          num_questions?: number
          series?: string
          session?: string
          sort_order?: number
          title?: string
          total_marks?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accessible_subjects: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      activate_razorpay_payment: {
        Args: { _paid: number; _request: string }
        Returns: string
      }
      admin_all_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          description: string
          enabled: boolean
          id: string
          name: string
          original_price_three_year: number | null
          original_price_two_year: number | null
          original_price_year: number | null
          perks: string[]
          price_three_year: number | null
          price_two_year: number
          price_year: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "subscription_plans"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_allocate_access: {
        Args: {
          _amount: number
          _months: number
          _note?: string
          _plan: string
          _request?: string
          _start: string
          _user: string
        }
        Returns: string
      }
      admin_allocate_trial: {
        Args: {
          _days: number
          _note?: string
          _plan: string
          _start: string
          _subscription?: string
          _user: string
        }
        Returns: string
      }
      admin_app_usage: {
        Args: { _from: string; _to: string }
        Returns: {
          days: number
          email: string
          first_seen: string
          full_name: string
          last_seen: string
          phone: string
          platform: string
          seconds: number
          user_id: string
        }[]
      }
      admin_bank_content: {
        Args: { _offset?: number; _search?: string; _subject: string }
        Returns: {
          answer: string | null
          deck_path: string
          explanation: string | null
          id: number
          is_free: boolean
          options: NonNullable<Json>
          sort_key: string
          stem: string
          subject: string
        }[]
        SetofOptions: {
          from: "*"
          to: "questions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_console_users: {
        Args: { _journeys?: boolean; _offset?: number; _search?: string }
        Returns: {
          college: string
          email: string
          full_name: string
          latest_stage: string
          months: number
          payment_status: string
          phone: string
          plan_id: string
          platform: string
          stage_at: string
          study_year: string
          user_id: string
        }[]
      }
      admin_get_question_reports: {
        Args: {
          _limit?: number
          _offset?: number
          _search?: string
          _status?: string
        }
        Returns: {
          admin_notes: string
          answer: string
          created_at: string
          deck_path: string
          details: string
          explanation: string
          options: Json
          question_id: number
          reason: string
          report_id: string
          status: string
          stem: string
          subject: string
          updated_at: string
          user_email: string
          user_id: string
        }[]
      }
      admin_question_check: { Args: { _q: Json }; Returns: undefined }
      admin_question_scan: {
        Args: { _after?: number; _limit?: number }
        Returns: {
          answer: string
          deck_path: string
          explanation: string
          id: number
          options: Json
          stem: string
          subject: string
        }[]
      }
      admin_recover_questions: {
        Args: { _first: Json; _id: number; _recovered: Json }
        Returns: number[]
      }
      admin_review_trial: {
        Args: { _approve?: boolean; _days?: number; _request: string }
        Returns: undefined
      }
      admin_save_plan: {
        Args: {
          _description: string
          _enabled: boolean
          _id: string
          _name: string
          _original_two_year: number
          _original_year: number
          _subjects: string[]
          _two_year: number
          _year: number
        }
        Returns: undefined
      }
      admin_save_plan_full: {
        Args: {
          _description: string
          _enabled: boolean
          _id: string
          _name: string
          _original_two_year: number
          _original_year: number
          _perks: string[]
          _subjects: string[]
          _two_year: number
          _year: number
        }
        Returns: undefined
      }
      admin_save_plan_three_year: {
        Args: {
          _description: string
          _enabled: boolean
          _id: string
          _name: string
          _original_three_year: number
          _original_two_year: number
          _original_year: number
          _perks: string[]
          _subjects: string[]
          _three_year: number
          _two_year: number
          _year: number
        }
        Returns: undefined
      }
      admin_save_question: {
        Args: {
          _answer: string
          _explanation: string
          _id: number
          _options: Json
          _stem: string
        }
        Returns: undefined
      }
      admin_save_question_text: {
        Args: {
          _explanation: string
          _id: number
          _options: Json
          _stem: string
        }
        Returns: undefined
      }
      admin_save_student: {
        Args: {
          _college: string
          _name: string
          _phone: string
          _user: string
          _year: string
        }
        Returns: undefined
      }
      admin_send_notification: {
        Args: {
          p_link?: string
          p_message: string
          p_recipient_id?: string
          p_title: string
          p_type?: string
        }
        Returns: string
      }
      admin_students: {
        Args: { _offset?: number; _search?: string }
        Returns: {
          college: string
          email: string
          full_name: string
          study_year: string
          user_id: string
        }[]
      }
      admin_trial_engagement: { Args: { _user: string }; Returns: Json }
      admin_update_access: {
        Args: {
          _amount: number
          _id: string
          _months: number
          _note: string
          _revoked: boolean
          _start: string
        }
        Returns: undefined
      }
      admin_update_question_report: {
        Args: { _admin_notes?: string; _report_id: string; _status: string }
        Returns: boolean
      }
      admin_user_detail: { Args: { _user: string }; Returns: Json }
      approve_subscription: {
        Args: {
          _months: number
          _plan: string
          _request?: string
          _start: string
          _user: string
        }
        Returns: string
      }
      can_view_study_hours: {
        Args: { _target: string; _viewer: string }
        Returns: boolean
      }
      complete_onboarding: {
        Args: {
          _admission_year: number
          _college: string
          _phone: string
          _state: string
          _study_year: string
        }
        Returns: undefined
      }
      delete_user_account: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      device_session_active: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      feature_enabled: { Args: { _key: string }; Returns: boolean }
      get_library_leaderboard: {
        Args: { _filter: string; _filter_val?: string; _period: string }
        Returns: {
          avatar_url: string
          buddy_status: string
          college: string
          dream_specialisation: string
          full_name: string
          handle: string
          rank: number
          study_year: string
          todays_mood: string
          total_seconds: number
          user_id: string
        }[]
      }
      can_open_test: { Args: { _test_id: string }; Returns: boolean }
      tests_unlocked_for_me: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_paid_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_subject_access: { Args: { _subject: string }; Returns: boolean }
      is_study_group_member: { Args: { p_group_id: string }; Returns: boolean }
      join_study_group: {
        Args: { _code: string }
        Returns: {
          created_at: string
          created_by: string
          daily_goal_minutes: number
          description: string | null
          id: string
          invite_code: string
          name: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "study_groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      match_study_chunks: {
        Args: {
          filter_subject?: string
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          content: string
          document_title: string
          id: string
          similarity: number
          subject: string
          topic: string
        }[]
      }
      offline_access_grant: { Args: Record<PropertyKey, never>; Returns: Json }
      public_feature_availability: {
        Args: Record<PropertyKey, never>
        Returns: {
          enabled: boolean
          key: string
          label: string
          updated_at: string
        }[]
      }
      qb_my_note_decks: {
        Args: Record<PropertyKey, never>
        Returns: {
          deck_path: string
          question_id: number
        }[]
      }
      qb_blitz_rank: {
        Args: { _day: string }
        Returns: {
          my_rank: number
          my_score: number
          my_seconds: number
          players: number
        }[]
      }
      qb_daily_counts: {
        Args: { _tz?: string }
        Returns: {
          correct: number
          day: string
          questions: number
          seconds: number
        }[]
      }
      qb_reset: { Args: { _subject?: string }; Returns: undefined }
      qb_subject_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempted: number
          correct: number
          subject: string
          total: number
        }[]
      }
      quote_plan: {
        Args: { _coupon?: string; _months: number; _plan: string }
        Returns: {
          discount_amount_paise: number
          discount_percent: number
          total_paise: number
        }[]
      }
      record_cashfree_payment: {
        Args: {
          _environment: string
          _order: string
          _paid: number
          _request: string
        }
        Returns: boolean
      }
      record_trial_visit: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_free_questions: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      register_account_device: {
        Args: { _device: string; _name: string; _replace?: string }
        Returns: Json
      }
      reject_payment: { Args: { _request: string }; Returns: undefined }
      release_account_device: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      remove_study_group_member: {
        Args: { p_group_id: string; p_user_id: string }
        Returns: boolean
      }
      request_trial: { Args: Record<PropertyKey, never>; Returns: string }
      reserve_cashfree_payment: {
        Args: {
          _coupon: string
          _discount: number
          _discount_amount_paise: number
          _environment: string
          _months: number
          _plan: string
          _total: number
          _user: string
        }
        Returns: {
          approved_by: string | null
          cashfree_environment: string | null
          cashfree_order_id: string | null
          coupon_code: string | null
          created_at: string
          discount_amount_paise: number
          discount_percent: number
          id: string
          months: number
          payment_reference: string
          plan_id: string
          razorpay_order_id: string | null
          status: string
          total_paise: number
          updated_at: string
          user_id: string
          verified_paid_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "payment_requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      revoke_subscription: { Args: { _id: string }; Returns: undefined }
      sales_alert: {
        Args: {
          _key: string
          _link: string
          _message: string
          _recipient?: string
          _title: string
        }
        Returns: undefined
      }
      sales_apply_price_card: { Args: { _card: Json }; Returns: undefined }
      sales_archive_plan: { Args: { _plan: string }; Returns: undefined }
      sales_assign: {
        Args: { _owner: string; _users: string[] }
        Returns: undefined
      }
      sales_campus_push: {
        Args: { _college: string; _due: string; _users: string[] }
        Returns: number
      }
      sales_can_touch: { Args: { _user: string }; Returns: boolean }
      sales_claim_attribution: {
        Args: { _ref: string; _source: string; _utm: Json }
        Returns: boolean
      }
      sales_config: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_daily_digest: { Args: { _kind: string }; Returns: undefined }
      sales_ensure_lead: { Args: { _user: string }; Returns: undefined }
      sales_extend_trial: {
        Args: {
          _daily_target: number
          _days: number
          _reason: string
          _user: string
        }
        Returns: string
      }
      sales_flag_payment: {
        Args: { _payment: string; _reason: string; _state: string }
        Returns: undefined
      }
      sales_grant_referral: { Args: { _friend: string }; Returns: string }
      sales_lead_detail: { Args: { _user: string }; Returns: Json }
      sales_leads_data: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_log_interaction: { Args: { _payload: Json }; Returns: string }
      sales_move_bucket: {
        Args: {
          _bucket: string
          _lost_reason?: string
          _note?: string
          _users: string[]
        }
        Returns: undefined
      }
      sales_my_referral: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_next_slot: { Args: { _at: string }; Returns: string }
      sales_offers_data: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_payments_data: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_plan_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_pricing_context: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_report_data: { Args: { _from: string; _to: string }; Returns: Json }
      sales_require: { Args: { _roles?: string[] }; Returns: string }
      sales_role: { Args: { _uid?: string }; Returns: string }
      sales_rule_task: {
        Args: {
          _channel: string
          _due: string
          _key: string
          _kind: string
          _priority: string
          _purpose?: string
          _script: string
          _template: string
          _title: string
          _user: string
        }
        Returns: number
      }
      sales_run_rules: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_save_experiment: { Args: { _payload: Json }; Returns: string }
      sales_save_offer: { Args: { _payload: Json }; Returns: string }
      sales_save_queue: {
        Args: { _delete?: string; _filters: Json; _name: string }
        Returns: string
      }
      sales_save_script: {
        Args: {
          _body: Json
          _channel: string
          _key: string
          _kind: string
          _situation: string
          _status: string
          _title: string
        }
        Returns: number
      }
      sales_save_settings: {
        Args: { _key: string; _value: Json }
        Returns: undefined
      }
      sales_save_task: { Args: { _payload: Json }; Returns: string }
      sales_save_team_member: {
        Args: {
          _active: boolean
          _email: string
          _hours: Json
          _name: string
          _role: string
          _target: number
        }
        Returns: string
      }
      sales_set_my_year: { Args: { _year: string }; Returns: undefined }
      sales_team_data: { Args: Record<PropertyKey, never>; Returns: Json }
      sales_update_lead: {
        Args: { _patch: Json; _user: string }
        Returns: undefined
      }
      search_chunks: {
        Args: {
          filter_subject?: string
          match_count?: number
          query_text: string
        }
        Returns: {
          content: string
          id: string
          rank: number
          subject: string
          topic: string
        }[]
      }
      search_study_buddies: {
        Args: { _query: string }
        Returns: {
          avatar_url: string
          buddy_status: string
          college: string
          dream_specialisation: string
          full_name: string
          handle: string
          id: string
          study_year: string
          todays_mood: string
        }[]
      }
      send_buddy_request: { Args: { target_user_id: string }; Returns: string }
      send_study_together_invite: {
        Args: { p_group_id: string; p_target_user_id: string }
        Returns: string
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      submit_payment_request: {
        Args: {
          _coupon: string
          _months: number
          _plan: string
          _reference: string
        }
        Returns: string
      }
      submit_price_survey: {
        Args: {
          _bargain: number
          _expensive: number
          _link: boolean
          _parents: boolean
          _plan: string
          _too_cheap: number
          _too_expensive: number
          _year: string
        }
        Returns: undefined
      }
      track_app_usage: {
        Args: { _platform: string; _seconds: number }
        Returns: undefined
      }
      track_purchase_stage: {
        Args: {
          _months?: number
          _plan?: string
          _platform?: string
          _stage: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
