import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, type ReactNode } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";

import { apiRequest } from "../api/api-client";
import { useAction } from "../api/queries";

export type Crumb = { label: string; to: string };

type PageShellProps = {
  title: string;
  crumbs?: Crumb[];
  actions?: ReactNode;
  isWide?: boolean;
  children: ReactNode;
};

export function PageShell({ title, crumbs = [], actions, isWide, children }: PageShellProps) {
  let widthClass = "max-w-3xl";
  if (isWide) {
    widthClass = "max-w-6xl";
  }
  return (
    <div className="min-h-svh">
      <TopBar />
      <main className={`mx-auto flex flex-col gap-8 px-4 py-8 ${widthClass}`}>
        <div className="flex flex-col gap-3">
          <Trail crumbs={crumbs} current={title} />
          <div className="flex items-center justify-between gap-4">
            <h1 className="min-w-0 truncate text-2xl font-medium">{title}</h1>
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}

function TopBar() {
  const queryClient = useQueryClient();
  const signOut = useAction(() => apiRequest("/api/auth/logout", { method: "POST" }));
  return (
    <header className="flex items-center justify-between border-b px-4 py-2">
      <Link to="/" className="font-medium">
        Align
      </Link>
      <nav className="flex items-center gap-1">
        <Button variant="ghost" size="sm" render={<Link to="/agents" />} nativeButton={false}>
          Agents
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            signOut.mutate(undefined, { onSuccess: () => void queryClient.resetQueries() })
          }
        >
          Sign out
        </Button>
      </nav>
    </header>
  );
}

function Trail({ crumbs, current }: { crumbs: Crumb[]; current: string }) {
  if (crumbs.length === 0) {
    return null;
  }
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb) => (
          <Fragment key={crumb.to}>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to={crumb.to} />}>{crumb.label}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
