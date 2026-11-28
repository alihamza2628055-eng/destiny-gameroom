/**
 * Database types for Destiny Gameroom.
 * Column contract shared with supabase/schema.sql — keep the two in sync.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          full_name: string | null;
          avatar_url: string | null;
          avatar_emoji: string | null;
          bio: string | null;
          role: "customer" | "admin" | "super_admin";
          status: "active" | "suspended";
          last_seen_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          full_name?: string | null;
          avatar_url?: string | null;
          avatar_emoji?: string | null;
          bio?: string | null;
          role?: "customer" | "admin" | "super_admin";
          status?: "active" | "suspended";
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          avatar_emoji?: string | null;
          bio?: string | null;
          role?: "customer" | "admin" | "super_admin";
          status?: "active" | "suspended";
          last_seen_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      devices: {
        Row: {
          id: string;
          user_id: string;
          device_id: string;
          device_name: string | null;
          platform: string | null;
          last_seen_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          device_id: string;
          device_name?: string | null;
          platform?: string | null;
          last_seen_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          device_id?: string;
          device_name?: string | null;
          platform?: string | null;
          last_seen_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "devices_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      friendships: {
        Row: {
          id: string;
          user_id: string;
          friend_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          friend_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          friend_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "friendships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friendships_friend_id_fkey";
            columns: ["friend_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      friend_requests: {
        Row: {
          id: string;
          sender_id: string;
          receiver_id: string;
          status: "pending" | "accepted" | "rejected";
          created_at: string;
        };
        Insert: {
          id?: string;
          sender_id: string;
          receiver_id: string;
          status?: "pending" | "accepted" | "rejected";
          created_at?: string;
        };
        Update: {
          id?: string;
          sender_id?: string;
          receiver_id?: string;
          status?: "pending" | "accepted" | "rejected";
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "friend_requests_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "friend_requests_receiver_id_fkey";
            columns: ["receiver_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          id: string;
          type: "direct" | "support";
          title: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          type?: "direct" | "support";
          title?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          type?: "direct" | "support";
          title?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      conversation_members: {
        Row: {
          id: string;
          conversation_id: string;
          user_id: string;
          role: string;
          last_read_at: string | null;
          is_blocked: boolean;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          user_id: string;
          role: string;
          last_read_at?: string | null;
          is_blocked?: boolean;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          user_id?: string;
          role?: string;
          last_read_at?: string | null;
          is_blocked?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conversation_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          conversation_id: string;
          sender_id: string;
          body: string;
          message_type: "text" | "image" | "voice" | "system";
          attachment_url: string | null;
          attachment_type: string | null;
          voice_duration_seconds: number | null;
          created_at: string;
          edited_at: string | null;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          sender_id: string;
          body: string;
          message_type?: "text" | "image" | "voice" | "system";
          attachment_url?: string | null;
          attachment_type?: string | null;
          voice_duration_seconds?: number | null;
          created_at?: string;
          edited_at?: string | null;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          sender_id?: string;
          body?: string;
          message_type?: "text" | "image" | "voice" | "system";
          attachment_url?: string | null;
          attachment_type?: string | null;
          voice_duration_seconds?: number | null;
          created_at?: string;
          edited_at?: string | null;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      message_attachments: {
        Row: {
          id: string;
          message_id: string;
          file_url: string;
          file_type: string | null;
          file_size: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          file_url: string;
          file_type?: string | null;
          file_size?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          file_url?: string;
          file_type?: string | null;
          file_size?: number | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_attachments_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      support_tickets: {
        Row: {
          id: string;
          user_id: string | null;
          guest_email: string | null;
          guest_name: string | null;
          guest_token: string | null;
          subject: string;
          status: "open" | "pending" | "closed";
          priority: string;
          conversation_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          guest_email?: string | null;
          guest_name?: string | null;
          guest_token?: string | null;
          subject: string;
          status?: "open" | "pending" | "closed";
          priority?: string;
          conversation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          guest_email?: string | null;
          guest_name?: string | null;
          guest_token?: string | null;
          subject?: string;
          status?: "open" | "pending" | "closed";
          priority?: string;
          conversation_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_tickets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_tickets_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      games: {
        Row: {
          id: number;
          name: string;
          url: string;
          description: string | null;
          logo_url: string | null;
          download_url: string | null;
          play_url: string | null;
          status: "active" | "inactive" | "disabled";
          category: string | null;
          sort_order: number;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          url: string;
          description?: string | null;
          logo_url?: string | null;
          download_url?: string | null;
          play_url?: string | null;
          status?: "active" | "inactive" | "disabled";
          category?: string | null;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          url?: string;
          description?: string | null;
          logo_url?: string | null;
          download_url?: string | null;
          play_url?: string | null;
          status?: "active" | "inactive" | "disabled";
          category?: string | null;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      promotions: {
        Row: {
          id: number;
          title: string;
          description: string;
          image_url: string | null;
          active: boolean;
          starts_at: string | null;
          ends_at: string | null;
          expires_at: string | null;
          target_audience: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: number;
          title: string;
          description: string;
          image_url?: string | null;
          active?: boolean;
          starts_at?: string | null;
          ends_at?: string | null;
          expires_at?: string | null;
          target_audience?: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: number;
          title?: string;
          description?: string;
          image_url?: string | null;
          active?: boolean;
          starts_at?: string | null;
          ends_at?: string | null;
          expires_at?: string | null;
          target_audience?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          title: string;
          body: string;
          image_url: string | null;
          target_audience: string;
          target_user_ids: string[] | null;
          sent_by: string | null;
          sent_at: string | null;
          delivery_count: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          body: string;
          image_url?: string | null;
          target_audience?: string;
          target_user_ids?: string[] | null;
          sent_by?: string | null;
          sent_at?: string | null;
          delivery_count?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          body?: string;
          image_url?: string | null;
          target_audience?: string;
          target_user_ids?: string[] | null;
          sent_by?: string | null;
          sent_at?: string | null;
          delivery_count?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          device_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          device_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          device_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_users: {
        Row: {
          id: string;
          user_id: string;
          role: "admin" | "super_admin";
          granted_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          role?: "admin" | "super_admin";
          granted_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          role?: "admin" | "super_admin";
          granted_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_users_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "admin_users_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          reported_user_id: string | null;
          message_id: string | null;
          reason: string;
          details: string | null;
          status: "open" | "reviewed" | "actioned" | "dismissed";
          created_at: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          reported_user_id?: string | null;
          message_id?: string | null;
          reason: string;
          details?: string | null;
          status?: "open" | "reviewed" | "actioned" | "dismissed";
          created_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        };
        Update: {
          id?: string;
          reporter_id?: string;
          reported_user_id?: string | null;
          message_id?: string | null;
          reason?: string;
          details?: string | null;
          status?: "open" | "reviewed" | "actioned" | "dismissed";
          created_at?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey";
            columns: ["reporter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reported_user_id_fkey";
            columns: ["reported_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_logs: {
        Row: {
          id: string;
          admin_id: string;
          action: string;
          target_user_id: string | null;
          target_type: string | null;
          details: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_id: string;
          action: string;
          target_user_id?: string | null;
          target_type?: string | null;
          details?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          admin_id?: string;
          action?: string;
          target_user_id?: string | null;
          target_type?: string | null;
          details?: Json | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_logs_admin_id_fkey";
            columns: ["admin_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "moderation_logs_target_user_id_fkey";
            columns: ["target_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reward_balances: {
        Row: {
          user_id: string;
          points: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          points?: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          points?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reward_balances_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_methods: {
        Row: {
          name: string;
          status: "Available" | "Not available" | "Temporarily disabled";
          updated_at: string;
        };
        Insert: {
          name: string;
          status?: "Available" | "Not available" | "Temporarily disabled";
          updated_at?: string;
        };
        Update: {
          name?: string;
          status?: "Available" | "Not available" | "Temporarily disabled";
          updated_at?: string;
        };
        Relationships: [];
      };
      settings: {
        Row: {
          key: string;
          value: Json;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_daily_spin: {
        Args: Record<string, never>;
        Returns: Json;
      };
      get_unread_count: {
        Args: Record<string, never>;
        Returns: number;
      };
      mark_messages_read: {
        Args: { p_conversation: string };
        Returns: undefined;
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_super_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      is_conversation_member: {
        Args: { p_conversation: string };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

/** Row type helpers. */
export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type Profile = Tables<"profiles">;
export type Device = Tables<"devices">;
export type Friendship = Tables<"friendships">;
export type FriendRequest = Tables<"friend_requests">;
export type Conversation = Tables<"conversations">;
export type ConversationMember = Tables<"conversation_members">;
export type Message = Tables<"messages">;
export type MessageAttachment = Tables<"message_attachments">;
export type SupportTicket = Tables<"support_tickets">;
export type Game = Tables<"games">;
export type Promotion = Tables<"promotions">;
export type Notification = Tables<"notifications">;
export type PushSubscription = Tables<"push_subscriptions">;
export type AdminUser = Tables<"admin_users">;
export type Report = Tables<"reports">;
export type ModerationLog = Tables<"moderation_logs">;
export type RewardBalance = Tables<"reward_balances">;
export type PaymentMethod = Tables<"payment_methods">;
export type Setting = Tables<"settings">;

/** A conversation with its members (each member joined to its profile). */
export type ConversationWithMembers = Conversation & {
  members: (ConversationMember & { profile: Profile | null })[];
  last_message?: Message | null;
};

/** A message with its sender profile attached. */
export type MessageWithSender = Message & {
  sender: Profile | null;
};
