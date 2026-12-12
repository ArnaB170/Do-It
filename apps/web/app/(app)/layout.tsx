import { AppHeader } from "@/components/AppHeader";
import { ToastProvider } from "@/components/Toasts";
import ui from "@/app/ui.module.css";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <div className={ui.shell}>
        <AppHeader />
        {children}
      </div>
    </ToastProvider>
  );
}
