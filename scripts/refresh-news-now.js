// Quick script to manually refresh news
const mongoose = require('mongoose');
const newsService = require('../services/newsService');
require('dotenv').config();

const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://135.181.103.182:1200/recon_db';

const refreshNews = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(MONGODB_URL, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            serverSelectionTimeoutMS: 5000,
            family: 4
        });
        console.log('✅ Connected to MongoDB');
        
        console.log('🔄 Fetching fresh news from APIs...');
        const result = await newsService.fetchAllNews();
        
        console.log('\n📊 Results:');
        console.log(`  ✅ Total fetched: ${result.totalFetched}`);
        console.log(`  ✅ Total saved: ${result.totalSaved}`);
        console.log(`  📰 Sources:`, result.sources);
        
        if (result.errors.length > 0) {
            console.log(`  ⚠️ Errors: ${result.errors.length}`);
        }
        
        // Clean up old news
        console.log('\n🗑️ Cleaning up old articles...');
        const deleted = await newsService.cleanupOldNews(7);
        console.log(`  ✅ Deleted ${deleted} old articles`);
        
        console.log('\n✨ News refresh completed!');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
};

refreshNews();
