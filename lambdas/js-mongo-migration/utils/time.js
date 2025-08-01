// Function to convert timezone name to offset
const getTimezoneOffset = (timezoneName) => {
    try {
        // For UTC, return +00:00
        if (timezoneName === 'UTC') {
            return '+00:00';
        }

        // For America/New_York, return -05:00 (EST) or -04:00 (EDT)
        if (timezoneName === 'America/New_York') {
            // Check if it's daylight saving time
            const now = new Date();
            const jan = new Date(now.getFullYear(), 0, 1);
            const jul = new Date(now.getFullYear(), 6, 1);
            const isDST = now.getTimezoneOffset() < Math.max(jan.getTimezoneOffset(), jul.getTimezoneOffset());
            return isDST ? '-04:00' : '-05:00';
        }

        // For other timezones, use a simpler approach
        const date = new Date();
        const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
        const targetTime = new Date(utc + (0 * 60000));

        // Create a date in the target timezone
        const targetDate = new Date(targetTime.toLocaleString("en-US", { timeZone: timezoneName }));
        const offset = (targetDate.getTime() - utc) / (1000 * 60 * 60);

        const sign = offset >= 0 ? '+' : '-';
        const hours = Math.abs(Math.floor(offset));
        const minutes = Math.abs(Math.floor((offset % 1) * 60));

        // Ensure minutes don't exceed 59
        if (minutes >= 60) {
            const adjustedHours = hours + Math.floor(minutes / 60);
            const adjustedMinutes = minutes % 60;
            return `${sign}${String(adjustedHours).padStart(2, '0')}:${String(adjustedMinutes).padStart(2, '0')}`;
        }

        return `${sign}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    } catch (error) {
        console.error('Error getting timezone offset:', error);
        return '+00:00'; // Default to UTC if error
    }
};

// Function to convert 12-hour time format to 24-hour format
const convertTimeTo24Hour = (timeString) => {
    try {
        // Handle null or undefined
        if (!timeString) return null;

        // Parse the time string (e.g., "04:00 PM" or "12:00 AM")
        const timeMatch = timeString.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
        if (!timeMatch) {
            // If it's already in 24-hour format, return as is
            return timeString;
        }

        let hours = parseInt(timeMatch[1]);
        const minutes = parseInt(timeMatch[2]);
        const period = timeMatch[3].toUpperCase();

        // Convert 12-hour format to 24-hour format
        if (period === 'PM' && hours !== 12) {
            hours += 12;
        } else if (period === 'AM' && hours === 12) {
            hours = 0;
        }

        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    } catch (error) {
        console.error('Error converting time format:', error);
        return timeString; // Return original if conversion fails
    }
};

// Function to convert MongoDB date and time to PostgreSQL timestamp
const convertToTimestamp = (dateString, timeString, timezone) => {
    try {
        let date;
        
        // Handle null, undefined, or empty dateString
        if (!dateString || dateString.toString().trim() === '') {
            console.warn('Empty or null dateString provided');
            return null;
        }

        // Try multiple date parsing strategies
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dateString)) {
            // ISO with time (e.g.,2025-02-01T22:00)
            date = new Date(dateString);
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
            // ISO date only (e.g., '2025-01-28')
            date = new Date(dateString);
        } else if (dateString instanceof Date) {
            // Already a Date object
            date = new Date(dateString);
        } else if (typeof dateString === 'string') {
            // Try to parse various string formats
            const dateMatch = dateString.match(/(\w{3}\s+\w{3}\s+\d{1,2}\s+\d{4})/);
            if (dateMatch) {
                date = new Date(dateMatch[1]);
            } else {
                // Try direct Date constructor
                date = new Date(dateString);
            }
        } else {
            console.warn(`Unsupported date format: ${dateString}`);
            return null;
        }

        // Validate the parsed date
        if (isNaN(date.getTime())) {
            console.warn(`Invalid date after parsing: ${dateString}`);
            return null;
        }

        // Handle time string - be more flexible
        let timeToUse = timeString;
        if (!timeToUse || timeToUse.toString().trim() === '') {
            timeToUse = '00:00'; // Default to midnight
        }

        // Parse time with multiple strategies
        let hours = 0, minutes = 0;
        
        // Try 12-hour format first (e.g., "12:00 PM", "4:00")
        let timeMatch = timeToUse.toString().match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
        if (timeMatch) {
            hours = parseInt(timeMatch[1]);
            minutes = parseInt(timeMatch[2]);
            const period = timeMatch[3].toUpperCase();
            
            // Convert 12-hour format to 24-hour format
            if (period === 'PM' && hours !== 12) {
                hours += 12;
            } else if (period === 'AM' && hours === 12) {
                hours = 0;
            }
        } else {
            // Try 24-hour format (e.g., "22:00")
            timeMatch = timeToUse.toString().match(/(\d{1,2}):(\d{2})/);
            if (timeMatch) {
                hours = parseInt(timeMatch[1]);
                minutes = parseInt(timeMatch[2]);
            } else {
                // If no time format matches, use default
                console.warn(`Could not parse time format: ${timeToUse}, using 00:00`);
                hours = 0;
                minutes = 0;
            }
        }

        // Validate hours and minutes
        if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
            console.warn(`Invalid time values: ${hours}:${minutes}, using 00:00`);
            hours = 0;
            minutes = 0;
        }

        // Set the time on the date object
        date.setHours(hours, minutes, 0, 0);

        // Format as PostgreSQL timestamp with timezone
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hour = String(date.getHours()).padStart(2, '0');
        const minute = String(date.getMinutes()).padStart(2, '0');
        const second = String(date.getSeconds()).padStart(2, '0');

        // Convert timezone name to offset format
        const timezoneOffset = getTimezoneOffset(timezone);

        return `${year}-${month}-${day} ${hour}:${minute}:${second}${timezoneOffset}`;
    } catch (error) {
        console.error('Error converting date/time:', error);
        return null;
    }
};

// Function to convert MongoDB date to PostgreSQL timestamp format
const convertMongoDateToPostgres = (mongoDate, fallbackDate = null) => {
    try {
        let date;
        
        // Handle null, undefined, or empty mongoDate
        if (!mongoDate || mongoDate.toString().trim() === '') {
            if (fallbackDate) {
                console.log('⚠️  Using fallback date for null/undefined mongoDate');
                date = new Date(fallbackDate);
            } else {
                console.log('⚠️  No mongoDate and no fallback provided, using current date');
                date = new Date();
            }
        } else {
            // Parse MongoDB date (e.g., "2025-07-30T18:16:45.797Z")
            date = new Date(mongoDate);
        }

        // Validate the parsed date
        if (isNaN(date.getTime())) {
            console.warn(`Invalid date after parsing: ${mongoDate}, using current date`);
            date = new Date();
        }

        // Format as PostgreSQL timestamp with timezone
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hour = String(date.getHours()).padStart(2, '0');
        const minute = String(date.getMinutes()).padStart(2, '0');
        const second = String(date.getSeconds()).padStart(2, '0');
        const millisecond = String(date.getMilliseconds()).padStart(6, '0');

        // Get timezone offset in the format +00:00
        const timezoneOffset = date.getTimezoneOffset();
        const offsetHours = Math.abs(Math.floor(timezoneOffset / 60));
        const offsetMinutes = Math.abs(timezoneOffset % 60);
        const sign = timezoneOffset <= 0 ? '+' : '-';
        const offsetString = `${sign}${String(offsetHours).padStart(2, '0')}:${String(offsetMinutes).padStart(2, '0')}`;

        return `${year}-${month}-${day} ${hour}:${minute}:${second}.${millisecond}${offsetString}`;
    } catch (error) {
        console.error('Error converting MongoDB date to PostgreSQL format:', error);
        // Return current date as fallback
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(now.getMilliseconds()).padStart(6, '0')}+00:00`;
    }
};

// Export the functions
module.exports = {
    getTimezoneOffset,
    convertTimeTo24Hour,
    convertToTimestamp,
    convertMongoDateToPostgres
};