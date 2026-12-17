import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import type { AssetDetail } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { assetQuery, useAction } from "../api/queries";
import { ConfirmDialog, NameDialog } from "../common/dialogs";
import { RowMenu } from "../common/row-menu";
import { PageShell } from "../layout/page-shell";
import { AlignmentItemsSection } from "./alignment-items-section";
import { ChildAssetsSection } from "./child-assets-section";
import { ContextItemsSection } from "./context-items-section";

export function AssetPage({ assetId }: { assetId: string }) {
  const asset = useQuery(assetQuery(assetId));
  if (!asset.data) {
    return <PageShell title="Asset">{asset.error?.message}</PageShell>;
  }
  return <LoadedAssetPage asset={asset.data} />;
}

function LoadedAssetPage({ asset }: { asset: AssetDetail }) {
  return (
    <PageShell
      title={asset.name}
      crumbs={[
        { label: "Projects", to: "/" },
        { label: asset.project.name, to: `/projects/${asset.project.id}` },
      ]}
      actions={<AssetMenu asset={asset} />}
    >
      <ParentLinks asset={asset} />
      <ChildAssetsSection asset={asset} />
      <AlignmentItemsSection asset={asset} />
      <ContextItemsSection asset={asset} />
    </PageShell>
  );
}

function ParentLinks({ asset }: { asset: AssetDetail }) {
  if (asset.parents.length === 0) {
    return null;
  }
  return (
    <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
      <span>Part of</span>
      {asset.parents.map((parent) => (
        <Link
          key={parent.id}
          to="/assets/$assetId"
          params={{ assetId: parent.id }}
          className="underline underline-offset-4"
        >
          {parent.name}
        </Link>
      ))}
    </p>
  );
}

function AssetMenu({ asset }: { asset: AssetDetail }) {
  const navigate = useNavigate();
  const [openDialog, setOpenDialog] = useState<"rename" | "delete" | null>(null);
  const renameAsset = useAction((name: string) =>
    apiRequest(`/api/assets/${asset.id}`, { method: "PATCH", json: { name } }),
  );
  const deleteAsset = useAction(async () => {
    await apiRequest(`/api/assets/${asset.id}`, { method: "DELETE" });
    await navigate({ to: "/projects/$projectId", params: { projectId: asset.project.id } });
  });

  return (
    <>
      <RowMenu
        label={`Actions for ${asset.name}`}
        actions={[
          { label: "Rename", onSelect: () => setOpenDialog("rename") },
          { label: "Delete", onSelect: () => setOpenDialog("delete"), isDestructive: true },
        ]}
      />
      <NameDialog
        isOpen={openDialog === "rename"}
        onClose={() => setOpenDialog(null)}
        title="Rename asset"
        initialName={asset.name}
        submitLabel="Rename"
        onSubmit={renameAsset.mutate}
      />
      <ConfirmDialog
        isOpen={openDialog === "delete"}
        onClose={() => setOpenDialog(null)}
        title={`Delete ${asset.name}?`}
        description="Its views, annotations, discussions and context items are deleted too. Child assets are kept. This cannot be undone."
        confirmLabel="Delete asset"
        onConfirm={() => deleteAsset.mutate(undefined)}
      />
    </>
  );
}
