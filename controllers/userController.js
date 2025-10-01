const User = require('../models/User');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Generate 6-digit OTP
const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

// Register new user
exports.register = async (req, res) => {
    try {
        const { name, dob, mobile, password, referralCode } = req.body;
        
        console.log(`🔍 [REGISTRATION DEBUG] New user registration: ${name} (${mobile})`);
        console.log(`🔍 [REGISTRATION DEBUG] Referral code provided: ${referralCode}`);
        
        // Check if user already exists with this mobile number only
        const existingUser = await User.findOne({ mobile });
        
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'Mobile number already exists'
            });
        }
        
        // Find referring user if referral code is provided
        let referredByUserId = null;
        if (referralCode) {
            const referringUser = await User.findOne({ referralCode });
            if (referringUser) {
            referredByUserId = referringUser._id;
                console.log(`✅ [REGISTRATION DEBUG] Found referring user: ${referringUser.name} (${referringUser.mobile})`);
            } else {
                console.log(`❌ [REGISTRATION DEBUG] Invalid referral code: ${referralCode}`);
            }
        }
        
        // Generate unique referral code for the new user
        const newUserReferralCode = await User.generateUniqueReferralCode();
        console.log(`🎯 [REFERRAL DEBUG] Generated referral code for ${name}: ${newUserReferralCode}`);
        
        // Validate and parse date of birth
        let parsedDob = null;
        if (dob && dob !== 'Invalid Date' && dob !== '') {
            const dateObj = new Date(dob);
            if (!isNaN(dateObj.getTime())) {
                parsedDob = dateObj;
            }
        }
        
        // Create new user
        const user = await User.create({
            name,
            dob: parsedDob, // Using parsedDob
            mobile,
            password,
            referredBy: referredByUserId,
            referralCode: newUserReferralCode
        });
        
        console.log(`✅ [REGISTRATION DEBUG] User created: ${user.name} (${user._id})`);
        
        // Add coins to referring user immediately upon registration (not waiting for OTP verification)
        if (referredByUserId) {
            try {
                console.log(`🔍 [REFERRAL DEBUG] User ${user.name} (${user.mobile}) was referred by: ${referredByUserId}`);
                const referringUser = await User.findById(referredByUserId);
                if (referringUser) {
                    console.log(`✅ [REFERRAL DEBUG] Found referring user: ${referringUser.name} (${referringUser.mobile})`);
                    console.log(`📊 [REFERRAL DEBUG] Before update - Coins: ${referringUser.coins}, Total Referrals: ${referringUser.totalReferrals}, Successful Referrals: ${referringUser.successfulReferrals}`);
                    
                    referringUser.coins += 20; // 20 coins per referral
                    referringUser.totalReferrals += 1;
                    referringUser.successfulReferrals += 1;
                    await referringUser.save();
                    
                    console.log(`📊 [REFERRAL DEBUG] After update - Coins: ${referringUser.coins}, Total Referrals: ${referringUser.totalReferrals}, Successful Referrals: ${referringUser.successfulReferrals}`);
                    console.log(`🎉 [REFERRAL DEBUG] Added 20 coins to referring user: ${referringUser.name} (${referringUser._id})`);
                } else {
                    console.log(`❌ [REFERRAL DEBUG] Referring user not found: ${referredByUserId}`);
                }
            } catch (error) {
                console.error('❌ [REFERRAL ERROR] Error adding coins to referring user:', error);
                // Don't fail the registration if coin addition fails
            }
        } else {
            console.log(`ℹ️ [REFERRAL DEBUG] User ${user.name} (${user.mobile}) was not referred by anyone`);
        }
        
        res.status(201).json({
            success: true,
            message: 'Registration successful.',
            data: {
                userId: user._id,
                name: user.name,
                mobile: user.mobile,
                referralCode: user.referralCode
            }
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
            success: false,
            message: 'Registration failed',
            error: error.message
        });
    }
};

// Login user
exports.login = async (req, res) => {
    try {
        const { mobile, password } = req.body;
        
        const user = await User.findOne({ mobile });
        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }
        
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }
        
        const token = user.generateAuthToken();
        
        res.json({
            success: true,
            message: 'Login successful',
            data: {
                token,
                user: {
                    _id: user._id,
                    name: user.name,
                    mobile: user.mobile,
                    isVerified: user.isVerified
                }
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Login failed',
            error: error.message
        });
    }
};

// Verify OTP
exports.verifyOTP = async (req, res) => {
    try {
        const { mobile, otp } = req.body;
        
        const user = await User.findOne({ mobile });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        if (user.otp.code !== otp) {
            return res.status(400).json({
                success: false,
                message: 'Invalid OTP'
            });
        }
        
        if (new Date() > user.otp.expiresAt) {
            return res.status(400).json({
                success: false,
                message: 'OTP expired'
            });
        }
        
        // Mark user as verified
        user.isVerified = true;
        user.otp = undefined;
        await user.save();
        
        res.json({
            success: true,
            message: 'OTP verified successfully',
            data: {
                userId: user._id,
                    name: user.name,
                mobile: user.mobile
            }
        });
        
    } catch (error) {
        console.error('OTP verification error:', error);
        res.status(500).json({
            success: false,
            message: 'OTP verification failed',
            error: error.message
        });
    }
};

// Resend OTP
exports.resendOTP = async (req, res) => {
    try {
        const { mobile } = req.body;
        
        const user = await User.findOne({ mobile });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        // Generate new OTP
        const otp = generateOTP();
        const otpExpiry = new Date();
        otpExpiry.setMinutes(otpExpiry.getMinutes() + 10);

        user.otp = {
            code: otp,
            expiresAt: otpExpiry
        };
        await user.save();

        // TODO: Send OTP via SMS
        console.log('New OTP for testing:', otp);
        
        res.json({
            success: true,
            message: 'OTP resent successfully'
        });
        
    } catch (error) {
        console.error('Resend OTP error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to resend OTP',
            error: error.message
        });
    }
};

// Get all users (for testing purposes)
exports.getAllUsers = async (req, res) => {
    try {
        const users = await User.find({}).select('-password -otp');
        
        res.json({
            success: true,
            message: 'Users retrieved successfully',
            data: {
                users,
                total: users.length
            }
        });
        
    } catch (error) {
        console.error('Get all users error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve users',
            error: error.message
        });
    }
};

// Get user by mobile number (for testing)
exports.getUserByMobile = async (req, res) => {
    try {
        const { mobile } = req.params;
        const user = await User.findOne({ mobile }).select('-password');
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'User found',
            data: user
        });
        
    } catch (error) {
        console.error('Get user by mobile error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user',
            error: error.message
        });
    }
};

// Get user by ID
exports.getUserById = async (req, res) => {
    try {
        const { userId } = req.params;
        const user = await User.findById(userId).select('-password -otp');
        
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'User found',
            data: user
        });
        
    } catch (error) {
        console.error('Get user by ID error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user',
            error: error.message
        });
    }
};

// Get user completion status
exports.getUserCompletionStatus = async (req, res) => {
    try {
        const user = req.user;
        
        res.json({
            success: true,
            message: 'User completion status retrieved successfully',
            data: {
                userId: user._id,
                hasOccupation: user.hasOccupation,
                occupation: user.occupation,
                hasPersonalDetails: user.hasPersonalDetails,
                personalDetailsCompleted: user.personalDetailsCompleted,
                occupationCompleted: user.occupationCompleted,
                profession_status: user.profession_status
            }
        });
        
    } catch (error) {
        console.error('Get user completion status error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve completion status',
            error: error.message
        });
    }
};

// Create or update occupation
exports.createOrUpdateOccupation = async (req, res) => {
    try {
        const { occupation } = req.body;
        const userId = req.user._id;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        user.occupation = occupation;
        user.hasOccupation = true;
        user.occupationCompleted = true;
        await user.save();
        
        res.json({
            success: true,
            message: 'Occupation updated successfully',
            data: {
                occupation: user.occupation,
                hasOccupation: user.hasOccupation,
                occupationCompleted: user.occupationCompleted
            }
        });
        
    } catch (error) {
        console.error('Create/update occupation error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update occupation',
            error: error.message
        });
    }
};

// Get occupation
exports.getOccupation = async (req, res) => {
    try {
        const user = req.user;
        
        res.json({
            success: true,
            message: 'Occupation retrieved successfully',
            data: {
                occupation: user.occupation,
                hasOccupation: user.hasOccupation,
                occupationCompleted: user.occupationCompleted
            }
        });

    } catch (error) {
        console.error('Get occupation error:', error);
        res.status(500).json({
                success: false,
            message: 'Failed to retrieve occupation',
            error: error.message
        });
    }
};

// Delete occupation
exports.deleteOccupation = async (req, res) => {
    try {
        const userId = req.user._id;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        user.occupation = undefined;
        user.hasOccupation = false;
        user.occupationCompleted = false;
        await user.save();
        
        res.json({
            success: true,
            message: 'Occupation deleted successfully'
        });
        
    } catch (error) {
        console.error('Delete occupation error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete occupation',
            error: error.message
        });
    }
};

// Get user tabs
exports.getUserTabs = async (req, res) => {
    try {
        const user = req.user;
        
        // Define tabs based on occupation
        let tabs = [];
        
        if (user.occupation === 'student') {
            tabs = ['feed', 'study-groups', 'career-guidance', 'profile'];
        } else if (user.occupation === 'working-professional') {
            tabs = ['feed', 'career-guidance', 'mentorship', 'profile'];
        } else if (user.occupation === 'business-owner') {
            tabs = ['feed', 'business', 'networking', 'profile'];
        } else {
            tabs = ['feed', 'profile'];
        }
        
        res.json({
            success: true,
            message: 'User tabs retrieved successfully',
            data: { tabs }
        });
        
    } catch (error) {
        console.error('Get user tabs error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user tabs',
            error: error.message
        });
    }
};

// Upload profile image
exports.uploadProfileImage = async (req, res) => {
    try {
        const { userId } = req.params;
        
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No image file provided'
            });
        }
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        // Save file to uploads directory
        const uploadsDir = path.join(__dirname, '../uploads/profiles');
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
        }

        const fileName = `profile_${userId}_${Date.now()}.jpg`;
        const filePath = path.join(uploadsDir, fileName);
        
        fs.writeFileSync(filePath, req.file.buffer);

        // Update user profile image with full path
        user.profileImage = `uploads/profiles/${fileName}`;
            await user.save();
        
        res.json({
            success: true,
            message: 'Profile image uploaded successfully',
            data: {
                profileImage: fileName,
                profileImageUrl: `http://135.181.103.182:5500/uploads/profiles/${fileName}`
            }
        });
        
    } catch (error) {
        console.error('Upload profile image error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to upload profile image',
            error: error.message
        });
    }
};

// Get profile image
exports.getProfileImage = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        if (!user.profileImage) {
            return res.status(404).json({
                success: false,
                message: 'Profile image not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Profile image retrieved successfully',
            data: {
                profileImage: user.profileImage,
                profileImageUrl: `http://135.181.103.182:5500/uploads/profiles/${user.profileImage}`
            }
        });
        
    } catch (error) {
        console.error('Get profile image error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve profile image',
            error: error.message
        });
    }
};

// Delete profile image
exports.deleteProfileImage = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        if (user.profileImage) {
            // Delete file from uploads directory
            // Handle both old format (just filename) and new format (uploads/profiles/filename)
            const fileName = user.profileImage.includes('uploads/profiles/') 
                ? user.profileImage.replace('uploads/profiles/', '')
                : user.profileImage;
            const filePath = path.join(__dirname, '../uploads/profiles', fileName);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }

        user.profileImage = undefined;
        await user.save();

        res.json({
            success: true,
            message: 'Profile image deleted successfully'
        });

    } catch (error) {
        console.error('Delete profile image error:', error);
        res.status(500).json({
                success: false,
            message: 'Failed to delete profile image',
            error: error.message
        });
    }
};

// Update profile image
exports.updateProfileImage = async (req, res) => {
    try {
        const { userId } = req.params;
        
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No image file provided'
            });
        }
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        // Delete old image if exists
        if (user.profileImage) {
            // Handle both old format (just filename) and new format (uploads/profiles/filename)
            const oldFileName = user.profileImage.includes('uploads/profiles/') 
                ? user.profileImage.replace('uploads/profiles/', '')
                : user.profileImage;
            const oldFilePath = path.join(__dirname, '../uploads/profiles', oldFileName);
            if (fs.existsSync(oldFilePath)) {
                fs.unlinkSync(oldFilePath);
            }
        }

        // Save new file
        const uploadsDir = path.join(__dirname, '../uploads/profiles');
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
        }

        const fileName = `profile_${userId}_${Date.now()}.jpg`;
        const filePath = path.join(uploadsDir, fileName);
        
        fs.writeFileSync(filePath, req.file.buffer);

        // Update user profile image with full path
        user.profileImage = `uploads/profiles/${fileName}`;
        await user.save();
        
        res.json({
            success: true,
            message: 'Profile image updated successfully',
            data: {
                profileImage: fileName,
                profileImageUrl: `http://135.181.103.182:5500/uploads/profiles/${fileName}`
            }
        });
        
    } catch (error) {
        console.error('Update profile image error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update profile image',
            error: error.message
        });
    }
};

// Get profession status
exports.getProfessionStatus = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'Profession status retrieved successfully',
            data: {
                profession_status: user.profession_status,
                hasOccupation: user.hasOccupation,
                occupation: user.occupation
            }
        });
        
    } catch (error) {
        console.error('Get profession status error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve profession status',
            error: error.message
        });
    }
};

// Update profession status
exports.updateProfessionStatus = async (req, res) => {
    try {
        const { userId } = req.params;
        const { profession_status } = req.body;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        user.profession_status = profession_status;
        await user.save();
        
        res.json({
            success: true,
            message: 'Profession status updated successfully',
            data: {
                profession_status: user.profession_status
            }
        });
        
    } catch (error) {
        console.error('Update profession status error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update profession status',
            error: error.message
        });
    }
};

// Get school details
exports.getSchoolDetails = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'School details retrieved successfully',
            data: user.schoolDetails || {}
        });
        
    } catch (error) {
        console.error('Get school details error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve school details',
            error: error.message
        });
    }
};

// Update school details
exports.updateSchoolDetails = async (req, res) => {
    try {
        const { userId } = req.params;
        const schoolDetails = req.body;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        user.schoolDetails = schoolDetails;
        await user.save();
        
        // Create or find school group if school details are provided
        if (schoolDetails && schoolDetails.schoolCode) {
            try {
                const Group = require('../models/Group');
                
                // Check if school group already exists
                let schoolGroup = await Group.findOne({ 
                    groupType: 'school', 
                    schoolId: schoolDetails.schoolCode 
                });
                
                if (!schoolGroup) {
                    // Create new school group
                    schoolGroup = new Group({
                        groupType: 'school',
                        userId: userId,
                        schoolId: schoolDetails.schoolCode,
                        groupName: `${schoolDetails.schoolName || 'School'} Group`,
                        description: `Group for students of ${schoolDetails.schoolName || 'this school'}`,
                        memberCount: 1
                    });
                    await schoolGroup.save();
                    console.log(`✅ [SCHOOL GROUP] Created new school group: ${schoolGroup._id}`);
                } else {
                    console.log(`✅ [SCHOOL GROUP] Found existing school group: ${schoolGroup._id}`);
                }
                
                // Assign group to user
                user.schoolGroupId = schoolGroup._id;
                await user.save();
                console.log(`✅ [SCHOOL GROUP] Assigned school group to user: ${userId}`);
                
            } catch (groupError) {
                console.error('❌ [SCHOOL GROUP ERROR] Failed to create/assign school group:', groupError);
                // Don't fail the school details update if group creation fails
            }
        }
        
        res.json({
            success: true,
            message: 'School details updated successfully',
            data: user.schoolDetails
        });
        
    } catch (error) {
        console.error('Update school details error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update school details',
            error: error.message
        });
    }
};

// Get college details
exports.getCollegeDetails = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'College details retrieved successfully',
            data: user.collegeDetails || {}
        });
        
    } catch (error) {
        console.error('Get college details error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve college details',
            error: error.message
        });
    }
};

// Update college details
exports.updateCollegeDetails = async (req, res) => {
    try {
        const { userId } = req.params;
        const collegeDetails = req.body;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        user.collegeDetails = collegeDetails;
        await user.save();
        
        // Create or find college group if college details are provided
        if (collegeDetails && collegeDetails.collegeCode) {
            try {
                const Group = require('../models/Group');
                
                // Check if college group already exists
                let collegeGroup = await Group.findOne({ 
                    groupType: 'college', 
                    collegeId: collegeDetails.collegeCode 
                });
                
                if (!collegeGroup) {
                    // Create new college group
                    collegeGroup = new Group({
                        groupType: 'college',
                        userId: userId,
                        collegeId: collegeDetails.collegeCode,
                        groupName: `${collegeDetails.collegeName || 'College'} Group`,
                        description: `Group for students of ${collegeDetails.collegeName || 'this college'}`,
                        memberCount: 1
                    });
                    await collegeGroup.save();
                    console.log(`✅ [COLLEGE GROUP] Created new college group: ${collegeGroup._id}`);
                } else {
                    console.log(`✅ [COLLEGE GROUP] Found existing college group: ${collegeGroup._id}`);
                }
                
                // Assign group to user
                user.collegeGroupId = collegeGroup._id;
        await user.save();
                console.log(`✅ [COLLEGE GROUP] Assigned college group to user: ${userId}`);
                
            } catch (groupError) {
                console.error('❌ [COLLEGE GROUP ERROR] Failed to create/assign college group:', groupError);
                // Don't fail the college details update if group creation fails
            }
        }
        
        res.json({
            success: true,
            message: 'College details updated successfully',
            data: user.collegeDetails
        });
        
    } catch (error) {
        console.error('Update college details error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update college details',
            error: error.message
        });
    }
};

// Get user about
exports.getUserAbout = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'User about retrieved successfully',
            data: {
                about: user.about || ''
            }
        });
        
    } catch (error) {
        console.error('Get user about error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user about',
            error: error.message
        });
    }
};

// Update user about
exports.updateUserAbout = async (req, res) => {
    try {
        const { userId } = req.params;
        const { about } = req.body;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        user.about = about;
        await user.save();
        
        res.json({
            success: true,
            message: 'User about updated successfully',
            data: {
                about: user.about
            }
        });
        
    } catch (error) {
        console.error('Update user about error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update user about',
            error: error.message
        });
    }
};

// Get user interests
exports.getUserInterests = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'User interests retrieved successfully',
            data: {
                interests: user.interests || []
            }
        });
        
    } catch (error) {
        console.error('Get user interests error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user interests',
            error: error.message
        });
    }
};

// Update user interests
exports.updateUserInterests = async (req, res) => {
    try {
        const { userId } = req.params;
        const { interests } = req.body;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        user.interests = interests;
        await user.save();
        
        res.json({
            success: true,
            message: 'User interests updated successfully',
            data: {
                interests: user.interests
            }
        });
        
    } catch (error) {
        console.error('Update user interests error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update user interests',
            error: error.message
        });
    }
};

// Get user about and interests
exports.getUserAboutAndInterests = async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        res.json({
            success: true,
            message: 'User about and interests retrieved successfully',
            data: {
                about: user.about || '',
                interests: user.interests || []
            }
        });
        
    } catch (error) {
        console.error('Get user about and interests error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve user about and interests',
            error: error.message
        });
    }
};

// Update working professional details
exports.updateWorkingProfessionalDetails = async (req, res) => {
    try {
        const { userId } = req.params;
        const workingProfessional = req.body;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        user.workingProfessional = workingProfessional;
        await user.save();
        
        // Create or find professional groups if working professional details are provided
        if (workingProfessional && workingProfessional.jobCategory) {
            try {
                const Group = require('../models/Group');
                
                // 1. Create Job Category Group
                const professionalId = `${workingProfessional.jobCategory}_${workingProfessional.jobSubcategory || 'general'}`;
                
                let professionalGroup = await Group.findOne({ 
                    groupType: 'professional', 
                    professionalId: professionalId 
                });
                
                if (!professionalGroup) {
                    professionalGroup = new Group({
                        groupType: 'professional',
                        userId: userId,
                        professionalId: professionalId,
                        groupName: `${workingProfessional.jobCategory} Professionals`,
                        description: `Group for ${workingProfessional.jobCategory} professionals${workingProfessional.jobSubcategory ? ` in ${workingProfessional.jobSubcategory}` : ''}`,
                        memberCount: 1
                    });
                    await professionalGroup.save();
                    console.log(`✅ [PROFESSIONAL GROUP] Created new professional group: ${professionalGroup._id}`);
                } else {
                    console.log(`✅ [PROFESSIONAL GROUP] Found existing professional group: ${professionalGroup._id}`);
                }
                
                // Assign job category group to user
                user.professionalGroupId = professionalGroup._id;
                
                // 2. Create District-Based Group (if district is provided)
                if (workingProfessional.district) {
                    const districtGroupId = `${workingProfessional.jobCategory}_district_${workingProfessional.district}`;
                    
                    let districtGroup = await Group.findOne({ 
                        groupType: 'professional', 
                        professionalId: districtGroupId 
                    });
                    
                    if (!districtGroup) {
                        districtGroup = new Group({
                            groupType: 'professional',
                            userId: userId,
                            professionalId: districtGroupId,
                            groupName: `Nearby ${workingProfessional.jobCategory} Professionals in ${workingProfessional.district}`,
                            description: `Group for ${workingProfessional.jobCategory} professionals in ${workingProfessional.district} district`,
                            memberCount: 1
                        });
                        await districtGroup.save();
                        console.log(`✅ [DISTRICT GROUP] Created new district group: ${districtGroup._id}`);
                    } else {
                        console.log(`✅ [DISTRICT GROUP] Found existing district group: ${districtGroup._id}`);
                    }
                    
                    // Assign district group to user (store in a new field or use existing field)
                    // For now, we'll store it in a custom field or use the same field
                    // You might want to add a new field like user.districtGroupId
                    user.districtGroupId = districtGroup._id;
                }
                
                await user.save();
                console.log(`✅ [PROFESSIONAL GROUPS] Assigned groups to user: ${userId}`);
                
            } catch (groupError) {
                console.error('❌ [PROFESSIONAL GROUP ERROR] Failed to create/assign professional groups:', groupError);
                // Don't fail the professional details update if group creation fails
            }
        }
        
        res.json({
            success: true,
            message: 'Working professional details updated successfully',
            data: user.workingProfessional
        });
        
    } catch (error) {
        console.error('Update working professional details error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update working professional details',
            error: error.message
        });
    }
};

// Update business details
exports.updateBusinessDetails = async (req, res) => {
    try {
        const { userId } = req.params;
        const business = req.body;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        user.business = business;
        await user.save();
        
        res.json({
            success: true,
            message: 'Business details updated successfully',
            data: user.business
        });
        
    } catch (error) {
        console.error('Update business details error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update business details',
            error: error.message
        });
    }
};