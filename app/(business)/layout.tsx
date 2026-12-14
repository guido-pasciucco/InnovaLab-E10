import type { ReactNode } from "react";

import { AppNavbar } from "@/components/app-shell/app-navbar";
import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { HelpWidget } from "@/components/help/help-widget";
import { requireUser } from "@/lib/auth/require-user";
import { isChatDatosEnabled } from "@/lib/chat-datos/config";
import { isHelpEnabled, isHelpPreviewEnabled } from "@/lib/help/config";

import { currentMonth } from "./current-month";
import { getShellIdentity } from "./shell-identity";

// Every emprendedor screen lives inside the navbar + sidebar shell.
export default async function FlowOneLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const { displayName, businessName } = await getShellIdentity(user.id);
  // Read on the server: a switched-off deploy never ships the tab.
  const chatDatosEnabled = isChatDatosEnabled();
  const helpEnabled = isHelpEnabled();
  const helpPreview = !helpEnabled && isHelpPreviewEnabled();
  const { label: currentMonthLabel } = currentMonth();

  return (
    <div className="flex min-h-screen min-w-0 flex-1 flex-col overflow-x-clip bg-surface-tint md:flex-row">
      <AppSidebar
        userName={displayName}
        userEmail={user.email ?? ""}
        businessName={businessName}
        chatDatosEnabled={chatDatosEnabled}
        currentMonthLabel={currentMonthLabel}
      />
      <div className="business-content min-w-0 max-w-full flex-1 pb-20 md:pl-56">
        <AppNavbar
          chatDatosEnabled={chatDatosEnabled}
        currentMonthLabel={currentMonthLabel}
          userName={displayName}
          userEmail={user.email ?? ""}
        />
        {children}
      </div>
      <HelpWidget
        enabled={helpEnabled}
        preview={helpPreview}
        userId={user.id}
        chatDatosEnabled={chatDatosEnabled}
      />
    </div>
  );
}
