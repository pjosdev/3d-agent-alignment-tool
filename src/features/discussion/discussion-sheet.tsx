import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";

import type { Annotation, AnnotationStatus, AnnotationThread } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { threadQuery, useAction } from "../api/queries";
import { StatusBadge } from "../common/status";
import { ReplyForm } from "./reply-form";
import { ThreadMessageView } from "./thread-message";

type DiscussionSheetProps = { annotationId: string | undefined; onClose: () => void };

/** One annotation's discussion, in a side sheet. */
export function DiscussionSheet({ annotationId, onClose }: DiscussionSheetProps) {
  return (
    <Sheet open={annotationId !== undefined} onOpenChange={(isOpen) => (isOpen ? null : onClose())}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
        {annotationId ? <Discussion key={annotationId} annotationId={annotationId} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function Discussion({ annotationId }: { annotationId: string }) {
  const thread = useQuery(threadQuery(annotationId));
  if (!thread.data) {
    return (
      <SheetHeader>
        <SheetTitle>Discussion</SheetTitle>
        <SheetDescription>{thread.error?.message ?? "Loading"}</SheetDescription>
        {thread.isPending ? <Spinner /> : null}
      </SheetHeader>
    );
  }
  return (
    <>
      <DiscussionHeader thread={thread.data} />
      <Messages thread={thread.data} />
      <ReplyForm annotationId={annotationId} />
    </>
  );
}

function DiscussionHeader({ thread }: { thread: AnnotationThread }) {
  const { annotation, alignmentItem } = thread;
  return (
    <SheetHeader className="border-b">
      <SheetTitle>
        #{annotation.number} on {alignmentItem.title}
      </SheetTitle>
      <SheetDescription className="text-base text-foreground">
        {annotation.statement}
      </SheetDescription>
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <StatusBadge status={annotation.status} />
        <Decision annotation={annotation} />
      </div>
    </SheetHeader>
  );
}

/** Only here can an annotation be agreed or rejected. */
function Decision({ annotation }: { annotation: Annotation }) {
  const decide = useAction((nextStatus: AnnotationStatus) =>
    apiRequest(`/api/annotations/${annotation.id}`, {
      method: "PATCH",
      json: { status: nextStatus, statement: annotation.statement },
    }),
  );
  if (annotation.status !== "open") {
    return (
      <Button variant="outline" size="sm" onClick={() => decide.mutate("open")}>
        Reopen
      </Button>
    );
  }
  return (
    <>
      <Button size="sm" onClick={() => decide.mutate("agreed")}>
        Agree
      </Button>
      <Button variant="outline" size="sm" onClick={() => decide.mutate("rejected")}>
        Reject
      </Button>
    </>
  );
}

function Messages({ thread }: { thread: AnnotationThread }) {
  if (thread.messages.length === 0) {
    return <p className="flex-1 p-4 text-muted-foreground">No messages yet.</p>;
  }
  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <MessageScroller className="flex-1">
        <MessageScrollerViewport>
          <MessageScrollerContent className="p-4">
            {thread.messages.map((message) => (
              <MessageScrollerItem key={message.id} messageId={String(message.id)}>
                <ThreadMessageView message={message} thread={thread} />
              </MessageScrollerItem>
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}
