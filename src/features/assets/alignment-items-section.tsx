import { Link } from "@tanstack/react-router";
import { UploadIcon } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";

import type { AlignmentItemSummary, AssetDetail } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { useAction } from "../api/queries";
import { EmptyList, Section } from "../common/section";
import { StatusCountBadges } from "../common/status";

function titleFromFileName(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "") || "view";
}

export function AlignmentItemsSection({ asset }: { asset: AssetDetail }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const addViews = useAction(async (files: File[]) => {
    for (const file of files) {
      const form = new FormData();
      form.set("title", titleFromFileName(file.name));
      form.set("file", file);
      await apiRequest(`/api/assets/${asset.id}/alignment-items`, { form });
    }
  });

  function addFiles(fileList: FileList | null) {
    const files = [...(fileList ?? [])];
    if (files.length > 0) {
      addViews.mutate(files);
    }
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsDraggingOver(false);
    addFiles(event.dataTransfer.files);
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className={isDraggingOver ? "rounded-lg ring-2 ring-ring" : ""}
    >
      <Section
        title="Alignment items"
        actions={
          <div className="flex items-center gap-2">
            {addViews.isPending ? <Spinner /> : null}
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <UploadIcon /> Add views
            </Button>
          </div>
        }
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          hidden
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <ViewRows items={asset.alignmentItems} />
      </Section>
    </div>
  );
}

function ViewRows({ items }: { items: AlignmentItemSummary[] }) {
  if (items.length === 0) {
    return <EmptyList message="Drop views of the building here, or use Add views." />;
  }
  return (
    <ItemGroup>
      {items.map((item) => (
        <Item
          key={item.id}
          variant="outline"
          render={<Link to="/alignment-items/$itemId" params={{ itemId: item.id }} />}
        >
          <ItemMedia variant="image" className="size-16">
            <img src={`/api/media/${item.id}`} alt="" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{item.title}</ItemTitle>
          </ItemContent>
          <ItemActions>
            <StatusCountBadges counts={item.counts} />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}
