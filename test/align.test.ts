import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";

import { boxToPixels } from "../server/data/media";
import type { AssetDetail, AnnotationThread, ProjectDetail } from "../shared/model";
import {
  call,
  connectAgent,
  ORIGIN,
  sendRequest,
  signIn,
  TEST_EMAIL,
  TEST_PASSWORD,
  testImage,
  useTool,
} from "./helpers";

async function createProject(cookie: string, name: string) {
  const response = await call("/api/projects", { cookie, json: { name } });
  return ((await response.json()) as { id: string }).id;
}

async function createAsset(cookie: string, projectId: string, name: string, parentId?: string) {
  const response = await call(`/api/projects/${projectId}/assets`, {
    cookie,
    json: { name, parentId },
  });
  return ((await response.json()) as { id: string }).id;
}

async function addView(cookie: string, assetId: string, title: string) {
  const response = await call(`/api/assets/${assetId}/alignment-items`, {
    cookie,
    form: { title, file: testImage() },
  });
  expect(response.status).toBe(200);
  return ((await response.json()) as { id: string }).id;
}

describe("sign-in", () => {
  it("lets nobody in without an account", async () => {
    expect((await call("/api/projects")).status).toBe(401);
    expect((await call("/mcp", { json: {} })).status).toBe(401);
    const signUp = await call("/api/auth/register", { json: { email: "a@b.co", password: "x" } });
    expect(signUp.status).toBe(400);
    const stranger = await call("/api/auth/login", {
      json: { email: "stranger@align.test", password: "whatever password" },
    });
    expect(stranger.status).toBe(401);
  });

  it("locks out whoever keeps guessing, and not you", async () => {
    await signIn();
    const stranger = {
      json: { email: TEST_EMAIL, password: "wrong password" },
      ipAddress: "203.0.113.7",
    };
    for (let i = 0; i < 5; i++) {
      expect((await call("/api/auth/login", stranger)).status).toBe(401);
    }
    expect((await call("/api/auth/login", stranger)).status).toBe(429);

    const you = await call("/api/auth/login", {
      json: { email: TEST_EMAIL, password: TEST_PASSWORD },
      ipAddress: "198.51.100.2",
    });
    expect(you.status).toBe(200);
  });
});

describe("projects and assets", () => {
  it("puts one asset under two parents, and refuses loops and other projects", async () => {
    const cookie = await signIn();
    const londonId = await createProject(cookie, "LondonGameProject");
    const romeId = await createProject(cookie, "RomeGameProject");
    const layoutA = await createAsset(cookie, londonId, "town-layout_A");
    const layoutB = await createAsset(cookie, londonId, "town-layout_B");
    const building = await createAsset(cookie, londonId, "building-7", layoutA);
    const romanAsset = await createAsset(cookie, romeId, "forum");

    const link = await call(`/api/assets/${layoutB}/children`, {
      cookie,
      json: { childId: building },
    });
    expect(link.status).toBe(200);
    const detail = (await (
      await call(`/api/assets/${building}`, { cookie })
    ).json()) as AssetDetail;
    expect(detail.parents.map((parent) => parent.name)).toEqual(["town-layout_A", "town-layout_B"]);

    const loop = await call(`/api/assets/${building}/children`, {
      cookie,
      json: { childId: layoutA },
    });
    expect(loop.status).toBe(400);
    const otherProject = await call(`/api/assets/${layoutA}/children`, {
      cookie,
      json: { childId: romanAsset },
    });
    expect(otherProject.status).toBe(400);
  });

  it("takes views and context items, and only real images", async () => {
    const cookie = await signIn();
    const projectId = await createProject(cookie, "Images");
    const assetId = await createAsset(cookie, projectId, "storefront");
    await addView(cookie, assetId, "front");

    const notAnImage = await call(`/api/assets/${assetId}/alignment-items`, {
      cookie,
      form: { title: "nope", file: new File(["<svg/>"], "a.png", { type: "image/png" }) },
    });
    expect(notAnImage.status).toBe(400);

    await call(`/api/assets/${assetId}/context-items`, {
      cookie,
      form: { title: "Brick", note: "Use this bond", file: testImage("brick.png") },
    });
    await call(`/api/assets/${assetId}/context-items`, {
      cookie,
      form: { title: "Trim sheets", note: "Layout only", url: "https://example.com/trim" },
    });
    const badLink = await call(`/api/assets/${assetId}/context-items`, {
      cookie,
      form: { title: "Bad", note: "", url: "javascript:alert(1)" },
    });
    expect(badLink.status).toBe(400);

    const detail = (await (await call(`/api/assets/${assetId}`, { cookie })).json()) as AssetDetail;
    expect(detail.alignmentItems).toMatchObject([{ title: "front", width: 40, height: 20 }]);
    expect(detail.contextItems.map((item) => item.kind).sort()).toEqual(["image", "link"]);
  });
});

describe("agents over MCP", () => {
  it("annotate, hear back, and read what was agreed", async () => {
    const cookie = await signIn();
    const projectId = await createProject(cookie, "Alignment");
    const assetId = await createAsset(cookie, projectId, "corner-shop");
    const itemId = await addView(cookie, assetId, "front");
    const { client, token } = await connectAgent(cookie);

    const listed = await client.listTools();
    expect(listed.tools.map((tool) => tool.name).sort()).toEqual([
      "add_annotations",
      "add_child",
      "add_context_image",
      "add_context_link",
      "create_asset",
      "create_upload_link",
      "get_agreements",
      "get_asset",
      "get_image",
      "get_thread",
      "get_waiting",
      "reply",
      "reword",
      "search",
    ]);
    // Codex asks before any tool not declared harmless, and refuses it when it can't ask.
    const addOnlyTools = listed.tools.filter((tool) => tool.annotations?.destructiveHint === false);
    expect(addOnlyTools.map((tool) => tool.name).sort()).toEqual([
      "add_annotations",
      "add_child",
      "add_context_image",
      "add_context_link",
      "create_asset",
      "create_upload_link",
      "reply",
    ]);

    const found = await useTool(client, "search", { query: "corner", project: "alignment" });
    expect(JSON.parse(found.text).assets).toMatchObject([{ asset_id: assetId }]);

    const image = await useTool(client, "get_image", { id: itemId });
    expect(image.content[1]).toMatchObject({ type: "image", mimeType: "image/png" });

    const added = await useTool(client, "add_annotations", {
      alignment_item_id: itemId,
      annotations: [
        { x: 0.1, y: 0.1, width: 0.4, height: 0.5, statement: "The window is flat" },
        { x: 0.6, y: 0.2, width: 0.3, height: 0.7, statement: "The door is recessed" },
      ],
    });
    const [window, door] = JSON.parse(added.text).added as { id: string; number: number }[];
    expect([window?.number, door?.number]).toEqual([1, 2]);
    const windowId = window?.id ?? "";
    const doorId = door?.id ?? "";

    const offImage = await useTool(client, "add_annotations", {
      alignment_item_id: itemId,
      annotations: [{ x: 0.9, y: 0.1, width: 0.5, height: 0.5, statement: "Too wide" }],
    });
    expect(offImage.isError).toBe(true);

    // The person disagrees.
    await call(`/api/annotations/${windowId}/messages`, {
      cookie,
      json: { text: "No, it clearly curves." },
    });
    const waiting = await useTool(client, "get_waiting", { asset_id: assetId });
    expect(JSON.parse(waiting.text).waiting).toMatchObject([
      { annotation_id: windowId, your_last_message: { text: "No, it clearly curves." } },
    ]);

    // The agent answers with a page of its own.
    await useTool(client, "reword", { annotation_id: windowId, statement: "The window curves" });
    const replied = await useTool(client, "reply", {
      annotation_id: windowId,
      text: "Pick how much.",
      data: { options: [1, 2, 3] },
      page: { title: "Picker", html: "<button onclick='align.save({pick: 2})'>2</button>" },
    });
    expect(replied.isError).toBe(false);
    const nothingLeft = await useTool(client, "get_waiting", {});
    expect(JSON.parse(nothingLeft.text).waiting).toEqual([]);

    const threadResponse = await call(`/api/annotations/${windowId}`, { cookie });
    const thread = (await threadResponse.json()) as AnnotationThread;
    const pageMessageId = thread.messages.find((message) => message.page)?.id;

    // The person saves from the page, then agrees one and rejects the other.
    for (const pick of [1, 3]) {
      await call(`/api/annotations/${windowId}/saved-values`, {
        cookie,
        json: { pageMessageId, values: { pick } },
      });
    }
    // Agreeing to wording that has changed since it was read is refused.
    const stale = await call(`/api/annotations/${windowId}`, {
      cookie,
      method: "PATCH",
      json: { status: "agreed", statement: "The window is flat" },
    });
    expect(stale.status).toBe(409);
    await call(`/api/annotations/${windowId}`, {
      cookie,
      method: "PATCH",
      json: { status: "agreed", statement: "The window curves" },
    });
    await call(`/api/annotations/${doorId}`, {
      cookie,
      method: "PATCH",
      json: { status: "rejected", statement: "The door is recessed" },
    });

    const agreements = await useTool(client, "get_agreements", { asset_id: assetId });
    expect(JSON.parse(agreements.text).statements).toMatchObject([
      { statement: "The window curves", status: "agreed", saved_values: { Picker: { pick: 3 } } },
      { statement: "The door is recessed", status: "rejected" },
    ]);

    // Decided statements are locked, and a token opens nothing but MCP.
    const locked = await useTool(client, "reword", { annotation_id: windowId, statement: "Flat" });
    expect(locked.isError).toBe(true);
    const viaApi = await call(`/api/annotations/${windowId}`, {
      token,
      method: "PATCH",
      json: { status: "open" },
    });
    expect(viaApi.status).toBe(401);
    const savingViaApi = await call(`/api/annotations/${windowId}/saved-values`, {
      token,
      json: { pageMessageId, values: { pick: 9 } },
    });
    expect(savingViaApi.status).toBe(401);
  });

  it("add assets and context that count at once", async () => {
    const cookie = await signIn();
    const projectId = await createProject(cookie, "Additions");
    const layoutId = await createAsset(cookie, projectId, "town-layout_A");
    const beamId = await createAsset(cookie, projectId, "wooden-beam_A");
    const { client } = await connectAgent(cookie, "adder");

    const created = await useTool(client, "create_asset", {
      project: "additions",
      name: "building-7",
      parent_asset_ids: [layoutId],
    });
    expect(created.isError).toBe(false);
    const linked = await useTool(client, "add_child", {
      parent_asset_id: layoutId,
      child_asset_id: beamId,
    });
    expect(linked.isError).toBe(false);
    await useTool(client, "add_context_link", {
      asset_id: layoutId,
      title: "Shopfronts",
      url: "https://example.com/shopfronts",
    });

    // Only the download is faked: the app itself is called directly, not through `fetch`.
    const download = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(testImage(), { headers: { "Content-Type": "image/png" } }),
      )
      .mockResolvedValueOnce(new Response("<html></html>"));
    const addedImage = await useTool(client, "add_context_image", {
      asset_id: layoutId,
      title: "Brick",
      image_url: "https://example.com/brick.png",
    });
    expect(addedImage.isError).toBe(false);
    const notAnImage = await useTool(client, "add_context_image", {
      asset_id: layoutId,
      title: "Not an image",
      image_url: "https://example.com/page",
    });
    expect(notAnImage.isError).toBe(true);
    download.mockRestore();

    const projectResponse = await call(`/api/projects/${projectId}`, { cookie });
    const project = (await projectResponse.json()) as ProjectDetail;
    expect(project.assets).toMatchObject([
      { name: "building-7", childCount: 0, parents: [{ id: layoutId }] },
      { name: "town-layout_A", childCount: 2, viewCount: 0, contextCount: 2, parents: [] },
      { name: "wooden-beam_A", childCount: 0, parents: [{ id: layoutId }] },
    ]);
  });

  it("upload image files through a short-lived link", async () => {
    const cookie = await signIn();
    const projectId = await createProject(cookie, "Uploads");
    const assetId = await createAsset(cookie, projectId, "gin-shop");
    const { client } = await connectAgent(cookie, "uploader");

    const linkResult = await useTool(client, "create_upload_link", { asset_id: assetId });
    const address = linkResult.text.match(/https:\/\/\S+\/api\/upload\/[\w-]+/)?.[0] ?? "";
    expect(address).toContain(`${ORIGIN}/api/upload/`);

    // The way `curl` sends it: a form with no cookie, no token and no Origin header.
    async function upload(to: string, fields: Record<string, string | File>) {
      const form = new FormData();
      for (const [fieldName, value] of Object.entries(fields)) {
        form.set(fieldName, value);
      }
      const response = await sendRequest(new Request(to, { method: "POST", body: form }));
      const reply = (await response.json()) as Record<string, string>;
      return { status: response.status, reply };
    }
    const view = await upload(address, { kind: "view", title: "Front", file: testImage() });
    expect(view.status).toBe(200);
    expect(view.reply.alignment_item_id).toMatch(/^item_/);
    const reference = await upload(address, {
      kind: "context",
      title: "Brick",
      note: "Bond only",
      file: testImage("brick.png"),
    });
    expect(reference.reply.context_item_id).toMatch(/^context_/);

    const notAnImage = new File(["<svg/>"], "a.png", { type: "image/png" });
    const refused = await upload(address, { kind: "view", title: "nope", file: notAnImage });
    expect(refused.status).toBe(400);
    const madeUp = await upload(`${ORIGIN}/api/upload/made-up`, {
      kind: "view",
      title: "Front",
      file: testImage(),
    });
    expect(madeUp.status).toBe(404);
    await env.DB.prepare("UPDATE upload_links SET expires_at = 0").run();
    const tooLate = await upload(address, { kind: "view", title: "Late", file: testImage() });
    expect(tooLate.status).toBe(404);

    const detail = (await (await call(`/api/assets/${assetId}`, { cookie })).json()) as AssetDetail;
    expect(detail.alignmentItems).toMatchObject([{ title: "Front" }]);
    expect(detail.contextItems).toMatchObject([
      { title: "Brick", note: "Bond only", hasImage: true },
    ]);
  });

  it("removes images when what holds them is deleted", async () => {
    const cookie = await signIn();
    const projectId = await createProject(cookie, "Temporary");
    const assetId = await createAsset(cookie, projectId, "shed");
    const itemId = await addView(cookie, assetId, "side");
    expect(await env.MEDIA.head(itemId)).not.toBeNull();

    await call(`/api/projects/${projectId}`, { cookie, method: "DELETE" });
    expect(await env.MEDIA.head(itemId)).toBeNull();
    const projectResponse = await call(`/api/projects/${projectId}`, { cookie });
    expect(projectResponse.status).toBe(404);
    expect((await projectResponse.json()) as ProjectDetail).toHaveProperty("error");
  });
});

describe("boxes", () => {
  it("become pixel rectangles inside the image", () => {
    expect(boxToPixels({ x: 0.25, y: 0.5, width: 0.5, height: 0.5 }, 1000, 800)).toEqual({
      left: 250,
      top: 400,
      width: 500,
      height: 400,
    });
    expect(boxToPixels({ x: 1, y: 1, width: 0.5, height: 0.5 }, 100, 100)).toEqual({
      left: 99,
      top: 99,
      width: 1,
      height: 1,
    });
  });
});

it("isolates projects, files, tokens and MCP tools across registrations", async () => {
  const owner = await signIn();
  const project = await createProject(owner, "Private set");
  const asset = await createAsset(owner, project, "Private object");
  const view = await addView(owner, asset, "Private image");
  const first = await connectAgent(owner);
  const json = { email: "second+user@example.com", password: "a separate password" };
  expect((await call("/api/auth/register", { json })).status).toBe(201);
  expect(
    (
      await call("/api/auth/register", {
        json: { ...json, email: " " + json.email.toUpperCase() + " " },
      })
    ).status,
  ).toBe(409);
  const cookie = (await call("/api/auth/login", { json })).headers
    .get("Set-Cookie")!
    .split(";")[0]!;
  for (const path of ["/api/projects", "/api/agent-tokens"])
    expect(await (await call(path, { cookie })).json()).toEqual([]);
  for (const path of [
    "projects/" + project,
    "assets/" + asset,
    "alignment-items/" + view,
    "media/" + view,
  ]) {
    expect((await call("/api/" + path, { cookie })).status).toBe(404);
  }
  expect((await call("/api/projects/" + project, { cookie, method: "DELETE" })).status).toBe(404);
  const second = await connectAgent(cookie);
  expect(JSON.stringify(await useTool(second.client, "search", {}))).not.toContain(asset);
  expect(
    (await second.client.callTool({ name: "get_image", arguments: { id: view } })).isError,
  ).toBe(true);
  expect((await call("/api/projects/" + project, { cookie: owner })).status).toBe(200);
  await first.client.close();
  await second.client.close();
});

it("rejects usernames and malformed signup addresses", async () => {
  for (const email of [
    "username",
    "missing@",
    "a@b",
    "a@@b.com",
    "a..b@example.com",
    "a@-example.com",
  ]) {
    const response = await call("/api/auth/register", {
      json: { email, password: "a long test password" },
    });
    expect(response.status).toBe(400);
  }
});
