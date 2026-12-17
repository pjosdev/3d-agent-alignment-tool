import { createFileRoute } from "@tanstack/react-router";

import { ProjectPage } from "../features/projects/project-page";

export const Route = createFileRoute("/projects/$projectId")({ component: ProjectRoute });

function ProjectRoute() {
  const { projectId } = Route.useParams();
  return <ProjectPage key={projectId} projectId={projectId} />;
}
