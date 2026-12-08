import { SignInButton } from "@/components/sign-in-button";

export default function SignInPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-8">
      <h1 className="font-serif text-3xl font-medium">Claude Steward</h1>
      <p className="text-muted">
        Claude watches a simulated company&apos;s product experiments and makes the launch, kill or
        extend call. Sign in to get your own copy of the company.
      </p>
      <SignInButton />
    </main>
  );
}
