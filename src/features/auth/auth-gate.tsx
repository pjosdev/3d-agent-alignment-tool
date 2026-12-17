import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode, SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

import { apiRequest } from "../api/api-client";
import { meQuery, useAction } from "../api/queries";
import { readField } from "../common/form-field";

/** Shows the app to someone signed in, and the sign-in form to anyone else. */
export function AuthGate({ children }: { children: ReactNode }) {
  const me = useQuery(meQuery);
  if (me.isPending) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (me.isError) {
    return <SignInForm />;
  }
  return children;
}

function SignInForm() {
  const queryClient = useQueryClient();
  const [register, setRegister] = useState(false);
  const signIn = useAction(async (credentials: { email: string; password: string }) => {
    if (register) await apiRequest("/api/auth/register", { json: credentials });
    return apiRequest("/api/auth/login", { json: credentials });
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    signIn.mutate(
      { email: readField(form, "email"), password: readField(form, "password") },
      { onSuccess: () => void queryClient.resetQueries() },
    );
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="flex w-full max-w-xs flex-col gap-4">
        <h1 className="text-xl font-medium">Align</h1>
        <p className="text-sm text-muted-foreground">
          Review 3D references with your own MCP agent.{" "}
          {register &&
            "Use your email address and a password of at least 12 characters. Save your password, as there’s no password reset."}
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">{register ? "Email address" : "Email or username"}</Label>
          <Input
            id="email"
            name="email"
            type={register ? "email" : "text"}
            autoCapitalize="none"
            autoComplete={register ? "email" : "username"}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            minLength={register ? 12 : undefined}
            maxLength={register ? 256 : undefined}
            autoComplete={register ? "new-password" : "current-password"}
            required
          />
        </div>
        <Button type="submit" disabled={signIn.isPending}>
          {register ? "Create account" : "Sign in"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={signIn.isPending}
          onClick={() => setRegister(!register)}
        >
          {register ? "Back to sign in" : "Create account"}
        </Button>
      </form>
    </main>
  );
}
