import type { ComponentProps } from "react";
import Markdown, { type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";

import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Message, MessageContent, MessageHeader } from "@/components/ui/message";

import type { AnnotationThread, JsonValue, ThreadMessage } from "../../../shared/model";
import { AgentPageFrame } from "./agent-page-frame";

type ThreadMessageViewProps = { message: ThreadMessage; thread: AnnotationThread };

/** Links in a message open in a new tab, so the discussion stays where it is. */
function MarkdownLink({ node: _node, ...linkProps }: ComponentProps<"a"> & ExtraProps) {
  return <a {...linkProps} target="_blank" rel="noreferrer" />;
}

const MARKDOWN_COMPONENTS = { a: MarkdownLink };

export function ThreadMessageView({ message, thread }: ThreadMessageViewProps) {
  const isYours = message.author === "you";
  const align = isYours ? "end" : "start";
  return (
    <Message align={align}>
      <MessageContent>
        <MessageHeader>
          {message.authorName} · {new Date(message.createdAt).toLocaleString()}
        </MessageHeader>
        <MessageText message={message} />
        <MessageData message={message} />
        <MessagePage message={message} thread={thread} />
      </MessageContent>
    </Message>
  );
}

function MessageText({ message }: { message: ThreadMessage }) {
  if (!message.text) {
    return null;
  }
  const isYours = message.author === "you";
  return (
    <Bubble variant={isYours ? "secondary" : "muted"} align={isYours ? "end" : "start"}>
      <BubbleContent>
        <div className="markdown">
          <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
            {message.text}
          </Markdown>
        </div>
      </BubbleContent>
    </Bubble>
  );
}

function formatJson(data: JsonValue) {
  return JSON.stringify(data, null, 2);
}

function MessageData({ message }: { message: ThreadMessage }) {
  if (message.kind === "saved_value") {
    return (
      <Bubble variant="outline" align="end">
        <BubbleContent>
          <p className="text-xs text-muted-foreground">Saved from {message.savedFromPage}</p>
          <pre className="overflow-x-auto font-mono text-xs">{formatJson(message.data)}</pre>
        </BubbleContent>
      </Bubble>
    );
  }
  if (message.data === null) {
    return null;
  }
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted-foreground">Data</summary>
      <pre className="overflow-x-auto rounded-lg bg-muted p-2 font-mono">
        {formatJson(message.data)}
      </pre>
    </details>
  );
}

/** What was last saved from a page with this title. */
function lastSaved(thread: AnnotationThread, pageTitle: string): JsonValue {
  const saves = thread.messages.filter((message) => message.savedFromPage === pageTitle);
  return saves.at(-1)?.data ?? null;
}

function MessagePage({ message, thread }: ThreadMessageViewProps) {
  if (!message.page) {
    return null;
  }
  return (
    <AgentPageFrame
      page={message.page}
      pageMessageId={message.id}
      thread={thread}
      savedValues={lastSaved(thread, message.page.title)}
    />
  );
}
