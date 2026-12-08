import { AppSidebar } from "@/components/app-sidebar";
import { SesionProvider } from "@/components/sesion";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SesionProvider>
      <div className="flex flex-1 flex-col md:flex-row">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </SesionProvider>
  );
}
