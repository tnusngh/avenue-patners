const migrateUsers = async () => {
    try {
        await mongoClient.connect();
        await pgClient.connect();

        const db = mongoClient.db();
        const collection = db.collection('users');

        const cursor = collection.find({});
        let migratedCount = 0;

        for await (const doc of cursor) {
            const {
                firstName,
                lastName,
                email,
                phoneNumber,
                profile_image,
                stripe_customer_id,
                showInEvent
            } = doc;

            const query = `
        INSERT INTO "user"."users" (first_name, last_name, email, phone_number, avatar_url, stripe_customer_id, is_show_in_attendees, role, is_verified, user_mongo_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO NOTHING;
      `;

            const values = [
                firstName,
                lastName,
                email,
                phoneNumber,
                profile_image,
                stripe_customer_id,
                showInEvent === 'YES' ? true : false,
                'user',
                true,
                doc._id.toString()
            ];

            await pgClient.query(query, values);
            migratedCount++;
        }

        console.log(`✅ Migration complete. Total users migrated: ${migratedCount}`);
    } catch (err) {
        console.error('❌ Migration failed:', err);
    } finally {
        await mongoClient.close();
        await pgClient.end();
    }
};

migrateUsers();