import { NextResponse } from "next/server";
import ExcelJS from "exceljs";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // 1. Create a new workbook and worksheet
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Dashboard Report");

    // 2. Add header styling and columns
    worksheet.columns = [
      { header: "Report Title", key: "title", width: 30 },
      { header: "Description / Content", key: "content", width: 50 },
      { header: "Date Generated", key: "date", width: 20 },
    ];

    // 3. Add a row of data (you can map through Prisma posts here if needed)
    worksheet.addRow({
      title: body.title || "Dashboard Export",
      content: body.content || "Generated via Next.js backend API",
      date: new Date().toLocaleDateString(),
    });

    // Style the header row bold
    worksheet.getRow(1).font = { bold: true };

    // 4. Write workbook to a binary buffer
    const buffer = await workbook.xlsx.writeBuffer();

    // 5. Return as a downloadable Excel file response
    return new Response(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="dashboard-report.xlsx"',
      },
    });

  } catch (error) {
    console.error("Excel generation error:", error);
    return NextResponse.json(
      { message: "Excel generation failed" },
      { status: 500 }
    );
  }
}