function makeHttpRequest(url) {
    return new Promise((resolve, reject) => {
        const urlObj = new URL(url);
        const options = {
            hostname: urlObj.hostname,
            port: urlObj.port,
            path: urlObj.pathname,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': 0
            }
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                console.log(`📡 Response status: ${res.statusCode}`);
                console.log(`📡 Response headers:`, res.headers);
                console.log(`📡 Raw response data:`, data.substring(0, 500) + (data.length > 500 ? '...' : ''));

                try {
                    const jsonData = JSON.parse(data);
                    resolve(jsonData);
                } catch (error) {
                    console.error('❌ JSON parse error:', error.message);
                    console.error('❌ Raw data that failed to parse:', data);
                    reject(new Error(`Failed to parse JSON response: ${error.message}`));
                }
            });
        });

        req.on('error', (error) => {
            console.error('❌ HTTP request error:', error.message);
            reject(error);
        });

        req.end();
    });
}

async function updateOrganizerStats() {
    try {
        console.log('Starting event stats migration...');

        // Connect to PostgreSQL
        await pgClient.connect();
        console.log('✅ Connected to PostgreSQL');

        // Fetch data from API
        const apiUrl = 'http://localhost:3000/api/wallet/fetch-wallet/687aa21c795fad49d5d97d0d';
        console.log(`📡 Fetching data from: ${apiUrl}`);

        const response = await makeHttpRequest(apiUrl);
        
        console.log(`📊 Processing organizer data...`);

        try {
            // Prepare stats data
            const statsData = {
                totalSaleAmount: parseFloat((response.totalSaleAmount * 100).toFixed(2)) || 0,
                totalRefundAmount: parseFloat((response.totalRefundAmount * 100).toFixed(2)) || 0,
                totalRevenueAmount: parseFloat((response.totalRevenue * 100).toFixed(2)) || 0,
                totalPayoutPaidAmount: 0,
                totalPayoutBalanceAmount: 0,
                totalPayoutPendingAmount: 0
            };

            // Update the organizer table
            const updateQuery = `
                UPDATE organizer.organizers 
                SET stats = $1
                WHERE organizer_mongo_id = $2
            `;

            const organizerId = '687aa21c795fad49d5d97d0d'; // The organizer ID from the URL

            const result = await pgClient.query(updateQuery, [
                JSON.stringify(statsData),
                organizerId
            ]);

            if (result.rowCount > 0) {
                console.log(`✅ Updated organizer: ${organizerId}`);
                console.log(`📊 Stats updated:`, statsData);
            } else {
                console.log(`⚠️  No rows updated for organizer: ${organizerId} - organizer_mongo_id not found`);
            }

        } catch (error) {
            console.error(`❌ Error updating organizer:`, error.message);
        }

        console.log('\n📈 Migration Summary:');
        console.log(`✅ Organizer stats updated successfully`);

    } catch (error) {
        console.error('❌ Error during migration:', error);
    } finally {
        await pgClient.end();
        console.log('🔌 Disconnected from PostgreSQL');
    }
}

// Run the migration
updateOrganizerStats();


function makeHttpRequest(url) {
    return new Promise((resolve, reject) => {
        const urlObj = new URL(url);
        const options = {
            hostname: urlObj.hostname,
            port: urlObj.port,
            path: urlObj.pathname,
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                console.log(`📡 Response status: ${res.statusCode}`);
                console.log(`📡 Response headers:`, res.headers);
                console.log(`📡 Raw response data:`, data.substring(0, 500) + (data.length > 500 ? '...' : ''));

                try {
                    const jsonData = JSON.parse(data);
                    resolve(jsonData);
                } catch (error) {
                    console.error('❌ JSON parse error:', error.message);
                    console.error('❌ Raw data that failed to parse:', data);
                    reject(new Error(`Failed to parse JSON response: ${error.message}`));
                }
            });
        });

        req.on('error', (error) => {
            console.error('❌ HTTP request error:', error.message);
            reject(error);
        });

        req.end();
    });
}

async function updateEventStats() {
    try {
        console.log('Starting event stats migration...');

        // Connect to PostgreSQL
        await pgClient.connect();
        console.log('✅ Connected to PostgreSQL');

        // Fetch data from API
        const apiUrl = 'http://localhost:3001/api/opt-event/get-event-past-opt/686f3f4c24e2174683970061';
        console.log(`📡 Fetching data from: ${apiUrl}`);

        const response = await makeHttpRequest(apiUrl);
        const events = response.events || [];

        console.log(`📊 Found ${events.length} events to update`);

        // Update each event
        let updatedCount = 0;
        let errorCount = 0;

        for (const event of events) {
            try {
                // Prepare stats data
                const statsData = {
                    successRate: 0, // You might want to calculate this based on your business logic
                    totalTicketsSold: event.totalTicketsSold || 0,
                    totalRefundAmount: 0, // Not provided in API response
                    totalTicketsAmount: parseFloat((event.totalAvailableTickets)) || 0,
                    totalPlatformEarnings: parseFloat((event.totalPlatformEarnings * 100).toFixed(2)) || 0,
                    totalOrganizerEarnings: parseFloat((event.totalRevenue * 100).toFixed(2)) || 0
                };

                // Update the events table
                const updateQuery = `
                    UPDATE event.events 
                    SET stats = $1
                    WHERE event_mongo_id = $2
                `;

                const result = await pgClient.query(updateQuery, [
                    JSON.stringify(statsData),
                    event.eventId
                ]);

                if (result.rowCount > 0) {
                    console.log(`✅ Updated event: ${event.event_name} (${event.eventId})`);
                    updatedCount++;
                } else {
                    console.log(`⚠️  No rows updated for event: ${event.event_name} (${event.eventId}) - event_mongo_id not found`);
                }

            } catch (error) {
                console.error(`❌ Error updating event ${event.event_name} (${event.eventId}):`, error.message);
                errorCount++;
            }
        }

        console.log('\n📈 Migration Summary:');
        console.log(`✅ Successfully updated: ${updatedCount} events`);
        console.log(`❌ Errors: ${errorCount} events`);
        console.log(`📊 Total processed: ${events.length} events`);

    } catch (error) {
        console.error('❌ Error during migration:', error);
    } finally {
        await pgClient.end();
        console.log('🔌 Disconnected from PostgreSQL');
    }
}

// Run the migration
updateEventStats();