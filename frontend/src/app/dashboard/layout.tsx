import { AppProvider } from "@/components/AppProvider";
import Sidebar from "@/components/sidebar";

export default function InboxLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <div className="flex h-screen bg-white">
        <Sidebar />
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </AppProvider>
  );
}