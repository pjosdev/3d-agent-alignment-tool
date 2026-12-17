import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type {
  AgentToken,
  AlignmentItemDetail,
  AnnotationThread,
  AssetDetail,
  ProjectDetail,
  ProjectSummary,
} from "../../../shared/model";
import { apiRequest } from "./api-client";

// Agents write while you watch, so the view and the discussion are re-read every few seconds.
const VIEW_REFRESH_MS = 15000;
const DISCUSSION_REFRESH_MS = 10000;

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: () => apiRequest<{ id: string; email: string }>("/api/auth/me"),
  retry: false,
});

export const projectsQuery = queryOptions({
  queryKey: ["projects"],
  queryFn: () => apiRequest<ProjectSummary[]>("/api/projects"),
});

export function projectQuery(projectId: string) {
  return queryOptions({
    queryKey: ["projects", projectId],
    queryFn: () => apiRequest<ProjectDetail>(`/api/projects/${projectId}`),
  });
}

export function assetQuery(assetId: string) {
  return queryOptions({
    queryKey: ["assets", assetId],
    queryFn: () => apiRequest<AssetDetail>(`/api/assets/${assetId}`),
  });
}

export function alignmentItemQuery(itemId: string) {
  return queryOptions({
    queryKey: ["alignment-items", itemId],
    queryFn: () => apiRequest<AlignmentItemDetail>(`/api/alignment-items/${itemId}`),
    refetchInterval: VIEW_REFRESH_MS,
  });
}

export function threadQuery(annotationId: string) {
  return queryOptions({
    queryKey: ["annotations", annotationId],
    queryFn: () => apiRequest<AnnotationThread>(`/api/annotations/${annotationId}`),
    refetchInterval: DISCUSSION_REFRESH_MS,
  });
}

export const agentTokensQuery = queryOptions({
  queryKey: ["agent-tokens"],
  queryFn: () => apiRequest<AgentToken[]>("/api/agent-tokens"),
});

/** A change to the data: afterwards everything on screen is read again, also when it was refused. */
export function useAction<Variables, Result = unknown>(
  action: (variables: Variables) => Promise<Result>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSettled: () => queryClient.invalidateQueries(),
    onError: (error) => toast.error(error.message),
  });
}
