// What agents are told. This is the only documentation an agent gets, so it has to be complete.
import { STATUS_RULE } from "../../shared/model";

export const INSTRUCTIONS = `Align holds what the user and their agents have agreed should be built, before modelling starts.

Structure: a project has assets. An asset can have several parents and children. Each asset has
alignment items (views of a building: one image each, with annotations) and context items (material
references and links, with a note on what to take from each).

An annotation is a box on a view, one statement, and a status. ${STATUS_RULE}
Only the user can change a status.

You can add assets (create_asset), put an existing asset under another (add_child), add context items
(add_context_link, add_context_image), and upload image files from your computer as views or context
images (create_upload_link). What you add counts at once, with no approval from the user, and you
can't rename, edit or delete it. So search first, and get it right.

Before modelling an asset, call get_agreements and get_asset. Build what is agreed. If something you
need is not covered, ask. Do not invent it.

To annotate a view: search, get_asset, get_image, add_annotations.
To answer the user: get_waiting, get_thread, reply. The user reads your replies in the web app. You
only see theirs when you call these.`;

export const PAGE_DESCRIPTION = `Your own space in the discussion. Put in it whatever helps settle the point: any
self-contained HTML, CSS and JavaScript you like (a visualisation, controls the user adjusts, a comparison,
a diagram, a 3D view, anything). It runs in a sandboxed frame inside the discussion.

Before your code runs, the page gets window.align:
  align.image        the whole view, as a data URL
  align.box          this annotation's rectangle, as fractions of the image: {x, y, width, height}
  align.imageWidth   the view's width in pixels
  align.imageHeight  the view's height in pixels
  align.values       what the user last saved from a page with this title, or null
  align.save(values) asks to save any JSON the user chose. The app shows it under your page with its own
                     Save button and stores it only when the user presses that, so don't tell them it
                     is saved. You get it back from get_thread and get_agreements.
Use what you need and ignore the rest. The frame grows to the height of your page.`;
