import { AppProvider } from "@/components/AppProvider";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AppProvider>{children}</AppProvider>;
}