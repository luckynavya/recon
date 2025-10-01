const mongoose = require('mongoose');
const Post = require('../models/Post');
require('dotenv').config();

const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://135.181.103.182:1200/recon_db';

const checkPosts = async () => {
    try {
        await mongoose.connect(MONGODB_URL, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            serverSelectionTimeoutMS: 5000,
            family: 4
        });
        console.log('✅ Connected to MongoDB\n');
        
        const totalPosts = await Post.countDocuments({});
        console.log('📊 Total posts in database:', totalPosts);
        
        const lastWeek = new Date();
        lastWeek.setDate(lastWeek.getDate() - 7);
        const recentPosts = await Post.countDocuments({ 
            createdAt: { $gte: lastWeek } 
        });
        console.log('📅 Posts from last 7 days:', recentPosts);
        
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayPosts = await Post.countDocuments({ 
            createdAt: { $gte: today } 
        });
        console.log('📰 Posts from today:', todayPosts);
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
};

checkPosts();
