import { useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import type { AgentPage, AnnotationThread, JsonValue } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { alignmentItemQuery, useAction } from "../api/queries";
import { buildPageDocument, type PageContext } from "./page-document";
import { viewImageQuery } from "./view-image";

const START_HEIGHT = 320;
const MIN_HEIGHT = 80;
const MAX_HEIGHT = 900;
// Scripts, forms and pop-ups, but never `allow-same-origin`: the page can't reach this app.
const SANDBOX = "allow-scripts allow-forms allow-modals allow-popups";

type SaveRequest = { values: JsonValue };

type AgentPageFrameProps = {
  page: AgentPage;
  pageMessageId: number;
  thread: AnnotationThread;
  savedValues: JsonValue;
};

/** The open space: whatever the agent wrote, running in a sandbox. */
export function AgentPageFrame(props: AgentPageFrameProps) {
  const itemId = props.thread.alignmentItem.id;
  const viewImage = useQuery(viewImageQuery(itemId));
  const item = useQuery(alignmentItemQuery(itemId));
  if (!viewImage.data || !item.data) {
    return <Spinner />;
  }
  const context = {
    image: viewImage.data,
    box: props.thread.annotation.box,
    imageWidth: item.data.width,
    imageHeight: item.data.height,
    values: props.savedValues,
  };
  return <SandboxedPage {...props} context={context} />;
}

function SandboxedPage({
  page,
  pageMessageId,
  thread,
  context,
}: AgentPageFrameProps & { context: PageContext }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(START_HEIGHT);
  // Built once: building it again would reload the page and lose what you were doing in it.
  const [documentSource] = useState(() => buildPageDocument(page.html, context));
  // What the page asked to save. Nothing is stored until you press Save below the frame, because the
  // page's own script can ask without you touching anything.
  const [saveRequest, setSaveRequest] = useState<SaveRequest | null>(null);
  const saveValues = useAction(async (values: JsonValue) => {
    await apiRequest(`/api/annotations/${thread.annotation.id}/saved-values`, {
      json: { pageMessageId, values },
    });
    toast.success("Saved");
  });

  const handleMessage = useEffectEvent((event: MessageEvent) => {
    if (event.source !== frameRef.current?.contentWindow) {
      return;
    }
    const message = event.data as { type?: string; height?: number; values?: JsonValue };
    if (message.type === "align:height" && typeof message.height === "number") {
      setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(message.height))));
    }
    if (message.type === "align:save") {
      setSaveRequest({ values: message.values ?? null });
    }
  });

  useEffect(() => {
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  function handleSave(values: JsonValue) {
    saveValues.mutate(values);
    setSaveRequest(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <iframe
        ref={frameRef}
        title={page.title}
        sandbox={SANDBOX}
        srcDoc={documentSource}
        className="w-full rounded-lg border bg-white"
        style={{ height }}
      />
      <SaveConfirmation
        request={saveRequest}
        onSave={handleSave}
        onDiscard={() => setSaveRequest(null)}
      />
    </div>
  );
}

type SaveConfirmationProps = {
  request: SaveRequest | null;
  onSave: (values: JsonValue) => void;
  onDiscard: () => void;
};

/** The only place a page's values get saved: your click, outside the agent's frame. */
function SaveConfirmation({ request, onSave, onDiscard }: SaveConfirmationProps) {
  if (!request) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-amber-500 p-3">
      <p className="text-sm font-medium">The page wants to save this as you:</p>
      <pre className="max-h-40 overflow-auto rounded bg-muted p-2 font-mono text-xs whitespace-pre-wrap">
        {JSON.stringify(request.values, null, 2)}
      </pre>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => onSave(request.values)}>
          Save
        </Button>
        <Button size="sm" variant="outline" onClick={onDiscard}>
          Discard
        </Button>
      </div>
    </div>
  );
}
