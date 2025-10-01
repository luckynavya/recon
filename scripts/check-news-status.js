const mongoose = require('mongoose');
const News = require('../models/News');
require('dotenv').config();

const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://135.181.103.182:1200/recon_db';

const checkNewsStatus = async () => {
    try {
        await mongoose.connect(MONGODB_URL, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            serverSelectionTimeoutMS: 5000,
            family: 4
        });
        console.log('✅ Connected to MongoDB\n');
        
        // Get total count
        const totalCount = await News.countDocuments({});
        console.log('📊 Total articles in database:', totalCount);
        
        // Get today's count
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayCount = await News.countDocuments({ 
            publishedAt: { $gte: today } 
        });
        console.log('📰 Today\'s articles:', todayCount);
        
        // Get last 2 days count
        const twoDaysAgo = new Date();
        twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
        const recentCount = await News.countDocuments({ 
            publishedAt: { $gte: twoDaysAgo } 
        });
        console.log('📅 Last 2 days articles:', recentCount);
        
        // Get latest 10 articles
        const latest = await News.find({})
            .sort({ publishedAt: -1 })
            .limit(10)
            .select('title publishedAt source category');
        
        console.log('\n📰 Latest 10 articles:');
        latest.forEach((article, index) => {
            const date = article.publishedAt.toISOString().split('T')[0];
            const time = article.publishedAt.toISOString().split('T')[1].substring(0, 5);
            console.log(`  ${index + 1}. [${date} ${time}] ${article.source} - ${article.category}`);
            console.log(`     ${article.title.substring(0, 70)}...`);
        });
        
        // Check sources distribution
        const sources = await News.aggregate([
            { $group: { _id: '$source', count: { $sum: 1 } } },
            { $sort: { count: -1 } }
        ]);
        
        console.log('\n📡 Articles by source:');
        sources.forEach(s => {
            console.log(`  ${s._id}: ${s.count} articles`);
        });
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
};

checkNewsStatus();
