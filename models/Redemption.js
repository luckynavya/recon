const mongoose = require('mongoose');

const redemptionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    productId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Product',
        required: true
    },
    coinsUsed: {
        type: Number,
        default: 0,
        min: [0, 'Coins used cannot be negative']
    },
    referralsUsed: {
        type: Number,
        default: 0,
        min: [0, 'Referrals used cannot be negative']
    },
    status: {
        type: String,
        enum: ['pending', 'address_pending', 'processing', 'shipped', 'delivered', 'completed', 'cancelled'],
        default: 'address_pending'
    },
    shippingAddress: {
        name: {
            type: String,
            default: ''
        },
        phone: {
            type: String,
            default: ''
        },
        addressLine1: {
            type: String,
            default: ''
        },
        addressLine2: {
            type: String,
            default: ''
        },
        city: {
            type: String,
            default: ''
        },
        state: {
            type: String,
            default: ''
        },
        pincode: {
            type: String,
            default: ''
        },
        landmark: {
            type: String,
            default: ''
        }
    },
    redeemedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Redemption', redemptionSchema);
