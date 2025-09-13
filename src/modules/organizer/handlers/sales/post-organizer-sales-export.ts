import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { EventTicketTransactionService } from "@/db/services/event-ticket-transaction.service";
import PDFDocument from "pdfkit";
import { formatCurrency, formatPhoneNumber } from "@/lib/helpers";
import { REGEX_PATTERNS } from "@/constants/regex-patterns";
import { format } from "date-fns";
import {
  TicketTransactionPaymentMethod,
  TicketTransactionType,
} from "@/db/schema/event/event_tickets_transactions.db";
import { OrganizerService } from "../../../../db/services/organizer.service";
import { EventService } from "../../../../db/services/event.service";
import { formatInTimeZone } from "date-fns-tz";

// Helper function to generate filename with dates and event name
function generateFilename(extension: string, fromDate?: Date, toDate?: Date, eventName?: string) {
  let filename = "sales";

  // Add event name if provided
  if (eventName) {
    // Clean event name for filename (remove special characters)
    const cleanEventName = eventName.replace(/[^a-zA-Z0-9\s-]/g, "").replace(/\s+/g, "_");
    filename = `sales_${cleanEventName}`;
  }

  // Add date range if provided
  if (fromDate || toDate) {
    const fromStr = fromDate ? format(fromDate, "MM-dd-yyyy") : "start";
    const toStr = toDate ? format(toDate, "MM-dd-yyyy") : "end";
    filename = eventName ? `${filename}_${fromStr}_to_${toStr}` : `sales_${fromStr}_to_${toStr}`;
  }

  return `${filename}.${extension}`;
}

// Helper function to transform transaction data
function transformTransactionData(
  transaction: any,
  timezone: string,
  options?: {
    showOnlySaleRefNumber?: boolean;
  },
) {
  // Handle different customer data structures from getByOrganizerId vs getByEventId
  let customerName = "N/A";
  let customerEmail = "N/A";
  let customerPhone = "N/A";

  if (transaction.customer) {
    // Structure from getByOrganizerId or getByEventId with withUsers: true
    customerName =
      `${transaction.customer.firstName || ""} ${transaction.customer.lastName || ""}`.trim() ||
      "N/A";
    customerEmail = transaction.customer.email || "N/A";
    customerPhone = transaction.customer.phone
      ? formatPhoneNumber(transaction.customer.phone).international || "N/A"
      : transaction.customer.phoneNumber
        ? formatPhoneNumber(transaction.customer.phoneNumber).international || "N/A"
        : "N/A";
  } else if (
    transaction.customerFirstName ||
    transaction.customerLastName ||
    transaction.customerEmail
  ) {
    // Structure from getByEventId (direct fields only)
    customerName =
      `${transaction.customerFirstName || ""} ${transaction.customerLastName || ""}`.trim() ||
      "N/A";
    customerEmail = transaction.customerEmail || "N/A";
    customerPhone = "N/A"; // Phone not available in getByEventId direct fields
  }

  // Ticket details - handle multiple tickets in single transaction
  const ticketNames = transaction.tickets?.length
    ? transaction.tickets.map((t: any) => `${t.name} X ${t.quantity}`).join(", ")
    : "N/A";

  // Financial details - only organizer share
  const amount = formatCurrency(transaction.organizerShare);

  // Payment Type - Manual Sell or Online
  const paymentType =
    transaction.transactionType === TicketTransactionType.MANUAL_SELL ? "Manual Sell" : "Online";

  const status = transaction.status || "N/A";
  const paymentMethod =
    transaction.paymentMethod === TicketTransactionPaymentMethod.CARD && transaction.cardLastFour
      ? `card - ${transaction.cardLastFour}`
      : transaction.paymentMethod || "N/A";

  const createdAt = transaction.createdAt
    ? `${formatInTimeZone(transaction.createdAt, timezone || "UTC", "MM/dd/yyyy")} ${formatInTimeZone(transaction.createdAt, timezone || "UTC", "hh:mm a")}`
    : "N/A";

  return {
    transactionRef: `#${transaction.transactionNumber.toString()}`,
    salesId:
      (options?.showOnlySaleRefNumber
        ? transaction.saleReference.split("_")[1]
        : transaction.saleReference) || "N/A",
    transactionId: `#${transaction.transactionNumber.toString()}`,
    eventName: transaction.event?.name || "N/A",
    customerName,
    customerEmail,
    customerPhone,
    ticketNames,
    amount,
    paymentType,
    paymentMethod,
    status,
    createdAt,
  };
}

export const postOrganizerTransactionExportHandler = factory.createHandlers(
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      eventId: z.string().uuid().optional(),
      timezone: z.string().optional(),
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
      const { organizerId, eventId, timezone } = c.req.valid("json");
      const { type, fromDate, toDate } = c.req.valid("query");

      const organizer = await OrganizerService.getById(organizerId);
      let event;
      if (eventId) {
        event = await EventService.getById(eventId);
      }

      // Get transactions - use getByEventId if eventId is provided, otherwise use getByOrganizerId
      let transactions;
      if (eventId) {
        const result = await EventTicketTransactionService.getByEventId(eventId, {
          fromDate: fromDate ? new Date(fromDate) : undefined,
          toDate: toDate ? new Date(toDate) : undefined,
          withEvent: true,
          withUsers: true,
        });
        transactions = result.transactions;
      } else {
        const result = await EventTicketTransactionService.getByOrganizerId(organizerId, {
          fromDate: fromDate ? new Date(fromDate) : undefined,
          toDate: toDate ? new Date(toDate) : undefined,
        });
        transactions = result.transactions;
      }

      // Transform all transactions
      const transformedTransactions = transactions.map((t) =>
        transformTransactionData(t, timezone || "UTC", {
          showOnlySaleRefNumber: eventId ? true : false,
        }),
      );

      // Get event name for filename if eventId is provided
      const eventName =
        eventId && transactions.length > 0 ? transactions[0].event?.name : undefined;

      // Create totals row
      const totalsRow = {
        transactionRef: "TOTAL",
        salesId: "--",
        transactionId: "--",
        eventName: "--",
        customerName: "--",
        customerEmail: "--",
        customerPhone: "--",
        ticketNames: "--",
        amount: formatCurrency(
          eventId && event?.stats?.totalOrganizerEarnings
            ? event?.stats?.totalOrganizerEarnings
            : organizer?.stats?.totalRevenueAmount || 0,
        ),
        paymentType: "--",
        paymentMethod: "--",
        status: "--",
        createdAt: "--",
      };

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

            resolve(
              c.body(pdfBuffer, 200, {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="${generateFilename("pdf", fromDate, toDate, eventName)}"`,
              }),
            );
          });

          // PDF Header
          const leftMargin = 15;
          const tableStartY = eventName ? 140 : 120;

          // Header text (left-aligned) - using consistent font sizes
          doc.fontSize(16).text("Sales Report", leftMargin, 30);
          doc.fontSize(10).text(`Total Transactions: ${transactions.length}`, leftMargin, 60);
          doc
            .fontSize(9)
            .text(
              `Generated on: ${formatInTimeZone(new Date(), timezone || "UTC", "MM/dd/yyyy hh:mm a")}`,
              leftMargin,
              80,
            );

          // Add event name if filtering by event
          if (eventName) {
            doc.fontSize(9).text(`Event: ${eventName}`, leftMargin, 100);
          }

          // Add date range if provided
          if (fromDate || toDate) {
            const dateRange = [];
            if (fromDate)
              dateRange.push(
                `From: ${formatInTimeZone(fromDate, timezone || "UTC", "MM/dd/yyyy")}`,
              );
            if (toDate)
              dateRange.push(`To: ${formatInTimeZone(toDate, timezone || "UTC", "MM/dd/yyyy")}`);
            const yPosition = eventName ? 120 : 100;
            doc.fontSize(9).text(`Date Range: ${dateRange.join(" - ")}`, leftMargin, yPosition);
          }

          // Prepare table data using shared logic
          const tableData = transformedTransactions.map((t) => [
            t.transactionRef,
            t.salesId,
            t.eventName,
            t.customerName,
            t.customerEmail,
            t.customerPhone,
            t.ticketNames,
            t.amount,
            t.paymentType,
            t.paymentMethod,
            t.status,
            t.createdAt,
          ]);

          // Create totals row
          const totalsRowArray = [
            totalsRow.transactionRef,
            totalsRow.salesId,
            totalsRow.eventName,
            totalsRow.customerName,
            totalsRow.customerEmail,
            totalsRow.customerPhone,
            totalsRow.ticketNames,
            totalsRow.amount,
            totalsRow.paymentType,
            totalsRow.paymentMethod,
            totalsRow.status,
            totalsRow.createdAt,
          ];

          // Create table with PDFKit native table functionality
          const tableDataWithHeaders = [
            [
              "Tnx Ref",
              "Sales Id",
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
            totalsRowArray,
            ...tableData,
          ];

          doc.fontSize(8).table({
            data: tableDataWithHeaders,
            position: { x: leftMargin, y: tableStartY },
            columnStyles: [40, 50, 80, 60, 100, 70, 65, 45, 55, 45, 50, 65],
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
          "Tnx Ref",
          "Sales Id",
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

        // CSV Data rows using shared logic
        const csvRows = transformedTransactions.map((t) => [
          t.transactionRef,
          t.salesId,
          t.eventName,
          t.customerName,
          t.customerEmail,
          t.customerPhone,
          t.ticketNames,
          t.amount,
          t.paymentType,
          t.paymentMethod,
          t.status,
          t.createdAt,
        ]);

        // Create totals row
        const totalsRowArray = [
          totalsRow.transactionRef,
          totalsRow.salesId,
          totalsRow.eventName,
          totalsRow.customerName,
          totalsRow.customerEmail,
          totalsRow.customerPhone,
          totalsRow.ticketNames,
          totalsRow.amount,
          totalsRow.paymentType,
          totalsRow.paymentMethod,
          totalsRow.status,
          totalsRow.createdAt,
        ];

        // Combine headers, totals, and data
        const csvContent = [csvHeaders, totalsRowArray, ...csvRows]
          .map((row) => row.map((field) => `"${field?.toString()?.replace(/"/g, '""')}"`).join(","))
          .join("\n");

        // Add metadata at the top
        const csvWithMetadata = [
          `# Sales Report`,
          `# Generated on: ${formatInTimeZone(new Date(), timezone || "UTC", "MM/dd/yyyy hh:mm a")}`,
          `# Total Transactions: ${transactions.length}`,
          ...(eventName ? [`# Event: ${eventName}`] : []),
          ...(fromDate || toDate
            ? [
                `# Date Range: ${fromDate ? formatInTimeZone(fromDate, timezone || "UTC", "MM/dd/yyyy") : "Start"} - ${
                  toDate ? formatInTimeZone(toDate, timezone || "UTC", "MM/dd/yyyy") : "End"
                }`,
              ]
            : []),
          ``,
          csvContent,
        ].join("\n");

        return c.body(csvWithMetadata, 200, {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${generateFilename("csv", fromDate, toDate, eventName)}"`,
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
