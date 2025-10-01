const Resume = require('../models/Resume');
const User = require('../models/User');

// Get resume by user ID
exports.getResume = async (req, res) => {
    try {
        const { userId } = req.params;
        
        console.log(`📄 [RESUME] Getting resume for user: ${userId}`);
        
        const resume = await Resume.getResumeByUserId(userId);
        
        if (!resume) {
            return res.status(404).json({
                success: false,
                message: 'Resume not found'
            });
        }
        
        console.log(`📄 [RESUME] Resume found for user ${userId}`);
        
        res.json({
            success: true,
            data: resume
        });
        
    } catch (error) {
        console.error('❌ [RESUME] Error getting resume:', error);
        res.status(500).json({
            success: false,
            message: 'Error getting resume',
            error: error.message
        });
    }
};

// Create or update resume
exports.createOrUpdateResume = async (req, res) => {
    try {
        const { userId } = req.params;
        const resumeData = req.body;
        
        console.log(`📄 [RESUME] Creating/updating resume for user: ${userId}`);
        console.log(`📄 [RESUME] Resume data keys:`, Object.keys(resumeData));
        
        // Validate required fields
        if (!resumeData.personalInfo || !resumeData.personalInfo.name) {
            return res.status(400).json({
                success: false,
                message: 'Personal information with name is required'
            });
        }
        
        // Check if user exists
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        
        const resume = await Resume.createOrUpdateResume(userId, resumeData);
        
        console.log(`📄 [RESUME] Resume ${resume._id ? 'updated' : 'created'} for user ${userId}`);
        
        res.json({
            success: true,
            message: resume._id ? 'Resume updated successfully' : 'Resume created successfully',
            data: resume
        });
        
    } catch (error) {
        console.error('❌ [RESUME] Error creating/updating resume:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating/updating resume',
            error: error.message
        });
    }
};

// Delete resume
exports.deleteResume = async (req, res) => {
    try {
        const { userId } = req.params;
        
        console.log(`📄 [RESUME] Deleting resume for user: ${userId}`);
        
        const resume = await Resume.findOneAndUpdate(
            { userId, isActive: true },
            { isActive: false },
            { new: true }
        );
        
        if (!resume) {
            return res.status(404).json({
                success: false,
                message: 'Resume not found'
            });
        }
        
        console.log(`📄 [RESUME] Resume deleted for user ${userId}`);
        
        res.json({
            success: true,
            message: 'Resume deleted successfully'
        });
        
    } catch (error) {
        console.error('❌ [RESUME] Error deleting resume:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting resume',
            error: error.message
        });
    }
};

// Get public resumes
exports.getPublicResumes = async (req, res) => {
    try {
        const { page = 1, limit = 10, template, search } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);
        
        console.log(`📄 [RESUME] Getting public resumes - page: ${page}, limit: ${limit}`);
        
        // Build filter
        const filter = { 
            isActive: true,
            'settings.isPublic': true 
        };
        
        if (template) {
            filter['settings.template'] = template;
        }
        
        if (search) {
            filter.$or = [
                { 'personalInfo.name': { $regex: search, $options: 'i' } },
                { 'personalInfo.title': { $regex: search, $options: 'i' } },
                { 'personalInfo.summary': { $regex: search, $options: 'i' } }
            ];
        }
        
        const resumes = await Resume.find(filter)
            .populate('userId', 'name email profileImage')
            .select('personalInfo settings lastUpdated createdAt')
            .sort({ lastUpdated: -1 })
            .skip(skip)
            .limit(parseInt(limit));
        
        const totalResumes = await Resume.countDocuments(filter);
        
        console.log(`📄 [RESUME] Found ${resumes.length} public resumes`);
        
        res.json({
            success: true,
            data: resumes,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(totalResumes / parseInt(limit)),
                totalResumes,
                hasNext: skip + resumes.length < totalResumes,
                hasPrev: page > 1
            }
        });
        
    } catch (error) {
        console.error('❌ [RESUME] Error getting public resumes:', error);
        res.status(500).json({
            success: false,
            message: 'Error getting public resumes',
            error: error.message
        });
    }
};

// Get resume statistics
exports.getResumeStats = async (req, res) => {
    try {
        const { userId } = req.params;
        
        console.log(`📄 [RESUME] Getting resume stats for user: ${userId}`);
        
        const resume = await Resume.findOne({ userId, isActive: true });
        
        if (!resume) {
            return res.status(404).json({
                success: false,
                message: 'Resume not found'
            });
        }
        
        const stats = {
            personalInfo: {
                hasName: !!resume.personalInfo.name,
                hasTitle: !!resume.personalInfo.title,
                hasEmail: !!resume.personalInfo.email,
                hasPhone: !!resume.personalInfo.phone,
                hasAddress: !!resume.personalInfo.address,
                hasSummary: !!resume.personalInfo.summary,
                hasProfileImage: !!resume.personalInfo.profileImage,
                hasLinkedIn: !!resume.personalInfo.linkedin,
                hasGitHub: !!resume.personalInfo.github
            },
            sections: {
                experiences: resume.experiences.length,
                education: resume.education.length,
                skills: resume.skills.length,
                projects: resume.projects.length,
                certifications: resume.certifications.length,
                languages: resume.languages.length
            },
            completeness: {
                personalInfo: 0,
                sections: 0,
                total: 0
            }
        };
        
        // Calculate personal info completeness
        const personalInfoFields = Object.keys(stats.personalInfo).filter(key => key.startsWith('has'));
        const filledPersonalInfo = personalInfoFields.filter(key => stats.personalInfo[key]).length;
        stats.completeness.personalInfo = Math.round((filledPersonalInfo / personalInfoFields.length) * 100);
        
        // Calculate sections completeness
        const sectionFields = Object.keys(stats.sections);
        const filledSections = sectionFields.filter(key => stats.sections[key] > 0).length;
        stats.completeness.sections = Math.round((filledSections / sectionFields.length) * 100);
        
        // Calculate total completeness
        stats.completeness.total = Math.round((stats.completeness.personalInfo + stats.completeness.sections) / 2);
        
        console.log(`📄 [RESUME] Resume stats calculated for user ${userId}`);
        
        res.json({
            success: true,
            data: stats
        });
        
    } catch (error) {
        console.error('❌ [RESUME] Error getting resume stats:', error);
        res.status(500).json({
            success: false,
            message: 'Error getting resume stats',
            error: error.message
        });
    }
};

// Update resume settings
exports.updateResumeSettings = async (req, res) => {
    try {
        const { userId } = req.params;
        const { template, isPublic, showProfileImage, showContactInfo } = req.body;
        
        console.log(`📄 [RESUME] Updating resume settings for user: ${userId}`);
        
        const resume = await Resume.findOne({ userId, isActive: true });
        
        if (!resume) {
            return res.status(404).json({
                success: false,
                message: 'Resume not found'
            });
        }
        
        // Update settings
        if (template !== undefined) resume.settings.template = template;
        if (isPublic !== undefined) resume.settings.isPublic = isPublic;
        if (showProfileImage !== undefined) resume.settings.showProfileImage = showProfileImage;
        if (showContactInfo !== undefined) resume.settings.showContactInfo = showContactInfo;
        
        resume.lastUpdated = new Date();
        await resume.save();
        
        console.log(`📄 [RESUME] Resume settings updated for user ${userId}`);
        
        res.json({
            success: true,
            message: 'Resume settings updated successfully',
            data: resume.settings
        });
        
    } catch (error) {
        console.error('❌ [RESUME] Error updating resume settings:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating resume settings',
            error: error.message
        });
    }
};
