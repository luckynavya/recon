// Quick refresh - fetch news for just a few categories to test
const mongoose = require('mongoose');
const newsService = require('../services/newsService');
require('dotenv').config();

const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://135.181.103.182:1200/recon_db';

const quickRefresh = async () => {
    try {
        await mongoose.connect(MONGODB_URL, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            serverSelectionTimeoutMS: 5000,
            family: 4
        });
        console.log('✅ Connected to MongoDB\n');
        
        // Refresh just 3 popular categories
        const categories = ['technology', 'business-and-economy', 'sports'];
        
        console.log('🔄 Quick refresh for 3 categories...\n');
        const result = await newsService.fetchAllNews(categories);
        
        console.log('\n📊 Results:');
        console.log(`  ✅ Total fetched: ${result.totalFetched}`);
        console.log(`  ✅ Total saved: ${result.totalSaved}`);
        console.log(`  📰 Sources:`, result.sources);
        
        if (result.errors.length > 0) {
            console.log(`  ⚠️ Errors: ${result.errors.length}`);
        }
        
        console.log('\n✨ Quick refresh completed!');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
};

quickRefresh();
