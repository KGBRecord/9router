import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

// The dashboard's Change Log must show THIS repo's CHANGELOG (it carries the
// personal-patch entries that the published upstream repo never has), so serve
// the checked-in file instead of fetching decolua/9router's copy.
export const dynamic = "force-dynamic";

const CHANGELOG_PATH = resolve(process.cwd(), "CHANGELOG.md");

export async function GET() {
  try {
    const md = await readFile(CHANGELOG_PATH, "utf8");
    return new Response(md, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return new Response(`Failed to read CHANGELOG.md: ${err?.message || String(err)}`, {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
