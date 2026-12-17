import { createFileRoute } from "@tanstack/react-router";

import { AssetPage } from "../features/assets/asset-page";

export const Route = createFileRoute("/assets/$assetId")({ component: AssetRoute });

function AssetRoute() {
  const { assetId } = Route.useParams();
  return <AssetPage key={assetId} assetId={assetId} />;
}
