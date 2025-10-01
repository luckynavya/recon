const cron = require('node-cron');
const newsService = require('../services/newsService');
const mongoose = require('mongoose');
require('dotenv').config();

const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://135.181.103.182:1200/recon_db';

// Connect to MongoDB
const connectDB = async () => {
    try {
        await mongoose.connect(MONGODB_URL, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            serverSelectionTimeoutMS: 5000,
            family: 4
        });
        console.log('✅ MongoDB connected for daily news refresh');
    } catch (error) {
        console.error('❌ MongoDB connection error:', error);
        process.exit(1);
    }
};

// Daily news refresh task
const dailyNewsRefresh = async () => {
    try {
        console.log('🔄 Starting daily news refresh...');
        console.log(`📅 Time: ${new Date().toISOString()}`);
        
        // Fetch fresh news from all sources
        const result = await newsService.fetchAllNews();
        
        console.log('📊 Daily news refresh results:');
        console.log(`  - Total fetched: ${result.totalFetched}`);
        console.log(`  - Total saved: ${result.totalSaved}`);
        console.log(`  - Sources: ${JSON.stringify(result.sources)}`);
        console.log(`  - Errors: ${result.errors.length}`);
        
        // Clean up old news (older than 7 days)
        const deletedCount = await newsService.cleanupOldNews(7);
        console.log(`🗑️ Cleaned up ${deletedCount} old articles`);
        
        console.log('✅ Daily news refresh completed successfully');
    } catch (error) {
        console.error('❌ Daily news refresh error:', error);
    }
};

// Schedule tasks
const setupScheduledTasks = () => {
    // Run daily at 6:00 AM
    cron.schedule('0 6 * * *', async () => {
        console.log('⏰ Running scheduled daily news refresh at 6:00 AM');
        await dailyNewsRefresh();
    });
    
    // Run daily at 12:00 PM (noon)
    cron.schedule('0 12 * * *', async () => {
        console.log('⏰ Running scheduled daily news refresh at 12:00 PM');
        await dailyNewsRefresh();
    });
    
    // Run daily at 6:00 PM
    cron.schedule('0 18 * * *', async () => {
        console.log('⏰ Running scheduled daily news refresh at 6:00 PM');
        await dailyNewsRefresh();
    });
    
    console.log('✅ Daily news refresh tasks scheduled:');
    console.log('   - 6:00 AM daily');
    console.log('   - 12:00 PM daily');
    console.log('   - 6:00 PM daily');
};

// Main execution
const main = async () => {
    await connectDB();
    
    // Run once immediately on startup
    console.log('🚀 Running initial news refresh...');
    await dailyNewsRefresh();
    
    // Setup scheduled tasks
    setupScheduledTasks();
    
    console.log('📡 News refresh service is running...');
};

// Handle process termination
process.on('SIGINT', async () => {
    console.log('\n⚠️ Shutting down news refresh service...');
    await mongoose.connection.close();
    console.log('✅ Database connection closed');
    process.exit(0);
});

// Start the service
main().catch(error => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
});
