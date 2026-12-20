import { describe, expect, test } from "vitest";
import { checksOf } from "../layout/checks";
import { jointFlex } from "../layout/closure";
import { circuit01 } from "../layout/fixtures/rebuild";
import { linkTo, trackFromLink } from "./link";

const PAGE = "https://example.test/app/";
const hashOf = (link: string) => new URL(link).hash;
/** A link that holds any text at all. */
async function pack(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const base64 = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  return "#layout=" + base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

describe("a link to a layout", () => {
  test("opens as the same layout, joints, borders and all", async () => {
    const track = { ...circuit01(), name: "Zoë's 🏁 loft" };
    track.pieces.find((p) => p.defId === "c8206-r2-curve")!.banked = true;
    const opened = (await trackFromLink(hashOf(await linkTo(track, PAGE))))!;

    expect(opened.name).toBe(track.name);
    expect(opened.room).toEqual(track.room);
    const at = new Map(track.pieces.map((p, i) => [p.uid, i]));
    const opAt = new Map(opened.pieces.map((p, i) => [p.uid, i]));
    track.pieces.forEach((p, i) => {
      const q = opened.pieces[i]!;
      expect([q.defId, q.banked, q.heldAt]).toEqual([p.defId, p.banked, p.heldAt]);
      expect(Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y)).toBeLessThan(1e-4);
      expect(Math.abs(q.rotation - p.rotation)).toBeLessThan(1e-4);
      expect(q.mates.map((m) => m && [opAt.get(m.uid), m.connectorIdx])).toEqual(p.mates.map((m) => m && [at.get(m.uid), m.connectorIdx]));
      expect(q.host && opAt.get(q.host)).toEqual(p.host && at.get(p.host));
    });
    expect(jointFlex(opened)).toHaveLength(jointFlex(track).length);
    expect(checksOf(opened).openLoops).toEqual([]);
    expect(checksOf(opened).misfits).toHaveLength(checksOf(track).misfits.length);
  });

  test("is short enough to send, and is safe in a message", async () => {
    const link = await linkTo(circuit01(), PAGE); // 91 pieces
    expect(link.length).toBeLessThan(3000);
    expect(link).toMatch(/^https:\/\/example\.test\/app\/#layout=[\w-]+$/);
    expect(await trackFromLink(hashOf(link) + ").")).toEqual(await trackFromLink(hashOf(link)));
  });

  test("sharing doesn't change the layout shared", async () => {
    const track = circuit01();
    const before = structuredClone(track);
    await linkTo(track, PAGE);
    expect(track).toEqual(before);
  });

  test.each(["", "#", "#help"])("%j holds none", async (hash) => expect(await trackFromLink(hash)).toBeNull());

  test("one cut short, changed or empty can't be opened", async () => {
    const hash = hashOf(await linkTo(circuit01(), PAGE));
    const altered = hash.slice(0, 1500) + (hash[1500] === "A" ? "B" : "A") + hash.slice(1501);
    for (const bad of [hash.slice(0, -40), hash.slice(0, 60), "#layout=", "#layout=hello", await pack("not json"), altered])
      await expect(trackFromLink(bad)).rejects.toThrow(/Part of the link is missing/);
  });

  test("what it holds is checked as a file's would be", async () => {
    const track = circuit01();
    track.pieces[0]!.defId = "monorail";
    await expect(trackFromLink(await pack(JSON.stringify(track)))).rejects.toThrow(/doesn't have: monorail/);
  });

  test("one that unpacks to something enormous is given up on", async () => {
    await expect(trackFromLink(await pack(`"${"a".repeat(6_000_000)}"`))).rejects.toThrow(/Part of the link/);
  });
});
