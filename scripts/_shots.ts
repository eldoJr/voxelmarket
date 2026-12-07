/* Temporary: captures README screenshots. Deleted after use. */
import { encode } from "next-auth/jwt";
import { chromium, type BrowserContext, type Page } from "playwright-core";
import { mkdirSync } from "node:fs";
import { db } from "@/server/db";

const BASE = "http://localhost:3000";
const OUT = "docs/screenshots";
const OWNER_EMAIL = "eldomacuacua@icloud.com";
const MIRA_EMAIL = "mira.k@example.invalid";
const COOKIE = "authjs.session-token";
const VIEW = { width: 1440, height: 900 };

async function sessionCookie(user: { id: string; email: string; name: string | null; role: string }) {
  const value = await encode({
    token: { sub: user.id, id: user.id, email: user.email, name: user.name, role: user.role },
    secret: process.env.AUTH_SECRET!,
    salt: COOKIE,
    maxAge: 60 * 60,
  });
  return { name: COOKIE, value, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" as const };
}

async function settle(page: Page, ms = 1500) {
  await page.waitForLoadState("networkidle", { timeout: 90_000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("saved", name);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const realOwner = await db.user.findUniqueOrThrow({ where: { email: OWNER_EMAIL } });
  // Public screenshots: show a neutral name and email, restore the real name afterwards.
  const originalName = realOwner.name;
  await db.user.update({ where: { id: realOwner.id }, data: { name: "Voxel Studio" } });
  const owner = { ...realOwner, name: "Voxel Studio", email: "studio@voxelmarket.dev" };
  const mira = await db.user.upsert({
    where: { email: MIRA_EMAIL },
    create: { email: MIRA_EMAIL, name: "Mira K." },
    update: {},
  });

  const assets = await db.asset.findMany({ where: { ownerId: realOwner.id, published: true }, select: { id: true, title: true } });
  const byTitle = (t: string) => assets.find((a) => a.title === t)?.id;

  // Demo scene with a few models placed, CRDT-stamped by a "seed" replica.
  const layout: [string, [number, number, number], number, number][] = [
    ["Sheen Chair", [0, 0, 0], 0.4, 1.7],
    ["Lantern", [-1.9, 0, -0.9], 0, 1.9],
    ["Boom Box", [1.7, 0, -0.9], -0.5, 1.0],
    ["Fox", [1.5, 0, 1.2], -0.9, 1.1],
    ["Toy Car", [-1.4, 0, 1.3], 0.7, 0.9],
    ["Water Bottle", [0.1, 0, 1.6], 0, 0.8],
  ];
  const state: Record<string, unknown> = {};
  let clock = 1;
  const placed: string[] = [];
  for (const [title, pos, rotY, s] of layout) {
    const assetId = byTitle(title);
    if (!assetId) continue;
    const id = `demo-${title.toLowerCase().replace(/\s+/g, "-")}`;
    placed.push(id);
    state[id] = {
      assetId: { v: assetId, t: [clock++, "seed"] },
      position: { v: pos, t: [clock++, "seed"] },
      rotation: { v: [0, rotY, 0], t: [clock++, "seed"] },
      scale: { v: [s, s, s], t: [clock++, "seed"] },
    };
  }
  const existing = await db.scene.findFirst({ where: { ownerId: realOwner.id, title: "Cozy corner" } });
  const scene = existing
    ? await db.scene.update({ where: { id: existing.id }, data: { state: state as object } })
    : await db.scene.create({
        data: {
          title: "Cozy corner",
          ownerId: realOwner.id,
          state: state as object,
          members: { create: [{ userId: realOwner.id, role: "OWNER" }] },
        },
      });
  await db.sceneMember.upsert({
    where: { sceneId_userId: { sceneId: scene.id, userId: mira.id } },
    create: { sceneId: scene.id, userId: mira.id, role: "EDITOR" },
    update: {},
  });

  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const newCtx = async (u: typeof owner, scheme: "light" | "dark" = "light"): Promise<BrowserContext> => {
    const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, colorScheme: scheme });
    await ctx.addCookies([await sessionCookie({ ...u, email: u.email!, role: u.role })]);
    return ctx;
  };

  try {
    const ctx = await newCtx(owner);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.warn("pageerror:", e.message));

    const only = process.env.ONLY;
    if (!only) {
    // 1. Thumbnails for everything (rendered in-browser, like a real user would).
    await page.goto(`${BASE}/dashboard`, { timeout: 120_000 });
    await settle(page);
    const bulk = page.getByRole("button", { name: "Make missing thumbnails" });
    if (await bulk.isVisible().catch(() => false)) {
      await bulk.click();
      await page.getByText(/models have no thumbnail/).waitFor({ state: "detached", timeout: 600_000 });
      console.log("thumbnails done");
    } else {
      const single = page.getByRole("button", { name: /Make thumbnail for/ });
      for (const b of await single.all()) {
        await b.click();
        await page.waitForTimeout(6000);
      }
    }
    await page.reload();
    await settle(page, 2500);
    await shot(page, "dashboard");

    // 2. Landing.
    await page.goto(`${BASE}/`, { timeout: 120_000 });
    await settle(page, 2500);
    await shot(page, "home");

    // 3. Explore, plus a filtered search.
    await page.goto(`${BASE}/explore`, { timeout: 120_000 });
    await settle(page, 2500);
    await shot(page, "explore");
    await page.goto(`${BASE}/explore?category=PROPS&license=CC0`, { timeout: 120_000 });
    await settle(page, 2500);
    await shot(page, "explore-filtered");

    // 4. Asset detail with the live 3D viewer.
    const boombox = byTitle("Boom Box");
    if (boombox) {
      await page.goto(`${BASE}/assets/${boombox}`, { timeout: 120_000 });
      await page.locator("canvas").waitFor({ timeout: 120_000 });
      await settle(page, 7000);
      await shot(page, "asset");
    }
    }

    // 5. Scene editor with two people: Mira selects the fox, owner selects the chair.
    const miraCtx = await newCtx(mira);
    const miraPage = await miraCtx.newPage();
    await page.goto(`${BASE}/scenes/${scene.id}`, { timeout: 120_000 });
    await miraPage.goto(`${BASE}/scenes/${scene.id}`, { timeout: 120_000 });
    console.log("editor pages opened");
    await page.getByText("Live", { exact: true }).waitFor({ timeout: 120_000 });
    await miraPage.getByText("Live", { exact: true }).waitFor({ timeout: 120_000 });
    console.log("both live");
    await settle(page, 6000);
    // Software WebGL makes frames slow, so skip Playwright's "stable" wait.
    await miraPage.getByRole("button", { name: "Fox", exact: true }).dispatchEvent("click");
    await page.getByRole("button", { name: "Sheen Chair", exact: true }).dispatchEvent("click");
    console.log("selections made");
    await settle(page, 4000);
    await shot(page, "scene-editor");
    await miraCtx.close();

    // 6. Dark mode explore and sign-in.
    const dark = await newCtx(owner, "dark");
    const dp = await dark.newPage();
    await dp.goto(`${BASE}/explore`, { timeout: 120_000 });
    await settle(dp, 2500);
    await shot(dp, "explore-dark");
    const anon = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, colorScheme: "light" });
    const lp = await anon.newPage();
    await lp.goto(`${BASE}/login`, { timeout: 120_000 });
    await settle(lp, 1500);
    await shot(lp, "login");
  } finally {
    await browser.close();
    await db.user.delete({ where: { id: mira.id } }).catch(() => {});
    await db.user.update({ where: { id: realOwner.id }, data: { name: originalName } });
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
