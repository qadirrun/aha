import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PdfObject = {
  body: ReadableStream<Uint8Array>;
  size: number;
};

type PdfBucket = {
  get(key: string): Promise<PdfObject | null>;
};

export async function GET(req: NextRequest) {
  try {
    const file = req.nextUrl.searchParams.get("file");

    // Validate the filename
    if (
      !file ||
      file.includes("/") ||
      file.includes("\\") ||
      file.includes("\0") ||
      !file.toLowerCase().endsWith(".pdf")
    ) {
      return NextResponse.json(
        { error: "Invalid PDF filename" },
        { status: 400 }
      );
    }

    const headers = new Headers({
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });

    // ==========================================
    // LOCAL DEVELOPMENT
    // ==========================================
    if (process.env.NODE_ENV === "development") {
      const localPath = path.join(
        process.cwd(),
        "public",
        "datasheets",
        file
      );

      const buffer = await readFile(localPath);

      headers.set(
        "Content-Length",
        String(buffer.length)
      );

      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers,
      });
    }

    // ==========================================
    // CLOUDFLARE R2
    // ==========================================
    const { env } = getCloudflareContext();

    const bucket = (
      env as unknown as {
        DATASET_STORAGE?: PdfBucket;
      }
    ).DATASET_STORAGE;

    if (!bucket) {
      return NextResponse.json(
        {
          error: "Missing DATASET_STORAGE R2 binding",
        },
        { status: 500 }
      );
    }

    // R2 object key
    const key = `pdf/${file}`;

    const object = await bucket.get(key);

    if (!object) {
      return NextResponse.json(
        {
          error: "PDF not found in R2",
          key: key,
        },
        { status: 404 }
      );
    }

    headers.set(
      "Content-Length",
      String(object.size)
    );

    // Stream PDF directly from R2
    return new Response(object.body, {
      status: 200,
      headers,
    });

  } catch (error) {
    console.error("PDF retrieval error:", error);

    if (
      (error as NodeJS.ErrnoException).code ===
      "ENOENT"
    ) {
      return NextResponse.json(
        { error: "Local PDF not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        error: String(error),
      },
      { status: 500 }
    );
  }
}