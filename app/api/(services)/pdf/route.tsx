import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import ReportPdf from "@/lib/ReportPdf";

export const runtime = "nodejs"; // react-pdf needs Node, not the Edge runtime

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const pdfBuffer = await renderToBuffer(
      <ReportPdf
        title={body.title || "Dashboard Activity Report"}
        items={body.items || [{ text: "Default content..." }]}
      />
    );

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="dashboard-report.pdf"',
      },
    });
  } catch (error: any) {
    console.log(`this is the error from server ${error}`);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}