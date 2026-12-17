import { LinkIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";

import type { AssetDetail, ContextItem } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { useAction } from "../api/queries";
import { ConfirmDialog } from "../common/dialogs";
import { RowMenu } from "../common/row-menu";
import { EmptyList, Section } from "../common/section";
import { ContextItemDialog } from "./context-item-dialog";

export function ContextItemsSection({ asset }: { asset: AssetDetail }) {
  const [isAdding, setIsAdding] = useState(false);
  return (
    <Section
      title="Context items"
      actions={
        <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
          <PlusIcon /> Add context
        </Button>
      }
    >
      <ContextRows items={asset.contextItems} assetId={asset.id} />
      <ContextItemDialog assetId={asset.id} isOpen={isAdding} onClose={() => setIsAdding(false)} />
    </Section>
  );
}

function ContextRows({ items, assetId }: { items: ContextItem[]; assetId: string }) {
  if (items.length === 0) {
    return <EmptyList message="Material references and links to blog posts or docs." />;
  }
  return (
    <ItemGroup>
      {items.map((item) => (
        <ContextRow key={item.id} item={item} assetId={assetId} />
      ))}
    </ItemGroup>
  );
}

function ContextRow({ item, assetId }: { item: ContextItem; assetId: string }) {
  const [openDialog, setOpenDialog] = useState<"edit" | "delete" | null>(null);
  const deleteItem = useAction(() =>
    apiRequest(`/api/context-items/${item.id}`, { method: "DELETE" }),
  );
  return (
    <Item variant="outline">
      <ContextPreview item={item} />
      <ItemContent>
        <ItemTitle>{item.title}</ItemTitle>
        {item.note ? <ItemDescription>{item.note}</ItemDescription> : null}
        <ContextLink url={item.url} />
      </ItemContent>
      <ItemActions>
        <RowMenu
          label={`Actions for ${item.title}`}
          actions={[
            { label: "Edit", onSelect: () => setOpenDialog("edit") },
            { label: "Delete", onSelect: () => setOpenDialog("delete"), isDestructive: true },
          ]}
        />
      </ItemActions>
      <ContextItemDialog
        assetId={assetId}
        item={item}
        isOpen={openDialog === "edit"}
        onClose={() => setOpenDialog(null)}
      />
      <ConfirmDialog
        isOpen={openDialog === "delete"}
        onClose={() => setOpenDialog(null)}
        title={`Delete ${item.title}?`}
        description="This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => deleteItem.mutate(undefined)}
      />
    </Item>
  );
}

function ContextPreview({ item }: { item: ContextItem }) {
  if (!item.hasImage) {
    return (
      <ItemMedia variant="icon">
        <LinkIcon />
      </ItemMedia>
    );
  }
  return (
    <ItemMedia variant="image" className="size-16">
      <a href={`/api/media/${item.id}`} target="_blank" rel="noreferrer">
        <img src={`/api/media/${item.id}`} alt={item.title} />
      </a>
    </ItemMedia>
  );
}

function ContextLink({ url }: { url: string | null }) {
  if (!url) {
    return null;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="truncate text-sm underline underline-offset-4"
    >
      {url}
    </a>
  );
}
