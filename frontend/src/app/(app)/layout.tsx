import { AppHeader } from "@/components/app-header";
import { SesionProvider } from "@/components/sesion";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SesionProvider>
      <AppHeader />
      {children}
    </SesionProvider>
  );
}
