import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useState, type SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

import type { AssetDetail, AssetWithCounts } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { projectQuery, useAction } from "../api/queries";
import { readField } from "../common/form-field";
import { RowMenu } from "../common/row-menu";
import { EmptyList, Section } from "../common/section";
import { StatusCountBadges } from "../common/status";

export function ChildAssetsSection({ asset }: { asset: AssetDetail }) {
  const [isAdding, setIsAdding] = useState(false);
  return (
    <Section
      title="Child assets"
      actions={
        <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
          <PlusIcon /> Add child
        </Button>
      }
    >
      <ChildRows asset={asset} />
      <AddChildDialog asset={asset} isOpen={isAdding} onClose={() => setIsAdding(false)} />
    </Section>
  );
}

function ChildRows({ asset }: { asset: AssetDetail }) {
  if (asset.children.length === 0) {
    return <EmptyList message="No child assets." />;
  }
  return (
    <ItemGroup>
      {asset.children.map((child) => (
        <ChildRow key={child.id} parentId={asset.id} child={child} />
      ))}
    </ItemGroup>
  );
}

function ChildRow({ parentId, child }: { parentId: string; child: AssetWithCounts }) {
  const unlinkChild = useAction(() =>
    apiRequest(`/api/assets/${parentId}/children/${child.id}`, { method: "DELETE" }),
  );
  return (
    <Item variant="outline">
      <ItemContent>
        <ItemTitle>
          <Link to="/assets/$assetId" params={{ assetId: child.id }}>
            {child.name}
          </Link>
        </ItemTitle>
      </ItemContent>
      <ItemActions>
        <StatusCountBadges counts={child.counts} />
        <RowMenu
          label={`Actions for ${child.name}`}
          actions={[
            { label: "Remove from this asset", onSelect: () => unlinkChild.mutate(undefined) },
          ]}
        />
      </ItemActions>
    </Item>
  );
}

type AddChildProps = { asset: AssetDetail; isOpen: boolean; onClose: () => void };

/** A new asset under this one, or an asset the project already has. */
function AddChildDialog({ asset, isOpen, onClose }: AddChildProps) {
  const project = useQuery(projectQuery(asset.project.id));
  const linkChild = useAction((childId: string) =>
    apiRequest(`/api/assets/${asset.id}/children`, { json: { childId } }),
  );
  const createChild = useAction((name: string) =>
    apiRequest(`/api/projects/${asset.project.id}/assets`, {
      json: { name, parentId: asset.id },
    }),
  );
  const childIds = new Set(asset.children.map((child) => child.id));
  const linkableAssets = (project.data?.assets ?? []).filter(
    (other) => other.id !== asset.id && !childIds.has(other.id),
  );

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const existingId = readField(form, "existingId");
    const newName = readField(form, "newName").trim();
    if (existingId) {
      linkChild.mutate(existingId);
    } else if (newName) {
      createChild.mutate(newName);
    } else {
      return;
    }
    onClose();
  }

  return (
    <Dialog open={isOpen} onOpenChange={(nextIsOpen) => (nextIsOpen ? null : onClose())}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Add a child to {asset.name}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="existingId">An asset in this project</Label>
            <NativeSelect id="existingId" name="existingId" defaultValue="" className="w-full">
              <NativeSelectOption value="">None</NativeSelectOption>
              {linkableAssets.map((other) => (
                <NativeSelectOption key={other.id} value={other.id}>
                  {other.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="newName">Or a new one</Label>
            <Input id="newName" name="newName" placeholder="wooden-beam_A" />
          </div>
          <DialogFooter>
            <Button type="submit">Add</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
