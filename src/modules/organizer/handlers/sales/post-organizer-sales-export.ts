import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import PDFDocument from "pdfkit";
import { formatCurrency } from "@/lib/helpers";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { format } from "date-fns";
import {
  TicketTransactionPaymentMethod,
  TicketTransactionType,
} from "@/db/schema/event/event_tickets_transactions.db";

export const postOrganizerTransactionExportHandler = factory.createHandlers(
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      type: z.enum(["csv", "pdf"]),
      fromDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "fromDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        })
        .optional(),
      toDate: z
        .string()
        .regex(REGEX_PATTERNS.MM_DD_YYYY_DATE, "toDate must be in MM-DD-YYYY format")
        .transform((val) => {
          const [month, day, year] = val.split("-");
          return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
        })
        .optional(),
    }),
  ),
  PermissionGuards.sales.read({ enforceOrganizerLevel: true }),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("json");
      const { type, fromDate, toDate } = c.req.valid("query");

      // Get all transactions for the organizer
      const { transactions } = await EventTicketTransactionService.getByOrganizerId(organizerId, {
        fromDate: fromDate ? new Date(fromDate) : undefined,
        toDate: toDate ? new Date(toDate) : undefined,
      });

      if (type === "pdf") {
        const doc = new PDFDocument({
          size: "LETTER",
          layout: "landscape",
        });
        const chunks: Buffer[] = [];

        doc.on("data", (chunk) => chunks.push(chunk));

        // Add page numbers on each page
        const pageWidth = 792; // Letter size width in landscape mode
        const pageHeight = 612; // Letter size height in landscape mode
        let pageNumber = 2; // Start from 2 since we'll add page 1 manually

        // Add page number to the first page
        doc.fontSize(8).text("Page 1", pageWidth - 60, pageHeight - 30, {
          align: "right",
        });

        doc.on("pageAdded", () => {
          // Add page number to the current page
          doc.fontSize(8).text(`Page ${pageNumber}`, pageWidth - 60, pageHeight - 30, {
            align: "right",
          });
          pageNumber++;
        });

        return new Promise<Response>((resolve) => {
          doc.on("end", () => {
            const pdfBuffer = Buffer.concat(chunks);

            // Generate filename with dates if provided
            let filename = "sales";
            if (fromDate || toDate) {
              const fromStr = fromDate ? format(new Date(fromDate), "MM-dd-yyyy") : "start";
              const toStr = toDate ? format(new Date(toDate), "MM-dd-yyyy") : "end";
              filename = `sales_${fromStr}_to_${toStr}`;
            }

            resolve(
              c.body(pdfBuffer, 200, {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="${filename}.pdf"`,
              }),
            );
          });

          // PDF Header
          const leftMargin = 15;
          const tableStartY = 120;

          // Header text (left-aligned) - using consistent font sizes
          doc.fontSize(16).text("Sales Report", leftMargin, 30);
          doc.fontSize(10).text(`Total Transactions: ${transactions.length}`, leftMargin, 60);
          doc
            .fontSize(9)
            .text(`Generated on: ${format(new Date(), "MM/dd/yyyy hh:mm a")}`, leftMargin, 80);

          // Add date range if provided
          if (fromDate || toDate) {
            const dateRange = [];
            if (fromDate) dateRange.push(`From: ${format(fromDate, "MM/dd/yyyy")}`);
            if (toDate) dateRange.push(`To: ${format(toDate, "MM/dd/yyyy")}`);
            doc.fontSize(9).text(`Date Range: ${dateRange.join(" - ")}`, leftMargin, 100);
          }

          // Prepare table data
          const tableData = transactions.map((transaction) => {
            const customerName = transaction.customer
              ? `${transaction.customer.firstName || ""} ${transaction.customer.lastName || ""}`.trim() ||
                "N/A"
              : "N/A";
            const customerEmail = transaction.customer?.email || "N/A";
            const customerPhone = transaction.customer?.phone || "N/A";

            // Ticket details - handle multiple tickets in single transaction
            const ticketNames = transaction.tickets?.length
              ? transaction.tickets.map((t) => `${t.name} X ${t.quantity}`).join(", ")
              : "N/A";

            // Financial details - only organizer share
            const amount = formatCurrency(transaction.organizerShare / 100);

            // Payment Type - Manual Sell or Online
            const paymentType =
              transaction.transactionType === TicketTransactionType.MANUAL_SELL
                ? "Manual Sell"
                : "Online";

            const status = transaction.status || "N/A";
            const paymentMethod =
              transaction.paymentMethod === TicketTransactionPaymentMethod.CARD &&
              transaction.cardLastFour
                ? `card - ${transaction.cardLastFour}`
                : transaction.paymentMethod || "N/A";

            const createdAt = transaction.createdAt
              ? `${format(transaction.createdAt, "MM/dd/yyyy")}\n${format(transaction.createdAt, "hh:mm a")}`
              : "N/A";

            return [
              `#${transaction.transactionNumber.toString()}`,
              transaction.event?.name || "N/A",
              customerName,
              customerEmail,
              customerPhone,
              ticketNames,
              amount,
              paymentType,
              paymentMethod,
              status,
              createdAt,
            ];
          });

          // Calculate totals
          const totalAmount = transactions.reduce(
            (sum, transaction) => sum + transaction.organizerShare,
            0,
          );

          // Create totals row
          const totalsRow = [
            "TOTAL",
            "--",
            "--",
            "--",
            "--",
            "--",
            formatCurrency(totalAmount / 100),
            "--",
            "--",
            `--`,
            "--",
          ];

          // Create table with PDFKit native table functionality
          const tableDataWithHeaders = [
            [
              "Tnx Id",
              "Event Name",
              "Customer",
              "Email",
              "Phone",
              "Tickets",
              "Amount",
              "Type",
              "Mode",
              "Status",
              "Date",
            ],
            totalsRow,
            ...tableData,
          ];

          doc.fontSize(8).table({
            data: tableDataWithHeaders,
            position: { x: leftMargin, y: tableStartY },
            columnStyles: [45, 90, 70, 120, 80, 68, 50, 60, 50, 55, 70],
            rowStyles: (i) => {
              if (i === 0) {
                // Header row
                return {
                  backgroundColor: "#f0f0f0",
                  font: "Helvetica-Bold",
                  border: [0, 0, 1, 0],
                  borderColor: "black",
                  align: { x: "left", y: "center" },
                  minHeight: 40,
                };
              } else if (i === 1) {
                // Totals row
                return {
                  font: "Helvetica-Bold",
                  border: [0, 0, 0.5, 0],
                  borderColor: "#ccc",
                  align: { x: "left", y: "center" },
                  minHeight: 30,
                };
              } else {
                // Data rows
                return {
                  font: "Helvetica",
                  border: [0, 0, 0.5, 0],
                  borderColor: "#ccc",
                  align: { x: "left", y: "center" },
                  minHeight: 30,
                };
              }
            },
          });

          doc.end();
        });
      }

      if (type === "csv") {
        // CSV Header
        const csvHeaders = [
          "Tnx Id",
          "Event Name",
          "Customer",
          "Email",
          "Phone",
          "Tickets",
          "Amount",
          "Payment Type",
          "Payment Mode",
          "Status",
          "Date",
        ];

        // CSV Data rows
        const csvRows = transactions.map((transaction) => {
          const customerName = transaction.customer
            ? `${transaction.customer.firstName || ""} ${transaction.customer.lastName || ""}`.trim() ||
              "N/A"
            : "N/A";
          const customerEmail = transaction.customer?.email || "N/A";
          const customerPhone = "N/A"; // Phone not available in current transaction data

          // Ticket details - handle multiple tickets in single transaction
          const ticketNames = transaction.tickets?.length
            ? transaction.tickets.map((t) => `${t.name} X ${t.quantity}`).join("\n")
            : "N/A";

          // Payment Type - Manual Sell or Online
          const paymentType =
            transaction.transactionType === TicketTransactionType.MANUAL_SELL
              ? "Manual Sell"
              : "Online";

          const amount = formatCurrency(transaction.organizerShare / 100);
          const paymentMethod =
            transaction.paymentMethod === TicketTransactionPaymentMethod.CARD &&
            transaction.cardLastFour
              ? `card - ${transaction.cardLastFour}`
              : transaction.paymentMethod || "N/A";
          const createdAt = transaction.createdAt
            ? new Date(transaction.createdAt).toLocaleString()
            : "N/A";

          return [
            transaction.transactionNumber,
            transaction.event?.name || "N/A",
            customerName,
            customerEmail,
            customerPhone,
            ticketNames,
            amount,
            paymentType,
            paymentMethod,
            transaction.status || "N/A",
            createdAt,
          ];
        });

        // Calculate totals for CSV
        const totalAmount = transactions.reduce(
          (sum, transaction) => sum + transaction.organizerShare,
          0,
        );

        // Create totals row
        const totalsRow = [
          "TOTAL",
          "--",
          "--",
          "--",
          "--",
          "--",
          formatCurrency(totalAmount / 100),
          "--",
          "--",
          "--",
          "--",
        ];

        // Combine headers, totals, and data
        const csvContent = [csvHeaders, totalsRow, ...csvRows]
          .map((row) => row.map((field) => `"${field.toString().replace(/"/g, '""')}"`).join(","))
          .join("\n");

        // Add metadata at the top
        const csvWithMetadata = [
          `# Sales Report`,
          `# Generated on: ${new Date().toLocaleString()}`,
          `# Total Transactions: ${transactions.length}`,
          ...(fromDate || toDate
            ? [
                `# Date Range: ${fromDate ? new Date(fromDate).toLocaleDateString() : "Start"} - ${
                  toDate ? new Date(toDate).toLocaleDateString() : "End"
                }`,
              ]
            : []),
          ``,
          csvContent,
        ].join("\n");

        // Generate filename with dates if provided
        let filename = "sales";
        if (fromDate || toDate) {
          const fromStr = fromDate ? format(new Date(fromDate), "MM-dd-yyyy") : "start";
          const toStr = toDate ? format(new Date(toDate), "MM-dd-yyyy") : "end";
          filename = `sales_${fromStr}_to_${toStr}`;
        }

        return c.body(csvWithMetadata, 200, {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${filename}.csv"`,
        });
      }

      return c.json({
        message: "Organizer transactions exported successfully",
        payload: {
          totalTransactions: transactions.length,
          transactions,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error exporting organizer transactions", {
        module: "organizer",
        action: "handler:postOrganizerTransactionExportHandler",
        error: err,
      });

      throw new HTTPException(StatusCodes.HTTP_500_INTERNAL_SERVER_ERROR, {
        res: c.json({
          message: "Internal server error",
        }),
      });
    }
  },
);
