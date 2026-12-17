import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";

import type { AlignmentItemDetail, Annotation, AnnotationStatus } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { alignmentItemQuery, useAction } from "../api/queries";
import { ConfirmDialog, NameDialog } from "../common/dialogs";
import { RowMenu } from "../common/row-menu";
import { EmptyList } from "../common/section";
import { StatusBadge } from "../common/status";
import { DiscussionSheet } from "../discussion/discussion-sheet";
import { PageShell } from "../layout/page-shell";

type AlignmentItemPageProps = {
  itemId: string;
  /** The annotation whose discussion is open. */
  annotationId: string | undefined;
  onSelectAnnotation: (annotationId: string | undefined) => void;
};

// Outlines only: a fill would change the colours of the concept art.
const BOX_CLASSES: Record<AnnotationStatus, string> = {
  open: "border-amber-500 hover:bg-amber-500/15",
  agreed: "border-emerald-500 hover:bg-emerald-500/15",
  rejected: "border-red-500 hover:bg-red-500/15",
};

const NUMBER_CLASSES: Record<AnnotationStatus, string> = {
  open: "bg-amber-500",
  agreed: "bg-emerald-600",
  rejected: "bg-red-600",
};

export function AlignmentItemPage(props: AlignmentItemPageProps) {
  const item = useQuery(alignmentItemQuery(props.itemId));
  if (!item.data) {
    return <PageShell title="Alignment item">{item.error?.message}</PageShell>;
  }
  return <LoadedItemPage item={item.data} {...props} />;
}

function LoadedItemPage({
  item,
  annotationId,
  onSelectAnnotation,
}: AlignmentItemPageProps & { item: AlignmentItemDetail }) {
  return (
    <PageShell
      isWide
      title={item.title}
      crumbs={[
        { label: "Projects", to: "/" },
        { label: item.project.name, to: `/projects/${item.project.id}` },
        { label: item.asset.name, to: `/assets/${item.asset.id}` },
      ]}
      actions={<ItemMenu item={item} />}
    >
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <AnnotatedImage
          item={item}
          selectedId={annotationId}
          onSelectAnnotation={onSelectAnnotation}
        />
        <AnnotationList annotations={item.annotations} onSelectAnnotation={onSelectAnnotation} />
      </div>
      <DiscussionSheet annotationId={annotationId} onClose={() => onSelectAnnotation(undefined)} />
    </PageShell>
  );
}

type AnnotatedImageProps = {
  item: AlignmentItemDetail;
  selectedId: string | undefined;
  onSelectAnnotation: (annotationId: string) => void;
};

function boxArea(annotation: Annotation) {
  return annotation.box.width * annotation.box.height;
}

function AnnotatedImage({ item, selectedId, onSelectAnnotation }: AnnotatedImageProps) {
  // Biggest first, so a small box is always on top of a big one and can be clicked.
  const largestFirst = item.annotations.toSorted(
    (first, second) => boxArea(second) - boxArea(first),
  );
  return (
    // Sticky, so the picture stays in view while you read down a long list.
    <div className="relative lg:sticky lg:top-4 lg:col-span-2">
      <img
        src={`/api/media/${item.id}`}
        alt={item.title}
        width={item.width}
        height={item.height}
        className="block h-auto w-full rounded-lg border"
      />
      {largestFirst.map((annotation) => (
        <button
          key={annotation.id}
          type="button"
          aria-label={`Annotation ${annotation.number}: ${annotation.statement}`}
          onClick={() => onSelectAnnotation(annotation.id)}
          className={`absolute cursor-pointer border-2 ${BOX_CLASSES[annotation.status]} ${annotation.id === selectedId ? "ring-4 ring-ring" : ""}`}
          style={{
            left: `${annotation.box.x * 100}%`,
            top: `${annotation.box.y * 100}%`,
            width: `${annotation.box.width * 100}%`,
            height: `${annotation.box.height * 100}%`,
          }}
        >
          <AnnotationNumber annotation={annotation} className="absolute top-0 left-0" />
        </button>
      ))}
    </div>
  );
}

function AnnotationNumber({
  annotation,
  className = "",
}: {
  annotation: Annotation;
  className?: string;
}) {
  return (
    <span
      className={`flex size-6 items-center justify-center text-xs font-medium text-white ${NUMBER_CLASSES[annotation.status]} ${className}`}
    >
      {annotation.number}
    </span>
  );
}

function AnnotationList({
  annotations,
  onSelectAnnotation,
}: {
  annotations: Annotation[];
  onSelectAnnotation: (annotationId: string) => void;
}) {
  if (annotations.length === 0) {
    return (
      <EmptyList message="No annotations yet. Ask your agent to annotate this alignment item." />
    );
  }
  return (
    <ItemGroup>
      {annotations.map((annotation) => (
        <Item
          key={annotation.id}
          variant="outline"
          className="cursor-pointer text-left"
          render={<button type="button" onClick={() => onSelectAnnotation(annotation.id)} />}
        >
          <ItemMedia>
            <AnnotationNumber annotation={annotation} className="rounded" />
          </ItemMedia>
          <ItemContent>
            <ItemTitle className="line-clamp-none">{annotation.statement}</ItemTitle>
            <div>
              <StatusBadge status={annotation.status} />
            </div>
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}

function ItemMenu({ item }: { item: AlignmentItemDetail }) {
  const navigate = useNavigate();
  const [openDialog, setOpenDialog] = useState<"rename" | "delete" | null>(null);
  const renameItem = useAction((title: string) =>
    apiRequest(`/api/alignment-items/${item.id}`, { method: "PATCH", json: { title } }),
  );
  const deleteItem = useAction(async () => {
    await apiRequest(`/api/alignment-items/${item.id}`, { method: "DELETE" });
    await navigate({ to: "/assets/$assetId", params: { assetId: item.asset.id } });
  });

  return (
    <>
      <RowMenu
        label={`Actions for ${item.title}`}
        actions={[
          { label: "Rename", onSelect: () => setOpenDialog("rename") },
          { label: "Delete", onSelect: () => setOpenDialog("delete"), isDestructive: true },
        ]}
      />
      <NameDialog
        isOpen={openDialog === "rename"}
        onClose={() => setOpenDialog(null)}
        title="Rename alignment item"
        initialName={item.title}
        submitLabel="Rename"
        onSubmit={renameItem.mutate}
      />
      <ConfirmDialog
        isOpen={openDialog === "delete"}
        onClose={() => setOpenDialog(null)}
        title={`Delete ${item.title}?`}
        description="The image, its annotations and their discussions are deleted. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => deleteItem.mutate(undefined)}
      />
    </>
  );
}
