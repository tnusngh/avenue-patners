import factory from "@/lib/factory";
import { customZValidator, PermissionGuards } from "@/middlewares";
import { HTTPException } from "hono/http-exception";
import logger from "@/lib/logger";
import StatusCodes from "@/config/status-codes";
import { z } from "zod";
import { OrganizerCustomersService } from "../../../../db/services/organizer-customers.service";
import PDFDocument from "pdfkit";
import { formatCurrency } from "@/lib/helpers";

export const postOrganizerCustomerExportHandler = factory.createHandlers(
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
    }),
  ),
  PermissionGuards.customers.read(),
  async (c) => {
    try {
      const { organizerId } = c.req.valid("json");
      const { type } = c.req.valid("query");
      const customers = await OrganizerCustomersService.getByOrganizerId(organizerId, {
        serialize: true,
      });

      if (type === "pdf") {
        const doc = new PDFDocument({ margin: 50 });
        const chunks: Buffer[] = [];

        doc.on("data", (chunk) => chunks.push(chunk));

        return new Promise<Response>((resolve) => {
          doc.on("end", () => {
            const pdfBuffer = Buffer.concat(chunks);
            resolve(
              c.body(pdfBuffer, 200, {
                "Content-Type": "application/pdf",
                "Content-Disposition": 'attachment; filename="customers.pdf"',
              }),
            );
          });

          // PDF Header
          doc.fontSize(20).text("Organizer Customers", 50, 50);
          doc.fontSize(12).text(`Total Customers: ${customers.customers.length}`, 50, 80);
          doc.fontSize(10).text(`Generated on: ${new Date().toLocaleString()}`, 50, 100);

          // Table headers
          const tableTop = 130;
          const itemHeight = 20;
          const pageHeight = 700;
          let currentY = tableTop;
          let pageNumber = 1;

          // Table headers
          doc.fontSize(10).font("Helvetica-Bold");
          doc.text("Name", 50, currentY);
          doc.text("Email", 200, currentY);
          doc.text("Phone", 350, currentY);
          doc.text("Tickets", 450, currentY);
          doc.text("Amount", 500, currentY);

          // Draw header line
          doc
            .moveTo(50, currentY + 15)
            .lineTo(550, currentY + 15)
            .stroke();
          currentY += 25;

          // Add page number to first page
          doc.fontSize(10).text(`Page ${pageNumber}`, 50, pageHeight + 20);

          // Table data
          doc.font("Helvetica").fontSize(9);
          customers.customers.forEach((customer) => {
            // Check if we need a new page
            if (currentY > pageHeight) {
              doc.addPage();
              pageNumber++;
              currentY = 50;

              // Add page number to new page
              doc.fontSize(10).text(`Page ${pageNumber}`, 50, pageHeight + 20);
            }

            const name = `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "N/A";
            const email = customer.email || "N/A";
            const phone = customer.phone || "N/A";
            const tickets = customer.ticketsBought?.toString() || "0";
            const amountInCents = customer.totalTicketAmountSpent || 0;
            const amount = formatCurrency(amountInCents / 100);

            doc.text(name, 50, currentY);
            doc.text(email, 200, currentY);
            doc.text(phone, 350, currentY);
            doc.text(tickets, 450, currentY);
            doc.text(amount, 500, currentY);

            currentY += itemHeight;
          });

          doc.end();
        });
      }

      if (type === "csv") {
        // CSV Header
        const csvHeaders = [
          "Name",
          "Email",
          "Phone",
          "Tickets Bought",
          "Total Amount Spent",
          "Last Bought At",
          "Created At",
        ];

        // CSV Data rows
        const csvRows = customers.customers.map((customer) => {
          const name = `${customer.firstName || ""} ${customer.lastName || ""}`.trim() || "N/A";
          const email = customer.email || "N/A";
          const phone = customer.phone || "N/A";
          const tickets = customer.ticketsBought?.toString() || "0";
          const amountInCents = customer.totalTicketAmountSpent || 0;
          const amount = formatCurrency(amountInCents / 100);
          const lastBoughtAt = customer.lastBoughtAt
            ? new Date(customer.lastBoughtAt).toLocaleDateString()
            : "N/A";
          const createdAt = customer.createdAt
            ? new Date(customer.createdAt).toLocaleDateString()
            : "N/A";

          return [name, email, phone, tickets, amount, lastBoughtAt, createdAt];
        });

        // Combine headers and data
        const csvContent = [csvHeaders, ...csvRows]
          .map((row) => row.map((field) => `"${field.toString().replace(/"/g, '""')}"`).join(","))
          .join("\n");

        // Add metadata at the top
        const csvWithMetadata = [
          `# Organizer Customers Export`,
          `# Generated on: ${new Date().toLocaleString()}`,
          `# Total Customers: ${customers.customers.length}`,
          ``,
          csvContent,
        ].join("\n");

        return c.body(csvWithMetadata, 200, {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="customers.csv"',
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
