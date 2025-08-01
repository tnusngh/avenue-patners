const payments = async () => {
    try {
        await mongoClient.connect();
        await pgClient.connect();

        const db = mongoClient.db();
        const collection = db.collection('payments');

        // Process in chunks to avoid cursor timeout
        const batchSize = 50;
        let skip = 0;
        let migratedCount = 0;
        let saleReferenceCounter = 1; // Start from 1
        let transactionNumberCounter = 1; // Start from 1

        while (true) {
            const batch = await collection.find({}).skip(skip).limit(batchSize).toArray();

            if (batch.length === 0) {
                break; // No more documents
            }

            for (const doc of batch) {
                console.log('Processing document:', JSON.stringify(doc, null, 2));

                const {
                    user_id,
                    party_id,
                    transaction_id,
                    date,
                    amount,
                    status,
                    qr_code_number,
                    qr_status,
                    count,
                    tickets,
                    firstName,
                    lastName,
                    email,
                    refund,
                    method_type,
                } = doc;

                // Check if required fields exist
                if (!party_id) {
                    console.log(`⚠️  Skipping document: party_id is null or undefined`);
                    continue;
                }

                // Handle user_id - if null/undefined, set customerId to null
                let customerId = null;
                let stripeCustomerId = null;

                if (user_id) {
                    // First, get the user_id and stripe_customer_id from users table using user_mongo_id
                    const userQuery = `
                    SELECT id, stripe_customer_id FROM "user"."users"
                    WHERE user_mongo_id = $1
                `;
                    const userResult = await pgClient.query(userQuery, [user_id.toString()]);

                    if (userResult.rows.length > 0) {
                        customerId = userResult.rows[0].id;
                        stripeCustomerId = userResult.rows[0].stripe_customer_id;
                    } else {
                        console.log(`⚠️  User not found for mongo_id: ${user_id}, setting customerId to null`);
                    }
                } else {
                    console.log(`ℹ️  user_id is null/undefined, setting customerId to null`);
                }

                // Get the event_id, organizer_id, event_name, and organizer_user_id from events table using event_mongo_id
                const eventQuery = `
                SELECT e.id, e.organizer_id, e.name, o.user_id as organizer_user_id 
                FROM "event"."events" e
                LEFT JOIN "organizer"."organizers" o ON e.organizer_id = o.id
                WHERE e.event_mongo_id = $1
            `;
                const eventResult = await pgClient.query(eventQuery, [party_id.toString()]);

                if (eventResult.rows.length === 0) {
                    console.log(`⚠️  Event not found for mongo_id: ${party_id}`);
                    continue;
                }

                const eventId = eventResult.rows[0].id;
                const organizerId = eventResult.rows[0].organizer_id;
                const eventName = eventResult.rows[0].name;
                const organizerUserId = eventResult.rows[0].organizer_user_id;

                // Convert date to PostgreSQL format
                const createdAt = convertMongoDateToPostgres(date, new Date());

                const amountInDollars = amount > 0 ? (amount - 89) / 1.09 : 0;
                const finalAmount = Math.trunc(amountInDollars);


                // Insert into event_ticket_cart
                const insertQuery = `
                INSERT INTO "event"."event_ticket_cart" (
                    customer_id, 
                    event_id, 
                    organizer_id, 
                    total_amount, 
                    currency, 
                    status,
                    created_at
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (id) DO NOTHING
                RETURNING id;
            `;

                const values = [
                    customerId,
                    eventId,
                    organizerId,
                    finalAmount,
                    'USD',
                    status === 'success' ? 'purchased' : 'pending',
                    createdAt
                ];

                const cartResult = await pgClient.query(insertQuery, values);
                const cartId = cartResult.rows[0]?.id;

                // Insert cart items for all payments
                if (cartId) {
                    try {
                        // Get ticket_id from event_tickets table using mongo_ticket_id
                        const ticketQuery = `
                        SELECT id FROM "event"."event_tickets" 
                        WHERE mongo_ticket_id = $1 AND event_id = $2
                    `;
                        const ticketResult = await pgClient.query(ticketQuery, [tickets.ticket_id, eventId]);

                        if (ticketResult.rows.length > 0) {
                            const ticketId = ticketResult.rows[0].id;

                            // Insert into event_ticket_cart_items
                            const cartItemQuery = `
                            INSERT INTO "event"."event_ticket_cart_items" (
                                cart_id, 
                                ticket_id, 
                                quantity, 
                                price, 
                                name, 
                                description,
                                created_at
                            )
                            VALUES ($1, $2, $3, $4, $5, $6, $7)
                            ON CONFLICT (id) DO NOTHING
                            RETURNING id;
                        `;

                            const cartItemValues = [
                                cartId,
                                ticketId,
                                parseInt(count) || 1,
                                (tickets.price || 0), // Convert to cents
                                tickets.ticket_name || null,
                                tickets.ticket_description || null,
                                createdAt
                            ];

                            const cartItemResult = await pgClient.query(cartItemQuery, cartItemValues);
                            const cartItemId = cartItemResult.rows[0]?.id;
                            console.log(`✅ Added cart item for ticket: ${tickets.ticket_name}`);

                            // Insert into event_ticket_intent after successful cart and cart items
                            const intentQuery = `
                            INSERT INTO "payments"."event_ticket_intent" (
                                customer_id, 
                                event_id, 
                                cart_id, 
                                organizer_id, 
                                stripe_intent_id, 
                                stripe_customer_id, 
                                amount, 
                                currency, 
                                customer_first_name, 
                                customer_last_name, 
                                customer_email, 
                                status, 
                                failure_reason, 
                                succeeded_at, 
                                failed_at, 
                                promo_id, 
                                promo_code,
                                created_at
                            )
                            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
                            ON CONFLICT (id) DO NOTHING
                            RETURNING id;
                        `;

                            // Clean transaction_id by removing everything after underscore
                            const cleanTransactionId = transaction_id ? transaction_id.split('_secret')[0] : null;

                            const intentValues = [
                                customerId,
                                eventId,
                                cartId,
                                organizerId,
                                cleanTransactionId, // stripe_intent_id (cleaned)
                                stripeCustomerId, // stripe_customer_id from users table
                                amount,
                                'USD',
                                firstName || '',
                                lastName || '',
                                email || '',
                                status === 'success' ? 'succeeded' : 'pending',
                                null, // failure_reason
                                status === 'success' ? new Date(date) : null, // succeeded_at
                                status !== 'success' ? new Date(date) : null, // failed_at
                                null, // promo_id
                                null, // promo_code
                                createdAt
                            ];

                            const intentResult = await pgClient.query(intentQuery, intentValues);
                            const intentId = intentResult.rows[0]?.id;
                            console.log(`✅ Added payment intent for transaction: ${transaction_id}`);

                            // Determine transaction type based on transaction_id and method_type
                            let transactionPaymentType = 'card';
                            let transactionType = 'online';
                            console.log(`🔍 Debug - transaction_id: "${transaction_id}", method_type: "${method_type}"`);

                            if (!method_type && transaction_id) {
                                // If method_type is not present and transaction_id is not empty, consider it as online
                                transactionType = 'online';
                                transactionPaymentType = 'card'
                                console.log(`🔍 Setting transaction type to 'online' (no method_type, has transaction_id)`);
                            } else if (method_type === 'manual_card' && transaction_id) {
                                // If method_type is manual_entry and transaction_id is present, consider it as manual
                                transactionType = 'walk_in';
                                transactionPaymentType = 'card'
                                console.log(`🔍 Setting transaction type to 'manual' (method_type is manual_entry, has transaction_id)`);
                            } else if (!method_type && !transaction_id) {
                                // If method_type is not present and transaction_id is empty, consider it as comp
                                transactionType = 'comp';
                                transactionPaymentType = 'card'
                                console.log(`🔍 Setting transaction type to 'comp' (no method_type, no transaction_id)`);
                            } else if (method_type === 'Comp' && !transaction_id) {
                                // If method_type is Comp and transaction_id is empty, consider it as comp
                                transactionType = 'comp';
                                transactionPaymentType = 'card'
                                console.log(`🔍 Setting transaction type to 'comp' (method_type is Comp, no transaction_id)`);
                            } else if (method_type === 'Cash') {
                                // If method_type is Cash, consider it as cash
                                transactionType = 'walk_in';
                                transactionPaymentType = 'cash'
                                console.log(`🔍 Setting transaction type to 'cash' (method_type is Cash)`);
                            } else if (method_type === 'tap_to_pay') {
                                // If method_type is tap_to_pay, consider it as tap_to_pay
                                transactionType = 'walk_in';
                                transactionPaymentType = 'tap_to_pay'
                                console.log(`🔍 Setting transaction type to 'tap_to_pay' (method_type is tap_to_pay)`);
                            } else {
                                // Default fallback
                                transactionType = 'online';
                                transactionPaymentType = 'card'
                                console.log(`🔍 Defaulting transaction type to 'online' for unknown combination`);
                            }

                            // Calculate fees based on transaction type and amount
                            let platformFee = 0;
                            let organizerShare = amount;
                            let stripeFee = 0;
                            let netTransactionAmount = amount;

                            // Apply fee calculations only when amount > 0 and method_type is not 'Cash'
                            if (amount > 0 && method_type !== 'Cash') {
                                // Convert amount from cents to dollars for calculations
                                const amountInDollars = amount / 100;

                                // Calculate the fee split: (amount - 89) / 1.09 (working with raw values)
                                const calculatedFee = Math.round((amount - 89) / 1.09);

                                // Organizer share = calculated fee
                                organizerShare = calculatedFee;

                                // Platform fee = amount - organizer share
                                platformFee = amount - organizerShare;

                                // Stripe fee calculation: 2.9% + $0.30
                                const stripeFeeInDollars = (amountInDollars * 0.029) + 0.30;
                                stripeFee = Math.round(stripeFeeInDollars * 100); // Convert back to cents

                                // Net transaction amount = amount - stripe fee
                                netTransactionAmount = amount - stripeFee;
                            }

                            // Generate sale reference and transaction number
                            const eventPrefix = eventName ? eventName.substring(0, 2).toUpperCase() : 'SE';
                            const saleReference = `${eventPrefix}_${saleReferenceCounter.toString().padStart(2, '0')}`;
                            const transactionNumber = transactionNumberCounter;

                            // Insert into event_ticket_transactions after successful intent
                            const transactionQuery = `
                            INSERT INTO "event"."event_ticket_transactions" (
                                event_id, 
                                cart_id, 
                                customer_id, 
                                organizer_id, 
                                intent_id, 
                                transaction_type, 
                                customer_first_name, 
                                customer_last_name, 
                                customer_email, 
                                promo_id, 
                                promo_code, 
                                stripe_charge_id, 
                                sale_reference, 
                                transaction_number, 
                                receipt_url, 
                                transaction_amount, 
                                platform_fee, 
                                organizer_share, 
                                net_transaction_amount, 
                                stripe_fee, 
                                currency, 
                                status, 
                                refund_amount, 
                                checkin_status, 
                                checkin_quantity,
                                payment_method,
                                created_at
                            )
                            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
                            ON CONFLICT (id) DO NOTHING
                            RETURNING id;
                        `;

                            const transactionValues = [
                                eventId,
                                cartId,
                                customerId,
                                organizerId,
                                intentId, // Use actual intent_id from event_ticket_intent
                                transactionType, // Use determined transaction type
                                firstName || '',
                                lastName || '',
                                email || '',
                                null, // promo_id
                                null, // promo_code
                                cleanTransactionId, // stripe_charge_id (using cleaned transaction_id)
                                saleReference, // sale_reference (SE_2, SE_3, etc.)
                                transactionNumber, // transaction_number (2, 3, etc.)
                                null, // receipt_url
                                amount, // transaction_amount
                                platformFee, // platform_fee (calculated)
                                organizerShare, // organizer_share (calculated)
                                netTransactionAmount, // net_transaction_amount (calculated)
                                stripeFee, // stripe_fee (calculated)
                                'USD', // currency
                                'completed', // status
                                0, // refund_amount
                                qr_status === false ? 'pending' : 'complete', // checkin_status based on qr_status
                                parseInt(count) || 0, // checkin_quantity
                                transactionPaymentType, // payment_method
                                createdAt
                            ];

                            const transactionResult = await pgClient.query(transactionQuery, transactionValues);
                            const transactionId = transactionResult.rows[0]?.id;
                            console.log(`✅ Added transaction record for cart: ${cartId} with type: ${transactionType}`);

                            // Insert into event_checkins and event_checkins_items only when status is success or transaction_id is empty
                            if ((status === 'success' || !transaction_id) && transactionId) {
                                try {
                                    // Insert into event.event_checkins
                                    const checkinQuery = `
                                    INSERT INTO "event"."event_checkins" (
                                        event_id, 
                                        transaction_id, 
                                        customer_id, 
                                        checked_in_by, 
                                        checkin_quantity,
                                        created_at
                                    )
                                    VALUES ($1, $2, $3, $4, $5, $6)
                                    ON CONFLICT (id) DO NOTHING
                                    RETURNING id;
                                `;

                                    const checkinValues = [
                                        eventId,
                                        transactionId, // transaction_id (using id from event_ticket_transactions)
                                        customerId,
                                        organizerUserId, // checked_in_by (using organizer's user_id)
                                        parseInt(count) || 0, // checkin_quantity
                                        createdAt
                                    ];

                                    const checkinResult = await pgClient.query(checkinQuery, checkinValues);
                                    const checkinId = checkinResult.rows[0]?.id;
                                    console.log(`✅ Added checkin record for transaction: ${cleanTransactionId}`);

                                    // Insert into event.event_checkins_items if checkin was successful
                                    if (checkinId && ticketId) {
                                        const checkinItemQuery = `
                                        INSERT INTO "event"."event_checkins_items" (
                                            ticket_id, 
                                            cart_item_id, 
                                            checkin_id, 
                                            checkin_quantity,
                                            created_at
                                        )
                                        VALUES ($1, $2, $3, $4, $5)
                                        ON CONFLICT (id) DO NOTHING;
                                    `;

                                        const checkinItemValues = [
                                            ticketId,
                                            cartItemId, // cart_item_id (using actual cart item id)
                                            checkinId,
                                            parseInt(count) || 0, // checkin_quantity
                                            createdAt
                                        ];

                                        await pgClient.query(checkinItemQuery, checkinItemValues);
                                        console.log(`✅ Added checkin item record for ticket: ${tickets.ticket_name}`);
                                    }
                                } catch (checkinError) {
                                    console.error('❌ Error inserting checkin records:', checkinError);
                                }
                            }

                            // Increment counters for next transaction
                            saleReferenceCounter++;
                            transactionNumberCounter++;
                        } else {
                            console.log(`⚠️  Ticket not found for mongo_ticket_id: ${tickets.ticket_id}`);
                        }
                    } catch (cartItemError) {
                        console.error('❌ Error inserting cart item:', cartItemError);
                    }
                }

                migratedCount++;

                if (migratedCount % 100 === 0) {
                    console.log(`✅ Migrated ${migratedCount} records...`);
                }
            }

            skip += batchSize;
        }
        console.log(`✅ Migration complete. Total payments migrated: ${migratedCount}`);
    } catch (err) {
        console.error('❌ Migration failed:', err);
    } finally {
        await mongoClient.close();
        await pgClient.end();
    }
}

payments();