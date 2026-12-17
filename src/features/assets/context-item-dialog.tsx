import type { SubmitEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import type { ContextItem } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { useAction } from "../api/queries";

type ContextItemDialogProps = {
  assetId: string;
  /** Given when editing. A new item can also take an image. */
  item?: ContextItem;
  isOpen: boolean;
  onClose: () => void;
};

export function ContextItemDialog({ assetId, item, isOpen, onClose }: ContextItemDialogProps) {
  const saveItem = useAction(async (form: FormData) => {
    if (item) {
      const fields = Object.fromEntries(form);
      await apiRequest(`/api/context-items/${item.id}`, { method: "PATCH", json: fields });
    } else {
      await apiRequest(`/api/assets/${assetId}/context-items`, { form });
    }
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    // An untouched file input still sends an empty file.
    if (file instanceof File && file.size === 0) {
      form.delete("file");
    }
    saveItem.mutate(form, { onSuccess: onClose });
  }

  return (
    <Dialog open={isOpen} onOpenChange={(nextIsOpen) => (nextIsOpen ? null : onClose())}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{item ? "Edit context" : "Add context"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" defaultValue={item?.title} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="note">What to take from it</Label>
            <Textarea id="note" name="note" defaultValue={item?.note} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="url">Link</Label>
            <Input id="url" name="url" type="url" defaultValue={item?.url ?? ""} />
          </div>
          {item ? null : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="file">Or an image</Label>
              <Input id="file" name="file" type="file" accept="image/png,image/jpeg,image/webp" />
            </div>
          )}
          <DialogFooter>
            <Button type="submit" disabled={saveItem.isPending}>
              {item ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
