import { useState, type KeyboardEvent, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { apiRequest } from "../api/api-client";
import { useAction } from "../api/queries";

export function ReplyForm({ annotationId }: { annotationId: string }) {
  const [text, setText] = useState("");
  const reply = useAction((message: string) =>
    apiRequest(`/api/annotations/${annotationId}/messages`, { json: { text: message } }),
  );

  function send() {
    const message = text.trim();
    if (!message || reply.isPending) {
      return;
    }
    reply.mutate(message, { onSuccess: () => setText("") });
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    send();
  }

  function handleKeyDown(event: KeyboardEvent) {
    const isSendShortcut = event.key === "Enter" && (event.metaKey || event.ctrlKey);
    if (isSendShortcut) {
      event.preventDefault();
      send();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 border-t p-4">
      <Textarea
        aria-label="Reply"
        placeholder="What do you agree or disagree with?"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-muted-foreground">
          Your agent sees this when you tell it to read your feedback.
        </p>
        <Button type="submit" size="sm" disabled={!text.trim() || reply.isPending}>
          Send
        </Button>
      </div>
    </form>
  );
}
