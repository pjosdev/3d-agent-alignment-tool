// One token for each agent or computer, and how to connect it.
import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { AgentToken } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { agentTokensQuery, useAction } from "../api/queries";
import { ConfirmDialog, NameDialog } from "../common/dialogs";
import { EmptyList } from "../common/section";
import { PageShell } from "../layout/page-shell";

function claudeCodeCommand(token: string) {
  return `claude mcp add --transport http --scope user align ${window.location.origin}/mcp --header "Authorization: Bearer ${token}"`;
}

// `codex mcp add` can't take a header, so Codex gets the lines for its config file instead.
function codexConfig(token: string) {
  return `[mcp_servers.align]
url = "${window.location.origin}/mcp"
http_headers = { Authorization = "Bearer ${token}" }`;
}

export function AgentsPage() {
  const tokens = useQuery(agentTokensQuery);
  const [isCreating, setIsCreating] = useState(false);
  const [newToken, setNewToken] = useState<string | null>(null);
  const createToken = useAction(async (name: string) => {
    const created = await apiRequest<{ token: string }>("/api/agent-tokens", { json: { name } });
    setNewToken(created.token);
  });

  return (
    <PageShell
      title="Agents"
      crumbs={[{ label: "Projects", to: "/" }]}
      actions={
        <Button onClick={() => setIsCreating(true)}>
          <PlusIcon /> New agent token
        </Button>
      }
    >
      <TokenRows tokens={tokens.data} />
      <NameDialog
        isOpen={isCreating}
        onClose={() => setIsCreating(false)}
        title="New agent token"
        submitLabel="Create"
        onSubmit={createToken.mutate}
      />
      <NewTokenDialog token={newToken} onClose={() => setNewToken(null)} />
    </PageShell>
  );
}

async function copyText(textToCopy: string) {
  await navigator.clipboard.writeText(textToCopy);
  toast.success("Copied");
}

function TokenRows({ tokens }: { tokens: AgentToken[] | undefined }) {
  if (!tokens) {
    return null;
  }
  if (tokens.length === 0) {
    return <EmptyList message="Make a token for each agent you want to connect." />;
  }
  return (
    <ItemGroup>
      {tokens.map((token) => (
        <TokenRow key={token.id} token={token} />
      ))}
    </ItemGroup>
  );
}

function lastUsedLabel(lastUsedAt: string | null) {
  if (!lastUsedAt) {
    return "Never used";
  }
  return `Last used ${new Date(lastUsedAt).toLocaleString()}`;
}

function TokenRow({ token }: { token: AgentToken }) {
  const [isRevoking, setIsRevoking] = useState(false);
  const revokeToken = useAction(() =>
    apiRequest(`/api/agent-tokens/${token.id}`, { method: "DELETE" }),
  );
  return (
    <Item variant="outline">
      <ItemContent>
        <ItemTitle>{token.name}</ItemTitle>
        <ItemDescription>{lastUsedLabel(token.lastUsedAt)}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button variant="outline" size="sm" onClick={() => setIsRevoking(true)}>
          Revoke
        </Button>
      </ItemActions>
      <ConfirmDialog
        isOpen={isRevoking}
        onClose={() => setIsRevoking(false)}
        title={`Revoke ${token.name}?`}
        description="Agents using this token are disconnected."
        confirmLabel="Revoke"
        onConfirm={() => revokeToken.mutate(undefined)}
      />
    </Item>
  );
}

function NewTokenDialog({ token, onClose }: { token: string | null; onClose: () => void }) {
  return (
    <Dialog open={token !== null} onOpenChange={(isOpen) => (isOpen ? null : onClose())}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Connect the agent</DialogTitle>
          <DialogDescription>
            Do this on the computer the agent is on. The token is only shown now.
          </DialogDescription>
        </DialogHeader>
        {token ? <ConnectTabs token={token} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ConnectTabs({ token }: { token: string }) {
  return (
    <Tabs defaultValue="claude-code" className="min-w-0">
      <TabsList>
        <TabsTrigger value="claude-code">Claude Code</TabsTrigger>
        <TabsTrigger value="codex">Codex</TabsTrigger>
      </TabsList>
      <TabsContent value="claude-code">
        <ConnectStep
          instruction="Run this in a terminal."
          textToCopy={claudeCodeCommand(token)}
          copyLabel="Copy command"
        />
      </TabsContent>
      <TabsContent value="codex">
        <ConnectStep
          instruction="Add this to ~/.codex/config.toml. If it already has an align entry, replace it."
          textToCopy={codexConfig(token)}
          copyLabel="Copy config"
        />
      </TabsContent>
    </Tabs>
  );
}

type ConnectStepProps = {
  instruction: string;
  textToCopy: string;
  copyLabel: string;
};

function ConnectStep({ instruction, textToCopy, copyLabel }: ConnectStepProps) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground">{instruction}</p>
      <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs break-all whitespace-pre-wrap">
        {textToCopy}
      </pre>
      <Button onClick={() => void copyText(textToCopy)}>{copyLabel}</Button>
    </div>
  );
}
