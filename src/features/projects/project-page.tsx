import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";

import type { AssetSummary } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { projectQuery, useAction } from "../api/queries";
import { NameDialog } from "../common/dialogs";
import { EmptyList } from "../common/section";
import { StatusCountBadges } from "../common/status";
import { PageShell } from "../layout/page-shell";

export function ProjectPage({ projectId }: { projectId: string }) {
  const project = useQuery(projectQuery(projectId));
  const [isCreating, setIsCreating] = useState(false);
  const createAsset = useAction((name: string) =>
    apiRequest(`/api/projects/${projectId}/assets`, { json: { name } }),
  );

  return (
    <PageShell
      title={project.data?.name ?? "Project"}
      crumbs={[{ label: "Projects", to: "/" }]}
      actions={
        <Button onClick={() => setIsCreating(true)}>
          <PlusIcon /> New asset
        </Button>
      }
    >
      <AssetRows assets={project.data?.assets} />
      <NameDialog
        isOpen={isCreating}
        onClose={() => setIsCreating(false)}
        title="New asset"
        submitLabel="Create"
        onSubmit={createAsset.mutate}
      />
    </PageShell>
  );
}

function AssetRows({ assets }: { assets: AssetSummary[] | undefined }) {
  if (!assets) {
    return null;
  }
  if (assets.length === 0) {
    return <EmptyList message="No assets yet." />;
  }
  // A child asset is reached through its parent, so only assets without one are listed here.
  const topLevelAssets = assets.filter((asset) => asset.parents.length === 0);
  return (
    <ItemGroup>
      {topLevelAssets.map((asset) => (
        <AssetRow key={asset.id} asset={asset} />
      ))}
    </ItemGroup>
  );
}

function AssetRow({ asset }: { asset: AssetSummary }) {
  return (
    <Item variant="outline" render={<Link to="/assets/$assetId" params={{ assetId: asset.id }} />}>
      <ItemContent>
        <ItemTitle>{asset.name}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <AssetContents asset={asset} />
        <StatusCountBadges counts={asset.counts} />
      </ItemActions>
    </Item>
  );
}

/** What the asset holds, such as "2 child assets · 3 views". Says nothing about what it has none of. */
function AssetContents({ asset }: { asset: AssetSummary }) {
  const labels = [
    countLabel(asset.childCount, "child asset", "child assets"),
    countLabel(asset.viewCount, "view", "views"),
    countLabel(asset.contextCount, "context item", "context items"),
  ];
  const presentLabels = labels.filter((label) => label !== null);
  if (presentLabels.length === 0) {
    return null;
  }
  return <span className="text-sm text-muted-foreground">{presentLabels.join(" · ")}</span>;
}

function countLabel(total: number, singular: string, plural: string) {
  if (total === 0) {
    return null;
  }
  if (total === 1) {
    return `1 ${singular}`;
  }
  return `${total} ${plural}`;
}
