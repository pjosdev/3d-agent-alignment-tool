// Types shared by the server and the web app.

export const ANNOTATION_STATUSES = ["open", "agreed", "rejected"] as const;
export type AnnotationStatus = (typeof ANNOTATION_STATUSES)[number];

/** Sent with every list of statements an agent gets. */
export const STATUS_RULE =
  "agreed = build it. rejected = do not build it. open = not decided: ask, don't assume.";

export type AuthorKind = "you" | "agent";
export type MessageKind = "reply" | "saved_value";
export type ContextKind = "image" | "link";
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/** A rectangle on an image, as fractions (0 to 1) of its width and height. */
export type Box = { x: number; y: number; width: number; height: number };

export type StatusCounts = Record<AnnotationStatus, number>;
export type NamedReference = { id: string; name: string };
export type AssetWithCounts = NamedReference & { counts: StatusCounts };
export type AssetSummary = AssetWithCounts & {
  parents: NamedReference[];
  childCount: number;
  viewCount: number;
  contextCount: number;
};

export type ProjectSummary = NamedReference & { assetCount: number };
export type ProjectDetail = NamedReference & { assets: AssetSummary[] };

export type AlignmentItemSummary = {
  id: string;
  title: string;
  width: number;
  height: number;
  counts: StatusCounts;
};

export type ContextItem = {
  id: string;
  kind: ContextKind;
  title: string;
  note: string;
  url: string | null;
  hasImage: boolean;
};

export type AssetDetail = NamedReference & {
  project: NamedReference;
  parents: NamedReference[];
  children: AssetWithCounts[];
  alignmentItems: AlignmentItemSummary[];
  contextItems: ContextItem[];
};

export type Annotation = {
  id: string;
  number: number;
  box: Box;
  statement: string;
  status: AnnotationStatus;
  createdBy: string;
};

export type AlignmentItemDetail = {
  id: string;
  title: string;
  width: number;
  height: number;
  asset: NamedReference;
  project: NamedReference;
  annotations: Annotation[];
};

export type AgentPage = { title: string; html: string };

export type ThreadMessage = {
  id: number;
  kind: MessageKind;
  author: AuthorKind;
  authorName: string;
  text: string;
  data: JsonValue;
  page: AgentPage | null;
  /** For a saved value: the title of the page it was saved from. */
  savedFromPage: string | null;
  createdAt: string;
};

export type AnnotationThread = {
  annotation: Annotation;
  alignmentItem: { id: string; title: string };
  asset: NamedReference;
  messages: ThreadMessage[];
};

export type AgentToken = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
};
