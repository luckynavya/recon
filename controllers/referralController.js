const User = require('../models/User');
const Product = require('../models/Product');
const Redemption = require('../models/Redemption');

// Get user referral statistics
const getUserReferralStats = async (req, res) => {
    try {
        const userId = req.user.id;
        console.log(`🔍 [REFERRAL DEBUG] Getting referral stats for user: ${userId}`);
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        console.log(`📊 [REFERRAL DEBUG] User data:`, {
            name: user.name,
            mobile: user.mobile,
            coins: user.coins,
            totalReferrals: user.totalReferrals,
            successfulReferrals: user.successfulReferrals
        });

        // Get referred users
        const referredUsers = await User.find({ referredBy: userId });
        console.log(`👥 [REFERRAL DEBUG] Found ${referredUsers.length} referred users:`, 
            referredUsers.map(u => ({ name: u.name, mobile: u.mobile, createdAt: u.createdAt }))
        );

        res.json({
            success: true,
            data: {
                referralCode: user.referralCode,
                coins: user.coins,
                totalReferrals: user.totalReferrals,
                successfulReferrals: user.successfulReferrals,
                referredUsers: referredUsers.map(u => ({
                    _id: u._id,
                    name: u.name,
                    mobile: u.mobile,
                    createdAt: u.createdAt
                }))
            }
        });
    } catch (error) {
        console.error('❌ [REFERRAL ERROR] Error getting referral stats:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// Redeem product with referrals
const redeemProduct = async (req, res) => {
    try {
        const userId = req.user.id;
        const { productId, productName, referralsRequired } = req.body;

        console.log(`🎁 [REDEMPTION DEBUG] User ${userId} trying to redeem product ${productId}`);
        console.log(`📦 [REDEMPTION DEBUG] Product name: ${productName}, Referrals required: ${referralsRequired}`);

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Find product by name (since frontend sends product names)
        let product = await Product.findOne({ name: productId });
        
        if (!product) {
            console.log(`❌ [REDEMPTION DEBUG] Product not found: ${productId}`);
            console.log(`🔍 [REDEMPTION DEBUG] Available products:`);
            const allProducts = await Product.find();
            allProducts.forEach(p => console.log(`  - ${p.name} (${p.referralsRequired} referrals)`));
            
            // Try to create the product if it doesn't exist
            console.log(`🔧 [REDEMPTION DEBUG] Creating product: ${productId}`);
            product = await Product.create({
                name: productId,
                referralsRequired: referralsRequired || 2,
                coinsRequired: 40, // Correct coins required
                description: `Redeem ${productId} with referrals`,
                imageUrl: `assets/images/${productId.replace(/\s+/g, '%20')}.png`, // Default image path
                category: 'Electronics',
                subCategory: 'Gadgets',
                isActive: true
            });
            console.log(`✅ [REDEMPTION DEBUG] Created product: ${product.name} (${product.referralsRequired} referrals)`);
        } else {
            // Update existing product with correct referral requirements if needed
            if (product.referralsRequired !== referralsRequired) {
                console.log(`🔧 [REDEMPTION DEBUG] Updating product ${productId} referrals from ${product.referralsRequired} to ${referralsRequired}`);
                product.referralsRequired = referralsRequired;
                await product.save();
                console.log(`✅ [REDEMPTION DEBUG] Updated product: ${product.name} (${product.referralsRequired} referrals)`);
            }
        }

        console.log(`📦 [REDEMPTION DEBUG] Product: ${product.name}, Required referrals: ${product.referralsRequired}`);
        console.log(`👤 [REDEMPTION DEBUG] User stats: ${user.successfulReferrals} referrals, ${user.coins} coins`);

        // Check if user has enough referrals
        if (user.successfulReferrals < product.referralsRequired) {
            return res.status(400).json({
                success: false,
                message: `Insufficient referrals. You need ${product.referralsRequired} referrals but have ${user.successfulReferrals}`,
                data: {
                    required: product.referralsRequired,
                    current: user.successfulReferrals,
                    needed: product.referralsRequired - user.successfulReferrals
                }
            });
        }

        // Check if user has enough coins (1 referral = 20 coins)
        const requiredCoins = product.referralsRequired * 20;
        if (user.coins < requiredCoins) {
            return res.status(400).json({
                success: false,
                message: `Insufficient coins. You need ${requiredCoins} coins but have ${user.coins}`,
                data: {
                    required: requiredCoins,
                    current: user.coins,
                    needed: requiredCoins - user.coins
                }
            });
        }

        // Deduct referrals from user (prevent negative values)
        const referralsToDeduct = product.referralsRequired;
        const newSuccessfulReferrals = Math.max(0, user.successfulReferrals - referralsToDeduct);
        
        // Deduct coins (1 referral = 20 coins)
        const coinsToDeduct = referralsToDeduct * 20;
        const newCoins = Math.max(0, user.coins - coinsToDeduct);
        
        console.log(`💰 [REDEMPTION DEBUG] Deducting referrals and coins:`);
        console.log(`   Before: ${user.successfulReferrals} referrals, ${user.coins} coins`);
        console.log(`   Deducting: ${referralsToDeduct} referrals, ${coinsToDeduct} coins`);
        console.log(`   After: ${newSuccessfulReferrals} referrals, ${newCoins} coins`);

        // Update user's referral count and coins
        user.successfulReferrals = newSuccessfulReferrals;
        user.coins = newCoins;
        await user.save();

        // Create redemption record
        const redemption = new Redemption({
            userId: userId,
            productId: product._id, // Use the actual product ObjectId
            coinsUsed: coinsToDeduct, // Track coins deducted
            referralsUsed: product.referralsRequired,
            status: 'address_pending' // Wait for user to provide shipping address
        });

        await redemption.save();

        console.log(`✅ [REDEMPTION DEBUG] Product redeemed successfully: ${product.name}`);
        console.log(`📊 [REDEMPTION DEBUG] User ${user.name} now has ${user.successfulReferrals} referrals and ${user.coins} coins remaining`);

        res.json({
            success: true,
            message: `Successfully redeemed ${product.name} with ${product.referralsRequired} referrals (${coinsToDeduct} coins deducted)!`,
            data: {
                redemptionId: redemption._id,
                productName: product.name,
                referralsUsed: product.referralsRequired,
                coinsDeducted: coinsToDeduct,
                remainingReferrals: user.successfulReferrals,
                remainingCoins: user.coins
            }
        });

    } catch (error) {
        console.error('❌ [REDEMPTION ERROR] Error redeeming product:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// Fix existing referrals (for users who had referrals before the system was updated)
const fixExistingReferrals = async (req, res) => {
    try {
        const userId = req.user.id;
        console.log(`🔧 [FIX REFERRALS DEBUG] Fixing existing referrals for user: ${userId}`);
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const referredUsers = await User.find({ referredBy: userId });
        console.log(`🔧 [FIX REFERRALS DEBUG] Found ${referredUsers.length} referred users`);

        if (referredUsers.length === 0) {
            return res.json({
            success: true,
                message: 'No referred users found',
                data: {
                    coins: user.coins,
                    totalReferrals: user.totalReferrals,
                    successfulReferrals: user.successfulReferrals,
                    referredUsersCount: 0
                }
            });
        }

        const coinsToAdd = referredUsers.length * 20;
        const newTotalReferrals = referredUsers.length;
        const newSuccessfulReferrals = referredUsers.length;

        console.log(`🔧 [FIX REFERRALS DEBUG] Before fix - Coins: ${user.coins}, Total: ${user.totalReferrals}, Successful: ${user.successfulReferrals}`);
        console.log(`🔧 [FIX REFERRALS DEBUG] Will add ${coinsToAdd} coins for ${referredUsers.length} referrals`);

        user.coins += coinsToAdd;
        user.totalReferrals = newTotalReferrals;
        user.successfulReferrals = newSuccessfulReferrals;
        await user.save();

        console.log(`🔧 [FIX REFERRALS DEBUG] After fix - Coins: ${user.coins}, Total: ${user.totalReferrals}, Successful: ${user.successfulReferrals}`);

        res.json({
            success: true,
            message: `Fixed existing referrals - added ${coinsToAdd} coins for ${referredUsers.length} referrals`,
            data: {
                coins: user.coins,
                totalReferrals: user.totalReferrals,
                successfulReferrals: user.successfulReferrals,
                coinsAdded: coinsToAdd,
                referralsFixed: referredUsers.length,
                referredUsers: referredUsers.map(u => ({
                    name: u.name,
                    mobile: u.mobile,
                    createdAt: u.createdAt
                }))
            }
        });

    } catch (error) {
        console.error('❌ [FIX REFERRALS ERROR] Error fixing existing referrals:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// Fix specific referral relationship (for Navya Reddy and Dileep Kumar)
const fixSpecificReferral = async (req, res) => {
    try {
        console.log('🔧 [FIX SPECIFIC REFERRAL] Starting to fix Navya-Dileep referral relationship...');
        
        // Find Navya Reddy (the referring user)
        const navyaReddy = await User.findOne({ mobile: '9441300304' });
        if (!navyaReddy) {
            return res.status(404).json({ success: false, message: 'Navya Reddy not found' });
        }
        console.log(`✅ [FIX SPECIFIC REFERRAL] Found Navya Reddy: ${navyaReddy.name} (${navyaReddy._id})`);
        console.log(`📊 [FIX SPECIFIC REFERRAL] Current stats - Coins: ${navyaReddy.coins}, Total: ${navyaReddy.totalReferrals}, Successful: ${navyaReddy.successfulReferrals}`);

        // Find Dileep Kumar (the referred user)
        const dileepKumar = await User.findOne({ mobile: '9502226220' });
        if (!dileepKumar) {
            return res.status(404).json({ success: false, message: 'Dileep Kumar not found' });
        }
        console.log(`✅ [FIX SPECIFIC REFERRAL] Found Dileep Kumar: ${dileepKumar.name} (${dileepKumar._id})`);

        // Set Dileep's referredBy to Navya's ID
        dileepKumar.referredBy = navyaReddy._id;
        await dileepKumar.save();
        console.log(`✅ [FIX SPECIFIC REFERRAL] Set Dileep's referredBy to Navya's ID: ${navyaReddy._id}`);

        // Award coins and referrals to Navya
        navyaReddy.coins += 20; // 20 coins per referral
        navyaReddy.totalReferrals += 1;
        navyaReddy.successfulReferrals += 1;
        await navyaReddy.save();

        console.log(`🎉 [FIX SPECIFIC REFERRAL] Updated Navya Reddy's stats:`);
        console.log(`📊 [FIX SPECIFIC REFERRAL] After fix - Coins: ${navyaReddy.coins}, Total: ${navyaReddy.totalReferrals}, Successful: ${navyaReddy.successfulReferrals}`);

        // Check all users referred by Navya
        const referredUsers = await User.find({ referredBy: navyaReddy._id });
        console.log(`👥 [FIX SPECIFIC REFERRAL] Users referred by Navya: ${referredUsers.length}`);

        res.json({
            success: true,
            message: 'Successfully fixed Navya-Dileep referral relationship',
            data: {
                navyaReddy: {
                    name: navyaReddy.name,
                    mobile: navyaReddy.mobile,
                    coins: navyaReddy.coins,
                    totalReferrals: navyaReddy.totalReferrals,
                    successfulReferrals: navyaReddy.successfulReferrals
                },
                dileepKumar: {
                    name: dileepKumar.name,
                    mobile: dileepKumar.mobile,
                    referredBy: dileepKumar.referredBy
                },
                referredUsersCount: referredUsers.length
            }
        });

    } catch (error) {
        console.error('❌ [FIX SPECIFIC REFERRAL ERROR] Error fixing referral:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// Get user orders
const getUserOrders = async (req, res) => {
    try {
        const userId = req.user.id;
        console.log(`📦 [ORDERS DEBUG] Getting orders for user: ${userId}`);
        
        const redemptions = await Redemption.find({ userId })
            .populate('productId', 'name imageUrl')
            .sort({ createdAt: -1 });

        console.log(`📦 [ORDERS DEBUG] Found ${redemptions.length} orders`);

        const orders = redemptions.map(redemption => ({
            id: redemption._id,
            productName: redemption.productId?.name || 'Unknown Product',
            referralsUsed: redemption.referralsUsed,
            coinsUsed: redemption.coinsUsed,
            status: redemption.status,
            hasAddress: !!(redemption.shippingAddress?.addressLine1),
            shippingAddress: redemption.shippingAddress,
            date: redemption.createdAt,
            redeemedAt: redemption.redeemedAt,
            productImage: redemption.productId?.imageUrl || ''
        }));

        res.json({
            success: true,
            data: orders
        });
    } catch (error) {
        console.error('❌ [ORDERS ERROR] Error getting user orders:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// Update shipping address for a redemption
const updateShippingAddress = async (req, res) => {
    try {
        const userId = req.user.id;
        const { redemptionId } = req.params;
        const { name, phone, addressLine1, addressLine2, city, state, pincode, landmark } = req.body;

        console.log(`📦 [SHIPPING ADDRESS] Updating address for redemption: ${redemptionId}`);

        // Find redemption and verify it belongs to the user
        const redemption = await Redemption.findOne({ _id: redemptionId, userId });
        
        if (!redemption) {
            return res.status(404).json({
                success: false,
                message: 'Redemption not found'
            });
        }

        // Update shipping address
        redemption.shippingAddress = {
            name: name || '',
            phone: phone || '',
            addressLine1: addressLine1 || '',
            addressLine2: addressLine2 || '',
            city: city || '',
            state: state || '',
            pincode: pincode || '',
            landmark: landmark || ''
        };

        // Update status to processing if address is provided
        if (addressLine1 && city && state && pincode) {
            redemption.status = 'processing';
        }

        await redemption.save();

        console.log(`✅ [SHIPPING ADDRESS] Address updated for redemption: ${redemptionId}`);

        res.json({
            success: true,
            message: 'Shipping address updated successfully',
            data: {
                redemptionId: redemption._id,
                shippingAddress: redemption.shippingAddress,
                status: redemption.status
            }
        });

    } catch (error) {
        console.error('❌ [SHIPPING ADDRESS ERROR]:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

// Get redemption details
const getRedemptionDetails = async (req, res) => {
    try {
        const userId = req.user.id;
        const { redemptionId } = req.params;

        console.log(`📦 [REDEMPTION DETAILS] Getting details for redemption: ${redemptionId}`);

        const redemption = await Redemption.findOne({ _id: redemptionId, userId })
            .populate('productId', 'name imageUrl');

        if (!redemption) {
            return res.status(404).json({
                success: false,
                message: 'Redemption not found'
            });
        }

        res.json({
            success: true,
            data: {
                redemptionId: redemption._id,
                product: {
                    name: redemption.productId?.name,
                    imageUrl: redemption.productId?.imageUrl
                },
                coinsUsed: redemption.coinsUsed,
                referralsUsed: redemption.referralsUsed,
                status: redemption.status,
                shippingAddress: redemption.shippingAddress,
                redeemedAt: redemption.redeemedAt,
                createdAt: redemption.createdAt
            }
        });

    } catch (error) {
        console.error('❌ [REDEMPTION DETAILS ERROR]:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

module.exports = {
    getUserReferralStats,
    redeemProduct,
    fixExistingReferrals,
    fixSpecificReferral,
    getUserOrders,
    updateShippingAddress,
    getRedemptionDetails
};
