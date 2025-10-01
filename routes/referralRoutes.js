const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { getUserReferralStats, redeemProduct, fixExistingReferrals, fixSpecificReferral, getUserOrders, updateShippingAddress, getRedemptionDetails } = require('../controllers/referralController');

// Get user referral statistics
router.get('/stats', authenticateToken, getUserReferralStats);

// Redeem product with referrals
router.post('/redeem', authenticateToken, redeemProduct);

// Get user orders
router.get('/orders', authenticateToken, getUserOrders);

// Get redemption details
router.get('/redemption/:redemptionId', authenticateToken, getRedemptionDetails);

// Update shipping address for redemption
router.put('/redemption/:redemptionId/address', authenticateToken, updateShippingAddress);

// Fix existing referrals (for users who had referrals before the system was updated)
router.post('/fix-existing', authenticateToken, fixExistingReferrals);

// Fix specific referral relationship (Navya-Dileep)
router.post('/fix-specific', fixSpecificReferral);

module.exports = router;
