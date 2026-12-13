import {
  BarChart3, Building2, ClipboardList, Factory, FileText, Gavel, History, LayoutDashboard, Package, Receipt,
  Settings, ShoppingCart, Truck, Users, Wallet, Warehouse, type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/lib/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission: Permission;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  { label: "Overview", items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, permission: "dashboard.view" }] },
  {
    label: "Sales",
    items: [
      { href: "/tenders", label: "Tenders", icon: Gavel, permission: "tenders.view" },
      { href: "/quotations", label: "Quotations", icon: FileText, permission: "quotations.view" },
      { href: "/purchase-orders", label: "Customer POs", icon: ClipboardList, permission: "purchase_orders.view" },
      { href: "/customers", label: "Customers", icon: Building2, permission: "customers.view" },
    ],
  },
  {
    label: "Supply chain",
    items: [
      { href: "/suppliers", label: "Suppliers", icon: Factory, permission: "suppliers.view" },
      { href: "/products", label: "Products & Services", icon: Package, permission: "products.view" },
      { href: "/purchasing", label: "Purchasing", icon: ShoppingCart, permission: "purchasing.view" },
      { href: "/inventory", label: "Inventory", icon: Warehouse, permission: "inventory.view" },
      { href: "/deliveries", label: "Deliveries", icon: Truck, permission: "deliveries.view" },
    ],
  },
  {
    label: "Finance",
    items: [
      { href: "/invoices", label: "Invoices", icon: Receipt, permission: "invoices.view" },
      { href: "/payments", label: "Payments", icon: Wallet, permission: "payments.view" },
      { href: "/reports", label: "Reports", icon: BarChart3, permission: "reports.view" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/users", label: "Users & Roles", icon: Users, permission: "users.view" },
      { href: "/activity-logs", label: "Activity Logs", icon: History, permission: "activity_logs.view" },
      { href: "/settings", label: "Settings", icon: Settings, permission: "settings.view" },
    ],
  },
];

/** Breadcrumb labels for path segments. */
export const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard", tenders: "Tenders", quotations: "Quotations", "purchase-orders": "Customer POs", customers: "Customers",
  suppliers: "Suppliers", products: "Products & Services", services: "Services", purchasing: "Purchasing", inventory: "Inventory",
  deliveries: "Deliveries", invoices: "Invoices", payments: "Payments", reports: "Reports", users: "Users & Roles",
  "activity-logs": "Activity Logs", settings: "Settings", notifications: "Notifications", new: "New", edit: "Edit",
  requests: "Purchase Requests", "supplier-quotations": "Supplier Quotations", orders: "Supplier POs",
};
