import type { Metadata } from "next";
import AdminDashboard from "./AdminDashboard";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin | Harish Nigam",
  robots: { index: false },
};

export default function AdminPage() {
  return <AdminDashboard />;
}
