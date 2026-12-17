import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";

import type { ProjectSummary } from "../../../shared/model";
import { apiRequest } from "../api/api-client";
import { projectsQuery, useAction } from "../api/queries";
import { ConfirmDialog, NameDialog } from "../common/dialogs";
import { RowMenu } from "../common/row-menu";
import { EmptyList } from "../common/section";
import { PageShell } from "../layout/page-shell";

export function ProjectsPage() {
  const projects = useQuery(projectsQuery);
  const [isCreating, setIsCreating] = useState(false);
  const createProject = useAction((name: string) =>
    apiRequest("/api/projects", { json: { name } }),
  );

  return (
    <PageShell
      title="Projects"
      actions={
        <Button onClick={() => setIsCreating(true)}>
          <PlusIcon /> New project
        </Button>
      }
    >
      <ProjectRows projects={projects.data} />
      <NameDialog
        isOpen={isCreating}
        onClose={() => setIsCreating(false)}
        title="New project"
        submitLabel="Create"
        onSubmit={createProject.mutate}
      />
    </PageShell>
  );
}

function ProjectRows({ projects }: { projects: ProjectSummary[] | undefined }) {
  if (!projects) {
    return null;
  }
  if (projects.length === 0) {
    return <EmptyList message="No projects yet." />;
  }
  return (
    <ItemGroup>
      {projects.map((project) => (
        <ProjectRow key={project.id} project={project} />
      ))}
    </ItemGroup>
  );
}

function ProjectRow({ project }: { project: ProjectSummary }) {
  const [openDialog, setOpenDialog] = useState<"rename" | "delete" | null>(null);
  const renameProject = useAction((name: string) =>
    apiRequest(`/api/projects/${project.id}`, { method: "PATCH", json: { name } }),
  );
  const deleteProject = useAction(() =>
    apiRequest(`/api/projects/${project.id}`, { method: "DELETE" }),
  );

  return (
    <Item variant="outline">
      <ItemContent>
        <ItemTitle>
          <Link to="/projects/$projectId" params={{ projectId: project.id }}>
            {project.name}
          </Link>
        </ItemTitle>
        <ItemDescription>
          {project.assetCount} {project.assetCount === 1 ? "asset" : "assets"}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        <RowMenu
          label={`Actions for ${project.name}`}
          actions={[
            { label: "Rename", onSelect: () => setOpenDialog("rename") },
            { label: "Delete", onSelect: () => setOpenDialog("delete"), isDestructive: true },
          ]}
        />
      </ItemActions>
      <NameDialog
        isOpen={openDialog === "rename"}
        onClose={() => setOpenDialog(null)}
        title="Rename project"
        initialName={project.name}
        submitLabel="Rename"
        onSubmit={renameProject.mutate}
      />
      <ConfirmDialog
        isOpen={openDialog === "delete"}
        onClose={() => setOpenDialog(null)}
        title={`Delete ${project.name}?`}
        description="Its assets, views, annotations, discussions and context items are deleted too. This cannot be undone."
        confirmLabel="Delete project"
        onConfirm={() => deleteProject.mutate(undefined)}
      />
    </Item>
  );
}
