import qrcode from "qrcode";

export interface TicketPurchaseEmailData {
  // Order information
  orderId: string;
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

  // QR code data (optional - if provided, will generate QR code)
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
      ticketId: string;
      name: string;
      quantity: number;
    }>;
    totalTickets: number;
  };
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
    orderId,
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
  } = data;

  // Generate QR code if data is provided
  let qrAttachment:
    | Array<{
        filename: string;
        content: string;
        encoding: string;
        cid: string;
      }>
    | undefined;

  let qrImageSrc = "";

  if (qrData) {
    const qrDataUrl = await qrcode.toDataURL(JSON.stringify(qrData));
    qrImageSrc = "cid:qrcode";
    qrAttachment = [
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
                        Thank you for your order! QR code is attached below.
                    </div>

                    <!-- Order Number -->
                    <div style="font-size: 12px; color: rgba(0, 0, 0, 0.7);">
                        #${orderId}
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
                            <p style="color: #888; font-size: 14px; margin: 12px 0;">${event.startDate} ${event.startTime} - ${event.endDate} ${event.endTime}</p>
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
                            <div style="flex: 1;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: #888;">Order</h3>
                                <p style="font-size: 12px; margin: 0; color: #fff;">#${orderId}</p>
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
                  qrImageSrc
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
    attachments: qrAttachment,
  };
}
