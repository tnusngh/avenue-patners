import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { OrganizerCustomersService } from "../../../../db/services/organizer-customers.service";
import PDFDocument from "pdfkit";
import { formatCurrency, formatPhoneNumber } from "@/lib/helpers";
import { format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";

// Helper function to generate filename with dates
function generateFilename(extension: string, fromDate?: Date, toDate?: Date) {
  let filename = "customers";
  if (fromDate || toDate) {
    const fromStr = fromDate ? format(fromDate, "MM-dd-yyyy") : "start";
    const toStr = toDate ? format(toDate, "MM-dd-yyyy") : "end";
    filename = `customers_${fromStr}_to_${toStr}`;
  }
  return `${filename}.${extension}`;
}

// Helper function to transform customer data
function transformCustomerData(customer: any, timezone: string) {
  const name = `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "N/A";
  const email = customer.email || "N/A";
  const phone = customer.phone
    ? formatPhoneNumber(customer.phone).international || "N/A"
    : customer.phoneNumber
      ? formatPhoneNumber(customer.phoneNumber).international || "N/A"
      : "N/A";
  const tickets = customer.ticketsBought?.toString() || "0";
  const amountInCents = customer.totalTicketAmountSpent || 0;
  const amount = formatCurrency(amountInCents);
  const lastBoughtAt = customer.lastBoughtAt
    ? `${formatInTimeZone(customer.lastBoughtAt, timezone || "UTC", "MM/dd/yyyy")} ${formatInTimeZone(customer.lastBoughtAt, timezone || "UTC", "hh:mm a")}`
    : "N/A";

  return {
    name,
    email,
    phone,
    tickets,
    amount,
    lastBoughtAt,
  };
}

export const postOrganizerCustomerExportHandler = factory.createHandlers(
  customZValidator(
    "json",
    z.object({
      organizerId: z.string().uuid(),
      timezone: z.string().optional(),
    }),
  ),
  customZValidator(
    "query",
    z.object({
      type: z.enum(["csv", "pdf"]),
    }),
  ),
  PermissionGuards.customers.read(),
  async (c) => {
    try {
      const { organizerId, timezone } = c.req.valid("json");
      const { type } = c.req.valid("query");
      const customers = await OrganizerCustomersService.getByOrganizerId(organizerId, {
        serialize: true,
      });

      if (type === "pdf") {
        const doc = new PDFDocument({
          size: "LETTER",
          layout: "portrait",
        });
        const chunks: Buffer[] = [];

        doc.on("data", (chunk) => chunks.push(chunk));

        // Add page numbers on each page
        const pageWidth = 612; // Letter size width in portrait mode
        const pageHeight = 792; // Letter size height in portrait mode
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
                "Content-Disposition": `attachment; filename="${generateFilename("pdf")}"`,
              }),
            );
          });

          // PDF Header
          const leftMargin = 15;
          const tableStartY = 120;

          // Header text (left-aligned) - using consistent font sizes
          doc.fontSize(16).text("Customer Report", leftMargin, 30);
          doc.fontSize(10).text(`Total Customers: ${customers.customers.length}`, leftMargin, 60);
          doc
            .fontSize(9)
            .text(
              `Generated on: ${formatInTimeZone(new Date(), timezone || "UTC", "MM/dd/yyyy hh:mm a")}`,
              leftMargin,
              80,
            );

          // Transform all customers
          const transformedCustomers = customers.customers.map((c) =>
            transformCustomerData(c, timezone || "UTC"),
          );

          // Calculate totals
          // const totalAmount = customers.customers.reduce(
          //   (sum, customer) => sum + (customer.totalTicketAmountSpent || 0),
          //   0,
          // );
          // const totalTickets = customers.customers.reduce(
          //   (sum, customer) => sum + (customer.ticketsBought || 0),
          //   0,
          // );

          // Create totals row
          // const totalsRow = {
          //   name: "TOTAL",
          //   email: "--",
          //   phone: "--",
          //   tickets: totalTickets?.toString() || "0",
          //   amount: formatCurrency(totalAmount),
          //   lastBoughtAt: "--",
          // };

          // Prepare table data using shared logic
          const tableData = transformedCustomers.map((c) => [
            c.name,
            c.email,
            c.phone,
            c.tickets,
            c.amount,
            c.lastBoughtAt,
          ]);

          // Create totals row
          // const totalsRowArray = [
          //   totalsRow.name,
          //   totalsRow.email,
          //   totalsRow.phone,
          //   totalsRow.tickets,
          //   totalsRow.amount,
          //   totalsRow.lastBoughtAt,
          // ];

          // Create table with PDFKit native table functionality
          const tableDataWithHeaders = [
            ["Name", "Email", "Phone", "Tickets", "Amount", "Last Bought"],
            // totalsRowArray,
            ...tableData,
          ];

          doc.fontSize(8).table({
            data: tableDataWithHeaders,
            position: { x: leftMargin, y: tableStartY },
            columnStyles: [100, 140, 100, 60, 80, 100],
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
        // Transform all customers
        const transformedCustomers = customers.customers.map((c) =>
          transformCustomerData(c, timezone || "UTC"),
        );

        // // Calculate totals
        // const totalAmount = customers.customers.reduce(
        //   (sum, customer) => sum + (customer.totalTicketAmountSpent || 0),
        //   0,
        // );
        // const totalTickets = customers.customers.reduce(
        //   (sum, customer) => sum + (customer.ticketsBought || 0),
        //   0,
        // );

        // Create totals row
        // const totalsRow = {
        //   name: "TOTAL",
        //   email: "--",
        //   phone: "--",
        //   tickets: totalTickets?.toString() || "0",
        //   amount: formatCurrency(totalAmount),
        //   lastBoughtAt: "--",
        // };

        // CSV Header
        const csvHeaders = ["Name", "Email", "Phone", "Tickets", "Amount", "Last Bought"];

        // CSV Data rows using shared logic
        const csvRows = transformedCustomers.map((c) => [
          c.name,
          c.email,
          c.phone,
          c.tickets,
          c.amount,
          c.lastBoughtAt,
        ]);

        // Create totals row
        // const totalsRowArray = [
        //   totalsRow.name,
        //   totalsRow.email,
        //   totalsRow.phone,
        //   totalsRow.tickets,
        //   totalsRow.amount,
        //   totalsRow.lastBoughtAt,
        // ];

        // Combine headers, totals, and data
        const csvContent = [csvHeaders, ...csvRows]
          .map((row) => row.map((field) => `"${field?.toString()?.replace(/"/g, '""')}"`).join(","))
          .join("\n");

        // Add metadata at the top
        const csvWithMetadata = [
          `# Customer Report`,
          `# Generated on: ${formatInTimeZone(new Date(), timezone || "UTC", "MM/dd/yyyy hh:mm a")}`,
          `# Total Customers: ${customers.customers.length}`,
          ``,
          csvContent,
        ].join("\n");

        return c.body(csvWithMetadata, 200, {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${generateFilename("csv")}"`,
        });
      }

      return c.json({
        message: "Organizer customers exported successfully",
        payload: {
          customers,
        },
      });
    } catch (err) {
      if (err instanceof HTTPException) {
        throw err;
      }

      logger.error("Error exporting organizer customers", {
        module: "organizer",
        action: "handler:postOrganizerCustomerExportHandler",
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
