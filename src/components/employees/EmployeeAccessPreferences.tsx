import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useNotificationPreferences } from "@/hooks/useNotificationPreferences";
import { useCompanyFeatures } from "@/hooks/useCompanyFeatures";
import { useUserRole } from "@/hooks/useUserRole";

interface EmployeeAccessPreferencesProps {
  employeeId: string;
}

export function EmployeeAccessPreferences({ employeeId }: EmployeeAccessPreferencesProps) {
  const { preferences, updatePreferences, isLoading } = useNotificationPreferences(employeeId);
  const { features } = useCompanyFeatures();
  const { isOwner } = useUserRole();

  if (isLoading) {
    return (
      <div className="space-y-6 py-4">
        <div className="animate-pulse space-y-4">
          <div className="h-4 bg-muted rounded w-1/4"></div>
          <div className="h-10 bg-muted rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 py-4">
      {/* Accounting Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Accounting</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Manage accounting-related alerts and permissions
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-accounting" className="text-sm font-normal cursor-pointer">
                Access Accounting Menu
              </Label>
              <p className="text-xs text-muted-foreground">
                View and access the main accounting dashboard
              </p>
            </div>
            <Switch
              id="access-accounting"
              checked={preferences.can_access_accounting}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_accounting: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-manage-bills" className="text-sm font-normal cursor-pointer">
                Access Manage Bills
              </Label>
              <p className="text-xs text-muted-foreground">
                Review, approve, and manage bills
              </p>
            </div>
            <Switch
              id="access-manage-bills"
              checked={preferences.can_access_manage_bills}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_manage_bills: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-reports" className="text-sm font-normal cursor-pointer">
                Access Reports
              </Label>
              <p className="text-xs text-muted-foreground">
                View and generate financial reports
              </p>
            </div>
            <Switch
              id="access-reports"
              checked={preferences.can_access_reports}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_reports: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-transactions" className="text-sm font-normal cursor-pointer">
                Access Transactions
              </Label>
              <p className="text-xs text-muted-foreground">
                Create journal entries, write checks, make deposits, and reconcile accounts
              </p>
            </div>
            <Switch
              id="access-transactions"
              checked={preferences.can_access_transactions}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_transactions: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-close-books" className="text-sm font-normal cursor-pointer">
                Close the Books
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to close and reopen accounting periods for projects
              </p>
            </div>
            <Switch
              id="can-close-books"
              checked={preferences.can_close_books}
              onCheckedChange={(checked) => 
                updatePreferences({ can_close_books: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-edit-bills" className="text-sm font-normal cursor-pointer">
                Edit Invoices
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to edit invoices on the Rejected, Approved, and Paid tabs, including resending rejected invoices back to review
              </p>
            </div>
            <Switch
              id="can-edit-bills"
              checked={(preferences as any).can_edit_bills}
              onCheckedChange={(checked) =>
                updatePreferences({ can_edit_bills: checked } as any)
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-delete-bills" className="text-sm font-normal cursor-pointer">
                Delete Invoices
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to delete paid invoices that have not been cleared or locked
              </p>
            </div>
            <Switch
              id="can-delete-bills"
              checked={preferences.can_delete_bills}
              onCheckedChange={(checked) => 
                updatePreferences({ can_delete_bills: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-reallocate" className="text-sm font-normal cursor-pointer">
                Reallocations
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to reallocate a transaction's account or cost code after the period has been closed or reconciled (amount and date are not changed)
              </p>
            </div>
            <Switch
              id="can-reallocate"
              checked={(preferences as any).can_reallocate ?? false}
              onCheckedChange={(checked) =>
                updatePreferences({ can_reallocate: checked } as any)
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-undo-reconciliation" className="text-sm font-normal cursor-pointer">
                Undo Reconciliation
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to reverse completed bank reconciliations and make transactions editable again
              </p>
            </div>
            <Switch
              id="can-undo-reconciliation"
              checked={preferences.can_undo_reconciliation}
              onCheckedChange={(checked) => 
                updatePreferences({ can_undo_reconciliation: checked })
              }
            />
          </div>
        </div>
      </div>

      {/* Apartments Section */}
      {features.apartments && (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Apartments</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Control access to apartment pro forma analysis tools
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-apartments" className="text-sm font-normal cursor-pointer">
                Access Apartments
              </Label>
              <p className="text-xs text-muted-foreground">
                View and use apartment pro forma dashboard, inputs, income statement, and amortization schedule
              </p>
            </div>
            <Switch
              id="access-apartments"
              checked={(preferences as any).can_access_apartments ?? false}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_apartments: checked } as any)
              }
            />
          </div>
        </div>
      </div>
      )}

      {/* Banking Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Banking</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Control bank connections and Cash Position settings
          </p>
        </div>

        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-connect-banks" className="text-sm font-normal cursor-pointer">
                Manage Banking
              </Label>
              <p className="text-xs text-muted-foreground">
                Connect banks, link bank accounts to jobs, and choose which jobs show on Cash Position{!isOwner && " (only the owner can change this)"}
              </p>
            </div>
            <Switch
              id="can-connect-banks"
              checked={preferences.can_connect_bank_accounts ?? false}
              disabled={!isOwner}
              onCheckedChange={(checked) =>
                updatePreferences({ can_connect_bank_accounts: checked })
              }
            />
          </div>

        </div>
      </div>

      {/* Budgets Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Budgets</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Manage budget-related permissions
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-lock-budgets" className="text-sm font-normal cursor-pointer">
                Lock Budgets
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to lock and unlock project budgets to prevent changes
              </p>
            </div>
            <Switch
              id="can-lock-budgets"
              checked={preferences.can_lock_budgets}
              onCheckedChange={(checked) => 
                updatePreferences({ can_lock_budgets: checked })
              }
            />
          </div>
        </div>
      </div>

      {/* Cost Codes Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Cost Codes</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Manage cost code-related permissions
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-delete-price-history" className="text-sm font-normal cursor-pointer">
                Delete Price History
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to delete historical price entries from cost codes
              </p>
            </div>
            <Switch
              id="can-delete-price-history"
              checked={preferences.can_delete_price_history}
              onCheckedChange={(checked) => 
                updatePreferences({ can_delete_price_history: checked })
              }
            />
          </div>
        </div>
      </div>

      {/* Dashboards Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Dashboards</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Control which dashboard views this employee can access
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="accountant-dashboard" className="text-sm font-normal cursor-pointer">
                Accountant Dashboard
              </Label>
              <p className="text-xs text-muted-foreground">
                Access to the Accountant dashboard view for financial oversight
              </p>
            </div>
            <Switch
              id="accountant-dashboard"
              checked={preferences.can_access_accountant_dashboard}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_accountant_dashboard: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="owner-dashboard" className="text-sm font-normal cursor-pointer">
                Owner Dashboard
              </Label>
              <p className="text-xs text-muted-foreground">
                Access to the Owner dashboard view with job overview and financials
              </p>
            </div>
            <Switch
              id="owner-dashboard"
              checked={preferences.can_access_owner_dashboard}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_owner_dashboard: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="pm-dashboard" className="text-sm font-normal cursor-pointer">
                PM Dashboard
              </Label>
              <p className="text-xs text-muted-foreground">
                Access to the Project Manager dashboard view
              </p>
            </div>
            <Switch
              id="pm-dashboard"
              checked={preferences.can_access_pm_dashboard}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_pm_dashboard: checked })
              }
            />
          </div>
        </div>
      </div>

      {/* Employees Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Employees</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Manage employee directory access
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-employees" className="text-sm font-normal cursor-pointer">
                Access Employee Directory
              </Label>
              <p className="text-xs text-muted-foreground">
                View and access the employee directory to see other employees
              </p>
            </div>
            <Switch
              id="access-employees"
              checked={preferences.can_access_employees}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_employees: checked })
              }
            />
          </div>
        </div>
      </div>

      {/* Estimating Section */}
      {features.estimating && (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Estimating</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Manage access to project estimates
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-estimate" className="text-sm font-normal cursor-pointer">
                Access Estimate
              </Label>
              <p className="text-xs text-muted-foreground">
                View and access the project estimate page
              </p>
            </div>
            <Switch
              id="access-estimate"
              checked={preferences.can_access_estimate}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_estimate: checked })
              }
            />
          </div>
        </div>
      </div>
      )}

      {/* Marketplace Section */}
      {features.marketplace && (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Marketplace</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Control access to the vendor marketplace
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-marketplace" className="text-sm font-normal cursor-pointer">
                Access Marketplace
              </Label>
              <p className="text-xs text-muted-foreground">
                View and search the vendor marketplace to find contractors and suppliers
              </p>
            </div>
            <Switch
              id="access-marketplace"
              checked={preferences.can_access_marketplace}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_marketplace: checked })
              }
            />
          </div>
        </div>
      </div>
      )}

      {/* Projects Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Projects</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Manage project-related permissions
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-edit-projects" className="text-sm font-normal cursor-pointer">
                Edit Projects
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to edit project settings, manage lots, and update project details
              </p>
            </div>
            <Switch
              id="can-edit-projects"
              checked={preferences.can_edit_projects}
              onCheckedChange={(checked) => 
                updatePreferences({ can_edit_projects: checked })
              }
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="can-manage-project-employee-access" className="text-sm font-normal cursor-pointer">
                Manage Job Employee Access
              </Label>
              <p className="text-xs text-muted-foreground">
                Show the Employee Access tab in Edit Project to choose which employees can see each job
              </p>
            </div>
            <Switch
              id="can-manage-project-employee-access"
              checked={(preferences as any).can_manage_project_employee_access ?? false}
              onCheckedChange={(checked) =>
                updatePreferences({ can_manage_project_employee_access: checked } as any)
              }
            />
          </div>
        </div>
      </div>

      {/* Templates Section */}
      {features.templates && (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium">Templates</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Control access to document templates
          </p>
        </div>
        
        <div className="space-y-3 pl-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="access-templates" className="text-sm font-normal cursor-pointer">
                Access Templates
              </Label>
              <p className="text-xs text-muted-foreground">
                View and manage document templates like subcontractor agreements
              </p>
            </div>
            <Switch
              id="access-templates"
              checked={preferences.can_access_templates}
              onCheckedChange={(checked) => 
                updatePreferences({ can_access_templates: checked })
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5 flex-1">
              <Label htmlFor="edit-templates" className="text-sm font-normal cursor-pointer">
                Edit Templates
              </Label>
              <p className="text-xs text-muted-foreground">
                Ability to edit template boilerplate content (articles, exhibits, etc.)
              </p>
            </div>
            <Switch
              id="edit-templates"
              checked={preferences.can_edit_templates}
              onCheckedChange={(checked) => 
                updatePreferences({ can_edit_templates: checked })
              }
            />
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
