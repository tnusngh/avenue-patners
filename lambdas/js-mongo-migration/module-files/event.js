const migrateEvents = async () => {
    try {
        await mongoClient.connect();
        await pgClient.connect();

        const db = mongoClient.db();
        const collection = db.collection('events');

        const cursor = collection.find({});
        let migratedCount = 0;
        let serialNumber = 1; // Start from 1

        for await (const doc of cursor) {
            try {
                const {
                    organizer_id,
                    event_name,
                    event_slug,
                    event_type,
                    timezone,
                    start_date,
                    end_date,
                    start_time,
                    end_time,
                    open_time,
                    venue_name,
                    address,
                    event_description,
                    flyer,
                    refund_policy,
                    show,
                    event_visibility,
                    explore,
                    _id
                } = doc;

                // Convert start and end dates with times to PostgreSQL timestamps
                // Use open_time as the time if start_time/end_time are not available
                const defaultTimezone = timezone || "America/New_York"; // Default to EST for US events
                const startTimestamp = convertToTimestamp(start_date, start_time || open_time, defaultTimezone);
                const endTimestamp = convertToTimestamp(end_date, end_time || open_time, defaultTimezone);

                // Convert event_type: "ticket" -> "ticketed", else -> "rsvp"
                const convertedEventType = event_type === "ticket" ? "ticketed" : "rsvp";

                console.log('Debug values:', {
                    start_date,
                    start_time,
                    end_date,
                    end_time,
                    open_time,
                    timezone: defaultTimezone,
                    startTimestamp,
                    endTimestamp
                });

                // Convert open_time from 12-hour format to 24-hour format
                const openTime24Hour = convertTimeTo24Hour(open_time || "12:00 AM");

                const mongoUserId = _id?.toString().replace(/"/g, '').trim();
                const organizerMongoId = organizer_id?.toString().replace(/"/g, '').trim();

                // Look up the PostgreSQL organizer ID from the organizers table
                let organizerId = null;
                if (organizerMongoId) {
                    const organizerQuery = 'SELECT id FROM "organizer"."organizers" WHERE organizer_mongo_id = $1';
                    const organizerResult = await pgClient.query(organizerQuery, [organizerMongoId]);
                    if (organizerResult.rows.length > 0) {
                        organizerId = organizerResult.rows[0].id;
                        console.log(`✅ Found organizer: ${organizerMongoId} -> ${organizerId}`);
                    } else {
                        console.log(`⚠️  Organizer not found: ${organizerMongoId}`);
                    }
                }

                const query = `
            INSERT INTO "event"."events" (serial_number, organizer_id, name, slug, type, timezone, start_date, end_date, open_time, category_id, venue_name, venue_address, description, flyer, refund_policy, currency, country, is_active, is_show_attendee, is_public, event_mongo_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
            ON CONFLICT (id) DO NOTHING
            RETURNING id;
          `;

                const values = [
                    serialNumber,
                    organizerId,
                    event_name,
                    event_slug || "no-slug",
                    convertedEventType,
                    defaultTimezone,
                    startTimestamp,
                    endTimestamp,
                    openTime24Hour,
                                         "4e92a271-cf81-4591-ace5-b71d0d89a8c3",
                    venue_name,
                    address,
                    event_description,
                    flyer,
                    refund_policy || "No", // Default refund policy
                    "USD",
                    "1a3c0038-f0e6-47ec-a8c1-8107d0fc96bd",
                    true,
                    show,
                    event_visibility || true, // Default to public if visibility is null
                    mongoUserId
                ];

                                 // Insert the event first
                 const eventResult = await pgClient.query(query, values);
                 const eventId = eventResult.rows[0]?.id; // Get the inserted event ID

                 if (eventId) {
                     console.log(`✅ Migrated event: ${event_name} (serial: ${serialNumber}) with ID: ${eventId}`);
                     migratedCount++;
                 } else {
                     console.log(`⚠️  Event inserted but no ID returned`);
                 }

                 // Migrate tickets for this event
                 if (eventId && doc.tickets && Array.isArray(doc.tickets)) {
                     let ticketCount = 0;
                     for (const ticket of doc.tickets) {
                         try {
                             const ticketQuery = `
                                 INSERT INTO "event"."event_tickets" (
                                     event_id, name, quantity, sold_quantity, price, 
                                     start_date, end_date, min_purchase_power, max_purchase_power, 
                                     description, is_active, password, mongo_ticket_id
                                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                                 ON CONFLICT (id) DO NOTHING;
                             `;

                             const defaultTimezone = timezone || "America/New_York";
                             // Handle empty or invalid ticket sale dates
                             let startTimestamps = null;
                             let endTimestamps = null;

                             if (ticket.sale_start && ticket.sale_start.trim() !== '') {
                                 startTimestamps = convertToTimestamp(ticket.sale_start, ticket.sale_start_time || open_time, defaultTimezone);
                             }

                             if (ticket.sale_end && ticket.sale_end.trim() !== '') {
                                 endTimestamps = convertToTimestamp(ticket.sale_end, ticket.sale_end_time || open_time, defaultTimezone);
                             }

                             // If ticket dates are null, use event dates as fallback
                             if (!startTimestamps && startTimestamp) {
                                 startTimestamps = startTimestamp;
                                 console.log(`  ⚠️  Using event start date as fallback for ticket: ${ticket.ticket_name}`);
                             }

                             if (!endTimestamps && endTimestamp) {
                                 endTimestamps = endTimestamp;
                                 console.log(`  ⚠️  Using event end date as fallback for ticket: ${ticket.ticket_name}`);
                             }

                             const ticketValues = [
                                 eventId,
                                 ticket.ticket_name || 'No Ticket Name',
                                 ticket.qty || 0,
                                 0,
                                 (ticket.price || 0) * 100,
                                 startTimestamps || null,
                                 endTimestamps || null,
                                 ticket.min_count || 1,
                                 ticket.max_count || 10,
                                 ticket.ticket_description || '',
                                 true,
                                 ticket.password || null,
                                 ticket.ticket_id || null
                             ];

                             await pgClient.query(ticketQuery, ticketValues);
                             ticketCount++;
                             console.log(`  ✅ Migrated ticket: ${ticket.ticket_name || ticket.name}`);
                         } catch (ticketError) {
                             console.error(`  ❌ Error migrating ticket:`, ticketError);
                         }
                     }
                     console.log(`  📊 Total tickets migrated: ${ticketCount}`);
                 }

                 migratedCount++;
                 serialNumber++; // Increment for next document (regardless of success/failure)
            } catch (docError) {
                console.error('❌ Error processing document:', docError);
                console.error('Document data:', doc);
            }
        }
        console.log(`✅ Migration complete. Total events migrated: ${migratedCount}`);
    } catch (error) {
        console.error('❌ Migration failed:', error);
    } finally {
        await mongoClient.close();
        await pgClient.end();
    }
}

migrateEvents();