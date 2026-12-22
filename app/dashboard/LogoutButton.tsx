"use client";

import { useTransition } from "react";
import { logoutAction } from "./actions";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="secondary"
      isLoading={isPending}
      onClick={() => {
        try {
          window.localStorage.removeItem("finance-os:read-notification-ids");
        } catch {
          // Ignore storage errors
        }
        startTransition(() => logoutAction());
      }}
    >
      Log out
    </Button>
  );
}