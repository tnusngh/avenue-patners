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
  basePrice: string;
  platformFee: string;
  totalPrice: string;

  // Organizer information
  organizer?: {
    phone?: string;
    email?: string;
  };
}

export function generateTicketPurchaseSuccessTemplate(data: TicketPurchaseEmailData) {
  const {
    orderId,
    date,
    customerFirstName,
    customerLastName,
    event,
    tickets,
    totalQty,
    basePrice,
    totalPrice,
    platformFee,
    organizer,
  } = data;

  return `
  <style>
                @media screen and (min-width: 768px) {
                    .desktop-shrink {
                    max-width: 480px !important;
                    padding: 12px !important;
                    }
                }
            </style>

              <div style="background-color: #fff; color: #fff; font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto;">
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
                    background-color: #fff;
                    border-radius: 12px;
                    overflow: hidden;
                    padding: 16px;
                    max-width: 600px;
                    box-shadow: 0 0 10px rgba(0,0,0,0.05);
                ">
                    <div style="
                        padding: 16px;
                        background-color: #fff;
                        color: #000;
                        font-family: Arial, sans-serif;
                        width: 100%;
                        border: 1px solid #e2e2e2;
                        border-radius: 8px;
                        box-sizing: border-box;
                    ">
                        <img src="${event.flyer}" alt="Event Image" style="
                            max-width: 100%;
                            height: auto;
                            display: block;
                            margin: 0 auto;
                            border-radius: 12px;
                            background-color: #fff;
                        " />

                        <div style="padding: 16px;">
                            <h2 style="font-size: 20px; margin: 0 0 12px 0; color: black">${event.name}</h2>
                            <p style="color: rgba(0, 0, 0, 0.7); font-size: 14px; margin: 12px 0;">${event.startDate} ${event.startTime} - ${event.endDate} ${event.endTime}</p>
                            <p style="color: rgba(0, 0, 0, 0.7); font-size: 14px; margin: 12px 0;">${event.venue}</p>
                            ${tickets
                              .map(
                                (ticket) =>
                                  `<p style="color: rgba(0, 0, 0, 0.7); font-size: 14px; margin: 12px 0;">${ticket.name} x ${ticket.quantity} Tickets</p>`,
                              )
                              .join("")}
                        </div>
                    </div>
                </div>


                <div style="
                    background-color: #fff;
                    border-radius: 12px;
                    overflow: hidden;
                    padding: 16px;
                    max-width: 600px;
                    box-shadow: 0 0 10px rgba(0,0,0,0.05);
                ">
                    <div style="
                        padding: 16px;
                        background-color: #fff;
                        color: #000;
                        font-family: Arial, sans-serif;
                        width: 100%;
                        border: 1px solid #e2e2e2;
                        border-radius: 8px;
                        box-sizing: border-box;
                    ">
                        <h2 style="font-size: 18px; margin: 0 0 15px; color: #000; border-bottom: 1px solid #e2e2e2; padding-bottom: 0px;">Order Summary</h2>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 16px;">
                            <div style="flex: 1;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: rgba(0, 0, 0, 0.9);">Order</h3>
                                <p style="font-size: 12px; margin: 0; color: rgba(0, 0, 0, 0.7);">#${orderId}</p>
                            </div>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-top: 16px;">
                            <div style="flex: 1; padding-right: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: rgba(0, 0, 0, 0.9);">Purchase</h3>
                                <p style="font-size: 12px; margin: 4px 0; color: rgba(0, 0, 0, 0.7);">${date}</p>
                            </div>
                            <div style="flex: 1; padding-left: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: rgba(0, 0, 0, 0.9);">Billing</h3>
                                <p style="font-size: 12px; margin: 0; color: rgba(0, 0, 0, 0.7);">${customerFirstName} ${customerLastName || ""}</p>
                                <p style="font-size: 12px; margin: 4px 0; color: rgba(0, 0, 0, 0.7);">Total Tickets: ${totalQty}</p>
                                <p style="font-size: 12px; margin: 4px 0; color: rgba(0, 0, 0, 0.7);">Charge: ${totalPrice}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div style="
                    background-color: #fff;
                    border-radius: 12px;
                    overflow: hidden;
                    padding: 16px;
                    max-width: 600px;
                    box-shadow: 0 0 10px rgba(0,0,0,0.05);
                ">
                    <div style="
                        padding: 16px;
                        background-color: #fff;
                        color: #000;
                        font-family: Arial, sans-serif;
                        width: 100%;
                        border: 1px solid #e2e2e2;
                        border-radius: 8px;
                        box-sizing: border-box;
                    ">
                        <h2 style="font-size: 18px; margin: 0 0 15px; color: #000; border-bottom: 1px solid #e2e2e2; padding-bottom: 5px; text-align: start;">Your Order</h2>

                        <!-- Table Layout Without Borders -->
                        <table style="width: 100%; border-spacing: 0 8px; table-layout: fixed;">
                            <tr>
                                <th style="text-align: center; vertical-align: top; width: 33%;">
                                <h3 style="font-size: 14px; margin: 0; color: rgba(0, 0, 0, 0.9); line-height: 1.4;">Ticket</h3>
                                </th>
                                <th style="text-align: center; vertical-align: top; width: 33%;">
                                <h3 style="font-size: 14px; margin: 0; color: rgba(0, 0, 0, 0.9); line-height: 1.4;">Quantity</h3>
                                </th>
                                <th style="text-align: center; vertical-align: top; width: 33%;">
                                <h3 style="font-size: 14px; margin: 0; color: rgba(0, 0, 0, 0.9); line-height: 1.4;">Price</h3>
                                </th>
                            </tr>
                            ${tickets
                              .map(
                                (ticket) => `
                            <tr>
                                <td style="text-align: center; vertical-align: top; width: 33%;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: rgba(0, 0, 0, 0.7);">${ticket.name}</p>
                                </td>
                                <td style="text-align: center; vertical-align: top; width: 33%;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: rgba(0, 0, 0, 0.7);">${ticket.quantity}</p>
                                </td>
                                <td style="text-align: center; vertical-align: top; width: 33%;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: rgba(0, 0, 0, 0.7);">$${ticket.price}</p>
                                </td>
                            </tr>
                            `,
                              )
                              .join("")}
                             <tr>
                                <td colspan="2" style="text-align: right; padding-top: 10px; border-top: 1px solid #e2e2e2;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: rgba(0, 0, 0, 0.9); font-weight: bold;">Platform Fee:</p>
                                </td>
                                <td style="text-align: center; padding-top: 10px; border-top: 1px solid #e2e2e2;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: rgba(0, 0, 0, 0.9); font-weight: bold;">${platformFee}</p>
                                </td>
                            </tr>
                            <tr>
                                <td colspan="2" style="text-align: right; padding-top: 10px; border-top: 1px solid #e2e2e2;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: rgba(0, 0, 0, 0.9); font-weight: bold;">Total:</p>
                                </td>
                                <td style="text-align: center; padding-top: 10px; border-top: 1px solid #e2e2e2;">
                                <p style="font-size: 12px; margin: 4px 0 0; color: rgba(0, 0, 0, 0.9); font-weight: bold;">${totalPrice}</p>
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
                        background-color: #fff;
                        border-radius: 12px;
                        overflow: hidden;
                        padding: 16px;
                        max-width: 600px;
                        box-shadow: 0 0 10px rgba(0,0,0,0.05);
                    ">
                        <div style="
                            padding: 16px;
                            background-color: #fff;
                            color: #000;
                            font-family: Arial, sans-serif;
                            width: 100%;
                            border: 1px solid #e2e2e2;
                            border-radius: 8px;
                            box-sizing: border-box;
                        ">
                            <h2 style="font-size: 18px; margin: 0 0 15px; color: #000; border-bottom: 1px solid #e2e2e2; padding-bottom: 0px;">Need Help?</h2>
                            <div style="margin-top: 16px;">
                                <h3 style="font-size: 14px; margin: 0 0 8px; color: #000;">We are here for you</h3>
                                <p style="font-size: 12px; margin: 0 0 14px; color: rgba(0, 0, 0, 0.9);">Reach out to us over email or phone 24/7</p>
                            </div>
                            ${
                              organizer.phone
                                ? `
                            <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; margin-top: 16px; gap: 16px;">
                                <div style="flex: 1; min-width: 200px;">
                                <p style="font-size: 14px; margin: 0 0 8px; color: rgba(0, 0, 0, 0.9);">Phone number</p>
                                <p style="font-size: 12px; margin: 0; color: rgba(0, 0, 0, 0.7); padding: 16px; border: 1px solid #e2e2e2; border-radius: 20px;">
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
                                <p style="font-size: 14px; margin: 0 0 8px; color: rgba(0, 0, 0, 0.9);">Email Address</p>
                                <p style="font-size: 12px; margin: 0; color: rgba(0, 0, 0, 0.7); padding: 16px; border: 1px solid #e2e2e2; border-radius: 20px;">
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
}
