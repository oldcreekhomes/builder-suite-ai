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
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      accounting_periods: {
        Row: {
          closed_at: string
          closed_by: string
          closure_notes: string | null
          created_at: string
          created_by: string | null
          id: string
          owner_id: string
          period_end_date: string
          project_id: string
          reopen_reason: string | null
          reopened_at: string | null
          reopened_by: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          closed_by: string
          closure_notes?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          owner_id: string
          period_end_date: string
          project_id: string
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          closed_at?: string
          closed_by?: string
          closure_notes?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          owner_id?: string
          period_end_date?: string
          project_id?: string
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounting_periods_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_periods_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      accounting_settings: {
        Row: {
          ap_account_id: string | null
          created_at: string
          created_by: string | null
          owner_id: string
          updated_at: string
          updated_by: string | null
          wip_account_id: string | null
        }
        ComputedFields: never
        Insert: {
          ap_account_id?: string | null
          created_at?: string
          created_by?: string | null
          owner_id: string
          updated_at?: string
          updated_by?: string | null
          wip_account_id?: string | null
        }
        Update: {
          ap_account_id?: string | null
          created_at?: string
          created_by?: string | null
          owner_id?: string
          updated_at?: string
          updated_by?: string | null
          wip_account_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounting_settings_ap_account_id_fkey"
            columns: ["ap_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_settings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_settings_wip_account_id_fkey"
            columns: ["wip_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean
          is_default_bank: boolean
          name: string
          owner_id: string
          parent_id: string | null
          project_id: string | null
          subtype: string | null
          type: Database["public"]["Enums"]["account_type"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default_bank?: boolean
          name: string
          owner_id: string
          parent_id?: string | null
          project_id?: string | null
          subtype?: string | null
          type: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_default_bank?: boolean
          name?: string
          owner_id?: string
          parent_id?: string | null
          project_id?: string | null
          subtype?: string | null
          type?: Database["public"]["Enums"]["account_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      apartment_inputs: {
        Row: {
          affordable_rent: number
          affordable_units: number
          amortization_years: number
          avg_rent_per_unit: number
          capex_reserve: number
          closing_costs: number
          construction_costs: number
          created_at: string | null
          created_by: string | null
          estimated_value: number
          exit_cap_rate: number
          expense_growth_rate: number
          general_admin: number
          hold_period_years: number
          id: string
          insurance: number
          interest_rate: number
          landscaping: number
          loan_amount: number
          loan_term_years: number
          ltc: number
          ltv: number
          management_fee_percent: number
          market_rent: number
          market_units: number
          marketing: number
          number_of_units: number
          other_misc: number
          owner_id: string
          payroll: number
          pest_control: number
          professional_fees: number
          project_id: string
          purchase_price: number
          rent_growth_rate: number
          repairs_maintenance: number
          reserves_per_unit: number
          security: number
          snow_removal: number
          target_cap_rate: number
          target_cash_on_cash: number
          target_dscr: number
          target_grm: number
          target_irr: number
          tax_rate: number
          taxes: number
          trash_removal: number
          updated_at: string | null
          updated_by: string | null
          utilities: number
          vacancy_rate: number
        }
        ComputedFields: never
        Insert: {
          affordable_rent?: number
          affordable_units?: number
          amortization_years?: number
          avg_rent_per_unit?: number
          capex_reserve?: number
          closing_costs?: number
          construction_costs?: number
          created_at?: string | null
          created_by?: string | null
          estimated_value?: number
          exit_cap_rate?: number
          expense_growth_rate?: number
          general_admin?: number
          hold_period_years?: number
          id?: string
          insurance?: number
          interest_rate?: number
          landscaping?: number
          loan_amount?: number
          loan_term_years?: number
          ltc?: number
          ltv?: number
          management_fee_percent?: number
          market_rent?: number
          market_units?: number
          marketing?: number
          number_of_units?: number
          other_misc?: number
          owner_id: string
          payroll?: number
          pest_control?: number
          professional_fees?: number
          project_id: string
          purchase_price?: number
          rent_growth_rate?: number
          repairs_maintenance?: number
          reserves_per_unit?: number
          security?: number
          snow_removal?: number
          target_cap_rate?: number
          target_cash_on_cash?: number
          target_dscr?: number
          target_grm?: number
          target_irr?: number
          tax_rate?: number
          taxes?: number
          trash_removal?: number
          updated_at?: string | null
          updated_by?: string | null
          utilities?: number
          vacancy_rate?: number
        }
        Update: {
          affordable_rent?: number
          affordable_units?: number
          amortization_years?: number
          avg_rent_per_unit?: number
          capex_reserve?: number
          closing_costs?: number
          construction_costs?: number
          created_at?: string | null
          created_by?: string | null
          estimated_value?: number
          exit_cap_rate?: number
          expense_growth_rate?: number
          general_admin?: number
          hold_period_years?: number
          id?: string
          insurance?: number
          interest_rate?: number
          landscaping?: number
          loan_amount?: number
          loan_term_years?: number
          ltc?: number
          ltv?: number
          management_fee_percent?: number
          market_rent?: number
          market_units?: number
          marketing?: number
          number_of_units?: number
          other_misc?: number
          owner_id?: string
          payroll?: number
          pest_control?: number
          professional_fees?: number
          project_id?: string
          purchase_price?: number
          rent_growth_rate?: number
          repairs_maintenance?: number
          reserves_per_unit?: number
          security?: number
          snow_removal?: number
          target_cap_rate?: number
          target_cash_on_cash?: number
          target_dscr?: number
          target_grm?: number
          target_irr?: number
          tax_rate?: number
          taxes?: number
          trash_removal?: number
          updated_at?: string | null
          updated_by?: string | null
          utilities?: number
          vacancy_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "apartment_inputs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apartment_inputs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apartment_inputs_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      apartment_pro_formas: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          inputs: NonNullable<Json>
          name: string
          owner_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          inputs?: NonNullable<Json>
          name: string
          owner_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          inputs?: NonNullable<Json>
          name?: string
          owner_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apartment_pro_formas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apartment_pro_formas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_connection_accounts: {
        Row: {
          account_id: string | null
          available_balance: number | null
          connection_id: string
          created_at: string
          current_balance: number | null
          id: string
          last_synced_at: string | null
          mask: string | null
          name: string | null
          owner_id: string
          plaid_account_id: string
          project_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          available_balance?: number | null
          connection_id: string
          created_at?: string
          current_balance?: number | null
          id?: string
          last_synced_at?: string | null
          mask?: string | null
          name?: string | null
          owner_id: string
          plaid_account_id: string
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          available_balance?: number | null
          connection_id?: string
          created_at?: string
          current_balance?: number | null
          id?: string
          last_synced_at?: string | null
          mask?: string | null
          name?: string | null
          owner_id?: string
          plaid_account_id?: string
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_connection_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_connection_accounts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "bank_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_connection_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_connections: {
        Row: {
          access_token: string
          created_at: string
          created_by: string | null
          id: string
          institution_name: string | null
          last_error: string | null
          last_synced_at: string | null
          owner_id: string
          plaid_item_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          created_by?: string | null
          id?: string
          institution_name?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          owner_id: string
          plaid_item_id: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          created_at?: string
          created_by?: string | null
          id?: string
          institution_name?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          owner_id?: string
          plaid_item_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      bank_reconciliations: {
        Row: {
          bank_account_id: string
          checked_transaction_ids: string[] | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          difference: number
          id: string
          notes: string | null
          owner_id: string
          project_id: string | null
          reconciled_balance: number
          statement_beginning_balance: number
          statement_date: string
          statement_ending_balance: number
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bank_account_id: string
          checked_transaction_ids?: string[] | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          difference?: number
          id?: string
          notes?: string | null
          owner_id: string
          project_id?: string | null
          reconciled_balance?: number
          statement_beginning_balance: number
          statement_date: string
          statement_ending_balance: number
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bank_account_id?: string
          checked_transaction_ids?: string[] | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          difference?: number
          id?: string
          notes?: string | null
          owner_id?: string
          project_id?: string | null
          reconciled_balance?: number
          statement_beginning_balance?: number
          statement_date?: string
          statement_ending_balance?: number
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_reconciliations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_reconciliations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_attachments: {
        Row: {
          bill_id: string | null
          content_type: string | null
          created_at: string
          created_by: string | null
          file_name: string
          file_path: string
          file_size: number
          id: string
          pending_upload_id: string | null
          updated_at: string
          updated_by: string | null
          uploaded_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          bill_id?: string | null
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          file_name: string
          file_path: string
          file_size: number
          id?: string
          pending_upload_id?: string | null
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by: string
        }
        Update: {
          bill_id?: string | null
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          pending_upload_id?: string | null
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_attachments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_attachments_pending_upload_id_fkey"
            columns: ["pending_upload_id"]
            isOneToOne: false
            referencedRelation: "pending_bill_uploads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_attachments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_categorization_examples: {
        Row: {
          account_id: string | null
          account_name: string | null
          cost_code_id: string | null
          cost_code_name: string | null
          created_at: string
          created_by: string | null
          description: string
          id: string
          owner_id: string
          updated_by: string | null
          vendor_name: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          account_name?: string | null
          cost_code_id?: string | null
          cost_code_name?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
          owner_id: string
          updated_by?: string | null
          vendor_name: string
        }
        Update: {
          account_id?: string | null
          account_name?: string | null
          cost_code_id?: string | null
          cost_code_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          owner_id?: string
          updated_by?: string | null
          vendor_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_categorization_examples_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_categorization_examples_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_lines: {
        Row: {
          account_id: string | null
          amount: number
          bill_id: string
          cost_code_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_reversal: boolean
          line_number: number
          line_type: Database["public"]["Enums"]["bill_line_type"]
          lot_id: string | null
          memo: string | null
          owner_id: string
          po_assignment: string | null
          po_reference: string | null
          project_id: string | null
          purchase_order_id: string | null
          purchase_order_line_id: string | null
          quantity: number
          reverses_line_id: string | null
          unit_cost: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount?: number
          bill_id: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type: Database["public"]["Enums"]["bill_line_type"]
          lot_id?: string | null
          memo?: string | null
          owner_id: string
          po_assignment?: string | null
          po_reference?: string | null
          project_id?: string | null
          purchase_order_id?: string | null
          purchase_order_line_id?: string | null
          quantity?: number
          reverses_line_id?: string | null
          unit_cost?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          bill_id?: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type?: Database["public"]["Enums"]["bill_line_type"]
          lot_id?: string | null
          memo?: string | null
          owner_id?: string
          po_assignment?: string | null
          po_reference?: string | null
          project_id?: string | null
          purchase_order_id?: string | null
          purchase_order_line_id?: string | null
          quantity?: number
          reverses_line_id?: string | null
          unit_cost?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "project_purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_purchase_order_line_id_fkey"
            columns: ["purchase_order_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_reverses_line_id_fkey"
            columns: ["reverses_line_id"]
            isOneToOne: false
            referencedRelation: "bill_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_note_mentions: {
        Row: {
          bill_id: string
          claimed_at: string | null
          created_at: string
          created_by: string | null
          id: string
          note_block: string
          note_text: string
          notification_error: string | null
          notification_sent_at: string | null
          notification_status: string
          tagged_name: string
          tagged_user_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bill_id: string
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          note_block: string
          note_text: string
          notification_error?: string | null
          notification_sent_at?: string | null
          notification_status?: string
          tagged_name: string
          tagged_user_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bill_id?: string
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          note_block?: string
          note_text?: string
          notification_error?: string | null
          notification_sent_at?: string | null
          notification_status?: string
          tagged_name?: string
          tagged_user_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bill_note_mentions_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_note_mentions_tagged_user_id_fkey"
            columns: ["tagged_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_payment_allocations: {
        Row: {
          amount_allocated: number
          bill_id: string
          bill_payment_id: string
          created_at: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          amount_allocated: number
          bill_id: string
          bill_payment_id: string
          created_at?: string | null
          id?: string
        }
        Update: {
          amount_allocated?: number
          bill_id?: string
          bill_payment_id?: string
          created_at?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_payment_allocations_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payment_allocations_bill_payment_id_fkey"
            columns: ["bill_payment_id"]
            isOneToOne: false
            referencedRelation: "bill_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_payments: {
        Row: {
          check_number: string | null
          created_at: string | null
          created_by: string | null
          id: string
          memo: string | null
          owner_id: string
          payment_account_id: string
          payment_date: string
          project_id: string | null
          reconciled: boolean | null
          reconciliation_date: string | null
          reconciliation_id: string | null
          reversed_at: string | null
          reversed_by: string | null
          total_amount: number
          updated_at: string | null
          updated_by: string | null
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          check_number?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          memo?: string | null
          owner_id: string
          payment_account_id: string
          payment_date: string
          project_id?: string | null
          reconciled?: boolean | null
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          total_amount: number
          updated_at?: string | null
          updated_by?: string | null
          vendor_id: string
        }
        Update: {
          check_number?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          memo?: string | null
          owner_id?: string
          payment_account_id?: string
          payment_date?: string
          project_id?: string | null
          reconciled?: boolean | null
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reversed_at?: string | null
          reversed_by?: string | null
          total_amount?: number
          updated_at?: string | null
          updated_by?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_payments_payment_account_id_fkey"
            columns: ["payment_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payments_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "bank_reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_payments_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      bills: {
        Row: {
          amount_paid: number
          approved_at: string | null
          approved_by: string | null
          archived_at: string | null
          archived_by: string | null
          bill_date: string
          correction_reason: string | null
          created_at: string
          created_by: string
          due_date: string | null
          id: string
          is_reversal: boolean
          lot_id: string | null
          notes: string | null
          owner_id: string
          paid_with_account_id: string | null
          project_id: string | null
          reconciled: boolean | null
          reconciliation_date: string | null
          reconciliation_id: string | null
          reference_number: string | null
          rejected_at: string | null
          rejected_by: string | null
          reversed_at: string | null
          reversed_by_id: string | null
          reverses_id: string | null
          status: Database["public"]["Enums"]["bill_status"]
          terms: string | null
          total_amount: number
          updated_at: string
          updated_by: string | null
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          archived_by?: string | null
          bill_date?: string
          correction_reason?: string | null
          created_at?: string
          created_by: string
          due_date?: string | null
          id?: string
          is_reversal?: boolean
          lot_id?: string | null
          notes?: string | null
          owner_id: string
          paid_with_account_id?: string | null
          project_id?: string | null
          reconciled?: boolean | null
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reference_number?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          terms?: string | null
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
          vendor_id: string
        }
        Update: {
          amount_paid?: number
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          archived_by?: string | null
          bill_date?: string
          correction_reason?: string | null
          created_at?: string
          created_by?: string
          due_date?: string | null
          id?: string
          is_reversal?: boolean
          lot_id?: string | null
          notes?: string | null
          owner_id?: string
          paid_with_account_id?: string | null
          project_id?: string | null
          reconciled?: boolean | null
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reference_number?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          terms?: string | null
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bills_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_paid_with_account_id_fkey"
            columns: ["paid_with_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "bank_reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_reversed_by_id_fkey"
            columns: ["reversed_by_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_subcategory_selections: {
        Row: {
          cost_code_id: string
          created_at: string
          created_by: string | null
          id: string
          included: boolean
          project_budget_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cost_code_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          included?: boolean
          project_budget_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cost_code_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          included?: boolean
          project_budget_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_subcategory_selections_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_subcategory_selections_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_subcategory_selections_project_budget_id_fkey"
            columns: ["project_budget_id"]
            isOneToOne: false
            referencedRelation: "project_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_subcategory_selections_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_warning_rules: {
        Row: {
          company_name: string
          created_at: string | null
          created_by: string | null
          enabled: boolean | null
          id: string
          rule_type: string
          threshold_value: number | null
          updated_at: string | null
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_name: string
          created_at?: string | null
          created_by?: string | null
          enabled?: boolean | null
          id?: string
          rule_type: string
          threshold_value?: number | null
          updated_at?: string | null
          updated_by?: string | null
          user_id: string
        }
        Update: {
          company_name?: string
          created_at?: string | null
          created_by?: string | null
          enabled?: boolean | null
          id?: string
          rule_type?: string
          threshold_value?: number | null
          updated_at?: string | null
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_warning_rules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_warning_rules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      check_attachments: {
        Row: {
          check_id: string
          content_type: string | null
          created_at: string | null
          created_by: string | null
          file_name: string
          file_path: string
          file_size: number
          id: string
          updated_at: string | null
          updated_by: string | null
          uploaded_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          check_id: string
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          file_name: string
          file_path: string
          file_size: number
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          check_id?: string
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "check_attachments_check_id_fkey"
            columns: ["check_id"]
            isOneToOne: false
            referencedRelation: "checks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_attachments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      check_lines: {
        Row: {
          account_id: string | null
          amount: number
          check_id: string
          cost_code_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_reversal: boolean
          line_number: number
          line_type: string
          lot_id: string | null
          memo: string | null
          owner_id: string
          project_id: string | null
          reverses_line_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount?: number
          check_id: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type: string
          lot_id?: string | null
          memo?: string | null
          owner_id: string
          project_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          check_id?: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type?: string
          lot_id?: string | null
          memo?: string | null
          owner_id?: string
          project_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "check_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_lines_check_id_fkey"
            columns: ["check_id"]
            isOneToOne: false
            referencedRelation: "checks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_lines_reverses_line_id_fkey"
            columns: ["reverses_line_id"]
            isOneToOne: false
            referencedRelation: "check_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      check_print_settings: {
        Row: {
          amount_numeric_x: number | null
          amount_numeric_y: number | null
          amount_words_line_x: number | null
          amount_words_line_y: number | null
          amount_words_x: number | null
          amount_words_y: number | null
          bank_address_x: number | null
          bank_address_y: number | null
          bank_city_state_x: number | null
          bank_city_state_y: number | null
          bank_line2_x: number | null
          bank_line2_y: number | null
          bank_line3_x: number | null
          bank_line3_y: number | null
          bank_name_x: number | null
          bank_name_y: number | null
          check_height: number | null
          check_number_x: number | null
          check_number_y: number | null
          company_line2_x: number | null
          company_line2_y: number | null
          company_line3_x: number | null
          company_line3_y: number | null
          company_line4_x: number | null
          company_line4_y: number | null
          company_name_x: number | null
          company_name_y: number | null
          created_at: string | null
          created_by: string | null
          date_label_x: number | null
          date_label_y: number | null
          date_x: number | null
          date_y: number | null
          font_family: string | null
          font_size: number | null
          id: string
          multichax_x: number | null
          multichax_y: number | null
          name: string | null
          order_of_label_x: number | null
          order_of_label_y: number | null
          owner_id: string
          page_height: number | null
          page_width: number | null
          pay_label_x: number | null
          pay_label_y: number | null
          payee_label_y: number | null
          payee_line2_x: number | null
          payee_line2_y: number | null
          payee_line3_x: number | null
          payee_line3_y: number | null
          payee_line4_x: number | null
          payee_x: number | null
          payee_y: number | null
          project_id: string | null
          routing_fraction_x: number | null
          routing_fraction_y: number | null
          signature_label_x: number | null
          signature_label_y: number | null
          stub_amount_x: number | null
          stub_amount_y: number | null
          stub_bank_x: number | null
          stub_bank_y: number | null
          stub_company_x: number | null
          stub_company_y: number | null
          stub_date_check_x: number | null
          stub_date_check_y: number | null
          stub_invoice_date_x: number | null
          stub_invoice_date_y: number | null
          stub_payee_x: number | null
          stub_payee_y: number | null
          stub_total_x: number | null
          stub_total_y: number | null
          to_the_label_x: number | null
          to_the_label_y: number | null
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_numeric_x?: number | null
          amount_numeric_y?: number | null
          amount_words_line_x?: number | null
          amount_words_line_y?: number | null
          amount_words_x?: number | null
          amount_words_y?: number | null
          bank_address_x?: number | null
          bank_address_y?: number | null
          bank_city_state_x?: number | null
          bank_city_state_y?: number | null
          bank_line2_x?: number | null
          bank_line2_y?: number | null
          bank_line3_x?: number | null
          bank_line3_y?: number | null
          bank_name_x?: number | null
          bank_name_y?: number | null
          check_height?: number | null
          check_number_x?: number | null
          check_number_y?: number | null
          company_line2_x?: number | null
          company_line2_y?: number | null
          company_line3_x?: number | null
          company_line3_y?: number | null
          company_line4_x?: number | null
          company_line4_y?: number | null
          company_name_x?: number | null
          company_name_y?: number | null
          created_at?: string | null
          created_by?: string | null
          date_label_x?: number | null
          date_label_y?: number | null
          date_x?: number | null
          date_y?: number | null
          font_family?: string | null
          font_size?: number | null
          id?: string
          multichax_x?: number | null
          multichax_y?: number | null
          name?: string | null
          order_of_label_x?: number | null
          order_of_label_y?: number | null
          owner_id: string
          page_height?: number | null
          page_width?: number | null
          pay_label_x?: number | null
          pay_label_y?: number | null
          payee_label_y?: number | null
          payee_line2_x?: number | null
          payee_line2_y?: number | null
          payee_line3_x?: number | null
          payee_line3_y?: number | null
          payee_line4_x?: number | null
          payee_x?: number | null
          payee_y?: number | null
          project_id?: string | null
          routing_fraction_x?: number | null
          routing_fraction_y?: number | null
          signature_label_x?: number | null
          signature_label_y?: number | null
          stub_amount_x?: number | null
          stub_amount_y?: number | null
          stub_bank_x?: number | null
          stub_bank_y?: number | null
          stub_company_x?: number | null
          stub_company_y?: number | null
          stub_date_check_x?: number | null
          stub_date_check_y?: number | null
          stub_invoice_date_x?: number | null
          stub_invoice_date_y?: number | null
          stub_payee_x?: number | null
          stub_payee_y?: number | null
          stub_total_x?: number | null
          stub_total_y?: number | null
          to_the_label_x?: number | null
          to_the_label_y?: number | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          amount_numeric_x?: number | null
          amount_numeric_y?: number | null
          amount_words_line_x?: number | null
          amount_words_line_y?: number | null
          amount_words_x?: number | null
          amount_words_y?: number | null
          bank_address_x?: number | null
          bank_address_y?: number | null
          bank_city_state_x?: number | null
          bank_city_state_y?: number | null
          bank_line2_x?: number | null
          bank_line2_y?: number | null
          bank_line3_x?: number | null
          bank_line3_y?: number | null
          bank_name_x?: number | null
          bank_name_y?: number | null
          check_height?: number | null
          check_number_x?: number | null
          check_number_y?: number | null
          company_line2_x?: number | null
          company_line2_y?: number | null
          company_line3_x?: number | null
          company_line3_y?: number | null
          company_line4_x?: number | null
          company_line4_y?: number | null
          company_name_x?: number | null
          company_name_y?: number | null
          created_at?: string | null
          created_by?: string | null
          date_label_x?: number | null
          date_label_y?: number | null
          date_x?: number | null
          date_y?: number | null
          font_family?: string | null
          font_size?: number | null
          id?: string
          multichax_x?: number | null
          multichax_y?: number | null
          name?: string | null
          order_of_label_x?: number | null
          order_of_label_y?: number | null
          owner_id?: string
          page_height?: number | null
          page_width?: number | null
          pay_label_x?: number | null
          pay_label_y?: number | null
          payee_label_y?: number | null
          payee_line2_x?: number | null
          payee_line2_y?: number | null
          payee_line3_x?: number | null
          payee_line3_y?: number | null
          payee_line4_x?: number | null
          payee_x?: number | null
          payee_y?: number | null
          project_id?: string | null
          routing_fraction_x?: number | null
          routing_fraction_y?: number | null
          signature_label_x?: number | null
          signature_label_y?: number | null
          stub_amount_x?: number | null
          stub_amount_y?: number | null
          stub_bank_x?: number | null
          stub_bank_y?: number | null
          stub_company_x?: number | null
          stub_company_y?: number | null
          stub_date_check_x?: number | null
          stub_date_check_y?: number | null
          stub_invoice_date_x?: number | null
          stub_invoice_date_y?: number | null
          stub_payee_x?: number | null
          stub_payee_y?: number | null
          stub_total_x?: number | null
          stub_total_y?: number | null
          to_the_label_x?: number | null
          to_the_label_y?: number | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "check_print_settings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_print_settings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_print_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      checks: {
        Row: {
          amount: number
          bank_account_id: string
          bank_name: string | null
          check_date: string
          check_number: string | null
          company_address: string | null
          company_city_state: string | null
          company_name: string | null
          correction_reason: string | null
          created_at: string
          created_by: string
          id: string
          is_reversal: boolean
          memo: string | null
          multi_entry_batch_id: string | null
          owner_id: string
          pay_to: string
          project_id: string | null
          reconciled: boolean
          reconciliation_date: string | null
          reconciliation_id: string | null
          reversed_at: string | null
          reversed_by_id: string | null
          reverses_id: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          bank_account_id: string
          bank_name?: string | null
          check_date?: string
          check_number?: string | null
          company_address?: string | null
          company_city_state?: string | null
          company_name?: string | null
          correction_reason?: string | null
          created_at?: string
          created_by: string
          id?: string
          is_reversal?: boolean
          memo?: string | null
          multi_entry_batch_id?: string | null
          owner_id: string
          pay_to: string
          project_id?: string | null
          reconciled?: boolean
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          bank_account_id?: string
          bank_name?: string | null
          check_date?: string
          check_number?: string | null
          company_address?: string | null
          company_city_state?: string | null
          company_name?: string | null
          correction_reason?: string | null
          created_at?: string
          created_by?: string
          id?: string
          is_reversal?: boolean
          memo?: string | null
          multi_entry_batch_id?: string | null
          owner_id?: string
          pay_to?: string
          project_id?: string | null
          reconciled?: boolean
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checks_reversed_by_id_fkey"
            columns: ["reversed_by_id"]
            isOneToOne: false
            referencedRelation: "checks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checks_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "checks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          address_line_1: string | null
          address_line_2: string | null
          archived_at: string | null
          archived_by: string | null
          city: string | null
          company_name: string
          company_type: string
          created_at: string
          created_by: string | null
          engagement_type: string
          home_builder_id: string
          id: string
          insurance_required: boolean
          marketplace_company_id: string | null
          phone_number: string | null
          service_areas: string[] | null
          state: string | null
          terms: string | null
          updated_at: string
          updated_by: string | null
          website: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          address_line_1?: string | null
          address_line_2?: string | null
          archived_at?: string | null
          archived_by?: string | null
          city?: string | null
          company_name: string
          company_type: string
          created_at?: string
          created_by?: string | null
          engagement_type?: string
          home_builder_id: string
          id?: string
          insurance_required?: boolean
          marketplace_company_id?: string | null
          phone_number?: string | null
          service_areas?: string[] | null
          state?: string | null
          terms?: string | null
          updated_at?: string
          updated_by?: string | null
          website?: string | null
          zip_code?: string | null
        }
        Update: {
          address?: string | null
          address_line_1?: string | null
          address_line_2?: string | null
          archived_at?: string | null
          archived_by?: string | null
          city?: string | null
          company_name?: string
          company_type?: string
          created_at?: string
          created_by?: string | null
          engagement_type?: string
          home_builder_id?: string
          id?: string
          insurance_required?: boolean
          marketplace_company_id?: string | null
          phone_number?: string | null
          service_areas?: string[] | null
          state?: string | null
          terms?: string | null
          updated_at?: string
          updated_by?: string | null
          website?: string | null
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "companies_marketplace_company_id_fkey"
            columns: ["marketplace_company_id"]
            isOneToOne: false
            referencedRelation: "marketplace_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "companies_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      company_cost_codes: {
        Row: {
          company_id: string
          cost_code_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          cost_code_id: string
          created_at?: string
          id?: string
        }
        Update: {
          company_id?: string
          cost_code_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_cost_codes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_cost_codes_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_company_cost_codes_company_id"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_feature_access: {
        Row: {
          company_name: string
          created_by: string | null
          enabled: boolean
          feature: Database["public"]["Enums"]["gated_feature"]
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_name: string
          created_by?: string | null
          enabled?: boolean
          feature: Database["public"]["Enums"]["gated_feature"]
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_name?: string
          created_by?: string | null
          enabled?: boolean
          feature?: Database["public"]["Enums"]["gated_feature"]
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_feature_access_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      company_insurances: {
        Row: {
          carrier_name: string | null
          certificate_file_path: string | null
          company_id: string
          coverage_amount: number | null
          created_at: string
          expiration_date: string
          home_builder_id: string
          id: string
          insurance_type: string
          policy_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carrier_name?: string | null
          certificate_file_path?: string | null
          company_id: string
          coverage_amount?: number | null
          created_at?: string
          expiration_date: string
          home_builder_id: string
          id?: string
          insurance_type: string
          policy_number?: string | null
          updated_at?: string
        }
        Update: {
          carrier_name?: string | null
          certificate_file_path?: string | null
          company_id?: string
          coverage_amount?: number | null
          created_at?: string
          expiration_date?: string
          home_builder_id?: string
          id?: string
          insurance_type?: string
          policy_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_insurances_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_issues: {
        Row: {
          category: string
          company_name: string
          created_at: string
          created_by: string
          description: string | null
          id: string
          location: string | null
          priority: string
          solution: string | null
          solution_files: string[] | null
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          company_name: string
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          location?: string | null
          priority?: string
          solution?: string | null
          solution_files?: string[] | null
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          company_name?: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          location?: string | null
          priority?: string
          solution?: string | null
          solution_files?: string[] | null
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_issues_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      company_representatives: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          email: string
          first_name: string
          home_builder_id: string
          id: string
          last_name: string | null
          phone_number: string | null
          receive_bid_notifications: boolean | null
          receive_po_notifications: boolean | null
          receive_schedule_notifications: boolean | null
          service_areas: string[]
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          email: string
          first_name: string
          home_builder_id: string
          id?: string
          last_name?: string | null
          phone_number?: string | null
          receive_bid_notifications?: boolean | null
          receive_po_notifications?: boolean | null
          receive_schedule_notifications?: boolean | null
          service_areas?: string[]
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          first_name?: string
          home_builder_id?: string
          id?: string
          last_name?: string | null
          phone_number?: string | null
          receive_bid_notifications?: boolean | null
          receive_po_notifications?: boolean | null
          receive_schedule_notifications?: boolean | null
          service_areas?: string[]
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_representatives_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_representatives_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_representatives_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_company_representatives_company_id"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_code_price_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          cost_code_id: string
          created_at: string
          created_by: string | null
          file_path: string | null
          id: string
          notes: string | null
          owner_id: string
          price: number
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          cost_code_id: string
          created_at?: string
          created_by?: string | null
          file_path?: string | null
          id?: string
          notes?: string | null
          owner_id: string
          price: number
          updated_by?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          cost_code_id?: string
          created_at?: string
          created_by?: string | null
          file_path?: string | null
          id?: string
          notes?: string | null
          owner_id?: string
          price?: number
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_code_price_history_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_code_price_history_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_code_price_history_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_code_price_history_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_code_specifications: {
        Row: {
          cost_code_id: string
          created_at: string
          created_by: string | null
          description: string | null
          files: string[] | null
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cost_code_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          files?: string[] | null
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cost_code_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          files?: string[] | null
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_code_specifications_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_code_specifications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_code_specifications_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_codes: {
        Row: {
          category: string | null
          code: string
          created_at: string
          created_by: string | null
          estimate: boolean | null
          has_bidding: boolean | null
          has_specifications: boolean | null
          has_subcategories: boolean | null
          id: string
          name: string
          owner_id: string
          parent_group: string | null
          price: number | null
          quantity: string | null
          unit_of_measure: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          estimate?: boolean | null
          has_bidding?: boolean | null
          has_specifications?: boolean | null
          has_subcategories?: boolean | null
          id?: string
          name: string
          owner_id: string
          parent_group?: string | null
          price?: number | null
          quantity?: string | null
          unit_of_measure?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          estimate?: boolean | null
          has_bidding?: boolean | null
          has_specifications?: boolean | null
          has_subcategories?: boolean | null
          id?: string
          name?: string
          owner_id?: string
          parent_group?: string | null
          price?: number | null
          quantity?: string | null
          unit_of_measure?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_codes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_codes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_card_attachments: {
        Row: {
          content_type: string | null
          created_at: string | null
          created_by: string | null
          credit_card_id: string
          file_name: string
          file_path: string
          file_size: number
          id: string
          updated_at: string | null
          updated_by: string | null
          uploaded_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          credit_card_id: string
          file_name: string
          file_path: string
          file_size: number
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          credit_card_id?: string
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_card_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_card_attachments_credit_card_id_fkey"
            columns: ["credit_card_id"]
            isOneToOne: false
            referencedRelation: "credit_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_card_attachments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_card_lines: {
        Row: {
          account_id: string | null
          amount: number
          cost_code_id: string | null
          created_at: string
          created_by: string | null
          credit_card_id: string
          id: string
          is_reversal: boolean
          line_number: number
          line_type: string
          lot_id: string | null
          memo: string | null
          owner_id: string
          project_id: string | null
          reverses_line_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          credit_card_id: string
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type: string
          lot_id?: string | null
          memo?: string | null
          owner_id: string
          project_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          credit_card_id?: string
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type?: string
          lot_id?: string | null
          memo?: string | null
          owner_id?: string
          project_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "credit_card_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_card_lines_credit_card_id_fkey"
            columns: ["credit_card_id"]
            isOneToOne: false
            referencedRelation: "credit_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_card_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_card_lines_reverses_line_id_fkey"
            columns: ["reverses_line_id"]
            isOneToOne: false
            referencedRelation: "credit_card_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_card_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_cards: {
        Row: {
          amount: number
          correction_reason: string | null
          created_at: string
          created_by: string
          credit_card_account_id: string
          id: string
          is_reversal: boolean
          memo: string | null
          owner_id: string
          project_id: string | null
          reconciled: boolean
          reconciliation_date: string | null
          reconciliation_id: string | null
          reference_number: string | null
          reversed_at: string | null
          reversed_by_id: string | null
          reverses_id: string | null
          status: string
          transaction_date: string
          transaction_type: string
          updated_at: string
          updated_by: string | null
          vendor: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          correction_reason?: string | null
          created_at?: string
          created_by: string
          credit_card_account_id: string
          id?: string
          is_reversal?: boolean
          memo?: string | null
          owner_id: string
          project_id?: string | null
          reconciled?: boolean
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reference_number?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          status?: string
          transaction_date?: string
          transaction_type: string
          updated_at?: string
          updated_by?: string | null
          vendor: string
        }
        Update: {
          amount?: number
          correction_reason?: string | null
          created_at?: string
          created_by?: string
          credit_card_account_id?: string
          id?: string
          is_reversal?: boolean
          memo?: string | null
          owner_id?: string
          project_id?: string | null
          reconciled?: boolean
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reference_number?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          status?: string
          transaction_date?: string
          transaction_type?: string
          updated_at?: string
          updated_by?: string | null
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_cards_reversed_by_id_fkey"
            columns: ["reversed_by_id"]
            isOneToOne: false
            referencedRelation: "credit_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_cards_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "credit_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_cards_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_card_settings: {
        Row: {
          card_type: string
          company_name: string
          created_at: string | null
          created_by: string | null
          dashboard_type: string
          enabled: boolean | null
          id: string
          updated_at: string | null
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_type: string
          company_name: string
          created_at?: string | null
          created_by?: string | null
          dashboard_type: string
          enabled?: boolean | null
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          user_id: string
        }
        Update: {
          card_type?: string
          company_name?: string
          created_at?: string | null
          created_by?: string | null
          dashboard_type?: string
          enabled?: boolean | null
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_card_settings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_card_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_attachments: {
        Row: {
          content_type: string | null
          created_at: string | null
          created_by: string | null
          deposit_id: string
          file_name: string
          file_path: string
          file_size: number
          id: string
          updated_at: string | null
          updated_by: string | null
          uploaded_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          deposit_id: string
          file_name: string
          file_path: string
          file_size: number
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          deposit_id?: string
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deposit_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_attachments_deposit_id_fkey"
            columns: ["deposit_id"]
            isOneToOne: false
            referencedRelation: "deposits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_attachments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_lines: {
        Row: {
          account_id: string | null
          amount: number
          cost_code_id: string | null
          created_at: string
          created_by: string | null
          deposit_id: string
          id: string
          is_reversal: boolean
          line_number: number
          line_type: string
          lot_id: string | null
          memo: string | null
          owner_id: string
          project_id: string | null
          reverses_line_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          deposit_id: string
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type: string
          lot_id?: string | null
          memo?: string | null
          owner_id: string
          project_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          deposit_id?: string
          id?: string
          is_reversal?: boolean
          line_number?: number
          line_type?: string
          lot_id?: string | null
          memo?: string | null
          owner_id?: string
          project_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deposit_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_lines_deposit_id_fkey"
            columns: ["deposit_id"]
            isOneToOne: false
            referencedRelation: "deposits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_lines_reverses_line_id_fkey"
            columns: ["reverses_line_id"]
            isOneToOne: false
            referencedRelation: "deposit_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      deposits: {
        Row: {
          account_number: string | null
          amount: number
          bank_account_id: string
          bank_name: string | null
          check_number: string | null
          company_address: string | null
          company_city_state: string | null
          company_id: string | null
          company_name: string | null
          correction_reason: string | null
          created_at: string
          created_by: string
          deposit_date: string
          id: string
          is_reversal: boolean
          memo: string | null
          multi_entry_batch_id: string | null
          owner_id: string
          project_id: string | null
          reconciled: boolean
          reconciliation_date: string | null
          reconciliation_id: string | null
          reversed_at: string | null
          reversed_by_id: string | null
          reverses_id: string | null
          routing_number: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_number?: string | null
          amount?: number
          bank_account_id: string
          bank_name?: string | null
          check_number?: string | null
          company_address?: string | null
          company_city_state?: string | null
          company_id?: string | null
          company_name?: string | null
          correction_reason?: string | null
          created_at?: string
          created_by: string
          deposit_date?: string
          id?: string
          is_reversal?: boolean
          memo?: string | null
          multi_entry_batch_id?: string | null
          owner_id: string
          project_id?: string | null
          reconciled?: boolean
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          routing_number?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_number?: string | null
          amount?: number
          bank_account_id?: string
          bank_name?: string | null
          check_number?: string | null
          company_address?: string | null
          company_city_state?: string | null
          company_id?: string | null
          company_name?: string | null
          correction_reason?: string | null
          created_at?: string
          created_by?: string
          deposit_date?: string
          id?: string
          is_reversal?: boolean
          memo?: string | null
          multi_entry_batch_id?: string | null
          owner_id?: string
          project_id?: string | null
          reconciled?: boolean
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          routing_number?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deposits_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposits_reversed_by_id_fkey"
            columns: ["reversed_by_id"]
            isOneToOne: false
            referencedRelation: "deposits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposits_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "deposits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposits_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      drawing_sheet_versions: {
        Row: {
          created_by: string | null
          file_path: string
          id: string
          image_path: string | null
          page_index: number | null
          project_id: string
          set_name: string | null
          sheet_id: string
          title: string | null
          updated_at: string
          updated_by: string | null
          uploaded_at: string
          uploaded_by: string | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          file_path: string
          id?: string
          image_path?: string | null
          page_index?: number | null
          project_id: string
          set_name?: string | null
          sheet_id: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by?: string | null
          version_number: number
        }
        Update: {
          created_by?: string | null
          file_path?: string
          id?: string
          image_path?: string | null
          page_index?: number | null
          project_id?: string
          set_name?: string | null
          sheet_id?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "drawing_sheet_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drawing_sheet_versions_sheet_id_fkey"
            columns: ["sheet_id"]
            isOneToOne: false
            referencedRelation: "drawing_sheets"
            referencedColumns: ["id"]
          },
        ]
      }
      drawing_sheets: {
        Row: {
          created_at: string
          created_by: string | null
          current_version: number
          discipline: string
          id: string
          project_id: string
          sheet_key: string
          sheet_number: string
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          current_version?: number
          discipline?: string
          id?: string
          project_id: string
          sheet_key: string
          sheet_number: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_version?: number
          discipline?: string
          id?: string
          project_id?: string
          sheet_key?: string
          sheet_number?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drawing_sheets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      issue_files: {
        Row: {
          created_by: string | null
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          id: string
          issue_id: string
          updated_by: string | null
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          issue_id: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          created_by?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          issue_id?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "issue_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issue_files_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "company_issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issue_files_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          correction_reason: string | null
          created_at: string
          created_by: string | null
          description: string | null
          entry_date: string
          id: string
          is_reversal: boolean
          owner_id: string
          posted_at: string | null
          reversed_at: string | null
          reversed_by_id: string | null
          reverses_id: string | null
          source_id: string
          source_type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          correction_reason?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          entry_date?: string
          id?: string
          is_reversal?: boolean
          owner_id: string
          posted_at?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          source_id: string
          source_type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          correction_reason?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          entry_date?: string
          id?: string
          is_reversal?: boolean
          owner_id?: string
          posted_at?: string | null
          reversed_at?: string | null
          reversed_by_id?: string | null
          reverses_id?: string | null
          source_id?: string
          source_type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_reversed_by_id_fkey"
            columns: ["reversed_by_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entry_attachments: {
        Row: {
          content_type: string | null
          created_at: string | null
          created_by: string | null
          file_name: string
          file_path: string
          file_size: number
          id: string
          journal_entry_id: string
          updated_at: string | null
          updated_by: string | null
          uploaded_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          file_name: string
          file_path: string
          file_size: number
          id?: string
          journal_entry_id: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          content_type?: string | null
          created_at?: string | null
          created_by?: string | null
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          journal_entry_id?: string
          updated_at?: string | null
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_attachments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_attachments_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_attachments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entry_lines: {
        Row: {
          account_id: string
          cost_code_id: string | null
          created_at: string
          created_by: string | null
          credit: number
          debit: number
          id: string
          is_reversal: boolean
          journal_entry_id: string
          line_number: number
          lot_id: string | null
          memo: string | null
          owner_id: string
          project_id: string | null
          reconciled: boolean | null
          reconciliation_date: string | null
          reconciliation_id: string | null
          reverses_line_id: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          credit?: number
          debit?: number
          id?: string
          is_reversal?: boolean
          journal_entry_id: string
          line_number?: number
          lot_id?: string | null
          memo?: string | null
          owner_id: string
          project_id?: string | null
          reconciled?: boolean | null
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          credit?: number
          debit?: number
          id?: string
          is_reversal?: boolean
          journal_entry_id?: string
          line_number?: number
          lot_id?: string | null
          memo?: string | null
          owner_id?: string
          project_id?: string | null
          reconciled?: boolean | null
          reconciliation_date?: string | null
          reconciliation_id?: string | null
          reverses_line_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_reconciliation_id_fkey"
            columns: ["reconciliation_id"]
            isOneToOne: false
            referencedRelation: "bank_reconciliations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_reverses_line_id_fkey"
            columns: ["reverses_line_id"]
            isOneToOne: false
            referencedRelation: "journal_entry_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_companies: {
        Row: {
          address: string | null
          company_name: string
          company_type: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          insurance_verified: boolean | null
          lat: number | null
          license_numbers: string[] | null
          lng: number | null
          message_count: number | null
          phone_number: string | null
          rating: number | null
          review_count: number | null
          service_areas: string[] | null
          source: string | null
          updated_at: string
          updated_by: string | null
          user_id: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_name: string
          company_type: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          insurance_verified?: boolean | null
          lat?: number | null
          license_numbers?: string[] | null
          lng?: number | null
          message_count?: number | null
          phone_number?: string | null
          rating?: number | null
          review_count?: number | null
          service_areas?: string[] | null
          source?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          website?: string | null
        }
        Update: {
          address?: string | null
          company_name?: string
          company_type?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          insurance_verified?: boolean | null
          lat?: number | null
          license_numbers?: string[] | null
          lng?: number | null
          message_count?: number | null
          phone_number?: string | null
          rating?: number | null
          review_count?: number | null
          service_areas?: string[] | null
          source?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_companies_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_companies_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_company_representatives: {
        Row: {
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          marketplace_company_id: string
          phone_number: string | null
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          first_name: string
          id?: string
          last_name: string
          marketplace_company_id: string
          phone_number?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          marketplace_company_id?: string
          phone_number?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_company_representatives_marketplace_company_id_fkey"
            columns: ["marketplace_company_id"]
            isOneToOne: false
            referencedRelation: "marketplace_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_distance_cache: {
        Row: {
          calculated_at: string | null
          company_id: string | null
          distance_miles: number | null
          id: string
          origin_address: string
          origin_lat: number
          origin_lng: number
        }
        ComputedFields: never
        Insert: {
          calculated_at?: string | null
          company_id?: string | null
          distance_miles?: number | null
          id?: string
          origin_address: string
          origin_lat: number
          origin_lng: number
        }
        Update: {
          calculated_at?: string | null
          company_id?: string | null
          distance_miles?: number | null
          id?: string
          origin_address?: string
          origin_lat?: number
          origin_lng?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_distance_cache_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "marketplace_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_messages: {
        Row: {
          created_at: string | null
          id: string
          marketplace_company_id: string
          message: string
          recipient_email: string | null
          response_method: string
          sender_email: string | null
          sender_name: string
          sender_phone: string | null
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          marketplace_company_id: string
          message: string
          recipient_email?: string | null
          response_method: string
          sender_email?: string | null
          sender_name: string
          sender_phone?: string | null
          sent_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          marketplace_company_id?: string
          message?: string
          recipient_email?: string | null
          response_method?: string
          sender_email?: string | null
          sender_name?: string
          sender_phone?: string | null
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_messages_marketplace_company_id_fkey"
            columns: ["marketplace_company_id"]
            isOneToOne: false
            referencedRelation: "marketplace_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_subscriptions: {
        Row: {
          allowed_service_areas: string[] | null
          created_at: string | null
          created_by: string | null
          current_period_end: string | null
          current_period_start: string | null
          id: string
          max_radius_miles: number
          owner_id: string
          status: string
          stripe_subscription_id: string | null
          tier: string
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allowed_service_areas?: string[] | null
          created_at?: string | null
          created_by?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          max_radius_miles?: number
          owner_id: string
          status?: string
          stripe_subscription_id?: string | null
          tier?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          allowed_service_areas?: string[] | null
          created_at?: string | null
          created_by?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          max_radius_miles?: number
          owner_id?: string
          status?: string
          stripe_subscription_id?: string | null
          tier?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_subscriptions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_subscriptions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_progress: {
        Row: {
          chart_of_accounts_imported: boolean
          companies_added: boolean
          company_profile_completed: boolean
          cost_codes_imported: boolean
          created_at: string
          dismissed: boolean
          email_verified: boolean
          employees_invited: boolean
          first_project_created: boolean
          home_builder_id: string
          id: string
          updated_at: string
          welcome_confirmed: boolean
        }
        ComputedFields: never
        Insert: {
          chart_of_accounts_imported?: boolean
          companies_added?: boolean
          company_profile_completed?: boolean
          cost_codes_imported?: boolean
          created_at?: string
          dismissed?: boolean
          email_verified?: boolean
          employees_invited?: boolean
          first_project_created?: boolean
          home_builder_id: string
          id?: string
          updated_at?: string
          welcome_confirmed?: boolean
        }
        Update: {
          chart_of_accounts_imported?: boolean
          companies_added?: boolean
          company_profile_completed?: boolean
          cost_codes_imported?: boolean
          created_at?: string
          dismissed?: boolean
          email_verified?: boolean
          employees_invited?: boolean
          first_project_created?: boolean
          home_builder_id?: string
          id?: string
          updated_at?: string
          welcome_confirmed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_progress_home_builder_id_fkey"
            columns: ["home_builder_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_bill_lines: {
        Row: {
          account_id: string | null
          account_name: string | null
          amount: number
          cost_code_id: string | null
          cost_code_name: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          line_number: number
          line_type: string
          lot_id: string | null
          memo: string | null
          owner_id: string
          pending_upload_id: string
          po_assignment: string | null
          po_reference: string | null
          project_id: string | null
          project_name: string | null
          purchase_order_id: string | null
          purchase_order_line_id: string | null
          quantity: number | null
          unit_cost: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          account_name?: string | null
          amount?: number
          cost_code_id?: string | null
          cost_code_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          line_number?: number
          line_type: string
          lot_id?: string | null
          memo?: string | null
          owner_id: string
          pending_upload_id: string
          po_assignment?: string | null
          po_reference?: string | null
          project_id?: string | null
          project_name?: string | null
          purchase_order_id?: string | null
          purchase_order_line_id?: string | null
          quantity?: number | null
          unit_cost?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string | null
          account_name?: string | null
          amount?: number
          cost_code_id?: string | null
          cost_code_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          line_number?: number
          line_type?: string
          lot_id?: string | null
          memo?: string | null
          owner_id?: string
          pending_upload_id?: string
          po_assignment?: string | null
          po_reference?: string | null
          project_id?: string | null
          project_name?: string | null
          purchase_order_id?: string | null
          purchase_order_line_id?: string | null
          quantity?: number | null
          unit_cost?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pending_bill_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_pending_upload_id_fkey"
            columns: ["pending_upload_id"]
            isOneToOne: false
            referencedRelation: "pending_bill_uploads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "project_purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_purchase_order_line_id_fkey"
            columns: ["purchase_order_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_bill_uploads: {
        Row: {
          content_type: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          extracted_data: Json | null
          file_name: string
          file_path: string
          file_size: number
          id: string
          owner_id: string
          paid_with_account_id: string | null
          project_id: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          updated_by: string | null
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          extracted_data?: Json | null
          file_name: string
          file_path: string
          file_size: number
          id?: string
          owner_id: string
          paid_with_account_id?: string | null
          project_id?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          uploaded_by: string
        }
        Update: {
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          extracted_data?: Json | null
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          owner_id?: string
          paid_with_account_id?: string | null
          project_id?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_bill_uploads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_uploads_paid_with_account_id_fkey"
            columns: ["paid_with_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_uploads_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_bill_uploads_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_insurance_uploads: {
        Row: {
          company_id: string
          content_type: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          extracted_data: Json | null
          file_name: string
          file_path: string
          file_size: number
          id: string
          owner_id: string
          status: string
          updated_at: string
          updated_by: string | null
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          extracted_data?: Json | null
          file_name: string
          file_path: string
          file_size: number
          id?: string
          owner_id: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          uploaded_by: string
        }
        Update: {
          company_id?: string
          content_type?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          extracted_data?: Json | null
          file_name?: string
          file_path?: string
          file_size?: number
          id?: string
          owner_id?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_insurance_uploads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_insurance_uploads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_insurance_uploads_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_access_exclusions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_access_exclusions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_account_exclusions: {
        Row: {
          account_id: string
          created_at: string
          id: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          project_id: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_account_exclusions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_account_exclusions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_account_overrides: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          display_name: string
          id: string
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          display_name: string
          id?: string
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          display_name?: string
          id?: string
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_account_overrides_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_account_overrides_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_account_reconcile_settings: {
        Row: {
          account_id: string
          created_at: string
          project_id: string
          reconcile: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          project_id: string
          reconcile: boolean
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          project_id?: string
          reconcile?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_account_reconcile_settings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_account_reconcile_settings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_bid_packages: {
        Row: {
          cost_code_id: string
          created_at: string
          created_by: string | null
          due_date: string | null
          files: string[] | null
          id: string
          name: string
          project_id: string
          reminder_date: string | null
          reminder_day_of_week: number | null
          sent_on: string | null
          specifications: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cost_code_id: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          files?: string[] | null
          id?: string
          name: string
          project_id: string
          reminder_date?: string | null
          reminder_day_of_week?: number | null
          sent_on?: string | null
          specifications?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cost_code_id?: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          files?: string[] | null
          id?: string
          name?: string
          project_id?: string
          reminder_date?: string | null
          reminder_day_of_week?: number | null
          sent_on?: string | null
          specifications?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_bid_packages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_bid_packages_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_bidding_bid_packages_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_bidding_bid_packages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_bids: {
        Row: {
          bid_acknowledged_by: string | null
          bid_package_id: string
          bid_status: string | null
          company_id: string
          created_at: string
          created_by: string | null
          due_date: string | null
          email_sent_at: string | null
          id: string
          price: number | null
          proposals: string[] | null
          reminder_date: string | null
          reminder_sent_at: string | null
          submitted_late: boolean | null
          updated_at: string
          updated_by: string | null
          will_bid_acknowledged_by: string | null
          will_bid_at: string | null
        }
        ComputedFields: never
        Insert: {
          bid_acknowledged_by?: string | null
          bid_package_id: string
          bid_status?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          email_sent_at?: string | null
          id?: string
          price?: number | null
          proposals?: string[] | null
          reminder_date?: string | null
          reminder_sent_at?: string | null
          submitted_late?: boolean | null
          updated_at?: string
          updated_by?: string | null
          will_bid_acknowledged_by?: string | null
          will_bid_at?: string | null
        }
        Update: {
          bid_acknowledged_by?: string | null
          bid_package_id?: string
          bid_status?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          email_sent_at?: string | null
          id?: string
          price?: number | null
          proposals?: string[] | null
          reminder_date?: string | null
          reminder_sent_at?: string | null
          submitted_late?: boolean | null
          updated_at?: string
          updated_by?: string | null
          will_bid_acknowledged_by?: string | null
          will_bid_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_bidding_bid_package_companies_bid_package_id_fkey"
            columns: ["bid_package_id"]
            isOneToOne: false
            referencedRelation: "project_bid_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_bidding_bid_package_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_bids_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_bids_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_budget_manual_lines: {
        Row: {
          cost_code_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          notes: string | null
          owner_id: string
          project_id: string
          quantity: number
          sort_order: number
          unit_of_measure: string | null
          unit_price: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          cost_code_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          notes?: string | null
          owner_id: string
          project_id: string
          quantity?: number
          sort_order?: number
          unit_of_measure?: string | null
          unit_price?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cost_code_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          notes?: string | null
          owner_id?: string
          project_id?: string
          quantity?: number
          sort_order?: number
          unit_of_measure?: string | null
          unit_price?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_budget_manual_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budget_manual_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budget_manual_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budget_manual_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_budgets: {
        Row: {
          actual_amount: number | null
          bid_allocation_mode: string | null
          budget_source: string | null
          comment: string | null
          cost_code_id: string
          created_at: string
          created_by: string | null
          historical_lot_id: string | null
          historical_project_id: string | null
          id: string
          lot_id: string | null
          manual_allocation_mode: string | null
          po_allocation_mode: string | null
          project_id: string
          quantity: number | null
          selected_bid_id: string | null
          unit_price: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          actual_amount?: number | null
          bid_allocation_mode?: string | null
          budget_source?: string | null
          comment?: string | null
          cost_code_id: string
          created_at?: string
          created_by?: string | null
          historical_lot_id?: string | null
          historical_project_id?: string | null
          id?: string
          lot_id?: string | null
          manual_allocation_mode?: string | null
          po_allocation_mode?: string | null
          project_id: string
          quantity?: number | null
          selected_bid_id?: string | null
          unit_price?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actual_amount?: number | null
          bid_allocation_mode?: string | null
          budget_source?: string | null
          comment?: string | null
          cost_code_id?: string
          created_at?: string
          created_by?: string | null
          historical_lot_id?: string | null
          historical_project_id?: string | null
          id?: string
          lot_id?: string | null
          manual_allocation_mode?: string | null
          po_allocation_mode?: string | null
          project_id?: string
          quantity?: number | null
          selected_bid_id?: string | null
          unit_price?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_budgets_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budgets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budgets_historical_lot_id_fkey"
            columns: ["historical_lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budgets_historical_project_id_fkey"
            columns: ["historical_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budgets_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budgets_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budgets_selected_bid_id_fkey"
            columns: ["selected_bid_id"]
            isOneToOne: false
            referencedRelation: "project_bids"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_budgets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_check_settings: {
        Row: {
          company_address: string | null
          company_city_state: string | null
          company_name: string | null
          created_at: string
          created_by: string | null
          id: string
          last_check_number: number | null
          owner_id: string
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_address?: string | null
          company_city_state?: string | null
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_check_number?: number | null
          owner_id: string
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_address?: string | null
          company_city_state?: string | null
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_check_number?: number | null
          owner_id?: string
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_check_settings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_check_settings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_check_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_default_bank_accounts: {
        Row: {
          account_id: string
          created_at: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          project_id: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_default_bank_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_default_bank_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_default_deposit_accounts: {
        Row: {
          account_id: string
          created_at: string
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          project_id: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_default_deposit_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_default_deposit_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_files: {
        Row: {
          created_by: string | null
          description: string | null
          file_size: number
          file_type: string
          filename: string
          id: string
          is_deleted: boolean
          is_linearized: boolean
          linearize_error: string | null
          mime_type: string
          original_filename: string
          project_id: string
          statement_account_id: string | null
          statement_date: string | null
          storage_path: string
          updated_at: string
          updated_by: string | null
          uploaded_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          description?: string | null
          file_size: number
          file_type: string
          filename: string
          id?: string
          is_deleted?: boolean
          is_linearized?: boolean
          linearize_error?: string | null
          mime_type: string
          original_filename: string
          project_id: string
          statement_account_id?: string | null
          statement_date?: string | null
          storage_path: string
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by: string
        }
        Update: {
          created_by?: string | null
          description?: string | null
          file_size?: number
          file_type?: string
          filename?: string
          id?: string
          is_deleted?: boolean
          is_linearized?: boolean
          linearize_error?: string | null
          mime_type?: string
          original_filename?: string
          project_id?: string
          statement_account_id?: string | null
          statement_date?: string | null
          storage_path?: string
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_files_statement_account_id_fkey"
            columns: ["statement_account_id"]
            isOneToOne: false
            referencedRelation: "project_statement_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_files_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_folder_access_grants: {
        Row: {
          created_at: string
          created_by: string | null
          folder_path: string
          granted_by: string
          id: string
          project_id: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          folder_path: string
          granted_by: string
          id?: string
          project_id: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          folder_path?: string
          granted_by?: string
          id?: string
          project_id?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_folder_access_grants_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_folder_access_grants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_folder_access_grants_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_folder_locks: {
        Row: {
          created_at: string
          folder_path: string
          id: string
          locked_by: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_path: string
          id?: string
          locked_by: string
          project_id: string
        }
        Update: {
          created_at?: string
          folder_path?: string
          id?: string
          locked_by?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_folder_locks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_folders: {
        Row: {
          created_at: string
          created_by: string
          folder_name: string
          folder_path: string
          id: string
          parent_path: string | null
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          folder_name: string
          folder_path: string
          id?: string
          parent_path?: string | null
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          folder_name?: string
          folder_path?: string
          id?: string
          parent_path?: string | null
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_project_folders_project_id"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_folders_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_lots: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          lot_name: string | null
          lot_number: number
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          lot_name?: string | null
          lot_number: number
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          lot_name?: string | null
          lot_number?: number
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_lots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_lots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_lots_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_notification_recipients: {
        Row: {
          created_at: string
          is_primary_accounting: boolean
          is_primary_bid: boolean
          is_primary_bid_submitted: boolean
          is_primary_po: boolean
          is_primary_schedule: boolean
          project_id: string
          receive_accounting: boolean
          receive_bid: boolean
          receive_bid_submitted: boolean
          receive_po: boolean
          receive_schedule: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_primary_accounting?: boolean
          is_primary_bid?: boolean
          is_primary_bid_submitted?: boolean
          is_primary_po?: boolean
          is_primary_schedule?: boolean
          project_id: string
          receive_accounting?: boolean
          receive_bid?: boolean
          receive_bid_submitted?: boolean
          receive_po?: boolean
          receive_schedule?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          is_primary_accounting?: boolean
          is_primary_bid?: boolean
          is_primary_bid_submitted?: boolean
          is_primary_po?: boolean
          is_primary_schedule?: boolean
          project_id?: string
          receive_accounting?: boolean
          receive_bid?: boolean
          receive_bid_submitted?: boolean
          receive_po?: boolean
          receive_schedule?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_notification_recipients_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_photos: {
        Row: {
          created_by: string | null
          description: string | null
          id: string
          project_id: string
          updated_by: string | null
          uploaded_at: string
          uploaded_by: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          description?: string | null
          id?: string
          project_id: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by: string
          url: string
        }
        Update: {
          created_by?: string | null
          description?: string | null
          id?: string
          project_id?: string
          updated_by?: string | null
          uploaded_at?: string
          uploaded_by?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_photos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_photos_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_photos_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_po_counters: {
        Row: {
          created_at: string | null
          current_number: number
          project_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          current_number?: number
          project_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          current_number?: number
          project_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_po_counters_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_purchase_orders: {
        Row: {
          bid_package_id: string | null
          company_id: string
          cost_code_id: string | null
          created_at: string
          created_by: string
          custom_message: string | null
          extra: boolean
          files: Json | null
          first_sent_at: string | null
          id: string
          lot_id: string | null
          notes: string | null
          po_number: string | null
          project_id: string
          send_count: number
          sent_at: string | null
          status: string
          total_amount: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bid_package_id?: string | null
          company_id: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string
          custom_message?: string | null
          extra?: boolean
          files?: Json | null
          first_sent_at?: string | null
          id?: string
          lot_id?: string | null
          notes?: string | null
          po_number?: string | null
          project_id: string
          send_count?: number
          sent_at?: string | null
          status?: string
          total_amount?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bid_package_id?: string | null
          company_id?: string
          cost_code_id?: string | null
          created_at?: string
          created_by?: string
          custom_message?: string | null
          extra?: boolean
          files?: Json | null
          first_sent_at?: string | null
          id?: string
          lot_id?: string | null
          notes?: string | null
          po_number?: string | null
          project_id?: string
          send_count?: number
          sent_at?: string | null
          status?: string
          total_amount?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_purchase_orders_bid_package_id_fkey"
            columns: ["bid_package_id"]
            isOneToOne: false
            referencedRelation: "project_bid_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_purchase_orders_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_purchase_orders_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_schedule_tasks: {
        Row: {
          confirmed: boolean | null
          created_at: string
          created_by: string | null
          duration: number
          end_date: string
          hierarchy_number: string | null
          id: string
          notes: string | null
          predecessor: Json | null
          progress: number | null
          project_id: string
          resources: string | null
          start_date: string
          task_name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          confirmed?: boolean | null
          created_at?: string
          created_by?: string | null
          duration?: number
          end_date: string
          hierarchy_number?: string | null
          id?: string
          notes?: string | null
          predecessor?: Json | null
          progress?: number | null
          project_id: string
          resources?: string | null
          start_date: string
          task_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          confirmed?: boolean | null
          created_at?: string
          created_by?: string | null
          duration?: number
          end_date?: string
          hierarchy_number?: string | null
          id?: string
          notes?: string | null
          predecessor?: Json | null
          progress?: number | null
          project_id?: string
          resources?: string | null
          start_date?: string
          task_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_schedule_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_schedule_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_schedule_tasks_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      project_statement_accounts: {
        Row: {
          account_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          project_id: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          project_id: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          project_id?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_statement_accounts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_statement_accounts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          accounting_manager: string | null
          accounting_software: string | null
          address: string
          apartments_enabled: boolean
          budget_lock_notes: string | null
          budget_locked: boolean | null
          budget_locked_at: string | null
          budget_locked_by: string | null
          construction_manager: string | null
          created_at: string
          created_by: string | null
          display_order: number | null
          id: string
          last_schedule_published_at: string | null
          owner_id: string
          qb_closed_books_date: string | null
          qb_invoices_approved_date: string | null
          qb_invoices_paid_date: string | null
          qb_last_reconciliation_date: string | null
          region: string | null
          show_in_cash_position: boolean
          status: string
          total_lots: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          accounting_manager?: string | null
          accounting_software?: string | null
          address: string
          apartments_enabled?: boolean
          budget_lock_notes?: string | null
          budget_locked?: boolean | null
          budget_locked_at?: string | null
          budget_locked_by?: string | null
          construction_manager?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number | null
          id?: string
          last_schedule_published_at?: string | null
          owner_id: string
          qb_closed_books_date?: string | null
          qb_invoices_approved_date?: string | null
          qb_invoices_paid_date?: string | null
          qb_last_reconciliation_date?: string | null
          region?: string | null
          show_in_cash_position?: boolean
          status: string
          total_lots?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          accounting_manager?: string | null
          accounting_software?: string | null
          address?: string
          apartments_enabled?: boolean
          budget_lock_notes?: string | null
          budget_locked?: boolean | null
          budget_locked_at?: string | null
          budget_locked_by?: string | null
          construction_manager?: string | null
          created_at?: string
          created_by?: string | null
          display_order?: number | null
          id?: string
          last_schedule_published_at?: string | null
          owner_id?: string
          qb_closed_books_date?: string | null
          qb_invoices_approved_date?: string | null
          qb_invoices_paid_date?: string | null
          qb_last_reconciliation_date?: string | null
          region?: string | null
          show_in_cash_position?: boolean
          status?: string
          total_lots?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_projects_manager_user"
            columns: ["construction_manager"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_lines: {
        Row: {
          amount: number
          cost_code_id: string | null
          created_at: string
          description: string | null
          extra: boolean
          id: string
          line_number: number
          purchase_order_id: string
          quantity: number
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          description?: string | null
          extra?: boolean
          id?: string
          line_number?: number
          purchase_order_id: string
          quantity?: number
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          description?: string | null
          extra?: boolean
          id?: string
          line_number?: number
          purchase_order_id?: string
          quantity?: number
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "project_purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_transaction_lines: {
        Row: {
          account_id: string | null
          amount: number
          cost_code_id: string | null
          created_at: string
          created_by: string | null
          id: string
          line_number: number
          line_type: string
          lot_id: string | null
          memo: string | null
          owner_id: string
          project_id: string | null
          quantity: number
          recurring_transaction_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          line_number?: number
          line_type?: string
          lot_id?: string | null
          memo?: string | null
          owner_id: string
          project_id?: string | null
          quantity?: number
          recurring_transaction_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          line_number?: number
          line_type?: string
          lot_id?: string | null
          memo?: string | null
          owner_id?: string
          project_id?: string | null
          quantity?: number
          recurring_transaction_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transaction_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transaction_lines_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transaction_lines_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transaction_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "project_lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transaction_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transaction_lines_recurring_transaction_id_fkey"
            columns: ["recurring_transaction_id"]
            isOneToOne: false
            referencedRelation: "recurring_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transaction_lines_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_transactions: {
        Row: {
          auto_enter: boolean
          created_at: string
          created_by: string | null
          end_date: string | null
          frequency: string
          id: string
          is_active: boolean
          name: string
          next_date: string
          owner_id: string
          project_id: string | null
          template_data: NonNullable<Json>
          transaction_type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          auto_enter?: boolean
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          name: string
          next_date: string
          owner_id: string
          project_id?: string | null
          template_data?: NonNullable<Json>
          transaction_type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_enter?: boolean
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          name?: string
          next_date?: string
          owner_id?: string
          project_id?: string | null
          template_data?: NonNullable<Json>
          transaction_type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transactions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_transactions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      report_email_log: {
        Row: {
          home_builder_id: string | null
          id: string
          project_id: string | null
          recipients: string | null
          sent_at: string
          sent_by: string
        }
        ComputedFields: never
        Insert: {
          home_builder_id?: string | null
          id?: string
          project_id?: string | null
          recipients?: string | null
          sent_at?: string
          sent_by: string
        }
        Update: {
          home_builder_id?: string | null
          id?: string
          project_id?: string | null
          recipients?: string | null
          sent_at?: string
          sent_by?: string
        }
        Relationships: []
      }
      shared_links: {
        Row: {
          created_at: string
          created_by: string | null
          data: NonNullable<Json>
          expires_at: string
          id: string
          share_id: string
          share_type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data: NonNullable<Json>
          expires_at: string
          id?: string
          share_id: string
          share_type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          expires_at?: string
          id?: string
          share_id?: string
          share_type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shared_links_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          created_at: string
          data: Json | null
          event_type: string
          id: string
          stripe_event_id: string | null
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: Json | null
          event_type: string
          id?: string
          stripe_event_id?: string | null
          subscription_id: string
        }
        Update: {
          created_at?: string
          data?: Json | null
          event_type?: string
          id?: string
          stripe_event_id?: string | null
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          billing_interval: string | null
          created_at: string
          created_by: string | null
          current_period_end: string | null
          current_period_start: string | null
          id: string
          owner_id: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          trial_ends_at: string | null
          updated_at: string
          updated_by: string | null
          user_count: number
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string | null
          created_at?: string
          created_by?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          owner_id: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          updated_by?: string | null
          user_count?: number
        }
        Update: {
          billing_interval?: string | null
          created_at?: string
          created_by?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          owner_id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          updated_by?: string | null
          user_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      takeoff_annotations: {
        Row: {
          annotation_type: string
          color: string | null
          created_at: string
          created_by: string | null
          geometry: NonNullable<Json>
          id: string
          label: string | null
          layer_name: string | null
          owner_id: string
          takeoff_item_id: string | null
          takeoff_sheet_id: string
          updated_at: string
          updated_by: string | null
          visible: boolean | null
        }
        ComputedFields: never
        Insert: {
          annotation_type: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          geometry: NonNullable<Json>
          id?: string
          label?: string | null
          layer_name?: string | null
          owner_id: string
          takeoff_item_id?: string | null
          takeoff_sheet_id: string
          updated_at?: string
          updated_by?: string | null
          visible?: boolean | null
        }
        Update: {
          annotation_type?: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          geometry?: NonNullable<Json>
          id?: string
          label?: string | null
          layer_name?: string | null
          owner_id?: string
          takeoff_item_id?: string | null
          takeoff_sheet_id?: string
          updated_at?: string
          updated_by?: string | null
          visible?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "takeoff_annotations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_annotations_takeoff_item_id_fkey"
            columns: ["takeoff_item_id"]
            isOneToOne: false
            referencedRelation: "takeoff_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_annotations_takeoff_sheet_id_fkey"
            columns: ["takeoff_sheet_id"]
            isOneToOne: false
            referencedRelation: "takeoff_sheets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_annotations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      takeoff_items: {
        Row: {
          category: string
          color: string | null
          cost_code_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          item_type: string
          notes: string | null
          owner_id: string
          quantity: number
          takeoff_sheet_id: string
          total_cost: number | null
          unit_of_measure: string | null
          unit_price: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          color?: string | null
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          item_type: string
          notes?: string | null
          owner_id: string
          quantity?: number
          takeoff_sheet_id: string
          total_cost?: never
          unit_of_measure?: string | null
          unit_price?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          color?: string | null
          cost_code_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          item_type?: string
          notes?: string | null
          owner_id?: string
          quantity?: number
          takeoff_sheet_id?: string
          total_cost?: never
          unit_of_measure?: string | null
          unit_price?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "takeoff_items_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_items_takeoff_sheet_id_fkey"
            columns: ["takeoff_sheet_id"]
            isOneToOne: false
            referencedRelation: "takeoff_sheets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      takeoff_project_estimate_items: {
        Row: {
          confidence: string | null
          cost_code_id: string | null
          cost_code_label: string | null
          created_at: string
          created_by: string | null
          id: string
          item_label: string | null
          notes: string | null
          owner_id: string
          quantity: number | null
          size: string | null
          source_sheet: string | null
          spec: NonNullable<Json>
          takeoff_project_id: string
          unit: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          confidence?: string | null
          cost_code_id?: string | null
          cost_code_label?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          item_label?: string | null
          notes?: string | null
          owner_id: string
          quantity?: number | null
          size?: string | null
          source_sheet?: string | null
          spec?: NonNullable<Json>
          takeoff_project_id: string
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          confidence?: string | null
          cost_code_id?: string | null
          cost_code_label?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          item_label?: string | null
          notes?: string | null
          owner_id?: string
          quantity?: number | null
          size?: string | null
          source_sheet?: string | null
          spec?: NonNullable<Json>
          takeoff_project_id?: string
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "takeoff_project_estimate_items_cost_code_id_fkey"
            columns: ["cost_code_id"]
            isOneToOne: false
            referencedRelation: "cost_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_project_estimate_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_project_estimate_items_takeoff_project_id_fkey"
            columns: ["takeoff_project_id"]
            isOneToOne: false
            referencedRelation: "takeoff_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_project_estimate_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      takeoff_project_profiles: {
        Row: {
          ai_confidence: Json | null
          area_schedule: NonNullable<Json>
          basement_sf: number | null
          basement_type: string | null
          bedrooms: number | null
          created_at: string
          created_by: string | null
          exterior_type: string | null
          footprint_length: number | null
          footprint_width: number | null
          foundation_type: string | null
          full_baths: number | null
          garage_bays: number | null
          garage_type: string | null
          half_baths: number | null
          heated_sf: number | null
          id: string
          owner_id: string
          raw_extraction: Json | null
          roof_pitches: NonNullable<Json>
          roof_type: string | null
          stories: number | null
          takeoff_project_id: string
          total_sf: number | null
          unheated_sf: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: Json | null
          area_schedule?: NonNullable<Json>
          basement_sf?: number | null
          basement_type?: string | null
          bedrooms?: number | null
          created_at?: string
          created_by?: string | null
          exterior_type?: string | null
          footprint_length?: number | null
          footprint_width?: number | null
          foundation_type?: string | null
          full_baths?: number | null
          garage_bays?: number | null
          garage_type?: string | null
          half_baths?: number | null
          heated_sf?: number | null
          id?: string
          owner_id: string
          raw_extraction?: Json | null
          roof_pitches?: NonNullable<Json>
          roof_type?: string | null
          stories?: number | null
          takeoff_project_id: string
          total_sf?: number | null
          unheated_sf?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_confidence?: Json | null
          area_schedule?: NonNullable<Json>
          basement_sf?: number | null
          basement_type?: string | null
          bedrooms?: number | null
          created_at?: string
          created_by?: string | null
          exterior_type?: string | null
          footprint_length?: number | null
          footprint_width?: number | null
          foundation_type?: string | null
          full_baths?: number | null
          garage_bays?: number | null
          garage_type?: string | null
          half_baths?: number | null
          heated_sf?: number | null
          id?: string
          owner_id?: string
          raw_extraction?: Json | null
          roof_pitches?: NonNullable<Json>
          roof_type?: string | null
          stories?: number | null
          takeoff_project_id?: string
          total_sf?: number | null
          unheated_sf?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "takeoff_project_profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_project_profiles_takeoff_project_id_fkey"
            columns: ["takeoff_project_id"]
            isOneToOne: true
            referencedRelation: "takeoff_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_project_profiles_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      takeoff_projects: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          owner_id: string
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          owner_id: string
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          owner_id?: string
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "takeoff_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_projects_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      takeoff_sheets: {
        Row: {
          ai_processing_height: number | null
          ai_processing_width: number | null
          created_at: string
          created_by: string | null
          drawing_scale: string | null
          file_name: string
          file_path: string
          id: string
          name: string
          owner_id: string
          page_number: number | null
          scale_ratio: number | null
          sheet_number: string | null
          sheet_title: string | null
          takeoff_project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          ai_processing_height?: number | null
          ai_processing_width?: number | null
          created_at?: string
          created_by?: string | null
          drawing_scale?: string | null
          file_name: string
          file_path: string
          id?: string
          name: string
          owner_id: string
          page_number?: number | null
          scale_ratio?: number | null
          sheet_number?: string | null
          sheet_title?: string | null
          takeoff_project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_processing_height?: number | null
          ai_processing_width?: number | null
          created_at?: string
          created_by?: string | null
          drawing_scale?: string | null
          file_name?: string
          file_path?: string
          id?: string
          name?: string
          owner_id?: string
          page_number?: number | null
          scale_ratio?: number | null
          sheet_number?: string | null
          sheet_title?: string | null
          takeoff_project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "takeoff_sheets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_sheets_takeoff_project_id_fkey"
            columns: ["takeoff_project_id"]
            isOneToOne: false
            referencedRelation: "takeoff_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "takeoff_sheets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      template_content: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          owner_id: string
          template_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          owner_id: string
          template_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          owner_id?: string
          template_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "template_content_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_chat_messages: {
        Row: {
          created_at: string
          file_urls: string[] | null
          id: string
          is_deleted: boolean
          message_text: string | null
          read_at: string | null
          recipient_id: string
          sender_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_urls?: string[] | null
          id?: string
          is_deleted?: boolean
          message_text?: string | null
          read_at?: string | null
          recipient_id: string
          sender_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          file_urls?: string[] | null
          id?: string
          is_deleted?: boolean
          message_text?: string | null
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_notification_preferences: {
        Row: {
          browser_notifications_enabled: boolean
          can_access_accountant_dashboard: boolean | null
          can_access_accounting: boolean
          can_access_apartments: boolean
          can_access_employees: boolean
          can_access_estimate: boolean
          can_access_manage_bills: boolean
          can_access_marketplace: boolean
          can_access_owner_dashboard: boolean
          can_access_pm_dashboard: boolean
          can_access_reports: boolean
          can_access_templates: boolean
          can_access_transactions: boolean
          can_close_books: boolean
          can_connect_bank_accounts: boolean
          can_delete_bills: boolean
          can_delete_price_history: boolean
          can_edit_bills: boolean
          can_edit_projects: boolean
          can_edit_templates: boolean
          can_lock_budgets: boolean | null
          can_manage_project_employee_access: boolean
          can_reallocate: boolean
          can_undo_reconciliation: boolean
          created_at: string
          created_by: string | null
          dashboard_type: string
          id: string
          receive_bill_payment_alerts: boolean
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          browser_notifications_enabled?: boolean
          can_access_accountant_dashboard?: boolean | null
          can_access_accounting?: boolean
          can_access_apartments?: boolean
          can_access_employees?: boolean
          can_access_estimate?: boolean
          can_access_manage_bills?: boolean
          can_access_marketplace?: boolean
          can_access_owner_dashboard?: boolean
          can_access_pm_dashboard?: boolean
          can_access_reports?: boolean
          can_access_templates?: boolean
          can_access_transactions?: boolean
          can_close_books?: boolean
          can_connect_bank_accounts?: boolean
          can_delete_bills?: boolean
          can_delete_price_history?: boolean
          can_edit_bills?: boolean
          can_edit_projects?: boolean
          can_edit_templates?: boolean
          can_lock_budgets?: boolean | null
          can_manage_project_employee_access?: boolean
          can_reallocate?: boolean
          can_undo_reconciliation?: boolean
          created_at?: string
          created_by?: string | null
          dashboard_type?: string
          id?: string
          receive_bill_payment_alerts?: boolean
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          browser_notifications_enabled?: boolean
          can_access_accountant_dashboard?: boolean | null
          can_access_accounting?: boolean
          can_access_apartments?: boolean
          can_access_employees?: boolean
          can_access_estimate?: boolean
          can_access_manage_bills?: boolean
          can_access_marketplace?: boolean
          can_access_owner_dashboard?: boolean
          can_access_pm_dashboard?: boolean
          can_access_reports?: boolean
          can_access_templates?: boolean
          can_access_transactions?: boolean
          can_close_books?: boolean
          can_connect_bank_accounts?: boolean
          can_delete_bills?: boolean
          can_delete_price_history?: boolean
          can_edit_bills?: boolean
          can_edit_projects?: boolean
          can_edit_templates?: boolean
          can_lock_budgets?: boolean | null
          can_manage_project_employee_access?: boolean
          can_reallocate?: boolean
          can_undo_reconciliation?: boolean
          created_at?: string
          created_by?: string | null
          dashboard_type?: string
          id?: string
          receive_bill_payment_alerts?: boolean
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notification_preferences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_notification_preferences_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          access_revoked: boolean
          avatar_url: string | null
          company_name: string | null
          confirmed: boolean
          created_at: string
          email: string
          first_name: string | null
          home_builder_id: string | null
          hq_address: string | null
          hq_city: string | null
          hq_lat: number | null
          hq_lng: number | null
          hq_state: string | null
          hq_zip: string | null
          id: string
          last_active_at: string | null
          last_name: string | null
          pending_removal_at: string | null
          phone_number: string | null
          role: string
          updated_at: string
          user_type: string | null
        }
        ComputedFields: never
        Insert: {
          access_revoked?: boolean
          avatar_url?: string | null
          company_name?: string | null
          confirmed?: boolean
          created_at?: string
          email: string
          first_name?: string | null
          home_builder_id?: string | null
          hq_address?: string | null
          hq_city?: string | null
          hq_lat?: number | null
          hq_lng?: number | null
          hq_state?: string | null
          hq_zip?: string | null
          id?: string
          last_active_at?: string | null
          last_name?: string | null
          pending_removal_at?: string | null
          phone_number?: string | null
          role?: string
          updated_at?: string
          user_type?: string | null
        }
        Update: {
          access_revoked?: boolean
          avatar_url?: string | null
          company_name?: string | null
          confirmed?: boolean
          created_at?: string
          email?: string
          first_name?: string | null
          home_builder_id?: string | null
          hq_address?: string | null
          hq_city?: string | null
          hq_lat?: number | null
          hq_lng?: number | null
          hq_state?: string | null
          hq_zip?: string | null
          id?: string
          last_active_at?: string | null
          last_name?: string | null
          pending_removal_at?: string | null
          phone_number?: string | null
          role?: string
          updated_at?: string
          user_type?: string | null
        }
        Relationships: []
      }
      vendor_aliases: {
        Row: {
          alias: string
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          normalized_alias: string
          owner_id: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          alias: string
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          normalized_alias: string
          owner_id: string
          updated_by?: string | null
        }
        Update: {
          alias?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          normalized_alias?: string
          owner_id?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_aliases_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_aliases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_aliases_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_drawing_version: {
        Args: {
          _discipline: string
          _file_path: string
          _image_path: string
          _page_index: number
          _project_id: string
          _set_name: string
          _sheet_number: string
          _title: string
        }
        Returns: number
      }
      add_task_above_atomic: {
        Args: {
          duration_param?: number
          end_date_param: string
          predecessor_param?: Json
          progress_param?: number
          project_id_param: string
          resources_param?: string
          start_date_param: string
          target_hierarchy_param: string
          task_name_param: string
        }
        Returns: string
      }
      admin_get_builder_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          bill_count: number
          company_name: string
          days_since_signup: number
          email: string
          id: string
          last_sign_in_at: string
          pending_upload_count: number
          project_count: number
          signup_date: string
        }[]
      }
      admin_get_platform_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_30d: number
          active_7d: number
          builder_users_source: string
          signups_30d: number
          signups_7d: number
          subcontractors_source: string
          total_builder_companies: number
          total_builder_users: number
          total_subcontractors: number
        }[]
      }
      admin_get_reengagement_queue: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          days_since_last_signin: number
          email: string
          first_name: string
          id: string
          last_name: string
          last_sign_in_at: string
          phone_number: string
          sign_in_count: number
          signup_date: string
        }[]
      }
      admin_get_signup_funnel: {
        Args: { end_date: string; start_date: string }
        Returns: {
          signup_count: number
          signup_date: string
          user_type: string
        }[]
      }
      admin_get_subcontractor_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          company_name: string
          days_since_signup: number
          email: string
          email_confirmed_at: string
          last_sign_in: string
          signup_date: string
        }[]
      }
      admin_list_builder_restrictions: {
        Args: Record<PropertyKey, never>
        Returns: {
          apartments: boolean
          builder_count: number
          company_name: string
          estimating: boolean
          marketplace: boolean
          templates: boolean
        }[]
      }
      admin_set_company_feature: {
        Args: {
          _company: string
          _enabled: boolean
          _feature: Database["public"]["Enums"]["gated_feature"]
        }
        Returns: undefined
      }
      approve_employee: { Args: { employee_id: string }; Returns: undefined }
      approve_pending_bill: {
        Args: {
          bill_date_param: string
          due_date_param?: string
          notes_param?: string
          pending_upload_id_param: string
          project_id_param: string
          reference_number_param?: string
          review_notes_param?: string
          terms_param?: string
          vendor_id_param: string
        }
        Returns: string
      }
      bulk_update_hierarchy_numbers: {
        Args: { updates: Json }
        Returns: number
      }
      calculate_distance_miles: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      can_access_project: { Args: { _project_id: string }; Returns: boolean }
      can_close_period: {
        Args: { check_date: string; check_project_id: string }
        Returns: {
          can_close: boolean
          reason: string
        }[]
      }
      claim_bill_note_mention: { Args: { _id: string }; Returns: boolean }
      create_project_task:
        | {
            Args: {
              duration_param?: number
              end_date_param: string
              hierarchy_number_param?: string
              predecessor_param?: string
              progress_param?: number
              project_id_param: string
              resources_param?: string
              start_date_param: string
              task_name_param: string
            }
            Returns: string
          }
        | {
            Args: {
              duration_param?: number
              end_date_param: string
              order_index_param?: number
              parent_id_param?: string
              predecessor_param?: string
              progress_param?: number
              project_id_param: string
              resources_param?: string
              start_date_param: string
              task_name_param: string
            }
            Returns: string
          }
      delete_bill_with_journal_entries: {
        Args: { bill_id_param: string }
        Returns: boolean
      }
      delete_check_with_journal_entries: {
        Args: { check_id_param: string }
        Returns: boolean
      }
      delete_consolidated_bill_payment: {
        Args: { bill_payment_id_param: string }
        Returns: boolean
      }
      delete_credit_card_with_journal_entries: {
        Args: { credit_card_id_param: string }
        Returns: boolean
      }
      delete_deposit_with_journal_entries: {
        Args: { deposit_id_param: string }
        Returns: boolean
      }
      delete_manual_journal_entry: {
        Args: { journal_entry_id_param: string }
        Returns: boolean
      }
      delete_pending_bill_upload: {
        Args: { upload_id_param: string }
        Returns: boolean
      }
      delete_project_task: { Args: { task_id_param: string }; Returns: boolean }
      extract_address_code: { Args: { address_text: string }; Returns: string }
      generate_po_number: { Args: { p_project_id: string }; Returns: string }
      get_approved_bills_due: { Args: { p_days: number }; Returns: number }
      get_bank_account_balances: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_id: string
          balance: number
          code: string
          is_default_bank: boolean
          name: string
        }[]
      }
      get_caller_tenant_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_conversation_unread_count: {
        Args: { other_user_id_param: string }
        Returns: number
      }
      get_current_user_company: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_user_home_builder_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_current_user_home_builder_info: {
        Args: Record<PropertyKey, never>
        Returns: {
          home_builder_id: string
          is_employee: boolean
        }[]
      }
      get_employee_activity_summary: {
        Args: { p_end_date?: string; p_start_date?: string }
        Returns: {
          avatar_url: string
          counts: Json
          email: string
          first_name: string
          last_action: string
          last_name: string
          role: string
          total_actions: number
          user_id: string
        }[]
      }
      get_my_company_features: {
        Args: Record<PropertyKey, never>
        Returns: {
          apartments: boolean
          estimating: boolean
          marketplace: boolean
          templates: boolean
        }[]
      }
      get_pending_employee_approvals: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          created_at: string
          email: string
          id: string
        }[]
      }
      get_project_cash_position: {
        Args: { p_days: number }
        Returns: {
          account_code: string
          account_id: string
          account_name: string
          address: string
          approved_due: number
          bank_balance: number
          project_id: string
        }[]
      }
      get_project_tasks: {
        Args: { project_id_param: string }
        Returns: {
          confirmed: boolean
          created_at: string
          duration: number
          end_date: string
          id: string
          order_index: number
          parent_id: string
          predecessor: string
          progress: number
          project_id: string
          resources: string
          start_date: string
          task_name: string
          updated_at: string
        }[]
      }
      get_reconciliation_defaults: {
        Args: { bank_account_id: string }
        Returns: {
          beginning_balance: number
          mode: string
          reconciliation_id: string
          source_completed_id: string
          statement_date: string
        }[]
      }
      get_user_role_and_home_builder: {
        Args: { user_id: string }
        Returns: {
          user_home_builder_id: string
          user_role: string
        }[]
      }
      get_users_last_sign_in: {
        Args: { user_ids: string[] }
        Returns: {
          last_sign_in_at: string
          user_id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      initialize_project_lots: {
        Args: { p_project_id: string }
        Returns: undefined
      }
      is_admin_app_session: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_period_closed: {
        Args: {
          check_date: string
          check_owner_id: string
          check_project_id: string
        }
        Returns: boolean
      }
      is_project_excluded_for_me: {
        Args: { _project_id: string }
        Returns: boolean
      }
      mark_conversation_as_read: {
        Args: { other_user_id_param: string }
        Returns: undefined
      }
      mark_message_as_read: {
        Args: { message_id_param: string }
        Returns: undefined
      }
      normalize_phone_number: { Args: { phone: string }; Returns: string }
      normalize_po_file_elem: {
        Args: { elem: Json; project_id: string }
        Returns: Json
      }
      recompute_bill_total: { Args: { _bill_id: string }; Returns: undefined }
      reject_pending_bill: {
        Args: { pending_upload_id_param: string; review_notes_param?: string }
        Returns: boolean
      }
      reorder_project_tasks: {
        Args: {
          new_order_index_param: number
          new_parent_id_param?: string
          project_id_param?: string
          task_id_param: string
        }
        Returns: boolean
      }
      reverse_bill_payment: {
        Args: { journal_entry_id_param: string }
        Returns: boolean
      }
      reverse_consolidated_bill_payment: {
        Args: { bill_payment_id_param: string }
        Returns: boolean
      }
      set_project_banking: {
        Args: {
          p_bank_account_row_id: string
          p_project_id: string
          p_show: boolean
        }
        Returns: undefined
      }
      sync_bid_budget: {
        Args: { _bid_id?: string; _project_id: string }
        Returns: undefined
      }
      sync_po_budget: {
        Args: { _cost_code_id?: string; _project_id: string }
        Returns: undefined
      }
      touch_last_active: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      update_approved_bill_atomic: {
        Args: {
          bill_date_param: string
          bill_id_param: string
          lines_param: Json
        }
        Returns: string
      }
      update_project_task:
        | {
            Args: {
              duration_param?: number
              end_date_param?: string
              hierarchy_number_param?: string
              id_param: string
              predecessor_param?: string
              progress_param?: number
              resources_param?: string
              start_date_param?: string
              task_name_param?: string
            }
            Returns: boolean
          }
        | {
            Args: {
              duration_param?: number
              end_date_param?: string
              id_param: string
              order_index_param?: number
              parent_id_param?: string
              predecessor_param?: string
              progress_param?: number
              resources_param?: string
              start_date_param?: string
              task_name_param?: string
            }
            Returns: boolean
          }
      update_project_task_by_number: {
        Args: {
          duration_param?: number
          end_date_param?: string
          order_index_param?: number
          parent_id_param?: string
          predecessor_param?: string
          progress_param?: number
          project_id_param: string
          resources_param?: string
          start_date_param?: string
          task_name_param?: string
          task_number_param: number
        }
        Returns: boolean
      }
      update_register_field: {
        Args: {
          p_expected: string
          p_field: string
          p_line_id: string
          p_source_id: string
          p_source_type: string
          p_value: string
        }
        Returns: undefined
      }
      update_transaction_category: {
        Args: {
          p_account_id?: string
          p_cost_code_id?: string
          p_line_id: string
          p_source_id: string
          p_source_type: string
        }
        Returns: undefined
      }
      users_in_same_company: {
        Args: { user1_id: string; user2_id: string }
        Returns: boolean
      }
    }
    Enums: {
      account_type: "asset" | "liability" | "equity" | "revenue" | "expense"
      app_role: "owner" | "accountant" | "employee" | "platform_admin"
      bill_line_type: "job_cost" | "expense"
      bill_status: "draft" | "posted" | "void" | "paid" | "reversed"
      gated_feature: "apartments" | "estimating" | "marketplace" | "templates"
      user_type: "home_builder" | "employee"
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
      account_type: ["asset", "liability", "equity", "revenue", "expense"],
      app_role: ["owner", "accountant", "employee", "platform_admin"],
      bill_line_type: ["job_cost", "expense"],
      bill_status: ["draft", "posted", "void", "paid", "reversed"],
      gated_feature: ["apartments", "estimating", "marketplace", "templates"],
      user_type: ["home_builder", "employee"],
    },
  },
} as const
