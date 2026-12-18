import { NextResponse } from "next/server";
import { THEME_IDS } from "@do-it/data";
import { solidPaint, validateTheme } from "@do-it/scene-core";
import { themes } from "@do-it/themes";
import { THEME_META } from "@/lib/themes-meta";

export const dynamic = "force-static";

export function GET() {
  const list = THEME_IDS.map((id) => {
    const meta = validateTheme(themes[id]).config.meta;
    const info = THEME_META[id];
    const [vw, vh] = meta.viewBox;
    return {
      id,
      name: info?.name ?? meta.name,
      blurb: info?.blurb ?? meta.description,
      background: solidPaint(meta.background, meta.palette),
      aspect: vw > 0 && vh > 0 ? vw / vh : 1.5,
      colors: info?.colors ?? meta.palette.slice(0, 3),
    };
  });

  return NextResponse.json(
    { themes: list },
    {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    },
  );
}
