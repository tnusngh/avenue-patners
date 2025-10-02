import qrcode from "qrcode";

/**
 * Helper function to generate individual ticket QR data from transaction data
 */
export function generateIndividualTicketQRs(data: {
  transactionId: string;
  organizerId: string;
  eventId: string;
  eventSlug: string;
  customerId: string;
  customerEmail: string;
  customerFirstName: string;
  customerLastName?: string;
  tickets: Array<{
    id: string;
    name: string;
    quantity: number;
    qrId?: string;
    qrIndex?: number;
  }>;
  totalTickets: number;
}): Array<{
  ticketId: string;
  ticketName: string;
  ticketIndex: number;
  qrId?: string;
  qrData: {
    transactionId: string;
    organizerId: string;
    eventId: string;
    eventSlug: string;
    customerId: string;
    customerEmail: string;
    customerFirstName: string;
    customerLastName?: string;
    ticketId: string;
    ticketName: string;
    ticketIndex: number;
    totalTicketsInTransaction: number;
    qrId?: string;
    qrIndex?: number;
  };
}> {
  const individualTickets: Array<{
    ticketId: string;
    ticketName: string;
    ticketIndex: number;
    qrId?: string;
    qrData: {
      transactionId: string;
      organizerId: string;
      eventId: string;
      eventSlug: string;
      customerId: string;
      customerEmail: string;
      customerFirstName: string;
      customerLastName?: string;
      ticketId: string;
      ticketName: string;
      ticketIndex: number;
      totalTicketsInTransaction: number;
      qrId?: string;
      qrIndex?: number;
    };
  }> = [];

  let ticketCounter = 1;

  // Generate individual QR codes for each ticket based on quantity
  data.tickets.forEach((ticket) => {
    for (let i = 0; i < ticket.quantity; i++) {
      individualTickets.push({
        ticketId: ticket.id,
        ticketName: ticket.name,
        ticketIndex: ticketCounter,
        qrId: ticket.qrId,
        qrData: {
          transactionId: data.transactionId,
          organizerId: data.organizerId,
          eventId: data.eventId,
          eventSlug: data.eventSlug,
          customerId: data.customerId,
          customerEmail: data.customerEmail,
          customerFirstName: data.customerFirstName,
          customerLastName: data.customerLastName,
          ticketId: ticket.id,
          ticketName: ticket.name,
          ticketIndex: ticketCounter,
          totalTicketsInTransaction: data.totalTickets,
          qrId: ticket.qrId,
          qrIndex: ticket.qrIndex,
        },
      });
      ticketCounter++;
    }
  });

  return individualTickets;
}

export interface TicketPurchaseEmailData {
  // Transaction information
  transactionNumber: string;
  saleReference: string;
  date: string;

  // Customer information
  customerFirstName: string;
  customerLastName?: string;

  // Event information
  event: {
    name: string;
    flyer: string;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    venue: string;
  };

  // Ticket information - now an array of tickets
  tickets: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;

  // Total quantity
  totalQty: number;

  // Payment information
  platformFee: string;
  totalPrice: string;

  // Organizer information
  organizer?: {
    phone?: string;
    email?: string;
  };

  // QR code data (optional - if provided, will generate QR codes)
  qrData?: {
    transactionId: string;
    organizerId: string;
    eventId: string;
    eventSlug: string;
    customerId: string;
    customerEmail: string;
    customerFirstName: string;
    customerLastName?: string;
    tickets: Array<{
      id: string;
      name: string;
      quantity: number;
      qrId?: string;
      qrIndex?: number;
    }>;
    totalTickets: number;
  };

  // Individual ticket QR codes - new field for multiple QR codes
  individualTicketQRs?: Array<{
    ticketId: string;
    ticketName: string;
    ticketIndex: number; // 1, 2, 3, etc. for display purposes
    qrId?: string;
    qrData: {
      transactionId: string;
      organizerId: string;
      eventId: string;
      eventSlug: string;
      customerId: string;
      customerEmail: string;
      customerFirstName: string;
      customerLastName?: string;
      ticketId: string;
      ticketName: string;
      ticketIndex: number;
      totalTicketsInTransaction: number;
      qrId?: string;
      qrIndex?: number;
    };
  }>;
}

export async function generateTicketPurchaseSuccessTemplate(
  data: TicketPurchaseEmailData,
): Promise<{
  html: string;
  attachments?: Array<{
    filename: string;
    content: string;
    encoding: string;
    cid: string;
  }>;
}> {
  const {
    transactionNumber,
    saleReference,
    date,
    customerFirstName,
    customerLastName,
    event,
    tickets,
    totalQty,
    totalPrice,
    platformFee,
    organizer,
    qrData,
    individualTicketQRs,
  } = data;

  // Generate QR codes - support both old single QR and new multiple QRs
  let qrAttachments:
    | Array<{
        filename: string;
        content: string;
        encoding: string;
        cid: string;
      }>
    | undefined;

  let qrImageSrc = "";
  const individualQRImages: Array<{ src: string; ticketName: string; ticketIndex: number }> = [];

  // Generate individual QR codes if provided
  if (individualTicketQRs && individualTicketQRs.length > 0) {
    qrAttachments = [];

    for (const ticketQR of individualTicketQRs) {
      const qrDataUrl = await qrcode.toDataURL(JSON.stringify(ticketQR.qrData));
      const cidName = `qrcode-${ticketQR.ticketIndex}`;

      qrAttachments.push({
        filename: `qrcode-ticket-${ticketQR.ticketIndex}.png`,
        content: qrDataUrl.split(",")[1], // Remove data:image/png;base64, prefix
        encoding: "base64",
        cid: cidName,
      });

      individualQRImages.push({
        src: `cid:${cidName}`,
        ticketName: ticketQR.ticketName,
        ticketIndex: ticketQR.ticketIndex,
      });
    }
  }
  // Fallback to old single QR code logic for backward compatibility
  else if (qrData) {
    const qrDataUrl = await qrcode.toDataURL(JSON.stringify(qrData));
    qrImageSrc = "cid:qrcode";
    qrAttachments = [
      {
        filename: "qrcode.png",
        content: qrDataUrl.split(",")[1], // Remove data:image/png;base64, prefix
        encoding: "base64",
        cid: "qrcode",
      },
    ];
  }

  const htmlContent = `
  <style>
                @media screen and (min-width: 768px) {
                    .desktop-shrink {
                    max-width: 480px !important;
                    padding: 12px !important;
                    }
                }
            </style>

              <div style="background-color: #000; color: #fff; font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto;">
                <!-- Success Card -->
                <div style="margin-bottom:20px; background-color: #00BA88; border-radius: 24px; padding: 20px 24px; text-align: center; margin: 0 auto; max-width: 600px; box-sizing: border-box;">
                    <!-- Icon Container - Using table-based layout for better email client support -->
                    <div style="width: 100%; text-align: center; margin-bottom: 12px;">
                        <div style="display: inline-block; position: relative; left: 10px;">
                            <div style="margin: 0 auto;">
                                <img src="https://cdn-icons-png.flaticon.com/512/665/665939.png" 
                                    alt="Check mark" 
                                    style="width: 40px; height: 40px; position: relative; top: 6px;">
                            </div>
                        </div>
                    </div>

                    <!-- Message -->
                    <div style="font-size: 18px; color: black; font-weight: 500; margin-bottom: 4px;">
                        Thank you for your order! ${individualQRImages.length > 0 ? `${individualQRImages.length} QR codes are` : "QR code is"} attached below.
                    </div>

                    <!-- Transaction Details -->
                    <div style="font-size: 12px; color: rgba(0, 0, 0, 0.7);">
                        Tnx Ref: #${transactionNumber.toString().trim()}
                    </div>

                    <div style="font-size: 12px; color: rgba(0, 0, 0, 0.7);">
                       Sale Id: ${saleReference ? saleReference.split("_")[1]?.trim() || saleReference.trim() : "N/A"}
                    </div>
                </div>

                <!-- Event Card -->
                <div class="desktop-shrink" style="
                    margin-top: 20px;
                    background-color: #111;
                    border-radius: 12px;
                    overflow: hidden;
                    padding: 16px;
                    max-width: 600px;
                    box-shadow: 0 0 10px rgba(0,0,0,0.05);
                ">
                    <div style="
                        padding: 16px;
                        background-color: #111;
                        color: #fff;
                        font-family: Arial, sans-serif;
                        width: 100%;
                        border: 1px solid #222;
                        border-radius: 8px;
                        box-sizing: border-box;
                    ">
                        <img src="${event.flyer}" alt="Event Image" style="
                            width: 300px;
                            height: 300px;
                            object-fit: contain;
                            margin: 8px auto;
                            display: block;
                            border-radius: 12px;
                            background-color: #111;
                        " />

                        <div style="padding: 16px;">
                            <h2 style="font-size: 20px; margin: 0 0 12px 0; color: white">${event.name}</h2>
                            <p style="color: #888; font-size: 14px; margin: 12px 0;">${event.startDate} ${event.startTime}</p>
                            <p style="color: #888; font-size: 14px; margin: 12px 0;">${event.venue}</p>
                            ${tickets
                              .map(
                                (ticket) =>
                                  `<p style="color: #888; font-size: 14px; margin: 12px 0;">${ticket.name} x ${ticket.quantity} Tickets</p>`,
                              )
                              .join("")}
                        </div>
                    </div>
                </div>


                <div style="
                    background-color: #111;
                    border-radius: 12px;
                    overflow: hidden;
                    padding: 16px;
                    max-width: 600px;
                    box-shadow: 0 0 10px rgba(0,0,0,0.05);
                ">
                    <div style="
                        padding: 16px;
                        background-color: #111;
                        color: #fff;
                        font-family: Arial, sans-serif;
                        width: 100%;
                        border: 1px solid #222;
                        border-radius: 8px;
                        box-sizing: border-box;
                    ">
                        <h2 style="font-size: 18px; margin: 0 0 15px; color: #fff; border-bottom: 1px solid #333; padding-bottom: 0px;">Order Summary</h2>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 16px;">
                            <div style="flex: 1; padding-right: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: #888;">Tnx Ref</h3>
                                <p style="font-size: 12px; margin: 0; color: #fff;">#${transactionNumber.toString().trim()}</p>
                            </div>

                            <div style="flex: 1; padding-left: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: #888;">Sale Id</h3>
                                <p style="font-size: 12px; margin: 0; color: #fff;">${saleReference ? saleReference.split("_")[1]?.trim() || saleReference.trim() : "N/A"}</p>
                            </div>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-top: 16px;">
                            <div style="flex: 1; padding-right: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: #888;">Purchase</h3>
                                <p style="font-size: 12px; margin: 4px 0; color: #fff;">${date}</p>
                            </div>
                            <div style="flex: 1; padding-left: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: #888;">Billing</h3>
                                <p style="font-size: 12px; margin: 0; color: #fff;">${customerFirstName} ${customerLastName || ""}</p>
                                <p style="font-size: 12px; margin: 4px 0; color: #fff;">Total Tickets: ${totalQty}</p>
                                <p style="font-size: 12px; margin: 4px 0; color: #fff;">Charge: ${totalPrice}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div style="
                    background-color: #111;
                    border-radius: 12px;
                    overflow: hidden;
                    padding: 16px;
                    max-width: 600px;
                    box-shadow: 0 0 10px rgba(0,0,0,0.05);
                ">
                    <div style="
                        padding: 16px;
                        background-color: #111;
                        color: #fff;
                        font-family: Arial, sans-serif;
                        width: 100%;
                        border: 1px solid #222;
                        border-radius: 8px;
                        box-sizing: border-box;
                    ">
                        <h2 style="font-size: 18px; margin: 0 0 15px; color: #fff; border-bottom: 1px solid #333; padding-bottom: 5px; text-align: start;">Your Order</h2>

                        <!-- Table Layout Without Borders -->
                        <table style="width: 100%; border-spacing: 0 8px; table-layout: fixed;">
                            <tr>
                                <th style="text-align: center; vertical-align: top; width: 33%;">
                                <h3 style="font-size: 14px; margin: 0; color: #888; line-height: 1.4;">Ticket</h3>
                                </th>
                                <th style="text-align: center; vertical-align: top; width: 33%;">
                                <h3 style="font-size: 14px; margin: 0; color: #888; line-height: 1.4;">Quantity</h3>
                                </th>
                                <th style="text-align: center; vertical-align: top; width: 33%;">
                                <h3 style="font-size: 14px; margin: 0; color: #888; line-height: 1.4;">Price</h3>
                                </th>
                            </tr>
                            ${tickets
                              .map(
                                (ticket) => `
                            <tr>
                                <td style="text-align: center; vertical-align: top; width: 33%;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: #fff;">${ticket.name}</p>
                                </td>
                                <td style="text-align: center; vertical-align: top; width: 33%;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: #fff;">${ticket.quantity}</p>
                                </td>
                                <td style="text-align: center; vertical-align: top; width: 33%;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: #fff;">$${ticket.price}</p>
                                </td>
                            </tr>
                            `,
                              )
                              .join("")}
                             <tr>
                                <td colspan="2" style="text-align: right; padding-top: 10px; border-top: 1px solid #333;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: #fff; font-weight: bold;">Platform Fee:</p>
                                </td>
                                <td style="text-align: center; padding-top: 10px; border-top: 1px solid #333;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: #fff; font-weight: bold;">${platformFee}</p>
                                </td>
                            </tr>
                            <tr>
                                <td colspan="2" style="text-align: right; padding-top: 10px; border-top: 1px solid #333;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: #fff; font-weight: bold;">Total:</p>
                                </td>
                                <td style="text-align: center; padding-top: 10px; border-top: 1px solid #333;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: #fff; font-weight: bold;">${totalPrice}</p>
                                </td>
                            </tr>
                        </table>
                    </div>
                </div>

                 <!-- Need Help Section -->
                    ${
                      organizer?.phone || organizer?.email
                        ? `
                    <div style="
                        background-color: #111;
                        border-radius: 12px;
                        overflow: hidden;
                        padding: 16px;
                        max-width: 600px;
                        box-shadow: 0 0 10px rgba(0,0,0,0.05);
                    ">
                        <div style="
                            padding: 16px;
                            background-color: #111;
                            color: #fff;
                            font-family: Arial, sans-serif;
                            width: 100%;
                            border: 1px solid #222;
                            border-radius: 8px;
                            box-sizing: border-box;
                        ">
                            <h2 style="font-size: 18px; margin: 0 0 15px; color: #fff; border-bottom: 1px solid #333; padding-bottom: 0px;">Need Help?</h2>
                            <div style="margin-top: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: #fff;">We are here for you</h3>
                                <p style="font-size: 12px; margin: 0 0 14px; color: #888;">Reach out to us over email or phone 24/7</p>
                            </div>
                            ${
                              organizer.phone
                                ? `
                            <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; margin-top: 16px; gap: 16px;">
                                <div style="flex: 1; min-width: 200px;">
                                <p style="font-size: 14px; margin: 0 0 8px; color: #fff;">Phone number</p>
                                <p style="font-size: 12px; margin: 0; color: #fff; padding: 16px; border: 1px solid #222; border-radius: 20px;">
                                    ${organizer.phone}
                                </p>
                                </div>
                            </div>
                            `
                                : ""
                            }
                            ${
                              organizer.email
                                ? `
                            <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; margin-top: 16px; gap: 16px;">
                                <div style="flex: 1; min-width: 200px;">
                                <p style="font-size: 14px; margin: 0 0 8px; color: #fff;">Email Address</p>
                                <p style="font-size: 12px; margin: 0; color: #fff; padding: 16px; border: 1px solid #222; border-radius: 20px;">
                                    ${organizer.email}
                                </p>
                                </div>
                            </div>
                            `
                                : ""
                            }
                            </div>
                        </div>
                    `
                        : ""
                    }

                <style>
                    /* Media Query for Small Screens */
                    @media (max-width: 600px) {
                        div[style*="flex-wrap: wrap;"] {
                            flex-direction: column;
                        }
                        div[style*="min-width: 200px;"] {
                            width: 100%;
                        }
                        div[style*="margin: 0; color: #fff; padding: 16px;"] {
                            text-align: center;
                        }
                    }
                </style>

                <!-- QR Code Section -->
                ${
                  individualQRImages.length > 0
                    ? `
                <div style="background-color: #111; border-radius: 12px; overflow: hidden; margin: 20px 0; display: flex; justify-content: center;">
                    <div style="padding: 24px; background-color: #111; color: #fff; font-family: Arial, sans-serif; width: 100%; max-width: 600px; text-align: center;">
                        <h2 style="font-size: 18px; margin: 0 0 20px; color: #fff; border-bottom: 1px solid #333; padding-bottom: 10px;">Your Ticket QR Codes</h2>
                        <p style="font-size: 14px; margin: 0 0 20px; color: #888;">Present these QR codes at the event entrance - each code represents one ticket</p>
                        
                        ${individualQRImages
                          .map(
                            (qrImg) => `
                        <div style="margin-bottom: 30px; padding: 20px; border: 1px solid #333; border-radius: 12px;">
                            <h3 style="font-size: 16px; margin: 0 0 15px; color: #fff;">Ticket ${qrImg.ticketIndex} - ${qrImg.ticketName}</h3>
                            <div style="background-color: #fff; border-radius: 12px; padding: 20px; display: inline-block; margin: 0 auto;">
                                <img src="${qrImg.src}" alt="QR Code for Ticket ${qrImg.ticketIndex}" style="max-width: 200px; height: auto; display: block;">
                            </div>
                            <p style="font-size: 12px; margin: 15px 0 0; color: #888;">Ticket ${qrImg.ticketIndex} of ${individualQRImages.length}</p>
                        </div>
                        `,
                          )
                          .join("")}
                        
                        <p style="font-size: 12px; margin: 20px 0 0; color: #888;">Scan each code individually for entry verification</p>
                    </div>
                </div>
                `
                    : qrImageSrc
                      ? `
                <div style="background-color: #111; border-radius: 12px; overflow: hidden; margin: 20px 0; display: flex; justify-content: center;">
                    <div style="padding: 24px; background-color: #111; color: #fff; font-family: Arial, sans-serif; width: 100%; max-width: 600px; text-align: center;">
                        <h2 style="font-size: 18px; margin: 0 0 20px; color: #fff; border-bottom: 1px solid #333; padding-bottom: 10px;">Your Ticket QR Code</h2>
                        <p style="font-size: 14px; margin: 0 0 20px; color: #888;">Present this QR code at the event entrance</p>
                        <div style="background-color: #fff; border-radius: 12px; padding: 20px; display: inline-block; margin: 0 auto;">
                            <img src="${qrImageSrc}" alt="QR Code" style="max-width: 250px; height: auto; display: block;">
                        </div>
                        <p style="font-size: 12px; margin: 20px 0 0; color: #888;">Scan this code for entry verification</p>
                    </div>
                </div>
                `
                      : ""
                }

                <!-- Footer -->
                <div style="text-align: center; margin-top: 32px;">
                    <div style="display: flex; gap: 10px; justify-content: center; align-items: center; margin: 0 auto; width: fit-content;">
                    <a href="https://www.instagram.com" style="text-decoration: none;">
                        <img src="https://static.vecteezy.com/system/resources/previews/018/930/415/non_2x/instagram-logo-instagram-icon-transparent-free-png.png" alt="Instagram" style="width: 30px; height: 30px;">
                    </a>
                    <a href="https://www.facebook.com" style="text-decoration: none;">
                        <img src="https://img.icons8.com/?size=512&id=118497&format=png" alt="Facebook" style="width: 30px; height: 30px;">
                    </a>
                    <a href="https://www.twitter.com" style="text-decoration: none;">
                        <img src="https://static.vecteezy.com/system/resources/previews/042/148/611/non_2x/new-twitter-x-logo-twitter-icon-x-social-media-icon-free-png.png" alt="Twitter" style="width: 30px; height: 30px;">
                    </a>
                    </div>
                    <p style="color: #888; margin: 1px 0;">Avenue</p>
                    <p style="color: #888; margin: 1px 0;">Copyright © 2025 Avenue Ticketing Inc.</p>
                    <p style="color: #888; margin: 1px 0;">All rights reserved</p>
                </div>

              </div>`;

  return {
    html: htmlContent,
    attachments: qrAttachments,
  };
}

export interface RefundEmailData {
  // Customer information
  customerFirstName: string;
  customerLastName?: string;
  customerEmail: string;

  // Event information
  event: {
    name: string;
    flyer: string;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    venue: string;
  };

  // Refund information
  refund: {
    orderId: string;
    refundId: string;
    amount: string;
    reason: string;
    date: string;
    originalPurchaseDate: string;
  };

  // Organizer information
  organizer?: {
    name?: string;
    phone?: string;
    email?: string;
  };

  // Refund type
  isManualRefund: boolean; // true for organizer-initiated, false for automatic
}

export function generateManualRefundTemplate(data: RefundEmailData): { html: string } {
  const { customerFirstName, customerLastName, event, refund, organizer } = data;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f9f9f9; padding: 20px;">
      <!-- Header -->
      <div style="text-align: center; margin-bottom: 30px;">
        <img src="https://avenue-ticketing.s3.eu-north-1.amazonaws.com/favicon.png" alt="Avenue" style="height: 50px;">
      </div>

      <!-- Main Content -->
      <div style="background-color: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
        
        <!-- Refund Notification -->
        <div style="text-align: center; margin-bottom: 30px;">
          <div style="background-color: #22c55e; color: white; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <h2 style="margin: 0; font-size: 24px;">Refund Processed</h2>
          </div>
        </div>

        <!-- Greeting -->
        <h3 style="color: #333; margin-bottom: 20px;">
          Hi ${customerFirstName}${customerLastName ? ` ${customerLastName}` : ""},
        </h3>
        
        <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
          We wanted to let you know that your refund for <strong>${event.name}</strong> has been processed successfully by the event organizer.
        </p>

        <!-- Event Details -->
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
          <div style="display: flex; align-items: center; margin-bottom: 15px;">
            <img src="${event.flyer}" alt="${event.name}" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px; margin-right: 15px;">
            <div>
              <h4 style="margin: 0 0 5px 0; color: #333; font-size: 18px;">${event.name}</h4>
              <p style="margin: 0; color: #666; font-size: 14px;">${event.venue}</p>
              <p style="margin: 5px 0 0 0; color: #666; font-size: 14px;">
                ${event.startDate} at ${event.startTime}
              </p>
            </div>
          </div>
        </div>

        <!-- Refund Details -->
        <div style="background-color: #e8f5e8; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
          <h4 style="color: #333; margin: 0 0 15px 0;">Refund Details</h4>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Tnx Ref:</span>
            <strong style="color: #333;">#${refund.orderId}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Refund ID:</span>
            <strong style="color: #333;">#${refund.refundId}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Refund Amount:</span>
            <strong style="color: #22c55e; font-size: 16px; font-weight: 600;">${refund.amount}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Original Purchase Date:</span>
            <strong style="color: #333;">${refund.originalPurchaseDate}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Refund Date:</span>
            <strong style="color: #333;">${refund.date}</strong>
          </div>
          <div style="margin-top: 15px;">
            <span style="color: #666;">Reason:</span>
            <p style="margin: 5px 0 0 0; color: #333; font-style: italic;">${refund.reason}</p>
          </div>
        </div>

        <!-- Processing Time -->
        <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; margin-bottom: 25px; border-left: 4px solid #ffc107;">
          <p style="margin: 0; color: #856404; font-size: 14px;">
            <strong>Please note:</strong> It may take 5-10 business days for the refund to appear in your original payment method.
          </p>
        </div>

        <!-- Organizer Contact -->
        ${
          organizer && (organizer.name || organizer.email || organizer.phone)
            ? `
        <div style="background-color: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 25px;">
          <h4 style="color: #333; margin: 0 0 10px 0;">Questions about this refund?</h4>
          <p style="margin: 0 0 10px 0; color: #666; font-size: 14px;">
            Contact the event organizer directly:
          </p>
          ${organizer.name ? `<p style="margin: 0; color: #333;"><strong>${organizer.name}</strong></p>` : ""}
          ${organizer.email ? `<p style="margin: 0; color: #666;"><a href="mailto:${organizer.email}" style="color: #007bff;">${organizer.email}</a></p>` : ""}
          ${organizer.phone ? `<p style="margin: 0; color: #666;">${organizer.phone}</p>` : ""}
        </div>
        `
            : ""
        }

        <!-- Thank You -->
        <div style="text-align: center; margin-top: 30px;">
          <p style="color: #666; margin-bottom: 10px;">Thank you for using Avenue!</p>
          <p style="color: #888; font-size: 14px;">
            If you have any questions about this refund, please contact our support team.
          </p>
        </div>
      </div>

      <!-- Footer -->
      <div style="text-align: center; margin-top: 30px; color: #888; font-size: 14px;">
        <div style="margin-bottom: 15px;">
          <a href="https://www.instagram.com" style="text-decoration: none; margin: 0 10px;">
            <img src="https://static.vecteezy.com/system/resources/previews/018/930/415/non_2x/instagram-logo-instagram-icon-transparent-free-png.png" alt="Instagram" style="width: 30px; height: 30px;">
          </a>
          <a href="https://www.facebook.com" style="text-decoration: none; margin: 0 10px;">
            <img src="https://img.icons8.com/?size=512&id=118497&format=png" alt="Facebook" style="width: 30px; height: 30px;">
          </a>
          <a href="https://www.twitter.com" style="text-decoration: none; margin: 0 10px;">
            <img src="https://static.vecteezy.com/system/resources/previews/042/148/611/non_2x/new-twitter-x-logo-twitter-icon-x-social-media-icon-free-png.png" alt="Twitter" style="width: 30px; height: 30px;">
          </a>
        </div>
        <p style="color: #888; margin: 1px 0;">Avenue</p>
        <p style="color: #888; margin: 1px 0;">Copyright © 2025 Avenue Ticketing Inc.</p>
        <p style="color: #888; margin: 1px 0;">All rights reserved</p>
      </div>
    </div>`;

  return { html: htmlContent };
}

export function generateAutomaticRefundTemplate(data: RefundEmailData): { html: string } {
  const { customerFirstName, customerLastName, event, refund } = data;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f9f9f9; padding: 20px;">
      <!-- Header -->
      <div style="text-align: center; margin-bottom: 30px;">
        <img src="https://avenue-assets-production.s3.us-east-1.amazonaws.com/favicon.png" alt="Avenue" style="height: 50px;">
      </div>

      <!-- Main Content -->
      <div style="background-color: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
        
        <!-- Refund Notification -->
        <div style="text-align: center; margin-bottom: 30px;">
          <div style="background-color: #ef4444; color: white; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <h2 style="margin: 0; font-size: 24px;">Automatic Refund Processed</h2>
          </div>
        </div>

        <!-- Greeting -->
        <h3 style="color: #333; margin-bottom: 20px;">
          Hi ${customerFirstName}${customerLastName ? ` ${customerLastName}` : ""},
        </h3>
        
        <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
          We encountered an issue processing your ticket purchase for <strong>${event.name}</strong>. Don't worry - we've automatically processed a full refund for you.
        </p>

        <!-- Event Details -->
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
          <div style="display: flex; align-items: center; margin-bottom: 15px;">
            <img src="${event.flyer}" alt="${event.name}" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px; margin-right: 15px;">
            <div>
              <h4 style="margin: 0 0 5px 0; color: #333; font-size: 18px;">${event.name}</h4>
              <p style="margin: 0; color: #666; font-size: 14px;">${event.venue}</p>
              <p style="margin: 5px 0 0 0; color: #666; font-size: 14px;">
                ${event.startDate} at ${event.startTime}
              </p>
            </div>
          </div>
        </div>

        <!-- Refund Details -->
        <div style="background-color: #fee2e2; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
          <h4 style="color: #333; margin: 0 0 15px 0;">Refund Details</h4>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Tnx Ref:</span>
            <strong style="color: #333;">#${refund.orderId}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Refund ID:</span>
            <strong style="color: #333;">#${refund.refundId}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Refund Amount:</span>
            <strong style="color: #22c55e; font-size: 16px; font-weight: 600;">${refund.amount}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 10px;">
            <span style="color: #666;">Refund Date:</span>
            <strong style="color: #333;">${refund.date}</strong>
          </div>
          <div style="margin-top: 15px;">
            <span style="color: #666;">Reason:</span>
            <p style="margin: 5px 0 0 0; color: #333; font-style: italic;">${refund.reason}</p>
          </div>
        </div>

        <!-- Processing Time -->
        <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; margin-bottom: 25px; border-left: 4px solid #ffc107;">
          <p style="margin: 0; color: #856404; font-size: 14px;">
            <strong>Please note:</strong> It may take 5-10 business days for the refund to appear in your original payment method. This includes any application fees you paid.
          </p>
        </div>

        <!-- Try Again -->
        <div style="background-color: #e8f5e8; padding: 20px; border-radius: 8px; margin-bottom: 25px;">
          <h4 style="color: #333; margin: 0 0 10px 0;">Want to try purchasing again?</h4>
          <p style="margin: 0; color: #666; font-size: 14px;">
            You can visit our platform again and attempt your purchase. If you continue to experience issues, please contact our support team.
          </p>
        </div>

        <!-- Thank You -->
        <div style="text-align: center; margin-top: 30px;">
          <p style="color: #666; margin-bottom: 10px;">We apologize for the inconvenience!</p>
          <p style="color: #888; font-size: 14px;">
            If you have any questions about this refund, please contact our support team.
          </p>
        </div>
      </div>

      <!-- Footer -->
      <div style="text-align: center; margin-top: 30px; color: #888; font-size: 14px;">
        <div style="margin-bottom: 15px;">
          <a href="https://www.instagram.com" style="text-decoration: none; margin: 0 10px;">
            <img src="https://static.vecteezy.com/system/resources/previews/018/930/415/non_2x/instagram-logo-instagram-icon-transparent-free-png.png" alt="Instagram" style="width: 30px; height: 30px;">
          </a>
          <a href="https://www.facebook.com" style="text-decoration: none; margin: 0 10px;">
            <img src="https://img.icons8.com/?size=512&id=118497&format=png" alt="Facebook" style="width: 30px; height: 30px;">
          </a>
          <a href="https://www.twitter.com" style="text-decoration: none; margin: 0 10px;">
            <img src="https://static.vecteezy.com/system/resources/previews/042/148/611/non_2x/new-twitter-x-logo-twitter-icon-x-social-media-icon-free-png.png" alt="Twitter" style="width: 30px; height: 30px;">
          </a>
        </div>
        <p style="color: #888; margin: 1px 0;">Avenue</p>
        <p style="color: #888; margin: 1px 0;">Copyright © 2025 Avenue Ticketing Inc.</p>
        <p style="color: #888; margin: 1px 0;">All rights reserved</p>
      </div>
    </div>`;

  return { html: htmlContent };
}
