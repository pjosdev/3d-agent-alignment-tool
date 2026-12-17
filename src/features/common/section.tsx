import type { ReactNode } from "react";

import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";

type SectionProps = { title: string; actions?: ReactNode; children: ReactNode };

export function Section({ title, actions, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-medium">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function EmptyList({ message }: { message: string }) {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyDescription>{message}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
