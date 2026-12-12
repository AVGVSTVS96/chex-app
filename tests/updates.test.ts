import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { scheduler } from "node:timers/promises";

import * as z from "zod";

import { nativeBuild } from "../src/chex/native-build";
import { publish, serve } from "../updates/store.mjs";
import { nth } from "./nth";

const Asset = z.object({
  url: z.string(),
  contentType: z.string(),
  hash: z.string(),
  key: z.string(),
});

const Manifest = z.object({
  id: z.string(),
  runtimeVersion: z.string(),
  launchAsset: Asset,
  assets: z.array(Asset),
  extra: z.object({ expoClient: z.unknown() }),
});

const made: string[] = [];

after(
  async () =>
    await Promise.all(
      made.map(async (dir) => {
        await rm(dir, { recursive: true, force: true });
      }),
    ),
);

const scratch = async (prefix: string) => {
  const dir = await mkdtemp(path.join(tmpdir(), prefix));
  made.push(dir);

  return dir;
};

const exported = async (bundle = "bundle") => {
  const dist = await scratch("dist-");
  await mkdir(path.join(dist, "_expo/static/js/ios"), { recursive: true });
  await mkdir(path.join(dist, "assets"));
  await writeFile(path.join(dist, "_expo/static/js/ios/entry-1.hbc"), bundle);
  await writeFile(path.join(dist, "assets/abc"), "image");
  await writeFile(
    path.join(dist, "metadata.json"),
    JSON.stringify({
      fileMetadata: {
        ios: {
          bundle: "_expo/static/js/ios/entry-1.hbc",
          assets: [{ path: "assets/abc", ext: "png" }],
        },
      },
    }),
  );

  return dist;
};

const store = async () => {
  const dir = await scratch("updates-");
  const server = serve(dir).listen(0);
  await once(server, "listening");
  const { port } = z.object({ port: z.number() }).parse(server.address());
  const origin = `http://localhost:${port}`;

  return { dir, server, origin, expoConfig: { updates: { url: `${origin}/manifest` } } };
};

const manifest = async (origin: string, runtime: string) =>
  await fetch(`${origin}/manifest`, {
    headers: {
      "expo-protocol-version": "1",
      "expo-platform": "ios",
      "expo-runtime-version": runtime,
    },
  });

test("serves the latest update for a runtime, with assets the app can verify", async (t) => {
  const { dir, server, origin, expoConfig } = await store();
  t.after(() => server.close());
  await mkdir(path.join(dir, "ios/abc123"), { recursive: true });
  await publish({
    dir,
    dist: await exported(),
    platform: "ios",
    runtimeVersion: "abc123",
    expoConfig,
  });

  const response = await manifest(origin, "abc123");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("expo-protocol-version"), "1");
  const update = Manifest.parse(await response.json());
  assert.equal(update.runtimeVersion, "abc123");
  assert.match(update.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u);
  assert.deepEqual(update.extra.expoClient, expoConfig);

  await Promise.all(
    [update.launchAsset, ...update.assets].map(async (asset) => {
      const file = await fetch(asset.url);
      assert.equal(file.headers.get("content-type"), asset.contentType);

      const hash = createHash("sha256")
        .update(Buffer.from(await file.arrayBuffer()))
        .digest("base64url");

      assert.equal(hash, asset.hash);
    }),
  );

  assert.equal(nth(update.assets, 0).key, createHash("md5").update("image").digest("hex"));
});

test("serves an asset whose hash starts with a dash", async (t) => {
  const { dir, server, origin, expoConfig } = await store();
  t.after(() => server.close());
  await mkdir(path.join(dir, "ios/abc123"), { recursive: true });

  const bundle =
    Array.from({ length: 1000 }, (_, i) => `bundle ${i}`).find((text) =>
      createHash("sha256").update(text).digest("base64url").startsWith("-"),
    ) ?? "";

  await publish({
    dir,
    dist: await exported(bundle),
    platform: "ios",
    runtimeVersion: "abc123",
    expoConfig,
  });

  const response = await manifest(origin, "abc123");
  const update = Manifest.parse(await response.json());
  assert.ok(update.launchAsset.hash.startsWith("-"));

  const file = await fetch(update.launchAsset.url);
  assert.equal(file.status, 200);
});

test("has no update for a runtime without one", async (t) => {
  const { server, origin } = await store();
  t.after(() => server.close());
  const response = await manifest(origin, "unknown");
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("expo-protocol-version"), "1");
});

test("refuses to publish for a runtime no native build has", async (t) => {
  const { dir, server, expoConfig } = await store();
  t.after(() => server.close());
  await assert.rejects(
    publish({ dir, dist: await exported(), platform: "ios", runtimeVersion: "new", expoConfig }),
    /no native build has runtime new/u,
  );
});

test("publishing the same export again leaves the update as it was", async (t) => {
  const { dir, server, expoConfig } = await store();
  t.after(() => server.close());
  await mkdir(path.join(dir, "ios/abc123"), { recursive: true });
  const dist = await exported();
  const update = { dir, dist, platform: "ios", runtimeVersion: "abc123", expoConfig };
  const firstPublish = await publish(update);
  assert.equal(firstPublish.published, true);
  const first = await readFile(path.join(dir, "ios/abc123/manifest.json"), "utf-8");
  const again = await publish(update);
  assert.equal(again.published, false);
  assert.equal(await readFile(path.join(dir, "ios/abc123/manifest.json"), "utf-8"), first);
});

test("serves the install link's page, manifest and build, never cached", async (t) => {
  const { dir, server, origin } = await store();
  t.after(() => server.close());
  await mkdir(path.join(dir, "install"));
  await writeFile(path.join(dir, "install/index.html"), "<a>Install</a>");
  await writeFile(path.join(dir, "install/manifest.plist"), "<plist/>");

  const page = await fetch(`${origin}/install/`);
  assert.equal(page.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(page.headers.get("cache-control"), "no-cache");
  assert.equal(await page.text(), "<a>Install</a>");

  const plist = await fetch(`${origin}/install/manifest.plist`);
  assert.equal(plist.headers.get("content-type"), "application/xml");
  const missing = await fetch(`${origin}/install/chex-1.ipa`);
  assert.equal(missing.status, 404);
  const outside = await fetch(`${origin}/install/..%2Fios`);
  assert.equal(outside.status, 404);
});

test("an ask for the link's build waits until a newer one goes up", async (t) => {
  const { dir, server, origin } = await store();
  t.after(() => server.close());

  const put = async (version: number) => {
    await mkdir(path.join(dir, "install"), { recursive: true });
    await writeFile(path.join(dir, "install/latest.json.part"), JSON.stringify({ version }));
    await rename(path.join(dir, "install/latest.json.part"), path.join(dir, "install/latest.json"));
  };

  const ask = async (seen?: number) => {
    const response = await fetch(
      `${origin}/install/latest.json${seen === undefined ? "" : `?after=${seen}`}`,
    );

    return z.object({ version: z.number() }).parse(await response.json());
  };

  assert.deepEqual(await ask(), { version: 0 });
  await put(7);

  const asked = ask(7);
  const early = await Promise.race([asked, scheduler.wait(300)]);
  assert.equal(early, undefined);

  await put(8);
  assert.deepEqual(await asked, { version: 8 });
  assert.deepEqual(await ask(3), { version: 8 });
});

test("a renewed profile needs a native install even when the runtime is unchanged", () => {
  const link = { version: 808, runtime: "same", install: "install" };
  assert.deepEqual(nativeBuild(link, "same", "807"), link);
  assert.deepEqual(nativeBuild(link, "different", "808"), link);
  assert.equal(nativeBuild(link, "same", "808"), undefined);
  assert.equal(nativeBuild(link, "same", null), undefined);
  assert.equal(nativeBuild(undefined, "same", "807"), undefined);
});

test("the install watch reports the build and JS actually running, independently of publication", async (t) => {
  const { dir, server, origin } = await store();
  t.after(() => server.close());
  const id = "3d62f581-5a8a-7dd4-4022-3ec2105230fc";
  const watch = `${origin}/install/latest.json?device=iphone&build=807&update=${id}`;
  const response = await fetch(watch);
  assert.equal(response.status, 200);
  const file = path.join(dir, "iphone.json");
  const data = await readFile(file, "utf-8");
  const report = z.object({ build: z.number(), update: z.string() }).parse(JSON.parse(data));
  assert.deepEqual(report, { build: 807, update: id });
  await fetch(watch.replace("iphone", "ipad").replace(id, "unknown"));
  await assert.rejects(readFile(path.join(dir, "ipad.json")));
});
