"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

export function SignInButton() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    setError(null);
    try {
      await authClient.signIn.social({ provider: "github", callbackURL: "/" });
    } catch {
      setError("Sign-in didn't start. Try again.");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        onClick={signIn}
        disabled={pending}
        className="h-11 w-fit rounded-[10px] bg-ink px-5 text-ivory disabled:opacity-60"
      >
        {pending ? "Opening GitHub…" : "Sign in with GitHub"}
      </button>
      {error && <p className="text-sm text-clay-ink">{error}</p>}
    </div>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await authClient.signOut();
        router.push("/auth/sign-in");
      }}
      className="text-[13px] text-muted underline"
    >
      Sign out
    </button>
  );
}
