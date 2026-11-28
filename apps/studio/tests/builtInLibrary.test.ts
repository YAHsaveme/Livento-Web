import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  fetchLibraryFile,
  findLibraryArtifact,
  formatDuration,
  isLibraryItemInUse,
  itemsForShape,
  itemsOfKind,
  libraryDisplayName,
  libraryFileName,
  libraryPickMessage,
  libraryUrl,
  loadLibraryManifest,
  parseLibraryManifest,
  resolveLibraryPick,
  LIBRARY_IN_USE_MESSAGE,
  LIBRARY_UNAVAILABLE_MESSAGE,
  LIBRARY_UPLOAD_FAILED_MESSAGE,
  type LibraryItem,
} from "../src/features/studio-actions/builtInLibrary.ts";
import type { Artifact, SessionAssetAttachment } from "../src/types.ts";

const background = {
  id: "peach",
  kind: "background",
  title: "Hồng đào",
  file: "backgrounds/peach.webp",
};
const sticker = { id: "sale", kind: "sticker", title: "Giảm giá", file: "stickers/sale.png" };
const song = {
  id: "chill-jazz",
  kind: "music",
  title: "Chill jazz",
  file: "music/chill-jazz.mp3",
  mood: "Jazz",
  duration_sec: 105,
  credit: "Pro Sensory, CC0",
};
const manifestOf = (...items: unknown[]) => ({ version: 1, items });
const parseOne = (entry: unknown) => parseLibraryManifest(manifestOf(entry));

// Manifest ---------------------------------------------------------------------------------------

test("a valid manifest keeps every item in order", () => {
  const items = parseLibraryManifest(manifestOf(background, sticker, song));
  assert.deepEqual(
    items.map((item) => item.id),
    ["peach", "sale", "chill-jazz"],
  );
});

test("a music item keeps mood, duration and credit", () => {
  const [item] = parseOne(song);
  assert.deepEqual([item.mood, item.duration_sec, item.credit], ["Jazz", 105, "Pro Sensory, CC0"]);
});

test("a manifest without an items array is refused", () => {
  assert.throws(() => parseLibraryManifest({ version: 1 }), /items array/);
});

test("an unknown kind is refused", () => {
  assert.throws(() => parseOne({ ...background, kind: "video" }), /kind "video"/);
});

test("a duplicate id is refused", () => {
  assert.throws(() => parseLibraryManifest(manifestOf(background, background)), /Duplicate/);
});

test("a path that climbs out of the library is refused", () => {
  assert.throws(
    () => parseOne({ ...background, file: "backgrounds/../secret.webp" }),
    /plain path/,
  );
});

test("a path under another kind's folder is refused", () => {
  assert.throws(() => parseOne({ ...sticker, file: "backgrounds/sale.png" }), /plain path/);
});

test("an extension the kind does not allow is refused", () => {
  assert.throws(() => parseOne({ ...song, file: "music/chill-jazz.png" }), /not allowed/);
});

test("an id with spaces or capitals is refused", () => {
  assert.throws(() => parseOne({ ...background, id: "Peach Bokeh" }), /id must be/);
});

test("an item without a title is refused", () => {
  assert.throws(() => parseOne({ ...background, title: " " }), /title is required/);
});

test("music without a duration is refused", () => {
  assert.throws(() => parseOne({ ...song, duration_sec: 0 }), /duration_sec/);
});

test("music without a credit is refused", () => {
  assert.throws(() => parseOne({ ...song, credit: "" }), /mood and credit/);
});

// Names and URLs -----------------------------------------------------------------------------------

test("an upload is named library-<id>.<extension>", () => {
  assert.equal(libraryFileName(sticker), "library-sale.png");
});

test("an item is fetched from under /library/", () => {
  assert.equal(libraryUrl(song), "/library/music/chill-jazz.mp3");
});

test("durations read as minutes and zero-padded seconds", () => {
  assert.equal(formatDuration(249.24), "4:09");
});

test("itemsOfKind keeps only that kind", () => {
  const items = parseLibraryManifest(manifestOf(background, sticker, song));
  assert.deepEqual(
    itemsOfKind(items, "sticker").map((item) => item.id),
    ["sale"],
  );
});

// Fetching the file ----------------------------------------------------------------------------------

// A static server answers a file with a binary type; a bare Response would say text/plain.
const answer =
  (body: BodyInit | null, { headers, ...init }: ResponseInit = {}) =>
  async () =>
    new Response(body, {
      headers: { "content-type": "application/octet-stream", ...headers },
      ...init,
    });

test("a fetched file is named after the item", async () => {
  const file = await fetchLibraryFile(sticker, answer("png-bytes"));
  assert.equal(file.name, "library-sale.png");
});

test("a fetched file takes its type from the extension, not from the server", async () => {
  const file = await fetchLibraryFile(
    background,
    answer("x", { headers: { "content-type": "application/octet-stream" } }),
  );
  assert.equal(file.type, "image/webp");
});

test("a fetched mp3 is typed audio/mpeg", async () => {
  const file = await fetchLibraryFile(song, answer("x"));
  assert.equal(file.type, "audio/mpeg");
});

test("a fetched file keeps its bytes", async () => {
  const file = await fetchLibraryFile(sticker, answer("Giảm giá"));
  assert.equal(await file.text(), "Giảm giá");
});

test("a fetch is made for the item's own URL", async () => {
  const urls: string[] = [];
  await fetchLibraryFile(sticker, async (url) => {
    urls.push(url);
    return new Response("x", { headers: { "content-type": "image/png" } });
  });
  assert.deepEqual(urls, ["/library/stickers/sale.png"]);
});

test("a missing file is refused", async () => {
  await assert.rejects(fetchLibraryFile(sticker, answer("no", { status: 404 })), /404/);
});

test("an app page sent in place of the file is refused", async () => {
  await assert.rejects(
    fetchLibraryFile(
      sticker,
      answer("<html></html>", { headers: { "content-type": "text/html" } }),
    ),
    /came back as a page/,
  );
});

test("an empty file is refused", async () => {
  await assert.rejects(fetchLibraryFile(sticker, answer("")), /empty/);
});

test("the manifest is loaded and checked", async () => {
  const items = await loadLibraryManifest(answer(JSON.stringify(manifestOf(background))));
  assert.equal(items[0].title, "Hồng đào");
});

test("a manifest that answers an error is refused", async () => {
  await assert.rejects(loadLibraryManifest(answer("", { status: 500 })), /500/);
});

// Reusing an earlier upload ------------------------------------------------------------------------------

const artifact = (id: string, fileName: string) =>
  ({
    id,
    tenant_id: "t",
    type: "image",
    url: `https://x/${id}`,
    status: "ready",
    metadata: { file_name: fileName },
  }) as Artifact;
const attached = (artifactID: string) =>
  ({ id: `att-${artifactID}`, artifact_id: artifactID, role: "overlay" }) as SessionAssetAttachment;
const [peach, sale, jazz] = parseLibraryManifest(manifestOf(background, sticker, song)) as [
  LibraryItem,
  LibraryItem,
  LibraryItem,
];

test("an earlier upload is found by its library file name", () => {
  const media = [artifact("a1", "other.png"), artifact("a2", "library-sale.png")];
  assert.equal(findLibraryArtifact(media, sale)?.id, "a2");
});

test("a file the person named differently is not mistaken for the item", () => {
  assert.equal(findLibraryArtifact([artifact("a1", "sale.png")], sale), undefined);
});

test("an item with an earlier upload in the session is in use", () => {
  assert.equal(
    isLibraryItemInUse([attached("a2")], [artifact("a2", "library-sale.png")], sale),
    true,
  );
});

test("an item uploaded but not in the session is not in use", () => {
  assert.equal(isLibraryItemInUse([], [artifact("a2", "library-sale.png")], sale), false);
});

test("the slots show the item's title instead of the file name", () => {
  assert.equal(libraryDisplayName("library-peach.webp", [peach, sale]), "Hồng đào");
});

test("a name the library did not make has no display title", () => {
  assert.equal(libraryDisplayName("holiday.webp", [peach, sale]), undefined);
});

function spies(uploaded: Artifact | null = artifact("up-1", "library-peach.webp")) {
  const calls: string[] = [];
  return {
    calls,
    upload: async (file: File) => {
      calls.push(`upload:${file.name}:${file.type}`);
      return uploaded;
    },
    fetchFile: async (item: LibraryItem) => {
      calls.push(`fetch:${item.id}`);
      return new File(["x"], libraryFileName(item), { type: "image/webp" });
    },
  };
}

test("a pick with an earlier upload makes no fetch and no upload", async () => {
  const spy = spies();
  await resolveLibraryPick({
    item: peach,
    usableMedia: [artifact("a1", "library-peach.webp")],
    assets: [],
    ...spy,
  });
  assert.deepEqual(spy.calls, []);
});

test("a pick with an earlier upload reuses that artifact", async () => {
  const pick = await resolveLibraryPick({
    item: peach,
    usableMedia: [artifact("a1", "library-peach.webp")],
    assets: [],
    ...spies(),
  });
  assert.deepEqual(pick, { status: "ready", artifact: artifact("a1", "library-peach.webp") });
});

test("a pick already in the session is reported and nothing is sent", async () => {
  const spy = spies();
  const pick = await resolveLibraryPick({
    item: peach,
    usableMedia: [artifact("a1", "library-peach.webp")],
    assets: [attached("a1")],
    ...spy,
  });
  assert.deepEqual([pick.status, spy.calls], ["in-use", []]);
});

test("a first pick fetches the file then uploads it under its library name", async () => {
  const spy = spies();
  await resolveLibraryPick({ item: peach, usableMedia: [], assets: [], ...spy });
  assert.deepEqual(spy.calls, ["fetch:peach", "upload:library-peach.webp:image/webp"]);
});

test("a first pick returns the uploaded artifact", async () => {
  const pick = await resolveLibraryPick({ item: peach, usableMedia: [], assets: [], ...spies() });
  assert.deepEqual(pick, { status: "ready", artifact: artifact("up-1", "library-peach.webp") });
});

test("a file that cannot be fetched is reported and nothing is uploaded", async () => {
  const calls: string[] = [];
  const pick = await resolveLibraryPick({
    item: jazz,
    usableMedia: [],
    assets: [],
    fetchFile: async () => {
      throw new Error("offline");
    },
    upload: async (file) => {
      calls.push(file.name);
      return null;
    },
  });
  assert.deepEqual([pick.status, calls], ["unavailable", []]);
});

test("a refused upload is reported", async () => {
  const pick = await resolveLibraryPick({
    item: peach,
    usableMedia: [],
    assets: [],
    ...spies(null),
  });
  assert.equal(pick.status, "upload-failed");
});

test("an in-use pick says so in the caller's words", () => {
  assert.equal(libraryPickMessage({ status: "in-use" }, "Ảnh này đã có"), "Ảnh này đã có");
});

test("an in-use pick has a default message", () => {
  assert.equal(libraryPickMessage({ status: "in-use" }), LIBRARY_IN_USE_MESSAGE);
});

test("an unavailable file has its own message", () => {
  assert.equal(libraryPickMessage({ status: "unavailable" }), LIBRARY_UNAVAILABLE_MESSAGE);
});

test("a failed upload says so at the control, never silently", () => {
  assert.equal(libraryPickMessage({ status: "upload-failed" }), LIBRARY_UPLOAD_FAILED_MESSAGE);
});

// The shipped library on disk ----------------------------------------------------------------------------

const libraryDir = fileURLToPath(new URL("../public/library/", import.meta.url));
const shipped = parseLibraryManifest(
  JSON.parse(readFileSync(join(libraryDir, "manifest.json"), "utf8")),
);
const filesOnDisk = ["backgrounds", "stickers", "music"].flatMap((folder) =>
  readdirSync(join(libraryDir, folder)).map((name) => `${folder}/${name}`),
);
const MAGIC: Record<string, (bytes: Buffer) => boolean> = {
  webp: (bytes) =>
    bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
  png: (bytes) => bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
  mp3: (bytes) =>
    bytes.toString("ascii", 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
};

test("every file the manifest names exists and has content", () => {
  const empty = shipped.filter((item) => statSync(join(libraryDir, item.file)).size === 0);
  assert.deepEqual(empty, []);
});

test("every file on disk is listed in the manifest", () => {
  const listed = new Set(shipped.map((item) => item.file));
  assert.deepEqual(
    filesOnDisk.filter((file) => !listed.has(file)),
    [],
  );
});

test("each file's bytes match its extension", () => {
  const wrong = shipped.filter((item) => {
    const bytes = readFileSync(join(libraryDir, item.file));
    return !MAGIC[item.file.split(".").pop() ?? ""]?.(bytes);
  });
  assert.deepEqual(
    wrong.map((item) => item.id),
    [],
  );
});

test("the library ships 8 backgrounds, 5 overlays, 8 stickers and 4 songs", () => {
  assert.deepEqual(
    (["background", "overlay", "sticker", "music"] as const).map(
      (kind) => itemsOfKind(shipped, kind).length,
    ),
    [8, 5, 8, 4],
  );
});

test("every shape has a background and an overlay made for it", () => {
  for (const format of ["portrait", "landscape", "square"] as const)
    for (const kind of ["background", "overlay"] as const)
      assert.ok(itemsForShape(shipped, kind, format).length > 0, `${kind} for ${format}`);
});

test("a landscape stream sees only landscape pictures, the others only portrait ones", () => {
  const ids = (format: "portrait" | "landscape" | "square") =>
    itemsForShape(shipped, "overlay", format).map((item) => item.id);
  assert.deepEqual(ids("landscape"), ["ke-nuoc-hoa-ngang", "quay-do-qua-ngang", "vt-quay-ngang"]);
  assert.deepEqual(ids("portrait"), ["ke-nuoc-hoa-doc", "quay-do-qua-doc"]);
  assert.deepEqual(ids("square"), ids("portrait"));
});

test("an orientation other than portrait or landscape is refused", () => {
  assert.throws(() => parseOne({ ...background, orientation: "wide" }), /orientation/);
});

test("an orientation on a sticker or a song is refused", () => {
  assert.throws(() => parseOne({ ...sticker, orientation: "portrait" }), /only applies/);
});

test("a picture without an orientation is a portrait one", () => {
  assert.deepEqual(
    itemsForShape(parseLibraryManifest(manifestOf(background)), "background", "portrait").length,
    1,
  );
  assert.deepEqual(
    itemsForShape(parseLibraryManifest(manifestOf(background)), "background", "landscape").length,
    0,
  );
});

test("every song's credit author is named in LICENSES.md", () => {
  const licenses = readFileSync(join(libraryDir, "LICENSES.md"), "utf8");
  const missing = itemsOfKind(shipped, "music").filter(
    (item) => !licenses.includes(item.credit?.split(",")[0] ?? "?"),
  );
  assert.deepEqual(
    missing.map((item) => item.id),
    [],
  );
});

test("every song file is named in LICENSES.md", () => {
  const licenses = readFileSync(join(libraryDir, "LICENSES.md"), "utf8");
  const missing = itemsOfKind(shipped, "music").filter((item) => !licenses.includes(item.file));
  assert.deepEqual(
    missing.map((item) => item.id),
    [],
  );
});

test("the library stays under 15 MiB", (t) => {
  const bytes = filesOnDisk.reduce((sum, file) => sum + statSync(join(libraryDir, file)).size, 0);
  t.diagnostic(
    `built-in library: ${filesOnDisk.length} files, ${(bytes / 1024 / 1024).toFixed(2)} MiB`,
  );
  assert.ok(bytes < 15 * 1024 * 1024, `${bytes} bytes`);
});
