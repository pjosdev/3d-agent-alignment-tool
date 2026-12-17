import { createFileRoute } from "@tanstack/react-router";

import { AlignmentItemPage } from "../features/alignment/alignment-item-page";

type ItemSearch = { annotation?: string };

export const Route = createFileRoute("/alignment-items/$itemId")({
  validateSearch: (search: Record<string, unknown>): ItemSearch => {
    if (typeof search.annotation === "string") {
      return { annotation: search.annotation };
    }
    return {};
  },
  component: AlignmentItemRoute,
});

function AlignmentItemRoute() {
  const { itemId } = Route.useParams();
  const { annotation } = Route.useSearch();
  const navigate = Route.useNavigate();

  function selectAnnotation(annotationId: string | undefined) {
    void navigate({ search: { annotation: annotationId }, resetScroll: false });
  }

  return (
    <AlignmentItemPage
      key={itemId}
      itemId={itemId}
      annotationId={annotation}
      onSelectAnnotation={selectAnnotation}
    />
  );
}
