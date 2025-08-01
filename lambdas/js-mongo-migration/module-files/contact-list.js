const migrateContactList = async () => {
    try {
        await mongoClient.connect();
        await pgClient.connect();

        const db = mongoClient.db();
        const collection = db.collection('contactlists');

        const cursor = collection.find({});
        let migratedCount = 0;

        for await (const doc of cursor) {
            console.log('Processing contact list document:', JSON.stringify(doc, null, 2));

            const {
                _id,
                name,
                description,
                organizer_id,
                contacts
            } = doc;

            // Check if required fields exist
            if (!organizer_id) {
                console.log(`⚠️  Skipping document: organizer_id is null or undefined`);
                continue;
            }

            // Get the organizer_id from organizers table using organizer_mongo_id
            const organizerQuery = `
                SELECT id FROM "organizer"."organizers"
                WHERE organizer_mongo_id = $1
            `;
            const organizerResult = await pgClient.query(organizerQuery, [organizer_id.toString()]);

            if (organizerResult.rows.length === 0) {
                console.log(`⚠️  Organizer not found for mongo_id: ${organizer_id}`);
                continue;
            }

            const pgOrganizerId = organizerResult.rows[0].id;

            // Insert into marketing.contact_lists
            const contactListQuery = `
                INSERT INTO "marketing"."contact_lists" (
                    title, 
                    description, 
                    organizer_id, 
                    stats
                )
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (id) DO NOTHING
                RETURNING id;
            `;

            // Calculate stats
            const totalContacts = contacts && Array.isArray(contacts) ? contacts.length : 0;
            const stats = {
                totalContacts: totalContacts,
                totalSubscribed: 0
            };

            const contactListValues = [
                name || null,
                description || null,
                pgOrganizerId,
                JSON.stringify(stats) // stats as JSON object
            ];

            const contactListResult = await pgClient.query(contactListQuery, contactListValues);
            const contactListId = contactListResult.rows[0]?.id;

            if (contactListId) {
                console.log(`✅ Added contact list: ${name} with ID: ${contactListId}`);

                // Insert contacts into marketing.contact_lists_contacts
                if (contacts && Array.isArray(contacts) && contacts.length > 0) {
                    for (const contact of contacts) {
                        const {
                            firstName,
                            lastName,
                            email,
                            phoneNumber,
                            _id: contactMongoId,
                            createdAt: contactCreatedAt,
                            updatedAt: contactUpdatedAt
                        } = contact;

                        const contactQuery = `
                            INSERT INTO "marketing"."contact_lists_contacts" (
                                contact_list_id,
                                user_id,
                                organizer_customer_id,
                                first_name, 
                                last_name, 
                                email, 
                                phone
                            )
                            VALUES ($1, $2, $3, $4, $5, $6, $7)
                            ON CONFLICT (id) DO NOTHING;
                        `;

                        const contactValues = [
                            contactListId,
                            null,
                            null,
                            firstName || '',
                            lastName || '',
                            email || '',
                            phoneNumber || ''
                        ];

                        await pgClient.query(contactQuery, contactValues);
                        console.log(`✅ Added contact: ${firstName} ${lastName} (${email}) to contact list`);
                    }
                } else {
                    console.log(`ℹ️  No contacts found for contact list: ${name}`);
                }
            } else {
                console.log(`⚠️  Failed to insert contact list: ${name}`);
            }

            migratedCount++;

            if (migratedCount % 10 === 0) {
                console.log(`✅ Migrated ${migratedCount} contact lists...`);
            }
        }
        console.log(`✅ Migration complete. Total contact lists migrated: ${migratedCount}`);
    } catch (error) {
        console.error('❌ Migration failed:', error);
    } finally {
        await mongoClient.close();
        await pgClient.end();
    }
}

migrateContactList()