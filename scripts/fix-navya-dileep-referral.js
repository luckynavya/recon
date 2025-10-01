const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

async function fixNavyaDileepReferral() {
    try {
        await mongoose.connect(process.env.MONGO_URI, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        console.log('MongoDB Connected...');

        // Find Navya Reddy (the referring user)
        const navyaReddy = await User.findOne({ mobile: '9441300304' });
        if (!navyaReddy) {
            console.log('❌ Navya Reddy not found');
            return;
        }
        console.log(`✅ Found Navya Reddy: ${navyaReddy.name} (${navyaReddy._id})`);
        console.log(`📊 Current stats - Coins: ${navyaReddy.coins}, Total: ${navyaReddy.totalReferrals}, Successful: ${navyaReddy.successfulReferrals}`);

        // Find Dileep Kumar (the referred user)
        const dileepKumar = await User.findOne({ mobile: '9502226220' });
        if (!dileepKumar) {
            console.log('❌ Dileep Kumar not found');
            return;
        }
        console.log(`✅ Found Dileep Kumar: ${dileepKumar.name} (${dileepKumar._id})`);

        // Set Dileep's referredBy to Navya's ID
        dileepKumar.referredBy = navyaReddy._id;
        await dileepKumar.save();
        console.log(`✅ Set Dileep's referredBy to Navya's ID: ${navyaReddy._id}`);

        // Award coins and referrals to Navya
        navyaReddy.coins += 20; // 20 coins per referral
        navyaReddy.totalReferrals += 1;
        navyaReddy.successfulReferrals += 1;
        await navyaReddy.save();

        console.log(`🎉 Updated Navya Reddy's stats:`);
        console.log(`📊 After fix - Coins: ${navyaReddy.coins}, Total: ${navyaReddy.totalReferrals}, Successful: ${navyaReddy.successfulReferrals}`);

        // Verify the relationship
        const updatedDileep = await User.findById(dileepKumar._id);
        console.log(`✅ Dileep's referredBy: ${updatedDileep.referredBy}`);

        // Check all users referred by Navya
        const referredUsers = await User.find({ referredBy: navyaReddy._id });
        console.log(`👥 Users referred by Navya: ${referredUsers.length}`);
        referredUsers.forEach(user => {
            console.log(`  - ${user.name} (${user.mobile}) - ${user.createdAt}`);
        });

    } catch (err) {
        console.error('Error fixing referral:', err);
    } finally {
        await mongoose.disconnect();
        console.log('MongoDB Disconnected.');
    }
}

fixNavyaDileepReferral();
