// Types for the public schema created by supabase/migrations.
// Same shape as `supabase gen types typescript` output; regenerate after schema changes with
//   pnpm --filter @do-it/data gen:types     (needs the Supabase CLI and a linked project)

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12.2.3";
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          deadline_start: string;
          deadline_end: string;
          theme_id: string;
          deadline_tbd: boolean;
          is_weekly_main: boolean;
          estimate_minutes: number | null;
          created_at: string;
          updated_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          title: string;
          deadline_start?: string;
          deadline_end: string;
          theme_id?: string;
          deadline_tbd?: boolean;
          is_weekly_main?: boolean;
          estimate_minutes?: number | null;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          deadline_start?: string;
          deadline_end?: string;
          theme_id?: string;
          deadline_tbd?: boolean;
          is_weekly_main?: boolean;
          estimate_minutes?: number | null;
          created_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      blocks: {
        Row: {
          id: string;
          user_id: string;
          date: string;
          start_at: string;
          end_at: string;
          order_index: number;
          current_task_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          date: string;
          start_at: string;
          end_at: string;
          order_index?: number;
          current_task_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          date?: string;
          start_at?: string;
          end_at?: string;
          order_index?: number;
          current_task_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocks_current_task_id_fkey";
            columns: ["current_task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      block_tasks: {
        Row: {
          block_id: string;
          task_id: string;
          order_index: number;
        };
        Insert: {
          block_id: string;
          task_id: string;
          order_index?: number;
        };
        Update: {
          block_id?: string;
          task_id?: string;
          order_index?: number;
        };
        Relationships: [
          {
            foreignKeyName: "block_tasks_block_id_fkey";
            columns: ["block_id"];
            isOneToOne: false;
            referencedRelation: "blocks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "block_tasks_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      pomodoro_sessions: {
        Row: {
          id: string;
          user_id: string;
          task_id: string | null;
          block_id: string | null;
          started_at: string;
          target_end_at: string;
          completed_at: string | null;
          duration_seconds: number;
          phase: string;
          completed_step_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          task_id?: string | null;
          block_id?: string | null;
          started_at?: string;
          target_end_at: string;
          completed_at?: string | null;
          duration_seconds: number;
          phase?: string;
          completed_step_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          task_id?: string | null;
          block_id?: string | null;
          started_at?: string;
          target_end_at?: string;
          completed_at?: string | null;
          duration_seconds?: number;
          phase?: string;
          completed_step_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pomodoro_sessions_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pomodoro_sessions_block_id_fkey";
            columns: ["block_id"];
            isOneToOne: false;
            referencedRelation: "blocks";
            referencedColumns: ["id"];
          },
        ];
      };
      steps: {
        Row: {
          id: string;
          task_id: string;
          label: string;
          position: number;
          weight: number;
          done: boolean;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          label: string;
          position?: number;
          weight?: number;
          done?: boolean;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          label?: string;
          position?: number;
          weight?: number;
          done?: boolean;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "steps_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_task_with_steps: {
        Args: {
          p_title: string;
          p_deadline_start: string;
          p_deadline_end: string;
          p_theme_id: string;
          p_steps: Json;
          p_deadline_tbd: boolean;
          p_is_weekly_main: boolean;
          p_estimate_minutes: number | null;
        };
        Returns: string;
      };
      reorder_steps: {
        Args: { p_task_id: string; p_step_ids: string[] };
        Returns: undefined;
      };
      create_block_with_tasks: {
        Args: {
          p_date: string;
          p_start_at: string;
          p_end_at: string;
          p_order_index: number;
          p_task_ids: string[];
        };
        Returns: string;
      };
      set_block_current_task: {
        Args: { p_block_id: string; p_task_id: string | null };
        Returns: undefined;
      };
      reorder_block_tasks: {
        Args: { p_block_id: string; p_task_ids: string[] };
        Returns: undefined;
      };
      finish_pomodoro_and_advance: {
        Args: { p_session_id: string };
        Returns: { completed_step_id: string | null; next_step_id: string | null }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Update"];
