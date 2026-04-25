"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export default function LogoutButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const logout = () => {
    startTransition(async () => {
      await fetch("/api/access", {
        method: "DELETE"
      });

      router.push("/");
      router.refresh();
    });
  };

  return (
    <Button type="button" variant="ghost" size="sm" onClick={logout} disabled={isPending}>
      {isPending ? "Signing out..." : "Lock dashboard"}
    </Button>
  );
}
